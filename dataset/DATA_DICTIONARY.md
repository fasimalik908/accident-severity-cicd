# Data dictionary: US-Accidents 300k research sample

Applies to `us_accidents_300k_sample.parquet` (300,000 rows x 46 columns) and
`us_accidents_sample_10k.csv` (10,000 rows x the same 46 columns). Column names,
order and values are exactly those of the source dataset (Moosavi et al.,
US-Accidents, Feb 2016 - Mar 2023); nothing is cleaned, imputed or renamed here.
Start times in the sample range from 2016-02-08 05:46:00 to 2023-03-31 23:25:30.

Legend for the **Role** column:

- **TARGET**: the label the models predict.
- **MODEL**: one of the 12 inputs of the deployed LightGBM model
  (`ml-service/feature_schema.json`).
- **MODEL (derived)**: the deployed model uses a value derived from this column
  (`Hour` = hour of `Start_Time`, `Day_of_Week` = weekday of `Start_Time`, 0 = Monday).
- **POST-EVENT**: only known after the accident has been cleared. It must not be
  used as an input for a prediction made when an accident is reported (target
  leakage). The deployed model does not use these columns.
- **ID / text**: identifiers or free text, excluded from all models.

Missing % is the share of empty cells (null in Parquet, empty field in CSV).
Types are the Parquet (Arrow) types; in the CSV, booleans are written `True` / `False`.

| # | Column | Type | Description | Missing % 300k | Missing % 10k | Example | Role |
|---|---|---|---|---|---|---|---|
| 1 | ID | string | Unique record identifier | 0.00 | 0.00 | A-1 | ID |
| 2 | Source | string | Source API that reported the accident (Source1, Source2, Source3) | 0.00 | 0.00 | Source2 | MODEL |
| 3 | Severity | int64 | Impact on traffic, 1 (least, short delay) to 4 (most, long delay) | 0.00 | 0.00 | 3 | TARGET |
| 4 | Start_Time | string (timestamp, local time) | Start of the accident | 0.00 | 0.00 | 2016-02-08 05:46:00 | MODEL (derived: Hour, Day_of_Week) |
| 5 | End_Time | string (timestamp, local time) | When the impact of the accident on traffic flow ended | 0.00 | 0.00 | 2016-02-08 11:00:00 | POST-EVENT |
| 6 | Start_Lat | double | Latitude of the start point (GPS) | 0.00 | 0.00 | 39.865147 | - |
| 7 | Start_Lng | double | Longitude of the start point (GPS) | 0.00 | 0.00 | -84.058723 | - |
| 8 | End_Lat | double | Latitude of the end point of the affected road stretch | 44.02 | 44.45 | 41.47388 | POST-EVENT |
| 9 | End_Lng | double | Longitude of the end point of the affected road stretch | 44.02 | 44.45 | -81.70559 | POST-EVENT |
| 10 | Distance(mi) | double | Length of the road extent affected by the accident (miles) | 0.00 | 0.00 | 0.01 | POST-EVENT |
| 11 | Description | string | Human-written description of the accident | 0.00 | 0.00 | Right lane blocked due to accident on I-70 Eastbound ... | text |
| 12 | Street | string | Street name | 0.14 | 0.16 | I-70 E | text |
| 13 | City | string | City | 0.00 | 0.00 | Dayton | text |
| 14 | County | string | County | 0.00 | 0.00 | Montgomery | text |
| 15 | State | string | US state (2-letter code; 49 states in the sample) | 0.00 | 0.00 | OH | MODEL |
| 16 | Zipcode | string | ZIP code | 0.03 | 0.04 | 45424 | text |
| 17 | Country | string | Country (always US) | 0.00 | 0.00 | US | - |
| 18 | Timezone | string | Time zone of the location (US/Eastern, US/Central, ...) | 0.10 | 0.14 | US/Eastern | - |
| 19 | Airport_Code | string | Closest airport weather station | 0.30 | 0.22 | KFFO | text |
| 20 | Weather_Timestamp | string (timestamp) | Time of the weather observation | 1.57 | 1.34 | 2016-02-08 05:58:00 | - |
| 21 | Temperature(F) | double | Temperature (Fahrenheit) | 2.16 | 1.86 | 36.9 | MODEL |
| 22 | Wind_Chill(F) | double | Wind chill (Fahrenheit) | 25.91 | 25.85 | 33.8 | - |
| 23 | Humidity(%) | double | Relative humidity (%) | 2.30 | 1.98 | 91.0 | MODEL |
| 24 | Pressure(in) | double | Air pressure (inches) | 1.83 | 1.59 | 29.68 | - |
| 25 | Visibility(mi) | double | Visibility (miles) | 2.30 | 2.01 | 10.0 | MODEL |
| 26 | Wind_Direction | string | Wind direction (Calm, N, NNE, ..., Variable) | 2.28 | 2.05 | Calm | - |
| 27 | Wind_Speed(mph) | double | Wind speed (miles per hour) | 7.48 | 7.29 | 4.6 | MODEL |
| 28 | Precipitation(in) | double | Precipitation amount (inches) | 28.55 | 28.59 | 0.02 | - |
| 29 | Weather_Condition | string | Weather condition (Fair, Cloudy, Light Rain, ...; 102 values) | 2.25 | 1.94 | Light Rain | MODEL |
| 30 | Amenity | bool | Amenity nearby (POI annotation) | 0.00 | 0.00 | False | - |
| 31 | Bump | bool | Speed bump or hump nearby | 0.00 | 0.00 | False | - |
| 32 | Crossing | bool | Crossing nearby | 0.00 | 0.00 | False | MODEL |
| 33 | Give_Way | bool | Give-way sign nearby | 0.00 | 0.00 | False | - |
| 34 | Junction | bool | Junction nearby | 0.00 | 0.00 | False | MODEL |
| 35 | No_Exit | bool | No-exit nearby | 0.00 | 0.00 | False | - |
| 36 | Railway | bool | Railway nearby | 0.00 | 0.00 | False | - |
| 37 | Roundabout | bool | Roundabout nearby | 0.00 | 0.00 | False | - |
| 38 | Station | bool | Station (bus, train, ...) nearby | 0.00 | 0.00 | False | - |
| 39 | Stop | bool | Stop sign nearby | 0.00 | 0.00 | False | - |
| 40 | Traffic_Calming | bool | Traffic-calming device nearby | 0.00 | 0.00 | False | - |
| 41 | Traffic_Signal | bool | Traffic signal nearby | 0.00 | 0.00 | False | MODEL |
| 42 | Turning_Loop | bool | Turning loop nearby (always False in the sample) | 0.00 | 0.00 | False | - |
| 43 | Sunrise_Sunset | string | Day or Night, based on sunrise/sunset | 0.30 | 0.25 | Night | - |
| 44 | Civil_Twilight | string | Day or Night, based on civil twilight | 0.30 | 0.25 | Night | - |
| 45 | Nautical_Twilight | string | Day or Night, based on nautical twilight | 0.30 | 0.25 | Night | - |
| 46 | Astronomical_Twilight | string | Day or Night, based on astronomical twilight | 0.30 | 0.25 | Night | - |

