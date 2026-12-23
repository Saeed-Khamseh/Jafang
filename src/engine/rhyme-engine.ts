import { syllablePattern } from "./meter.ts";
import { normalizeInput } from "./normalization.ts";
import { matchDiacritics } from "./diacritics.ts";
import { validateRows, decodeDictionary } from "./dictionary.ts";
import type { DictionaryRow, LookupResult, Pronunciation, RhymeResult, SearchOptions, SearchResult } from "./types.ts";

function lookupKey(word: string): string {
  return word.replace(/[ \u200c]/gu, "");
}

/** Compare a word's reversed phonetic representation to a reversed prefix.
 *  Zero means startsWith(prefix), not necessarily exact equality.
 */
function compareSuffix(phonemes: string, suffix: string): number {
  const n = Math.min(phonemes.length, suffix.length);
  for (let i = 0; i < n; i++) {
    const diff = phonemes.charCodeAt(phonemes.length - 1 - i) - suffix.charCodeAt(suffix.length - 1 - i);
    if (diff !== 0) return diff;
  }
  return phonemes.length < suffix.length ? -1 : 0;
}

function integer(value: number, name: string, min: number): void {
  if (!Number.isSafeInteger(value) || value < min) throw new RangeError(`Invalid ${name}`);
}

/** Framework-independent, synchronous search after data is validated and loaded. */
export class RhymeEngine {
  readonly #rows: readonly DictionaryRow[];
  readonly #wordOrder: Uint32Array;
  readonly #lengths: Uint16Array;
  readonly #patterns = new Map<number, string | null>();
  readonly maxWrittenLength: number;

  private constructor(rows: readonly DictionaryRow[]) {
    this.#rows = rows;
    this.#lengths = new Uint16Array(rows.length);
    // Temporary normalized keys are discarded after sorting. Retain only a
    // compact permutation of row IDs, rather than a second full word map.
    const keys = rows.map(row => lookupKey(row[0]));
    this.#wordOrder = Uint32Array.from({ length: rows.length }, (_, i) => i);
    for (let i = 0; i < rows.length; i++) this.#lengths[i] = keys[i]!.length;
    this.maxWrittenLength = this.#lengths.reduce((max, n) => Math.max(max, n), 0);
    this.#wordOrder.sort((a, b) => keys[a]! < keys[b]! ? -1 : keys[a]! > keys[b]! ? 1 : a - b);
  }

  /** Validates schema and ordering; callers must not mutate supplied rows. */
  static fromRows(value: unknown): RhymeEngine {
    return new RhymeEngine(validateRows(value));
  }

  static fromJSON(json: string): RhymeEngine {
    return RhymeEngine.fromRows(JSON.parse(json));
  }

  static async fromGzip(bytes: Uint8Array, manifest: unknown): Promise<RhymeEngine> {
    return new RhymeEngine(await decodeDictionary(bytes, manifest));
  }

  get size(): number {
    return this.#rows.length;
  }

  pronunciation(id: number): Pronunciation {
    integer(id, "pronunciationId", 0);
    const row = this.#rows[id];
    if (!row) throw new RangeError("Unknown pronunciationId");
    return { id, word: row[0], phonemes: row[1], writtenLength: this.#lengths[id]!,
      diacritized: row.length === 4 ? row[2] : null,
      alignment: row.length === 4 ? row[3].slice() : null };
  }

