from dataclasses import dataclass
import re
import warnings
import numpy as np
import pandas as pd

DEFAULT_PRODUCT_PATTERN = r"^\d{5}[A-Za-z]*$"

@dataclass
class PeriodChangeResult:
    basis: str
    summary: dict
    comparison: pd.DataFrame
    top_increasing: pd.DataFrame
    top_decreasing: pd.DataFrame

def add_line_sales(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["line_sales"] = out["Quantity"] * out["Price"]
    return out

def safe_pct_change(current: pd.Series, previous: pd.Series) -> pd.Series:
    prev_abs = previous.abs()
    diff = np.where(previous < 0, current, current - previous)
    pct = np.where(prev_abs == 0, np.nan, (diff / prev_abs) * 100.0)
    return pd.Series(pct, index=current.index, dtype="float64")

def _filter_period(df: pd.DataFrame, period: tuple[str, str]) -> pd.DataFrame:
    start = pd.to_datetime(period[0])
    end = pd.to_datetime(period[1])
    if len(str(period[1]).strip()) <= 10:
        end = end + pd.Timedelta(days=1) - pd.Timedelta(microseconds=1)
    if end < start:
        raise ValueError(f"End date {period[1]} is before start date {period[0]}")
    dates = pd.to_datetime(df["InvoiceDate"])
    return df[(dates >= start) & (dates <= end)].copy()

def analyze_period_change(
    sales: pd.DataFrame,
    previous_period: tuple[str, str],
    current_period: tuple[str, str],
    cancellations: pd.DataFrame | None = None,
    basis: str = "gross",
    top_n: int = 10,
    product_code_pattern: str | None = DEFAULT_PRODUCT_PATTERN,
) -> PeriodChangeResult:
    if basis not in ("gross", "net"):
        raise ValueError(f"Invalid basis '{basis}'. Must be 'gross' or 'net'.")
    if basis == "net" and cancellations is None:
        raise ValueError("cancellations DataFrame is required when basis='net'.")

    p1_start, p1_end = pd.to_datetime(previous_period[0]), pd.to_datetime(previous_period[1])
    p2_start, p2_end = pd.to_datetime(current_period[0]), pd.to_datetime(current_period[1])
    if p1_end < p1_start or p2_end < p2_start:
        raise ValueError("Period end date cannot be before start date.")

    if max(p1_start, p2_start) <= min(p1_end, p2_end):
        warnings.warn("Previous and current periods overlap.", UserWarning)

    if abs((p1_end - p1_start).days - (p2_end - p2_start).days) > 2:
        warnings.warn("Previous and current periods differ in length.", UserWarning)

    gross_prev_df = add_line_sales(_filter_period(sales, previous_period))
    gross_curr_df = add_line_sales(_filter_period(sales, current_period))

    gross_prev_df["StockCode"] = gross_prev_df["StockCode"].astype(str).str.strip()
    gross_curr_df["StockCode"] = gross_curr_df["StockCode"].astype(str).str.strip()

    excluded_codes = []
    excluded_prev_sales = 0.0
    excluded_curr_sales = 0.0
    if product_code_pattern:
        mask_p = gross_prev_df["StockCode"].str.match(product_code_pattern, na=False).astype(bool)
        mask_c = gross_curr_df["StockCode"].str.match(product_code_pattern, na=False).astype(bool)
        excluded_codes = sorted(
            set(gross_prev_df.loc[~mask_p, "StockCode"]).union(set(gross_curr_df.loc[~mask_c, "StockCode"]))
        )
        excluded_prev_sales = float(gross_prev_df.loc[~mask_p, "line_sales"].sum())
        excluded_curr_sales = float(gross_curr_df.loc[~mask_c, "line_sales"].sum())
        gross_prev_df = gross_prev_df.loc[mask_p].copy()
        gross_curr_df = gross_curr_df.loc[mask_c].copy()

    g_prev_gross = gross_prev_df.groupby("StockCode")["line_sales"].sum().rename("gross_previous")
    g_curr_gross = gross_curr_df.groupby("StockCode")["line_sales"].sum().rename("gross_current")

    canc_prev_total = 0.0
    canc_curr_total = 0.0
    if cancellations is not None:
        c_prev_df = add_line_sales(_filter_period(cancellations, previous_period))
        c_curr_df = add_line_sales(_filter_period(cancellations, current_period))
        c_prev_df["StockCode"] = c_prev_df["StockCode"].astype(str).str.strip()
        c_curr_df["StockCode"] = c_curr_df["StockCode"].astype(str).str.strip()
        if product_code_pattern:
            c_prev_df = c_prev_df.loc[c_prev_df["StockCode"].str.match(product_code_pattern, na=False).astype(bool)]
            c_curr_df = c_curr_df.loc[c_curr_df["StockCode"].str.match(product_code_pattern, na=False).astype(bool)]
        g_prev_canc = c_prev_df.groupby("StockCode")["line_sales"].sum().rename("canc_previous")
        g_curr_canc = c_curr_df.groupby("StockCode")["line_sales"].sum().rename("canc_current")
        canc_prev_total = float(g_prev_canc.sum())
        canc_curr_total = float(g_curr_canc.sum())
    else:
        empty_idx = pd.Index([], name="StockCode", dtype="object")
        g_prev_canc = pd.Series(dtype="float64", index=empty_idx, name="canc_previous")
        g_curr_canc = pd.Series(dtype="float64", index=empty_idx, name="canc_current")

    comp = pd.concat([g_prev_gross, g_curr_gross, g_prev_canc, g_curr_canc], axis=1).fillna(0.0)
    comp.index.name = "StockCode"
    comp = comp.reset_index()

    desc_map = (
        pd.concat([gross_curr_df[["StockCode", "Description_clean"]], gross_prev_df[["StockCode", "Description_clean"]]])
        .drop_duplicates("StockCode")
        .set_index("StockCode")["Description_clean"]
    )
    comp["Description_clean"] = comp["StockCode"].map(desc_map).fillna("UNKNOWN")

    comp["net_previous"] = comp["gross_previous"] + comp["canc_previous"]
    comp["net_current"] = comp["gross_current"] + comp["canc_current"]

    comp["gross_rank"] = comp["gross_current"].rank(ascending=False, method="min").astype(int)
    comp["net_rank"] = comp["net_current"].rank(ascending=False, method="min").astype(int)
    comp["rank_shift"] = comp["gross_rank"] - comp["net_rank"]

    if basis == "net":
        comp["sales_previous"] = comp["net_previous"]
        comp["sales_current"] = comp["net_current"]
    else:
        comp["sales_previous"] = comp["gross_previous"]
        comp["sales_current"] = comp["gross_current"]

    comp["abs_change"] = comp["sales_current"] - comp["sales_previous"]
    comp["pct_change"] = safe_pct_change(comp["sales_current"], comp["sales_previous"])

    def _status(row):
        if row["sales_previous"] == 0 and row["sales_current"] != 0:
            return "new_in_current_period"
        if row["sales_current"] == 0 and row["sales_previous"] != 0:
            return "absent_from_current_period"
        return "active_both_periods"

    comp["status"] = comp.apply(_status, axis=1)

    total_prev = float(comp["sales_previous"].sum())
    total_curr = float(comp["sales_current"].sum())
    total_change = total_curr - total_prev

    if total_change == 0:
        comp["contribution_to_change_pct"] = np.nan
        contrib_sum_100 = True
    else:
        comp["contribution_to_change_pct"] = (comp["abs_change"] / total_change) * 100.0
        contrib_sum_100 = bool(np.isclose(comp["contribution_to_change_pct"].sum(), 100.0))

    comp = comp.reindex(comp["abs_change"].abs().sort_values(ascending=False).index).reset_index(drop=True)

    top_inc = comp[comp["abs_change"] > 0].sort_values("abs_change", ascending=False).head(top_n).reset_index(drop=True)
    top_dec = comp[comp["abs_change"] < 0].sort_values("abs_change", ascending=True).head(top_n).reset_index(drop=True)

    rank_drops = comp[comp["rank_shift"] < 0].sort_values("rank_shift", ascending=True)
    biggest_rank_drop = None
    if not rank_drops.empty:
        top_drop = rank_drops.iloc[0]
        biggest_rank_drop = {
            "StockCode": top_drop["StockCode"],
            "Description": top_drop["Description_clean"],
            "gross_current": round(float(top_drop["gross_current"]), 2),
            "net_current": round(float(top_drop["net_current"]), 2),
            "cancellation_loss": round(float(top_drop["canc_current"]), 2),
            "gross_rank": int(top_drop["gross_rank"]),
            "net_rank": int(top_drop["net_rank"]),
            "rank_shift": int(top_drop["rank_shift"]),
        }

    summary = {
        "total_sales_previous": round(total_prev, 2),
        "total_sales_current": round(total_curr, 2),
        "total_abs_change": round(total_change, 2),
        "total_pct_change": round(((total_change / abs(total_prev)) * 100.0), 2) if total_prev != 0 else None,
        "cancellation_drag_previous": round(canc_prev_total, 2),
        "cancellation_drag_current": round(canc_curr_total, 2),
        "contributions_sum_to_100": contrib_sum_100,
        "reconciles": bool(np.isclose(comp["abs_change"].sum(), total_change)),
        "excluded_non_merchandise_codes": excluded_codes,
        "excluded_non_merchandise_sales_previous": round(excluded_prev_sales, 2),
        "excluded_non_merchandise_sales_current": round(excluded_curr_sales, 2),
        "biggest_rank_drop_example": biggest_rank_drop,
    }

    return PeriodChangeResult(
        basis=basis,
        summary=summary,
        comparison=comp,
        top_increasing=top_inc,
        top_decreasing=top_dec,
    )