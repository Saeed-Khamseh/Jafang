# Phase 2 — Rhyme engine

## Scope

The engine is a pure TypeScript module with no DOM, framework, network requests
or persistent storage. The website intentionally remains a landing page until
Phase 3. This engine matches phonetic suffixes, **not complete classical Persian
rhyme rules**.

## API

```ts
import { RhymeEngine } from "./src/engine/index.ts";

// Either already parsed schema-v1 rows:
const engine = RhymeEngine.fromRows(rows);
// Or the published Gzip payload and manifest:
// const engine = await RhymeEngine.fromGzip(compressedBytes, manifest);

const lookup = engine.lookup("مُرد");
if (lookup.status === "resolved") {
  const selected = lookup.pronunciations[0]!;
  const result = engine.search({
    pronunciationId: selected.id,
    suffixLength: 3,  // ord
    maxWordLength: 4, // omit for unlimited
    meter: "weight", // optional: "all", "count", "weight"
    offset: 0,
    limit: 50,
  });
}
```

- `lookup(input)`: returns all compatible pronunciations (not a single
  automatically chosen one), the full set of available pronunciations and any
  that cannot be checked reliably against explicitly entered marks.
- `pronunciation(id)`: resolves a dictionary-version-specific ID to its word,
  phonetic segments, written length, optional marked spelling and optional
  phoneme offsets. Do not retain IDs across dictionary revisions.
- `search(options)`: selects any continuous suffix of the chosen pronunciation,
  returns exact distinct-written-word count and total matching pronunciation
  count, excluding the selected pronunciation itself. Results are grouped by
  normalized written form and retain every matching alternative pronunciation.
  On the same spelling, a different pronunciation can still match a shorter
  suffix. Results are deterministic and paginated; `limit: 0` counts only.
  `limit: total` can retrieve all suggestions explicitly for copy-all.
- `writtenLetterCount(input)`: counts normalized written Persian letters,
  excluding diacritics, spaces and non-joiners.
- `fromGzip(bytes, manifest)`: uses native Web Crypto and DecompressionStream
  (also available in Node 24) to validate both SHA-256 checksums, UTF-8, schema,
  sort order, row uniqueness, alignment coordinates and count before indexing.
  It expects actual Gzip bytes; already-decompressed JSON can use `fromJSON`.
  Network fetching, compatibility fallback, Web Workers and offline caching
  are intentionally outside this phase.

Source data passed to `fromRows` must not be mutated afterward; the engine
does not copy the full dictionary. Returned alignment arrays are defensive copies.

### Lookup statuses

| Status | Meaning |
|---|---|
| empty | No input. |
| invalid-input | Input includes unsupported characters or unattached marks. |
| not-found | Written word is absent from the source. |
| resolved | One or more source pronunciations are compatible. |
| unsupported-diacritics | All candidate pronunciations conflict with entered marks. |
| unresolved-diacritics | No match can be established; at least one source mapping is unknown. |

Unmarked words expose all dictionary pronunciations. If an exact normalized
spelling is present, it takes precedence over separator-insensitive fallback.
Arabic Yeh/Kaf, Unicode presentation forms and non-joiner/space runs are
normalized. Explicit diacritics are retained by letter index. The engine
supports short vowel constraints, shadda/sukun, redundant marks before written
vowels, and a conservative terminal fatḥatan pattern. Multiple explicit marks
are conjunctive. Other tanwin cases and unsupported mappings remain unknown.
There is no silent fallback to an incompatible pronunciation and no guessing
from the spelling alone.

Examples from the published dataset:

| Input | Phonemes |
|---|---|
| مرد | mard, mord |
| مَرد | mard |
| مُرد | mord |
| مِرد | unsupported-diacritics |
| مرْد | mard, mord |
| گَرد / گِرد / گُرد | gard / gerd / gord |
| گُل / گِل | gol / gel |
| خُورد | xorad, xord (partial mark) |
| خُورْد | xord |
| دُرّ | dorr |
| مثلاً | masalan |
| خَواهی | unresolved-diacritics |

## Search algorithm and memory

The input rows are already ordered by reversed phonetic representation. Two
binary bounds identify the exact contiguous suffix-match range directly by
comparing phonemes from the end. No serialized suffix index or duplicate
reversed phonetic strings are retained. The engine scans that range only for
length filtering, exact distinct counts and pagination. Result objects are
constructed only for the requested page.

