"""
backend/preprocessing.py  --  Task 2: data cleaning and validation
===================================================================

Works on the DataFrame returned by the Task 1 loader (backend/data_loader.py)
for the UCI "Online Retail II" workbook.

Design principles
-----------------
* NOTHING is silently deleted.  Every input row is accounted for: it ends up in
  exactly one of the output tables (see ``CleaningResult``) and the
  reconciliation check in the quality report proves it.
* The raw workbook / zip under ``data/raw`` is never opened for writing.  The
  input DataFrame is copied, never mutated, and output paths inside
  ``data/raw`` are refused.
* Every cleaning operation records "rows before / rows after" in a log.

Treatment of each issue (summarised; details are written into the report)
------------------------------------------------------------------------
Missing Description   Row kept. Original value untouched; ``Description_clean``
                      is filled from the most common description of the same
                      StockCode when one exists, else "UNKNOWN".
Missing Customer ID   Row kept (guest / unidentified checkouts are still real
                      sales). Flagged with ``missing_customer_id``.
Exact duplicates      Counted and reported first.  By default the 2nd+ copies
                      are excluded from the PRIMARY analysis and stored in a
                      separate table -- not discarded.
Cancellations         Invoice IDs starting with "C".  Kept in their own table.
Negative quantity     Not on a "C" invoice -> stock adjustments / write-offs:
                      own table.  On a "C" invoice -> expected (returns).
Zero/negative price   Not removed; separated into an anomalies table because
                      they are not real sales revenue (free items, bad-debt
                      adjustments) but may still matter for inventory analysis.

Usage
-----
    python -m backend.preprocessing                 # uses the Task 1 loader
    python -m backend.preprocessing --func load_data
    python -m backend.preprocessing --keep-duplicates

or from code:
    from backend.preprocessing import clean_retail_data, save_processed
    result = clean_retail_data(df_from_task1)
"""

from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import pandas as pd

# --------------------------------------------------------------------------- #
# Paths and constants
# --------------------------------------------------------------------------- #
PROJECT_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = PROJECT_ROOT / "data" / "raw"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
RAW_ZIP = RAW_DIR / "online_retail_II.zip"

ORIGINAL_COLUMNS = [
    "Invoice", "StockCode", "Description", "Quantity",
    "InvoiceDate", "Price", "Customer ID", "Country",
]
REQUIRED_COLUMNS = ORIGINAL_COLUMNS

# Lower-cased, space/underscore-stripped alias -> canonical column name.
_ALIASES = {
    "invoice": "Invoice", "invoiceno": "Invoice",
    "stockcode": "StockCode",
    "description": "Description",
    "quantity": "Quantity",
    "invoicedate": "InvoiceDate",
    "price": "Price", "unitprice": "Price",
    "customerid": "Customer ID",
    "country": "Country",
}

CANCELLATION_PREFIX = "C"
UNKNOWN_DESCRIPTION = "UNKNOWN"

# Mutually exclusive categories, assigned in this priority order.
CAT_CANCELLATION = "cancellation"
CAT_NEG_QTY = "negative_quantity_non_cancellation"
CAT_ZERO_QTY = "zero_quantity_non_cancellation"
CAT_BAD_PRICE = "zero_or_negative_price"
CAT_SALE = "sale"


# --------------------------------------------------------------------------- #
# Row-count log
# --------------------------------------------------------------------------- #
@dataclass
class CleaningLog:
    """Records rows before / after every cleaning operation."""

    steps: List[dict] = field(default_factory=list)

    def record(self, step: str, rows_before: int, rows_after: int,
               rows_affected: int, note: str = "") -> None:
        self.steps.append({
            "step": step,
            "rows_before": int(rows_before),
            "rows_after": int(rows_after),
            "rows_removed_from_frame": int(rows_before - rows_after),
            "rows_flagged_or_changed": int(rows_affected),
            "note": note,
        })

    def to_frame(self) -> pd.DataFrame:
        return pd.DataFrame(self.steps)


