# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/paper_preprocessing.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Model inputs for the user-approved, approximate paper reproduction."""
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from src.config import ENGINEERED_FEATURES, ROAD_INDICATORS, USE_NEW_FEATURES

RAW_TIMESTAMPS = ["Start_Time", "End_Time", "Weather_Timestamp"]
EXCLUDED_INPUTS = ["ID", "Description", "Street", "City", "County", "Zipcode", "Airport_Code"]
PUBLISHED_TOP10 = ["Source", "Pressure(in)", "Country", "Precipitation(in)",
                   "End_Time_dow", "Distance(mi)", "Amenity", "Bump", "Crossing", "Give_Way"]


def model_features(cleaned):
    assert USE_NEW_FEATURES is False, "Reproduction must keep assignment features disabled"
    result = cleaned.drop(columns=EXCLUDED_INPUTS + ["Severity"] + RAW_TIMESTAMPS +
                          [name for name in ENGINEERED_FEATURES if name in cleaned.columns]).copy()
    for timestamp in RAW_TIMESTAMPS:
        parsed = pd.to_datetime(cleaned[timestamp], format="mixed", errors="coerce")
        for suffix, values in [("dow", parsed.dt.dayofweek), ("month", parsed.dt.month), ("hour", parsed.dt.hour)]:
            # All time components are nominal categories, preserving Unknown explicitly.
            text = values.astype("Int64").astype("string").fillna("Unknown")
            result[f"{timestamp}_{suffix}"] = text.astype("string[pyarrow]")
    for column in ROAD_INDICATORS:
        result[column] = result[column].astype("int8")
    for column in result.select_dtypes(include="number").columns:
        if column not in ROAD_INDICATORS:
            result[column] = result[column].astype("float64")
    assert result.shape[1] == 44 and result.columns.is_unique
    assert not set(EXCLUDED_INPUTS + RAW_TIMESTAMPS + ENGINEERED_FEATURES + ["Severity"]).intersection(result.columns)
    assert not result.isna().any().any()
    return result


def make_encoder(frame):
    binary = [name for name in frame.columns if name in ROAD_INDICATORS]
    numeric = [name for name in frame.select_dtypes(include="number").columns if name not in binary]
    categorical = [name for name in frame.columns if name not in numeric + binary]
    # Sparse output avoids allocating a dense 240k x hundreds-of-dummies array.
    return ColumnTransformer([
        ("numeric", StandardScaler(), numeric),
        ("binary", "passthrough", binary),
        ("categorical", OneHotEncoder(handle_unknown="ignore", sparse_output=True, dtype=np.float32), categorical),
    ], sparse_threshold=1.0, remainder="drop", verbose_feature_names_out=True)
