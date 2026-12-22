/** Keep the dictionary normalization in sync with scripts/normalize.py. */
export const LETTERS = new Set("اآأإءؤئبپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیةۀ");
export const PHONEMES = new Set("AaueiobptdjCxhqrzSZsfgklmnvy?");
export const ZWNJ = "\u200c";
export const VOCALIZATION_MARKS = new Set(["\u064b", "\u064c", "\u064d", "\u064e", "\u064f", "\u0650", "\u0651", "\u0652", "\u0670"]);
export const VOWELS = new Set("aeoAiu");
export const CONSONANTS = new Set([...PHONEMES].filter(p => !VOWELS.has(p)));

const variants: Readonly<Record<string, string>> = { "ك": "ک", "ي": "ی", "ى": "ی", "ـ": "", "\u200d": "" };

export interface NormalizedInput {
  readonly word: string;
  /** Separator-independent key for fallback lookup. */
  readonly key: string;
  /** Explicit vocalization marks indexed by written letter, not string offset. */
  readonly marks: ReadonlyMap<number, readonly string[]>;
  readonly valid: boolean;
}

export function normalizeInput(input: string): NormalizedInput {
  const clean = [...input.normalize("NFKC")]
    .map(c => Object.hasOwn(variants, c) ? variants[c] : c).join("").normalize("NFC");
  let rawWord = "";
  let letterIndex = -1;
  let previousWasLetter = false;
  let valid = true;
  const marks = new Map<number, string[]>();

  for (const c of clean) {
    if (LETTERS.has(c)) {
      rawWord += c;
      letterIndex++;
      previousWasLetter = true;
    } else if (VOCALIZATION_MARKS.has(c)) {
      if (!previousWasLetter) valid = false;
      else {
        const existing = marks.get(letterIndex) ?? [];
        // Repeated identical marks are harmless. Conflicting vowel marks are
        // evaluated together and cannot silently turn into an unmarked query.
        if (!existing.includes(c)) existing.push(c);
        marks.set(letterIndex, existing);
      }
    } else if (c === ZWNJ || /\s/u.test(c)) {
      rawWord += c;
      previousWasLetter = false;
    } else {
      valid = false;
      previousWasLetter = false;
    }
  }

  const word = rawWord.replace(/[\s\u200c]+/gu, run => /\s/u.test(run) ? " " : ZWNJ)
    .replace(/^[ \u200c]+|[ \u200c]+$/gu, "");
  const key = word.replace(/[ \u200c]/gu, "");
  return { word, key, marks, valid: valid && key.length > 0 };
}

/** Fast validation/counting for already-normalized runtime dictionary rows. */
export function writtenLetterCount(input: string): number {
  return normalizeInput(input).key.length;
}
