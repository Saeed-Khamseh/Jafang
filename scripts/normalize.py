"""Conservative Persian orthographic and KaamelDict phoneme normalization."""
import re
import unicodedata

ZWNJ = "\u200c"
# These are orthographic variants in Persian, not hamza/long-vowel distinctions.
VARIANTS = str.maketrans({"ك": "ک", "ي": "ی", "ى": "ی", "ـ": "", "\u200d": ""})
VOCALIZATION = frozenset("\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0670")
LETTERS = frozenset("اآأإءؤئبپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیةۀ")
PHONEMES = frozenset("AaueiobptdjCxhqrzSZsfgklmnvy?")


def normalize_written(value: str) -> str:
    """Fold presentation forms and Arabic variants; retain meaningful separators."""
    text = unicodedata.normalize("NFC", unicodedata.normalize("NFKC", value).translate(VARIANTS))
    text = "".join(c for c in text if c not in VOCALIZATION)
    text = re.sub(r"[\s\u200c]+", lambda m: " " if any(c.isspace() for c in m[0]) else ZWNJ, text)
    return text.strip(" " + ZWNJ)


def written_letter_count(word: str) -> int:
    return sum(c in LETTERS for c in normalize_written(word))


def valid_written(word: str) -> bool:
    return bool(word) and any(c in LETTERS for c in word) and all(c in LETTERS or c in (" ", ZWNJ) for c in word)


def normalize_phonemes(units: object) -> str:
    """Strip non-phonemic ASCII spaces; preserve raw boundaries in canonical sources."""
    if not isinstance(units, (list, tuple)) or not units:
        raise ValueError("expected a non-empty phoneme sequence")
    if any(not isinstance(c, str) or len(c) != 1 or c not in PHONEMES | {" "} for c in units):
        raise ValueError("invalid or undocumented phonetic unit")
    phonetic = "".join(c for c in units if c != " ")
    if not phonetic:
        raise ValueError("empty phonetic sequence")
    return phonetic
