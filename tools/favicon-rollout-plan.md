# Favicon rollout — the pinned butterfly mark (checkpoint)

Goal: one icon set for the whole site — `/favicon.svg` (master), `/favicon.ico` (16/32/48),
`/apple-touch-icon.png` (180), `/icon-192.png`, `/icon-512.png`, `/icon-maskable-512.png` — linked from every deployed
page's `<head>`, the two web manifests and the service worker. No page content changes.

Branch: `claude/beautiful-shannon-cqlpyo`. Base: `main` at `c313643`.

## Decisions
- **"Every page" = apply-head.mjs's `deployed()` list (51 pages, zh/ included)**, i.e. every .html outside
  verify-site-palette.mjs's `NOT_DEPLOYED` (`docs/`, `tools/`, `textile-gauge-reader/frontend/`). Those 11 files are
  dev prototypes / local copies and are skipped (named in the PR). There is no `/snowflake` page in the repo.
- The head tags are owned by `tools/pwa/apply-head.mjs` (one tool, idempotent, `--check` runs in verify-pwa B1). It is
  extended to own the three icon links, so a new page gets them from the same run. zh/ pages are rebuilt by
  `node tools/i18n/build.mjs --build`.
- Rasters rendered with resvg (`@resvg/resvg-js`, installed `--no-save` in a scratch dir, never a site dependency) by
  `tools/pwa/make-icons.mjs` (rewritten; the old EM-monogram generator and its `monogram*` inputs retire).
- `icon-192` / `icon-512`: the rounded tile as drawn (transparent corners, RGBA). `apple-touch-icon`: the same render
  flattened onto the tile colour #060707 (iOS draws transparency black and rounds the icon itself). `maskable`:
  full-bleed #060707, the mark's outer group rescaled about the centre so every point lies inside radius 40 of 100.
- The old `/icons/` folder is retired once nothing references it.

## Progress
- [x] 1. `/favicon.svg` written verbatim
- [x] 2. `tools/pwa/make-icons.mjs` rewritten; rasters generated and looked at
- [x] 3. `apply-head.mjs` owns the icon links; applied to all pages; zh rebuilt
- [x] 4. manifests -> root icons; sw.js CACHE_VERSION bump + FALLBACK_CORE paths
- [x] 5. verify-pwa updated; old icons deleted; offline-manifest rebuilt; docs/CLAUDE.md pointers updated
- [x] 6. checks: apply-head --check, verify-pwa, verify-offline, build-offline-manifest --check, site-palette, head-only diff
- [x] 7. PR #665; CI green on f77c315 (74 checks); preview is behind Netlify login, so the 200s and tab checks ran on a local server and are re-run on production after the merge; merged main (#666) in, offline manifest regenerated

## Log
- resvg-js 2.6.2 from a scratch dir. Maskable: the mark's farthest point is 44.40 units from the centre of the outer
  group's frame (37.29 in the master tile, already inside 40); drawn at scale 0.8672 it reaches 38.5.
- apply-head: 48 pages rewritten, 3 zh rebuilt, re-run 0 changes, `--check` 51/51.
- sw.js CACHE_VERSION v2 -> v3; FALLBACK_CORE names the root icons; build-offline-manifest's core-size exemption names
  the root icon files. verify-pwa read the runtime cache names as literal `-v2`: it reads CACHE_VERSION from sw.js now;
  A4 lets an `any` icon carry alpha (the rounded tile), A14/A15 new.
- Deleted: icons/ (6 files), tools/pwa/monogram-path.py, tools/pwa/monogram.json.
- Local: verify-pwa 66 ok, verify-offline pass, build-offline-manifest --check ok, i18n --check in sync,
  verify-site-palette PASS, per-page link + head-only diff script 51/51.
