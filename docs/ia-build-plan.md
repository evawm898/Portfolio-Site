# IA build — plan and checklist

Builds the structure ruled in `docs/ia-rulings.md` (PR #662, c313643). Ticked as it goes, so a fresh session can resume
from the first unticked item. Branch: `claude/ia-build-1797802815`.

Rulings: 1 workshop · 2 yes · 3 no · 4 no · 5 yes · 6 workshop · 7 yes · 8 no · 9 yes · 10 no · 11 generative · 12 yes
(bio final, given by Eva). PR #663 (rulings record + bio draft + the study page's intermittent mobile row) is folded in
here and closed as superseded.

## Checklist

- [x] Branch from `main`; carry #663's `DESIGN.md` fix (the study page's M2 row is intermittent).
- [ ] 1. Nav (Work · Field Notes · Workshop · About) on every page with the site nav, zh included; Notebook in the footer.
- [ ] 1b. "← Workshop" on tool pages with no site nav and no way back (Plot, Print, Bloom Texture Lab, Shape Editor).
- [ ] 2. `workshop.html`, thumbnails in `assets/workshop/`, noindex lifted on the public tools, Bloom's subtitle.
- [ ] 3. Field Notes: No. 04 off the index and noindex; noindex lifted on part 00 and the study.
- [ ] 4. `about.html` rewrite; galleries generated from `assets/about/` by `tools/build-about.mjs`.
- [ ] 5. `notebook.html`; noindex on `artist-tracker.html` (gate untouched).
- [ ] 6. `/lab` archived to `docs/lab-archive/`, `lab.html` deleted, 301 `/lab` → `/workshop`.
- [ ] 7. `robots.txt`, `sitemap.xml` from `tools/build-sitemap.mjs`, CI check.
- [ ] 8. PWA head tags, zh rebuild (+ fonts), offline manifest.
- [ ] 9. Verify: links, orphans, noindex table, gates run locally, screenshots in `docs/ia-screens/`.
- [ ] 10. Update `docs/ia-rulings.md` with the final answers; PR; CI; merge.
