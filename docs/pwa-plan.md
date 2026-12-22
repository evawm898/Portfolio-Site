# PWA / home-screen install plan

**Offline pre-caching (core on install, the whole site on demand) is `docs/offline-precache-plan.md`.**

Resume point for a fresh session: tick items below as they land. Branch: `claude/hopeful-mayer-awsyvq`, PR base `main`.

## Decisions made without asking (reasons)

- **Fonts: Fraunces (headings) + IBM Plex Mono (body), NOT Playfair Display / Space Mono.** The task's values were a
  fallback "if `claude/site-design-system.md` isn't in the repo". The repo's own rulebook, `DESIGN.md`, lists Playfair
  Display and Space Mono as *retired, not to be reintroduced*, so DESIGN.md wins. The monogram is set in Fraunces from
  `assets/fonts/hand/fraunces-latin-opsz-normal.woff2`.
- **Colours from `tokens.css`/DESIGN.md:** ground `#060707` (theme_color + background_color), petrol `#2fa3a3`,
  ink `#e9ecec` (not the task's #EDEDE8).
- **Light pages** (DESIGN.md "Light pages": `cards`, `textile-gauge-reader`): theme-color = the light set's paper,
  status-bar style `default`. Artwork surface `scene.html` keeps its existing `#08090b` theme-color.
- **Existing tags are respected, never duplicated:** `hand.html`, `scene.html`, `viewport.html` already carry some of
  the tags; the script only adds what is missing. Existing `theme-color` is kept as is.
- **Not touched:** `docs/**`, `tools/**` (incl. `tools/dress-shell/**`), `textile-gauge-reader/frontend/`
  (NOT_DEPLOYED in the palette gate). `dress/` has no html page of its own (`dress.html` is the page).
- `artist-tracker.html` gets the head tags (installable) but the service worker never caches it.
- Root-level `apple-touch-icon.png` and `favicon.*` already exist (Helvetica "EM", RGBA). Pages that link them keep
  `favicon.svg`/`favicon.ico`; the new `/icons/` set is what the manifest and apple-touch-icon use. Old root files are
  left in place (browsers still request `/apple-touch-icon.png` by default).
  **[Dec 20: SUPERSEDED by the pinned-butterfly rollout (`tools/favicon-rollout-plan.md`).** One icon set at the root:
  `/favicon.svg` is the master, and `/favicon.ico` (16/32/48), `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`
  and `/icon-maskable-512.png` are rendered from it by `tools/pwa/make-icons.mjs` (resvg). `apply-head.mjs` owns the three
  icon links on every page. `/icons/` and the EM monogram generator inputs are gone.]**

## Checklist

- [x] 1. Icons: `tools/pwa/make-icons.mjs` (one-off, Chromium render) -> `/icons/*`, `docs/pwa-icons-preview.png`
- [x] 2. `/manifest.webmanifest` + Netlify header (`netlify.toml` `[[headers]]`)
- [x] 3. `tools/pwa/apply-head.mjs` (idempotent, `--dry-run`/`--check`) run over all deployed pages
- [x] 4. Safe areas (nav, fixed bottom bars, floating panels on tool pages)
- [x] 5. `/sw.js`, `/pwa.js`, `/offline.html`
- [x] 6. Verify: manifest, head check, iPhone screenshots with simulated insets (`docs/pwa-screens/`), desktop unchanged
- [ ] 7. PR (#649, draft, subscribed to its events), CI, mark ready, merge own PR once green, final report

## Log

- Icons: Fraunces wght 500 / opsz 144 outlined by `tools/pwa/monogram-path.py` -> `monogram.json` (committed; fontTools was pip-installed to a scratch dir only). `make-icons.mjs` renders the vector in Chromium and flattens to RGB (no alpha). Root `favicon.svg`/`apple-touch-icon.png` left as they were (old Helvetica EM); only `/icons/` carries the new monogram.
- Manifest adds `"id": "/"` (stable app identity) beyond the spec in the task. No `orientation` lock (`/hand` is landscape-only by its own logic).
- Head tags: `tools/pwa/apply-head.mjs` (apply / `--dry-run` / `--check`) over the 47 non-generated deployed pages (50 with `zh/`). Re-run is a no-op (0 would change). Deployed list = `NOT_DEPLOYED` from `verify-site-palette.mjs` inverted (one owner). Colours parsed from DESIGN.md (ground #060707; light pages cards + textile-gauge-reader -> paper #faf8f4 + status bar `default`; plot keeps artwork ground #000000; scene/hand/viewport keep the theme-color they already had).
- `zh/*` are generated: the three zh pages were regenerated with `node tools/i18n/build.mjs --build`. That exposed a bug: the builder rewrote root-absolute paths as relative (`..//manifest.webmanifest`); `isLocal` in `tools/i18n/build.mjs` now leaves `/…` alone. `--check` and `--self-test` stay green.
- Safe areas: `tools/pwa/safe-areas.py` + `safe-areas-phone.py` (applied once, kept as the record; each replacement had to match exactly once). Every value is additive, `calc(18px + env(safe-area-inset-top))`, or `env(...)` where it was 0, so it resolves to the old number where the insets are 0. Flow pages (`styles.css`, `cards.css`): `body` padded by the four insets + a `body::before` scrim (height = top inset, ground colour; paper on /cards) so scrolled text never shows through the clock; sticky bars' `top` moved by the top inset. Tool pages: every fixed panel/header/toggle moved in, and the phone `@media` blocks that re-pin the same elements to 10-12 px were found by screenshot (first pass left the Drawing/Relief toggles inside the clock band) and fixed in the second pass.
- Screenshots (`docs/pwa-screens/`): Chromium with CDP `Emulation.setSafeAreaInsetsOverride` (top 59, bottom 34 portrait; 59/59 sides landscape), 393x852 @3x, the OS-owned bands drawn in red on the shot. Fonts fall back in the shots (external hosts blocked so runs are offline) — layout, not type, is what they show. Desktop: the geometry of every fixed/sticky element on 20 pages is IDENTICAL to a worktree of `main`; pixel-identical on 18 of 20 (the 2 that differ: `offline.html`, new; `scene.html`, an animated canvas).
- Not covered, on purpose: left/right insets on `flower.css`'s docked right panel (landscape phone only; its width and its toggle are coupled to `--fl-rail-w`), `yarn-rail.css` (position set elsewhere), tooltip/popup elements positioned by JS from their anchor (`.tgr-cal-popup`, `.nw-tip`). Top and bottom — the clock and the home indicator — are covered everywhere above.
- Service worker decisions: (1) the "no query string" rule is applied to same-origin URLs (one exception since Dec 2026: the tab icons, `/favicon.svg|ico?v=N`); Google Fonts CSS needs its query, so the CDN allowlist is judged by host. (2) CDN responses are re-fetched in CORS mode so the stored copy is readable; an opaque response is passed through, never stored (Chrome pads an opaque entry to several MB of quota). (3) Network-first HTML waits for the network, except that if a cached copy exists it is served after 10 s (`NAV_PATIENCE_MS`) — a half-dead connection is not "available". (4) `fetch()`ed data, models and media are never intercepted (only style/script/worker/image/font/manifest destinations are cached). (5) `/offline.html` carries its own fonts from `assets/fonts/hand/` (precached) so it is itself with no network.
- Verified: `NODE_PATH=$(npm root -g) node tools/pwa/verify-pwa.mjs` (manifest, icons, head tags, `classify()` table, and the worker in Chromium against a server it can take offline: network-first, offline fallback, never-cached cases, old-cache cleanup, SWR). Three mutants of `sw.js` (HTML cache-first; artist-tracker allowed; query strings allowed) each redden the checks that name them. `verify-site-palette.mjs`: PASS, 51 pages. `tools/i18n/build.mjs --check` and `--self-test`: PASS.
- Not run locally (CI on the PR): `site-mobile` (needs WebKit), the bloom/flower/frame/hand/tile/cage/lantern/bug gates (all path-filtered on files this PR touches).
