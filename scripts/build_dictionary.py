"""Generate versioned local dictionary artifacts from a pinned, hashed source.

Standard library only. Nothing here publishes third-party data.
"""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import tempfile
import urllib.request

from import_kaamel import read_dictionary
from normalize import PHONEMES, valid_written, normalize_written
from alignment import strip_marks

ROOT = Path(__file__).resolve().parents[1]
REVISION = "1c5a439e831ecbec7e0ea7c79d1c9e22ed67d824"
SOURCE_SHA256 = "d5f6982ba93d94d8de19bceac2d0c843857a0b2ea751e9e1c3876fc0514d22c9"
SOURCE_URL = f"https://huggingface.co/datasets/MahtaFetrat/KaamelDict/resolve/{REVISION}/KaamelDict.csv"
VERSION = "0.1.0"
SCHEMA_VERSION = 1


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value: object) -> bytes:
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode()


def gzip_bytes(data: bytes) -> bytes:
    buffer = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=buffer, compresslevel=9, mtime=0) as stream:
        stream.write(data)
    return buffer.getvalue()


def download_source(destination: Path) -> None:
    if destination.exists():
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(SOURCE_URL, timeout=90) as response:
        data = response.read()
    if sha256(data) != SOURCE_SHA256:
        raise ValueError("Downloaded dictionary checksum mismatch")
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as handle:
        handle.write(data)
        temporary = Path(handle.name)
    temporary.replace(destination)


def runtime_rows(records: list[dict]) -> list[list]:
    rows = []
    for record in records:
        row = [record["word"], record["phonemes"]]
        if record["alignment"] is not None:
            row += [record["diacritized"], record["alignment"]]
        rows.append(row)
    return rows


def validate_runtime(rows: list[list]) -> None:
    keys = set()
    for row in rows:
        if not isinstance(row, list) or len(row) not in (2, 4):
            raise ValueError("Invalid runtime row width")
        word, phonetic = row[:2]
        if not isinstance(word, str) or not isinstance(phonetic, str) or normalize_written(word) != word or not valid_written(word):
            raise ValueError("Invalid written word")
        if not phonetic or not set(phonetic) <= PHONEMES:
            raise ValueError("Invalid phoneme sequence")
        if (word, phonetic) in keys:
            raise ValueError("Duplicate word/pronunciation pair")
        keys.add((word, phonetic))
        if len(row) == 4:
            display, indices = row[2:]
            if not isinstance(display, str) or strip_marks(display) != word or not isinstance(indices, list):
                raise ValueError("Invalid aligned display")
            if len(indices) != len(phonetic) or any(type(i) is not int or not 0 <= i < len(word) for i in indices) or indices != sorted(indices):
                raise ValueError("Invalid aligned phoneme offsets")
            if set(indices) != set(range(len(word))):
                raise ValueError("Incomplete alignment")


def generate(source: Path, output: Path, *, verify_hash: bool = True) -> dict:
    raw = source.read_bytes()
    if verify_hash and sha256(raw) != SOURCE_SHA256:
        raise ValueError("Pinned source checksum mismatch; do not silently substitute revisions")
    records, report = read_dictionary(source)
    if not records:
        raise ValueError("No valid dictionary records")
    rows = runtime_rows(records)
    validate_runtime(rows)
    if verify_hash:
        expected_examples = {
            "مرد": {"mard", "mord"},
            "گرد": {"gard", "gerd", "gord"},
            "گل": {"gel", "gal", "gol"},
        }
        actual = {word: {r[1] for r in rows if r[0] == word} for word in expected_examples}
        if actual != expected_examples or len(rows) != 119251:
            raise ValueError("Pinned dataset regression: unexpected pronunciation groups or record count")
    # Compare identical records in word and reverse-phoneme order. The latter
    # enables a future binary suffix search without a duplicated serialized index.
    word_sorted = json_bytes(rows)
    rows.sort(key=lambda r: (r[1][::-1], r[0], r[1]))
    data = json_bytes(rows)
    compressed = gzip_bytes(data)
    artifact_name = f"dictionary.v{VERSION}.json"
    gzip_name = artifact_name + ".gz"
    manifest = {"version": VERSION, "schemaVersion": SCHEMA_VERSION, "file": gzip_name,
                "compression": "gzip", "sha256": sha256(compressed), "jsonSha256": sha256(data),
                "records": len(rows), "sourceRevision": REVISION, "sourceSha256": sha256(raw),
                "ordering": "reversed-phonemes-ascending,word-ascending",
                "sourceLicense": "GPL (version unspecified by KaamelDict)",
                "dataLicense": "GPL-3.0", "licenseNotice": "DATA_LICENSES.md",
                "sourceUrl": SOURCE_URL}
    output.mkdir(parents=True, exist_ok=True)
    (output / "canonical.jsonl").write_bytes(b"".join(json_bytes(r) for r in records))
    (output / artifact_name).write_bytes(data)
    (output / gzip_name).write_bytes(compressed)
    (output / "manifest.json").write_bytes(json_bytes(manifest))
    report.update({"sourceRevision": REVISION, "sourceSha256": sha256(raw),
                   "sizes": {"sourceBytes": len(raw), "canonicalBytes": (output / "canonical.jsonl").stat().st_size,
                             "runtimeJsonBytes": len(data), "runtimeGzipBytes": len(compressed),
                             "wordSortedGzipBytes": len(gzip_bytes(word_sorted))},
                   "artifactSha256": sha256(compressed)})
    (output / "report.json").write_bytes(json_bytes(report))
    return {key: value for key, value in report.items() if key != "issues"}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "data/raw/KaamelDict.csv")
    parser.add_argument("--output", type=Path, default=ROOT / "data/build")
    args = parser.parse_args()
    download_source(args.source)
    print(json.dumps(generate(args.source, args.output), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
