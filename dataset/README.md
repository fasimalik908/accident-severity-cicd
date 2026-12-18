# Dataset

The research dataset behind the accident-severity model: a 300,000-row random
sample of the US-Accidents dataset (the sample used in the Lab 2 research project
and paper), a 10,000-row CSV extract for quick inspection, a data dictionary and
the preprocessing scripts.

## Source

- **Dataset:** US-Accidents (2016 - 2023), Sobhan Moosavi et al. About 7.7 million
  accident records from 49 US states, February 2016 to March 2023.
- **Original:** Kaggle, <https://www.kaggle.com/datasets/sobhanmoosavi/us-accidents>
  (see also <https://smoosavi.org/datasets/us_accidents>).
- **Copy used for sampling:** Hugging Face mirror `yuvidhepe/us-accidents-updated`,
  pinned to revision `d0d9da6c6d220b94b4de0cf8a34d855cbb030b3d` (7 Parquet shards,
  7,728,394 rows; its dataset card names `kaggle_id: sobhanmoosavi/us-accidents`).
- **License:** Creative Commons Attribution-NonCommercial-ShareAlike 4.0
  (CC BY-NC-SA 4.0). Research and academic, non-commercial use only. The files in
  this folder are a derived sample and are shared under the same license.

### Citation

```bibtex
@article{moosavi2019countrywide,
  title   = {A Countrywide Traffic Accident Dataset},
  author  = {Moosavi, Sobhan and Samavatian, Mohammad Hossein and Parthasarathy, Srinivasan and Ramnath, Rajiv},
  journal = {arXiv preprint arXiv:1906.05409},
  year    = {2019}
}

@inproceedings{moosavi2019accident,
  title     = {Accident Risk Prediction based on Heterogeneous Sparse Data: New Dataset and Insights},
  author    = {Moosavi, Sobhan and Samavatian, Mohammad Hossein and Parthasarathy, Srinivasan and Teodorescu, Radu and Ramnath, Rajiv},
  booktitle = {Proceedings of the 27th ACM SIGSPATIAL International Conference on Advances in Geographic Information Systems},
  year      = {2019},
  publisher = {ACM}
}
```

## How the 300k sample was drawn

Done by `scripts/download_data.py` (Lab 2 project, Phase 2):

1. Each of the 7 source shards is downloaded at the pinned revision, one at a time.
2. In each shard, rows are drawn **uniformly at random without replacement**:
   one shard gives 42,858 rows and six give 42,857 (300,000 in total). The random
   generator is NumPy `default_rng(SeedSequence([42, shard_index]))`.
3. The sampled rows keep their source order; all 46 original columns are kept unchanged.
   No class balancing, cleaning or feature engineering happens at this step.

Because the draw is uniform, the sample keeps the natural class imbalance of the
full dataset (Severity 2 is about 80 %). The later Lab 2 steps split the sample
80/20 stratified by Severity with seed 42 (`scripts/split_data.py`), fit the
imputer on the training split only (`scripts/preprocessing.py`, `scripts/clean_data.py`)
and add ten engineered features (`scripts/feature_engineering.py`).

The **10k sample** is drawn from the 300k sample by `scripts/make_sample.py`:
stratified by Severity (proportional allocation, largest-remainder rounding),
seed 42, all 46 columns, original row order. Its class shares match the 300k
sample to two decimals (see `DATA_DICTIONARY.md`).

## Files

| File | Rows x cols | Size (bytes) | SHA-256 |
|---|---|---:|---|
| `us_accidents_300k_sample.parquet` | 300,000 x 46 | 36,387,893 (34.7 MiB) | `d6a91bc8028880e746d19dc90579894863a89403e19967d37c2ae8b72872587b` |
| `us_accidents_sample_10k.csv` | 10,000 x 46 | 3,937,022 (3.8 MiB) | `bc9a28977c6b635ede0db538cb9a0ab8e553d2942cd0a41ebe8f8b18c5ef5482` |
| `sample_inputs.csv` | 3 x 12 | 321 | `6d2414f62242dcce82c69f180904b12ce66f2649581a04ac3ec84b590ac7c4bf` |
| `DATA_DICTIONARY.md` | | | column meanings, missing values, class distribution |
| `scripts/` | | | preprocessing code (see below) |

The Parquet file is byte-identical to `data/raw/us_accidents_300k_allshards_raw.parquet`
of the Lab 2 project; its SHA-256 matches the one recorded in that project's
sampling manifest and split manifest. The 300k CSV twin (127 MB) and the cleaned,
engineered 300k CSV (141 MB) are not included because they exceed GitHub's
100 MB file limit; both can be regenerated from the Parquet file.

`sample_inputs.csv` holds three rows with only the 12 inputs of the deployed
model, used by `ml-service/make_payload.py` to build `ml-service/test_payload.json`.

Verify the checksums:

```bash
cd dataset && shasum -a 256 us_accidents_300k_sample.parquet us_accidents_sample_10k.csv sample_inputs.csv
# Linux: sha256sum ...
```

## How to load

```python
import pandas as pd

full = pd.read_parquet("dataset/us_accidents_300k_sample.parquet")   # needs pyarrow
small = pd.read_csv("dataset/us_accidents_sample_10k.csv")

print(full.shape, small.shape)                                       # (300000, 46) (10000, 46)
print(small["Severity"].value_counts(normalize=True).sort_index())
```

## Scripts

| Script | Origin | Purpose |
|---|---|---|
| `scripts/make_sample.py` | written for this repo | creates `us_accidents_sample_10k.csv` |
| `scripts/config.py` | Lab 2 `src/config.py` | shared constants (seed 42, sample size, source revision) |
| `scripts/download_data.py` | Lab 2 `src/download_data.py` | downloads the 7 shards and draws the 300k sample |
| `scripts/prepare_data.py` | Lab 2 `src/prepare_data.py` | validates the raw sample against the manifest |
| `scripts/split_data.py` | Lab 2 `src/split_data.py` | 80/20 stratified split, saved before any fitting |
| `scripts/preprocessing.py` | Lab 2 `src/preprocessing.py` | training-only imputer (state/global medians, modes) |
| `scripts/clean_data.py` | Lab 2 `src/clean_data.py` | split, fit imputer on train, clean, add features, write outputs |
| `scripts/feature_engineering.py` | Lab 2 `src/feature_engineering.py` | ten deterministic engineered features |
| `scripts/paper_preprocessing.py` | Lab 2 `src/paper_preprocessing.py` | model inputs for the base-paper reproduction |

The Lab 2 scripts are verbatim copies with only a provenance header added. They
contain no credentials or personal paths. They import each other as `src.<module>`
and write to `data/` and `reports/` folders relative to their project root, so they
are kept here as documentation of the pipeline and run in their original layout.

## How to reproduce

10k sample (from the repo root, needs only numpy, pandas, pyarrow):

```bash
python -m venv .venv-data && . .venv-data/bin/activate
pip install -r dataset/scripts/requirements.txt
python dataset/scripts/make_sample.py
shasum -a 256 dataset/us_accidents_sample_10k.csv   # expect bc9a2897...f5482
```

300k sample and the cleaned data (downloads about 1.1 GB of source shards):

```bash
mkdir -p lab2/src lab2/reports && cd lab2
cp ../dataset/scripts/{config,download_data,prepare_data,split_data,preprocessing,clean_data,feature_engineering,paper_preprocessing}.py src/
touch src/__init__.py
pip install -r ../dataset/scripts/requirements.txt
python -m src.download_data          # -> data/raw/us_accidents_300k_allshards_raw.parquet
python -m src.prepare_data           # validate the raw sample
python -m src.prepare_data --clean   # split, impute, engineer -> data/processed/
```

The resulting `data/raw/us_accidents_300k_allshards_raw.parquet` should have the
SHA-256 shown above for `us_accidents_300k_sample.parquet`.
