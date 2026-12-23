import type { MeterFilter } from "./meter.ts";

/** Schema v1: optional alignment/display fields are present together. */
export type DictionaryRow =
  | readonly [word: string, phonemes: string]
  | readonly [word: string, phonemes: string, diacritized: string, alignment: readonly number[]];

export interface Pronunciation {
  /** Stable for the loaded dictionary version and ordering; not a universal word ID. */
  readonly id: number;
  readonly word: string;
  readonly phonemes: string;
  readonly writtenLength: number;
  /** Rule-derived, not linguistically verified; null when unknown. */
  readonly diacritized: string | null;
  /** One normalized-word code-point offset per phoneme, or null when unknown. */
  readonly alignment: readonly number[] | null;
}

export type LookupStatus = "empty" | "invalid-input" | "not-found" | "resolved" | "unsupported-diacritics" | "unresolved-diacritics";

export interface LookupResult {
  readonly status: LookupStatus;
  readonly normalizedWord: string;
  readonly pronunciations: readonly Pronunciation[];
  /** All source pronunciations of this spelling, including incompatible ones. */
  readonly availablePronunciations: readonly Pronunciation[];
  /** These cannot be checked reliably against explicitly entered marks. */
  readonly uncertainPronunciations: readonly Pronunciation[];
}

export interface SearchOptions {
  readonly pronunciationId: number;
  readonly suffixLength: number;
  readonly maxWordLength?: number;
  readonly meter?: MeterFilter;
  readonly offset?: number;
  readonly limit?: number;
}

export interface RhymeResult {
  readonly word: string;
  /** Each matching pronunciation of this word; display them without duplicating words. */
  readonly pronunciations: readonly Pronunciation[];
}

export interface SearchResult {
  readonly suffix: string;
  /** Number of distinct written forms after applying filters and exclusions. */
  readonly total: number;
  readonly totalPronunciations: number;
  readonly meterUnavailable: boolean;
  readonly uncertainPronunciations: number;
  readonly offset: number;
  readonly results: readonly RhymeResult[];
}

export interface DictionaryManifest {
  readonly version: string;
  readonly schemaVersion: 1;
  readonly file: string;
  readonly compression: "gzip";
  readonly sha256: string;
  readonly jsonSha256: string;
  readonly records: number;
  readonly sourceRevision: string;
  readonly ordering: "reversed-phonemes-ascending,word-ascending";
}
