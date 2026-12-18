# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/feature_engineering.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Exactly ten deterministic features; no learned thresholds or model fitting."""
import numpy as np
import pandas as pd

from src.config import (BAD_WEATHER_PATTERN, ENGINEERED_FEATURES, LOW_VISIBILITY_MILES,
                        ROAD_INDICATORS, RUSH_HOUR_WINDOWS)


def add_features(cleaned):
    assert cleaned.columns.is_unique
    collisions = set(ENGINEERED_FEATURES).intersection(cleaned.columns)
    assert not collisions, f"Feature names already exist: {sorted(collisions)}"
    result = cleaned.copy()
    start = pd.to_datetime(result["Start_Time"], format="mixed", errors="coerce")
    end = pd.to_datetime(result["End_Time"], format="mixed", errors="coerce")
    assert start.notna().all() and end.notna().all(), "Required event times are unusable"
    # Assume source timestamps describe local wall-clock time; no UTC conversion.
    result["Hour"] = start.dt.hour.astype("int8")
    result["Day_of_Week"] = start.dt.dayofweek.astype("int8")  # Monday=0.
    result["Month"] = start.dt.month.astype("int8")
    weekend = start.dt.dayofweek >= 5
    result["Is_Weekend"] = weekend.astype("int8")
    rush = np.zeros(len(result), dtype=bool)
    for first, last in RUSH_HOUR_WINDOWS:
        rush |= ((start.dt.hour >= first) & (start.dt.hour < last)).to_numpy()
    result["Is_Rush_Hour"] = (rush & ~weekend).astype("int8")
    # Retained for assignment reporting ONLY, excluded from prospective inputs.
    result["Duration_Min"] = (end - start).dt.total_seconds() / 60
    assert (result["Duration_Min"] >= 0).all(), "Negative durations require review"
    temperature = result["Temperature(F)"].to_numpy(dtype=float)
    result["Temp_Category"] = pd.array(np.select(
        [temperature <= 32, temperature < 60, temperature < 85],
        ["Freezing", "Cool", "Mild"], default="Hot"), dtype="string[pyarrow]")
    result["Low_Visibility"] = (result["Visibility(mi)"] < LOW_VISIBILITY_MILES).astype("int8")
    result["Road_Feature_Count"] = result[ROAD_INDICATORS].astype("int8").sum(axis=1).astype("int8")
    # Unknown weather -> no keyword detected, not a statement that weather is good.
    result["Bad_Weather"] = result["Weather_Condition"].str.contains(
        BAD_WEATHER_PATTERN, case=False, regex=True, na=False).astype("int8")
    assert list(result.columns) == list(cleaned.columns) + ENGINEERED_FEATURES
    assert len(result.columns) == len(cleaned.columns) + 10
    assert not result.isna().any().any()
    return result
