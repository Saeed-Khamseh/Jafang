"""Stage only the validated compact dictionary and license notices for Pages."""
import argparse
import gzip
import json
from pathlib import Path
import shutil

from build_dictionary import ROOT, VERSION, SCHEMA_VERSION, SOURCE_SHA256, sha256, validate_runtime


def stage(build: Path, destination: Path) -> None:
    manifest = json.loads((build / "manifest.json").read_text(encoding="utf-8"))
    expected = f"dictionary.v{VERSION}.json.gz"
    if (manifest["version"], manifest["schemaVersion"], manifest["file"], manifest["sourceSha256"]) != (VERSION, SCHEMA_VERSION, expected, SOURCE_SHA256):
        raise ValueError("Unexpected dictionary manifest")
    compressed = (build / expected).read_bytes()
    plain = gzip.decompress(compressed)
    if sha256(compressed) != manifest["sha256"] or sha256(plain) != manifest["jsonSha256"]:
        raise ValueError("Dictionary integrity check failed")
    rows = json.loads(plain)
    validate_runtime(rows)
    if len(rows) != manifest["records"]:
        raise ValueError("Manifest record count mismatch")
    destination.mkdir(parents=True, exist_ok=True)
    (destination / "licenses").mkdir(exist_ok=True)
    for name in (expected, "manifest.json"):
        shutil.copyfile(build / name, destination / name)
    shutil.copyfile(ROOT / "DATA_LICENSES.md", destination / "DATA_LICENSES.md")
    shutil.copyfile(ROOT / "licenses/GPL-3.0.txt", destination / "licenses/GPL-3.0.txt")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", type=Path, default=ROOT / "data/build")
    parser.add_argument("--destination", type=Path, default=ROOT / "dist/dictionary")
    args = parser.parse_args()
    stage(args.build, args.destination)
