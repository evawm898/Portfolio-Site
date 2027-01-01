# /hand — the target hand (Phase B of Dec 18's brief)

**[Dec 24: B1's capture has ended and forms are numbers now.** `docs/hand-words-plan.md` governs: capture is whole words,
the isolated forms are the reference, the chooser shows each form with the words it came from, and the spec is version 3, where each letter has context slots (`docs/hand-slots-plan.md`)
(`form: 1` where it had `variant: 'A'`). Since Jan 1, 2027 a letter's height and slant are read by `docs/hand-stem-and-height-plan.md`. B2's measurements and B3's merge stand.**]**

Eva picks what each letter SHOULD look like. That is not the same as the form she happens to write most often.
The page supplies her own ink and the measurements. The pick is hers.

Criteria, in her order:

1. **System coherence**: same slant, x-height, entry and exit angles as the rest of the hand.
2. **Distinguishability**: does the letter collide with a neighbour (rn/m, cl/d, a/o, u/v)?
3. **Repeatability under load**: its scatter, and how scatter moves with speed.
4. **Join compatibility**: does its exit set up the next letter?
5. **Economy**: strokes, lifts, reversals. A tiebreaker only.
6. **Character**: hers to judge. It is not scored.

No join work yet. Letters first; the joins follow from them.

## B1 — variant capture (`#/variants`, `hand-variants.js`, pure)

- Per letter, lowercase a–z then capitals A–Z:
  - variant A: "write your a", 6 reps;
  - variant B: "write a different way you sometimes write a", 6 reps;
  - variant C: a third form, if she has one.
- After A she can say "a has only one form"; after B she can say "no third form".
- Every rep carries its variant id from the moment it is captured. It is stored on the specimen record
  (`set: 'variants'`, `variant: 'A' | 'B' | 'C'`, prompt id `variants-<hex>-<V>`), in the existing specimens store.
  That means it is in both exports already. The specimen export adds `variant` to its record (an additive field, so
  schema 2 stands).
- The "only one form" declarations live in `settings.variantForms` (`{ [letter]: count, … }`). The import merges
  them by letter, the way it merges screen roles.
- **Resumable.** The queue is the first letter, in sheet order, that is not finished. A letter is finished when:
  - A is captured, and
  - either one form is declared, or B is captured, and
  - either two forms are declared, or C is captured.
- Variant captures are KEPT OUT of the catalogue's natural statistics, the way the L6 bake-off is. A form written on
  request is not evidence of how often she writes it. The catalogue counts them separately.

## B2 — the chooser (`#/choose`, `hand-choose.js`, pure)

One letter at a time, with a letter picker. Every captured variant is shown side by side.

**Her ink.** Every rep of that variant, superimposed. Over them, the coordinate-wise median of the reps built the
same way (the catalogue's `overlayOf`). Only her strokes are drawn.

**System fit.** The variant's median slant and letter top, as deviations from her medians:
- the medians come from her NATURAL writing (every attempt and every specimen except the variants), by the
  catalogue's definitions;
- the target top by class: x-height letters to her x-height (the letter top), ascenders to her ascender median,
  capitals to her cap-height median;
- **capitals get their own slant (Eva, Dec 19).** A lowercase letter is held to the median slant of her lowercase stem
  letters, a capital to the median slant of her capital stem letters, each fit counted in its own letter-to-letter
  spread. Her Dec 18 export reads about 24° lowercase and 16° capitals by length. With no capital stem letter written
  yet, the capitals fall back to the lowercase slant, and the page says so;
- a slant deviation on a diagonal letter is flagged low confidence and left out of the fit (Dec 18's ruling).

Beside the ink, a PREVIEW of the variant regularised onto the system. It is her median, scaled about the baseline to
the target top and sheared to the system slant (a capital's: the capitals' slant). The shear is skipped on a diagonal letter, and the page says so.

**Distinguishability.**
- `distinguishability()` (L7's own) against every other letter of the same case. The candidates are the other
  letters' variants, plus their natural instances, at most 12 each.
- The nearest letter is named, with its ratio. Distinct means 2× her own spread.
- Shapes are normalised for size, so a lowercase o and a capital O are the same shape. Comparing within one case is
  what keeps that from reading as a collision. Height tells them apart, and the fit already measures height.
- The multi-letter confusables come from the pairs specimens where they exist: rn against m, cl against d, vv against w.

**Repeatability.**
- Shape scatter (the shape reader).
- Its slope against speed: each rep's mean distance to the others, regressed on that rep's pen speed in x-heights a
  second. Reported with its n. Under 6 reps it is not computed.

**Economy.** The modal stroke count, the lifts, and the reversals (a turn past 120° within 0.15 x-height), each a
median over the reps.

**Exit.** The last drawn stroke's final 0.3 x-height: its direction (0° = rightward, 90° = up) and the height it
ends at. Entry is read the same way at the first stroke's start. Both are descriptive.

**Ranking (information, never a pick).** Within the letter, each variant is ranked on criteria 1 to 4. The order is
the rank sum weighted 8 / 4 / 2 / 1, with economy as the tiebreaker. Each criterion's raw value is shown beside its
rank, so the order can be argued with:
- (1) the fit distance, in units of her own letter-to-letter spread: the MAD of per-letter median slant over stem
  letters, and of per-letter median top over x-height letters, each floored (1°, 0.02 x-height);
- (2) the nearest-letter ratio;
- (3) the scatter;
- (4) how rightward the exit runs (its cosine; an exit running right sets up the next letter). This is a proxy until
  joins are measured.

Nothing is preselected. The pick control starts empty.

## B3 — the target hand spec (`hand-target-hand.json`, in the repo)

- A versioned file: `{ format: 'em-hand-target', version: 1, revision, updatedAt, system, letters: [...] }`.
- One entry per picked letter:
  - the letter, the chosen variant, the date;
  - the regularised parameters: target slant and top, the shear and vertical scale applied, the measured slant, top,
    depth, exit and entry, the strokes, the reps;
  - the regularised median polyline in x-height units;
  - the previous picks under `history`.
- The page keeps picks in `settings.targetPicks` and builds the file on "download target hand". It merges the repo's
  current file, where picks made in this browser win and everything else is kept, and bumps `revision`.
- Getting it into the repo is a commit. Eva hands the file over, or uploads it.
- Nothing reads from it yet.

## B4 — coverage (on `#/choose`)

**Reps per variant per letter, judged bluntly.** These bars are my placement, and Eva's to rule:
- under 6 reps: **too thin to judge**;
- 6–11 reps, or one session: **provisional**;
- 12 or more over two or more sessions: **judgeable**.

**What is underweighted across the whole specimen set.**
- Specimens and reps per set, against each set's prompt count. The thinnest sets come first.
- Her own count says joins are the worst gap: 14 specimens against 52 for isolated lowercase.
- The letters with the fewest natural instances.

## Gate

`tools/verify-hand.mjs`:
- **S30**, the variant queue and coverage, pure. Resume order, declarations, the bars at their edges, the per-set
  table.
- **S31**, the chooser on fixtures with KNOWN variants:
  - a variant written 8° off the system slant reads 8° ± 1;
  - a variant 20% short reads 0.8;
  - the nearest letter is the planted one;
  - the ranking puts the planted-coherent variant first;
  - the regularised median's slant and top land on the system's;
  - the spec validates and merges.
- **S32**, the repo's `hand-target-hand.json` validates.
- **P33** (browser): capture variant A, declare one form, capture B for another letter. The chooser shows both side
  by side with no pick made, a pick lands in settings, and the downloaded spec carries it.
- Mutants, one per load-bearing claim.

## Log

- Dec 18: plan written. Phase A (the real-data re-measurement) waits on the two exports reaching this session. They
  are on Eva's machine, not in this container. Phase B does not depend on them, so it goes first.
- Dec 18: B1–B4 built, with the gate's S30–S32 and P33 (348 Node checks pass, P33 at 1180 and 390 px). Three defects
  were found on the way, all mine:
  - **The regularised preview sheared before it scaled.** A variant at 0.8 of the height landed 3° off the system
    slant, because scaling a stroke changes its slant (tan s / k). The shear is computed after the scale now, and
    `the-shear-ignores-the-scale` is its mutant.
  - **"The system is natural writing only" had two owners**, the catalogue and a second filter in the chooser. A
    mutant of either one alone moved nothing. The chooser's filter is gone; the catalogue is the one owner.
  - **The lowercase-before-capitals fixture passed in either order.** With every lowercase letter done, the next step
    is A whichever way round the order runs. It now leaves only b and B unfinished.
  - The score negative control wrote a mutated module under another file name, so a module that IMPORTS it (the
    chooser imports the catalogue) never saw the mutation. Each mutant now gets its own directory of every module,
    under the real names.
- Dec 19: Eva ruled that capitals get their own slant. `systemOf` measures `slant` over the lowercase stem letters
  only and `capSlant` over the capital stem letters, each with its own tolerance; `slantTarget()` is the one owner of
  which a letter is held to (fit, the preview's shear, the spec's target slant). The spec's `system` record carries
  `capSlant`. Gate: two S31 checks and a fallback check; mutants `capitals-held-to-the-lowercase-slant` and
  `the-lowercase-slant-pools-the-capitals`. The second was MISSED at first: six capitals pooled into 78 lowercase
  stems barely move a median, so the check now also holds each pool's size to a count restated from the catalogue's
  instances. The fixture's D model reads its slant non-linearly in the shear (6.6° at a
  written 8°, 14.6° at 20°), so the capital check uses H, whose stem reads cleanly.
