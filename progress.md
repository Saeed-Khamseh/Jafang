# Jafang — Development Progress

## Current Status

- Current phase: v0.3.0 — post-Phase 4 syllable filters and compact UI
- Last updated: 2026-12-23
- Deployment status: v0.3.0 deployed and verified; remote CI and Pages passed.

## Phase Checklist

- [x] Phase 0 — Project Infrastructure
- [x] Phase 1 — Dictionary Pipeline
- [x] Phase 2 — Initial Rhyme Engine
- [x] Phase 3 — Minimal Web Application
- [x] Phase 4 — PWA-only (owner revised scope; verified deployment)

## Completed Work

- Verified the public repository was initially empty and authenticated direct GitHub access has admin, read, and push permissions. Created the initial README commit.
- Created a local vanilla TypeScript/Vite scaffold with a pinned npm lockfile, strict TypeScript configuration, Node 24, and smoke tests.
- Implemented an RTL landing page with branding, motto, development status, responsive layout, and system light/dark styling.
- Published CI and Pages deployment workflows and the complete scaffold on main; fetched and verified all 14 files match the tested working copy.
- Documented development commands, architecture, and licensing approach in README.md.
- Owner enabled the GitHub Actions Pages publishing source; rerun deployment succeeded, and the public HTML, JavaScript and CSS returned HTTP 200.
- Phase 1: implemented and verified pinned dictionary import, normalization, conservative alignment, canonical records, compact JSON/Gzip, manifest and data documentation. Published the dictionary using CI-generated assets, without committing raw/intermediate files.
- Phase 2: implemented DOM-independent TypeScript phonetic engine, strict schema/Gzip validation, pronunciation lookup and explicit diacritic constraints, suffix search, independent length filter, grouping, exact counts and pagination. All local/remote tests passed.

- Phase 3: released v0.1.0 with fully functional search UI. Remote CI and Pages verified, including all browser integration tests.

## Pending Work and Blockers

- Direct repository write access is available through the GitHub connector. CLI authentication is not needed.
- No infrastructure or deployment blockers remain.
- Obtain owner approval of the proposed MIT code license before finalizing LICENSE.
- Owner narrowed Phase 4 to PWA, dark default, Material 3 UI and approved icon 1. Web Worker and performance benchmarking explicitly deferred.
- Upstream constituent data redistribution clearance is not fully established; publication relies on the source dataset’s GPL declaration. See DATA_LICENSES.md for attribution and outstanding issues.

## Architecture Decisions

- Vanilla TypeScript 5.9.3, Vite 7.3.8, CSS, Node 24.
- Node built-in test runner avoids an additional runtime/test framework dependency.
- Bundled Vazirmatn Variable Persian font (SIL OFL 1.1); Playwright is a development-only browser test dependency.
- Phase 1: Python 3.12 standard library only; pinned CSV checksum, JSONL canonical representation, compact JSON/Gzip runtime artifact, and reverse-phoneme order.
- Runtime files generated at deploy time; no large source/intermediate files in Git. No runtime external API or service worker; browser fetches same-origin dictionary.
- Phase 2 engine: validate Gzip and schema, normalized lookup using sorted Uint32Array row IDs, binary suffix bounds over reversed-phoneme ordered records; exact grouped counts and pagination.

## UI Decisions

- RTL Persian page; prominent brand and motto; teal accent; truthful development status; responsive CSS.
- Phase 3: reactive input, same-spelling pronunciation alternatives, integrated RTL draggable phonetic boundary, immediate results, grouping/pagination, maximum written length, diacritics toggle, copy individual/all, system and manually selected themes.

## Tests and Build Results

Local environment: Node v24.24.0, npm 11.21.3.

- npm ci: passed.
- TypeScript strict typecheck: passed.
- Vite production build: passed.
- Built-page smoke tests: 3 passed, 0 failed (RTL metadata, branding/status, repository-relative assets).
- HTTP smoke test: local Vite preview served /Jafang/ and both generated CSS and JS assets with HTTP 200.
- GitHub CI: passed (run [51166761283](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51166761283)); npm ci, strict typecheck, production build and all three smoke tests succeeded.
- GitHub Pages workflow initially failed while Pages was disabled. After the owner enabled it, both build and deploy succeeded in rerun [51167001662](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51167001662). GitHub CI also passed on the same commit ([51167001930](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51167001930)).
- Verified live site via HTTP: HTML 200, Persian title and motto, RTL metadata, 711-byte JavaScript and 829-byte CSS both served with correct content types and HTTP 200. No browser visual review was performed (owner requested direct tools rather than browser control).

