"""Hand-computed checks for backend/sales_analysis.py (synthetic data; see
the real-data smoke test via the CLI)."""
import sys, warnings
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np
import pandas as pd
import pytest
from backend.sales_analysis import analyze_period_change, add_line_sales, safe_pct_change

A = ("2010-09-01", "2010-09-30")
B = ("2011-09-01", "2011-09-30")


def _rows(rows, cols):
    return pd.DataFrame(rows, columns=cols)

COLS = ["StockCode", "Description_clean", "Quantity", "Price", "InvoiceDate"]
SALES = _rows([
    ("10001", "ALPHA", 10, 2.0, "2010-09-05 10:00"),
    ("10001", "ALPHA", 30, 2.0, "2011-09-05 10:00"),
    ("10001", "ALPHA", 1, 2.0, "2011-09-30 23:59"),    # last minute of end date: included
    ("10001", "ALPHA", 99, 2.0, "2011-10-01 00:00"),   # outside B
    (10002, "BETA", 5, 10.0, "2010-09-06 10:00"),      # int StockCode on purpose
    ("10002", "BETA", 1, 10.0, "2011-09-06 10:00"),
    ("10003", "GAMMA", 4, 5.0, "2011-09-07 10:00"),    # only in B
    ("10004", "DELTA", 3, 10.0, "2010-09-08 10:00"),   # only in A
    ("10005", "EPSILON", 7, 1.0, "2010-09-09 10:00"),
    ("10005", "EPSILON", 7, 1.0, "2011-09-09 10:00"),
    ("POST", "POSTAGE", 1, 15.0, "2010-09-10 10:00"),
    ("POST", "POSTAGE", 1, 5.0, "2011-09-10 10:00"),
], COLS)
CANC = _rows([
    ("10001", "ALPHA", -2, 2.0, "2011-09-15 10:00"),
    ("10002", "BETA", -1, 10.0, "2010-09-10 10:00"),
], COLS)


def test_line_sales():
    assert list(add_line_sales(SALES)["line_sales"][:2]) == [20.0, 60.0]


def test_gross_values_sorting_and_contribution():
    r = analyze_period_change(SALES, A, B, basis="gross")
    c = r.comparison.set_index("StockCode")
    assert c.loc["10001", "abs_change"] == 42          # 62 - 20 (boundary minute in, Oct 1 out)
    assert c.loc["10002", "abs_change"] == -40
    assert r.summary["total_sales_previous"] == 107 and r.summary["total_sales_current"] == 99
    assert r.summary["total_abs_change"] == -8
    # sorted by absolute change
    assert list(r.comparison["StockCode"]) == ["10001", "10002", "10004", "10003", "10005"]
    assert c.loc["10001", "contribution_to_change_pct"] == pytest.approx(-525.0)
    assert c.loc["10002", "contribution_to_change_pct"] == pytest.approx(500.0)
    assert r.summary["contributions_sum_to_100"] and r.summary["reconciles"]


def test_one_period_products_and_safe_pct():
    c = analyze_period_change(SALES, A, B).comparison.set_index("StockCode")
    assert c.loc["10003", "status"] == "new_in_current_period"
    assert np.isnan(c.loc["10003", "pct_change"])           # previous = 0 -> NaN, not inf
    assert c.loc["10004", "status"] == "absent_from_current_period"
    assert c.loc["10004", "pct_change"] == pytest.approx(-100.0)
    assert c.loc["10001", "pct_change"] == pytest.approx(210.0)
    assert not np.isinf(c["pct_change"].dropna()).any()


def test_top_lists():
    r = analyze_period_change(SALES, A, B, top_n=10)
    assert list(r.top_increasing["StockCode"]) == ["10001", "10003"]
    assert list(r.top_decreasing["StockCode"]) == ["10002", "10004"]
    assert len(analyze_period_change(SALES, A, B, top_n=1).top_increasing) == 1


def test_non_merchandise_excluded_but_reported():
    r = analyze_period_change(SALES, A, B)
    assert "POST" not in set(r.comparison["StockCode"])
    assert r.summary["excluded_non_merchandise_codes"] == ["POST"]
    assert r.summary["excluded_non_merchandise_sales_previous"] == 15
    kept = analyze_period_change(SALES, A, B, product_code_pattern=None)
    assert "POST" in set(kept.comparison["StockCode"])


def test_net_vs_gross():
    g = analyze_period_change(SALES, A, B, cancellations=CANC, basis="gross")
    n = analyze_period_change(SALES, A, B, cancellations=CANC, basis="net")
    assert g.basis == "gross" and n.basis == "net"
    assert n.summary["total_sales_previous"] == 97 and n.summary["total_sales_current"] == 95
    nc = n.comparison.set_index("StockCode")
    assert nc.loc["10001", "abs_change"] == 38 and nc.loc["10002", "abs_change"] == -30
    assert g.summary["total_abs_change"] == -8 and n.summary["total_abs_change"] == -2


def test_errors_and_warnings():
    with pytest.raises(ValueError):
        analyze_period_change(SALES, A, B, basis="net")               # no cancellations
    with pytest.raises(ValueError):
        analyze_period_change(SALES, ("2010-09-30", "2010-09-01"), B)  # end before start
    with pytest.raises(ValueError):
        analyze_period_change(SALES, A, B, basis="bogus")
    with pytest.warns(UserWarning, match="overlap"):
        analyze_period_change(SALES, A, ("2010-09-15", "2010-10-14"))
    with pytest.warns(UserWarning, match="differ in length"):
        analyze_period_change(SALES, A, ("2011-09-01", "2011-09-15"))


def test_zero_total_change_is_safe():
    s = _rows([("10001", "A", 1, 1.0, "2010-09-02"), ("10001", "A", 1, 1.0, "2011-09-02")], COLS)
    r = analyze_period_change(s, A, B)
    assert r.comparison["contribution_to_change_pct"].isna().all()
    assert r.summary["total_abs_change"] == 0


def test_safe_pct_negative_previous():
    out = safe_pct_change(pd.Series([10.0]), pd.Series([-20.0]))
    assert out.iloc[0] == pytest.approx(50.0)   # uses |previous|


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q"]))