  lookup(input: string): LookupResult {
    const query = normalizeInput(input);
    const base = { normalizedWord: query.word, pronunciations: [], availablePronunciations: [], uncertainPronunciations: [] };
    if (input.trim() === "") return { ...base, status: "empty" };
    if (!query.valid) return { ...base, status: "invalid-input" };
    const low = this.#wordBound(query.key, false);
    const high = this.#wordBound(query.key, true);
    if (low === high) return { ...base, status: "not-found" };
    const candidates = Array.from(this.#wordOrder.subarray(low, high));
    // Prefer exact separator spelling. Only fall back to equivalent joined
    // spellings when the exact normalized form is absent.
    const exact = candidates.filter(id => this.#rows[id]![0] === query.word);
    const ids = exact.length ? exact : candidates;
    const availablePronunciations = ids.map(id => this.pronunciation(id));
    if (query.marks.size === 0) return { ...base, status: "resolved", pronunciations: availablePronunciations, availablePronunciations };
    const pronunciations: Pronunciation[] = [];
    const uncertainPronunciations: Pronunciation[] = [];
    for (const id of ids) {
      const match = matchDiacritics(this.#rows[id]!, query);
      if (match === "match") pronunciations.push(this.pronunciation(id));
      else if (match === "unknown") uncertainPronunciations.push(this.pronunciation(id));
    }
    const status = pronunciations.length > 0 ? "resolved" :
      uncertainPronunciations.length > 0 ? "unresolved-diacritics" : "unsupported-diacritics";
    return { normalizedWord: query.word, status, pronunciations, availablePronunciations, uncertainPronunciations };
  }

  #wordBound(key: string, upper: boolean): number {
    let low = 0;
    let high = this.#wordOrder.length;
    while (low < high) {
      const mid = low + Math.floor((high - low) / 2);
      const candidate = lookupKey(this.#rows[this.#wordOrder[mid]!]![0]);
      if (candidate < key || (upper && candidate === key)) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  #bound(suffix: string, upper: boolean): number {
    let low = 0;
    let high = this.#rows.length;
    while (low < high) {
      const mid = low + Math.floor((high - low) / 2);
      const cmp = compareSuffix(this.#rows[mid]![1], suffix);
      if (cmp < 0 || (upper && cmp === 0)) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  #pattern(id: number): string | null {
    if (!this.#patterns.has(id)) {
      const row = this.#rows[id]!;
      this.#patterns.set(id, syllablePattern(row[1], row[0]));
    }
    return this.#patterns.get(id)!;
  }

  search(options: SearchOptions): SearchResult {
    const { pronunciationId, suffixLength, maxWordLength = Number.MAX_SAFE_INTEGER,
      offset = 0, limit = 50, meter = "all" } = options;
    integer(pronunciationId, "pronunciationId", 0);
    const selected = this.#rows[pronunciationId];
    if (!selected) throw new RangeError("Unknown pronunciationId");
    integer(suffixLength, "suffixLength", 1);
    if (suffixLength > selected[1].length) throw new RangeError("Suffix exceeds pronunciation length");
    integer(maxWordLength, "maxWordLength", 1);
    integer(offset, "offset", 0);
    integer(limit, "limit", 0);

    const suffix = selected[1].slice(-suffixLength);
    if (!["all", "count", "weight"].includes(meter)) throw new RangeError("Invalid meter filter");
    const pattern = meter === "all" ? null : this.#pattern(pronunciationId);
    if (meter !== "all" && pattern === null) return { suffix, total: 0, totalPronunciations: 0, offset, results: [], meterUnavailable: true, uncertainPronunciations: 0 };
    const lo = this.#bound(suffix, false);
    const hi = this.#bound(suffix, true);
    const seen = new Set<string>();
    const page = new Map<string, Pronunciation[]>();
    let totalPronunciations = 0, uncertainPronunciations = 0;

    // Exact distinct-word count requires scanning only the matching range.
    // Materialize pronunciation objects only for the requested page.
    for (let id = lo; id < hi; id++) {
      if (id === pronunciationId || this.#lengths[id]! > maxWordLength) continue;
      if (pattern !== null) {
        const candidate = this.#pattern(id);
        if (candidate === null) { uncertainPronunciations++; continue; }
        if (meter === "weight" ? candidate !== pattern : candidate.length !== pattern.length) continue;
      }
      const word = this.#rows[id]![0];
      totalPronunciations++;
      if (!seen.has(word)) {
        const index = seen.size;
        seen.add(word);
        if (index >= offset && index - offset < limit) page.set(word, []);
      }
      const group = page.get(word);
      if (group) group.push(this.pronunciation(id));
    }
    const results: RhymeResult[] = [...page].map(([word, pronunciations]) => ({ word, pronunciations }));
    return { suffix, total: seen.size, totalPronunciations, offset, results, meterUnavailable: false, uncertainPronunciations };
  }
}
