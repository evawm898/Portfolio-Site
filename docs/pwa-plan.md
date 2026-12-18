# PWA / home-screen install plan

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

## Checklist

- [x] 1. Icons: `tools/pwa/make-icons.mjs` (one-off, Chromium render) -> `/icons/*`, `docs/pwa-icons-preview.png`
- [x] 2. `/manifest.webmanifest` + Netlify header (`netlify.toml` `[[headers]]`)
- [x] 3. `tools/pwa/apply-head.mjs` (idempotent, `--dry-run`/`--check`) run over all deployed pages
- [ ] 4. Safe areas (nav, fixed bottom bars, floating panels on tool pages)
- [ ] 5. `/sw.js`, `/pwa.js`, `/offline.html`
- [ ] 6. Verify: manifest, head check, iPhone screenshots with simulated insets (`docs/pwa-screens/`), desktop unchanged
- [ ] 7. PR, CI, merge own PR, final report

## Log

- Icons: Fraunces wght 500 / opsz 144 outlined by `tools/pwa/monogram-path.py` -> `monogram.json` (committed; fontTools was pip-installed to a scratch dir only). `make-icons.mjs` renders the vector in Chromium and flattens to RGB (no alpha). Root `favicon.svg`/`apple-touch-icon.png` left as they were (old Helvetica EM); only `/icons/` carries the new monogram.
- Manifest adds `"id": "/"` (stable app identity) beyond the spec in the task. No `orientation` lock (`/hand` is landscape-only by its own logic).
- Head tags: `tools/pwa/apply-head.mjs` (apply / `--dry-run` / `--check`) over the 47 non-generated deployed pages (50 with `zh/`). Re-run is a no-op (0 would change). Deployed list = `NOT_DEPLOYED` from `verify-site-palette.mjs` inverted (one owner). Colours parsed from DESIGN.md (ground #060707; light pages cards + textile-gauge-reader -> paper #faf8f4 + status bar `default`; plot keeps artwork ground #000000; scene/hand/viewport keep the theme-color they already had).
- `zh/*` are generated: the three zh pages were regenerated with `node tools/i18n/build.mjs --build`. That exposed a bug: the builder rewrote root-absolute paths as relative (`..//manifest.webmanifest`); `isLocal` in `tools/i18n/build.mjs` now leaves `/…` alone. `--check` and `--self-test` stay green.
