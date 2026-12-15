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

- [ ] 1. Icons (`/icons/`: apple-touch-icon, icon-192, icon-512, icon-maskable-512, favicon-32, favicon.svg) + `docs/pwa-icons-preview.png`
- [ ] 2. `manifest.webmanifest` + Netlify header (`application/manifest+json`)
- [ ] 3. `tools/pwa/apply-head.mjs` (idempotent, `--dry-run`/`--check`) run over every shipped page; zh pages via the i18n generator
- [ ] 4. Safe-area padding (nav, fixed/sticky bars, tool-page toolbars) — resolves to 0 on desktop
- [ ] 5. `sw.js`, `pwa.js`, `offline.html`
- [ ] 6. Verify: manifest, head audit, iPhone 393x852 shots with simulated insets (`docs/pwa-screens/`), desktop unchanged, palette + mobile gates
- [ ] 7. PR (draft -> ready), checks, merge own PR, report

## Notes / log