@dataclass
class CleaningResult:
    """All outputs of ``clean_retail_data``.

    Partition guarantee:
        len(flagged) == len(duplicates_excluded) + len(primary_all_categories)
        primary_all_categories == sales + cancellations + negative_qty_adjustments
                                  + zero_qty_rows + price_anomalies
    """

    flagged: pd.DataFrame                  # every input row + flags + category
    sales: pd.DataFrame                    # primary analysis table
    cancellations: pd.DataFrame            # invoice starts with "C"
    negative_qty_adjustments: pd.DataFrame  # negative qty, NOT a cancellation
    zero_qty_rows: pd.DataFrame            # zero qty, NOT a cancellation
    price_anomalies: pd.DataFrame          # price <= 0 on otherwise normal rows
    duplicates_excluded: pd.DataFrame      # 2nd+ copies of exact duplicates
    log: pd.DataFrame                      # rows before/after per operation
    report: dict                           # data quality report (counts)


# --------------------------------------------------------------------------- #
# Step helpers
# --------------------------------------------------------------------------- #
def normalize_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Rename known column variants to canonical names and check required ones."""
    rename = {}
    for col in df.columns:
        key = str(col).lower().replace(" ", "").replace("_", "")
        target = _ALIASES.get(key)
        if target and target != col:
            rename[col] = target
    out = df.rename(columns=rename)
    if out.columns.duplicated().any():
        dup = out.columns[out.columns.duplicated()].tolist()
        raise ValueError(f"Duplicate column names after normalisation: {dup}")
    missing = [c for c in REQUIRED_COLUMNS if c not in out.columns]
    if missing:
        raise ValueError(f"Input DataFrame is missing required columns: {missing}")
    return out


def _normalize_types(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Make dtypes consistent (Excel gives mixed int/str).  No rows change."""
    out = df.copy()
    coerced: Dict[str, int] = {}

    for col in ("Invoice", "StockCode"):
        out[col] = (out[col].astype("string").str.strip()
                    .str.replace(r"\.0$", "", regex=True))

    for col in ("Quantity", "Price"):
        raw = out[col]
        out[col] = pd.to_numeric(raw, errors="coerce")
        coerced[col] = int((out[col].isna() & raw.notna()).sum())

    raw_dt = out["InvoiceDate"]
    out["InvoiceDate"] = pd.to_datetime(raw_dt, errors="coerce")
    coerced["InvoiceDate"] = int((out["InvoiceDate"].isna() & raw_dt.notna()).sum())

    raw_cid = out["Customer ID"]
    cid = pd.to_numeric(raw_cid, errors="coerce")
    coerced["Customer ID"] = int((cid.isna() & raw_cid.notna()).sum())
    non_null = cid.dropna()
    if (non_null == non_null.round()).all():
        cid = cid.astype("Int64")           # 13085.0 -> 13085, missing stays <NA>
    out["Customer ID"] = cid

    out["Country"] = out["Country"].astype("string").str.strip()
    return out, coerced


def _handle_missing_descriptions(df: pd.DataFrame) -> pd.DataFrame:
    """Add ``missing_description``, ``Description_clean``, ``description_status``.

    The original ``Description`` column is left exactly as received.  No row is
    dropped.  Fill rule: most frequent non-missing description for the same
    StockCode; otherwise the literal "UNKNOWN".
    """
    out = df
    desc = out["Description"].astype("string").str.strip()
    missing = (desc.isna() | (desc == "")).to_numpy()
    out["missing_description"] = missing
    out["Description_clean"] = desc.mask(missing)

    valid = out.loc[~missing & out["StockCode"].notna(), ["StockCode", "Description_clean"]]
    counts = (valid.groupby(["StockCode", "Description_clean"]).size()
              .reset_index(name="n")
              .sort_values(["StockCode", "n", "Description_clean"],
                           ascending=[True, False, True]))
    lookup = counts.drop_duplicates("StockCode").set_index("StockCode")["Description_clean"]

    fill = out["StockCode"].map(lookup)
    status = np.where(~missing, "original",
                      np.where(fill.notna().to_numpy(), "imputed_from_stockcode", "unknown"))
    out["Description_clean"] = out["Description_clean"].where(~missing, fill)
    out["Description_clean"] = out["Description_clean"].fillna(UNKNOWN_DESCRIPTION)
    out["description_status"] = status
    return out


