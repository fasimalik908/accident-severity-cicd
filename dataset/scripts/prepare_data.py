# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/prepare_data.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Validate the raw Phase 2 sample; run Phase 3 only with explicit --clean.

Run: python -m src.prepare_data
For split-first statistical imputation and ten features: python -m src.prepare_data --clean
"""
import json
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq

from src.config import DATA_DIR, PROJECT_ROOT, RAW_SAMPLE_STEM, SAMPLE_SIZE

REPORT_DIR = PROJECT_ROOT / "reports" / "phase2"


def main():
    manifest = json.loads((REPORT_DIR / "sampling_manifest.json").read_text(encoding="utf-8"))
    path = DATA_DIR / "raw" / f"{RAW_SAMPLE_STEM}.parquet"
    # Arrow-backed strings avoid the high memory overhead of Python object strings.
    frame = pd.read_parquet(path, dtype_backend="pyarrow")
    assert len(frame) == SAMPLE_SIZE and len(frame.columns) >= 35
    assert frame.columns.is_unique
    schema = pq.read_schema(path)
    original_columns = [field["name"] for field in manifest["shards"][0]["schema"]]
    assert list(frame.columns) == original_columns, "Original columns were changed"
    assert frame["Severity"].notna().all()
    assert set(frame["Severity"].unique()) == {1, 2, 3, 4}

    missing = frame.isna().sum()
    memory = frame.memory_usage(index=False, deep=True)
    column_report = pd.DataFrame({
        "column": frame.columns,
        "arrow_dtype": [str(field.type) for field in schema],
        "pandas_dtype": [str(dtype) for dtype in frame.dtypes],
        "missing_count": missing.to_numpy(),
        "missing_percentage": (100 * missing / len(frame)).to_numpy(),
        "memory_bytes": memory.to_numpy(),
    })
    column_report.to_csv(REPORT_DIR / "column_validation.csv", index=False)
    statistics = frame.describe(include="all").transpose()
    statistics.to_csv(REPORT_DIR / "descriptive_statistics.csv")
    source_counts = {
        label: sum(shard["source_severity_counts"][str(label)] for shard in manifest["shards"])
        for label in range(1, 5)
    }
    source_total = sum(source_counts.values())
    counts = frame["Severity"].value_counts().sort_index()
    distribution = pd.DataFrame({
        "Severity": list(range(1, 5)),
        "sample_count": [int(counts[label]) for label in range(1, 5)],
        "source_count": [source_counts[label] for label in range(1, 5)],
    })
    distribution["sample_percentage"] = 100 * distribution["sample_count"] / len(frame)
    distribution["source_percentage"] = 100 * distribution["source_count"] / source_total
    distribution["difference_pp"] = distribution["sample_percentage"] - distribution["source_percentage"]
    distribution.to_csv(REPORT_DIR / "severity_distribution.csv", index=False)

    summary = {
        "rows": len(frame), "columns": len(frame.columns),
        "column_names": list(frame.columns),
        "source_rows_scanned": source_total, "source_shards": len(manifest["shards"]),
        "missing_cells": int(missing.sum()),
        "columns_with_missing_values": int((missing > 0).sum()),
        "rows_with_missing_values": int(frame.isna().any(axis=1).sum()),
        "duplicate_rows": int(frame.duplicated().sum()),
        "duplicate_IDs": int(frame["ID"].duplicated().sum()),
        "missing_IDs": int(frame["ID"].isna().sum()),
        "dataframe_memory_bytes": int(frame.memory_usage(index=True, deep=True).sum()),
        "dataframe_backend": "pandas Arrow extension dtypes; not Python object strings",
        "class_labels": [1, 2, 3, 4], "label_mapping_changed": False,
        "raw_columns_preserved": True, "cleaning_performed": False,
        "train_test_split_created": False,
        "maximum_absolute_distribution_difference_pp": float(distribution["difference_pp"].abs().max()),
    }
    (REPORT_DIR / "validation_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Dataset shape: {frame.shape}")
    print(f"Source rows scanned: {source_total:,} across all seven shards")
    print("\nColumn names, dtypes, null counts, null percentages and memory:")
    print(column_report.to_string(index=False))
    print("\nSeverity distribution (actual sample versus full source):")
    print(distribution.to_string(index=False))
    print(f"\nFull-row duplicates: {summary['duplicate_rows']}; duplicate IDs: {summary['duplicate_IDs']}")
    print(f"Missing cells: {summary['missing_cells']:,}; columns with missing values: "
          f"{summary['columns_with_missing_values']}")
    print(f"Arrow-backed pandas memory: {summary['dataframe_memory_bytes']:,} bytes")
    print("\nNumeric descriptive statistics:")
    print(frame.select_dtypes(include="number").describe().transpose().to_string())
    print("Descriptive statistics saved to reports/phase2/descriptive_statistics.csv")
    print("Raw validation PASSED; missing values are preserved for Phase 3.")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Validate raw data, or run Phase 3 cleaning explicitly")
    parser.add_argument("--clean", action="store_true", help="Run split-first cleaning and exactly ten new features")
    arguments = parser.parse_args()
    if arguments.clean:
        from src.clean_data import main as clean_main
        clean_main()
    else:
        main()