- Phase 1 Python unit tests: 8 passed (normalization, alignment, metadata, deterministic fixture and schema validation); existing TypeScript build and 3 smoke tests passed. Two complete real-data builds produced byte-identical canonical JSONL, runtime JSON, Gzip, manifest and report.
- Phase 1 GitHub CI [51170307756](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51170307756) and Pages [51170307525](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51170307525) both succeeded. Fetched the published manifest, Gzip, license and data notice (all HTTP 200); confirmed compressed and uncompressed SHA-256, full runtime schema, count and the three sample word pronunciation groups. Live gzip SHA-256: `9ddcd8264bda717ed5d12e0cabe429380ddfb9507c33d2e70bcc1cbd39c50356`.

- Phase 2: 14 Node tests passed (11 new engine tests plus 3 landing tests); 3 real-dictionary integration tests passed, including 60 deterministic full-scan comparisons; 8 Python pipeline tests passed. GitHub CI [51173142409](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51173142409) and Pages [51173142329](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51173142329) succeeded, including real-dictionary tests against the newly generated artifact. Live landing page and dictionary manifest returned HTTP 200.

- Phase 3 local: 14 Node tests, 8 Python tests, 3 real-dictionary integration tests, and 3 Chromium browser tests passed (desktop mouse/keyboard, emulated touch/mobile, fetch failure and recovery). Visually inspected the responsive mobile page. Browser dependency is installed in the Pages workflow; production runtime does not include it. Initial remote CI succeeded; Pages browser installation failed because Playwright 1.58.2 does not support Ubuntu 26.04. Changed Pages to use the same pinned npm-distributed Chromium 143.0.4 that passed local tests.

## Data Sources and Versions

- KaamelDict: revision `1c5a439e831ecbec7e0ea7c79d1c9e22ed67d824`, CSV SHA-256 `d5f6982ba93d94d8de19bceac2d0c843857a0b2ea751e9e1c3876fc0514d22c9`.
- Dictionary version 0.1.0; schema version 1.
- 116,629 CSV rows; 120,110 source pronunciations; 119,251 distinct normalized records; 116,469 distinct words.
- 858 duplicate normalized entries merged; one malformed pronunciation and 20 empty pronunciation lists excluded. 169 metadata-length mismatches across 85 rows.
- Source lists three pronunciations for گل (gel, gol, gal); the latter is not verified. Source metadata cannot be reliably assigned where array lengths differ.
- Source license is GPL without version, GPL v3 selected for the transformed data; separate upstream rights uncertainties documented.
- See [DATA_LICENSES.md](DATA_LICENSES.md), [docs/dictionary.md](docs/dictionary.md), and [docs/engine.md](docs/engine.md).

## Performance Measurements

Local production Vite build: 114 ms (one run, not a browser benchmark).
- HTML: 0.90 kB raw / 0.51 kB gzip.
- CSS: 0.83 kB raw / 0.50 kB gzip.
- JS: 0.71 kB raw / 0.40 kB gzip.
- Phase 1 source: 9,519,631 bytes; canonical: 39,435,837 bytes; runtime JSON: 6,621,885 bytes; runtime Gzip: 1,296,762 bytes. Word-sorted Gzip: 1,219,055 bytes.
- Rule-derived unique alignments: 70,739 records (59.3%); unknown: 48,512.
- Full generator local wall time: 25.82 s on Python 3.12.16; not a browser or search benchmark.
- Phase 2 Node 24.24.0 benchmark on Xeon Platinum 8573C: 915.84 ms verified Gzip initialization, 27.37 MiB heap + 0.74 MiB ArrayBuffer after GC; 500 mixed searches, median 0.0498 ms vs linear 1.2223 ms, p95 3.2506 ms, max 8.8508 ms. Lookup median 0.0472 ms. Browser measurements remain for Phase 4. See docs/engine.md.

- Phase 3 production assets: HTML 3.56 kB (1.64 kB gzip), CSS 8.50 kB (2.80 kB gzip), JS 19.57 kB (7.87 kB gzip), three local font subsets totaling 102.69 kB. Dictionary unchanged.

## Known Issues and Limitations

- Phase 3 UI implemented; local Chromium desktop and emulated mobile interaction tests passed. PWA/offline installation and worker initialization remain Phase 4.
- Unknown alignments use phonetic display without invented diacritics or uncertain result highlighting. Results represent phonetic suffix matching, not full classical rhyme rules.
- Dataset pronunciation quality is not manually verified. Alignment is a conservative rule-derived mapping, not a linguistic annotation; unknown mappings are omitted. Upstream licensing questions remain.

## Recent Commits

- `211eaed762f46dec75a04c7ea8e2277c9098376f` — Initialize Jafang repository (remote).
- `5ddbe43e872a300e4e8e73335fcacf2e396faf73` — Add Phase 0 project infrastructure, tests and Pages workflows.
- `0010ace66bf727ea2635d269a7b154f86d8c4f30` — Record verified CI results and Pages configuration blocker (subsequently resolved).
- `12778f27d01022c39e216c86dea43cb23cda45c8` — Complete Phase 0 after verified GitHub Pages deployment.
- `faa99df4911659cfbb748fbc21a6b7e991acd996` — Implement reproducible Persian dictionary pipeline and publish versioned artifacts.
- `f594f14def0f2d4a0e16a1021816949b41535441` — Complete Phase 1 after verifying published dictionary and checksums.
- `67171fdcb16c075714eed28f600d37094b1ec4ed` — Implement independent Persian phonetic rhyme engine and integration tests.