def _add_flags(df: pd.DataFrame) -> pd.DataFrame:
    out = df
    out["missing_customer_id"] = out["Customer ID"].isna()
    out["is_cancellation"] = (out["Invoice"].str.startswith(CANCELLATION_PREFIX)
                              .fillna(False).astype(bool))
    out["negative_quantity"] = (out["Quantity"] < 0).fillna(False)
    out["zero_quantity"] = (out["Quantity"] == 0).fillna(False)
    out["zero_price"] = (out["Price"] == 0).fillna(False)
    out["negative_price"] = (out["Price"] < 0).fillna(False)
    out["nonpositive_price"] = out["zero_price"] | out["negative_price"]
    out["line_total"] = out["Quantity"] * out["Price"]
    return out


def _flag_duplicates(df: pd.DataFrame) -> pd.DataFrame:
    """Flag exact duplicates on the ORIGINAL 8 columns (helper columns and any
    loader metadata such as ``source_sheet`` are ignored on purpose, so a row
    repeated across the two worksheets is still detected)."""
    out = df
    subset = [c for c in ORIGINAL_COLUMNS if c in out.columns]
    out["is_duplicate_extra"] = out.duplicated(subset=subset, keep="first")
    out["in_duplicate_group"] = out.duplicated(subset=subset, keep=False)
    return out


def _assign_category(df: pd.DataFrame) -> pd.DataFrame:
    conditions = [
        df["is_cancellation"],
        df["negative_quantity"],
        df["zero_quantity"],
        df["nonpositive_price"],
    ]
    choices = [CAT_CANCELLATION, CAT_NEG_QTY, CAT_ZERO_QTY, CAT_BAD_PRICE]
    df["record_category"] = np.select(conditions, choices, default=CAT_SALE)
    return df


