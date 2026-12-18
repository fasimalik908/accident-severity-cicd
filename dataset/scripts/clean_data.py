# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/clean_data.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Phase 3 only: split first, fit training imputers, clean, add ten features."""
import gc
import json

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.csv as pacsv

from src.config import (DATA_DIR, ENGINEERED_FEATURES, PROCESSED_SAMPLE_STEM,
                        PROJECT_ROOT, RAW_SAMPLE_STEM, USE_NEW_FEATURES)
from src.download_data import file_sha256
from src.feature_engineering import add_features
from src.preprocessing import TrainingOnlyImputer, index_sha256
from src.split_data import create_or_load_split

REPORT_DIR = PROJECT_ROOT / "reports" / "phase3"


def main():
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    processed_dir = DATA_DIR / "processed"
    processed_dir.mkdir(parents=True, exist_ok=True)
    raw_path = DATA_DIR / "raw" / f"{RAW_SAMPLE_STEM}.parquet"
    phase2 = json.loads((PROJECT_ROOT / "reports" / "phase2" / "sampling_manifest.json").read_text(encoding="utf-8"))
    assert file_sha256(raw_path) == phase2["outputs"][str(raw_path.relative_to(PROJECT_ROOT))]["sha256"]
    raw = pd.read_parquet(raw_path, dtype_backend="pyarrow")
    assert raw.shape == (300_000, 46) and raw.columns.is_unique
    train, test, split_manifest = create_or_load_split(raw, raw_path)
    # IMPORTANT: the split and its files exist before this first fit call.
    imputer = TrainingOnlyImputer().fit(raw.iloc[train])
    assert imputer.parameters_["fit_rows"] == 240_000
    assert imputer.parameters_["fit_index_sha256"] == index_sha256(train)
    parameter_path = processed_dir / "imputation_parameters.json"
    imputer.save(parameter_path)
    frozen_parameters = json.dumps(imputer.parameters_, sort_keys=True)
    print("Imputer fitted on 240,000 TRAIN rows only; parameters saved.", flush=True)
    cleaned = imputer.transform(raw)
    assert json.dumps(imputer.parameters_, sort_keys=True) == frozen_parameters
    final = add_features(cleaned)
    del cleaned
    gc.collect()
    assert final.shape == (300_000, 56)
    assert list(final.columns[:46]) == list(raw.columns)
    assert list(final.columns[46:]) == ENGINEERED_FEATURES
    assert final["ID"].equals(raw["ID"]) and final["Severity"].equals(raw["Severity"])
    assert not final.isna().any().any()

    # Source row identity and split membership are SIDECARS, not extra features.
    membership = pd.read_parquet(DATA_DIR / "splits" / "split_membership.parquet")
    audit = membership[["sample_row_index", "ID", "split"]].copy()
    records = []
    for column in raw.columns:
        missing = raw[column].isna()
        if missing.any():
            audit[f"input_missing__{column}"] = missing.to_numpy()
        observed = raw[column].notna()
        changed_observed = observed & ~raw[column].eq(final[column]).fillna(False)
        # Actual source timestamps are all valid, and actual numerics are finite:
        # no observed original cell should be overwritten for this sample.
        assert not changed_observed.any(), f"Observed source values changed: {column}"
    audit["End_Lat_from_Start_Lat"] = (raw["End_Lat"].isna() & raw["Start_Lat"].notna()).to_numpy()
    audit["End_Lng_from_Start_Lng"] = (raw["End_Lng"].isna() & raw["Start_Lng"].notna()).to_numpy()
    audit["Wind_Chill_from_observed_Temperature"] = (
        raw["Wind_Chill(F)"].isna() & raw["Temperature(F)"].notna()).to_numpy()
    audit_path = processed_dir / "cleaning_audit.parquet"
    audit.to_parquet(audit_path, index=False)
    approximation_counts = {column: int(audit[column].sum()) for column in [
        "End_Lat_from_Start_Lat", "End_Lng_from_Start_Lng", "Wind_Chill_from_observed_Temperature"]}
    del audit

    for split, indices in [("train", train), ("test", test)]:
        before = raw.iloc[indices].isna().sum()
        after = final.iloc[indices].isna().sum()
        for column in final.columns:
            records.append({"split": split, "column": column,
                "raw_missing_count": int(before[column]) if column in raw.columns else None,
                "raw_missing_percentage": float(100 * before[column] / len(indices)) if column in raw.columns else None,
                "clean_missing_count": int(after[column]),
                "clean_missing_percentage": float(100 * after[column] / len(indices))})
    pd.DataFrame(records).to_csv(REPORT_DIR / "missing_values_before_after.csv", index=False)
    distribution = pd.crosstab(membership["Severity"], membership["split"]).reindex([1, 2, 3, 4])
    distribution["train_percentage"] = 100 * distribution["train"] / len(train)
    distribution["test_percentage"] = 100 * distribution["test"] / len(test)
    distribution.to_csv(REPORT_DIR / "split_class_distribution.csv")

    quality = []
    for column in raw.select_dtypes(include="number").columns:
        values = raw[column].to_numpy(dtype=float, na_value=np.nan)
        quality.append({"column": column, "raw_min": float(raw[column].min()),
            "raw_max": float(raw[column].max()),
            "raw_nonfinite_nonnull_count": int((~np.isfinite(values) & ~np.isnan(values)).sum()),
            "clean_min": float(final[column].min()), "clean_max": float(final[column].max()),
            "finite_observed_values_preserved": True})
    pd.DataFrame(quality).to_csv(REPORT_DIR / "numerical_quality_audit.csv", index=False)
    start = pd.to_datetime(raw["Start_Time"], format="mixed", errors="coerce")
    end = pd.to_datetime(raw["End_Time"], format="mixed", errors="coerce")
    weather = pd.to_datetime(raw["Weather_Timestamp"], format="mixed", errors="coerce")
    timestamp_audit = {
        "invalid_or_missing_Start_Time": int(start.isna().sum()),
        "invalid_or_missing_End_Time": int(end.isna().sum()),
        "missing_Weather_Timestamp": int(raw["Weather_Timestamp"].isna().sum()),
        "invalid_nonnull_Weather_Timestamp": int((weather.isna() & raw["Weather_Timestamp"].notna()).sum()),
        "negative_duration_rows": int((final["Duration_Min"] < 0).sum()),
        "duration_min_minutes": float(final["Duration_Min"].min()),
        "duration_max_minutes": float(final["Duration_Min"].max()),
        "start_date_min": str(start.min()), "start_date_max": str(start.max()),
        "prospective_leakage": ["End_Time", "Duration_Min", "future End_Time_dow"],
    }
    (REPORT_DIR / "timestamp_and_leakage_audit.json").write_text(json.dumps(timestamp_audit, indent=2), encoding="utf-8")

    parquet_path = processed_dir / f"{PROCESSED_SAMPLE_STEM}.parquet"
    csv_path = processed_dir / f"{PROCESSED_SAMPLE_STEM}.csv"
    final.to_parquet(parquet_path, index=False)
    pacsv.write_csv(pa.Table.from_pandas(final, preserve_index=False), csv_path)
    final.describe(include="all").transpose().to_csv(REPORT_DIR / "cleaned_descriptive_statistics.csv")
    features = final[ENGINEERED_FEATURES].describe(include="all").transpose()
    features.to_csv(REPORT_DIR / "engineered_feature_statistics.csv")
    fit_audit = {
        "raw_sha256": split_manifest["raw_sha256"], "train_indices_sha256": split_manifest["train_indices_sha256"],
        "test_indices_sha256": split_manifest["test_indices_sha256"],
        "fit_rows": imputer.parameters_["fit_rows"], "fit_index_sha256": imputer.parameters_["fit_index_sha256"],
        "split_saved_before_fit": True, "test_rows_used_for_fit": 0,
        "transform_changed_parameters": False, "categorical_statistics_learned": False,
        "target_used_for_imputation": False,
    }
    (REPORT_DIR / "fit_audit.json").write_text(json.dumps(fit_audit, indent=2), encoding="utf-8")
    summary = {
        "rows": len(final), "columns": len(final.columns), "original_columns": list(raw.columns),
        "engineered_columns": ENGINEERED_FEATURES, "train_rows": len(train), "test_rows": len(test),
        "missing_cells_before": int(raw.isna().sum().sum()), "missing_cells_after": int(final.isna().sum().sum()),
        "original_observed_cells_changed": 0, "original_columns_removed": 0,
        "target_labels": [1, 2, 3, 4], "USE_NEW_FEATURES": USE_NEW_FEATURES,
        "approximation_counts": approximation_counts,
        "dataframe_memory_bytes": int(final.memory_usage(index=True, deep=True).sum()),
        "files": {str(path.relative_to(PROJECT_ROOT)): {"bytes": path.stat().st_size, "sha256": file_sha256(path)}
                  for path in [parquet_path, csv_path, audit_path, parameter_path]},
        "cv_requirement": "Use raw split rows; refit this imputer inside each CV training fold. "
                          "The full-training-imputed artifact is NOT leakage-safe as CV input.",
        "training_started": False,
    }
    (REPORT_DIR / "validation_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Final shape: {final.shape}; original columns retained: 46; new features: 10", flush=True)
    print(f"Missing cells: {summary['missing_cells_before']:,} -> {summary['missing_cells_after']}", flush=True)
    print("Original observed cells changed: 0; labels and row order preserved.", flush=True)
    print("\nSplit Severity distribution:\n" + distribution.to_string(), flush=True)
    print("\nEngineered features: " + ", ".join(ENGINEERED_FEATURES), flush=True)
    print("Row-local approximation counts: " + json.dumps(approximation_counts), flush=True)
    print(f"USE_NEW_FEATURES={USE_NEW_FEATURES}; Duration_Min is retrospective only.", flush=True)
    print("Phase 3 data preparation finished. Run python -m tests.verify_phase3.", flush=True)


if __name__ == "__main__":
    main()
