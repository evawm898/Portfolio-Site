# M10 part B: new from reference

Dec 25, 2026. Files: `draper/reference.js` (pure), `draper/page-new.js` (the "new" tab), one line in `draper/panels.js`,
`tools/draper/checks/reference.mjs` (W1–W61, 43 checks), `tools/draper/e2e/reference.mjs` (EW1–EW19 at folded and unfolded).

## What was built

The page never reads a picture. The user looks and answers.

1. **Pictures.** Chosen from the device, shown as a strip that stays in view while answering. Each is given a view: front, back,
   side, close-up, or something else. The views not given are asked for, with what skipping them costs. Pictures are held as
   object addresses for as long as the page is open; they are not kept, not put in the project (EW8: 0 references) and sent nowhere.
2. **Cloth and body.** The main card decides the block: from 10 % stretch across (`rules.R.stretchy`) a knit block, under it a
   woven one. Cards offered: the open project's, those made in the fabric tab, those from /draper-sim, the six invented ones.
   The body is the PLACEHOLDER measurements or the ones kept by the blocks tab under `draper.measurements`.
3. **The checklist** (`questions`): garment, fit, neckline, sleeve, length, peplum shape, closure, layers, how an overlay is
   built, what the sleeves are cut in. Later questions depend on earlier answers and on the cloth; an answer the cloth no longer
   allows is dropped (W35). Every answer carries a confidence: seen clearly, inferred, guessed.
   `read` works the confidence out: an answer whose views are not among the pictures is low whatever it was marked (W30), and so
   is a guess. Every low read is listed as an assumption before anything is drafted, and afterwards in the project's notes.
4. **Taste calls** (`tradeoffs`): ease, peplum gather ratio or flounce sweep, cap ease, fullness at the cuff, flutter flare. Each
   option shows its consequence in numbers for this body and this cloth (W50–W54), for example "A strip 148 cm long in all, 16 cm
   deep: 44 g of cloth. 2 cm of cloth is gathered into each cm of seam, so the waist seam holds 3 layers. Ivory crepe has a drape
   coefficient of 43 %: soft enough to fall." None has a default; drafting is refused until each is chosen (W45, EW6). The fit that
   was read is marked on the ease options, not chosen.
5. **The draft** (`draft`): the block from `draftBlock`, then existing steps only (move-point, move-handle, curve, lengthen,
   sleeve, pivot, cuff, rect, flounce, pair, gather, match-point, finish, allowance, facing, copy-piece, lining, closure,
   delete-piece, rename). The project is kept and opened with `ctx.keep` and `ctx.open`.

What is recorded on the project:

- `choices`: one entry per read (`read-<id>`: choice, label, confidence, low, why, the options there were) and one per taste call
  (`taste-<id>`: choice, its consequence, the options and their consequences). `steps.js` has no note step, so the op history
  itself does not carry them; the project does.
- Where the wizard asked what the review would ask (`overlay-layers`, `peplum-shape`, `woven-ease`), the review's own ask is
  answered with `rules.answer`, so the review shows it as assumed instead of asking again (W11, EW16).
- `notes`: what was read with its confidence, what was chosen, the assumptions, and one line per part drafted.

Closures (`closures`): a cloth that does not stretch is offered hooks, snaps, lacing, and a zipper last. Hooks are proposed. A
zipper needs a typed reason and is never proposed. Pull-on is offered for a knit only. Fitted + non-stretch + no opening cannot be
produced: the answer is not among the choices (W41), and a knit whose neck cannot pass the head is not drafted, with the review's
own sentence as the reason (W44).

The gate cases (both on the PLACEHOLDER body and on a second invented body):

- **Demo A** (lace-overlay peplum blouse, woven): 12 pieces (front, back, sleeve, cuff, two peplum pieces, two facings, four
  overlay copies), hooks at the centre back, 12 seams all walking, review 0 errors, 33 steps.
- **Demo B** (boat-neck knit top, flutter sleeves): front, back, sleeve; 4 seams all walking; review 0 errors; 25 steps.
- A sweep of 60 designs in the gate (W60) and 800 random ones by hand: every one drafts with 0 errors and every seam walking.

## Authored numbers (`A` and `EASE` in reference.js)

