import { PHONEMES, LETTERS, VOCALIZATION_MARKS, ZWNJ } from "./normalization.ts";
import type { DictionaryRow, DictionaryManifest } from "./types.ts";

/** Lexical comparison from the last segment, without allocating a reversed string. */
export function compareReversed(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const diff = a.charCodeAt(a.length - 1 - i) - b.charCodeAt(b.length - 1 - i);
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

export function compareRows(a: DictionaryRow, b: DictionaryRow): number {
  return compareReversed(a[1], b[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
}

function normalizedWord(word: string): boolean {
  if (word.length === 0 || word.normalize("NFKC") !== word) return false;
  let previousLetter = false;
  for (const c of word) {
    if (LETTERS.has(c)) previousLetter = true;
    else if ((c === " " || c === ZWNJ) && previousLetter) previousLetter = false;
    else return false;
  }
  return previousLetter;
}

function alignedDisplay(word: string, display: string): boolean {
  if (display.normalize("NFC") !== display) return false;
  let index = 0;
  for (const c of display) {
    if (VOCALIZATION_MARKS.has(c)) {
      if (index === 0) return false;
    } else {
      if (c !== word[index]) return false;
      index++;
    }
  }
  return index === word.length;
}

export function validateRows(value: unknown): readonly DictionaryRow[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error("Dictionary must be a non-empty array");
  let previous: DictionaryRow | undefined;
  for (const [index, raw] of value.entries()) {
    if (!Array.isArray(raw) || (raw.length !== 2 && raw.length !== 4)) throw new Error(`Invalid dictionary row ${index}`);
    const [word, phonemes, display, alignment] = raw;
    if (typeof word !== "string" || typeof phonemes !== "string" || !phonemes ||
        [...phonemes].some(c => !PHONEMES.has(c))) throw new Error(`Invalid word/phonemes at row ${index}`);
    if (!normalizedWord(word)) throw new Error(`Non-normalized spelling at row ${index}`);
    if (raw.length === 4) {
      if (typeof display !== "string" || !Array.isArray(alignment) || alignment.length !== phonemes.length ||
          [...word].some(c => !LETTERS.has(c))) throw new Error(`Invalid alignment at row ${index}`);
      if (!alignedDisplay(word, display)) throw new Error(`Invalid marked spelling at row ${index}`);
      let last = -1;
      for (const offset of alignment) {
        if (!Number.isInteger(offset) || offset < 0 || offset >= word.length || offset < last || offset > last + 1) {
          throw new Error(`Invalid phonetic offset at row ${index}`);
        }
        last = offset;
      }
      if (last !== word.length - 1) throw new Error(`Incomplete alignment at row ${index}`);
    }
    const row = raw as unknown as DictionaryRow;
    if (previous && compareRows(previous, row) >= 0) throw new Error(`Duplicate or unsorted dictionary row ${index}`);
    previous = row;
  }
  return value as readonly DictionaryRow[];
}

const SHA256 = /^[\da-f]{64}$/u;

export function parseManifest(value: unknown): DictionaryManifest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Invalid dictionary manifest");
  const m = value as Record<string, unknown>;
  if (m.schemaVersion !== 1 || m.compression !== "gzip" ||
      m.ordering !== "reversed-phonemes-ascending,word-ascending" ||
      typeof m.version !== "string" || !/^\d+\.\d+\.\d+$/u.test(m.version) ||
      m.file !== `dictionary.v${m.version}.json.gz` ||
      typeof m.sha256 !== "string" || !SHA256.test(m.sha256) ||
      typeof m.jsonSha256 !== "string" || !SHA256.test(m.jsonSha256) ||
      typeof m.records !== "number" || !Number.isSafeInteger(m.records) || m.records < 1 ||
      typeof m.sourceRevision !== "string" || !/^[\da-f]{40}$/u.test(m.sourceRevision)) {
    throw new Error("Unsupported or invalid dictionary manifest");
  }
  return m as unknown as DictionaryManifest;
}

async function hash(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const result = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(result)].map(value => value.toString(16).padStart(2, "0")).join("");
}

/** Consume downloaded Gzip bytes. Fetching/storage is deliberately outside the engine. */
export async function decodeDictionary(bytes: Uint8Array, value: unknown): Promise<readonly DictionaryRow[]> {
  const manifest = parseManifest(value);
  // Make a stable ArrayBuffer-backed snapshot for the native Web APIs.
  const compressed = new Uint8Array(bytes);
  if (await hash(compressed) !== manifest.sha256) throw new Error("Compressed dictionary checksum mismatch");
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const plain = new Uint8Array(await new Response(stream).arrayBuffer());
  if (await hash(plain) !== manifest.jsonSha256) throw new Error("JSON dictionary checksum mismatch");
  const rows = validateRows(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain)));
  if (rows.length !== manifest.records) throw new Error("Dictionary record count mismatch");
  return rows;
}
