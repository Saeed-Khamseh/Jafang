import { CONSONANTS, VOWELS } from "./normalization.ts";
import type { NormalizedInput } from "./normalization.ts";
import type { DictionaryRow } from "./types.ts";

type Compatibility = "match" | "mismatch" | "unknown";

const FATHATAN = "\u064b";
const DAMMATAN = "\u064c";
const KASRATAN = "\u064d";
const FATHA = "\u064e";
const DAMMA = "\u064f";
const KASRA = "\u0650";
const SHADDA = "\u0651";
const SUKUN = "\u0652";
const DAGGER_ALEF = "\u0670";
const SHORT: Readonly<Record<string, string>> = { [FATHA]: "a", [DAMMA]: "o", [KASRA]: "e" };
const LONG: Readonly<Record<string, string>> = { [FATHA]: "A", [DAMMA]: "u", [KASRA]: "i", [DAGGER_ALEF]: "A" };
const CONSONANT_LETTERS: Readonly<Record<string, string>> = {
  ب: "b", پ: "p", ت: "t", ط: "t", ث: "s", س: "s", ص: "s", ج: "j", چ: "C",
  ح: "h", ه: "h", خ: "x", د: "d", ذ: "z", ز: "z", ض: "z", ظ: "z", ر: "r",
  ژ: "Z", ش: "S", ع: "?", ء: "?", ئ: "?", ؤ: "?", أ: "?", إ: "?",
  غ: "q", ق: "q", ف: "f", ک: "k", گ: "g", ل: "l", م: "m", ن: "n", و: "v", ی: "y",
};
const NUNATION = new Set([FATHATAN, DAMMATAN, KASRATAN]);

/** Conservative terminal fatḥatan support even when source alignment is missing. */
function terminalTanwin(row: DictionaryRow, letter: number, mark: string): Compatibility {
  const [word, phonemes] = row;
  const chars = [...word.replace(/[ \u200c]/gu, "")];
  const last = chars.length - 1;
  // Persian fatḥatan often appears on the final alef or the preceding letter.
  if (mark === FATHATAN && chars[last] === "ا" && (letter === last || letter === last - 1)) {
    const consonant = CONSONANT_LETTERS[chars[last - 1] ?? ""];
    if (consonant === undefined) return "unknown";
    return phonemes.endsWith(consonant + "an") ? "match" : "mismatch";
  }
  // Other forms are not currently reliably aligned by the source pipeline.
  return "unknown";
}

function alignedMark(row: readonly [string, string, string, readonly number[]], letter: number, mark: string): Compatibility {
  const [word, phonemes, , positions] = row;
  const indices: number[] = [];
  for (let i = 0; i < positions.length; i++) {
    if (positions[i] === letter) indices.push(i);
  }
  if (indices.length === 0) return "unknown";

  const local = indices.map(i => phonemes[i]!).join("");
  const consonants = [...local].filter(c => CONSONANTS.has(c));
  const firstConsonant = consonants[0];
  const lastIndex = indices[indices.length - 1]!;
  const next = phonemes[lastIndex + 1];
  const nextLetter = word[letter + 1];

  if (mark === SHADDA) {
    return firstConsonant !== undefined && [...local].some((c, i) => c === firstConsonant && local[i + 1] === c) ? "match" : "mismatch";
  }
  if (mark === SUKUN) {
    // A consonant followed directly by another consonant (or word end) is
    // unvocalized; a following written vowel letter still counts as its vowel.
    if (!firstConsonant || consonants.length !== 1 || [...local].some(c => VOWELS.has(c))) return "mismatch";
    return next === undefined || CONSONANTS.has(next) ? "match" : "mismatch";
  }
  if (NUNATION.has(mark)) return terminalTanwin(row, letter, mark);

  const short = SHORT[mark];
  const long = LONG[mark];
  if (!short && !long) return "unknown";
  // A short mark is supported by the vowel tied to this consonant/initial alef.
  if (short && local.includes(short)) return "match";
  if (mark === DAGGER_ALEF && local.includes("A")) return "match";

  // Persian redundant vocalization before a written vowel: خُورد /xord/,
  // دُوست /dust/, etc. Match only when the adjacent letter represents that
  // vowel, rather than treating an arbitrary following vowel as evidence.
  if (firstConsonant && next && positions[lastIndex + 1] === letter + 1) {
    if ((short === next || long === next) &&
      ((nextLetter === "و" && (next === "o" || next === "u")) ||
       (nextLetter === "ی" && next === "i") ||
       (nextLetter === "ا" && next === "A") ||
       (nextLetter === "ه" && next === "e" && letter + 1 === word.length - 1))) {
      return "match";
    }
  }
  return "mismatch";
}

/** Never silently replace a marked input with an incompatible pronunciation. */
export function matchDiacritics(row: DictionaryRow, query: NormalizedInput): Compatibility {
  let unknown = false;
  for (const [letter, marks] of query.marks) {
    // Two contradictory explicit vowel marks or a vowel together with sukun
    // cannot describe one segment; do not let an aligned vowel letter make
    // contradictory marks look compatible.
    const vowels = marks.filter(mark => mark !== SHADDA && mark !== SUKUN);
    if (vowels.length > 1 || (marks.includes(SUKUN) && vowels.length > 0) ||
        (marks.includes(SUKUN) && marks.includes(SHADDA))) return "mismatch";
    for (const mark of marks) {
      const match = row.length === 4
        ? alignedMark(row, letter, mark)
        : NUNATION.has(mark) ? terminalTanwin(row, letter, mark) : "unknown";
      if (match === "mismatch") return "mismatch";
      if (match === "unknown") unknown = true;
    }
  }
  return unknown ? "unknown" : "match";
}