# --------------------------------------------------------------------------- #
# Main cleaning function
# --------------------------------------------------------------------------- #
def clean_retail_data(df: pd.DataFrame,
                      exclude_exact_duplicates: bool = True) -> CleaningResult:
    """Clean and validate the Online Retail II DataFrame.

    Parameters
    ----------
    df : DataFrame returned by Task 1 (not modified; a copy is used).
         A ``source_sheet`` column is optional and, if present, is used only
         for reporting.
    exclude_exact_duplicates : after duplicate counts are reported, exclude
         the 2nd+ copies of exact duplicate rows from the PRIMARY analysis
         tables.  They are still returned in ``duplicates_excluded``.
         The first copy of every duplicated row is always kept.

    Returns
    -------
    CleaningResult  (see class docstring)

    Operations (each logged with rows before / after):
        01 normalise column names and dtypes
        02 missing descriptions   -> flag + impute into Description_clean
        03 missing Customer IDs   -> flag only (rows preserved)
        04 cancellations          -> flag invoice IDs starting with "C"
        05 negative / zero qty    -> flag
        06 zero / negative price  -> flag
        07 exact duplicates       -> detect and count (nothing removed yet)
        08 duplicate decision     -> exclude 2nd+ copies from primary frame
        09 split cancellations    -> moved to their own table
        10 split non-cancel negative/zero quantity -> own tables
        11 split zero/negative price -> own table
        12 final primary sales table
    """
    if not isinstance(df, pd.DataFrame):
        raise TypeError("clean_retail_data expects a pandas DataFrame (the Task 1 output).")

    log = CleaningLog()
    n_in = len(df)
    log.record("00 input DataFrame from Task 1", n_in, n_in, 0,
               f"{df.shape[1]} columns; input object is not modified")

    # 01 ------------------------------------------------------------------ #
    work = normalize_columns(df.copy())
    work, coerced = _normalize_types(work)
    log.record("01 normalise column names and dtypes", n_in, len(work), 0,
               "values that could not be parsed became missing: "
               + ", ".join(f"{k}={v}" for k, v in coerced.items()))

    # 02 ------------------------------------------------------------------ #
    work = _handle_missing_descriptions(work)
    n_md = int(work["missing_description"].sum())
    log.record("02 missing descriptions (flag + impute, no deletion)",
               len(work), len(work), n_md,
               f"imputed={int((work.description_status == 'imputed_from_stockcode').sum())}, "
               f"unknown={int((work.description_status == 'unknown').sum())}")

    # 03-06 --------------------------------------------------------------- #
    work = _add_flags(work)
    for step, col, note in [
        ("03 missing Customer IDs (flag only, rows preserved)", "missing_customer_id", ""),
        ("04 cancellations (Invoice starts with 'C')", "is_cancellation", "flag only"),
        ("05 negative quantities", "negative_quantity", "flag only"),
        ("05b zero quantities", "zero_quantity", "flag only"),
        ("06 zero or negative unit price", "nonpositive_price",
         f"zero={int(work.zero_price.sum())}, negative={int(work.negative_price.sum())}"),
    ]:
        log.record(step, len(work), len(work), int(work[col].sum()), note)

    # 07 ------------------------------------------------------------------ #
    work = _flag_duplicates(work)
    n_extra = int(work["is_duplicate_extra"].sum())
    log.record("07 detect exact duplicate rows (report only)", len(work), len(work), n_extra,
               f"{int(work.in_duplicate_group.sum())} rows belong to duplicate groups; "
               f"{n_extra} are 2nd+ copies")

    work = _assign_category(work)

    # 08 ------------------------------------------------------------------ #
    if exclude_exact_duplicates:
        primary = work.loc[~work["is_duplicate_extra"]]
        duplicates_excluded = work.loc[work["is_duplicate_extra"]]
        note = "2nd+ copies moved to duplicates_excluded; first copy kept"
    else:
        primary = work
        duplicates_excluded = work.iloc[0:0]
        note = "exclusion disabled: duplicates kept in primary analysis"
    log.record("08 exclude exact duplicates from primary analysis",
               len(work), len(primary), len(work) - len(primary), note)

    # 09-11 --------------------------------------------------------------- #
    cur = primary
    parts: Dict[str, pd.DataFrame] = {}
    for step, cat, note in [
        ("09 separate cancellations", CAT_CANCELLATION, "kept in cancellations table"),
        ("10a separate non-cancellation negative quantities", CAT_NEG_QTY,
         "kept in negative_qty_adjustments table"),
        ("10b separate non-cancellation zero quantities", CAT_ZERO_QTY,
         "kept in zero_qty_rows table"),
        ("11 separate zero/negative price rows", CAT_BAD_PRICE,
         "kept in price_anomalies table"),
    ]:
        mask = cur["record_category"] == cat
        parts[cat] = cur.loc[mask]
        nxt = cur.loc[~mask]
        log.record(step, len(cur), len(nxt), int(mask.sum()), note)
        cur = nxt
    sales = cur
    log.record("12 final primary sales table", len(sales), len(sales), 0,
               "category == 'sale'; rows with missing Customer ID / description retained")

    result = CleaningResult(
        flagged=work,
        sales=sales,
        cancellations=parts[CAT_CANCELLATION],
        negative_qty_adjustments=parts[CAT_NEG_QTY],
        zero_qty_rows=parts[CAT_ZERO_QTY],
        price_anomalies=parts[CAT_BAD_PRICE],
        duplicates_excluded=duplicates_excluded,
        log=log.to_frame(),
        report={},
    )
    result.report = build_quality_report(result, n_in, coerced, exclude_exact_duplicates)
    _assert_partition(result)
    return result


