# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/split_data.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Save an auditable stratified split before fitting statistical preprocessing."""
import json

import numpy as np
from sklearn.model_selection import train_test_split

from src.config import DATA_DIR, RANDOM_STATE, TEST_SIZE
from src.download_data import file_sha256


def create_or_load_split(frame, raw_path):
    folder = DATA_DIR / "splits"
    folder.mkdir(parents=True, exist_ok=True)
    paths = [folder / name for name in ["train_indices.npy", "test_indices.npy",
             "split_membership.parquet", "split_manifest.json"]]
    if any(path.exists() for path in paths):
        assert all(path.exists() for path in paths), "Incomplete split artifacts; review before proceeding"
        manifest = json.loads(paths[3].read_text(encoding="utf-8"))
        assert manifest["raw_sha256"] == file_sha256(raw_path), "Raw dataset changed"
        assert manifest["random_state"] == RANDOM_STATE and manifest["test_size"] == TEST_SIZE
        assert manifest["stratify"] == "Severity"
        assert file_sha256(paths[0]) == manifest["train_indices_sha256"]
        assert file_sha256(paths[1]) == manifest["test_indices_sha256"]
        train, test = np.load(paths[0]), np.load(paths[1])
    else:
        train, test = train_test_split(
            np.arange(len(frame)), test_size=TEST_SIZE, random_state=RANDOM_STATE,
            stratify=frame["Severity"].to_numpy(),
        )
        np.save(paths[0], train)
        np.save(paths[1], test)
        membership = frame[["ID", "Severity"]].copy()
        membership.insert(0, "sample_row_index", np.arange(len(frame)))
        membership["split"] = "train"
        membership.loc[test, "split"] = "test"
        membership["split_row_index"] = -1
        membership.loc[train, "split_row_index"] = np.arange(len(train))
        membership.loc[test, "split_row_index"] = np.arange(len(test))
        membership.to_parquet(paths[2], index=False)
        manifest = {
            "raw_sha256": file_sha256(raw_path), "random_state": RANDOM_STATE,
            "test_size": TEST_SIZE, "stratify": "Severity", "train_rows": len(train),
            "test_rows": len(test), "split_created_before_imputer_fit": True,
            "train_indices_sha256": file_sha256(paths[0]),
            "test_indices_sha256": file_sha256(paths[1]),
        }
        paths[3].write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    assert len(train) == 240_000 and len(test) == 60_000
    assert np.array_equal(np.sort(np.concatenate([train, test])), np.arange(len(frame)))
    print(f"Saved split verified BEFORE fitting: train={len(train):,}; test={len(test):,}", flush=True)
    return train, test, manifest
