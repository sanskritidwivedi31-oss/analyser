from pathlib import Path
import zipfile
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from backend.sales_analysis import analyze_period_change

app = FastAPI(title="Online Retail II Sales Intelligence API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

RAW_ZIP = Path("data/raw/online_retail_II.zip")
CACHE_PARQUET = Path("data/working/combined_raw.parquet")

STATE = {}

def load_dataset():
    CACHE_PARQUET.parent.mkdir(parents=True, exist_ok=True)
    if CACHE_PARQUET.exists():
        df = pd.read_parquet(CACHE_PARQUET)
    else:
        if not RAW_ZIP.exists():
            raise FileNotFoundError(f"Dataset not found at {RAW_ZIP}")
        with zipfile.ZipFile(RAW_ZIP, "r") as zf:
            with zf.open("online_retail_II.xlsx") as f:
                s1 = pd.read_excel(f, sheet_name="Year 2009-2010")
                f.seek(0)
                s2 = pd.read_excel(f, sheet_name="Year 2010-2011")
        df = pd.concat([s1, s2], ignore_index=True)
        df["Invoice"] = df["Invoice"].astype(str)
        df["StockCode"] = df["StockCode"].astype(str)
        df["Description"] = df["Description"].fillna("UNKNOWN").astype(str)
        df["Description_clean"] = df["Description"].str.strip()
        df["Country"] = df["Country"].fillna("UNKNOWN").astype(str)
        df["InvoiceDate"] = pd.to_datetime(df["InvoiceDate"])
        df.to_parquet(CACHE_PARQUET, index=False)

    is_cancel = df["Invoice"].str.startswith("C") | (df["Quantity"] < 0)
    sales_df = df[~is_cancel & (df["Quantity"] > 0) & (df["Price"] > 0)].copy()
    canc_df = df[is_cancel & (df["Price"] > 0)].copy()

    STATE["raw_count"] = len(df)
    STATE["sales_count"] = len(sales_df)
    STATE["canc_count"] = len(canc_df)
    STATE["missing_cust_pct"] = round(df["Customer ID"].isna().mean() * 100, 2)
    STATE["sales"] = sales_df
    STATE["cancellations"] = canc_df

@app.on_event("startup")
def startup_event():
    load_dataset()

@app.get("/api/audit")
def get_audit():
    return {
        "raw_invoice_lines": STATE["raw_count"],
        "valid_sales_lines": STATE["sales_count"],
        "cancellation_lines": STATE["canc_count"],
        "missing_customer_id_pct": STATE["missing_cust_pct"],
        "unit_measured": "Revenue (£) and Invoice Lines",
        "scope_limits": [
            "No unit cost or profit margin data",
            "No current stock-on-hand or inventory receipts",
            "No supplier lead times or return reason codes"
        ]
    }

def _clean_records(df: pd.DataFrame) -> list[dict]:
    return df.replace({np.nan: None, np.inf: None, -np.inf: None}).to_dict(orient="records")

@app.get("/api/sales-change")
def get_sales_change(
    prev_start: str = Query("2010-01-01"),
    prev_end: str = Query("2010-11-30"),
    curr_start: str = Query("2011-01-01"),
    curr_end: str = Query("2011-11-30"),
    basis: str = Query("net", pattern="^(gross|net)$"),
    top_n: int = Query(10, ge=1, le=50),
):
    try:
        res = analyze_period_change(
            sales=STATE["sales"],
            previous_period=(prev_start, prev_end),
            current_period=(curr_start, curr_end),
            cancellations=STATE["cancellations"],
            basis=basis,
            top_n=top_n,
        )
        return {
            "basis": res.basis,
            "summary": res.summary,
            "top_increasing": _clean_records(res.top_increasing),
            "top_decreasing": _clean_records(res.top_decreasing),
            "comparison": _clean_records(res.comparison.head(50)),
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))