def _assert_partition(r: CleaningResult) -> None:
    """Every input row must be in exactly one output table."""
    total = (len(r.sales) + len(r.cancellations) + len(r.negative_qty_adjustments)
             + len(r.zero_qty_rows) + len(r.price_anomalies) + len(r.duplicates_excluded))
    if total != len(r.flagged):
        raise AssertionError(f"Row accounting failed: {total} != {len(r.flagged)}")


# --------------------------------------------------------------------------- #
# Data quality report
# --------------------------------------------------------------------------- #
def _n(x) -> int:
    return int(x)


def build_quality_report(r: CleaningResult, n_input: int, coerced: dict,
                         exclude_duplicates: bool) -> dict:
    w = r.flagged
    total = len(w)
    canc = w["is_cancellation"]
    rep: dict = {}

    rep["overview"] = {
        "input_rows": _n(n_input),
        "date_min": str(w["InvoiceDate"].min()),
        "date_max": str(w["InvoiceDate"].max()),
        "unique_invoices": _n(w["Invoice"].nunique()),
        "unique_stock_codes": _n(w["StockCode"].nunique()),
        "unique_customer_ids": _n(w["Customer ID"].nunique()),
        "unparseable_values_set_to_missing": coerced,
    }
    if "source_sheet" in w.columns:
        rep["overview"]["rows_per_source_sheet"] = {
            str(k): _n(v) for k, v in w["source_sheet"].value_counts(dropna=False).items()}

    rep["missing_values_per_column"] = {
        c: _n(w[c].isna().sum()) for c in ORIGINAL_COLUMNS}

    md = w["missing_description"]
    rep["missing_descriptions"] = {
        "rows": _n(md.sum()),
        "pct": _pct(md.sum(), total),
        "with_price_zero_or_negative": _n((md & w["nonpositive_price"]).sum()),
        "imputed_from_stockcode": _n((w.description_status == "imputed_from_stockcode").sum()),
        "left_as_UNKNOWN": _n((w.description_status == "unknown").sum()),
        "rows_deleted": 0,
    }

    mc = w["missing_customer_id"]
    rep["missing_customer_ids"] = {
        "rows": _n(mc.sum()),
        "pct": _pct(mc.sum(), total),
        "in_primary_sales_table": _n(r.sales["missing_customer_id"].sum()),
        "in_cancellations_table": _n(r.cancellations["missing_customer_id"].sum()),
        "rows_deleted": 0,
    }

    dup_rows = w.loc[w["in_duplicate_group"]]
    subset = [c for c in ORIGINAL_COLUMNS if c in w.columns]
    dup = {
        "extra_copies_2nd_plus": _n(w["is_duplicate_extra"].sum()),
        "pct_of_input": _pct(w["is_duplicate_extra"].sum(), total),
        "rows_in_duplicate_groups": _n(w["in_duplicate_group"].sum()),
        "duplicate_groups": _n(len(dup_rows) - w["is_duplicate_extra"].sum()),
        "extra_copies_by_category": {
            str(k): _n(v) for k, v in
            w.loc[w["is_duplicate_extra"], "record_category"].value_counts().items()},
        "decision": ("2nd+ copies excluded from primary analysis and stored in "
                     "duplicates_excluded" if exclude_duplicates
                     else "kept in primary analysis (exclusion disabled)"),
    }
    if "source_sheet" in w.columns and len(dup_rows):
        first_sheet = dup_rows.groupby(subset, dropna=False)["source_sheet"].transform("first")
        extra = dup_rows["is_duplicate_extra"]
        dup["extra_copies_whose_first_copy_is_in_a_different_sheet"] = _n(
            (extra & (dup_rows["source_sheet"] != first_sheet)).sum())
    rep["exact_duplicates"] = dup

    rep["cancellations"] = {
        "rows": _n(canc.sum()),
        "pct": _pct(canc.sum(), total),
        "unique_cancellation_invoices": _n(w.loc[canc, "Invoice"].nunique()),
        "with_negative_quantity_(expected)": _n((canc & w["negative_quantity"]).sum()),
        "with_zero_or_positive_quantity_(unexpected)": _n((canc & ~w["negative_quantity"]).sum()),
        "with_missing_customer_id": _n((canc & mc).sum()),
        "total_line_value": float(w.loc[canc, "line_total"].sum()),
        "stored_in": "cancellations table (not deleted)",
    }

    nq = w["negative_quantity"]
    rep["negative_quantities"] = {
        "total_rows": _n(nq.sum()),
        "on_cancellation_invoices": _n((nq & canc).sum()),
        "on_non_cancellation_invoices": _n((nq & ~canc).sum()),
        "zero_quantity_rows": _n(w["zero_quantity"].sum()),
        "non_cancellation_negative_with_price_zero": _n((nq & ~canc & w["zero_price"]).sum()),
    }

    rep["unit_price_issues"] = {
        "zero_price_rows": _n(w["zero_price"].sum()),
        "negative_price_rows": _n(w["negative_price"].sum()),
        "nonpositive_price_total": _n(w["nonpositive_price"].sum()),
        "on_cancellation_invoices": _n((w["nonpositive_price"] & canc).sum()),
        "on_non_cancellation_invoices": _n((w["nonpositive_price"] & ~canc).sum()),
        "zero_price_with_missing_description": _n((w["zero_price"] & md).sum()),
    }

    cat_counts = w["record_category"].value_counts()
    after_dup = w.loc[~w["is_duplicate_extra"]] if exclude_duplicates else w
    rep["partition_of_rows"] = {
        "input_rows": _n(total),
        "duplicates_excluded": _n(len(r.duplicates_excluded)),
        "primary_sales": _n(len(r.sales)),
        "cancellations": _n(len(r.cancellations)),
        "negative_quantity_non_cancellation": _n(len(r.negative_qty_adjustments)),
        "zero_quantity_non_cancellation": _n(len(r.zero_qty_rows)),
        "zero_or_negative_price": _n(len(r.price_anomalies)),
        "sum_of_parts": _n(len(r.duplicates_excluded) + len(r.sales) + len(r.cancellations)
                           + len(r.negative_qty_adjustments) + len(r.zero_qty_rows)
                           + len(r.price_anomalies)),
        "reconciles_with_input": bool(
            len(r.duplicates_excluded) + len(r.sales) + len(r.cancellations)
            + len(r.negative_qty_adjustments) + len(r.zero_qty_rows)
            + len(r.price_anomalies) == total),
        "category_counts_before_duplicate_exclusion": {
            str(k): _n(v) for k, v in cat_counts.items()},
        "rows_after_duplicate_decision": _n(len(after_dup)),
    }
    return rep


