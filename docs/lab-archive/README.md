# /lab archive

`lab.html` was an unlisted sandbox of diagram components waiting to move into Field Notes (last worked on Aug 8,
2026). It was retired by ruling 2 of `docs/ia-rulings.md`; `/lab` and `/lab.html` now redirect (301) to `/workshop`
(`netlify.toml`). This folder keeps the whole page and its stylesheet, byte for byte apart from four things: the
paths to the site's shared files point two folders up, a `noindex` tag is added, the old `robots` tag and the
service-worker script are removed. Open `docs/lab-archive/lab.html` on a local server to see every component working.

## The components published nowhere else

| Component | Section id in `lab.html` | Status |
|---|---|---|
| Three Ways to Build a Textile Circuit (the comment above it still says "Six Ways") | `#textile-circuit-construction` | On the Workshop's *On the bench* list |
| Embedded Wire | `#embedded-wire` | On the Workshop's *On the bench* list |
| Functional Fibers, E-Textiles, and Wearables (a Venn diagram) | `#fiber-etextile-wearable-venn` | **Missed by the audit** (`docs/ia-audit.md` named two, not three). The natural content for Field Note No. 04, which is unwritten and hidden |

All three: their markup, their inline script and the styles they read in `lab.css` are all here; nothing was copied out of
context, so a later session can lift either one whole.

## Already published elsewhere

| Component | Where it lives now |
|---|---|
| Yarn Construction | Yarn Characterization (`yarn-characterization.html`) |
| Covered Yarn — Twist Direction | Yarn Characterization |
| Conductive Printed Ink | Conductive Trace Resistance, Smart Textiles |
| Laminated Flexible Trace | Conductive Trace Resistance, Smart Textiles |
