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

## Adding photos to About

About's two galleries are static HTML written by a script, not looked up by the page (the site has no
build step, and a missing image would be a 404 the palette gate fails on). With no images in the folders, About shows
the bio, the path and contact, and nothing else: no heading, no empty grid, no placeholder.

| What | Where | Name | Size |
|---|---|---|---|
| Objects (the chess sets) | `assets/about/objects/` | anything; shown in filename order, so `01-walnut.jpg`, `02-acrylic.jpg` … | 1600 px on the long edge, JPEG quality ~80, under 400 KB each |
| Off the clock (the cat paintings) | `assets/about/paintings/` | anything; the **first four** by filename are shown | 1000–1400 px on the long edge, under 300 KB each |

The portrait at the top is already in place: Eva added it in #666 (`assets/about/eva-maskalenko-headshot-800.webp`, styled
by `about.css`), and it is plain HTML in the hero, not written by the script. This build's empty `eva.jpg` slot was
retired when the two met, so the page cannot show two photos. To change the portrait, replace that file (same name,
square) and run the offline manifest command below.

JPEG, PNG and WebP all work. Width and height are read from the file, so any shape is fine.

**Captions** (optional) go in a `captions.txt` in the same folder, one line per image:

```
01-walnut.jpg | Walnut and maple, 2025
02-acrylic.jpg | Acrylic, cut and stacked
```

An image with no line gets no caption (its alt text is "Laser-cut chess set" or "Cat painting").

**Then run, in this order, and commit what they change:**

```bash
node tools/build-about.mjs
```

```bash
node tools/pwa/build-offline-manifest.mjs
```

CI (`site-structure.yml` and `offline-manifest.yml`) fails until both have been run, and the failure names the
command. Removing a photo works the same way: delete the file, run both.
