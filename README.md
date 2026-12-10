# Retail Data Challenge

Read [PS.md](PS.md) for the challenge and [START-HERE.md](START-HERE.md) for the first run.

This repository provides a raw public transaction dataset and a candidate brief for exploring small-business sales operations. It intentionally does not include a cleaned dataset, EDA, preprocessing, feature engineering, trained model, or answer key. Choose one owner decision and build the analysis you need to support it.

## Get the raw data

Download from the UCI page or run:

```bash
python3 scripts/fetch_raw_dataset.py
```

The original official zip archive is included at `data/raw/online_retail_II.zip` (45,622,418 bytes). It contains only `online_retail_II.xlsx`; the archive integrity was checked. It has not been extracted, cleaned, or modified. The fetch script can retrieve another copy. You can also use the dashboard's **Download raw UCI archive** link.

To view the brief locally:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8000>.

## Dataset source

UCI Online Retail II is a real transaction dataset for a UK-based non-store retailer covering 1 December 2009 to 9 December 2011. UCI lists 1,067,371 instances and indicates that missing values are present. Invoice IDs beginning with `C` mark cancellations. The workbook has transaction fields including invoice, product, quantity, date, unit price, customer ID, and country.

- [UCI dataset page, details, citation and license](https://archive.ics.uci.edu/dataset/502/online%2Bretail%2Bii)
- [Official UCI raw archive](https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip)

Citation: Chen, D. (2012). *Online Retail II* [Dataset]. UCI Machine Learning Repository. <https://doi.org/10.24432/C5CG6D>.

UCI lists the dataset under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Keep attribution with any redistributed adapted version.

## Business problem for the candidate

A small-business owner has transaction exports but lacks a clear picture of sales performance, product demand, customer repeat behavior, and data reliability. Investigate what can be answered from this source and clearly state what cannot.

The dashboard frames four candidate questions:

1. What sells, when, and in which countries? How do cancellation and return records change the totals?
2. Which customers return or appear to be slipping away? How does missing customer attribution affect the result?
3. Which data quality issues matter to a decision? What should be fixed, excluded, or retained, and why?
4. Can these transactions support a useful sales forecast? What extra inventory and financial data would be required before making stock or cash recommendations?

Show your data checks, cleaning choices, result and limitations. If you build a forecast, validate on later dates and compare against a baseline.

## Known scope limits

This historical benchmark is from one online giftware retailer and is not representative of all small businesses. It does not include stock-on-hand, inventory receipts, supplier lead times, unit costs, expenses, payroll, taxes, or bank balances. It can support transaction analysis, but it cannot by itself establish profit, cash flow, stockout risk, or a safe reorder quantity. Explain these limits when presenting your result.

## Repository contents

- `index.html` — dashboard-style dataset and candidate brief.
- `scripts/fetch_raw_dataset.py` — downloads the source archive unchanged.
- `data/raw/online_retail_II.zip` — original UCI archive, unmodified.
