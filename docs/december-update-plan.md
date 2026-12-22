# December update: plan and checklist

Eva's brief of Dec 21, 2026: one update shipped as five small PRs, in order, each merged and confirmed live before the
next starts from fresh `main`. A fresh session resumes from the first unticked item. The photos came as three zips in the
session (chess sets, cat paintings, fashion v2); once PR 3 is merged they are in `assets/`.

**Copy rule:** say what the thing is, then stop. The brief's copy is used exactly (it is in the PR descriptions).

For every PR: `node tools/pwa/apply-head.mjs`, `node tools/i18n/build.mjs --build`, `node tools/build-sitemap.mjs`,
`node tools/pwa/build-offline-manifest.mjs` (last), a `CACHE_VERSION` bump in `sw.js`, then the gates.

## Checklist

- [x] 0. Files checked: 6 chess, 4 cat, 6 fashion images, JPEG + WebP each. Waited 5 h: #656 merged, #671 still in CI, so PR 1 started without it.
- [x] 1. Favicon: `favicon.svg` replaced, `favicon.ico` from it, home-screen icons byte-identical, `?v=3`, copy rule in DESIGN.md.
- [x] 2. Field Notes order: Textile 101 first, four groups, numbers 01 to 10, prev/next, cross-references, checks.
- [x] 3. Gallery pages: `/chess-sets`, `/cat-portraits`, `/early-fashion`; `tools/build-about.mjs` retired or repointed.
- [x] 4. About and `/more-links`.
- [x] 5. Workshop, The Bench and Textile Gauge Reader made public.
- [x] 5b. `bloom.html`'s versioned icon link: no PR needed, #671 already carries that line.
- [x] 6. Live check at 1280, 390 and 700 px; links; numbers; headshot route; gauge reader; report.

## Note numbers, old to new

01→03, 02→02, 03→01, 05→04, 06→10, 07→08, 08→07, 09→09, 10→05, 11→06. Textile 101 has no number.

## Decisions made without Eva

- PR 1: the service worker ignored every URL with a query string, so `?v=3` would have dropped the tab icon from the
  offline copy. `sw.js` and the offline manifest now know `/favicon.svg|ico?v=N`, and nothing else with a query.
- PR 1: `flower.html` and `flower-saved.html` are untouched (#671 deletes them), and `bloom.html`'s one-line icon change is
  held back: it alone starts about three hours of geometry gates, and #671 was due to merge in the middle.
  Those pages keep the unversioned icon links, which serve the same new icon. `apply-head.mjs --check` names them until then.
- PR 2: the "· Interactive" tags, the "Part 00" link on Smart Textiles and the "EM / 003" line on the index are kept.
  Textile 101 has no number but starts the chain: its Next goes to note 01, and note 01's Previous goes back to it.
- PR 3: `tools/build-about.mjs` and its CI step are retired, because the gallery pages are plain HTML. The About bio links
  to the three pages already in this PR, since a public page nothing links to fails the site-links check. The lightbox is
  a native `<dialog>` that opens the picture in the format the page already loaded.
- PR 4: photo and text stack at 900 px and below, so also on an unfolded phone.
- PR 5: the gauge reader's development copy in `textile-gauge-reader/frontend/` gets the same text. On phones the page
  statement no longer has the desktop's left indent. The Bench card on Smart Textiles is labelled "Game".

## Merged

| PR | Merge | Live |
|---|---|---|
| #672 Favicon | `6f3f86c` | 08:26 UTC Dec 22, checked |
| #673 Field Notes | `a628aef` | 08:57 UTC Dec 22, checked |
| #674 Galleries | `2f87819` | 09:14 UTC Dec 22, checked |
| #675 About, More links | `3511bc3` | 09:34 UTC Dec 22, checked |
| #676 Workshop | `a570111` | 10:23 UTC Dec 22, checked |