- `e72d1974b1d7110d593af0c3a63820f252af69b2` — Implement Phase 3 search interface.
- `37997559a4ee1bcdff8045f6d9261d292d70246f` — Use pinned npm Chromium for Pages browser tests.

## Deployment

Live URL: https://saeed-khamseh.github.io/Jafang/
Actual status: v0.1.0 search interface and dictionary deployed and verified. GitHub CI [51176312769](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51176312769) and Pages [51176312713](https://github.com/Saeed-Khamseh/Jafang/actions/runs/51176312713) passed, including remote browser UI checks. Public index, JS, CSS, manifest, dictionary Gzip and OFL license HTTP 200; JS/CSS bytes equal local production build; gzip hash unchanged.
- Manifest: https://saeed-khamseh.github.io/Jafang/dictionary/manifest.json
- Gzip: https://saeed-khamseh.github.io/Jafang/dictionary/dictionary.v0.1.0.json.gz

## Next Action

Phase 3 complete. Await explicit owner approval to start Phase 4: Web Worker, offline/cache support, PWA installation and browser performance measurements.

## Development Log

2026-12-23: Repository inspected; local scaffold created and tested. Direct GitHub write access confirmed; initial README and entire scaffold published to main, remote CI successful. Page configuration was the remaining deployment blocker.

2026-12-23: Owner enabled GitHub Actions for Pages. Deployment rerun succeeded and the public HTML/CSS/JS were verified over HTTP. Phase 0 complete; waiting for Phase 1 approval.

2026-12-23: Owner approved Phase 1. Pinned dictionary inspected, pipeline implemented and locally generated, with source checksums, normalization, conservative alignment, canonical records, compact Gzip and validation. Public deployment configured.

2026-12-23: Remote CI and Pages deployment passed, live artifact downloaded and validated with SHA-256 and schema checks. Phase 1 complete; awaiting Phase 2 approval.

2026-12-23: Owner approved Phase 2. Framework-independent engine implemented, tested against pinned real data, optimized for memory, and benchmarked. Remote CI, real-dictionary tests and deployment all successful. Phase 2 complete; awaiting Phase 3 approval.

2026-12-23: Owner approved Phase 3. Implemented the v0.1.0 browser UI, real dictionary integration, responsive phonetic selector and tests; local tests passed. Awaiting remote deployment verification.

2026-12-23: Verified remote CI, all browser tests, and Pages deployment after resolving the runner/browser incompatibility. Phase 3 complete.

## Phase 4 — PWA (revised scope)

- Added installable web manifest, original Persian ج icon with 192px, 512px and maskable PNGs; dark-first Material 3-inspired CSS color roles, tonal surfaces, typography and shape; no component dependency.
- Generated content-hashed service worker precaches all app shell assets. Independently caches the checksum-validated dictionary; failed update/network requests fall back to the last working manifest/artifact, and storage failure does not block online search.
- Browser tests cover dark default, existing interactions, failure recovery, closing the page and reopening offline with real results. No Web Worker, performance optimization or new rhyme features (owner requested PWA only).

2026-12-23: Phase 4 (revised PWA-only scope) complete. CI run 51181592884 and Pages run 51181592726 succeeded, including 15 unit/build tests and 4 browser integration tests. Verified deployed index, worker, manifest, icon assets and compressed dictionary by HTTP 200 and byte-for-byte comparison with local build. First visit needs connection; storage eviction may require redownload. No Web Worker or Lighthouse benchmarking per revised scope. Native install UI availability varies by browser.

## v0.3.0 — Syllable filters and responsive wordmark

2026-12-23: Owner approved syllable filters, dynamic max-length minimum, compact selector and left-aligned top pronunciation label, icon-only GitHub link, no persistent offline status or empty-field prompt, and interactive Vazirmatn wordmark with randomized blinks. Engine uses conservative lazy L/H/S analysis without changing dictionary data. Exact verse scansion remains out of scope. Local unit/build, real-dictionary, Python and browser tests passed.

2026-12-23: Release commit 0e25e4d6af2e25187929cf9e8658d6cb55324390 deployed successfully (CI 51348989554, Pages 51348989479). Local 17 build/engine, 4 real-dictionary, 8 Python and 5 browser tests passed; visual mobile/desktop inspection and idle blink cycle verified. Live HTML, JS, CSS, worker, manifest, and unchanged dictionary checksum verified.

