# Bloom ledger — Dec 31 2026

Live state of the run: DESIGN LIBRARY (ships) · THREE SEED DESIGNS · USABILITY PROTOTYPE (doesn't ship).
On resume: trust the remote (branches, PRs, checks) over this file.

- main reconciled at `53f1424976fef01330d9a2d6dd2c02075258b955` (Dec 30, #709).
- Rules in force: foreground only, no sub-agents, no parallel worktrees, no PR subscriptions, never push to main, never force-push, never merge red, at most two pushes per PR, one pending wake-up.

| item | status | branch | PR | head |
|---|---|---|---|---|
| 1 library | pushed twice (the limit); CI running | `claude/pensive-bohr-8glu9q` | #712 | `784070b` |
| 2 seed designs | finished, committed locally, not pushed (waits for #712) | `claude/bloom-seeds-1798713375` | – | – |
| 3 UX prototype | pushed once; waits for #712, then merge main and push once more | `claude/bloom-ux-lab-1798713171` | #713 | `2c5869d` |
| report | not started | `claude/ledger-dec-31` | – | – |

**NEXT ACTION:** (a) read #712's checks (head `784070b`; panel and the two long gates ran 1.5 to 3.5 h on Dec 22, so expect about 14:10 UTC). All green: compare the merge ref's tree, mark ready, squash-merge. (b) #713: merge main, rebuild offline-manifest.json, second and last push, merge when green. (c) item 2, branch `claude/bloom-seeds-1798713375` (local commit `742a2ca`, backed up on `claude/ledger-dec-31` as docs/bloom-seeds.patch until pushed): merge main, rebuild the manifest, push, draft PR, merge when green. (d) report.

## Log
- 09:57 UTC reconciled; `eva-maskalenko.com` is blocked by this session's network (which host serves the domain is unknown from here).
- 10:15 library gate passes: 1,243 checks, 18 of 18 planted faults caught. Netlify only, as ruled; the page falls back to the Netlify address if Cloudflare serves the domain.
- 10:15 seed drafts: lily 769,866 tris (coarse), bell 316,828, lotus 222,524. Known limits so far: a tube is only on an upright head (no droop); sepals have no teeth control; infill cannot be limited to one whorl.
- 10:32 #712 opened. Panel gate locally: 1 failure (a retired id named as an identifier in the new test), fixed before the push; not re-run whole locally.
- 10:36 #712 conflicted with main (#710, #711 touched offline-manifest.json); merged main, second and last push `784070b`. bloom-library, palette, structure, parity, offline green.
- 10:55 item 3 PR opened.
- 11:05 item 2 finished locally: lily 1,866,134 tris (93.3% of the cap), bell 316,828, lotus 219,224; all export with 0 open edges and are 1 piece; the 'Add the starter designs' button and its check pass. Saving them into the live library needs Eva's passphrase.
- 11:33 #712: every short gate green; bloom-panel, bloom-connectedness and bloom-export-watertight still running, nothing red. #713: green so far, site-mobile running.
- 11:36 #713's mobile gate failed (K0): the options page passes every clause, so its "Not held" row in DESIGN.md had to go. Fixed in a local commit on its branch (delete the `bloom-ux-lab.html` row); goes out with its last push. Unsubscribed from both PRs (auto-added).
