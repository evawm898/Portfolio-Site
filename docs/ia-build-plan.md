# IA build — plan and checklist

Builds the structure ruled in `docs/ia-rulings.md` (PR #662, c313643). Ticked as it goes, so a fresh session can resume
from the first unticked item. Branch: `claude/ia-build-1797802815`.

Rulings: 1 workshop · 2 yes · 3 no · 4 no · 5 yes · 6 workshop · 7 yes · 8 no · 9 yes · 10 no · 11 generative · 12 yes
(bio final, given by Eva). PR #663 (rulings record + bio draft + the study page's intermittent mobile row) is folded in
here and closed as superseded.

## Checklist

- [x] Branch from `main`; carry #663's `DESIGN.md` fix (the study page's M2 row is intermittent).
- [x] 1. Nav (Work · Field Notes · Workshop · About) on every page with the site nav, zh included; Notebook in the footer.
- [x] 1b. "← Workshop" on tool pages with no site nav and no way back (Plot, Print, Bloom Texture Lab, Shape Editor).
- [x] 2. `workshop.html`, thumbnails in `assets/workshop/`, noindex lifted on the public tools, Bloom's subtitle.
- [x] 3. Field Notes: No. 04 off the index and noindex; noindex lifted on part 00 and the study.
- [x] 4. `about.html` rewrite; galleries generated from `assets/about/` by `tools/build-about.mjs`.
- [x] 5. `notebook.html`; noindex on `artist-tracker.html` (gate untouched).
- [x] 6. `/lab` archived to `docs/lab-archive/`, `lab.html` deleted, 301 `/lab` → `/workshop`.
- [x] 7. `robots.txt`, `sitemap.xml` from `tools/build-sitemap.mjs`, CI check.
- [x] 8. PWA head tags, zh rebuild (+ fonts), offline manifest.
- [x] 9. Verify: links, orphans, noindex table, gates run locally, screenshots in `docs/ia-screens/`.
- [ ] 10. Update `docs/ia-rulings.md` with the final answers; PR; CI; merge.

## Verification (Dec 20, on the branch head)

- Links: `node tools/verify-site-links.mjs` — 52 deployed pages, 37 public, 0 broken, 0 public orphans (must-fail checked).
- noindex: every page matches the rulings (table in the PR description), 0 mismatches.
- Gates run locally: site-palette PASS (64 pages); site-mobile PASS on every page this touched (WebKit 1.63.0). The first
  full run found 4 findings, all from the new nav link: `cards.html` (its own nav links were 22 px on touch) and the three
  zh pages (each new link's "(EN)" mark at 8.8 px). Fixed at the cause, so three zh M2 rows retire and cards' M3 ceiling
  falls 19 → 16. i18n, fonts, PWA head tags, sitemap, About and the offline manifest all report in sync.
- Screenshots: `docs/ia-screens/` (`node tools/shot-ia-screens.mjs`).

## Adding photos

About has one photo and no galleries. The photos are on three pages it links to (Dec 2026), and those pages are plain
HTML: there is no script to run and no folder to drop a file into. `tools/build-about.mjs`, which used to write
galleries into About, is retired.

| Page | File | Images |
|---|---|---|
| `/chess-sets` | `chess-sets.html` | `assets/chess-sets/` |
| `/cat-portraits` | `cat-portraits.html` | `assets/cat-portraits/` |
| `/early-fashion` | `early-fashion.html` | `assets/early-fashion/` |

To add a photo:

1. Save it twice under one name, as `.webp` and `.jpg`, at the same size: 1400 to 2000 px on the long edge, the JPEG
   under about 400 KB. The page shows the WebP and falls back to the JPEG, so one photo is one `<figure>`, never two.
2. Copy a `<figure class="gallery__item">` on the page and change its two file names, `width` and `height` (the image's
   own pixels), `alt` (one plain factual sentence), the caption, and `--r`, which is width divided by height. `--r` is
   what makes the photos in a row the same height without cropping.
3. A row (`<div class="gallery__row">`) holds two or three photos. On a phone every photo is full width.
4. Run `node tools/pwa/build-offline-manifest.mjs` and commit what it changes. CI fails until it has been run.

To change the portrait on About, replace `assets/about/eva-maskalenko-headshot-800.webp` (same name) and run the same
command.
