# Copied (verbatim, read-only source) from the Lab 2 research project:
#   US-Accidents-ML-Research/src/download_data.py
# Original layout: these modules live in a `src/` package and are run from that
# project root as `python -m src.<module>`; see dataset/README.md ("Reproduce").
"""Download and sample seven real Parquet shards, one at a time.

Run from the project root: python -m src.download_data
No cleaning, class balancing, feature engineering, or train/test split occurs here.
"""
import gc
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.csv as pacsv
import pyarrow.parquet as pq
from huggingface_hub import HfApi, hf_hub_download, list_repo_files

from src.config import (DATA_DIR, DATASET_REPO, DATASET_REVISION,
                        PROJECT_ROOT, RANDOM_STATE, RAW_SAMPLE_STEM, SAMPLE_SIZE)

RAW_DIR = DATA_DIR / "raw"
WORK_DIR = RAW_DIR / "phase2_checkpoints"
DOWNLOAD_DIR = RAW_DIR / "download_cache"
REPORT_DIR = PROJECT_ROOT / "reports" / "phase2"
BATCH_SIZE = 8192


def file_sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def save_json(path, value):
    """Replace a small checkpoint only after its full JSON has been written."""
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, indent=2), encoding="utf-8")
    temporary.replace(path)


def sample_indices(rows, quota, shard_index):
    # Independent streams keyed by seed and shard number allow safe resumption.
    rng = np.random.default_rng(np.random.SeedSequence([RANDOM_STATE, shard_index]))
    return np.sort(rng.choice(rows, size=quota, replace=False))


def process_shard(filename, shard_index, quota, expected_bytes):
    sample_path = WORK_DIR / f"sample_{shard_index:02d}.parquet"
    identity_path = WORK_DIR / f"identity_{shard_index:02d}.parquet"
    checkpoint_path = WORK_DIR / f"shard_{shard_index:02d}.json"
    downloaded = DOWNLOAD_DIR / filename
    if checkpoint_path.exists():
        checkpoint = json.loads(checkpoint_path.read_text(encoding="utf-8"))
        assert checkpoint["revision"] == DATASET_REVISION
        assert checkpoint["seed"] == RANDOM_STATE and checkpoint["sample_rows"] == quota
        assert checkpoint["filename"] == filename
        assert file_sha256(sample_path) == checkpoint["sample_sha256"]
        assert file_sha256(identity_path) == checkpoint["identity_sha256"]
        # Recover from an interruption after the checkpoint but before cleanup.
        downloaded.unlink(missing_ok=True)
        print(f"Shard {shard_index + 1}/7: verified existing checkpoint", flush=True)
        return checkpoint

    print(f"Shard {shard_index + 1}/7: downloading {filename}", flush=True)
    assert shutil.disk_usage(RAW_DIR).free > expected_bytes + 300_000_000, "Insufficient disk space"
    path = Path(hf_hub_download(
        DATASET_REPO, filename, repo_type="dataset", revision=DATASET_REVISION,
        local_dir=str(DOWNLOAD_DIR),
    ))
    assert path.stat().st_size == expected_bytes, "Download size mismatch"
    source_hash = file_sha256(path)
    parquet = pq.ParquetFile(path)
    source_rows = parquet.metadata.num_rows
    selected = sample_indices(source_rows, quota, shard_index)
    counts = np.zeros(5, dtype=np.int64)
    source_null_severity = 0
    offset = 0
    written = 0
    source_schema = parquet.schema_arrow
    assert len(source_schema.names) == len(set(source_schema.names)), "Duplicate column names"
    assert "Severity" in source_schema.names and "ID" in source_schema.names

    # Read only small Arrow batches, never an entire million-row shard in pandas.
    try:
        with pq.ParquetWriter(sample_path, source_schema, compression="snappy") as writer:
            for batch in parquet.iter_batches(batch_size=BATCH_SIZE, use_threads=False):
                severity = batch.column(batch.schema.get_field_index("Severity"))
                source_null_severity += severity.null_count
                assert severity.null_count == 0, "Source contains missing target labels"
                labels = severity.to_numpy(zero_copy_only=False)
                assert np.isin(labels, [1, 2, 3, 4]).all(), "Unexpected severity label"
                counts += np.bincount(labels, minlength=5)
                left = np.searchsorted(selected, offset)
                right = np.searchsorted(selected, offset + batch.num_rows)
                if right > left:
                    table = pa.Table.from_batches([batch]).take(pa.array(selected[left:right] - offset))
                    writer.write_table(table)
                    written += table.num_rows
                    del table
                offset += batch.num_rows
    finally:
        parquet.close()
    assert offset == source_rows and written == quota
    identities = pa.table({
        "source_shard_index": pa.array(np.full(quota, shard_index), type=pa.int8()),
        "source_row_index": pa.array(selected, type=pa.int64()),
    })
    pq.write_table(identities, identity_path, compression="snappy")
    checkpoint = {
        "filename": filename, "revision": DATASET_REVISION, "seed": RANDOM_STATE,
        "source_rows": source_rows, "sample_rows": quota,
        "download_bytes": expected_bytes, "source_sha256": source_hash,
        "source_severity_counts": {str(k): int(counts[k]) for k in range(1, 5)},
        "source_null_severity": source_null_severity,
        "sample_sha256": file_sha256(sample_path),
        "identity_sha256": file_sha256(identity_path),
        "schema": [{"name": field.name, "type": str(field.type)} for field in source_schema],
    }
    save_json(checkpoint_path, checkpoint)
    del identities, selected, batch, labels, severity
    gc.collect()
    # Delete only this known downloaded shard, after durable sample/checkpoint writes.
    assert path.resolve().is_relative_to(DOWNLOAD_DIR.resolve())
    path.unlink()
    print(f"Shard {shard_index + 1}/7: {source_rows:,} source rows -> {written:,} sampled; "
          "download removed", flush=True)
    return checkpoint


