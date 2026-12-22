# IA audit — plan and checklist

Proposal only. No nav, link or noindex change on any page. Output: `docs/ia-audit.md` (the inventory and findings) and
`docs/ia-rulings.md` (the rulings sheet). One PR, docs only.

- [x] Deepen the clone so last-commit dates are real (it was 50 commits deep).
- [x] List deployed pages with `tools/verify-site-palette.mjs`'s `NOT_DEPLOYED` (as `tools/pwa/apply-head.mjs` does).
- [x] Per page: title, description, noindex, in the site nav, inbound links, last real edit, maturity.
- [x] Orphans, broken internal links, overlapping pages.
- [x] What `/lab` is today.
- [x] Look for chess-set (Objects) pages or images; cat paintings.
- [x] Assign each page a proposed section; NEEDS EVA bucket.
- [x] `docs/ia-rulings.md`: table, three names for Lab, ASCII sitemap.
- [ ] PR, checks, merge (ticked after the merge, in the PR description).
