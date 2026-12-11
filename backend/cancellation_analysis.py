"""
Task 4 - Cancellation impact analysis for the Online Retail II dataset.

Compares product-wise sales under two methods:

  Method A ("gross valid sales")
      Cancellation invoices (Invoice starts with 'C') are excluded. Sales are
      summed over the remaining *valid sale lines*: Quantity > 0 and Price > 0.

  Method B ("net of cancellations")
      Method A plus cancellation lines as NEGATIVE values (Quantity x Price,
      Quantity < 0), but only where the record supports that treatment
      (see ASSUMPTIONS). Cancellation lines that cannot be matched to an
      earlier purchase are handled according to `unmatched_policy`.

Nothing in this module contains hard-coded results. Every number comes from the
records passed in. Run it on the real file:

    python -m backend.cancellation_analysis \
        --input data/raw/online_retail_II.zip \
        --out-dir data/processed/cancellation_analysis

or use it from code:

    from backend.cancellation_analysis import analyze, load_raw_dataset
    result = analyze(load_raw_dataset("data/raw/online_retail_II.zip"))
    result.product_table, result.rank_changes, result.totals, result.summary
"""
from __future__ import annotations

import argparse
import json
import logging
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd

LOG = logging.getLogger(__name__)

# --------------------------------------------------------------------------
# Documentation (also written into the saved report)
# --------------------------------------------------------------------------
ASSUMPTIONS = [
    "Line sales = Quantity x Price. Product = StockCode (upper-cased and "
    "stripped, so '85123a' and '85123A' are one product). The displayed "
    "description is the most frequent non-null description for that StockCode.",
    "A cancellation is any row whose Invoice (as text, upper-cased) starts "
    "with 'C'.",
    "Method A uses non-cancellation rows with Quantity > 0 and Price > 0. "
    "Non-'C' rows with negative quantity or zero/negative price (adjustments, "
    "write-offs, free items) are NOT sales and NOT cancellations; they are "
    "excluded from both methods and only counted in the summary.",
    "A cancellation line is 'supported' (eligible for Method B) only if "
    "Quantity < 0 and Price > 0. Other 'C' lines are excluded from Method B "
    "and counted as unsupported.",
    "The dataset has no field linking a cancellation to its original invoice, "
    "so matching is inferred: same Customer ID + same StockCode, with the "
    "original purchase dated on or before the cancellation. Each original "
    "unit can be cancelled at most once (units are allocated against a "
    "remaining-quantity ledger, most recent prior purchase first).",
    "Cancellation value uses the cancellation line's own Price (the recorded "
    "refund), not the original line's price.",
    "Cancellation lines with no Customer ID, with no earlier purchase of the "
    "product by that customer in the data, or whose units exceed what the "
    "ledger still holds, are 'unmatched' (fully or for the excess units).",
    "unmatched_policy='include' (default): unmatched units still reduce "
    "Method B, because the record itself is a negative sale. "
    "unmatched_policy='matched_only': only the matched units reduce Method B. "
    "Matched and unmatched impact are always reported in separate columns, so "
    "either view can be read from the same table.",
    "Double counting is prevented structurally: Method A contains only "
    "non-'C' rows, the cancellation set contains only 'C' rows, and "
    "Method B = Method A + cancellation values, so a line can never enter "
    "twice. The ledger stops a unit from being cancelled twice in the matched "
    "figures. Run-time assertions check disjointness and reconciliation.",
    "If the input has a '_sheet' column (as produced by load_raw_dataset for "
    "the two-worksheet Excel file), rows of later sheets that are identical "
    "to rows of the first sheet inside the date range both sheets cover are "
    "dropped once, so overlapping periods are not counted twice. Repeats "
    "inside one sheet are kept (they may be genuine repeated lines).",
]

