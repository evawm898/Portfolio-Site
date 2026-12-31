# Bloom ledger — Dec 31 2026

Live state of the run: DESIGN LIBRARY (ships) · THREE SEED DESIGNS · USABILITY PROTOTYPE (doesn't ship).
On resume: trust the remote (branches, PRs, checks) over this file.

- main reconciled at `53f1424976fef01330d9a2d6dd2c02075258b955` (Dec 30, #709).
- Rules in force: foreground only, no sub-agents, no parallel worktrees, no PR subscriptions, never push to main, never force-push, never merge red, at most two pushes per PR, one pending wake-up.

| item | status | branch | PR | head |
|---|---|---|---|---|
| 1 library | **MERGED** 14:35 UTC as `74e7094`; main's tree equals the tested merge | `claude/pensive-bohr-8glu9q` | #712 | `784070b` |
| 2 seed designs | OPEN: all 9 checks green at `7c08444`, then #714 merged and conflicts in offline-manifest.json; both pushes used | `claude/bloom-seeds-1798713375` | #716 | `7c08444` |
| 3 UX prototype | **MERGED** as `74d50f3`; main's tree equals the tested merge | `claude/bloom-ux-lab-1798713171` | #713 | `bac0ce2` |
| report | not started | `claude/ledger-dec-31` | – | – |

**NEXT ACTION:** Eva is asked whether #716 may have a third push (merge main, `node tools/pwa/build-offline-manifest.mjs`, nothing else; done locally as `be8d2e4`). Yes: push, green, merge, set the report's item 2 to MERGED. No answer by the 19:50 UTC wake-up: leave #716 open. Then this file becomes the report below (docs-only PR), merge when green, cancel the wake-up.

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
- 14:35 #712 merged as `74e7094`: 32 of 32 checks green; main's tree `3871004` equals the tested merge ref. The byte gate did not run (its path filter: no geometry file changed); its last PASS on main (Dec 22, all 1,685 rows) read files identical to these.
- 14:37 #713: main merged in, manifest rebuilt, second and last push `bac0ce2`.
- 15:11 #713 merged as `74d50f3`: every check green, tree `566337f` equals the tested merge ref.
- 15:12 #716 opened for the seed designs, first push `716b318`; docs/bloom-seeds.patch removed from this branch.
- 15:29 #716's library gate had failed in CI: P11 counted the starters' pictures before the browser had drawn them (they load lazily). The pictures were there. The check now waits for them, a 20th planted fault proves it still fails without one; 169 checks pass locally under load. Second and last push `7c08444`.
- 15:45 main has #712 and #713 live on Cloudflare (portfolio-site-ct1.pages.dev serves both pages; bloom-library.js is byte-identical to main).
- 16:06 Eva allowed the live addresses. `eva-maskalenko.com` = Cloudflare, has the new page. `eva-maskalenko.netlify.app` still serves `bee304e` (Dec 16): publishing is stopped, so `/api/library` is 404 everywhere live. Previews answer 401. main moved again (#717, `18f7dfb`): the third push must merge that too.

## THE REPORT, ready except for item 2

# Bloom: design library, seed designs, usability prototype — report, Dec 31 2026

| item | status | PR |
|---|---|---|
| 1. Synced design library | **MERGED** as `74e7094` | #712 |
| 2. Three seed designs | OPEN: finished and green; needs one more push | #716 |
| 3. Usability prototype | **MERGED** as `74d50f3` | #713 |

No generator file changed: `bloom-geometry.js`, `bloom-registry.js`, `bloom-curve.js` and `bloom-file.js` are the same files as before.

## 1. The design library

Live address: **https://eva-maskalenko.com/bloom**. The new Save and Library controls are there (checked 16:06 UTC).

**It cannot save anything yet, because Netlify is not publishing `main`.** Your domain is served by Cloudflare now, and the library's
server half runs only on Netlify. Netlify's live site still shows the version of Dec 16 (`bee304e`), so that half does not exist there.
Your domain does not use Netlify, so publishing it changes nothing a visitor sees there.

**Once, in Netlify:**
1. **Site configuration** → **Environment variables** → **Add a variable**. Key `BLOOM_LIBRARY_PASSPHRASE`, value a phrase of four or more
   words you use nowhere else. Scope **Functions**, deploy contexts **All**.
2. **Deploys** → turn publishing back on (**Start auto publishing**, or unlock the published deploy).
3. **Trigger deploy** → **Deploy site**. The variable is only read by a deploy made after it was added.

**Then on your phone:**
1. Open `/bloom` and tap **Library**. Type the passphrase. The phone stays signed in for 180 days.
2. Tap **Add the starter designs** (it is there while the library is empty).
3. Tap a picture to open a design. **Save** writes over it, **Save as…** makes a new one. Deleted designs stay in the trash for 30 days.

One design may be 256 KB (a usual one is about 10 KB), 200 designs in all.

**Checked:** 169 checks on the rules and the page, with 20 planted faults that must fail (all did); every merge check green; `main`'s tree
after the merge is the tested one. The byte gate did not run, because no geometry file changed. Its last PASS on `main` (Dec 22, all
1,685 rows) read exactly the files that are there now.

**Not checked:** a save on the live library, since it is not running yet and the passphrase is yours. The previews ask for a login (401), so
whether a preview can read the variable is not known. The tests ran against a local copy of the function, in Chromium at phone width, not
in Safari.

## 2. The three seed designs

![Front, side and three-quarter views](img/seed-designs.png)

| | exported triangles | of the 2.0 M cap | STL | open edges | pieces |
|---|---|---|---|---|---|
| Bone lily | 1,866,134 | 93.3 % | 89.0 MB | 0 | 1 |
| Ribbed bell | 316,828 | 15.8 % | 15.1 MB | 0 | 1 |
| Lace lotus | 219,224 | 11.0 % | 10.5 MB | 0 | 1 |

What could not be reached, because it would be a new feature:
- **Bone lily:** the texture covers every part it can, so the stem is porous too.
- **Ribbed bell:** it stands upright, since the stem is always straight and a flower on a side stalk cannot have a tube. The sepals have
  no teeth, which exist for leaves only. The ribs also run over sepals and leaves.
- **Lace lotus:** lace is on for every petal or for none, so the inner petals are lace, not solid. The petals are cupped slightly less
  than in the photo study (0.9, not 1.0), which cut self-contacts from 96 places to 16, each 0.002 mm deep.

All three pass the photo validator, with one exception: it stops with an error on any cupped design with lace, so the lotus was
validated with the lace off. The lotus is slow to open (two builds of about 15 s here, without a graphics card).

**They are not in your library yet.** Saving them needs your passphrase, so that step is the **Add the starter designs** button. It was
tested on the local copy: it saves all three once, and each opens with nothing to report. Details: `docs/bloom-seed-designs.md`.

## 3. The usability prototype

**https://eva-maskalenko.com/bloom-ux-lab** — three menus at the top choose between the options; "As it is" is today's page. `/bloom` itself did not
change. Measurements and costs: `docs/bloom-ux-discovery.md`.

What was measured: 206 controls in 31 sections, of which a usual design uses about 37. Half of the lotus's panel on a phone is read-out text
(1,521 of 2,944 px). The panel covers 61 % of the phone's screen, and sliders are 18 px tall where Apple asks for 44.

A correction: #71 was a proposal for the retired Flower page. Bloom never had a Standard and Advanced split.

**Questions**
1. **Too many controls:** A (Simple / All switch), B (search, and a count of what you edited), A and B together, or C (one part at a time)?
2. **The Simple set** of 35 controls: is something missing, or in there that should not be?
3. **Should Simple be what opens?**
4. **Read-outs:** A (one line, tap for the rest) or B (short notes)?
5. **The five trial wordings** (table in the discovery document): right, or which should change?
6. **May the short read-out leave out the print warnings that say "unvalidated"?** The full text keeps them.
7. **On a phone:** A (bottom sheet), B (flower or panel) or C (one control at a time)?
8. **May the camera fix that shows the flower's whole width on a phone ship on its own first?**
9. **Should auto-rotate start off on a phone?**
10. **Where should Get STL live on a phone:** at the foot of the panel, or in the bar with Save and Library?

My suggestion: read-outs A first, then controls A and B together, and phone A.

## Why #716 is open

Its checks were all green. While they ran, two other changes (#714, #717) merged, and they also change the generated file `offline-manifest.json`.
Rebuilding it takes a third push, and the limit was two. The fix is made and tested on the session's machine.

## Open items (nothing done about them)

- `CLAUDE.md` and `docs/cloudflare-move.md` still say Netlify may serve the domain. It is on Cloudflare.
- The photo validator's error on cupped designs with lace.
- `tools/bloom-harness.mjs` is 23.38 MB; Cloudflare refuses a file over 25 MB.
- The bone lily's self-crossings were measured on the coarse mesh only (none outside the style's three-lobed tip, where the lobes share a point by design).

## Branches that can go (none was deleted)

From this run: `claude/pensive-bohr-8glu9q`, `claude/bloom-ux-lab-1798713171`, `claude/bloom-seeds-1798713375`, and `claude/ledger-dec-31` once this
report is merged. Merged earlier and unchanged since: `claude/practical-mccarthy-3f5nl7` (#661), `claude/eloquent-shannon-od7qcy` (#668).
