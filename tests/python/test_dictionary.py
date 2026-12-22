import csv
import gzip
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from alignment import align, strip_marks
from build_dictionary import generate, validate_runtime, sha256
from import_kaamel import read_dictionary
from normalize import normalize_written, normalize_phonemes, written_letter_count


class NormalizationTests(unittest.TestCase):
    def test_persian_variants_and_joiners(self):
        self.assertEqual(normalize_written("  كِتاب\u200c\u200cها  "), "کتاب\u200cها")
        self.assertEqual(normalize_written("يک \t  كلمه"), "یک کلمه")
        self.assertEqual(normalize_written("آئین"), "آئین")
        self.assertEqual(normalize_written("ﺱ"), "س")
        self.assertEqual(written_letter_count("سِپُرد"), 4)
        self.assertEqual(written_letter_count("کتاب\u200c ها"), 6)

    def test_phonemes_are_case_sensitive_and_boundaries_not_segments(self):
        self.assertEqual(normalize_phonemes(("m", "A", "h")), "mAh")
        self.assertEqual(normalize_phonemes(("m", "a", "r", "d", " ")), "mard")
        self.assertEqual(normalize_phonemes(("S", "a", "h", "r")), "Sahr")
        for value in [(), (" ",), ("s", ""), ("foo",), ("!",), "mard"]:
            with self.assertRaises(ValueError):
                normalize_phonemes(value)


class AlignmentTests(unittest.TestCase):
    def test_distinct_short_vowels(self):
        self.assertEqual(align("مرد", "mard"), ("مَرد", [0, 0, 1, 2]))
        self.assertEqual(align("مرد", "mord"), ("مُرد", [0, 0, 1, 2]))
        self.assertEqual(align("گرد", "gerd"), ("گِرد", [0, 0, 1, 2]))
        self.assertEqual(align("گل", "gol"), ("گُل", [0, 0, 1]))
        self.assertEqual(align("گل", "gel"), ("گِل", [0, 0, 1]))

    def test_long_vowels_and_gemination(self):
        self.assertEqual(align("ماه", "mAh"), ("ماه", [0, 1, 2]))
        self.assertEqual(align("آب", "?Ab"), ("آب", [0, 0, 1]))
        display, positions = align("در", "dorr")
        self.assertIn("\u0651", display)
        self.assertEqual(strip_marks(display), "در")
        self.assertEqual(positions, [0, 0, 1, 1])

    def test_unknown_mapping_never_guesses(self):
        self.assertIsNone(align("خواهی", "xAhi"))  # silent waw
        self.assertIsNone(align("مرد", "xord"))
        self.assertIsNone(align("هم\u200cراه", "hamrAh"))
        self.assertIsNone(align("مرد", "ma"))


class PipelineTests(unittest.TestCase):
    def write_fixture(self, path: Path):
        with path.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(["grapheme", "phoneme", "nodiff", "POS", "prob"])
            writer.writerow(["مرد", repr([tuple("mord"), tuple("mard")]), "False", "['VERB','NOUN']", "[50,50]"])
            writer.writerow(["گرد", repr([tuple("gard"), tuple("gerd"), tuple("gord")]), "False", "[]", "[]"])
            writer.writerow(["گل", repr([tuple("gel"), tuple("gol")]), "False", "['NOUN']", "[100]"])
            writer.writerow(["مرد ", repr([tuple("mard ")]), "False", "[]", "[]"])
            writer.writerow(["خراب", repr([("x", "")]), "False", "[]", "[]"])
            writer.writerow(["خالی", "[]", "False", "[]", "[]"])
            writer.writerow(["خواهی", repr([tuple("xAhi")]), "False", "[]", "[]"])
            writer.writerow(["مْرد", repr([tuple("mard")]), "False", "[]", "[]"])

    def test_import_preserves_distinctions_and_metadata_uncertainty(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "fixture.csv"
            self.write_fixture(src)
            records, report = read_dictionary(src)
            table = {(r["word"], r["phonemes"]): r for r in records}
            self.assertEqual({p for w, p in table if w == "مرد"}, {"mard", "mord"})
            self.assertEqual({p for w, p in table if w == "گرد"}, {"gard", "gerd", "gord"})
            self.assertEqual({p for w, p in table if w == "گل"}, {"gel", "gol"})
            self.assertEqual(table["مرد", "mord"]["sources"][0]["pos"], "VERB")
            self.assertIsNone(table["گل", "gol"]["sources"][0]["pos"])
            self.assertEqual(table["گل", "gol"]["sources"][0]["unassigned_pos_raw"], "['NOUN']")
            self.assertEqual(len(table["مرد", "mard"]["sources"]), 3)
            self.assertIsNone(table["مرد", "mard"]["alignment"])  # explicit source mark not overwritten
            self.assertEqual(report["counts"]["invalid_pronunciation"], 1)
            self.assertEqual(report["counts"]["invalid_pronunciation_list"], 1)
            self.assertEqual(report["counts"]["metadata_length_mismatch"], 2)

    def test_reproducibility_and_artifact_manifest(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            src = root / "fixture.csv"
            self.write_fixture(src)
            with self.assertRaisesRegex(ValueError, "checksum"):
                generate(src, root / "locked")
            a, b = root / "a", root / "b"
            generate(src, a, verify_hash=False)
            generate(src, b, verify_hash=False)
            for p in a.iterdir():
                self.assertEqual(p.read_bytes(), (b / p.name).read_bytes())
            manifest = json.loads((a / "manifest.json").read_text())
            compressed = (a / manifest["file"]).read_bytes()
            self.assertEqual(sha256(compressed), manifest["sha256"])
            data = gzip.decompress(compressed)
            self.assertEqual(sha256(data), manifest["jsonSha256"])
            rows = json.loads(data)
            validate_runtime(rows)
            self.assertEqual(rows, sorted(rows, key=lambda r: (r[1][::-1], r[0], r[1])))

    def test_invalid_runtime_rows(self):
        for rows in [
            [["مرد", "mard"], ["مرد", "mard"]],
            [["مرد", "mard", "مَرد", [0, 0, 7, 2]]],
            [["مرد", ""]],
            [["مرد", "mard", "گَرد", [0, 0, 1, 2]]],
            [["مرد", "mard", "مَرد", [0, 0, 0, 2]]],
        ]:
            with self.assertRaises(ValueError):
                validate_runtime(rows)


if __name__ == "__main__":
    unittest.main()