def _pct(part, whole) -> float:
    return round(100.0 * float(part) / float(whole), 4) if whole else 0.0


_TREATMENT_TEXT = """\
## Treatment of each issue (explained separately)

**Cancellations (Invoice starts with "C")** - Kept, not deleted. They are real
events (returns / reversed orders), so removing them would overstate revenue,
but mixing them into sales would distort product demand. They live in their own
table (`cancellations`) and can be netted against sales or studied on their
own (return rates, products most often cancelled).

**Negative quantities** - Handled differently depending on where they occur:
- *On a "C" invoice*: expected (a return is a negative quantity). Stays in
  `cancellations`.
- *On a non-"C" invoice*: not a sale and not a formal cancellation, typically a
  stock adjustment, damage or write-off. Placed in `negative_qty_adjustments`
  for inventory analysis; excluded from sales revenue but not discarded.

**Zero or negative unit prices** - Not revenue-generating sales (free items,
manual adjustments, bad-debt entries). Rows with a normal positive quantity and
price <= 0 go to `price_anomalies`. Nothing is deleted; analysts can decide
whether to include them.

**Missing descriptions** - Rows are never dropped. The original `Description`
is untouched; `Description_clean` is filled from the most common description of
the same StockCode, otherwise "UNKNOWN". `description_status` records which.

**Missing Customer IDs** - Preserved. They are real transactions; they are only
unusable for customer-level analysis (RFM, cohorts), which can filter on
`missing_customer_id`.

**Exact duplicates** - Counted and reported above before any decision. The
2nd+ copies are excluded from the primary tables by default (the first copy is
always kept) and stored in `duplicates_excluded`. Caveat: two genuinely
separate scans of the same item within one invoice at the same timestamp would
also look identical, so re-run with `--keep-duplicates` to check how much the
conclusions change.
"""


