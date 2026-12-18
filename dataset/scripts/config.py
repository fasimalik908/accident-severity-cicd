# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/config.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Shared reproducible settings; importing this module never processes data."""
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT_ROOT / "data"
RANDOM_STATE = 42
SAMPLE_SIZE = 300_000
TEST_SIZE = 0.20
CV_FOLDS = 5
CV_SAMPLE_SIZE = 50_000
TARGET = "Severity"
USE_NEW_FEATURES = False
# Weighting alternatives will be separate experiments after paper verification.
WEIGHTING = "unweighted"

# Pin the source snapshot so future repository updates cannot change this sample.
DATASET_REPO = "yuvidhepe/us-accidents-updated"
DATASET_REVISION = "d0d9da6c6d220b94b4de0cf8a34d855cbb030b3d"
RAW_SAMPLE_STEM = "us_accidents_300k_allshards_raw"
PROCESSED_SAMPLE_STEM = "us_accidents_300k_clean_engineered"

ENGINEERED_FEATURES = [
    "Hour", "Day_of_Week", "Month", "Is_Weekend", "Is_Rush_Hour",
    "Duration_Min", "Temp_Category", "Low_Visibility", "Road_Feature_Count",
    "Bad_Weather",
]
ROAD_INDICATORS = [
    "Amenity", "Bump", "Crossing", "Give_Way", "Junction", "No_Exit",
    "Railway", "Roundabout", "Station", "Stop", "Traffic_Calming",
    "Traffic_Signal", "Turning_Loop",
]
# Local clock assumptions, fixed before fitting or examining model performance.
RUSH_HOUR_WINDOWS = [(7, 10), (16, 19)]  # Weekdays; inclusive start, exclusive end.
LOW_VISIBILITY_MILES = 2.0
BAD_WEATHER_PATTERN = (
    r"rain|drizzle|snow|sleet|hail|thunder|t-storm|storm|fog|mist|haze|"
    r"smoke|dust|sand|ice|freezing|wintry"
)
# Guard for future prospective model inputs; none are trained in Phase 3.
PROSPECTIVE_EXCLUDED_COLUMNS = [
    "End_Time", "Duration_Min", "End_Time_dow", "End_Time_month", "End_Time_hour",
]