| What | Value |
|---|---|
| Woven ease, bust / waist / hip | close 8 / 4 / 4, semi 12 / 10 / 8, loose 18 / 18 / 12 cm |
| Cuff | 5 cm deep folded, wrist + 6.5 cm round, 2 cm lap; the sleeve arm length − 5 + 2 |
| Plain sleeve at the wrist | wrist + 8 (woven), + 2 (knit); three-quarter: 0.75 × arm length |
| Short and flutter sleeves | cap height + 10 and + 7 cm long; upper arm + 5 (woven), + 0 (knit) |
| Peplum length | 12 / 16 / 22 cm; skirt 45 / 60 / 75 cm |
| Boat neck | 3.5 cm out along each shoulder, 2.5 cm deep in front, 1.3 at the back when the back is on the fold |
| Scoop / V | 6 cm lower and 1.5 wider / 9 cm lower, straight |
| Neck facing | 4 cm; hems 2.5 cm woven, 2 knit; flutter hem allowance 1 cm |
| Gather ratios offered | 1.5, 1.8, 2; cap ease 1, 2, 2.5, 3.5; cuff fullness 1.5, 1.8, 2.2; flutter 1.3, 1.6, 2 |
| Underarm seam lean | at most 0.2 cm per cm below the cap; fullness beyond is slashed in from the lower edge |

## Things the draft does without asking, and says

- Where a sleeve's lower edge is wider than its underarm seams can carry without a corner, the rest is added by four slashes from
  the lower edge to the cap (`pivot`), two each side, the middle and the grainline staying put. Where it is narrower than they can
  carry, it is drafted at the limit and the notes say so.
- The review's own fixes for `match-missing`, `match-curve` and `match-gather` are applied and listed ("Added: match-point …").
- A piece the `lining` step refuses is left unlined and the reason is in the notes.

## Known gaps

- **A woven top ends at the waist** (the woven block does); a hip-length woven top is not offered. A knit top has no peplum and
  no dress (the knit block has no waist seam).
- **A loose woven pull-on is not offered.** The woven block always has a centre-back seam whose note names hooks, and the review
  counts that note as an opening, so "pull-on" would have been a lie.
- **Per-layer construction is recorded, not drafted differently.** "Sewn separately" and "as one" give the same pieces; the
  choice reaches the review as an assumption. Whether `instruct.js` reads it was not checked.
- **The flutter's lower edge is a polyline** with a corner at each slash. It needs the proposed `smooth` step.
- A slashed sleeve is laid where the unslashed one was, so it can overlap its neighbour on the canvas until it is moved.
- Reads not asked: collar, pockets, pleats, ruching (Demo B's ruched front in `docs/draper-ops.md` is not produced), yokes,
  princess seams, sleeve cap shape. Length landmarks are three fixed options each, not a number.
- The fit read does not change a knit: −10 % whatever is answered.
- A skirt or dress takes its length from three fixed numbers and writes it into the block as `skirt_length`, so the block's report
  lists it as measured, not chosen.
- The wizard's own state is not kept: a reload loses the answers (EW19 checks that nothing is stored).
- The demo buttons use the invented cards of `draper/sim/card.js` (Silk satin, Chiffon, Viscose jersey), not
  `tools/draper/demos/demo-cards.json`, which the page cannot read. The Node gate uses the demo cards.

## Decisions for Eva

1. **Pictures are not kept with the project.** The project tab's "add pictures" keeps them on the device; the wizard only shows
   them. The other way is to add each as a reference when the project is drafted.
2. **A missing view makes an answer low confidence even when it was marked "seen".** Each question names the views it is read from.
3. **No taste call has a default**, and the draft is refused until all are chosen.
4. **The ease, ratio and flare options are fixed lists** (the table above). A typed number is not offered.
5. **Woven always opens at the centre back**; hooks are proposed. A zipper needs a typed reason.
6. **Extra sleeve fullness is slashed in from the lower edge**, never drafted as a wedge-shaped sleeve, because the review holds
   a corner over 25° at the underarm.
7. **Technical fixes are applied without asking** (missing match points), and listed.
8. **Semi-fitted and loose ease values** (12 / 10 / 8 and 18 / 18 / 12) are placeholders for a taste call.

## Changes needed from the page owner

- `steps.js`: a `note` step (`note text="…" id=…`) would put a choice into the op history itself. Today it is in `project.choices`
  and `project.notes`.
- `rules.js`: `review` could show `read-*` choices marked `low` under "Assumed". Today they are in the notes and on the wizard's
  tab only.
- `project.js`'s comment on `choices` could mention the extra keys this module writes: `label`, `confidence`, `low`, `why`,
  `consequence`.
- `make.js` `settle` after `pivot`: lay a spread piece clear of its neighbours.
- The blocks tab and this tab each hold a copy of the PLACEHOLDER measurements; one export would do.