## Deployed model inputs (12)

Defined in `ml-service/feature_schema.json`; all are known when an accident is reported.

| Input | From column | Kind | Range / values |
|---|---|---|---|
| Source | Source | category | Source1, Source2, Source3 |
| State | State | category | 49 state codes |
| Hour | Start_Time | integer | 0 - 23 |
| Day_of_Week | Start_Time | integer | 0 (Mon) - 6 (Sun) |
| Temperature(F) | Temperature(F) | number | -50 - 130 |
| Humidity(%) | Humidity(%) | number | 0 - 100 |
| Visibility(mi) | Visibility(mi) | number | 0 - 100 |
| Wind_Speed(mph) | Wind_Speed(mph) | number | 0 - 200 |
| Weather_Condition | Weather_Condition | category | values in the schema |
| Crossing | Crossing | boolean | true / false |
| Junction | Junction | boolean | true / false |
| Traffic_Signal | Traffic_Signal | boolean | true / false |

The model was trained on the cleaned version of the 300k sample (missing values
imputed with training-split statistics; see `scripts/preprocessing.py`), so the
raw files here still contain the missing values listed above.

## Post-event columns (leakage)

`End_Time`, `End_Lat`, `End_Lng` and `Distance(mi)` describe how the accident
played out (how long and how far traffic was affected). They correlate strongly
with Severity but are not available when an accident is reported, so they are
excluded from the deployed model. The Lab 2 engineered feature `Duration_Min`
(End_Time - Start_Time) is post-event for the same reason.

## Severity class distribution

| Severity | Meaning | 300k count | 300k % | 10k count | 10k % |
|---|---|---:|---:|---:|---:|
| 1 | Least impact on traffic | 2,619 | 0.87 | 87 | 0.87 |
| 2 | | 238,905 | 79.64 | 7,964 | 79.64 |
| 3 | | 50,617 | 16.87 | 1,687 | 16.87 |
| 4 | Greatest impact on traffic (long delay) | 7,859 | 2.62 | 262 | 2.62 |
| **Total** | | **300,000** | 100 | **10,000** | 100 |

The classes are highly imbalanced (Severity 2 is about 80 %), which is why the
research reports macro-F1 and the deployed model uses `class_weight="balanced"`.

## sample_inputs.csv

Three rows (plus header) containing only the 12 deployed-model inputs, taken from
the cleaned 300k data (no missing values). They are not labelled in the file; the
source records are:

| Row | Source ID | True Severity |
|---|---|---|
| 1 | A-726780 | 3 |
| 2 | A-6408587 | 2 |
| 3 | A-156120 | 3 |

`ml-service/make_payload.py` reads the first row to build `ml-service/test_payload.json`.