def render_markdown_report(r: CleaningResult) -> str:
    rep = r.report
    lines = ["# Data Quality Report - Online Retail II", "",
             "_All figures are computed from the DataFrame that was processed._", ""]

    def kv_table(title: str, d: dict) -> None:
        lines.extend([f"## {title}", "", "| Metric | Value |", "|---|---|"])
        for k, v in d.items():
            if isinstance(v, dict):
                v = "; ".join(f"{a}: {b:,}" if isinstance(b, int) else f"{a}: {b}"
                              for a, b in v.items())
            elif isinstance(v, int) and not isinstance(v, bool):
                v = f"{v:,}"
            elif isinstance(v, float):
                v = f"{v:,.2f}"
            lines.append(f"| {k.replace('_', ' ')} | {v} |")
        lines.append("")

    kv_table("Overview", rep["overview"])
    kv_table("Missing values per original column", rep["missing_values_per_column"])
    kv_table("Missing descriptions", rep["missing_descriptions"])
    kv_table("Missing Customer IDs", rep["missing_customer_ids"])
    kv_table("Exact duplicates", rep["exact_duplicates"])
    kv_table("Cancellations", rep["cancellations"])
    kv_table("Negative / zero quantities", rep["negative_quantities"])
    kv_table("Unit price issues", rep["unit_price_issues"])
    kv_table("Row accounting (every input row in exactly one table)", rep["partition_of_rows"])

    lines.extend(["## Row counts before / after each cleaning operation", "",
                  "| Step | Rows before | Rows after | Flagged / changed | Note |",
                  "|---|---:|---:|---:|---|"])
    for s in r.log.to_dict("records"):
        lines.append(f"| {s['step']} | {s['rows_before']:,} | {s['rows_after']:,} | "
                     f"{s['rows_flagged_or_changed']:,} | {s['note']} |")
    lines.extend(["", _TREATMENT_TEXT])
    return "\n".join(lines)


# --------------------------------------------------------------------------- #
# Saving (never touches data/raw)
# --------------------------------------------------------------------------- #
def _assert_safe_output_dir(out_dir: Path) -> Path:
    out_dir = Path(out_dir).resolve()
    raw = RAW_DIR.resolve()
    if out_dir == raw or raw in out_dir.parents:
        raise ValueError(f"Refusing to write inside the raw data directory: {out_dir}")
    return out_dir


def _write_table(df: pd.DataFrame, stem: Path) -> Path:
    try:
        import pyarrow  # noqa: F401
        path = stem.with_suffix(".parquet")
        df.to_parquet(path, index=False)
    except ImportError:
        path = Path(str(stem) + ".csv.gz")
        df.to_csv(path, index=False)
    return path


