# Offline pre-caching plan

Resume point for a fresh session. Tick items as they land. Branch `claude/practical-mccarthy-3f5nl7`, PR base `main`.
Builds on `docs/pwa-plan.md` (#649, `ca1d5ff`).

## The shape

- `tools/pwa/build-offline-manifest.mjs` scans the repo and writes `/offline-manifest.json`: `core` (precached on
  install) and `full` (fetched when the visitor taps "Save site for offline"). Every entry carries a content hash; the
  top-level `version` is derived from the hashes. `--check` fails when the committed file is stale (CI:
  `.github/workflows/offline-manifest.yml`, no path filter).
- `sw.js` precaches `core`, keeps the full download in its own cache `em-offline-<version>`, answers `download-full`,
  `status`, `clear-offline` messages, refreshes only changed entries when a new manifest appears.
- `pwa.js` adds a small "Save site for offline" control to the page's `<footer>` when a service worker controls the page.

## Checklist

- [x] 1. `build-offline-manifest.mjs` (scan pages, CSS `url()`/`@import`, JS imports and literal asset paths, CDN URLs;
        hashes; `--check`; sizes printed)
- [x] 2. Commit `offline-manifest.json`; CI workflow running `--check`
- [x] 3. `sw.js`: core precache (tolerant), `em-offline-<version>` cache, messages, offline navigation from both caches,
        quiet refresh by hash, canonical page keys (`/about` = `/about.html`), CACHE_VERSION bump
- [x] 4. `offline.html`: lists the pages that ARE saved
- [x] 5. `pwa.js`: footer control (states, progress, persist(), storage estimate, light pages)
- [x] 6. Known limits: `/flower` gallery buttons disabled offline; `/cards` font browser shows cached fonts only
- [x] 7. `tools/pwa/verify-offline.mjs` (Chromium: core offline, offline.html list, save, every `full` page offline
        with no failed requests, one-file redeploy refetches one file) + verify-pwa still green
- [x] 8. Screenshots of 10 pages desktop + mobile against `main` (only the footer control differs)
- [ ] 9. PR, CI (site-mobile WebKit), merge

## Decisions made without asking

- **Video and audio are never saved** (`NEVER` in the builder). Browsers fetch media in byte RANGES and the worker never
  answers a range request (#649's rule, kept), so a saved video would still not play; the four thermochromic clips
  (both mp4 and webm, ~7 MB) were pure cost. They show their poster / nothing offline.
- **Pages are keyed by their clean path** (`/about`, `/` for index, `/zh/textile-101`), in the manifest and in every
  cache, so `/about.html`, `/about` and `/about?source=homescreen` are one entry. The download fetches the clean URL (the
  one Netlify serves) and falls back to the file name; a redirected answer is re-wrapped, because a redirected Response
  cannot answer a navigation. The test server plays the harder Netlify behaviour (`/about.html` is a 301 to `/about`).
- **CDN imports are read once and cached in `tools/pwa/cdn-cache.json`**, keyed by the pinned URL (a pinned URL does not
  change), so `--check` needs no network. A new CDN URL makes `--check` fail and say "run the builder".
- **Google Fonts CSS is expanded by the worker, not the builder**: the woff2 files Google names depend on the browser
  asking, so the worker saves the stylesheet the visitor's own browser is given and the latin / latin-ext files in it.
  The builder records sizes (fetched with a Chrome UA) for the byte totals only.
- **Files under NOT_DEPLOYED are followed only if they are data** (`yaml json csv txt`): the shape editor reads
  `tools/dress-shell/{shape,layout,panels}.yaml`. Scripts, styles, images and pages there are not (an image named in a
  comment is usually a pointer at a doc). No page under those folders is listed (the inventory rule).
- **Only git-tracked files count**, so an untracked file in a working copy cannot make a local manifest differ from CI's.
- **Core is the closure of the four front-door pages plus the web manifest and its icons** (0.58 MB, under the 1.5 MB
  budget; images over 60 KB would move to `full`, none does today). Core lives in `em-core-<version>`, never trimmed.
- **The full copy holds `full` only**; core stays in its own cache and is synced to the same version first. Status
  "saved" = the full copy complete at the latest manifest version.
- **Quiet refresh is automatic**: a page load sends `status`; the worker re-reads the manifest (at most once a minute,
  `CHECK_EVERY_MS`, revalidated so usually a 304) and, if a full copy exists at another version, syncs it: unchanged
  entries are COPIED from the old cache, changed ones fetched, then the old cache is deleted. "Update available" is what
  the control shows when that has not happened (offline, or it failed); the button runs the same sync.
- **fetch()ed same-origin data (JSON, .glb, .yaml) is now intercepted**: network-first, the saved copy only when the
  network fails. Online behaviour is unchanged (always the network's answer); before this it was never intercepted.
- **The control lives only in a `<footer>`**: the full-screen tools have none and get no control (the copy is site-wide,
  so saving from any page with a footer saves them too). Styled with tokens through an injected `<style>`; a light page
  (`apple-mobile-web-app-status-bar-style` = default, set by apply-head.mjs) gets the light set.
- **`data-needs-net="<note>"`** on any element: pwa.js disables it while `navigator.onLine` is false and puts the note
  beside it (runs on every host, so it is testable). Used on /flower's Save. /flower-saved says "Needs connection"
  instead of "the gallery service may be unavailable". /cards' font list keeps uploads, the site fonts and only the
  Google families whose stylesheet is in an `em-*` cache, and says so.

## What does NOT work offline

- The /flower shared gallery (save, browse, load by link): it is a Netlify function.
- /textile-gauge-reader's analysis: it calls its server (`textile-gauge-reader-api.onrender.com`).
- Video and audio (the thermochromic project's clips).
- /cards Google fonts never opened on this device (the 1,891-family browser); jsPDF / JSZip export works (saved).
- Map tiles (uncached by rule); /artist-tracker (never cached, by rule).
- Any URL with a query string (`?preview=1` iframes, `?load=<id>`).
- A file a page builds a URL for at runtime in a way the static scan cannot read (none found by verify-offline today).

## Log

- Builder: `tools/pwa/build-offline-manifest.mjs` (write / `--check` / `--list`). Measured: core 21 entries 0.58 MB, full
  335 entries 26.30 MB (largest: the /print test bundle 5.5 MB, bloom-geometry.js 1.9 MB, the dress's vendored three.js
  1.4 MB + its shell 1.3 MB, three.module.js from jsDelivr 1.25 MB). Missed at first and fixed by verify-offline: the
  /flower preset thumbnails (`assets/presets/${slug}.png`, a template string) — the scan now reads a template string
  whose head is a folder; and the shape editor's yaml (above).
- `tools/pwa/verify-offline.mjs`: 77 checks, all pass — install with one core CDN entry made to fail, /, /about,
  /field-notes offline from core, /weave offline gives /offline listing the saved pages, the control saves all 335
  (progress shown, persist() requested, light variant on /cards), **every one of the 50 pages opens with the server down
  and navigator.onLine false with no failed request, no HTTP error and no page error** (by-design failures it saw: one
  Netlify function, four videos, the gauge reader's server), /flower and /cards limits, one changed file refetched alone
  (old cache replaced), Remove keeps core. It loads each page and waits 1.5 s: what a page fetches only after a click
  (an export) is not exercised; jsPDF and JSZip are in `full` all the same.
- `tools/pwa/verify-pwa.mjs` updated (cache names v2, clean page keys, `data` in the classify table): all pass.
- `tools/pwa/shoot-offline.mjs --base <worktree of main>` (10 pages × desktop 1280 and phone 390 @2x, motion reduced,
  each page shot twice more on this tree as a same-tree noise control): with NO worker every page is pixel-identical to
  `main` (20/20); with a worker every difference is the footer growing by the control's line (16 pages; the 2 tool pages
  without a footer, /weave, are identical). One run read 48 scattered px on /dyeing's animated drawings outside the
  noise mask; two re-runs of that page read 0 — renderer noise, reported, not hidden.
- Not run here: `site-mobile` (WebKit; CI). The control is not visible to it anyway (no worker on localhost).

