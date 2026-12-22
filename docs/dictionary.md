# Dictionary pipeline (Phase 1)

## Reproduction

Python 3.12 and its standard library are the only requirements.

```sh
python -m unittest discover -s tests/python -v
python scripts/build_dictionary.py
```

The importer downloads the pinned CSV only if missing, checks its SHA-256 and rejects unexpected bytes. The raw source and build outputs are gitignored. The pipeline uses no external runtime API. A pinned input and the same Python/zlib environment yield deterministic JSON, stable sorting, and deterministic Gzip metadata. Builds may use different zlib versions; their manifests describe the actual bytes generated.

Output in `data/build/`:

| File | Description |
|---|---|
| `canonical.jsonl` | Rich local normalized pronunciation records with source line/index, raw written form and phonetic units, POS, probabilities, equivalence flag, and alignment status. |
| `dictionary.v0.1.0.json` | Compact versioned runtime JSON. |
| `dictionary.v0.1.0.json.gz` | The compressed runtime payload. |
| `manifest.json` | Version, schema, source pin, hashes, ordering, count and license notice. |
| `report.json` | Counts, size comparison and individual invalid/suspicious cases. |

For a local production build that includes the public dictionary:

```sh
npm ci
npm test
python scripts/build_dictionary.py
python scripts/stage_dictionary.py
npm run preview
```

The deploy workflow generates the dictionary from the pinned CSV and stages only the Gzip, manifest, and license notices in `dist/dictionary/`. The raw CSV is not included in the repository or deployment; the distribution notice links to the exact upstream CSV and the transformation scripts. The landing page does not load the dictionary until later phases.

- Manifest: <https://saeed-khamseh.github.io/Jafang/dictionary/manifest.json>
- Gzip: <https://saeed-khamseh.github.io/Jafang/dictionary/dictionary.v0.1.0.json.gz>
- Data license: [DATA_LICENSES.md](../DATA_LICENSES.md)

## Schema version 1

A UTF-8 JSON array of records, each with either two or four fields:

```json
[
  ["مرد","mard","مَرد",[0,0,1,2]],
  ["مرد","mord","مُرد",[0,0,1,2]],
  ["خواهی","xAhi"]
]
```

- Index 0: NFC normalized written form. Arabic Yeh and Kaf variants and presentation forms are folded; explicit vocalization marks are removed from the key; whitespace/ZWNJ runs are normalized and internal boundaries retained.
- Index 1: case-sensitive KaamelDict phoneme string, one Unicode ASCII character per segment. Spaces are boundaries rather than phonemes; remove them from this stream but preserve original units in the canonical sources. Do not lowercase `A`, `S`, `C`, or `Z`.
- Optional index 2: rule-derived marked written form, not a manually checked dictionary spelling.
- Optional index 3: monotonic zero-based code-point offsets in the normalized written form, one for each phoneme. Several phonemes may refer to a single letter; short vowel /o/ can be represented by the letter و, and may not need an added damma. For source spellings with explicit marks, unmatched letters, separators, or ambiguous mapping, these fields are omitted rather than guessed. Correctness is limited to the supported alignment rules.

The rows are sorted by the reversed phoneme string, then word and phoneme ascending. This permits testing binary suffix search in Phase 2 without a serialized duplicate suffix index. The [Phase 2 engine](engine.md) uses binary suffix bounds on this ordering without a duplicate serialized suffix index.

The rich canonical record retains source spelling and line/index, source phoneme tuples, POS and probability when unambiguously aligned with the pronunciation list, raw unassigned metadata when array lengths disagree, and a source-provided `nodiff` flag. Source pronunciations are marked `source-unverified`; a unique alignment is a rule-derived mapping, not native-speaker verification of the pronunciation.

## Quality caveats

- The source contains names, uncommon words, inflected words, dialectal or questionable readings and apparent mistakes. No rank or correctness is invented.
- For مرد, mard/mord remain distinct; for گرد, gard/gerd/gord remain distinct.
- For گل, the source contains gel, gol, **and gal**. Its two POS/probability labels cannot be assigned to three pronunciations. All source alternatives are preserved, but gal is not linguistically verified; future curation must not label it as such.
- Phonetic spaces collapse for runtime matching since they are non-segment boundaries. The canonical source retains them.
- No silent-letter guessing, arbitrary vowel addition, dictionary definitions, or complete classical Persian rhyme rules.
- Read [data licensing and provenance](../DATA_LICENSES.md) for obligations and unresolved upstream questions.

## Measured result (pinned revision)

| Metric | Count / bytes |
|---|---:|
| CSV rows | 116,629 |
| Source pronunciation entries | 120,110 |
| Valid distinct normalized pronunciation records | 119,251 |
| Distinct normalized written forms | 116,469 |
| Source rows with normalized spelling changes | 2,984 |
| Merged duplicate normalized pronunciation records | 858 |
| Malformed pronunciation entries excluded | 1 |
| Rows with no pronunciations excluded | 20 |
| Metadata-length mismatches | 169 fields across 85 rows |
| Records with rule-derived unique alignment | 70,739 (59.3%) |
| Records without reliable matching alignment | 48,512 |
| Source size | 9,519,631 bytes |
| Canonical JSONL | 39,435,837 bytes |
| Compact runtime JSON | 6,621,885 bytes |
| Gzip, reverse-phoneme ordering | 1,296,762 bytes |
| Gzip, word ordering (same rows) | 1,219,055 bytes |

The reverse ordering adds 77,707 compressed bytes (~6.4%) compared with the word-sorted representation. It is preferred for the initial engine design because it avoids shipping a separate suffix index. Phase 2 must benchmark actual search latency, initialization time and memory before deciding whether to keep this choice.

The earlier experimental count of 120,109 valid raw pronunciation records excluded one malformed sequence; here 858 duplicates are additionally merged after normalizing the written form and treating phonetic spaces as non-segment boundaries.
