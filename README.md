# Jafang (جفنگ)

> چون قافیه تنگ آید، شاعر به جفنگ آید.

An open-source-in-intent, lightweight, offline-first Persian phonetic rhyme finder under development.

**Status:** Phase 0 — infrastructure only. No rhyme search or dictionary is implemented yet.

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

## Deployment

The intended public site is <https://saeed-khamseh.github.io/Jafang/>.

In repository **Settings → Pages**, select **GitHub Actions** as the publishing source. The deployment workflow builds and tests the project, uploads `dist/`, and deploys it to the `github-pages` environment after a push to main or a manual dispatch.

## Architecture and roadmap

- Phase 0: infrastructure, CI, and hosting.
- Phase 1: a reproducible Python dictionary pipeline, starting from KaamelDict after license and provenance verification.
- Phase 2: framework-independent TypeScript phonetic suffix matching.
- Phase 3: Persian RTL interface, phonetic selector, and search results.
- Phase 4: Web Worker, Cache Storage, service worker, and offline PWA.

Phases 1–4 require the owner's approval at each phase boundary. See [progress.md](progress.md).

## Licensing

MIT is proposed for original source code; the owner must approve the license before it is finalized. Dictionary data license and redistribution obligations will be verified and documented separately before incorporating or distributing any dataset. No external dictionary is present in Phase 0.
