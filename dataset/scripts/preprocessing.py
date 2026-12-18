# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/preprocessing.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Simple training-only raw-data imputation; no scaling or encoding yet.

For cross-validation, create a fresh imputer and fit on each fold's raw training
rows. Do not use the already-imputed full training dataset as CV input.
"""
import hashlib
import json

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin


def index_sha256(index):
    return hashlib.sha256(np.sort(np.asarray(index, dtype="int64")).tobytes()).hexdigest()


class TrainingOnlyImputer(TransformerMixin, BaseEstimator):
    """Learn medians/modes from the rows passed to fit; transform never learns."""

    @staticmethod
    def _row_local_repairs(frame, numeric_columns):
        result = frame.copy()
        for column in numeric_columns:
            values = result[column].to_numpy(dtype=float, na_value=np.nan)
            invalid = result[column].notna() & ~np.isfinite(values)
            result.loc[invalid, column] = pd.NA
        for end, start in [("End_Lat", "Start_Lat"), ("End_Lng", "Start_Lng")]:
            # A missing end coordinate is approximated by this row's start location.
            result[end] = result[end].fillna(result[start])
        # Approximation, not a measured wind chill; separately marked in the audit.
        result["Wind_Chill(F)"] = result["Wind_Chill(F)"].fillna(result["Temperature(F)"])
        return result

    def fit(self, frame, y=None):
        assert frame.index.is_unique, "Training row identities must be unique"
        numeric = [column for column in frame.select_dtypes(include="number").columns
                   if column != "Severity"]
        booleans = list(frame.select_dtypes(include="bool").columns)
        repaired = self._row_local_repairs(frame, numeric)
        states = repaired["State"].fillna("Unknown")
        state_table = repaired[numeric].groupby(states).median()
        global_medians = {}
        state_medians = {}
        for column in numeric:
            median = repaired[column].median()
            assert pd.notna(median) and np.isfinite(median), f"No finite training median: {column}"
            global_medians[column] = float(median)
            state_medians[column] = {
                str(state): None if pd.isna(value) else float(value)
                for state, value in state_table[column].items()
            }
        boolean_modes = {}
        for column in booleans:
            mode = repaired[column].dropna().mode()
            assert len(mode), f"No observed training boolean values: {column}"
            boolean_modes[column] = bool(mode.iloc[0])
        start = pd.to_datetime(frame["Start_Time"], format="mixed", errors="coerce")
        end = pd.to_datetime(frame["End_Time"], format="mixed", errors="coerce")
        durations = (end - start).dt.total_seconds() / 60
        valid_duration = durations[(durations >= 0) & np.isfinite(durations)]
        assert len(valid_duration), "No valid training duration for a missing-End_Time fallback"
        self.parameters_ = {
            "fit_rows": len(frame), "fit_index_sha256": index_sha256(frame.index),
            "input_columns": list(frame.columns), "numeric_columns": numeric,
            "global_medians": global_medians, "state_medians": state_medians,
            "boolean_modes": boolean_modes,
            "fallback_duration_minutes": float(valid_duration.median()),
            "categorical_fill": "Unknown", "weather_timestamp_fill": "Unknown",
            "rules": {
                "End_Lat": "Missing -> same-row Start_Lat -> training state/global median",
                "End_Lng": "Missing -> same-row Start_Lng -> training state/global median",
                "Wind_Chill(F)": "Missing -> same-row observed Temperature(F) approximation -> training state/global median",
                "Precipitation(in)": "Training state median -> training global median; never an unconditional zero",
                "other_numeric": "Training state median -> training global median",
                "categorical": "Explicit Unknown; no learned categorical statistics",
                "boolean": "Training mode (deterministic False-first tie break)",
                "Start_Time": "Require parseable observed start time; never invent an accident start",
                "End_Time": "Missing/invalid -> Start_Time + training median nonnegative duration",
                "Weather_Timestamp": "Missing/invalid -> explicit Unknown, not an invented observed timestamp",
                "outliers": "Retain finite observed measurements; report extremes without clipping",
                "Severity": "Unchanged; excluded from every imputation statistic",
            },
        }
        return self

    def transform(self, frame):
        assert hasattr(self, "parameters_"), "Fit the imputer on training rows first"
        parameters = self.parameters_
        assert list(frame.columns) == parameters["input_columns"], "Input schema changed"
        result = self._row_local_repairs(frame, parameters["numeric_columns"])
        states = result["State"].fillna("Unknown")
        for column in parameters["numeric_columns"]:
            # Missing states or unseen states use the TRAINING global fallback.
            state_values = states.map(parameters["state_medians"][column])
            result[column] = result[column].fillna(state_values).fillna(parameters["global_medians"][column])
        for column, mode in parameters["boolean_modes"].items():
            result[column] = result[column].fillna(mode)

        start = pd.to_datetime(result["Start_Time"], format="mixed", errors="coerce")
        assert start.notna().all(), "Unusable Start_Time: review before any imputation"
        end = pd.to_datetime(result["End_Time"], format="mixed", errors="coerce")
        missing_end = end.isna()
        if missing_end.any():
            estimated = start.loc[missing_end] + pd.to_timedelta(parameters["fallback_duration_minutes"], unit="m")
            result.loc[missing_end, "End_Time"] = estimated.dt.strftime("%Y-%m-%d %H:%M:%S.%f")
        weather = pd.to_datetime(result["Weather_Timestamp"], format="mixed", errors="coerce")
        result.loc[weather.isna(), "Weather_Timestamp"] = "Unknown"
        for column in result.columns:
            if column not in parameters["numeric_columns"] + list(parameters["boolean_modes"]) + ["Severity"]:
                result[column] = result[column].fillna("Unknown")
        assert result["Severity"].equals(frame["Severity"]), "Target must remain unchanged"
        assert result["ID"].equals(frame["ID"]), "Row identities must remain unchanged"
        assert not result.isna().any().any(), "Imputation left missing values"
        return result

    def save(self, path):
        path.write_text(json.dumps(self.parameters_, indent=2, allow_nan=False), encoding="utf-8")

    @classmethod
    def load(cls, path):
        imputer = cls()
        imputer.parameters_ = json.loads(path.read_text(encoding="utf-8"))
        return imputer