For normalized written lookup, a Uint32Array contains a permutation of record
IDs sorted by separator-insensitive keys, rather than a full second word map.
A Uint16Array contains precomputed letter counts. Temporary sort keys are
discarded. Two binary bounds identify candidates, with exact spelling preferred.

The last phoneme alone can match many thousands of records. Exact filtered,
distinct word counts still require scanning the matching interval; the total
work is O(log N + K) where K is the candidate count, with O(K) temporary
deduplication storage in the worst case.

## Reproduce tests and benchmarks

```sh
npm ci
npm test                        # Strict TypeScript + fixture/landing tests
python -m unittest discover -s tests/python -v
python scripts/build_dictionary.py
npm run test:dictionary         # Pinned real data; three integration tests
npm run benchmark:engine        # Node 24, --expose-gc
```

The benchmark verifies every timed answer against a brute-force full scan for
the same word length filter, unique word count, exact pronunciation groups
and up to 50 materialized results. It warms up 100 queries, then measures
500 deterministic mixed suffix searches and lookups. Memory is measured after
GC relative to the preloaded compressed and JSON inputs. This is a Node/V8
measurement, not an actual browser/mobile or network startup measurement.

### Representative local result

Node v24.24.0, Intel Xeon Platinum 8573C, 119,251 pronunciation records.

| Measurement | Result |
|---|---:|
| Gzip integrity/decompression/parse/validation/index initialization | 915.84 ms |
| Incremental V8 heap after GC | 27.37 MiB |
| Incremental ArrayBuffer allocation | 0.74 MiB |
| Written lookup median / p95 | 0.0472 / 0.1268 ms |
| Binary-range suffix median / p95 | 0.0498 / 3.2506 ms |
| Linear-scan suffix median / p95 | 1.2223 / 3.7954 ms |
| Binary-range suffix max | 8.8508 ms |
| One-phoneme search median / p95 | 0.9334 / 4.4619 ms |

A preceding implementation retaining a Map of normalized words measured
32.03 MiB heap and 0.29 MiB ArrayBuffer in the same environment (single runs).
The compact index trades a small lookup speed difference for approximately
4.2 MiB less combined retained heap/ArrayBuffer; the conservative validation
path was subsequently optimized. Measurements vary between runs and do
not establish browser performance. Phase 4 will measure actual devices.

For the real word مُرد, ord yields 89 distinct written results, rd yields
389, and d yields 22,272. These are counts after excluding the selected
pronunciation, without length filtering. In particular, کُرد may be an
ord match: lexical/grammatical compatibility and classical rhyme validation
are future features, not claims this engine makes.

## Known limitations

- The source pronunciations are not manually verified; e.g., gal for گل is
  source-supported but not confirmed. No new pronunciations are invented.
- About 59.3% of records currently have rule-derived alignment. A matched
  pronunciation with unknown alignment is usable for unmarked phonetic search,
  but explicit marks cannot always be resolved. Do not highlight fabricated
  grapheme ranges or present rule-derived displays as expert annotation.
- Tanwin support is deliberately limited to reliable terminal fatḥatan; other
  marks without sufficient evidence report uncertainty.
- Sorting is deterministic, not a frequency, grammatical, or literary rank.
- Rhyme rules for radif, rawi, morphology, syllabic meter and context are
  out of scope. See the roadmap.

## Syllable filters (v0.3.0)

The meter module conservatively splits the recorded phonemes into syllables using single-consonant onsets and up to two coda consonants. It encodes short (L), long (H) and overlong (S) syllables, including the long-vowel-before-coda-n rule. It rejects ambiguous adjacent vowels, impossible clusters and explicit multiword expressions. The isolated word signature does not model verse-final variation, word-boundary resyllabification or other metrical licenses. Patterns are computed lazily and memoized by pronunciation ID. With a meter constraint, ambiguous candidates are excluded and counted in `uncertainPronunciations`; an ambiguous selected pronunciation produces `meterUnavailable: true`. Without a meter constraint, the original results remain unchanged. The UI applies both filters together and clamps a finite maximum written length to at least one written letter beyond the chosen rhyme segment (using alignment where available).