def save_processed(result: CleaningResult, out_dir: Path = PROCESSED_DIR) -> Dict[str, Path]:
    """Write processed tables, cleaning log and reports to ``out_dir``
    (default ``data/processed``).  Raises if ``out_dir`` is inside data/raw."""
    out_dir = _assert_safe_output_dir(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    tables = {
        "all_records_flagged": result.flagged,
        "primary_sales": result.sales,
        "cancellations": result.cancellations,
        "negative_qty_adjustments": result.negative_qty_adjustments,
        "zero_qty_rows": result.zero_qty_rows,
        "price_anomalies": result.price_anomalies,
        "duplicates_excluded": result.duplicates_excluded,
    }
    written = {name: _write_table(df, out_dir / name) for name, df in tables.items()}

    result.log.to_csv(out_dir / "cleaning_log.csv", index=False)
    (out_dir / "data_quality_report.json").write_text(
        json.dumps(result.report, indent=2,
                   default=lambda o: o.item() if hasattr(o, "item") else str(o)),
        encoding="utf-8")
    (out_dir / "data_quality_report.md").write_text(
        render_markdown_report(result), encoding="utf-8")
    written["cleaning_log"] = out_dir / "cleaning_log.csv"
    written["report_json"] = out_dir / "data_quality_report.json"
    written["report_md"] = out_dir / "data_quality_report.md"
    return written


# --------------------------------------------------------------------------- #
# Task 1 integration + CLI
# --------------------------------------------------------------------------- #
_LOADER_CANDIDATES = ["load_data", "load_dataset", "load_online_retail",
                      "load_raw_data", "load_retail_data", "load_all_sheets",
                      "load_excel", "load"]


def _coerce_to_dataframe(obj) -> pd.DataFrame:
    """Accept a DataFrame, a dict of sheet DataFrames, or a tuple containing one."""
    if isinstance(obj, pd.DataFrame):
        return obj
    if isinstance(obj, dict) and obj and all(isinstance(v, pd.DataFrame) for v in obj.values()):
        return pd.concat(
            [v.assign(source_sheet=str(k)) for k, v in obj.items()], ignore_index=True)
    if isinstance(obj, (tuple, list)):
        for item in obj:
            if isinstance(item, (pd.DataFrame, dict)):
                return _coerce_to_dataframe(item)
    raise TypeError(f"Cannot turn loader output of type {type(obj)} into a DataFrame")


def load_task1_dataframe(func_name: Optional[str] = None) -> pd.DataFrame:
    """Call the Task 1 loader in backend/data_loader.py and return its DataFrame."""
    if str(PROJECT_ROOT) not in sys.path:
        sys.path.insert(0, str(PROJECT_ROOT))
    module = importlib.import_module("backend.data_loader")
    names = [func_name] if func_name else _LOADER_CANDIDATES
    for name in names:
        fn = getattr(module, name, None)
        if callable(fn):
            return _coerce_to_dataframe(fn())
    public = [n for n in dir(module) if not n.startswith("_") and callable(getattr(module, n))]
    raise AttributeError(
        f"No loader function found in backend.data_loader (tried {names}). "
        f"Public callables: {public}. Re-run with --func <name>.")


def _sha256(path: Path) -> Optional[str]:
    if not path.exists():
        return None
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Clean and validate Online Retail II data.")
    ap.add_argument("--func", help="Name of the loader function in backend/data_loader.py")
    ap.add_argument("--out-dir", default=str(PROCESSED_DIR))
    ap.add_argument("--keep-duplicates", action="store_true",
                    help="Do NOT exclude exact duplicates from the primary tables")
    args = ap.parse_args(argv)

    raw_hash_before = _sha256(RAW_ZIP)
    df = load_task1_dataframe(args.func)
    result = clean_retail_data(df, exclude_exact_duplicates=not args.keep_duplicates)
    written = save_processed(result, Path(args.out_dir))

    raw_unchanged = _sha256(RAW_ZIP) == raw_hash_before
    print(result.log[["step", "rows_before", "rows_after",
                      "rows_flagged_or_changed"]].to_string(index=False))
    print("\nFiles written:")
    for k, v in written.items():
        print(f"  {k:26s} {v}")
    print(f"\nRaw file unchanged (SHA-256 verified): {raw_unchanged}")
    return 0 if raw_unchanged else 1


if __name__ == "__main__":
    raise SystemExit(main())