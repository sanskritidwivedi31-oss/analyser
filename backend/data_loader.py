"""
Dataset loading module for the Online Retail II workbook.

Reads online_retail_II.xlsx directly from data/raw/online_retail_II.zip
(nothing is extracted to disk), loads every worksheet with pandas, and
combines them into one DataFrame with a source_sheet column.

No cleaning is performed: no rows are dropped, no values are changed,
no columns are renamed or retyped in the returned data.
"""

from __future__ import annotations

import io
import zipfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import pandas as pd

# Resolve the default ZIP path relative to the repo root, so the module works
# no matter which directory it is run from.
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ZIP_PATH = REPO_ROOT / "data" / "raw" / "online_retail_II.zip"
DEFAULT_EXCEL_NAME = "online_retail_II.xlsx"
SOURCE_COLUMN = "source_sheet"


# --------------------------------------------------------------------------- #
# Custom errors
# --------------------------------------------------------------------------- #
class DatasetLoadError(Exception):
    """Base class for all dataset loading errors."""


class ZipFileMissingError(DatasetLoadError):
    """The ZIP archive does not exist (or is not a valid ZIP)."""


class ExcelFileMissingError(DatasetLoadError):
    """The expected Excel file is not inside the ZIP archive."""


class WorksheetNotFoundError(DatasetLoadError):
    """A requested worksheet name does not exist in the workbook."""


# --------------------------------------------------------------------------- #
# Reading the workbook
# --------------------------------------------------------------------------- #
def read_excel_bytes_from_zip(
    zip_path: Path = DEFAULT_ZIP_PATH,
    excel_name: str = DEFAULT_EXCEL_NAME,
) -> bytes:
    """Return the raw bytes of the Excel file inside the ZIP (no extraction to disk)."""
    zip_path = Path(zip_path)

    if not zip_path.is_file():
        raise ZipFileMissingError(f"ZIP file not found: {zip_path}")
    if not zipfile.is_zipfile(zip_path):
        raise ZipFileMissingError(f"File exists but is not a valid ZIP archive: {zip_path}")

    with zipfile.ZipFile(zip_path) as zf:
        bad_member = zf.testzip()  # CRC integrity check
        if bad_member is not None:
            raise DatasetLoadError(f"Corrupted member inside ZIP: {bad_member}")

        # Match by base name only, ignoring any folder prefix inside the archive.
        # Reading into memory (never extracting) also avoids path-traversal issues.
        matches = [
            info for info in zf.infolist()
            if not info.is_dir() and Path(info.filename).name.lower() == excel_name.lower()
        ]
        if not matches:
            available = [i.filename for i in zf.infolist() if not i.is_dir()]
            raise ExcelFileMissingError(
                f"'{excel_name}' not found inside {zip_path.name}. "
                f"Files in archive: {available}"
            )
        return zf.read(matches[0])


def load_workbook_sheets(
    zip_path: Path = DEFAULT_ZIP_PATH,
    excel_name: str = DEFAULT_EXCEL_NAME,
    sheet_names: Optional[List[str]] = None,
) -> Tuple[Dict[str, pd.DataFrame], List[str]]:
    """
    Load worksheets from the workbook inside the ZIP.

    Parameters
    ----------
    sheet_names : optional list of worksheet names to load. If None, every
                  worksheet is loaded. A name that does not exist raises
                  WorksheetNotFoundError.

    Returns
    -------
    (frames, all_sheet_names)
        frames           : {sheet name: DataFrame}, in workbook order
        all_sheet_names  : every worksheet name found in the workbook
    """
    raw = read_excel_bytes_from_zip(zip_path, excel_name)

    try:
        xls = pd.ExcelFile(io.BytesIO(raw), engine="openpyxl")
    except Exception as exc:  # corrupted / not really an xlsx
        raise DatasetLoadError(f"Could not open '{excel_name}' as an Excel workbook: {exc}") from exc

    all_sheets = list(xls.sheet_names)

    if sheet_names is None:
        to_load = all_sheets
    else:
        missing = [s for s in sheet_names if s not in all_sheets]
        if missing:
            raise WorksheetNotFoundError(
                f"Worksheet(s) not found: {missing}. Available worksheets: {all_sheets}"
            )
        to_load = list(sheet_names)

    # Default read_excel behaviour: values are kept exactly as stored in the file.
    frames = {name: xls.parse(sheet_name=name) for name in to_load}
    return frames, all_sheets


def combine_sheets(frames: Dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Stack worksheets into one DataFrame, tagging each row with its source sheet."""
    tagged = []
    for name, df in frames.items():
        part = df.copy()
        part[SOURCE_COLUMN] = name
        tagged.append(part)
    # ignore_index only renumbers the row index; no data is touched.
    return pd.concat(tagged, ignore_index=True)


def load_dataset(
    zip_path: Path = DEFAULT_ZIP_PATH,
    excel_name: str = DEFAULT_EXCEL_NAME,
    sheet_names: Optional[List[str]] = None,
) -> Tuple[pd.DataFrame, Dict[str, pd.DataFrame], List[str]]:
    """Convenience wrapper: returns (combined_df, per_sheet_frames, all_sheet_names)."""
    frames, all_sheets = load_workbook_sheets(zip_path, excel_name, sheet_names)
    return combine_sheets(frames), frames, all_sheets


# --------------------------------------------------------------------------- #
# Read-only inspection helpers (none of these modify the DataFrame)
# --------------------------------------------------------------------------- #
def _find_column(df: pd.DataFrame, candidates: List[str]) -> Optional[str]:
    """Find a column by case/space/underscore-insensitive name."""
    norm = lambda s: str(s).replace(" ", "").replace("_", "").lower()
    lookup = {norm(c): c for c in df.columns}
    for cand in candidates:
        if norm(cand) in lookup:
            return lookup[norm(cand)]
    return None


def column_summary(df: pd.DataFrame) -> pd.DataFrame:
    """Column names, dtypes and missing-value counts."""
    return pd.DataFrame({
        "dtype": df.dtypes.astype(str),
        "missing": df.isna().sum(),
        "missing_%": (df.isna().mean() * 100).round(2),
    })


def cancellation_mask(df: pd.DataFrame) -> pd.Series:
    """Boolean mask of rows whose Invoice starts with 'C' (read-only flag, nothing removed)."""
    col = _find_column(df, ["Invoice", "InvoiceNo"])
    if col is None:
        raise DatasetLoadError(f"No Invoice column found. Columns: {list(df.columns)}")
    # Invoice is stored as a mix of numbers and text, so compare on a string view only.
    return df[col].astype("string").str.startswith("C", na=False)


def invoice_date_range(df: pd.DataFrame) -> Tuple[pd.Timestamp, pd.Timestamp]:
    """Min and max invoice date (computed on a temporary parsed view; df is untouched)."""
    col = _find_column(df, ["InvoiceDate"])
    if col is None:
        raise DatasetLoadError(f"No InvoiceDate column found. Columns: {list(df.columns)}")
    dates = pd.to_datetime(df[col], errors="coerce")
    return dates.min(), dates.max()