def assemble_sample(checkpoints):
    """Concatenate checkpoints in source order without loading all samples at once."""
    parquet_path = RAW_DIR / f"{RAW_SAMPLE_STEM}.parquet"
    csv_path = RAW_DIR / f"{RAW_SAMPLE_STEM}.csv"
    identity_path = RAW_DIR / "us_accidents_300k_row_provenance.parquet"
    schema = pq.read_schema(WORK_DIR / "sample_00.parquet")
    offset = 0
    with pq.ParquetWriter(parquet_path, schema, compression="snappy") as writer, \
            csv_path.open("wb") as csv_file:
        identity_writer = None
        try:
            for index, checkpoint in enumerate(checkpoints):
                table = pq.read_table(WORK_DIR / f"sample_{index:02d}.parquet")
                assert table.schema.equals(schema), "Schemas differ across shards"
                writer.write_table(table)
                pacsv.write_csv(table, csv_file, write_options=pacsv.WriteOptions(include_header=index == 0))
                identities = pq.read_table(WORK_DIR / f"identity_{index:02d}.parquet")
                identities = identities.append_column("sample_row_index", pa.array(
                    np.arange(offset, offset + table.num_rows), type=pa.int64()))
                identities = identities.append_column("ID", table["ID"])
                if identity_writer is None:
                    identity_writer = pq.ParquetWriter(identity_path, identities.schema, compression="snappy")
                identity_writer.write_table(identities)
                offset += table.num_rows
                del table, identities
        finally:
            if identity_writer is not None:
                identity_writer.close()
    assert offset == SAMPLE_SIZE
    return [parquet_path, csv_path, identity_path]


def main():
    for folder in [RAW_DIR, WORK_DIR, DOWNLOAD_DIR, REPORT_DIR]:
        folder.mkdir(parents=True, exist_ok=True)
    # Pin listing and download to the same immutable repository commit.
    files = sorted(name for name in list_repo_files(
        DATASET_REPO, repo_type="dataset", revision=DATASET_REVISION)
        if name.endswith(".parquet"))
    assert len(files) == 7, f"Expected seven shards, found {len(files)}"
    info = HfApi().dataset_info(DATASET_REPO, revision=DATASET_REVISION, files_metadata=True)
    sizes = {item.rfilename: item.size for item in info.siblings}
    card_path = Path(hf_hub_download(DATASET_REPO, "README.md", repo_type="dataset",
                    revision=DATASET_REVISION, local_dir=str(RAW_DIR / "source_metadata")))
    quotas = [SAMPLE_SIZE // 7 + (index < SAMPLE_SIZE % 7) for index in range(7)]
    print(f"Repository: {DATASET_REPO}\nRevision: {DATASET_REVISION}", flush=True)
    print(f"Sampling quotas: {quotas}; root random seed: {RANDOM_STATE}", flush=True)
    checkpoints = []
    for index, filename in enumerate(files):
        checkpoint = process_shard(filename, index, quotas[index], sizes[filename])
        checkpoints.append(checkpoint)
        gc.collect()
    # Equal quotas closely approximate row-proportional allocation for equal shards.
    source_sizes = [checkpoint["source_rows"] for checkpoint in checkpoints]
    assert max(source_sizes) - min(source_sizes) <= 1, (
        "Shards are not equal-sized: stop and review proportional sampling before finalizing")
    outputs = assemble_sample(checkpoints)
    manifest = {
        "repository": DATASET_REPO, "revision": DATASET_REVISION,
        "random_state": RANDOM_STATE, "sample_rows": SAMPLE_SIZE,
        "method": "Uniform without replacement within each of seven equal-sized shards; "
                  "NumPy default_rng(SeedSequence([42, zero_based_shard_index])); sorted source indices. "
                  "One shard gets 42858 rows, six get 42857. No class balancing.",
        "batch_size": BATCH_SIZE, "source_card_sha256": file_sha256(card_path),
        "shards": checkpoints,
        "outputs": {str(path.relative_to(PROJECT_ROOT)): {
            "bytes": path.stat().st_size, "sha256": file_sha256(path)} for path in outputs},
        "retention": "Downloaded source Parquet shards deleted after checkpointing; "
                     "small sampled checkpoints retained for resumption and audit.",
    }
    save_json(REPORT_DIR / "sampling_manifest.json", manifest)
    for path in outputs:
        print(f"Saved {path.relative_to(PROJECT_ROOT)} ({path.stat().st_size:,} bytes)", flush=True)
    print("Sampling complete. Run python -m src.prepare_data for raw-data validation only.", flush=True)


if __name__ == "__main__":
    main()
