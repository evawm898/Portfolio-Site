# PWA / home-screen app — plan and progress

Resume point for a fresh session: tick items as they land; every decision made without asking is under "Decisions".

## Decisions (made without asking, reversible)

1. **Typeface for the monogram is Fraunces, not Playfair Display.** The brief said Playfair; the repo's own
   `DESIGN.md` retires Playfair Display and Space Mono (heading = Fraunces, body = IBM Plex Mono), and the brief says to
   follow the repo's design source of truth where it exists. Fraunces is already self-hosted in `assets/fonts/hand/`.
2. **Near-black is `#060707`** (`--color-ground` in `tokens.css`) for `theme_color`, `background_color` and the icon ground.
   Petrol `#2FA3A3` (`--color-petrol`) for the letters. Text on `offline.html` uses the six text tokens only.
3. **`claude/site-design-system.md` is not in the repo**; `DESIGN.md` + `tokens.css` are used instead.
4. **Pages touched:** every shipped `.html` outside `docs/`, `tools/` and `textile-gauge-reader/frontend/` (those are
   `NOT_DEPLOYED` in `tools/verify-site-palette.mjs`: served but not site pages). The generated `zh/*.html` get the same
   head through the i18n generator, never by hand.
5. **Per-page colours:** default `#060707`; `plot.html` `#000000` and `scene.html` `#08090b` (DESIGN.md "Artwork
   surfaces"); `cards.html` and `textile-gauge-reader.html` are light pages: `#FAF8F4` + status bar `default`.
6. **`artist-tracker.html` gets the head tags** (so it can be added to the home screen) but the service worker never
   caches it or its requests (private page).
7. Root `favicon.svg`, `favicon.ico` and `apple-touch-icon.png` are replaced with the new monogram so the tab icon
   and the home-screen icon are one design.

## Checklist

- [x] 1. Icons (`/icons/`: apple-touch-icon, icon-192, icon-512, icon-maskable-512, favicon-32, favicon.svg) + `docs/pwa-icons-preview.png`
- [x] 2. `manifest.webmanifest` + Netlify header (`application/manifest+json`)
- [x] 3. `tools/pwa/apply-head.mjs` (idempotent, `--dry-run`/`--check`) run over every shipped page; zh pages via the i18n generator
- [x] 4. Safe-area padding (nav, fixed/sticky bars, tool-page toolbars) — resolves to 0 on desktop
- [x] 5. `sw.js`, `pwa.js`, `offline.html`
- [x] 6. Verify: manifest, head audit, iPhone 393x852 shots with simulated insets (`docs/pwa-screens/`), desktop unchanged, palette + mobile gates
- [ ] 7. PR (draft -> ready), checks, merge own PR, report

## Notes / log

- Step 3: `tools/pwa/apply-head.mjs` owns one managed block per page (comments `PWA head` / `/PWA head`); a rerun changes nothing.
  `--check [--base <ref>]` audits every shipped page independently of the writer (exactly one of each tag, noindex and the
  rest of the viewport unchanged against the ref). 48 hand-written pages + 3 generated `zh/` pages; `tools/i18n/build.mjs`
  needed one fix: a root-absolute href (`/pwa.js`) was being rewritten to `..//pwa.js` in a locale folder.
- Step 4: `tokens.css` carries `--safe-top/right/bottom/left`; each tool page's own stylesheet adds them to its fixed offsets
  (an appended `SAFE AREAS` block, or an edited rule where an appended one would defeat a media query). A ground strip
  (`html::before`, height `--safe-top`) sits behind the clock on the flow pages. /hand, /viewport and /scene already used
  `env()` and are untouched. `tools/pwa/shoot-screens.mjs` is the check (text in the clock zone upright / notch zones
  sideways, on all 51 pages) and makes the phone pictures in `docs/pwa-screens/`.
- Step 5 deviations: the brief's "never cache a query string" is applied to this site's own URLs; an allow-listed CDN URL
  keeps its query (Google Fonts is `css2?family=…`). HTML is network-first with no timeout, as asked: on a very poor
  connection a page waits for the network rather than showing a stale copy.
- Step 6: `tools/pwa/verify-pwa.mjs` (39 checks: manifest, heads, the worker in a real Chromium incl. offline, a version bump,
  the host gate). Six mutants of `sw.js` each turn it red.
- Follow-ups, not built (out of scope): per-tool manifests/apps (/cards, /flower, artist tracker); a splash screen per device size.

## Verification results (this tree)

- `node tools/pwa/verify-pwa.mjs` — 39 passed (manifest, icons opaque and at their sizes, headers, the worker in Chromium offline and online, version bump, host gate).
- `node tools/pwa/apply-head.mjs --check --base 50bc4df` — 51 pages, 0 findings (exactly one of each tag; robots and the rest of each viewport meta unchanged).
- `node tools/pwa/shoot-screens.mjs docs/pwa-screens --base <worktree of 50bc4df>` — no text in the clock zone upright or the notch zones sideways on 51 pages
  (one declared exception: shape-editor sideways, a desktop-only layout); desktop 1280x800 and 820x1100, 27 pages: 50 of 54 captures identical, the other 4
  (`lab`, `scene`, both widths) are continuously animated — the BASE tree never draws the same frame twice — and cannot be compared pixel for pixel.
- `node tools/verify-site-palette.mjs` PASS (51 pages); `node tools/verify-site-mobile.mjs` PASS in WebKit (51 pages, 0 findings); `node tools/i18n/build.mjs --check` in sync.
