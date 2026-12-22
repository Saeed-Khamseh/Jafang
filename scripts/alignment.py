"""Conservative, unique segment-to-letter alignment; never guess unmatched phonemes."""
from functools import lru_cache
import unicodedata

from normalize import LETTERS, VOCALIZATION

SHORT_MARKS = {"a": "\u064e", "o": "\u064f", "e": "\u0650"}
SHADDA = "\u0651"
CONSONANTS = {
    "ب": "b", "پ": "p", "ت": "t", "ط": "t", "ث": "s", "س": "s", "ص": "s",
    "ج": "j", "چ": "C", "ح": "h", "ه": "h", "خ": "x", "د": "d", "ذ": "z",
    "ز": "z", "ض": "z", "ظ": "z", "ر": "r", "ژ": "Z", "ش": "S", "ع": "?",
    "ء": "?", "ئ": "?", "ؤ": "?", "أ": "?", "إ": "?", "غ": "q", "ق": "q",
    "ف": "f", "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "و": "v", "ی": "y",
}


def options(letter: str, initial: bool, final: bool) -> set[tuple[str, str]]:
    """Return possible (phoneme span, added diacritics) for one written letter."""
    candidates: set[tuple[str, str]] = set()
    consonant = CONSONANTS.get(letter)
    if consonant:
        for stem, mark in ((consonant, ""), (consonant * 2, SHADDA)):
            candidates.add((stem, mark))
            for vowel, vowel_mark in SHORT_MARKS.items():
                candidates.add((stem + vowel, mark + vowel_mark))
    if letter == "ا":
        candidates.add(("A", ""))
        if initial:
            candidates.add(("?A", ""))
            candidates.update(("?" + v, m) for v, m in SHORT_MARKS.items())
    if letter == "آ":
        candidates.update({("?A", ""), ("A", "")})
    if letter == "و":
        candidates.update({("u", ""), ("o", "")})
    if letter == "ی":
        candidates.add(("i", ""))
    if letter == "ه" and final:
        candidates.add(("e", ""))
    return candidates


def align(word: str, phonemes: str) -> tuple[str, list[int]] | None:
    """Find a unique complete alignment for simple words.

    Formatting, unsupported spellings, silent letters, ezafe ambiguities, and
    multiple complete alignments deliberately yield unknown rather than guesses.
    Coordinates are zero-based Unicode code-point offsets in the normalized word.
    """
    if not word or not phonemes or any(c not in LETTERS for c in word):
        return None

    @lru_cache(maxsize=None)
    def visit(i: int, j: int) -> tuple[tuple[tuple[str, int], ...], ...]:
        if i == len(word):
            return ((),) if j == len(phonemes) else ()
        if j >= len(phonemes):
            return ()
        results = set()
        for span, marks in sorted(options(word[i], i == 0, i == len(word) - 1)):
            if phonemes.startswith(span, j):
                for rest in visit(i + 1, j + len(span)):
                    results.add(((marks, len(span)),) + rest)
                    if len(results) > 1:
                        return tuple(results)
        return tuple(results)

    solutions = visit(0, 0)
    if len(solutions) != 1:
        return None
    solution = solutions[0]
    display = unicodedata.normalize("NFC", "".join(c + marks for c, (marks, _) in zip(word, solution)))
    indices = [index for index, (_, count) in enumerate(solution) for _ in range(count)]
    return display, indices


def strip_marks(value: str) -> str:
    return "".join(c for c in value if c not in VOCALIZATION)
