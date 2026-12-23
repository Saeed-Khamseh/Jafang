# Jafang (جفنگ)

> چون قافیه تنگ آید، شاعر به جفنگ آید.

An open-source-in-intent, lightweight, offline-first Persian phonetic rhyme finder under development.

**Status:** v0.3.0 — installable offline Persian phonetic rhyme finder with optional syllable-count and syllable-weight filters. Material 3-inspired UI defaults to dark and retains the user-selected light theme.

## Development

Requires Node.js 24 and npm. No backend, account, or external runtime API is needed.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The Vite production base is `/Jafang/` to support the repository's GitHub Pages URL. The tests build and validate the generated HTML, Persian RTL metadata, branding, and deployed asset paths.

## Dictionary pipeline

Requires Python 3.12 (standard library only). Run `python -m unittest discover -s tests/python -v` and `python scripts/build_dictionary.py` to recreate the versioned dictionary. See [schema and reproduction instructions](docs/dictionary.md) and [dataset provenance and licensing](DATA_LICENSES.md).

## Rhyme engine

The DOM-independent TypeScript engine is in `src/engine/`. See [engine API, examples, tests and benchmark](docs/engine.md). Run `npm run test:dictionary` after generating the real dictionary and `npm run benchmark:engine` to measure search performance locally.

## Browser integration tests

After generating the dictionary, run `npm run build && python scripts/stage_dictionary.py`, then `npx playwright install --with-deps chromium --only-shell` and `npm run test:ui`. The tests use isolated Chromium to exercise desktop and mobile interaction with the built app. For local development, stage the generated dictionary into `public/dictionary` (do not commit generated files).

The UI uses Vazirmatn Variable, bundled locally under the SIL Open Font License 1.1; see [font license](public/licenses/Vazirmatn-OFL.txt). No runtime external calls are needed other than fetching the same-origin dictionary.

## Deployment

The intended public site is <https://saeed-khamseh.github.io/Jafang/>.

In repository **Settings → Pages**, select **GitHub Actions** as the publishing source. The deployment workflow builds and tests the project, generates and stages the compact dictionary, uploads `dist/`, and deploys it to the `github-pages` environment after a push to main or a manual dispatch.

## Architecture and roadmap

- Phase 0: infrastructure, CI, and hosting.
- Phase 1: a reproducible Python dictionary pipeline, starting from KaamelDict after license and provenance verification.
- Phase 2: framework-independent TypeScript phonetic suffix matching.
- Phase 3: Persian RTL interface, phonetic selector, and search results.
- Phase 4 (owner-revised scope): installable offline PWA, Cache Storage, service worker, approved icon and Material 3 design. Web Worker and performance optimization deferred.

Phases 1–4 require the owner's approval at each phase boundary. See [progress.md](progress.md).

## Licensing

MIT is proposed for original source code; the owner must approve the license before it is finalized. KaamelDict is published under GPL according to its dataset card. Its transformed output is distributed under GPL v3, with separate credit, source, and unresolved upstream licensing considerations documented in [DATA_LICENSES.md](DATA_LICENSES.md).

## PWA

Production builds generate a content-hashed service worker from the built shell and bundled assets. A valid dictionary is persisted independently in Cache Storage only after engine checksum and schema validation; subsequent visits reuse it, and failed downloads fall back to the last validated dictionary. No IndexedDB or Web Worker is introduced. After the download completes and the service worker has installed the shell, search works offline without installation. A progress indicator replaces the permanent offline-ready label. Browser installation is offered where supported; iOS users can use Safari’s Add to Home Screen. Clearing site data or browser eviction removes offline availability.

## Word-level meter (v0.3.0)

The optional meter filter compares the selected pronunciation with candidates by syllable count or exact short/long/overlong syllable pattern (L/H/S), independently of the written-length limit. Ambiguous flat phoneme strings are skipped only when a meter constraint is active. This is intentionally not full contextual Persian verse scansion. No dictionary schema or Gzip artifact change is required. The wordmark uses the bundled font with a clipped accent highlight, pointer/touch tracking and randomized occasional blinks; animation is suppressed or reduced when requested by the OS.
