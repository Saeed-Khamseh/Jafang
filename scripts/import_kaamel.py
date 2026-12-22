"""Read the pinned KaamelDict CSV, preserving uncertain metadata and provenance."""
import ast
import csv
from collections import Counter
import math
from pathlib import Path
from typing import Any

from normalize import normalize_written, normalize_phonemes, valid_written, VOCALIZATION
from alignment import align

COLUMNS = ["grapheme", "phoneme", "nodiff", "POS", "prob"]


def parse_list(text: str) -> list:
    parsed = ast.literal_eval(text)
    if not isinstance(parsed, list):
        raise ValueError("expected a list")
    return parsed


def read_dictionary(path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    counts: Counter = Counter()
    issues: list[dict] = []
    records: dict[tuple[str, str], dict] = {}

    def issue(line: int, word: str, kind: str, detail: str) -> None:
        counts[kind] += 1
        issues.append({"line": line, "word": word, "kind": kind, "detail": detail})

    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != COLUMNS:
            raise ValueError(f"Unexpected source schema: {reader.fieldnames!r}")
        for row in reader:
            line = reader.line_num
            counts["source_rows"] += 1
            if None in row or any(row[c] is None for c in COLUMNS):
                issue(line, "", "invalid_row", "wrong number of fields")
                continue
            original = row["grapheme"]
            word = normalize_written(original)
            if word != original:
                counts["normalized_rows"] += 1
            if not valid_written(word):
                issue(line, original, "invalid_written", "unsupported or empty spelling")
                continue
            try:
                pronunciations = parse_list(row["phoneme"])
                if not pronunciations:
                    raise ValueError("no pronunciations")
            except (SyntaxError, ValueError, TypeError) as exc:
                issue(line, original, "invalid_pronunciation_list", str(exc))
                continue

            parsed_metadata: dict[str, list | None] = {}
            for field in ("POS", "prob"):
                try:
                    value = parse_list(row[field])
                except (SyntaxError, ValueError, TypeError):
                    issue(line, original, "invalid_metadata", field)
                    parsed_metadata[field] = None
                    continue
                parsed_metadata[field] = value
                if value and len(value) != len(pronunciations):
                    issue(line, original, "metadata_length_mismatch", field)

            nodiff: bool | None = {"True": True, "False": False}.get(row["nodiff"])
            if nodiff is None:
                issue(line, original, "invalid_nodiff", row["nodiff"])
            for index, phoneme in enumerate(pronunciations):
                counts["source_pronunciations"] += 1
                try:
                    phonetic = normalize_phonemes(phoneme)
                except ValueError as exc:
                    issue(line, original, "invalid_pronunciation", f"index={index}: {exc}")
                    continue
                if " " in phoneme:
                    counts["pronunciations_with_boundary"] += 1
                key = (word, phonetic)
                if key in records:
                    counts["duplicate_normalized_pronunciations"] += 1
                else:
                    records[key] = {"word": word, "phonemes": phonetic,
                                    "verification": "source-unverified", "sources": []}
                pos = parsed_metadata["POS"]
                prob = parsed_metadata["prob"]
                pos_at = pos[index] if pos and len(pos) == len(pronunciations) else None
                if not isinstance(pos_at, str) or pos_at in ("", "-"):
                    pos_at = None
                prob_at = prob[index] if prob and len(prob) == len(pronunciations) else None
                if not isinstance(prob_at, (int, float)) or isinstance(prob_at, bool) or not math.isfinite(prob_at) or not 0 <= prob_at <= 100:
                    prob_at = None
                # Preserve raw metadata strings when they cannot be matched to pronunciations;
                # never infer an association from position when the lengths differ.
                source = {"line": line, "word": original, "index": index,
                          "units": list(phoneme), "nodiff": nodiff, "pos": pos_at,
                          "probability": prob_at}
                if pos is None or pos and len(pos) != len(pronunciations):
                    source["unassigned_pos_raw"] = row["POS"]
                if prob is None or prob and len(prob) != len(pronunciations):
                    source["unassigned_probability_raw"] = row["prob"]
                records[key]["sources"].append(source)

    result = []
    for key in sorted(records):
        record = records[key]
        # If any source provided explicit marks, preserve them in its source spelling,
        # but do not synthesize a replacement without comparing mark constraints.
        has_marks = any(any(c in VOCALIZATION for c in s["word"]) for s in record["sources"])
        mapping = None if has_marks else align(*key)
        if mapping is not None:
            record["diacritized"], record["alignment"] = mapping
            record["alignment_status"] = "rule-derived-unique"
            counts["aligned_records"] += 1
        else:
            record["diacritized"] = None
            record["alignment"] = None
            record["alignment_status"] = "unknown"
            counts["unaligned_records"] += 1
        result.append(record)
    counts["unique_records"] = len(result)
    counts["unique_words"] = len({r["word"] for r in result})
    return result, {"counts": dict(sorted(counts.items())), "issues": issues}
