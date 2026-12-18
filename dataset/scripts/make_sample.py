"""Create the 10,000-row CSV sample committed as dataset/us_accidents_sample_10k.csv.

Stratified by Severity (proportional allocation, largest-remainder rounding),
random seed 42, all 46 original columns, rows kept in their original order.

Run from the repository root:
    python dataset/scripts/make_sample.py
    python dataset/scripts/make_sample.py --source path/to/us_accidents_300k_allshards_raw.parquet

Default source is the full 300k raw sample committed in this repo
(dataset/us_accidents_300k_sample.parquet). The script only reads the source and
writes the output CSV; it never modifies the source.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = REPO_ROOT / "dataset" / "us_accidents_300k_sample.parquet"
DEFAULT_OUTPUT = REPO_ROOT / "dataset" / "us_accidents_sample_10k.csv"
TARGET = "Severity"
SEED = 42
N_ROWS = 10_000


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def class_quotas(counts, n):
    """Proportional allocation with largest-remainder rounding (sums exactly to n)."""
    exact = counts / counts.sum() * n
    quotas = np.floor(exact).astype(int)
    remainder = n - quotas.sum()
    order = (exact - quotas).sort_values(ascending=False).index
    quotas[order[:remainder]] += 1
    return quotas


def stratified_sample(frame, n=N_ROWS, seed=SEED):
    counts = frame[TARGET].value_counts().sort_index()
    quotas = class_quotas(counts, n)
    rng = np.random.default_rng(seed)
    picked = []
    for label in counts.index:  # fixed order (1, 2, 3, 4) -> reproducible draws
        positions = np.flatnonzero(frame[TARGET].to_numpy() == label)
        picked.append(rng.choice(positions, size=int(quotas[label]), replace=False))
    rows = np.sort(np.concatenate(picked))
    return frame.iloc[rows].reset_index(drop=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--rows", type=int, default=N_ROWS)
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()

    frame = pd.read_parquet(args.source)
    assert frame[TARGET].notna().all() and set(frame[TARGET].unique()) <= {1, 2, 3, 4}
    sample = stratified_sample(frame, args.rows, args.seed)
    assert len(sample) == args.rows and list(sample.columns) == list(frame.columns)
    assert sample["ID"].is_unique

    args.output.parent.mkdir(parents=True, exist_ok=True)
    sample.to_csv(args.output, index=False)

    def pct(series):
        return (series.value_counts(normalize=True).sort_index() * 100).round(2).to_dict()

    print(f"Source : {args.source} ({len(frame):,} rows x {frame.shape[1]} cols)")
    print(f"Output : {args.output} ({len(sample):,} rows, {args.output.stat().st_size:,} bytes)")
    print(f"SHA-256: {sha256(args.output)}")
    print(f"Severity % source: {pct(frame[TARGET])}")
    print(f"Severity % sample: {pct(sample[TARGET])}")
    print(f"Severity counts sample: {sample[TARGET].value_counts().sort_index().to_dict()}")


if __name__ == "__main__":
    main()