LIMITATIONS = [
    "Matching is inferential (no invoice reference exists). Matched vs "
    "unmatched is an approximation; totals for Method B under 'include' do "
    "not depend on matching, only the matched/unmatched split does.",
    "Originals that happened before the dataset's first date cannot be seen, "
    "so early cancellations will often look unmatched even if a real "
    "original exists.",
    "Customers without a Customer ID cannot be matched at all.",
    "Cancellations may be partial refunds, price corrections or restocking "
    "events rather than returns of a specific sale; the data does not say.",
    "Method B is net of recorded cancellations, not a measure of true "
    "profit or revenue after returns outside this dataset.",
    "Non-product codes (postage, fees, manual adjustments, gift vouchers) "
    "are flagged with a configurable list (NON_PRODUCT_CODES) and kept by "
    "default. They can distort product rankings; review the flag, or set "
    "exclude_non_product=True.",
    "Rank ties share the lowest rank ('min' method). Products with zero "
    "sales in a method tie at the bottom of that ranking.",
    "Exact duplicate rows inside one sheet are not removed here; apply the "
    "Task 2 duplicate decision before calling analyze() if you want them "
    "excluded.",
]

# Codes seen in this dataset that are services/fees, not products. This is a
# heuristic list: verify it against the actual data before relying on it.
NON_PRODUCT_CODES = {
    "POST", "D", "DOT", "M", "C2", "CRUK", "BANK CHARGES", "ADJUST",
    "ADJUST2", "AMAZONFEE", "B", "S", "SAMPLES", "PADS", "TEST001", "TEST002",
}
NON_PRODUCT_PREFIXES = ("GIFT_",)

_COLUMN_ALIASES = {
    "invoice": "Invoice", "invoiceno": "Invoice",
    "stockcode": "StockCode",
    "description": "Description",
    "quantity": "Quantity",
    "invoicedate": "InvoiceDate",
    "price": "Price", "unitprice": "Price",
    "customerid": "CustomerID", "customer id": "CustomerID",
    "country": "Country",
    "_sheet": "_sheet",
}
_REQUIRED = ["Invoice", "StockCode", "Quantity", "InvoiceDate", "Price"]


# --------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------
def load_raw_dataset(path: str | Path) -> pd.DataFrame:
    """Read the dataset (.zip containing .xlsx, .xlsx, .csv or .parquet).

    All worksheets of an Excel file are concatenated and tagged in `_sheet`.
    The raw file is never modified. If your project's backend/data_loader.py
    or backend/preprocessing.py already returns a DataFrame, pass that to
    analyze() instead.
    """
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix == ".zip":
        with zipfile.ZipFile(path) as zf:
            members = [n for n in zf.namelist()
                       if n.lower().endswith((".xlsx", ".xls", ".csv"))]
            if not members:
                raise FileNotFoundError(f"No xlsx/xls/csv inside {path}")
            with zf.open(members[0]) as fh:
                if members[0].lower().endswith(".csv"):
                    return pd.read_csv(fh, encoding="latin-1")
                return _read_excel_all_sheets(fh)
    if suffix in (".xlsx", ".xls"):
        return _read_excel_all_sheets(path)
    if suffix == ".csv":
        return pd.read_csv(path, encoding="latin-1")
    if suffix == ".parquet":
        return pd.read_parquet(path)
    raise ValueError(f"Unsupported input type: {path}")


def _read_excel_all_sheets(src) -> pd.DataFrame:
    sheets = pd.read_excel(src, sheet_name=None)
    frames = []
    for name, frame in sheets.items():
        frame = frame.copy()
        frame["_sheet"] = name
        frames.append(frame)
    return pd.concat(frames, ignore_index=True)


# --------------------------------------------------------------------------
# Preparation
# --------------------------------------------------------------------------
def _standardize_columns(df: pd.DataFrame) -> pd.DataFrame:
    rename = {}
    for col in df.columns:
        key = str(col).strip().lower()
        if key in _COLUMN_ALIASES:
            rename[col] = _COLUMN_ALIASES[key]
    out = df.rename(columns=rename).copy()
    missing = [c for c in _REQUIRED if c not in out.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}. "
                         f"Found: {list(df.columns)}")
    if "CustomerID" not in out.columns:
        out["CustomerID"] = pd.NA
    if "Description" not in out.columns:
        out["Description"] = pd.NA
    return out


def _drop_cross_sheet_duplicates(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Drop rows of later sheets that repeat the first sheet inside the
    date range covered by both. Returns (frame, report)."""
    report = {"applied": False, "rows_dropped": 0,
              "overlap_window": None, "later_sheet_rows_in_window_not_matched": 0}
    if "_sheet" not in df.columns or df["_sheet"].nunique() < 2:
        return df, report
    sheet_order = list(pd.unique(df["_sheet"]))
    ref_sheet = sheet_order[0]
    ranges = df.groupby("_sheet")["InvoiceDate"].agg(["min", "max"])
    lo, hi = ranges["min"].max(), ranges["max"].min()
    if pd.isna(lo) or pd.isna(hi) or lo > hi:
        return df, report
    key_cols = [c for c in ["Invoice", "StockCode", "Description", "Quantity",
                            "InvoiceDate", "Price", "CustomerID", "Country"]
                if c in df.columns]
    win = df["InvoiceDate"].between(lo, hi)
    tmp = df.loc[win].copy()
    tmp["_occ"] = tmp.groupby(key_cols + ["_sheet"], dropna=False).cumcount()
    ref = tmp.loc[tmp["_sheet"] == ref_sheet, key_cols + ["_occ"]].copy()
    ref["_dup"] = True
    other = tmp.loc[tmp["_sheet"] != ref_sheet].rename_axis("_orig_idx").reset_index()
    merged = other.merge(ref, on=key_cols + ["_occ"], how="left")
    dup_idx = merged.loc[merged["_dup"].notna(), "_orig_idx"].to_numpy()
    report.update(
        applied=True,
        rows_dropped=int(len(dup_idx)),
        overlap_window=[str(lo), str(hi)],
        later_sheet_rows_in_window_not_matched=int(len(other) - len(dup_idx)),
    )
    return df.drop(index=dup_idx), report


def _is_non_product(code: pd.Series) -> pd.Series:
    return code.isin(NON_PRODUCT_CODES) | code.str.startswith(NON_PRODUCT_PREFIXES)


def prepare(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Standardise types and add classification flags. Does not delete rows
    except the optional cross-sheet duplicate removal reported in the dict."""
    d = _standardize_columns(df)
    d["Invoice"] = d["Invoice"].astype(str).str.strip()
    d["StockCode"] = d["StockCode"].astype(str).str.strip().str.upper()
    d["Quantity"] = pd.to_numeric(d["Quantity"], errors="coerce")
    d["Price"] = pd.to_numeric(d["Price"], errors="coerce")
    d["InvoiceDate"] = pd.to_datetime(d["InvoiceDate"], errors="coerce")
    d["CustomerID"] = (pd.to_numeric(d["CustomerID"], errors="coerce")
                       .round().astype("Int64").astype("string"))
    d, overlap_report = _drop_cross_sheet_duplicates(d)
    if "_sheet" in d.columns:
        d = d.drop(columns="_sheet")

    d["line_value"] = d["Quantity"] * d["Price"]
    d["is_cancellation"] = d["Invoice"].str.upper().str.startswith("C")
    d["valid_sale"] = (~d["is_cancellation"]) & (d["Quantity"] > 0) & (d["Price"] > 0)
    d["supported_cancel"] = d["is_cancellation"] & (d["Quantity"] < 0) & (d["Price"] > 0)
    d["unsupported_cancel"] = d["is_cancellation"] & ~d["supported_cancel"]
    d["other_excluded"] = (~d["is_cancellation"]) & ~d["valid_sale"]
    d["is_non_product"] = _is_non_product(d["StockCode"])
    return d, overlap_report


# --------------------------------------------------------------------------
# Cancellation matching (ledger, so a unit is never cancelled twice)
# --------------------------------------------------------------------------
def match_cancellations(valid_sales: pd.DataFrame,
                        cancels: pd.DataFrame) -> pd.DataFrame:
    """Add cancel_units, matched_units, unmatched_units, match_status.

    Allocation: for each (CustomerID, StockCode), cancellations are processed
    in date order; each consumes remaining quantity from the most recent
    purchases dated on or before the cancellation.
    """
    c = cancels.copy()
    c["cancel_units"] = -c["Quantity"]
    c["matched_units"] = 0.0
    keys = ["CustomerID", "StockCode"]

    eligible = c[c["CustomerID"].notna() & c["InvoiceDate"].notna()]
    if len(eligible) and len(valid_sales):
        key_pairs = eligible[keys].drop_duplicates()
        originals = valid_sales.dropna(subset=["CustomerID", "InvoiceDate"])
        originals = originals.merge(key_pairs, on=keys, how="inner")
        orig_groups = {k: g.sort_values("InvoiceDate", kind="stable")
                       for k, g in originals.groupby(keys)}
        for key, cg in eligible.sort_values("InvoiceDate", kind="stable").groupby(keys, sort=False):
            og = orig_groups.get(key)
            if og is None:
                continue
            capacity = og["Quantity"].to_numpy(dtype=float).copy()
            odates = og["InvoiceDate"].to_numpy()
            for idx, cdate, units in zip(cg.index, cg["InvoiceDate"].to_numpy(),
                                         cg["cancel_units"].to_numpy(dtype=float)):
                remaining = units
                upto = np.searchsorted(odates, cdate, side="right")
                for j in range(upto - 1, -1, -1):
                    if remaining <= 0:
                        break
                    take = min(capacity[j], remaining)
                    if take > 0:
                        capacity[j] -= take
                        remaining -= take
                c.loc[idx, "matched_units"] = units - remaining

    c["unmatched_units"] = c["cancel_units"] - c["matched_units"]
    full = np.isclose(c["unmatched_units"], 0.0)
    none = np.isclose(c["matched_units"], 0.0)
    c["match_status"] = np.select([full, none], ["matched", "unmatched"], "partial")
    c["unmatched_reason"] = np.where(
        c["match_status"] == "matched", "",
        np.where(c["CustomerID"].isna(), "no_customer_id",
                 np.where(none, "no_prior_purchase_found", "units_exceed_prior_purchases")))
    return c


# --------------------------------------------------------------------------
# Main analysis
# --------------------------------------------------------------------------
@dataclass
class CancellationAnalysis:
    product_table: pd.DataFrame
    rank_changes: pd.DataFrame
    cancellation_lines: pd.DataFrame
    totals: dict
    summary: dict
    assumptions: list = field(default_factory=lambda: list(ASSUMPTIONS))
    limitations: list = field(default_factory=lambda: list(LIMITATIONS))


def analyze(df: pd.DataFrame,
            unmatched_policy: str = "include",
            exclude_non_product: bool = False) -> CancellationAnalysis:
    """Run Method A vs Method B on `df` (raw or Task-2-processed records)."""
    if unmatched_policy not in ("include", "matched_only"):
        raise ValueError("unmatched_policy must be 'include' or 'matched_only'")

    d, overlap_report = prepare(df)
    rows_in = len(d)
    non_product_rows = int(d["is_non_product"].sum())
    if exclude_non_product:
        d = d[~d["is_non_product"]]

    valid = d[d["valid_sale"]]
    supported = d[d["supported_cancel"]]
    matched = match_cancellations(valid, supported)

    # value of cancellation lines (negative numbers)
    matched["cancel_value_full"] = matched["line_value"]
    matched["matched_value"] = -matched["matched_units"] * matched["Price"]
    matched["unmatched_value"] = matched["cancel_value_full"] - matched["matched_value"]
    matched["method_b_value"] = (matched["cancel_value_full"]
                                 if unmatched_policy == "include"
                                 else matched["matched_value"])

    # ---- double-counting guards -------------------------------------------
    assert valid.index.is_unique and matched.index.is_unique, "duplicate row index"
    assert not set(valid.index) & set(matched.index), "a line is in both A and cancellations"
    assert not valid["is_cancellation"].any(), "cancellation row leaked into Method A"
    assert (matched["matched_units"] <= matched["cancel_units"] + 1e-9).all()

    # ---- per-product aggregation -----------------------------------------
    a = valid.groupby("StockCode").agg(
        sales_A=("line_value", "sum"),
        units_sold=("Quantity", "sum"),
        sale_lines=("Quantity", "size"),
    )
    c = matched.groupby("StockCode").agg(
        cancel_lines=("cancel_units", "size"),
        cancelled_units=("cancel_units", "sum"),
        matched_cancel_value=("matched_value", "sum"),
        unmatched_cancel_value=("unmatched_value", "sum"),
        cancellation_impact=("method_b_value", "sum"),
    )
    tbl = a.join(c, how="outer")
    num_cols = [col for col in tbl.columns]
    tbl[num_cols] = tbl[num_cols].fillna(0.0)
    tbl["sales_B"] = tbl["sales_A"] + tbl["cancellation_impact"]
    tbl["impact_pct_of_A"] = np.where(tbl["sales_A"] > 0,
                                      tbl["cancellation_impact"] / tbl["sales_A"] * 100,
                                      np.nan)

    desc = (d.dropna(subset=["Description"])
              .groupby("StockCode")["Description"]
              .agg(lambda s: s.mode().iloc[0] if len(s.mode()) else None))
    tbl["description"] = desc.reindex(tbl.index)
    tbl["is_non_product"] = _is_non_product(pd.Series(tbl.index, index=tbl.index))

    tbl["rank_A"] = tbl["sales_A"].rank(method="min", ascending=False).astype(int)
    tbl["rank_B"] = tbl["sales_B"].rank(method="min", ascending=False).astype(int)
    tbl["rank_change"] = tbl["rank_A"] - tbl["rank_B"]  # >0: moves up under B
    tbl["rank_changed"] = tbl["rank_change"] != 0
    tbl = tbl.reset_index().rename(columns={"StockCode": "stock_code"})
    tbl = tbl[["stock_code", "description", "is_non_product",
               "sales_A", "sales_B", "cancellation_impact", "impact_pct_of_A",
               "matched_cancel_value", "unmatched_cancel_value",
               "units_sold", "cancelled_units", "sale_lines", "cancel_lines",
               "rank_A", "rank_B", "rank_change", "rank_changed"]]
    tbl = tbl.sort_values(["rank_A", "stock_code"]).reset_index(drop=True)

    # ---- reconciliation ---------------------------------------------------
    total_a = float(tbl["sales_A"].sum())
    total_b = float(tbl["sales_B"].sum())
    diff = total_b - total_a
    assert np.isclose(diff, matched["method_b_value"].sum(), rtol=1e-9, atol=1e-6), \
        "Method B - Method A does not reconcile to included cancellation value"
    assert np.isclose(diff, tbl["cancellation_impact"].sum(), rtol=1e-9, atol=1e-6)

    rank_changes = (tbl[tbl["rank_changed"]]
                    .assign(abs_rank_change=lambda x: x["rank_change"].abs())
                    .sort_values(["abs_rank_change", "sales_A"], ascending=[False, False])
                    .drop(columns="abs_rank_change")
                    .reset_index(drop=True))

    rho = (tbl["rank_A"].corr(tbl["rank_B"], method="spearman")
           if len(tbl) > 1 else np.nan)

    totals = {
        "method_A_total_sales": total_a,
        "method_B_total_sales": total_b,
        "difference_B_minus_A": diff,
        "difference_pct_of_A": (diff / total_a * 100) if total_a else None,
        "matched_cancellation_value": float(matched["matched_value"].sum()),
        "unmatched_cancellation_value": float(matched["unmatched_value"].sum()),
        "unmatched_policy": unmatched_policy,
    }
    status_counts = matched["match_status"].value_counts().to_dict()
    reason_counts = matched.loc[matched["unmatched_reason"] != "", "unmatched_reason"] \
        .value_counts().to_dict()
    summary = {
        "rows_input_after_overlap_removal": int(rows_in),
        "cross_sheet_overlap": overlap_report,
        "non_product_rows_flagged": non_product_rows,
        "non_product_rows_excluded": non_product_rows if exclude_non_product else 0,
        "valid_sale_lines": int(len(valid)),
        "cancellation_lines_total": int(d["is_cancellation"].sum()),
        "cancellation_invoices": int(d.loc[d["is_cancellation"], "Invoice"].nunique()),
        "cancellation_lines_supported": int(len(matched)),
        "cancellation_lines_unsupported_excluded": int(d["unsupported_cancel"].sum()),
        "non_cancellation_lines_excluded_as_invalid": int(d["other_excluded"].sum()),
        "cancel_match_status_lines": {k: int(v) for k, v in status_counts.items()},
        "unmatched_reasons_lines": {k: int(v) for k, v in reason_counts.items()},
        "cancelled_units_total": float(matched["cancel_units"].sum()),
        "cancelled_units_matched": float(matched["matched_units"].sum()),
        "cancelled_units_unmatched": float(matched["unmatched_units"].sum()),
        "products_total": int(len(tbl)),
        "products_rank_changed": int(tbl["rank_changed"].sum()),
        "products_with_cancellations": int((tbl["cancel_lines"] > 0).sum()),
        "products_negative_sales_B": int((tbl["sales_B"] < 0).sum()),
        "spearman_rank_correlation_A_vs_B": None if pd.isna(rho) else float(rho),
    }
    return CancellationAnalysis(tbl, rank_changes, matched, totals, summary)


# --------------------------------------------------------------------------
# Output
# --------------------------------------------------------------------------
def build_report(result: CancellationAnalysis, top_n: int = 15) -> str:
    t, s = result.totals, result.summary
    lines = ["# Cancellation impact analysis", "",
             "## Totals (from the records analysed)",
             f"- Method A total sales: {t['method_A_total_sales']:,.2f}",
             f"- Method B total sales: {t['method_B_total_sales']:,.2f}",
             f"- Difference (B - A): {t['difference_B_minus_A']:,.2f}"
             + (f" ({t['difference_pct_of_A']:.2f}% of A)" if t["difference_pct_of_A"] is not None else ""),
             f"- Matched cancellation value: {t['matched_cancellation_value']:,.2f}",
             f"- Unmatched cancellation value: {t['unmatched_cancellation_value']:,.2f}",
             f"- Unmatched policy used: {t['unmatched_policy']}", "",
             "## Counts"]
    for k, v in s.items():
        lines.append(f"- {k}: {v}")
    cols = ["stock_code", "description", "sales_A", "sales_B",
            "cancellation_impact", "rank_A", "rank_B", "rank_change"]
    lines += ["", f"## Largest rank changes (top {top_n})",
              result.rank_changes.head(top_n)[cols].to_string(index=False),
              "", f"## Largest cancellation impact (top {top_n}, most negative)",
              result.product_table.nsmallest(top_n, "cancellation_impact")[cols]
              .to_string(index=False),
              "", "## Assumptions"]
    lines += [f"{i}. {a}" for i, a in enumerate(result.assumptions, 1)]
    lines += ["", "## Limitations"]
    lines += [f"{i}. {x}" for i, x in enumerate(result.limitations, 1)]
    return "\n".join(lines)


def save_results(result: CancellationAnalysis, out_dir: str | Path) -> dict:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    paths = {
        "product_table": out / "product_sales_method_A_vs_B.csv",
        "rank_changes": out / "products_with_rank_change.csv",
        "cancellation_lines": out / "cancellation_lines_with_match_status.csv",
        "summary": out / "cancellation_summary.json",
        "report": out / "cancellation_report.md",
    }
    result.product_table.to_csv(paths["product_table"], index=False)
    result.rank_changes.to_csv(paths["rank_changes"], index=False)
    keep = ["Invoice", "StockCode", "Description", "Quantity", "InvoiceDate",
            "Price", "CustomerID", "cancel_units", "matched_units",
            "unmatched_units", "match_status", "unmatched_reason",
            "cancel_value_full", "matched_value", "unmatched_value",
            "method_b_value"]
    result.cancellation_lines[[c for c in keep if c in result.cancellation_lines.columns]] \
        .to_csv(paths["cancellation_lines"], index=False)
    paths["summary"].write_text(json.dumps(
        {"totals": result.totals, "summary": result.summary,
         "assumptions": result.assumptions, "limitations": result.limitations},
        indent=2, default=str))
    paths["report"].write_text(build_report(result))
    return {k: str(v) for k, v in paths.items()}


def main(argv: Optional[list[str]] = None) -> None:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--input", required=True,
                   help="zip/xlsx/csv/parquet with the dataset (raw or processed)")
    p.add_argument("--out-dir", default="data/processed/cancellation_analysis")
    p.add_argument("--unmatched-policy", choices=["include", "matched_only"],
                   default="include")
    p.add_argument("--exclude-non-product", action="store_true")
    p.add_argument("--top", type=int, default=15)
    args = p.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    result = analyze(load_raw_dataset(args.input),
                     unmatched_policy=args.unmatched_policy,
                     exclude_non_product=args.exclude_non_product)
    paths = save_results(result, args.out_dir)
    print(build_report(result, top_n=args.top))
    print("\nSaved:", json.dumps(paths, indent=2))


if __name__ == "__main__":
    main()