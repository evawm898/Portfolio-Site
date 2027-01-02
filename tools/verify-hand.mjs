#!/usr/bin/env node
/* verify-hand.mjs — the /hand gate.

   THE CLAIM UNDER TEST: the ink is never beautified. The captured sample array
   and the drawn polyline have the SAME point count and the SAME coordinates,
   and nothing between them is a curve. Measured by counting the canvas calls
   the page makes on its ink canvas (patched CanvasRenderingContext2D, an owner
   the page does not write) against the samples the page stored.

   PART 1 (Node, no browser): the scoring engine on written-down letters
     S0  a perfect set scores 100 on every metric that applies
     S1  each distortion moves its own metric and leaves the others near 100
         (slant, height, baseline, shape, spacing, construction)
     S2  more wobble never scores better (monotone in the noise)
     S3  segmentation: letters, words across rows, rhythm rows
     S4  the source never draws a curve, never simplifies, never predicts
     S5  L2 (branching): every drill of the lesson's own data scores 100 when
         perfect; distortions isolate on n m h r b p; the branch height is read
         where the arch leaves the stem and moves when it does; construction
         compares stroke DIRECTIONS by angle (a slant moves no h into another
         build) and still flags a lifted arch or a reversed stroke
     S6  L3 (the o-family): every drill of the lesson's own data scores 100
         when perfect; distortions isolate on o a d g e; every bowl reads
         anticlockwise (a g's tail, which hooks the other way, is clipped out by
         the body band); an o drawn clockwise is a different construction; the
         bowl's width is the body band's (a g's tail is not counted) and its
         spread rises when the widths do; an e sits on its bottom, not its
         mid-height start
     S7  the scoring version: SCORING_VERSION is pinned — every ready drill's
         numbers on fixed writing (perfect and noisy) reproduce the pins in
         hand-scoring-pins.js for this version, so a scoring change without a
         bump fails here; progress is kept per version (a best never includes
         another version's attempt; an unstamped attempt is version 0)
     S8  the specimen export (capture mode): versioned schema; every raw
         sample carried exactly, pressure and tilt included; stroke ORDER is the
         drawn order (a t's crossbar, drawn second but further left, stays
         second); each derived SVG path has one vertex per sample, no curve, at
         the restated millimetre position; repetitions cover every stroke once;
         a newer schema is refused
     S9  L4 (diagonals): every drill of the lesson's own data scores 100 when
         perfect; distortions isolate on v w x y z k — w's height moving its
         slant was the defect the split slant runs exist for, and without the
         split it does; the diagonal reading (\\ and / at their model angles,
         a wider v raises it, a lean moves the two kinds apart); x in one
         stroke is another build; the lesson's own y is the two-diagonal form
     S10 L5 (s f j u): every drill perfect; distortions isolate; a j has no
         point resting on the baseline, so it is measured from the ruled line
         and its baseline drift is n/a with the reason, where the fallback made
         a longer descender read as baseline AND height wander; the ascender
         and descender reach are read and move when they do; s has no
         near-vertical run (slant n/a, said); a baseline shift leaves f's
         ascender reading alone
     S11 L7 (joins and confusables): every drill perfect; JOINED letters are
         segmented by the writing's own gaps (six joined rn are six, where the
         count rule made three) and the join note says how many joined; the
         confusable pairs are read as distinct (rn/m, cl/d, vv/w, written with
         noise), a set against itself is not, and an rn written as m scores as
         the same shape
     S12 L8 (word endings, whole words): every drill perfect (a -ing prompt is
         written and segmented without its hyphen); distortions isolate on
         "the"; the word width is the whole word's (2.48 x-heights restated from
         the fixture's own letter extents and gaps) and spreads with the advance
     S13 L6 (the bake-off): every candidate perfect under its own construction;
         the bake-off is declared over every drill; the ranking puts the
         candidate written MOST consistently first, by measurement (sharp w
         written with a quarter of round's noise leads), is not settled until
         every candidate has three attempts, and lists the untried last
     S40 which version is running: the marker's words, and the deploy step
         that stamps the commit (hand-build.js, tools/stamp-build.mjs)
     P36 the page says it: home and diagnostics and the report; a note on an
         update; a resumed app picks up a newer build
     S17 the full-data export/import (version 2): attempts AND specimens round
         trip verbatim (an unstamped attempt stays unstamped), re-import skips by
         id and never overwrites, a v1 file still reads, a newer one is refused,
         an unreadable record is left out and counted
     S16 streaks: a local day meets the daily target at that many scored
         attempts; the streak runs back from today, or from yesterday while today
         is unfinished; a finished missed day breaks it; best is the longest run
     S15 progress: weeks start Monday at local midnight; weekly means are kept
         per scoring version (a week holding two versions is two points); the
         chart draws each version as its own line with a labelled break; the RAW
         MEASUREMENTS are kept per READING, not per version (v2–v4 one line), in
         their own unit, with the current target as a labelled dashed line, a
         "measured differently from here" break and a seam only where the way of
         measuring changed
     S14 L9 (the signature): scored on shape scatter and duration ONLY (slant,
         x-height, baseline and spacing not computed at all); repetitions cut by
         wide gaps, not by the placeholder text's nine letters; shape noise moves
         shape, timing noise moves duration; a repetition over the time limit
         does not count and scales the duration score by the share inside; with
         none inside, no score
     S24 the device (hand-device.js): pressure is "supported" only when a
         stroke's pen-down samples vary (the 0 a lift reports is not counted, so
         a constant pen reads unsupported); the sample rate is measured from the
         samples' own timestamps (the median over strokes); and the scoring
         engine never reads pressure: every ready drill, perfect and noisy,
         scores identically with its pressure column randomised, 0 or 1
     S25 the fold (hand-device.js): the crease is where she put the line, per
         screen and way up, and the middle until then; a one-side layout is
         split there, each side losing the margin; the outer screen and a desktop
         window have none; no canvas ever meets the fold band. A screen key
         survives turning the phone and changes with the display scale; the outer
         screen is told by a mark, its size or its calibrated diagonal; nothing
         gates a drill; "write anyway" lasts one sitting
     S26 the two modes (Eva's amendment): folded is phone mode, unfolded
         tablet mode (the feedback view with it); the writing panel is reported
         against its working target (~135 mm wide, ~3 rows at 4 mm) and the
         report never moves the x-height
     S28 spacing out of the headline (scoring v5, Eva Dec 16): the headline is the
         other five metrics, renormalised proportionally, on every pinned drill;
         spacing is still measured; the bar (60 attempts over 3+ days) and the
         evidence behind spacing's target (15, one day) are restated here, and
         spacing is in the headline only if the evidence meets the bar; the
         progress page says "not yet calibrated (n=15)" where it charted zeros
     S30 names and the isolated reference (hand-variants.js): "lowercase a — form
         1 of 2", never a letter for a form; how many forms; the bars at their
         edges; the plain isolated line as form 1; no isolated letter is an open
         prompt; the catalogue keeps the isolated forms out of the natural writing
     S36 cutting words into letters (hand-cut.js, hand-read.js, hand-align.js,
         hand-models.js), the letters learned from joined words alone and judged
         against where the FIXTURE drew each join: clean, noisy, partly joined and
         unjoined writing, words smaller, larger, higher or lower; which ink is one
         word; pen events recorded twice; one structural point (her baseline, or
         across the top); the pieces reassemble; both halves of a join carry one
         point and vector; ink that is not its word is flagged; a sheet holding
         another letter is not compared with; the same words teach the same
         letters; the export carries the glyphs
     S41 her corrections (hand-fix.js): a cut slides along the pen's own path and
         is a sample of a stroke; lifts are known; a whole stroke is given to a
         letter; what she says is what is cut, and what is learned from
     S42 pen events recorded twice (hand-samples.js): kept once, countable, the
         stream rebuilt exactly; the engine scores doubled writing as the writing
         alone; rescored under a new version and a new reading; both charts mark it
         with the reason; the raw stream is in an export only when asked for
     S43 sheets that do not hold their letter, and choices made from them
         (hand-quarantine.js): marked, kept, read by nothing; the choices taken
         back whole with the reason; one made since stands
     S44 where the pen lifts (hand-lifts.js), against where the fixture lifted it
     P40 the page: cleaned and marked on opening, writing stored once on a browser
         that hands everything over twice, the chooser, the charts, the flag
     S45 ready to choose (docs/hand-ready-to-choose-plan.md): what she said of a cut
         (accepted, corrected, which letters moved), in the letters and in the export
         at once; letters hardly written before any context, the words asked for,
         the capitals pass; a letter that may be several forms, sorted by shape or
         by the examples she taps; a pick known again by its shape
     P41 the page: a correction exported in the same second; the finished list is not
         proposed again; the family beside the letter, not ready said, the groups
         and her own; the inner screen asked for by name
     S46 capitals and one scale (docs/hand-capitals-and-scale-plan.md): capitals drawn
         in an order of the fixture's own, joined words after them, cut at the lift;
         a capital's bar kept from a later t; letters learned from every word once no
         list is being written; the same ink ruled by two scales measured alike
     S48 one letter as the ideal (hand-ideal.js): what it could be read as, the
     kinds, and what is kept of the one she takes
     S50 the context slots (hand-slots.js): her own classes, every slot the main
         form until given its own, put back, and through the file; the choices
         made before slots kept to the byte; and what the slant does
         (hand-shear.js), shown at one height with nothing changed
     S47 x and X (hand-cross.js), drawn in ten orders inside words of letters
         learned without one: never flagged, both strokes its own, one put in
         after the word included; loops, bowls and a t are no crossing; a word
         with no x keeps the very cut it had
     S37 the words to write next (hand-coverage.js): the context classes, only
         clean cuts of whole words counted, the set cover on a small vocabulary,
         her own words, strikes, what is uncovered, what her variance says of n
     S38 letters in context (hand-choose.js): sorted to the form they show with the
         joins discounted, given to neither when it is close, flagged ones never shown
     S39 the context classes (hand-context.js): her own table groups as she ruled;
         derived from fixture letters, the groups read off the fixture's models by
         hand; height and direction both count; a dot or a crossbar is never the
         exit; a slanted dot goes back to its own stem
     S31 the chooser (hand-choose.js) on written-down variants: a variant 8°
         off its twin reads 8° off, one at 0.8 of the height reads 0.8, a
         variant written as another letter is named as colliding with it, the
         coherent variant ranks first, the regularised median lands on the
         system's slant and top (the scale's effect on slant included), a
         diagonal is not sheared and its slant leaves the fit, a second stroke
         is a lift, an exit running right counts as join-ready, capitals are not
         compared with lowercase, the spec merges, keeps history and validates
     S32 the repo's hand-target-hand.json validates
     S33 the x-height reconciliation (Dec 19): a line of six a's is six letters
         in the catalogue and the chooser; the x-height is the median of
         per-instance letter tops (the per-line maximum reads higher); written
         0.10 above the ruled line, the letter top does not move, the
         ruled-line reading and the float move by 0.10, and the report names
         both references
     S34 navigation (docs/hand-navigation.md): an up link goes back when its
         parent is an earlier history entry and replaces otherwise; a link after
         going back drops the forward entries; the chooser's progress counts
         picks per case, names the next undecided letter and where one tap takes
         it (its capture when nothing is captured), and the first choosable one
     S29 the measurement check (Dec 18): on the page's own ruled rows at a portrait
         height, every repetition sits on its own baseline (a long descender drawn
         as its own stroke too); the x-height is the letter top; ascender, cap
         height and descender as multiples of it; upright stem capitals read 0°
         in a 25° hand; diagonal letters flagged and kept out of the overall slant
     S27 the catalogue (hand-catalogue.js): letters from the scoring's own
         segmentation (a joined word kept whole and counted, the bake-off and
         the signature kept out); the scatter is the shape reader's own answer;
         ranked best to worst, nothing ranked or given a form verdict under its
         minimum; one form vs two read right (noise, random forms, forms that
         follow the context, a drift between days), and the predictor test
         names what predicts them; across-day vs within-attempt; an outlier
         needs a size the eye can see; warm-up and speed found where written
         in; the recalibration is her median, restated, and never applied;
         the paper comparison reads her own ampersand and says "insufficient"
         with no capitals
   PART 2 (Chromium): the page
     P0  loads, no page errors, lessons listed
     P1  pen strokes (CDP, pointerType 'pen'): every dispatched sample stored
     P2  redraw: moveTo + lineTo count === samples, coordinates exact, no curve call
     P3  live drawing: one vertex per new sample while writing
     P4  line width constant whatever the pressure
     P5  coalesced events: every coalesced sample becomes a stored sample
     P6  touch is ignored (palm rejection); the testing toggle lets it write
     P7  a full L1 drill: score, feedback view, overlay, step, replay
     P8  the attempt is in IndexedDB after a reload; export carries the raw samples
     P9  one side of the crease, the crease as she placed it: the canvas is the
         side chosen, the bar the other, a stroke lands in it
     P10 calibration stores px per mm and the rules follow it
     P11 a full L2 drill (p, with its descender): score, the branch note, the
         next-drill links across a lesson boundary
     P12 a full L3 drill (g): drawn vertices === samples, the bowl note, a bowl
         read in every repetition, L2's last drill leads to L3
     P13 the scoring version on the page: a stored attempt carries it; an old
         unstamped attempt with a higher score is not this version's best, is
         named "not compared", the trend does not mix it in, and its review says
         it was rescored
     P14 capture mode: the page proposes whole words to strike from, asks for no isolated
         letter and says what is uncovered; a word prompt, raw ink (vertices === samples), save
         stores the strokes as written and scores nothing, the next prompt opens,
         the export downloads with the schema and one path vertex per sample
     P15 a full L4 drill (x): vertices === samples, the diagonals note, the
         split slant reading in force, L3's last drill leads to L4
     P16 a full L5 drill (j): vertices === samples (dots included), baseline
         n/a with its reason on the page, the descender note, L4 leads to L5
     P26 the reference (/hand#/variants) lists the earlier sets and reads the confusable
         pairs from the stored specimens (rn/m distinct, cl/d asks for both)
     P25 offline: with every request off this origin refused, the page loads,
         both typefaces load from the repository (Fraunces 500, IBM Plex
         Mono 400 and 500), a drill scores and saves, and not one request
         left the origin
     P27 seen on a phone (390 px): every progress chart (measurements and
         scores) is drawn at scale 1
         (its labels at their own 11 px), and a lesson row's title keeps the
         row's width (the state goes under it)
     P24 the signature's limit is calibrated on the page: a fresh profile asks
         for ten with no limit; scoring them sets the limit at their median,
         said on the feedback and in settings; the next session is held to it;
         "calibrate again" clears it and the ask calibrates again
     P23 the data panel: export writes one v2 file with the attempts and the
         specimens; deleted and imported back, both stores hold them again,
         verbatim, and the status says so
     P22 the streak on the home page: today against the target, the streak
         (today not counted yet), the best; the target is the setting's
     P21 progress charts on the page: the raw measurements lead (above the
         scores, in their own unit, the target drawn, broken only where the way of
         measuring changed); one score chart per metric present, each
         scoring version its own line, a labelled break where v1 starts, the
         summary names the change; the lesson filter narrows the series
     P20 the L9 signature on the page: the ask names the time limit, only
         shape and duration are shown, the ink is raw; under a limit nothing
         meets, no score and the note says why
     P19 the L6 bake-off on the page: two candidates drilled, the lesson
         ranks them by shape scatter (the steadier first), names the untried,
         says it is not settled, and ignores an attempt from another scoring
         version; the candidate's feedback carries the same ranking
     P18 a full L8 drill (-ing): vertices === samples, six words, the width
         note, L7 leads to L8
     P28 the pressure flag and the measured rate on the page: a pen whose
         pressure varies writes a specimen flagged pressureSupported true and its
         export keeps the column (every value as stored); a pen whose pressure
         never varies writes an attempt flagged false; both record the sample
         rate, which matches the rate restated here from the stored timestamps
     P29 the Duo's screens, emulated: the canvas is the whole window under one
         short bar, or one side of the crease by the setting; upright is hinted
         at, never refused; a new screen (another size or DPR, as unfolding is)
         asks to be calibrated, one tap writes anyway and is told; each screen
         keeps its own calibration; the outer screen is labelled, never refused
     P35 the Duo as Safari presents it — the reported screen stays the outer
         one, visualViewport is stale and NO event is sent: folded, inner
         upright, inner sideways and every transition between them, the canvas
         that takes the pen and the ruled area drawn are one rectangle inside
         the window, the panel and rows are that layout's own, the hint shows
         only upright, and the pen writes in the far corners; a fold mid-stroke;
         a lift never delivered; and whose millimetre every specimen and attempt
         was written at (measured, borrowed)
     P30 the two modes, emulated fold and unfold: a fold mid-stroke ends the
         open stroke at its last real sample (nothing after, nothing at the
         cancel's place); folded, the drill pauses with its strokes kept and
         the phone-mode pages (today's lesson told not linked, the unfinished
         drill, the streak, the capture queue, progress) offer no writing;
         unfolded, the drill resumes with every stroke, drawn vertex for sample;
         a reload (unfolded, or folded and then unfolded) brings the strokes back
         sample for sample; a pointercancel adds no sample; the x-height stays
         the setting × px per mm on the half-screen panel and a short panel is
         reported with its numbers, never shrunk to; scoring ends the draft;
         folded, the feedback view waits for the inner screen
     P31 /hand#/diag (emulated Duo, a stacked fold injected): the scribble box
         is the real capture and its own RAW verdict (samples stored, vertices
         drawn, every vertex a sample, no curve) agrees with what the gate counts
         on that canvas; the pen rows (types, pressure verdict, tilt, the rate
         restated from the stored timestamps), the screen rows (DPR, visual
         viewport, insets, orientation, key), the fold (its position, measured
         or assumed, canvas and band) and the panel (px per mm, mm, rows,
         the target) are on the page; copy report carries all of it; a screen
         can be marked outer and the mark cleared
     P32 the catalogue (/hand#/catalogue) on seeded attempts: the records,
         days and letters read; one card per letter with its overlay drawn,
         its n, its form verdict and its readiness; the copied report is the
         Node tool's report on the same data, word for word; nothing scrolls
         sideways at 390 px; no page errors
     P37 the prompt and the fold (docs/hand-screen-prompt-and-fold-plan.md): an
         unmeasured screen asks again at the next sitting; the line she drags is
         stored for this screen, used by the layout, said wherever the fold is
         reported and stamped on the capture; assumed until then; none outside
     P33 the target hand (docs/hand-target-hand.md): an unfinished isolated form
         still opens, labelled "lowercase a — form 1 of 2" with the letter alone, and
         is saved; with nothing unfinished it cannot be asked for; the chooser shows
         each form with the words it came from, that letter picked out, beside its
         isolated ink and the regularised median, nothing picked until she picks; a
         pick lands in settings and in the downloaded spec; nothing scrolls sideways
     P34 navigation, at the Duo's inner screen sideways and outer screen upright:
         home's first screen is today's practice with a 44 px start button; the
         rest in four labelled groups; every route reachable by visible links;
         from every route the up link leads home; the in-app back and the browser
         back agree; scoring replaces the drill, so back from a review is the
         lesson; the chooser says where it stands, one tap to the next undecided
         letter, and opened bare resumes there
     P17 L7's pairs on the page: an rn drill then an m drill; m's review reads
         itself against the rn (distinct); an rn drill written as m reads as the
         same shape, said plainly
     S49 / P49 the page (hand-page.js): every word's baseline, every gap and every
         line of a page written by the fixture, whose own record is the truth; the
         target is where lines touch and never moves with her record; a session on
         the page, kept apart from the attempts, the specimens and the settings

   --negative-control re-serves broken copies of hand-ink.js (smoothing,
   simplification, dropped coalesced samples, pressure width, touch accepted) and
   requires each to fail the check that names it; and broken copies of
   hand-score.js (the branch read at its far point, directions compared by
   compass bin, the stem's slant ignored, the turn ignored, the turn read on
   the whole stroke, the bowl measured over the whole letter, a scoring change
   with no version bump) against part one, broken copies of hand-store.js (a
   best across versions) against S7, and broken copies of hand.js (an attempt
   left unstamped, a trend across versions) against P13; broken copies of
   hand-capture.js (the SVG path thinned, strokes reordered by position,
   pressure and tilt dropped) against S8, and a capture that scores (hand.js)
   against P14.

   --pin writes this version's missing pins into hand-scoring-pins.js. It never
   overwrites a pin: a change to pinned numbers is a SCORING_VERSION bump. */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { findChromium } from './chromium-harness.mjs';
import { contextClasses } from '../hand-context.js';
import { writePage, writeJoined, write, surfaceFor, LESSON_MODELS, MODELS, modelsFor, DRILL_OPTS, rng } from './hand-fixtures.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const NEG = args.includes('--negative-control');
const NO_BROWSER = args.includes('--no-browser');
/* --mutant=a,b: run only these mutants (score or page) under --negative-control,
   reported as a subset; anchors are still checked for every mutant first. */
const MUTANT_ONLY = (args.find((a) => a.startsWith('--mutant=')) || '').slice(9).split(',').filter(Boolean);
const mutantWanted = (m) => !MUTANT_ONLY.length || MUTANT_ONLY.includes(m.id);
// --shard=k/n: run the k-th of n slices of each mutant list (by index), so CI can run the control as a matrix.
// Every page mutant's anchor is still checked in every shard; each shard checks its own score mutants' anchors.
const SHARD = (() => {
  const a = args.find((x) => x.startsWith('--shard='));
  if (!a) return null;
  const m = /^--shard=(\d+)\/(\d+)$/.exec(a);
  const k = m ? +m[1] : 0, n = m ? +m[2] : 0;
  if (!m || n < 1 || k < 1 || k > n) { console.error('--shard=k/n with 1 <= k <= n'); process.exit(2); }
  return { k, n };
})();
const inShard = (i) => !SHARD || i % SHARD.n === SHARD.k - 1;
/* --checks=P24,P19: run only these page families (part two), for iteration, after part one; with S36…S41 named, those Node parts alone instead of part one. */
const CHECK_ONLY = (args.find((a) => a.startsWith('--checks=')) || '').slice(9).split(',').filter(Boolean);
const PIN = args.includes('--pin');
const PINS_FILE = path.join(REPO, 'hand-scoring-pins.js');

let failures = 0, passes = 0;
const results = [];
function check(id, ok, detail = '') {
  results.push({ id, ok, detail });
  if (ok) passes++; else failures++;
  if (!QUIET) console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}${detail ? ' — ' + detail : ''}`);
}
let QUIET = false;

/* ------------------------------------------------------------- part 1 */
const here = (f) => pathToFileURL(path.join(REPO, f)).href;
/* The isolation checks distort ONE quantity and ask that its metric falls under 90 while the rest
   stay at 92 or more. Their sizes were chosen against v2's "good" values (slant sd 4° against 3°,
   height 10% against 0.06, baseline 0.1 xh against 0.06, advance 0.15 xh against 0.12), so they are
   kept in THOSE units: under v3, whose "good" values are Eva's own medians, each distortion is scaled
   by GOOD now ÷ GOOD in v2, and the check's name says the size it actually wrote. */
let GV = null;
const GKEYS = { slantSd: 'slant', heightSd: 'xheight', baselineSd: 'baseline', advanceSd: 'spacing', shapeSd: 'shape' };
const r3 = (x) => +x.toPrecision(3);
function gscale(o) {
  if (!GV || !o) return o;
  const out = { ...o };
  for (const [k, m] of Object.entries(GKEYS)) if (typeof out[k] === 'number') out[k] = r3(out[k] * GV[m]);
  return out;
}
function gname(n) {
  if (!GV) return n;
  return n.replace(/slant sd ([\d.]+)°/, (_, x) => `slant sd ${r3(x * GV.slant)}°`)
    .replace(/height sd ([\d.]+)%/, (_, x) => `height sd ${r3(x * GV.xheight)}%`)
    .replace(/baseline sd ([\d.]+) xh/, (_, x) => `baseline sd ${r3(x * GV.baseline)} xh`)
    .replace(/(advance|spacing) sd ([\d.]+) xh/, (_, w, x) => `${w} sd ${r3(x * GV.spacing)} xh`);
}

/* A part that THROWS under a mutant is a failed check named after it, not the end of the sweep: a severe
   mutant (a line pooled into one letter) breaks the catalogue part's premises before its own claims run.
   A claimed check after the throw is then honestly MISSED. */
async function guarded(tag, fn) {
  try { await fn(); } catch (e) { check(`${tag} part threw: ${String(e && e.message).slice(0, 120)}`, false); }
}
async function partOne(scoreUrl = here('hand-score.js'), only = null, storeUrl = here('hand-store.js'), captureUrl = here('hand-capture.js'), progressUrl = here('hand-progress.js'), lessonsUrl = here('hand-lessons.js'), rescoreUrl = here('hand-rescore.js'), deviceUrl = here('hand-device.js'), catalogueUrl = here('hand-catalogue.js')) {
  const S = await import(scoreUrl || here('hand-score.js'));
  GV = S.GOOD_V2 ? Object.fromEntries(Object.keys(S.GOOD_V2).map((k) => [k, S.GOOD[k] / S.GOOD_V2[k]])) : null;
  const CAT = await import(catalogueUrl || here('hand-catalogue.js'));
  const L = await import(lessonsUrl);
  const ST = await import(storeUrl || here('hand-store.js'));
  const C = await import(captureUrl || here('hand-capture.js'));
  const PG = await import(progressUrl || here('hand-progress.js'));
  const RS = await import(rescoreUrl || here('hand-rescore.js'));
  const D = await import(deviceUrl || here('hand-device.js'));
  const I = await import(here('hand-ink.js'));
  if (only) {
    // a mutant is judged by the checks it names, so only the parts that hold those run (one id a line: a part's own, then any other it holds)
    const parts = [
      [['S5'], () => partFive(S, L)], [['S6'], () => partSix(S, L)], [['S7', 'S28'], () => partSeven(S, L, ST)], [['S8'], () => partEight(C)], [['S9'], () => partNine(S, L)], [['S10'], () => partTen(S, L)],
      [['S11'], () => partEleven(S, L)], [['S12'], () => partTwelve(S, L)], [['S13'], () => partThirteen(S, L)], [['S14'], () => partFourteen(S, L)], [['S15', 'S28'], () => partFifteen(PG)], [['S16'], () => partSixteen(PG)],
      [['S17'], () => partSeventeen(ST)], [['S18'], () => partEighteen(S, L, scoreUrl)], [['S19'], () => partNineteen(S, L, RS, PG)], [['S20'], () => partTwenty(S, L, RS)], [['S21'], () => partTwentyOne(S, L, RS)],
      [['S22'], () => partTwentyTwo(C)], [['S23'], () => partTwentyThree(PG)], [['S24'], () => partTwentyFour(S, L, D, only)], [['S25'], () => partTwentyFive(D)], [['S35'], () => partThirtyFive(D, C)], [['S26'], () => partTwentySix(D, I)],
      [['S27'], () => guarded('S27', () => partTwentySeven(CAT, S))], [['S29'], () => guarded('S29', () => partTwentyNine(CAT, S))], [['S30', 'S31', 'S32'], () => guarded('S30', () => partThirty(CAT, C))], [['S33'], () => guarded('S33', () => partThirtyThree(CAT))], [['S34'], () => guarded('S34', () => partThirtyFour())],
      ...Object.keys(LATE).map((id) => [[id], () => guarded(id, () => LATE[id](C))]),
    ];
    const named = new Set(only.map((b) => b.split(' ')[0])), held = new Set(parts.flatMap(([ids]) => ids));
    for (const id of named) if (!held.has(id)) throw new Error(`no part holds ${id}`);
    for (const [ids, run] of parts) if (ids.some((id) => named.has(id))) await run();
    return;
  }
  const surf = surfaceFor(3, 21);
  const sc = (text, reps, opts, kind) => S.scoreAttempt(write(text, reps, surf, opts), surf, { kind: kind || (text.length > 1 ? 'word' : 'letter'), text: opts.label || text });
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));

  for (const L of ['i', 'l', 't']) {
    const r = sc(L, 8, {});
    const ms = all(r);
    check(`S0 ${L}: a perfect set scores 100 on every metric that applies`, r.headline === 100 && Object.values(ms).every((v) => v === null || v === 100), JSON.stringify(ms));
    check(`S0 ${L}: spacing does not apply to a single letter`, ms.spacing === null);
  }
  const t = sc('tilt', 6, { perRow: 3 });
  check('S0 tilt: a perfect word set scores 100, spacing included', t.headline === 100 && t.metrics.spacing.score === 100, JSON.stringify(all(t)));

  const isolate = (name, text, opts, key, others = 92) => {
    name = gname(name); opts = gscale(opts);
    const r = sc(text, 8, opts);
    const ms = all(r);
    const rest = Object.entries(ms).filter(([k, v]) => k !== key && v !== null);
    check(`S1 ${name}: moves ${key} (${ms[key]}) and leaves the rest ≥ ${others}`, ms[key] != null && ms[key] < 90 && rest.every(([, v]) => v >= others), JSON.stringify(ms));
  };
  isolate('slant sd 4°', 'l', { slantSd: 4 }, 'slant');
  isolate('height sd 10%', 'i', { heightSd: 0.1 }, 'xheight');
  isolate('baseline sd 0.1 xh', 'l', { baselineSd: 0.1 }, 'baseline');
  {
    const r = S.scoreAttempt(write('tilt', 6, surf, gscale({ perRow: 3, advanceSd: 0.15 })), surf, { kind: 'word', text: 'tilt', reps: 6 });
    const ms = all(r);
    check(`${gname('S1 spacing sd 0.15 xh')}: moves spacing (${ms.spacing}); slant, height, baseline, construction untouched`, ms.spacing < 85 && ['slant', 'xheight', 'baseline', 'construction'].every((k) => ms[k] === 100), JSON.stringify(ms));
  }
  {
    const r = sc('t', 8, { construction: ['t', 't', 't1', 't', 't1', 't', 't', 't'] });
    check(`S1 t built in one stroke twice of eight: construction < 100 and flagged`, r.metrics.construction.score < 100 && /2 of 8 in 1 stroke|6 of 8 in 2 strokes/.test(r.metrics.construction.detail), r.metrics.construction.detail);
    check('S1 the construction note says one stroke vs two', r.notes.some((n) => /1 stroke/.test(n) && /2 strokes/.test(n)), r.notes.join(' | '));
  }
  {
    const a = sc('n', 8, { shapeSd: 0.02 }).metrics.shape.value;
    const b = sc('n', 8, { shapeSd: 0.06 }).metrics.shape.value;
    const c = sc('n', 8, { shapeSd: 0.12 }).metrics.shape.value;
    check('S1 shape scatter rises with shape noise (n: 0.02 → 0.06 → 0.12 xh)', a < b && b < c, `${a.toFixed(4)} < ${b.toFixed(4)} < ${c.toFixed(4)}`);
    const r = sc('n', 8, { shapeSd: 0.06, seed: 3 });
    check('S1 shape noise leaves construction at 100', r.metrics.construction.score === 100);
  }
  {
    const hs = [0, 0.01, 0.02, 0.04, 0.08].map((w) => sc('i', 8, { wobble: w, seed: 11 }).headline);
    check('S2 the headline never rises as wobble rises', hs.every((h, i) => i === 0 || h <= hs[i - 1]), hs.join(' ≥ '));
  }
  {
    const seg = S.segment(write('l', 10, surf, { perRow: 4 }), surf, { kind: 'letter', text: 'l' });
    check('S3 ten l across three rows → ten repetitions', seg.reps.length === 10, String(seg.reps.length));
    const seg2 = S.segment(write('tilt', 6, surf, { perRow: 3 }), surf, { kind: 'word', text: 'tilt' });
    check('S3 six tilt over two rows → six words of four letters', seg2.reps.length === 6 && seg2.reps.every((r) => r.letters.length === 4), seg2.reps.map((r) => r.letters.length).join(','));
    const seg3 = S.segment(write('i', 5, surf, {}), surf, { kind: 'letter', text: 'i' });
    check('S3 an i and its dot are one repetition', seg3.reps.length === 5 && seg3.reps.every((r) => r.strokes.length === 2));
    const r = S.scoreAttempt(write('llllll', 4, surf, { perRow: 2, advance: 0.5 }), surf, { kind: 'rhythm', text: 'llllll' });
    check('S3 a rhythm drill compares letters (24 units) and spaces within rows', r.units.length === 24 && r.metrics.spacing.score === 100, `${r.units.length} units`);
  }
  {
    const r = sc('l', 8, { wobble: 0.02 });
    const unit = r.units[0];
    const frame = r.overlay.frames[0];
    check('S3 the overlay keeps every raw sample (no resampling of the ink)', frame.reduce((n, s) => n + s.pts.length, 0) === unit.strokes.reduce((n, s) => n + s.uv.length, 0));
    check('S3 a median is drawn when the set shares one construction', Array.isArray(r.overlay.median) && r.overlay.median.length === 1);
  }

  await partFive(S, L);
  await partSix(S, L);
  await partSeven(S, L, ST);
  partEight(C);
  partNine(S, L);
  partTen(S, L);
  partEleven(S, L);
  partTwelve(S, L);
  partThirteen(S, L);
  partFourteen(S, L);
  partFifteen(PG);
  partSixteen(PG);
  await partSeventeen(ST);
  partEighteen(S, L, scoreUrl);
  partNineteen(S, L, RS, PG);
  partTwenty(S, L, RS);
  partTwentyOne(S, L, RS);
  partTwentyTwo(C);
  partTwentyThree(PG);
  partTwentyFour(S, L, D);
  partTwentyFive(D); partThirtyFive(D, C);
  partTwentySix(D, I);
  partTwentySeven(CAT, S);
  await partTwentyNine(CAT, S);
  await partThirty(CAT, C);
  await partThirtyThree(CAT);
  await partThirtyFour();
  await partThirtySix(C);
  await partThirtySeven();
  await partThirtyEight();
  await partThirtyNine();
  await partFortyOne();
  await partFortyTwo();
  await partFortyThree();
  await partFortyFour();
  await partFortyFive();
  await partFortySix();
  await partFortySeven();
  await partFortyEight();
  await partFortyNine();
  await partFifty();
  await partFiftyOne();
  await partFiftyTwo();
  await partFiftyThree();
  await partFiftyFour();

  // S4: source discipline
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const f of ['hand-ink.js', 'hand.js', 'hand-page-view.js']) {
    const src = strip(fs.readFileSync(path.join(REPO, f), 'utf8'));
    const bad = ['quadraticCurveTo', 'bezierCurveTo', 'arcTo', '.arc(', '.ellipse(', 'getPredictedEvents', 'Path2D'].filter((w) => src.includes(w));
    check(`S4 ${f} never draws a curve or uses predicted points`, bad.length === 0, bad.join(', '));
  }
  {
    const src = strip(fs.readFileSync(path.join(REPO, 'hand-ink.js'), 'utf8'));
    check('S4 hand-ink.js line width never reads pressure', !/lineWidth\s*=\s*[^;]*pressure/.test(src) && !/pressure[^;\n]*lineWidth/.test(src));
    check('S4 hand-ink.js reads getCoalescedEvents', src.includes('getCoalescedEvents()'));
  }
}


/* S5: L2, the branching family. */
async function partFive(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L2');
  check('S5 L2 is playable', lesson && lesson.ready === true);
  for (const d of lesson.drills) {
    const opts = d.kind === 'letter' ? { perRow: 4 } : { perRow: d.kind === 'rhythm' ? 2 : 3, fit: 0.3 };
    const r = S.scoreAttempt(write(d.text, d.reps, surf, opts), surf, { kind: d.kind, text: d.text });
    const ms = all(r);
    const want = d.kind === 'rhythm' ? d.reps * d.text.length : d.reps;
    check(`S5 L2/${d.id} (${d.text}): a perfect set scores 100 on every metric that applies, ${want} units`,
      r.headline === 100 && r.units.length === want && Object.values(ms).every((v) => v === null || v === 100), `${r.units.length} units ${JSON.stringify(ms)}`);
  }
  const sc = (text, opts) => S.scoreAttempt(write(text, 8, surf, { perRow: 4, ...opts }), surf, { kind: 'letter', text });
  const isolate = (name, text, opts, key) => {
    name = gname(name); opts = gscale(opts);
    const ms = all(sc(text, opts));
    const rest = Object.entries(ms).filter(([k, v]) => k !== key && k !== 'shape' && v !== null);
    check(`S5 ${name}: moves ${key} (${ms[key]}); the rest stay ≥ 92`, ms[key] != null && ms[key] < 90 && rest.every(([, v]) => v >= 92), JSON.stringify(ms));
  };
  isolate('m slant sd 4°', 'm', { slantSd: 4 }, 'slant');
  isolate('h slant sd 4°', 'h', { slantSd: 4 }, 'slant');
  isolate('p baseline sd 0.1 xh (the bowl sits, the descender hangs)', 'p', { baselineSd: 0.1 }, 'baseline');
  isolate('n height sd 10%', 'n', { heightSd: 0.1 }, 'xheight');
  {
    const r = sc('p', {});
    check('S5 p: the body is measured, not the descender (body 1.00 xh)', /body height/.test(r.heightKind) && Math.abs(r.heights[0].body - 1) < 0.02 && Math.abs(r.heights[0].bottom) < 0.02, `${r.heightKind} ${r.heights[0].body} @ ${r.heights[0].bottom}`);
    const b = sc('b', {});
    check('S5 b: an ascender letter is held to its full height', /full height/.test(b.heightKind));
  }
  // the branch
  {
    const reads = ['n', 'm', 'h', 'r', 'b', 'p'].map((c) => [c, sc(c, {}).branch]);
    check('S5 every branching letter reads one branch per repetition, at the model\'s 0.70 (within 0.08)',
      reads.every(([, b]) => b && b.units === 8 && b.sd < 1e-6 && Math.abs(b.mean - 0.7) < 0.08), reads.map(([c, b]) => `${c} ${b ? b.mean.toFixed(3) : '—'}`).join(', '));
    // a mutant may leave a branch unread: collect first, then judge (a null is a red, never a throw)
    const bm = (r) => (r.branch ? r.branch.mean : NaN);
    const up = bm(sc('n', {})), leanR = sc('n', { slantMean: 12 }), lean = bm(leanR);
    check('S5 a slanted stem is followed, not read as the branch (12° lean: one branch each, moved < 0.03)',
      leanR.branch && leanR.branch.units === 8 && Math.abs(up - lean) < 0.03, `${up.toFixed(3)} vs ${lean.toFixed(3)}`);
    const mixed = sc('n', { construction: ['n', 'nlo'] });
    check('S5 half the n branching low (0.45): the branch spread rises and the note says so',
      !!mixed.branch && mixed.branch.sd > 0.1 && mixed.branch.mean < up - 0.08 && mixed.notes.some((x) => /leaves the stem/.test(x)),
      mixed.branch ? `${mixed.branch.mean.toFixed(3)} ± ${mixed.branch.sd.toFixed(3)}` : 'no branch read');
    const l = sc('l', {});
    check('S5 a plain stem has no branch and no branch note', l.branch === null && !l.notes.some((x) => /stem at/.test(x)));
    const hymn = S.scoreAttempt(write('hymn', 6, surf, { perRow: 3, fit: 0.35 }), surf, { kind: 'word', text: 'hymn' });
    check('S5 hymn: three branches a word (h, m, n), none read in the y', hymn.branch && hymn.branch.heights.every((b) => b.length === 3), hymn.branch && hymn.branch.heights.map((b) => b.length).join(','));
  }
  // construction by angle
  {
    const h = sc('h', { slantSd: 4 });
    check('S5 a slant spread moves no h into another construction (direction compared by angle, not compass bin)', h.metrics.construction.score === 100, h.metrics.construction.detail);
    const lifted = sc('n', { construction: ['n', 'n', 'n2', 'n', 'n', 'n2', 'n', 'n'] });
    check('S5 n with the arch lifted twice of eight: construction flags 1 stroke vs 2', lifted.metrics.construction.score < 100 && /2 of 8 in 2 strokes/.test(lifted.metrics.construction.detail), lifted.metrics.construction.detail);
    const rev = sc('l', { construction: ['l', 'l', 'lup', 'l', 'l', 'l', 'l', 'l'] });
    check('S5 one l pulled UP instead of down: same count, direction flagged', rev.metrics.construction.score < 100 && /direction changed in 1 of 8/.test(rev.metrics.construction.detail), rev.metrics.construction.detail);
    check('S5 the median is drawn over the seven pulled the same way', rev.overlay.median && /median of 7/.test(rev.overlay.medianKind), rev.overlay.medianKind);
  }
}

/* S6: L3, the o-family. */
async function partSix(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L3');
  check('S6 L3 is playable', lesson && lesson.ready === true);
  for (const d of lesson.drills) {
    const opts = d.kind === 'letter' ? { perRow: 4 } : { perRow: d.kind === 'rhythm' ? 2 : 3, fit: 0.3 };
    const r = S.scoreAttempt(write(d.text, d.reps, surf, opts), surf, { kind: d.kind, text: d.text });
    const ms = all(r);
    const want = d.kind === 'rhythm' ? d.reps * d.text.length : d.reps;
    check(`S6 L3/${d.id} (${d.text}): a perfect set scores 100 on every metric that applies, ${want} units`,
      r.headline === 100 && r.units.length === want && Object.values(ms).every((v) => v === null || v === 100), `${r.units.length} units ${JSON.stringify(ms)}`);
  }
  const sc = (text, opts) => S.scoreAttempt(write(text, 8, surf, { perRow: 4, ...opts }), surf, { kind: 'letter', text });
  const isolate = (name, text, opts, key) => {
    name = gname(name); opts = gscale(opts);
    const ms = all(sc(text, opts));
    const rest = Object.entries(ms).filter(([k, v]) => k !== key && k !== 'shape' && v !== null);
    check(`S6 ${name}: moves ${key} (${ms[key]}); the rest stay ≥ 92`, ms[key] != null && ms[key] < 90 && rest.every(([, v]) => v >= 92), JSON.stringify(ms));
  };
  isolate('o slant sd 4°', 'o', { slantSd: 4 }, 'slant');
  isolate('a slant sd 4°', 'a', { slantSd: 4 }, 'slant');
  isolate('o height sd 10%', 'o', { heightSd: 0.1 }, 'xheight');
  isolate('g baseline sd 0.1 xh (the bowl sits, the tail hangs)', 'g', { baselineSd: 0.1 }, 'baseline');
  isolate('d baseline sd 0.1 xh', 'd', { baselineSd: 0.1 }, 'baseline');
  {
    const e = sc('e', {});
    check('S6 e sits on its bottom, not on its mid-height start (bottom 0, body 1.00 xh)',
      Math.abs(e.heights[0].bottom) < 0.02 && Math.abs(e.heights[0].body - 1) < 0.02, `bottom ${e.heights[0].bottom.toFixed(3)} body ${e.heights[0].body.toFixed(3)}`);
    const g = sc('g', {});
    check('S6 g: the body is measured, not the tail (body 1.00 xh)', /body height/.test(g.heightKind) && Math.abs(g.heights[0].body - 1) < 0.02, `${g.heightKind} ${g.heights[0].body}`);
  }
  // the bowl: collect, then judge (a mutant may leave a bowl unread; a null is a red, never a throw)
  {
    const reads = ['o', 'c', 'e', 'a', 'd', 'g', 'q'].map((c) => [c, sc(c, {}).bowl]);
    check('S6 every o-family letter reads one bowl per repetition, every one anticlockwise',
      reads.every(([, b]) => b && b.count === 8 && b.anti === 8 && b.clockwise === 0), reads.map(([c, b]) => `${c} ${b ? `${b.anti}↺ ${b.clockwise}↻` : '—'}`).join(', '));
    const o = sc('o', {}).bowl, g = sc('g', {}).bowl, q = sc('q', {}).bowl;
    check('S6 the bowl starts at about 1 o\'clock (the model starts at 60°, read 12:30 to 1:30) and reads 0.6 of its height wide',
      o && Math.abs(o.clock - 1) < 0.5 && Math.abs(o.width - 0.6) < 0.04, o ? `${o.clock.toFixed(2)} o'clock, ${o.width.toFixed(3)} wide` : 'no bowl');
    check('S6 a g\'s tail, hooking left past its bowl, is not counted in the width (g as wide as q)',
      g && q && Math.abs(g.width - q.width) < 0.01, g && q ? `g ${g.width.toFixed(3)}, q ${q.width.toFixed(3)}` : 'no bowl');
    const wide = sc('o', { construction: ['o', 'ow'] }).bowl;
    check('S6 half the o 30% wider: the width spread rises', wide && wide.widthSd > 0.08 && o && o.widthSd < 1e-6, wide ? `±${wide.widthSd.toFixed(3)}` : 'no bowl');
    const n = sc('n', {});
    check('S6 a branching letter has no bowl and no bowl note', n.bowl === null && !n.notes.some((x) => /bowl/.test(x)));
    const dog = S.scoreAttempt(write('dog', 6, surf, { perRow: 3, fit: 0.35 }), surf, { kind: 'word', text: 'dog' });
    check('S6 dog: three bowls a word, all anticlockwise', dog.bowl && dog.bowl.per.every((b) => b.length === 3) && dog.bowl.anti === 18, dog.bowl && dog.bowl.per.map((b) => b.length).join(','));
  }
  // construction carries the turn
  {
    const rev = sc('o', { construction: ['o', 'o', 'o', 'oc', 'o', 'o', 'o', 'o'] });
    check('S6 one o drawn clockwise: same count, direction flagged', rev.metrics.construction.score < 100 && /direction changed in 1 of 8/.test(rev.metrics.construction.detail), rev.metrics.construction.detail);
    check('S6 the bowl note says one went clockwise', rev.notes.some((x) => /anticlockwise in 7 of 8 and clockwise in 1/.test(x)), rev.notes.join(' | '));
    check('S6 the median is drawn over the seven turned the same way', rev.overlay.median && /median of 7/.test(rev.overlay.medianKind), rev.overlay.medianKind);
    const g = sc('g', { slantSd: 4 });
    check('S6 a slant spread moves no g into another construction', g.metrics.construction.score === 100, g.metrics.construction.detail);
    const l = sc('l', { wobble: 0.01, seed: 5 });
    check('S6 a plain stem carries no turn', l.construction.counts.every((c) => c.turns.every((t) => t === 0)), l.construction.modal);
  }
}

/* S7: the scoring version, and progress kept per version. */
const round = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6);
function pinRecords(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const out = {};
  for (const lesson of Lmod.LESSONS.filter((l) => l.ready)) {
    for (const d of lesson.drills) {
      const base = d.kind === 'letter' ? { perRow: 4 } : { perRow: d.kind === 'rhythm' ? 2 : 3, fit: 0.3 };
      const variants = { perfect: {}, noisy: { wobble: 0.01, slantSd: 2, heightSd: 0.05, baselineSd: 0.03, shapeSd: 0.02, seed: 13 } };
      for (const [vn, extra] of Object.entries(variants)) {
        const strokes = write(d.text, d.reps, surf, { ...base, ...(DRILL_OPTS[`${lesson.id}/${d.id}`] || {}), ...extra, models: modelsFor(lesson.id, d.id) });
        let n = 0, sum = 0;
        for (const st of strokes) for (const q of st.samples) { n++; sum += q[0] + q[1]; }
        const r = S.scoreAttempt(strokes, surf, d);
        out[`${lesson.id}/${d.id}/${vn}`] = {
          input: { samples: n, sum: Math.round(sum * 1000) / 1000 },
          headline: r.headline, units: r.units.length,
          metrics: Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, [m.score, round(m.value)]])),
          branch: r.branch ? round(r.branch.mean) : null,
          bowl: r.bowl ? round(r.bowl.width) : null,
        };
      }
    }
  }
  return out;
}
function close(a, b) { return a === b || (a != null && b != null && Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a))); }
async function partSeven(S, Lmod, ST) {
  const V = S.SCORING_VERSION;
  check('S7 SCORING_VERSION is a whole number from 1 up', Number.isInteger(V) && V >= 1, String(V));
  let pins = {};
  try { pins = (await import(pathToFileURL(PINS_FILE).href + `?t=${Date.now()}`)).PINS; } catch { /* none yet */ }
  const now = pinRecords(S, Lmod);
  const mine = (pins && pins[V]) || {};
  const unpinned = Object.keys(now).filter((k) => !mine[k]);
  check(`S7 every ready drill is pinned under scoring v${V} (${Object.keys(now).length} records)`, unpinned.length === 0,
    unpinned.length ? `unpinned: ${unpinned.slice(0, 6).join(', ')}${unpinned.length > 6 ? '…' : ''} — run node tools/verify-hand.mjs --pin` : '');
  const moved = [], fixtures = [];
  for (const [k, p] of Object.entries(mine)) {
    const c = now[k];
    if (!c) continue;   // a drill that is no longer ready keeps its pin as history
    if (c.input.samples !== p.input.samples || !close(c.input.sum, p.input.sum)) { fixtures.push(k); continue; }
    const same = c.headline === p.headline && c.units === p.units && close(c.branch, p.branch) && close(c.bowl, p.bowl) &&
      Object.keys(p.metrics).every((m) => c.metrics[m] && c.metrics[m][0] === p.metrics[m][0] && close(c.metrics[m][1], p.metrics[m][1]));
    if (!same) moved.push(`${k}: ${JSON.stringify(p.metrics)} → ${JSON.stringify(c.metrics)} (headline ${p.headline} → ${c.headline})`);
  }
  check('S7 the fixed writing the pins were taken on has not moved (a fixture change is not a scoring change)', fixtures.length === 0, fixtures.slice(0, 4).join(', '));
  check(`S7 every pinned drill scores exactly as pinned under v${V} — a scoring change needs a SCORING_VERSION bump`, moved.length === 0, moved.slice(0, 2).join(' | '));
  // v4 (Eva, Dec 16, second ruling): the targets are her best decile over her first 68 attempts, two figures;
  // v3's medians are kept as GOOD_V3; the weights did not move
  const RULED_V4 = { slant: 2.5, xheight: 0.12, baseline: 0.061, shape: 0.13, spacing: 0.025 };
  const RULED_V3 = { slant: 5.1, xheight: 0.15, baseline: 0.092, shape: 0.16, spacing: 0.14 };
  const RULED_W = { shape: 0.30, slant: 0.25, xheight: 0.15, baseline: 0.12, construction: 0.10, spacing: 0.08 };
  check('S7 scoring v4: every "good" is her ruled best decile (restated here), v3\'s medians are kept, and the weights are v2\'s',
    V >= 4 && Object.entries(RULED_V4).every(([k, v]) => S.GOOD[k] === v) && Object.keys(S.GOOD).length === 5 &&
    Object.entries(RULED_V3).every(([k, v]) => S.GOOD_V3 && S.GOOD_V3[k] === v) && Object.entries(RULED_W).every(([k, v]) => S.WEIGHTS[k] === v),
    JSON.stringify({ good: S.GOOD, v3: S.GOOD_V3, weights: S.WEIGHTS }));
  // READING: every version names its measurement definition; v2–v4 share one (restated: v3 and v4 moved targets only)
  const RO = S.READING_OF || {};
  check(`S7 every scoring version 0–${V} names the reading it measures with, v2 to v5 share one, and v6 (a sample counts once) starts another`,
    Array.from({ length: V + 1 }, (_, i) => i).every((i) => Number.isInteger(RO[i])) && RO[2] === RO[3] && RO[3] === RO[4] && RO[4] === RO[5] && RO[1] !== RO[2] && (V < 6 || RO[6] !== RO[5]) && S.READING_VERSION === RO[V],
    JSON.stringify(RO));
  // …and the pins say so: versions that share a reading return the same raw measurements on every pinned drill
  const diffs = []; let compared = 0;
  const pv = Object.keys(pins || {}).map(Number).sort((a, b) => a - b);
  for (let i = 0; i < pv.length; i++) for (let j = i + 1; j < pv.length; j++) {
    if (RO[pv[i]] == null || RO[pv[i]] !== RO[pv[j]]) continue;
    for (const [k, a] of Object.entries(pins[pv[i]])) {
      const b = pins[pv[j]][k];
      if (!b || a.input.samples !== b.input.samples || !close(a.input.sum, b.input.sum)) continue;
      compared += 1;
      const same = a.units === b.units && close(a.branch, b.branch) && close(a.bowl, b.bowl) && Object.keys(a.metrics).every((m) => b.metrics[m] && close(a.metrics[m][1], b.metrics[m][1]));
      if (!same) diffs.push(`v${pv[i]}→v${pv[j]} ${k}`);
    }
  }
  check(`S7 versions that share a reading measure identically on every pinned drill (${compared} pairs compared)`, compared >= 200 && diffs.length === 0, diffs.slice(0, 4).join(', '));
  // S28 (v5, Eva Dec 16): spacing is measured but not in the headline until 60 attempts over 3+ days.
  // Everything here is restated: the bar, the evidence behind spacing's target, the weights and the headline.
  const RULED_BAR = { attempts: 60, days: 3 };
  const RULED_EVIDENCE = { spacing: { attempts: 15, days: 1 } };
  const meets = (e) => e.attempts >= RULED_BAR.attempts && e.days >= RULED_BAR.days;
  check('S28 scoring v5 or later', V >= 5, String(V));
  check('S28 the threshold is the ruled one (60 attempts over 3 or more days, restated here)',
    S.CALIBRATION_MIN && S.CALIBRATION_MIN.attempts === RULED_BAR.attempts && S.CALIBRATION_MIN.days === RULED_BAR.days, JSON.stringify(S.CALIBRATION_MIN));
  check('S28 the evidence behind spacing\'s target is what it was cut from (15 attempts, one day); raising it is a deliberate version bump',
    S.HEADLINE_GATE && S.HEADLINE_GATE.spacing && S.HEADLINE_GATE.spacing.attempts === RULED_EVIDENCE.spacing.attempts && S.HEADLINE_GATE.spacing.days === RULED_EVIDENCE.spacing.days &&
    Object.keys(S.HEADLINE_GATE).join() === 'spacing', JSON.stringify(S.HEADLINE_GATE));
  const inHeadline = 'spacing' in (S.HEADLINE_WEIGHTS || {});
  check('S28 spacing is in the headline weights only if its evidence meets the bar (the implication, both directions)',
    inHeadline === meets(S.HEADLINE_GATE.spacing) && (!inHeadline || meets(S.HEADLINE_GATE.spacing)), `in ${inHeadline}, evidence ${JSON.stringify(S.HEADLINE_GATE.spacing)}`);
  const rest = Object.entries(RULED_W).filter(([k]) => k !== 'spacing'), restSum = rest.reduce((a, [, w]) => a + w, 0);
  check('S28 the other five are reweighted proportionally (each is its v2 weight over their sum)',
    Object.keys(S.HEADLINE_WEIGHTS).length === 5 && rest.every(([k, w]) => Math.abs(S.HEADLINE_WEIGHTS[k] - w / restSum) < 1e-12) && Math.abs(Object.values(S.HEADLINE_WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-12, JSON.stringify(S.HEADLINE_WEIGHTS));
  // the headline of every pinned (non-signature) drill is the five metrics' mean, restated from the metric scores the engine returned
  const headOf = (m, withSpacing) => { let w = 0, t = 0; for (const [k, wt] of Object.entries(RULED_W)) { if (k === 'spacing' && !withSpacing) continue; const sc = m[k] && m[k][0]; if (sc == null) continue; w += wt; t += wt * sc; } return w > 0 ? Math.round(t / w) : null; };
  const recs = Object.entries(now).filter(([, c]) => c.metrics.construction);
  const wrongHead = recs.filter(([, c]) => c.headline !== headOf(c.metrics, false));
  const measured = recs.filter(([, c]) => c.metrics.spacing && c.metrics.spacing[0] != null);
  const wouldMove = measured.filter(([, c]) => headOf(c.metrics, true) !== headOf(c.metrics, false));
  check(`S28 the headline is the other five metrics, renormalised, on every pinned drill (${recs.length} drills)`, recs.length >= 100 && wrongHead.length === 0, wrongHead.slice(0, 3).map(([k, c]) => `${k} ${c.headline} vs ${headOf(c.metrics, false)}`).join(' | '));
  check(`S28 spacing is still measured and scored where it applies (${measured.length} drills), and including it would have moved the headline on ${wouldMove.length} of them, so the check is not vacuous`,
    measured.length >= 10 && wouldMove.length >= 3, `${measured.length} measured, ${wouldMove.length} would move`);
  // progress, kept per version
  const mk = (id, v, h, at) => ({ id, drillKey: 'L1/l', createdAt: at, scores: { headline: h, metrics: {} }, ...(v == null ? {} : { scoringVersion: v }) });
  const p = ST.rebuildProgress([mk('a', null, 99, 1), mk('b', 1, 71, 2), mk('c', 1, 80, 3), mk('d', 0, 95, 4)], 1);
  const d = p.drills['L1/l'];
  check('S7 an unstamped attempt counts as scoring version 0', ST.versionOf({}) === 0 && d.byVersion[0] && d.byVersion[0].attempts === 2);
  check('S7 this version\'s best never includes another version\'s attempt (best 80 of v1, not 99 of v0)',
    d.best === 80 && d.attempts === 2 && d.byVersion[1].best === 80 && d.byVersion[0].best === 99, JSON.stringify({ best: d.best, attempts: d.attempts }));
  check('S7 the other version is named, not merged (earlier: v0, 2 attempts, best 99)',
    d.earlier.length === 1 && d.earlier[0].version === 0 && d.earlier[0].attempts === 2 && d.earlier[0].best === 99, JSON.stringify(d.earlier));
  check('S7 the summary carries its own shape and the version it was built for', p.schema === ST.PROGRESS_SCHEMA && p.version === 1 && ST.progressIsCurrent(p) && !ST.progressIsCurrent({ drills: {} }));
}

/* S18: ONE READING PER METRIC (Eva, Dec 4). Under scoring v1 L1–L3 read
   slant, the baseline and word segmentation by a different code path from
   L4–L8 (lesson options), and the signature had its own copy of the shape
   loop. This part fails if either kind of split comes back:
     a  hand-score.js reads no drill field outside DRILL_FIELDS_READ (content
        and the signature's mode/limit), and never indexes a drill by name;
     b  no lesson carries an option (its keys are the curriculum's own), no
        drill a field outside the curriculum's;
     c  every metric every ready drill returns IS its reader's answer on the
        same context (a second path, however close, fails);
     d  every ready drill scores the same with its non-content fields dropped
        (a field read by an alias the static scan cannot see). */
const LESSON_KEYS = ['id', 'title', 'family', 'ready', 'drills', 'bakeoff', 'scoring'];
const DRILL_KEYS = ['id', 'kind', 'text', 'reps', 'note', 'variant', 'pair', 'scoring'];
function partEighteen(S, Lmod, scoreUrl) {
  const src = fs.readFileSync(fileURLToPath(scoreUrl), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const read = [...new Set([...src.matchAll(/\bdrill\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1]))];
  const outside = read.filter((f) => !S.DRILL_FIELDS_READ.includes(f));
  check('S18 the scoring engine reads no drill field but the content list (text, kind, reps; the signature\'s scoring and timeLimitMs)',
    outside.length === 0 && !/\bdrill\s*\[/.test(src), outside.length ? `reads ${outside.join(', ')}` : `reads ${read.join(', ')}`);
  const optioned = Lmod.LESSONS.flatMap((l) => Object.keys(l).filter((k) => !LESSON_KEYS.includes(k)).map((k) => `${l.id}.${k}`));
  const odd = Lmod.LESSONS.flatMap((l) => l.drills.flatMap((d) => Object.keys(d).filter((k) => !DRILL_KEYS.includes(k)).map((k) => `${l.id}/${d.id}.${k}`)));
  check('S18 no lesson carries a reading option and no drill a field outside the curriculum\'s', optioned.length === 0 && odd.length === 0, [...optioned, ...odd].slice(0, 6).join(', '));
  const surf = surfaceFor(3, 21);
  const notReader = [], moved = [], metricNames = new Set();
  const same = (a, b) => Object.is(a.value, b.value) && Object.is(a.score, b.score);
  for (const lesson of Lmod.LESSONS.filter((l) => l.ready)) {
    for (const d of lesson.drills) {
      const base = d.kind === 'letter' ? { perRow: 4 } : { perRow: d.kind === 'rhythm' ? 2 : 3, fit: 0.3 };
      for (const extra of [{}, { wobble: 0.01, slantSd: 2, heightSd: 0.05, baselineSd: 0.03, shapeSd: 0.02, seed: 13 }]) {
        const strokes = write(d.text, d.reps, surf, { ...base, ...(DRILL_OPTS[`${lesson.id}/${d.id}`] || {}), ...extra, models: modelsFor(lesson.id, d.id) });
        const r = S.scoreAttempt(strokes, surf, d);
        if (r.ctx) {
          for (const [k, m] of Object.entries(r.metrics)) {
            metricNames.add(k);
            const reader = S.READERS[k];
            if (!reader) { notReader.push(`${lesson.id}/${d.id} ${k}: no reader`); continue; }
            const again = reader({ ...r.ctx, notes: null }).metric;
            if (!same(m, again)) notReader.push(`${lesson.id}/${d.id} ${k}: scored ${m.value} (${m.score}), reader ${again.value} (${again.score})`);
          }
        }
        const content = Object.fromEntries(S.DRILL_FIELDS_READ.filter((f) => d[f] !== undefined).map((f) => [f, d[f]]));
        const r2 = S.scoreAttempt(strokes, surf, content);
        const diff = Object.keys(r.metrics).filter((k) => !r2.metrics[k] || !same(r.metrics[k], r2.metrics[k]));
        if (diff.length || r.headline !== r2.headline) moved.push(`${lesson.id}/${d.id}: ${diff.join(', ') || 'headline'}`);
      }
    }
  }
  check(`S18 every metric is its reader's answer on the same context, on every ready drill written perfectly and with noise (${[...metricNames].join(', ')})`,
    notReader.length === 0 && [...metricNames].every((k) => S.READERS[k]), notReader.slice(0, 3).join(' | '));
  check('S18 a drill scores the same with every field but its content dropped (no reading option by any route)', moved.length === 0, moved.slice(0, 4).join(', '));
}

/* S19: the rescore event (Eva, Dec 4) and its seam on the charts. */
function partNineteen(S, Lmod, RS, PG) {
  const surf = surfaceFor(3, 21);
  const V = S.SCORING_VERSION;
  const strokes = write('n', 8, surf, { perRow: 4, wobble: 0.01, slantSd: 2, seed: 5 });
  const base = { id: 'r1', drillKey: 'L2/n', lessonId: 'L2', drillId: 'n', text: 'n', kind: 'letter', createdAt: 1764000000000, strokes,
    surface: { xh: surf.xh, baselines: surf.baselines }, scoringVersion: V - 1, scores: { headline: 12, units: 8, metrics: {} } };
  const fresh = RS.scoresOf(S.scoreAttempt(strokes, surf, Lmod.findDrill('L2', 'n')));
  let r = null, err = null;
  try { r = RS.rescoreAttempt(base, { now: 5 }); } catch (e) { err = e; }
  check(`S19 an attempt under v${V - 1} is rescored under v${V}: its scores are the engine's on its own raw samples`,
    !!r && r.scoringVersion === V && JSON.stringify(r.scores) === JSON.stringify(fresh), err ? err.message : JSON.stringify(r && r.scores.headline));
  check('S19 the first record is kept on it (rescored: from, when, the scores it was recorded with)',
    !!r && Array.isArray(r.rescored) && r.rescored.length === 1 && r.rescored[0].from === V - 1 && r.rescored[0].at === 5 && r.rescored[0].scores.headline === 12, JSON.stringify(r && r.rescored));
  const unstamped = { ...base, id: 'r0' }; delete unstamped.scoringVersion;
  const empty = { ...base, id: 'r2', strokes: [] }, lost = { ...base, id: 'r3', lessonId: 'L99', drillId: 'zz', drillKey: 'L99/zz', text: undefined };
  let all = null;
  try { all = RS.rescoreAll([unstamped, empty, lost, r]); } catch (e) { err = e; }
  check('S19 the event reaches every older attempt it can (an unstamped one too), once: a rescored attempt is not rescored again',
    !!all && all.changed.length === 1 && all.changed[0].id === 'r0' && all.changed[0].rescored?.[0]?.from === 0 && all.attempts[3] === r, all ? all.changed.map((a) => a.id).join(',') : String(err));
  check('S19 an attempt with nothing to rescore from (no strokes, an unknown drill) is left as it was, under its own version',
    !!all && all.attempts[1] === empty && all.attempts[2] === lost && !RS.needsRescore(empty) && !RS.needsRescore(lost));
  // a signature keeps the limit it was written against
  const sigDrill = Lmod.findDrill('L9', 'sig');
  const sigStrokes = write(sigDrill.text, 8, surf, { perRow: 3, ...DRILL_OPTS['L9/sig'], msSlow: { 1: 5, 4: 5, 6: 5 } });
  const sig = { ...base, id: 's1', drillKey: 'L9/sig', lessonId: 'L9', drillId: 'sig', text: 'signature', strokes: sigStrokes, timeLimitMs: 3000 };
  let rs = null;
  try { rs = RS.rescoreAttempt(sig, { fallbackLimitMs: 60000 }); } catch (e) { err = e; }
  const want = RS.scoresOf(S.scoreAttempt(sigStrokes, surf, { ...sigDrill, timeLimitMs: 3000 }));
  check('S19 a signature is rescored under the limit it was written against (3 s: five of eight count; not the page\'s current 60 s)', !!rs && want.headline != null && want.units === 5 && JSON.stringify(rs.scores) === JSON.stringify(want), rs ? `${rs.scores.headline} vs ${want.headline}` : String(err));
  // the seam on the charts
  const wk = (d) => new Date(2026, 10, d, 12).getTime();
  const list = [
    { id: 'a', drillKey: 'L2/n', createdAt: wk(24), scoringVersion: V, rescored: [{ from: V - 1, at: 9, scores: {} }], scores: { headline: 70, metrics: {} } },
    { id: 'b', drillKey: 'L2/n', createdAt: wk(25), scoringVersion: V, rescored: [{ from: V - 1, at: 9, scores: {} }], scores: { headline: 74, metrics: {} } },
    { id: 'c', drillKey: 'L2/n', createdAt: wk(25 + 14), scoringVersion: V, scores: { headline: 80, metrics: {} } },
  ];
  const ser = PG.weeklySeries(list);
  const svg = PG.chartSvg(ser, 'headline', { current: V });
  check(`S19 the series names the seam: 2 first recorded under v${V - 1}, rescored as v${V}, up to the week of 2026-11-23`,
    ser.seams.length === 1 && ser.seams[0].from === V - 1 && ser.seams[0].to === V && ser.seams[0].n === 2 && ser.seams[0].week === '2026-11-23', JSON.stringify(ser.seams));
  check('S19 the chart draws the seam, labelled, on one unbroken line (one ruler: no version break)',
    svg.includes(`data-seam="${V - 1}-${V}"`) && /first recorded under v\d+, rescored up to here/.test(svg) && !svg.includes('data-break') && (svg.match(/<path [^>]*data-version/g) || []).length === 1);
}

/* S27: the catalogue (hand-catalogue.js) — the diagnostic read, on written-down
   writing whose answers are known. */
const CAT_T0 = new Date(2026, 11, 1, 9).getTime(), CAT_DAY = 86400000;
function catAttempts() {
  const surf = { ...surfaceFor(4, 21), pxPerMm: 21 / 4, calibrated: true, xHeightMm: 4 };
  let id = 0;
  const att = (lessonId, drillId, text, reps, opts, at) => ({ id: `c${id++}`, drillKey: `${lessonId}/${drillId}`, lessonId, drillId, text, kind: text.length > 1 ? 'word' : 'letter',
    createdAt: at, scoringVersion: 2, surface: surf, strokes: write(text, reps, surf, { perRow: 8, ...opts }) });
  return { surf, att };
}
/* S29: the measurement check (Eva, Dec 18; docs/hand-measurement-check.md). Written on the page's own
   ruled rows (ruledRows: 3.6 x-heights apart) at a portrait surface's height — nine rows, two repetitions
   a row — in her proportions: a 25° hand, ascenders to 2.75, a descender of the same reach drawn as its
   own stroke, upright capitals with stems. Every expected value is the FIXTURE's geometry, written down
   here, never read back from the engine. */
const DIAG_RESTATED = 'vwxyzkAKMNVWXYZ', XH_RESTATED = 'acemnorsuvwxz';
/* S30–S32: the target hand (docs/hand-target-hand.md). NODE_MOD lets the score
   negative control hand a mutated hand-variants.js or hand-choose.js in. */
let NODE_MOD = {};
/* The context classes of a browser holding none of her letters: a stored word list is only good under its own. */
const { ASKED_WORDS } = await import(here('hand-coverage.js'));   // the words asked for first; a planted list comes after them
const TABLE_KEY = contextClasses([]).key;
async function partThirty(CAT, C) {
  const V = await import(NODE_MOD['hand-variants.js'] || here('hand-variants.js'));
  const CH = await import(NODE_MOD['hand-choose.js'] || here('hand-choose.js'));
  const S = await import(here('hand-score.js'));
  // ---- S30: the names, and the isolated forms kept as the reference
  const fake = (ch, v) => ({ id: `${ch}${v}`, promptId: V.variantPromptId(ch, v), set: V.VARIANT_SET, text: ch, variant: v });
  {
    const labels = [V.formLabel('a', 'A', 2), V.formLabel('A', 'A', 1), V.formLabel('b', 'C', 1)];
    check('S30 a form is said with its letter\'s case and a number: "lowercase a — form 1 of 2", "capital A — form 1 of 1", never fewer forms than the one named',
      labels.join('|') === 'lowercase a — form 1 of 2|capital A — form 1 of 1|lowercase b — form 3 of 3' && V.letterName('7') === '7' && V.letterName('and') === 'and', labels.join(' | '));
    check('S30 how many forms: what she said, never fewer than what is there', [V.formTotal(['A'], null), V.formTotal(['A'], 2), V.formTotal(['A', 'B'], 1), V.formTotal(['C'], undefined)].join() === '1,2,2,3');
    check('S30 the prompt of an isolated form carries that label and nothing else names it', V.variantPrompt('a', 'B', 2).label === 'lowercase a — form 2 of 2' && !('ask' in V.variantPrompt('a', 'B', 2)));
    const ids = V.VARIANT_LETTERS.flatMap((ch) => V.VARIANT_IDS.map((v) => [ch, v]));
    check('S30 every letter and stored form id round-trips; other prompts are not forms', ids.every(([ch, v]) => { const p = V.parseVariantId(V.variantPromptId(ch, v)); return p && p.ch === ch && p.v === v; }) &&
      !V.parseVariantId('variants-61-D') && !V.parseVariantId('lower-61') && !V.isVariantSpecimen({ promptId: 'lower-61', set: 'lower' }));
    const J = [[5, 1], [6, 1], [11, 3], [12, 1], [12, 2], [30, 1]].map(([n, s]) => V.judge(n, s));
    check('S30 the bars: under 6 too thin; 6–11 or one session provisional; 12 over 2 sessions judgeable', J.join() === 'thin,provisional,provisional,provisional,judgeable,provisional', J.join());
    const plain = (ch) => ({ id: `p${ch}`, promptId: `lower-${ch.codePointAt(0).toString(16)}`, set: 'lower', text: ch, n: 6 });
    const cov = V.formCoverage([{ ...fake('a', 'A'), n: 6 }, { ...fake('a', 'A'), id: 'aA2', n: 6 }, { ...fake('a', 'B'), n: 3 }, plain('a'), plain('e')], { a: 3 }, (sp) => new Array(sp.n));
    const line = cov.rows.map((r) => `${r.ch}/${r.total}:${r.forms.map((x) => `${x.v}${x.reps}/${x.sessions}/${x.judge}`).join('+')}`).join(' ');
    check('S30 the reference counts the reps the segmentation found, per form and session; a letter with no form written on purpose has its plain isolated line as form 1, one that has them does not mix it in',
      line === 'a/3:A12/2/judgeable+B3/1/thin e/1:A6/1/provisional' && cov.untouched.length === 50, line);
    const open = C.SPECIMEN_SETS.filter((x) => x.open).map((x) => x.id).join();
    check('S30 no isolated letter is asked for any more: only figures, punctuation and her own marks stay open, and a word always is; every old prompt can still be read',
      open === 'figures,punct,marks' && !C.isOpenPrompt(C.findPrompt('lower-61')) && !C.isOpenPrompt(C.findPrompt('joins-th')) && C.isOpenPrompt(C.findPrompt('word-and')) && C.isOpenPrompt(C.findPrompt('figures-30')) &&
      C.nextPrompt('punct-2f').id === 'marks-amp' && C.findPrompt('word-and').text === 'and' && C.findPrompt('word-a b') === null, open);
  }
  // ---- the fixture hand: natural writing at 20°, and deliberate variants
  MODELS.n80 = MODELS.n.map((st) => st.map(([u, v]) => [u, v * 0.8]));
  MODELS.uexit = [[...MODELS.u[0], [0.8, 0.06], [0.98, 0.16]]];
  MODELS.r2 = [[[0, 1], [0, 0]], [[0, 0.7], [0.15, 0.93], [0.32, 1], [0.48, 0.94]]];   // r lifted: stem, then the arm
  const surf = { ...surfaceFor(3, 21), pxPerMm: 5.25 };
  let t0 = Date.UTC(2026, 11, 10);
  const sp = (promptId, set, text, opts, extra = {}) => ({ id: `${promptId}-${t0}`, promptId, set, text, repsAsked: 6, createdAt: (t0 += 3600e3), surface: surf,
    strokes: write(text, opts.reps || 6, surf, { slantMean: 20, perRow: 6, shapeSd: 0.01, ...opts }), ...extra });
  const natural = [...'nmhlocuevadbxzpq'].map((ch, i) => sp(`lower-${ch.codePointAt(0).toString(16)}`, 'lower', ch, { seed: 40 + i }));
  // the capitals lean 8° where the lowercase leans 20°: capitals get their own slant (Eva, Dec 19)
  natural.push(...[['O', 'o'], ['D', 'D'], ['H', 'h']].map(([ch, model], i) => sp(`upper-${ch.codePointAt(0).toString(16)}`, 'upper', ch, { seed: 70 + i, slantMean: 8, models: { [ch]: model } })));
  const vsp = (ch, v, opts) => sp(V.variantPromptId(ch, v), V.VARIANT_SET, ch, opts, { variant: v });
  const variants = [vsp('n', 'A', { seed: 3 }), vsp('n', 'B', { seed: 4, slantMean: 28 }), vsp('n', 'C', { seed: 5, models: { n: 'n80' } }),
    vsp('h', 'A', { seed: 6 }), vsp('h', 'B', { seed: 7, models: { h: 'n' } }),
    vsp('v', 'A', { seed: 8 }), vsp('r', 'A', { seed: 9 }), vsp('r', 'B', { seed: 10, models: { r: 'r2' } }),
    vsp('u', 'A', { seed: 11 }), vsp('u', 'B', { seed: 12, models: { u: 'uexit' } }), vsp('u', 'C', { seed: 13, reps: 5 }),
    vsp('O', 'A', { seed: 14, models: { O: 'o' } }), vsp('H', 'A', { seed: 15, slantMean: 8, models: { H: 'h' } }), vsp('H', 'B', { seed: 16, slantMean: 20, models: { H: 'h' } })];
  const all = [...natural, ...variants];
  {
    const recs = CAT.recordsOf({ specimens: all });
    const inst = CAT.instancesOf(recs);
    const rep = CAT.reportText(CAT.analyse(CAT.buildCatalogue(recs), recs));
    check('S30 the catalogue keeps the isolated forms out of the natural writing, counted and said',
      inst.variants && inst.variants.length === variants.reduce((n, x) => n + S.segment(x.strokes, surf, { kind: 'letter', text: x.text }).reps.length, 0) && inst.natural.every((i) => !String(i.key).includes('variants-')) && /isolated letters written as a form on request kept apart/.test(rep),
      `${inst.variants && inst.variants.length} variant letters; ${inst.natural.length} natural`);
    const rec = C.specimenRecord(variants[1]);
    check('S30 the specimen export carries each isolated form\'s stored key and its number', rec.variant === 'B' && rec.form === 2 && C.specimenRecord(natural[0]).variant === undefined && C.SPECIMEN_SCHEMA === 2, String(rec.variant));
  }
  // ---- S31: the chooser
  const sys = CH.systemFromStore({ specimens: all });
  const vu = CH.variantUnitsOf(all), pu = CH.pairUnitsOf(all);
  const L = (ch) => CH.chooseLetter(ch, sys, vu, pu);
  const n = L('n'), h = L('h'), v = L('v'), r = L('r'), u = L('u'), O = L('O'), Hc = L('H');
  const vn = (Lx, k) => Lx.variants.find((x) => x.v === k);
  const nA = vn(n, 'A'), nB = vn(n, 'B'), nC = vn(n, 'C');
  check('S31 the system is measured from the natural writing only (the variants aside)', sys.instances === natural.reduce((k, x) => k + S.segment(x.strokes, surf, { kind: 'letter', text: x.text }).reps.length, 0), `${sys.instances}`);
  check('S31 a variant written 8° off its twin reads 8° ± 1 off the system relative to it', nA && nB && Math.abs((nB.m.slantDev - nA.m.slantDev) - 8) <= 1, nA && nB ? `${nA.m.slantDev.toFixed(2)} → ${nB.m.slantDev.toFixed(2)}` : 'missing');
  check('S31 a variant written at 0.8 of the height reads 0.8 ± 0.03 of the x-height', nC && Math.abs(nC.m.heightRatio - 0.8) <= 0.03, nC ? nC.m.heightRatio.toFixed(3) : 'missing');
  check('S31 the coherent variant ranks first; the slanted and the short one follow', n.ranking && n.ranking.order[0] === 'A', n.ranking ? n.ranking.order.join('') : 'none');
  const hB = vn(h, 'B');
  check('S31 a variant written as another letter is named as colliding with it (h written as an n: nearest n, under 2×)',
    hB && hB.dist && hB.dist.nearest.ch === 'n' && !hB.dist.nearest.r.distinct, hB && hB.dist ? `${hB.dist.nearest.label} ${hB.dist.nearest.r.ratio.toFixed(2)}` : 'none');
  const G31 = await import(NODE_MOD['hand-stand.js'] || here('hand-stand.js'));
  const reg = [nA, nB, nC].map((x) => { const ru = CH.unitFrom(x.m.reg.strokes); return { s: (G31.stemOf(x.m.reg.strokes, 'n') || {}).lean, t: S.heightsOf(ru).top, target: x.m.target }; });
  check('S31 the regularised median lands on the system: its stem\'s slant within 1.5°, top within 3% of the target, for the slanted and the short variant alike',
    reg.every((x) => Math.abs(x.s - sys.slant) <= 1.5 && Math.abs(x.t - x.target) <= 0.03 * x.target), reg.map((x) => `${x.s.toFixed(2)}° ${x.t.toFixed(3)}`).join(' | ') + ` (system ${sys.slant.toFixed(2)}°)`);
  check('S31 the regularised median is her median moved: one polyline per stroke, the same point count', [nA, nB, nC].every((x) => x.m.reg.strokes.length === x.m.overlay.median.length && x.m.reg.strokes.every((st, k) => st.length === x.m.overlay.median[k].length)));
  const vA = vn(v, 'A');
  check('S31 a diagonal (v): slant flagged low confidence, left out of the fit, and not sheared', vA && vA.m.lowConfidence && vA.m.fitTerms.slant === null && vA.m.reg && !vA.m.reg.sheared && vA.m.reg.shearDeg === 0, vA ? JSON.stringify(vA.m.fitTerms) : 'missing');
  const rA = vn(r, 'A'), rB = vn(r, 'B');
  check('S31 economy: a second stroke is a lift and the turn at the foot of the stem a reversal (r in one stroke: 0 lifts, 1 reversal; lifted: 1 lift, 0 reversals)',
    rA && rB && rA.m.lifts === 0 && rB.m.lifts === 1 && rA.m.reversals === 1 && rB.m.reversals === 0, rA && rB ? `lifts ${rA.m.lifts}/${rB.m.lifts}, reversals ${rA.m.reversals}/${rB.m.reversals}` : 'missing');
  const uA = vn(u, 'A'), uB = vn(u, 'B'), uC = vn(u, 'C');
  check('S31 an exit that runs on to the right is join-ready (u with its exit stroke) and ranks first on join; one that ends going down (n) is not', uA && uB && uB.m.join > 0.5 && uB.m.join > uA.m.join && nA.m.join < 0 && uB.m.exitDir > -45 && uB.m.exitDir < 60 && u.ranking.rows.find((x) => x.v === 'B').ranks.join === 1,
    uA && uB ? `exit ${uA.m.exitDir.toFixed(0)}° / ${uB.m.exitDir.toFixed(0)}°` : 'missing');
  check(`S31 scatter's slope against speed needs ${CH.SLOPE_MIN} reps: computed at 6, not at 5`, uA && uC && uA.m.slope != null && uC.m.slope === null && uC.m.n === 5, uC ? `${uC.m.n} reps, slope ${uC.m.slope}` : 'missing');
  // the two pools restated from the catalogue's own instances and the scoring's slant reader (not the chooser's)
  const stemPool = (cap) => CAT.instancesOf(CAT.recordsOf({ specimens: all })).natural.filter((i) => !DIAG_RESTATED.includes(i.ch) && (i.ch !== i.ch.toLowerCase()) === cap && S.slantOf(i.unit) != null).length;
  const lowerStemN = stemPool(false), capStemN = stemPool(true);
  check('S31 capitals get their own slant (Eva, Dec 19): written 12° more upright than the lowercase, the capitals\' stems read 12° ± 1.5 under the lowercase stems, and each pool holds only its own case\'s stem letters',
    !sys.capSlantFallback && Math.abs(sys.slant - sys.capSlant - 12) <= 1.5 && sys.n.capSlant > 0 && sys.n.slant === lowerStemN && sys.n.capSlant === capStemN, `lowercase ${sys.slant.toFixed(2)}° (n ${sys.n.slant} of ${lowerStemN}), capitals ${sys.capSlant.toFixed(2)}° (n ${sys.n.capSlant} of ${capStemN})`);
  const DA = vn(Hc, 'A'), DB = vn(Hc, 'B');
  const dReg = DB && DB.m.reg ? S.slantOf(CH.unitFrom(DB.m.reg.strokes)) : null;
  check('S31 a capital is held to the capitals\' slant: H written at the capitals\' 8° sits within 2° of it and ranks first, H at 20° reads 12° ± 1.5 further off, and its regularised median lands on the capitals\' slant ± 1.5, not on the lowercase',
    DA && DB && Math.abs(DA.m.slantDev) <= 2 && Math.abs(DB.m.slantDev - DA.m.slantDev - 12) <= 1.5 && Hc.ranking.order[0] === 'A' && dReg != null && Math.abs(dReg - sys.capSlant) <= 1.5 && Math.abs(DB.m.targetSlant - sys.capSlant) < 1e-9,
    DA && DB ? `H A ${DA.m.slantDev.toFixed(2)}°, H B ${DB.m.slantDev.toFixed(2)}°, H B regularised ${dReg != null ? dReg.toFixed(2) : '—'}°, order ${Hc.ranking.order.join('')}` : 'missing');
  const sysLower = CH.systemOf(CAT.recordsOf({ specimens: natural.filter((x) => x.set === 'lower') }));
  check('S31 with no capital stem letter written, the capitals\' slant falls back to the lowercase slant and says so', sysLower.capSlantFallback && sysLower.capSlant === sysLower.slant && sysLower.capSlantTol === sysLower.slantTol,
    `${sysLower.capSlantFallback} ${sysLower.capSlant} ${sysLower.slant}`);
  const cands = CH.candidatesFor('O', sys, vu, pu);
  check('S31 a capital is compared with capitals only (O against D and H, never the lowercase o)', cands.length > 0 && cands.every((c) => c.ch === c.ch.toUpperCase()), cands.map((c) => c.label).join(', '));
  check('S31 capitals are held to the cap height, ascenders to the ascenders, the rest to the x-height', CH.classOf('O') === 'cap' && CH.classOf('h') === 'asc' && CH.classOf('n') === 'xh' && CH.classOf('g') === 'xh' && CH.classOf('t') === 'own' &&
    vn(h, 'A') && Math.abs(vn(h, 'A').m.target - sys.asc) < 1e-9 && vn(O, 'A') && Math.abs(vn(O, 'A').m.target - sys.cap) < 1e-9);
  // the spec
  const e1 = CH.specEntry('n', 'A', nA.m, '2026-12-18', 'alone');
  const d1 = CH.mergeSpec(CH.emptySpec(), { n: e1, h: CH.specEntry('h', 'A', vn(h, 'A').m, '2026-12-18', 'alone') }, sys, Date.UTC(2026, 11, 18));
  const d2 = CH.mergeSpec(d1, { n: e1 }, sys, Date.UTC(2026, 11, 19));
  const d3 = CH.mergeSpec(d1, { n: CH.specEntry('n', 'B', nB.m, '2026-12-19', 'alone') }, sys, Date.UTC(2026, 11, 19));
  check('S31 the spec: two picks make revision 1 in letter order, each with its variant, date and regularised parameters',
    d1.revision === 1 && d1.letters.map((x) => x.letter).join('') === 'hn' && e1.params.scaleY > 0 && e1.params.sheared && Array.isArray(e1.median) && CH.validateSpec(d1).length === 0, JSON.stringify(CH.validateSpec(d1)));
  check('S31 the same picks again change nothing (no new revision); a new pick for a letter keeps the old one in its history',
    d2.revision === 1 && d3.revision === 2 && d3.letters.find((x) => x.letter === 'n').form === 2 && d3.letters.find((x) => x.letter === 'n').history.length === 1 && d3.letters.find((x) => x.letter === 'n').history[0].form === 1 && d3.letters.find((x) => x.letter === 'h').form === 1);
  const old = CH.mergeSpec({ ...d1, version: 1, letters: d1.letters.map(({ form, ...e }) => ({ ...e, variant: 'ABC'[form - 1] })) }, { n: { ...e1, form: undefined, variant: 'A' } }, sys, Date.UTC(2026, 11, 20));
  check('S31 a file or a pick from before Dec 24 (a form stored as a letter) is read as its number, and the same pick is still no change',
    old.version === 3 && old.revision === 1 && old.letters.every((x) => x.form === 1 && !('variant' in x)) && CH.validateSpec(old).length === 0, JSON.stringify(old.letters.map((x) => [x.letter, x.form, x.variant])));
  let refused = false; try { CH.mergeSpec({ ...d1, version: 99 }, {}, sys, 0); } catch { refused = true; }
  check('S31 a newer spec is refused, and a broken one is listed', refused && CH.validateSpec({ ...d1, letters: [{ letter: 'n', form: 4, date: 'x' }] }).length >= 3);
  // ---- S32: the repo's file
  let repo = null; try { repo = JSON.parse(fs.readFileSync(path.join(REPO, 'hand-target-hand.json'), 'utf8')); } catch { /* missing */ }
  check('S32 the repo carries hand-target-hand.json and it validates', repo && CH.validateSpec(repo).length === 0 && repo.version === CH.SPEC_VERSION, repo ? JSON.stringify(CH.validateSpec(repo)) : 'missing or not JSON');
}

/* The Node parts a mutant or --checks may ask for by name. */
const LATE = { S54: () => partFiftyFour(), S53: () => partFiftyThree(), S52: () => partFiftyTwo(), S51: () => partFiftyOne(), S50: () => partFifty(), S49: () => partFortyNine(), S48: () => partFortyEight(), S47: () => partFortySeven(), S46: () => partFortySix(), S45: () => partFortyFive(), S42: () => partFortyTwo(), S43: () => partFortyThree(), S44: () => partFortyFour(), S36: (C) => partThirtySix(C), S37: () => partThirtySeven(), S38: () => partThirtyEight(), S39: () => partThirtyNine(), S41: () => partFortyOne() };

/* S42: pen events recorded twice (hand-samples.js, Eva Dec 30). The doubled stream is made here, group by group, as her
   phone does it; what must come out is the writing it was made from. */
const DEC24 = Date.UTC(2026, 11, 24, 18);
const doubledStrokes = (strokes) => strokes.map((st) => ({ ...st, samples: st.samples.flatMap((_, i) => (i % 4 ? [] : [...st.samples.slice(i, i + 4), ...(i % 12 === 0 ? st.samples.slice(i, i + 4) : [])])) }));
const sampleCount = (strokes) => strokes.reduce((a, st) => a + st.samples.length, 0);
async function partFortyTwo() {
  const load = (f) => import(NODE_MOD[f] || here(f));
  const Q = await load('hand-samples.js'), S = await load('hand-score.js'), L = await load('hand-lessons.js'), ST = await load('hand-store.js'), C = await load('hand-capture.js'), RS = await load('hand-rescore.js'), PG = await load('hand-progress.js'), D = await load('hand-device.js');
  const surf = { ...surfaceFor(3, 21), pxPerMm: 5.2 }, pen = (l) => l.map((st) => ({ pointerType: 'pen', samples: st.samples.map((q, k) => [q[0], q[1], q[2], 0.2 + 0.001 * k, 12, -20, 3]) }));
  const clean = pen(write('n', 8, surf, { perRow: 4, wobble: 0.01, slantSd: 2, seed: 5 })), twice = doubledStrokes(clean), extra = sampleCount(twice) - sampleCount(clean), json = JSON.stringify;
  const rec = (strokes, o = {}) => ({ id: 'd1', drillKey: 'L2/n', lessonId: 'L2', drillId: 'n', text: 'n', kind: 'letter', createdAt: 1767000000000, scoringVersion: 5, scores: { headline: 12, metrics: { slant: { score: 1, value: 9 } } }, surface: surf, strokes, ...o });
  const a = Q.withoutRepeats(rec(twice)), plain = rec(clean);
  check('S42 a sample handed over twice is kept once: the strokes are the ones written, sample for sample, and how many copies there were is on the record',
    extra > 100 && json(a.strokes.map((st) => st.samples)) === json(clean.map((st) => st.samples)) && a.repeats === extra, `${extra} copies, ${a.repeats} counted`);
  check('S42 ink with no copies is the very same record: nothing is taken from it, nothing added', Q.withoutRepeats(plain) === plain && Q.withoutRepeats(a) === a);
  const near = [[0, 0, 0], [1, 0, 4], [1, 0, 8], [2, 1, 8], [0, 0, 12]];
  check('S42 only a copy is dropped: a pen that rests, two samples in one millisecond and a pen that comes back to where it was all stay', Q.once(near) === near);
  check('S42 the stream as the phone sent it can be rebuilt exactly from what is kept', json(a.strokes.map(Q.rawOf)) === json(twice.map((st) => st.samples)) && json(a).length < json(rec(twice)).length);
  // the engine: the same numbers as without them, on every kind of drill
  const off = [];
  let moves = 0;
  for (const [id, d] of [['L1', 'l'], ['L2', 'n'], ['L3', 'o'], ['L4', 'v'], ['L8', 'the']]) {
    const drill = L.findDrill(id, d), w = write(drill.text, drill.reps, surf, { perRow: 3, wobble: 0.01, slantSd: 2, shapeSd: 0.03, seed: 9, models: modelsFor(id, d) }), one = S.scoreAttempt(w, surf, drill), two = S.scoreAttempt(doubledStrokes(w), surf, drill);
    if (json(RS.scoresOf(one)) !== json(RS.scoresOf(two))) off.push(`${id}/${d} ${one.headline} → ${two.headline}`);
    const slipped = S.scoreAttempt(doubledStrokes(w).map((st) => ({ samples: st.samples.map((q, i) => [q[0], q[1], q[2] + i * 1e-6]) })), surf, drill);        // the same copies made unrecognisable
    if (json(RS.scoresOf(one)) !== json(RS.scoresOf(slipped))) moves++;
  }
  check('S42 writing with copies in it scores exactly as the writing alone, on five drills — and the copies do move the numbers where they are read', off.length === 0 && moves >= 3, off.join(' | ') || `${moves} of 5 moved`);
  check('S42 the pen\'s rate is read without them', D.sampleRate(twice).hz === D.sampleRate(clean).hz && D.sampleRate(clean).hz > 0, `${D.sampleRate(twice).hz} / ${D.sampleRate(clean).hz}`);
  // the event: rescored on clean ink, under a new version AND a new reading, the first scores kept
  const r = RS.rescoreAttempt(rec(twice), { now: 7 });
  check('S42 an attempt stored with copies is rescored without them, under the new version, its first scores kept', r.scoringVersion === S.SCORING_VERSION && r.scoringVersion >= 6 && r.repeats === extra && r.rescored[0].from === 5 && r.rescored[0].scores.headline === 12 && json(r.scores) === json(RS.scoresOf(S.scoreAttempt(clean, surf, L.findDrill('L2', 'n')))));
  // both kinds of chart say so
  const week = (d, o) => ({ ...r, id: `w${d}`, createdAt: new Date(2026, 11, d, 12).getTime(), ...o }), V = S.SCORING_VERSION, why = 'repeated pen samples dropped';
  const list = [week(16, { rescored: [{ from: 2, at: 1, scores: {} }] }), week(17), week(30, { rescored: undefined })];
  const sc = PG.chartSvg(PG.weeklySeries(list), 'headline', { current: V, width: 640 }), wm = PG.weeklyMeasures(list), ms = PG.measureChartSvg(wm, 'slant', { width: 640 });
  check('S42 the measurement chart carries one labelled seam where the way of measuring changed, whatever versions it came from, with the reason; so does the score chart',
    wm.seams.length === 1 && wm.seams[0].n === 2 && (ms.match(/data-seam=/g) || []).length === 1 && /first measured under v2–v5, re-measured up to here/.test(ms) && ms.includes(`>${why}<`) && sc.includes(`>${why}<`) && /first recorded under v2–v5, rescored up to here/.test(sc) && (sc.match(/data-seam=/g) || []).length === 1, json(wm.seams));
  const left = PG.weeklyMeasures([week(16, { scoringVersion: 5, rescored: undefined }), week(30, { rescored: undefined })]), broken = PG.measureChartSvg(left, 'slant', { width: 640 });
  check('S42 an attempt that cannot be read again stays on its own line, with a break that says why', left.readings.length === 2 && /measured differently from here/.test(broken) && broken.includes(`>${why}<`) && (broken.match(/<path [^>]*data-reading/g) || []).length === 2);
  // the door: what goes in, what comes out, and the stream behind its flag
  const wipe = async () => { await ST.clearAll(); for (const sp of await ST.listSpecimens()) await ST.deleteSpecimen(sp.id); };
  const spec = (strokes) => ({ id: 's1', promptId: 'word-and', set: 'word', text: 'and', repsAsked: 4, createdAt: 1767000000001, timeOrigin: 0, device: {}, surface: { ...surf, cssWidth: 900, cssHeight: 700 }, strokes });
  await wipe();
  await ST.putAttempt(rec(twice)); await ST.putSpecimen(spec(twice));
  const kept = [(await ST.listAttempts())[0], await ST.getAttempt('d1'), (await ST.listSpecimens())[0]];
  check('S42 what is stored is stored without them, attempts and captures alike', kept.every((x) => x && json(x.strokes.map((st) => st.samples)) === json(clean.map((st) => st.samples)) && x.repeats === extra));
  const light = JSON.parse(json(await ST.exportAll(V))), full = JSON.parse(json(await ST.exportAll(V, { raw: true })));
  const has = (doc) => [...doc.attempts, ...doc.specimens].map((x) => x.strokes.some((st) => 'rawSamples' in st));
  check('S42 the export leaves the raw stream out unless it is asked for; asked for, it is there exactly as the phone sent it, beside the clean samples',
    light.rawStream === false && has(light).every((x) => !x) && light.attempts[0].repeats === extra && !json(light).includes('"raw":') && full.rawStream === true && full.rawStreamLost === 0 && has(full).every(Boolean) && [full.attempts[0], full.specimens[0]].every((x) => json(x.strokes.map((st) => st.rawSamples || st.samples)) === json(twice.map((st) => st.samples)) && json(x.strokes.map((st) => st.samples)) === json(clean.map((st) => st.samples))));
  const se = (raw) => C.specimenExport(kept.slice(2), { exportRaw: raw, pxPerMm: 5.2, xHeightMm: 4, inkWidthMm: 0.5 }), s0 = se(false), s1 = se(true);
  check('S42 the specimen export has the same flag', s0.rawStream === false && !json(s0).includes('rawSamples') && s0.specimens[0].repeats === extra && s1.rawStream === true && json(s1.specimens[0].strokes.map((st) => (st.rawSamples || st.samples).map((q) => q.slice(0, 3)))) === json(twice.map((st) => st.samples.map((q) => q.slice(0, 3)))));
  await wipe(); await ST.importAll(full, V);
  const back = (await ST.listAttempts())[0], again = JSON.parse(json(await ST.exportAll(V, { raw: true })));
  check('S42 a file with the raw stream comes back in clean, and can give the stream again', json(back.strokes.map((st) => st.samples)) === json(clean.map((st) => st.samples)) && back.strokes.every((st) => !('rawSamples' in st)) && json(again.attempts) === json(full.attempts));
  await wipe(); await ST.importAll(light, V);
  check('S42 a file without it says its stream is gone when it is asked for', (await ST.exportAll(V, { raw: true })).rawStreamLost === 2);
  await wipe();
}

/* S43: sheets that do not hold their letter, and the choices made from them (hand-quarantine.js, Eva Dec 30). */
async function partFortyThree() {
  const load = (f) => import(NODE_MOD[f] || here(f));
  const QU = await load('hand-quarantine.js'), V = await load('hand-variants.js'), CH = await load('hand-choose.js'), CAT = await load('hand-catalogue.js'), AL = await load('hand-alone.js'), X = await load('hand-context.js'), ST = await load('hand-store.js'), C = await load('hand-capture.js');
  const surf = { ...surfaceFor(3, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 }, json = JSON.stringify;
  const sheet = (ch, v, at, ink = ch) => ({ id: `q-${ch}${v}-${at}`, promptId: `variants-${ch.codePointAt(0).toString(16)}-${v}`, set: 'variants', text: ch, variant: v, repsAsked: 6, createdAt: at, timeOrigin: 0, device: {}, surface: surf, strokes: write(ink, 6, surf, { perRow: 6, slantMean: 20, shapeSd: 0.02, seed: 4 }).map((st) => ({ pointerType: 'pen', samples: st.samples })) });
  const all = 'abcdefghij'.split(''), bad = all.map((ch) => sheet(ch, 'A', DEC24, 'l')), good = [sheet('n', 'A', DEC24), sheet('a', 'A', Date.UTC(2027, 0, 5)), { ...sheet('d', 'A', DEC24), promptId: 'lower-64', set: 'lower', variant: undefined, id: 'q-lower-d' }];
  check('S43 the sheets asked for as lowercase a to j on Dec 24 are unusable, each with the reason; another letter\'s, one written since, and the plain lowercase line are not',
    bad.every((sp) => /does not hold the letter/.test(QU.unusable(sp) || '')) && good.every((sp) => QU.unusable(sp) === null));
  const mixed = [...bad, ...good], only = (f) => json(f(mixed)) === json(f(good));
  const forms = [...V.byForm(mixed)].map(([ch, m]) => [ch, [...m.values()].flat().map((s) => s.id)]);
  check('S43 no one reads them as the letter: not the forms, not the letters written alone, not the context classes, not the chooser',
    json(forms) === json([['n', [good[0].id]], ['a', [good[1].id]], ['d', ['q-lower-d']]]) && only((l) => AL.lettersAlone({ specimens: l }).map((x) => x.ch)) && only((l) => [...CH.variantUnitsOf(l)].map(([ch, m]) => [ch, [...m].map(([v, u]) => [v, u.length])])), json(forms));
  const rec = CAT.recordsOf({ specimens: mixed }), rep = CAT.reportText(CAT.fullReport({ specimens: mixed }));
  check('S43 the catalogue leaves them out and says how many', rec.length === 3 && rec.setAside === 10 && /10 sheets set aside/.test(rep), `${rec.length} read, ${rec.setAside} aside`);
  check('S43 they are listed as set aside, by the letter they are filed under', V.setAside(mixed).map((x) => x.ch).join('') === 'abcdefghij' && V.setAside(mixed).every((x) => x.form === 1 && x.why));
  // kept, with the mark, through storage and both exports, and never deleted
  for (const sp of await ST.listSpecimens()) await ST.deleteSpecimen(sp.id);
  for (const sp of mixed) await ST.putSpecimen(sp);
  const doc = await ST.exportAll(6), se = C.specimenExport(mixed, { pxPerMm: 5.2, xHeightMm: 4, inkWidthMm: 0.5 });
  check('S43 they are kept, ink and all, marked with why and when, in the store and in both exports', doc.specimens.length === 13 && [doc.specimens, se.specimens].every((l) => l.filter((x) => x.unusable && x.unusable.why && x.unusable.at).length === 10 && l.every((x) => x.strokes.length > 0)) && QU.unusable({ ...bad[0], unusable: { why: 'x' }, promptId: 'lower-61' }) === 'x');
  for (const sp of await ST.listSpecimens()) await ST.deleteSpecimen(sp.id);
  // the choices
  const pick = (letter, o = {}) => ({ letter, form: 2, date: '2026-12-26', params: { targetTop: 1 }, median: [[[0, 0], [0, 1]]], ...o });
  const s = { targetPicks: { a: pick('a'), c: { letter: 'c', variant: 'B', date: '2026-12-25', params: {} }, e: pick('e', { source: 'words' }), n: pick('n') }, targetDropped: [] };
  const d = QU.dropPicks(s, 99);
  check('S43 the choices for a to j made before are taken back; one made since, and another letter\'s, stay', json(Object.keys(d.targetPicks)) === '["e","n"]' && json(QU.toRedo(d)) === '["a","c"]');
  check('S43 what was chosen is kept whole, with the reason and the day it was dropped; doing it again changes nothing', d.targetDropped.length === 2 && d.targetDropped[0].form === 2 && d.targetDropped[0].date === '2026-12-26' && json(d.targetDropped[0].median) === json(pick('a').median) && d.targetDropped.every((x) => /do not hold this letter/.test(x.why) && x.droppedAt === 99) && QU.dropPicks(d, 100) === d && s.targetPicks.a);
  const redone = { ...d, targetPicks: { ...d.targetPicks, a: pick('a', { source: 'words', date: '2026-12-31' }) } };
  check('S43 a letter chosen again is settled, stays settled, and what was dropped is still on record', QU.dropPicks(redone) === redone && json(QU.toRedo(redone)) === '["c"]' && redone.targetDropped.length === 2);
  const spec = CH.mergeSpec({ ...CH.emptySpec(), letters: [pick('b'), pick('n')], revision: 3 }, redone.targetPicks, null, Date.UTC(2026, 11, 31), redone.targetDropped);
  check('S43 the target-hand file carries them as dropped, takes back one it still held itself, and is a valid file', json(spec.letters.map((x) => x.letter)) === '["a","e","n"]' && json(spec.dropped.map((x) => x.letter)) === '["a","b","c"]' && spec.dropped.every((x) => x.why && x.form === 2) && spec.revision === 4 && CH.validateSpec(spec).length === 0, json({ l: spec.letters.map((x) => x.letter), d: spec.dropped, r: spec.revision }));
  const units = CH.variantUnitsOf([sheet('n', 'A', DEC24)]).get('n').get('A'), sys = CH.systemOf([]);
  check('S43 a choice made now says what it was judged on', CH.specEntry('a', 'A', CH.measureVariant('a', units, sys), '2026-12-31', 'words').source === 'words' && !QU.isDroppedPick(CH.specEntry('a', 'A', CH.measureVariant('a', units, sys), '2026-12-31', 'words')));
}

/* S44: where the pen lifts (hand-lifts.js), against where the fixture lifted it. */
async function partFortyFour() {
  const LI = await import(NODE_MOD['hand-lifts.js'] || here('hand-lifts.js')), surf = surfaceFor(4, 21), TPL = await wordModels();
  const word = (w, seed, lift) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed, lift }), { id: `lift-${w}`, createdAt: seed });
  // writeJoined's lift(rep, i): between letter i and the next
  const list = [word('linen', 3, () => false), word('meet', 4, (r, i) => i === 1), word('hand', 5, (r, i) => i === 0 && r < 2)], r = LI.liftReport(list, TPL), at = (p) => r.pairs.find((x) => x.pair === p);
  check('S44 lifts a word are counted off the ink: twelve words, six in one stroke, six with one lift', r.words === 12 && r.joined === 6 && r.lifts === 6 && JSON.stringify([...r.perWord]) === '[[0,6],[1,6]]', JSON.stringify([...r.perWord]));
  check('S44 each lift is placed between the two letters it was made between, out of the times that pair was written', at('ee').lifted === 4 && at('ee').n === 4 && at('ha').lifted === 2 && at('ha').n === 4 && r.pairs.filter((x) => x.lifted).length === 2 && r.between === 6 && r.inside === 0 && r.uncut === 0, JSON.stringify(r.pairs.filter((x) => x.lifted)));
  check('S44 a pair says in how many different words it was seen, and a dot is no lift but is counted as leaving the paper', at('ne').ofWords === 1 && JSON.stringify(at('ee').inWords) === '["meet"]' && JSON.stringify([...r.everyTime]) === '[[0,2],[1,6],[2,4]]', JSON.stringify([...r.everyTime]));
  check('S44 sheets are told apart: one with no lift, one lifted in every copy', r.sheets.filter((s) => !s.lifted).length === 1 && r.sheets.filter((s) => s.lifted === s.n).map((s) => s.word).join() === 'meet');
  const text = LI.liftText(r).join('\n');
  check('S44 it is said in words', /6 of them \(50\.0%\) in one stroke/.test(text) && /ee {2}4 of 4 \(100\.0%\), in meet/.test(text) && LI.liftText(LI.liftReport([], TPL))[0] === 'No written words.');
}

/* S45: ready to choose (docs/hand-ready-to-choose-plan.md). */
async function partFortyFive() {
  const mod = (x) => import(NODE_MOD[x] || here(x));
  const F = await mod('hand-fix.js'), K = await mod('hand-cut.js'), RD = await mod('hand-read.js'), C = await mod('hand-capture.js'), V = await mod('hand-coverage.js'), CH = await mod('hand-choose.js'), W = await import(here('hand-words.js'));
  const surf = surfaceFor(4, 21), TPL = await wordModels();
  // 1. her word on the cuts
  const raw = asWord(surf, 'hand', writeJoined('hand', 4, surf, { ...REAL, perRow: 1, seed: 21 })), sp = K.withCuts(raw, TPL), reps = K.wordReps(sp), at0 = (k) => K.beginnings(sp.glyphs.filter((g) => g.rep === k));
  const start = (k) => F.startOf(reps[k], 'hand', { at: at0(k), own: [] }), s0 = start(0), s1 = start(1), s2 = { ...s1, cuts: s1.cuts.map((c, j) => c + (j === 1 ? 9 : 0)) };
  const ok = F.saidOf(s0, { start: s0, when: 5 }), put = F.saidOf(s2, { start: s1, when: 6 });
  check('S45 a cut she says is right is kept as accepted, with nothing moved; one she drags is corrected: the two letters beside it moved, and the cut she was shown is kept',
    ok.how === 'accepted' && ok.moved.length === 0 && put.how === 'corrected' && put.moved.join() === '1,2' && JSON.stringify(put.before) === JSON.stringify(F.kept(s1)) && JSON.stringify(put.at) !== JSON.stringify(put.before.at), JSON.stringify([ok.how, put.how, put.moved]));
  const back = F.saidOf(s1, { start: s2, prior: put, when: 7 }), again = F.saidOf(s2, { start: s2, prior: put, when: 7 }), old = { at: F.kept(s1).at, own: [], when: 3 }, same = F.saidOf(s1, { start: s1, prior: old, when: 8 }), lost = F.saidOf(s1, { start: s1, failed: true, when: 9 });
  check('S45 it is judged against what the page first showed her: dragged back it is accepted, said again it stays corrected; an old correction does not become accepted by being looked at; a word the page could not cut is all hers',
    back.how === 'accepted' && again.how === 'corrected' && again.moved.join() === '1,2' && !same.how && lost.how === 'corrected' && lost.moved.join() === '0,1,2,3', JSON.stringify([back.how, again, same, lost.moved]));
  check('S45 a dot given to another letter moves both of them', F.movedLetters({ at: [[0, 5]], own: [[1, 0]] }, { at: [[0, 5]], own: [[1, 1]] }).join() === '0,1');
  // at once: that copy is cut again on the spot, and the rest is left as it was
  const said = (a, k, c) => RD.withCorrection(a, reps[k], c), after = K.recutWords(sp, said(said(sp, 0, ok), 1, put), [reps[0], reps[1]], TPL), g = (k) => after.glyphs.filter((x) => x.rep === k);
  check('S45 the letters carry her mark the moment she says it: hers, accepted or corrected, the moved ones named, cut where she put it, and the stored cut is still current',
    g(0).every((x) => x.by === 'her' && x.how === 'accepted' && !x.moved && !x.flagged) && g(1).map((x) => [x.by, x.how, !!x.moved].join()).join(' ') === 'her,corrected,false her,corrected,true her,corrected,true her,corrected,false' &&
    JSON.stringify(K.beginnings(g(1))) === JSON.stringify(put.at) && JSON.stringify([...g(2), ...g(3)]) === JSON.stringify(sp.glyphs.filter((x) => x.rep > 1)) && g(2).every((x) => x.by === 'page' && !x.how) && K.isCurrentCut(after, TPL) && JSON.stringify(K.glyphRecords({ ...after, glyphs: null }, TPL)) === JSON.stringify(after.glyphs), JSON.stringify(g(1).map((x) => [x.by, x.how, x.moved])));
  check('S45 with no letters learned yet, and on a cut of another version, her word is kept and the cutting left to the worker', K.recutWords(sp, said(sp, 0, ok), [reps[0]], null).glyphs === sp.glyphs && K.recutWords({ ...sp, cutVersion: 1 }, said({ ...sp, cutVersion: 1 }, 0, ok), [reps[0]], TPL).glyphs === sp.glyphs);
  const doc = C.specimenExport([said(after, 2, { out: true, when: 9 })], {}, new Date(1), null), r = doc.checked, rec = doc.specimens[0];
  check('S45 the export carries it, on the word and on its letters, and counts it: four written words, one accepted, one corrected, one left out, one not looked at',
    r.written === 4 && r.accepted === 1 && r.corrected === 1 && r.out === 1 && r.unseen === 1 && r.checked === 0 && r.lettersMoved === 2 && rec.cuts.length === 3 && rec.cuts.find((c) => c.how === 'corrected').moved.join() === '1,2' && rec.glyphs.filter((x) => x.moved).length === 2 && rec.glyphs.filter((x) => x.by === 'her').length === 8, JSON.stringify(r));
  check('S45 it is said in words', F.saidText(r) === '4 written words: 1 accepted as cut, 1 corrected by you (2 letters moved), 1 left out, 1 not looked at', F.saidText(r));
  // from before it was recorded: one tap for a whole sheet stored them all in one instant
  const plain = (k, when) => ({ at: F.kept(start(k)).at, own: [], when }), before = said(said(said(sp, 0, plain(0, 1000)), 1, plain(1, 1003)), 2, plain(2, 9000)), rb = F.saidReport([before]), ex = C.specimenExport([K.withCuts(before, TPL)], {}, new Date(1), TPL).specimens[0];
  check('S45 corrections from before that: the ones said in one instant were accepted, one said by itself was checked and no more is claimed; the letters in the export say the same',
    rb.accepted === 2 && rb.checked === 1 && rb.unseen === 1 && rb.corrected === 0 && ex.glyphs.filter((x) => x.how === 'accepted').length === 8 && ex.glyphs.filter((x) => x.how === 'checked').length === 4, JSON.stringify(rb));

  // 2. letters before contexts
  const gl = (o) => Object.entries(o).flatMap(([ch, n]) => Array.from({ length: n }, () => ({ rec: { ch, flagged: false } }))), cov = (o, words = []) => ({ classes: undefined, have: new Map(), flagged: new Map(), words: new Set(words), glyphs: gl(o) });
  const { contextClasses: cc } = await mod('hand-context.js'), classes = cc([]), full = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((ch) => [ch, 12])), withC = (o, w) => ({ ...cov(o, w), classes });
  const small = V.vocabulary([['linen', 'yarn'], ['banana', 'jazz', 'fox', 'an', 'see'], [], []], { classes }), order = (o) => V.proposeWords(small, withC(o), 7).map((x) => x.w);
  check('S45 a letter never written comes before any context and before her own words: with no j, z or x, jazz and fox are first; with every letter held, one of hers is', order({ ...full, j: 0, z: 0, x: 0 }).slice(0, 2).join() === 'jazz,fox' && ['linen', 'yarn'].includes(order(full)[0]), order({ ...full, j: 0, z: 0, x: 0 }).join(' '));
  // both ways round, so the order the two words would take anyway cannot pass it
  const first = (o) => V.proposeWords(V.vocabulary([[], ['jab', 'fox'], [], []], { classes }), withC({ ...full, ...o }), 1)[0].w;
  check('S45 the emptier letter first: x with none before j with eight, and j with none before x with eight', first({ j: 8, x: 0 }) === 'fox' && first({ j: 0, x: 8 }) === 'jab', `${first({ j: 8, x: 0 })} ${first({ j: 0, x: 8 })}`);
  check('S45 a letter with twelve asks for nothing more, and a flagged one does not count', V.lettersHeld({ glyphs: [...gl({ q: 3 }), { rec: { ch: 'q', flagged: true } }] }).get('q') === 3 && V.LETTER_N === 12 && !V.proposeWords(small, withC(full), 7).some((x) => x.letters.length));
  // the real list, from where she stands: 20 letters held, f and k at eight, j q x z never, A in August and J in June
  const vocab = V.vocabulary(W.WORD_TIERS, { classes }), hers = { ...full, f: 8, k: 8, j: 0, q: 0, x: 0, z: 0, A: 8, J: 8 };
  let words = ['August', 'June', 'satin', 'core', 'box', 'proxy', 'oxide'], held = { ...hers };
  const lists = [];
  for (let k = 0; k < 9; k++) { const l = V.nextWords(vocab, withC(held, words)); lists.push(l); words = [...words, ...l.map((x) => x.w)]; for (const x of l) for (const ch of x.w) held[ch] = (held[ch] || 0) + 4; }
  check('S45 the twelve words she asked for are the next list, in her order', lists[0].map((x) => x.w).join(' ') === 'flax quilt size just silk fabric weft zigzag next major equal dozen' && lists[0].every((x) => x.why === 'asked'), lists[0].map((x) => x.w).join(' '));
  check('S45 then box, proxy, oxide, an x after a letter left at the top; with nothing else short they are a list of three, not padded out with contexts',
    V.nextWords(vocab, withC(hers, [...lists[0].map((x) => x.w)])).slice(0, 4).map((x) => x.why).join() === 'asked,asked,asked,capital' && V.nextWords(vocab, withC(Object.fromEntries([...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((ch) => [ch, 30])), [...lists[0].map((x) => x.w), ...W.WORD_TIERS.flat().filter((w) => /^[A-Z]/.test(w))])).map((x) => x.w).join(' ') === 'box proxy oxide');
  const caps = lists.slice(1).flat().filter((x) => x.why === 'capital').map((x) => x.w), by = new Map();
  for (const w of ['August', 'June', ...caps]) by.set(w[0], [...(by.get(w[0]) || []), w]);
  check('S45 then the capitals: each of the 26 begins three different words, those already written counted, with different letters after it where there are any; none is asked for before every other has had as many',
    caps.length === 76 && by.size === 26 && [...by.values()].every((l) => l.length === 3 && new Set(l).size === 3) && [...by].filter(([, l]) => new Set(l.map((w) => w[1])).size === 3).length >= 24 && new Set(caps.slice(0, 24).map((w) => w[0])).size === 24 && !/[AJ]/.test(caps.slice(0, 24).map((w) => w[0]).join('')) && lists.slice(1, 7).every((l) => l.every((x) => x.why === 'capital')), caps.join(' '));
  check('S45 after them the letters still short, then the contexts', lists.flat().slice(12 + 76).slice(0, 3).every((x) => x.why === 'letter' && /[jqx]/.test(x.w)) && lists[8].some((x) => x.why === 'context'), lists.slice(7).flat().map((x) => `${x.w}:${x.why}`).join(' '));
  const x3 = ['August', 'June', 'box', 'proxy', 'oxide'], st = V.capitalsState(vocab, withC(hers, x3)), st1 = V.nextWords(V.vocabulary(W.WORD_TIERS, { classes, struck: ['flax', caps[0]] }), withC(hers, x3), { struck: ['flax', caps[0]] });
  check('S45 how far the capitals are is said; a struck word is replaced, by another with the same capital', st.of === 26 && st.done === 0 && st.words === 76 && st1.length === 12 && st1[11].why === 'capital' && st1[11].w[0] === caps[0][0] && st1[11].w !== caps[0], JSON.stringify([st, st1[11], caps[0]]));

  // 3. a letter that may be several forms
  const id = (rep, i) => ({ sp: { id: `s${rep}`, createdAt: rep }, rec: { rep: 0, i, word: 'xxxx', body: 1, flagged: false } });
  const spread = (ws, ch) => CH.multiForm(ch, ws.map((w, k) => { const x = id(k, k % 4); return { ...x, rec: { ...x.rec, body: w } }; })), wide = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5], even = wide.map(() => 1);
  check('S45 a letter whose width varies by 40% of its mean or more may be several forms; so may b h i r, which she named; not one with too few to say, nor a steady one', spread(wide, 'e').candidate && Math.abs(spread(wide, 'e').spread - 0.5) < 1e-9 && !spread(even, 'e').candidate && [...'bhir'].every((ch) => spread(even, ch).candidate) && !spread(wide.slice(0, 11), 'e').candidate && spread(wide, 'e').places.first.n === 3 && spread(wide, 'e').places.last.n === 3 && spread(wide, 'e').places.inside.n === 6);
  // the same letter built two ways: h's of one slant and shape, and l's called h
  const two = ['hand', 'half', 'hope'].map((w, k) => K.withCuts(asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 40 + k }), { createdAt: 50 + k }), TPL)), odd = ['linen', 'love'].map((w, k) => K.withCuts(asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 60 + k }), { createdAt: 70 + k }), TPL));
  const hs = V.glyphsOf(two, TPL, classes).filter((x) => x.rec.ch === 'h' && !x.rec.flagged), ls = V.glyphsOf(odd, TPL, classes).filter((x) => x.rec.ch === 'l' && !x.rec.flagged).map((x) => ({ ...x, rec: { ...x.rec, ch: 'h' } })), mix = [...hs, ...ls], split = CH.formsInWords('h', mix), groups = [...split.byForm.values()].map((l) => l.map((x) => (hs.includes(x.g) ? 'h' : 'l')).sort().join(''));
  check('S45 two ways of building a letter fall into two groups, whole and apart, the larger first', hs.length >= 8 && ls.length >= 5 && split.byForm.size === 2 && groups.every((x) => new Set(x).size === 1) && groups[0].length >= groups[1].length && split.clear > 0.5 && !split.seeded, JSON.stringify([groups, split.clear]));
  const seeds = [ls[0], hs[0]].map(CH.glyphId), mine = CH.formsInWords('h', mix, seeds);
  check('S45 sorted to the examples she tapped, in her order', mine.seeded && [...mine.byForm.values()].map((l) => (hs.includes(l[0].g) ? 'h' : 'l')).join('') === 'lh' && [...mine.byForm.values()].map((l) => l.length).reduce((a, b) => a + b) === mix.length, JSON.stringify([...mine.byForm.values()].map((l) => l.length)));
  check('S45 the letters drawn as one form do not fall into a second: too few to split gives none', CH.formsInWords('h', hs.slice(0, 5)) === null);
  const sys = CH.systemOf([]), L = CH.chooseLetter('h', sys, new Map(), new Map(), mix), one = CH.chooseLetter('h', sys, new Map(), new Map(), mix, []), swapped = CH.chooseLetter('h', sys, new Map(), new Map(), mix, seeds);
  check('S45 the chooser lays them out as form 1 and form 2, each with its own words; said to be one form, it is one', L.variants.length === 2 && !!L.split && L.variants.every((x) => x.source === 'words' && x.words.length) && one.variants.length === 1 && !one.split && one.variants[0].words.length === mix.length, JSON.stringify([L.variants.length, one.variants.length]));
  const line = (x) => ({ m: { reg: { strokes: [x] } } }), stem = [[0, 0], [0, 1], [0, 2]], bow = [[0, 0], [1, 0.2], [1.2, 1], [0.2, 1.1]], pick = { letter: 'h', form: 1, source: 'words', median: [stem] };
  check('S45 a form picked from her words is known again by its shape when the groups are numbered anew; one written alone by its number', CH.pickedForm(pick, { split: {}, variants: [{ v: 'A', ...line(bow) }, { v: 'B', ...line(stem) }] }) === 'B' && CH.pickedForm({ ...pick, source: 'alone' }, { split: null, variants: [{ v: 'A', ...line(bow) }, { v: 'B', ...line(stem) }] }) === 'A' && CH.pickedForm(null, L) === null && swapped.variants.length === 2);
}

/* S33: the x-height reconciliation (Eva, Dec 19; docs/hand-xheight-reconciliation.md). A line of six a's,
   six to a ruled row, each a different height (heightSd 0.1), written once on the ruled line and once
   floating 0.10 x-heights above it. Every expected value is computed from the FIXTURE's own samples (each
   a is one stroke), never read back from the engine. */
/* S36: cutting words into letters (hand-cut.js, docs/hand-words-plan.md). The words are written by
   tools/hand-fixtures.mjs's writeJoined, which returns where IT drew each join: the cut is judged against
   that, never against the cutter's own account. */
const CUT_WORDS = 'the and minimum hand time ones many most work very going well after under half judge vow black love yours thank linen cotton wool twill yarn weave loom satin over crow growing about little number women window river error immune fluffy'.split(' ');
const CUT_NEAR = 0.3;      // x-heights along the ink: a cut this close to the drawn join is on it
const asWord = (surf, text, w, extra = {}) => ({ id: `w-${text}-${extra.createdAt || 0}`, promptId: `word-${text}`, set: 'word', text, repsAsked: 4, createdAt: 1, surface: { ...surf, pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 }, strokes: w.strokes.map((st) => ({ pointerType: 'pen', samples: st.samples })), ...extra });
/* recs against the fixture's truth: { n, flagged, off (unflagged glyphs with a cut away from its join), lifts (missed) } */
function judgeCuts(recs, truth, len) {
  const near = CUT_NEAR * 21 / 0.6, out = { n: recs.length, flagged: 0, off: 0 };
  for (const r of recs) {
    if (r.flagged) { out.flagged++; continue; }
    let bad = false;
    for (const side of [r.i - 1, r.i]) {
      if (side < 0 || side >= len - 1) continue;
      const T = truth[r.rep][side], L = recs.find((x) => x.rep === r.rep && x.i === side);
      if (T.lift ? L.exit.kind !== 'lift' : !L.pieces.some((p) => p.stroke === T.stroke && p.to >= T.from - near && p.to <= T.to + near)) bad = true;
    }
    if (bad) out.off++;
  }
  return out;
}
/* Her letters, learned from a page of joined words in the fixture's hand (hand-models.js): what every word is cut with. */
const REAL = { slantMean: 20, slantSd: 2, wobble: 0.008, shapeSd: 0.03, heightSd: 0.05, float: 0.09 };
const learned = new Map();
async function wordModels(models = {}) {
  const id = JSON.stringify([models, NODE_MOD['hand-models.js'] || '', NODE_MOD['hand-read.js'] || '', NODE_MOD['hand-align.js'] || '']);
  if (!learned.has(id)) {
    const M = await import(NODE_MOD['hand-models.js'] || here('hand-models.js')), surf = surfaceFor(4, 21);
    learned.set(id, await M.learnModels(CUT_WORDS.map((w, i) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + i, models })))));
  }
  return learned.get(id);
}
async function partThirtySix(C) {
  const K = await import(NODE_MOD['hand-cut.js'] || here('hand-cut.js'));
  const M = await import(NODE_MOD['hand-models.js'] || here('hand-models.js'));
  const RD = { ...(await import(NODE_MOD['hand-read.js'] || here('hand-read.js'))), ...(await import(NODE_MOD['hand-samples.js'] || here('hand-samples.js'))) };
  const surf = surfaceFor(4, 21), TPL = await wordModels();
  const run = (words, o, models = TPL) => {
    const sum = { n: 0, flagged: 0, off: 0, reps: 0 }, all = [];
    words.forEach((w, i) => {
      const fx = writeJoined(w, 4, surf, { perRow: 1, seed: 11 + i, ...o }), sp = asWord(surf, w, fx), recs = K.glyphRecords(sp, models);
      const j = judgeCuts(recs, fx.truth, w.length);
      sum.n += j.n; sum.flagged += j.flagged; sum.off += j.off; sum.reps += recs.length / w.length;
      all.push({ w, fx, sp, recs });
    });
    return { sum, all };
  };
  const clean = run(CUT_WORDS, { slantMean: 20 }), noisy = run(CUT_WORDS, REAL);
  // the letters were learned from the words alone: no letter written by itself, no cut anybody made
  check(`S36 joined words, written cleanly, the letters learned from joined words only: of ${clean.sum.n} letters at least 94% are kept and cut within ${CUT_NEAR} x-heights of the joins the fixture drew`,
    clean.sum.off <= 0.01 * clean.sum.n && clean.sum.off + clean.sum.flagged <= 0.06 * clean.sum.n && clean.sum.reps === 4 * CUT_WORDS.length, JSON.stringify(clean.sum));
  check('S36 with a hand\'s noise (tremor, shape, slant, height, floating off the line): at most 3% kept off their join, at most 4% flagged', noisy.sum.off <= 0.03 * noisy.sum.n && noisy.sum.flagged <= 0.04 * noisy.sum.n, JSON.stringify(noisy.sum));
  const some = run(CUT_WORDS.slice(0, 24), { ...REAL, lift: (k, i) => (i * 7 + k * 3) % 3 === 0 }), none = run(CUT_WORDS.slice(0, 24), { ...REAL, lift: () => true });
  const lifts = some.all.flatMap(({ w, fx, recs }) => recs.filter((r) => !r.flagged && r.i < w.length - 1 && fx.truth[r.rep][r.i].lift).map((r) => r.exit.kind));
  check('S36 partly joined and unjoined writing: every pen lift between two letters is their cut, and a dot or crossbar written after the word goes to its own letter',
    lifts.length > 60 && lifts.every((x) => x === 'lift') && some.sum.off <= 0.03 * some.sum.n && none.sum.off === 0 && none.sum.flagged <= 0.03 * none.sum.n && none.all.every(({ recs }) => recs.filter((r) => !r.flagged).every((r) => ['start', 'lift'].includes(r.entry.kind) && ['end', 'lift'].includes(r.exit.kind))) &&
    clean.all.filter((x) => x.w === 'time' || x.w === 'twill').every(({ recs }) => recs.filter((r) => 'ti'.includes(r.ch) && !r.flagged).every((r) => r.marks === 1 && r.pieces.length === 2 && r.pieces[1].stroke !== r.pieces[0].stroke)),
    JSON.stringify([some.sum, none.sum, lifts.length]));
  // one structural point
  const cuts = noisy.all.flatMap(({ w, recs }) => recs.filter((r) => !r.flagged && r.i < w.length - 1 && r.exit.kind !== 'lift').map((r) => ({ r, over: r.exit.at[1] - r.base })));
  const low = cuts.filter((x) => x.r.exit.kind === 'baseline'), top = cuts.filter((x) => x.r.exit.kind === 'top'), after = (l) => l.filter((x) => 'ovwb'.includes(x.r.ch)).length;
  check('S36 the cut is one structural point: an ordinary join is cut where it leaves her own baseline (within 0.15 of where the word rests, not of the ruled line); a join that stays up, out of o v w b, is cut across the top',
    low.length > 250 && low.filter((x) => Math.abs(x.over) <= 0.15).length > 0.95 * low.length && top.length > 60 && top.every((x) => x.over > 0.3) && after(top) > 0.9 * (after(top) + after(low)) && after(top) > 0.75 * top.length,
    `${low.length} low, median ${low.map((x) => x.over).sort((a, b) => a - b)[low.length >> 1]?.toFixed(3)}, ${low.filter((x) => Math.abs(x.over) > 0.15).length} off it; ${top.length} top, ${after(top)} after ovwb`);
  // half a join each: the same point, the same vector, and every sample exactly once
  let samples = 0, twice = 0, seams = 0, badSeams = 0;
  for (const { w, sp, recs } of [...clean.all, ...some.all]) {
    if (recs.some((r) => !r.pieces.length)) continue;
    const hit = sp.strokes.map((st) => new Array(st.samples.length).fill(0));
    for (const r of recs) for (const pc of r.pieces) for (let k = Math.ceil(pc.from); k <= Math.floor(pc.to); k++) hit[pc.stroke][k]++;
    // a cut that falls exactly on a sample shares it: that sample is the join point of both halves
    const shared = new Set(recs.flatMap((r) => r.pieces.filter((pc) => pc.to % 1 === 0 && pc.to < sp.strokes[pc.stroke].samples.length - 1).map((pc) => `${pc.stroke}/${pc.to}`)));
    hit.forEach((h, k) => h.forEach((n, i) => { samples++; if (n !== (shared.has(`${k}/${i}`) ? 2 : 1)) twice++; }));
    for (const r of recs) if (r.i < w.length - 1 && r.exit.kind !== 'lift') {
      const q = recs.find((x) => x.rep === r.rep && x.i === r.i + 1); seams++;
      if (Math.abs(r.left + r.exit.at[0] - q.left - q.entry.at[0]) > 2e-4 || r.exit.at[1] !== q.entry.at[1] || r.exit.dir !== q.entry.dir || r.exit.dir == null || r.exit.kind !== q.entry.kind) badSeams++;
    }
  }
  check('S36 the pieces reassemble: every sample of every stroke is in exactly one letter (a cut on a sample, in both), and at every join the exit of one letter and the entry of the next are the same point and vector', twice === 0 && badSeams === 0 && seams > 400, `${samples} samples, ${twice} wrong; ${seams} joins, ${badSeams} wrong`);
  // the size and height of a word are its own
  const sized = [[16, 0], [27, 0], [21, 0.35], [21, -0.3]].map(([xh, float]) => { const sf = { ...surf, xh }; let n = 0, flagged = 0, off = 0;
    CUT_WORDS.slice(0, 20).forEach((w, i) => { const fx = writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + i, float }), j = judgeCuts(K.glyphRecords(asWord(sf, w, fx), TPL), fx.truth, w.length); n += j.n; flagged += j.flagged; off += j.off; });
    return { xh, float, n, flagged, off }; });
  check('S36 a word written a third larger or a quarter smaller than the ones learned from, or a third of a letter off the line, is cut as well', sized.every((x) => x.off <= 0.04 * x.n && x.flagged <= 0.06 * x.n), JSON.stringify(sized));
  // the report: each letter beside the same letter written alone, and only beside the same letter
  const glyphs = noisy.all.flatMap(({ sp, recs }) => recs.map((rec) => ({ rec, sp }))), joinedForms = { b: 'bj', g: 'gj', y: 'yj' };
  const aloneOf = (ch, model, seed) => { const u = write(ch, 6, surf, { perRow: 6, slantMean: 20, slantSd: 2, wobble: 0.008, shapeSd: 0.02, gap: 1.6, seed, models: { [ch]: model } }); return { id: `alone-${ch}-${seed}`, promptId: `lower-${ch.charCodeAt(0).toString(16)}`, set: 'lower', text: ch, repsAsked: 6, createdAt: seed, surface: { ...surf, pxPerMm: 5.2 }, strokes: u }; };
  const A = await import(NODE_MOD['hand-alone.js'] || here('hand-alone.js'));
  const alone = A.widthsAlone({ specimens: [...[...'abcdefghiklmnopqrstuvwxy'].map((ch, i) => aloneOf(ch, joinedForms[ch] || ch, 40 + i)), aloneOf('o', 'l', 90), aloneOf('z', 'z', 91)] }, TPL);
  const report = K.cutReport(glyphs, alone), wide = report.filter((x) => x.kept >= 8 && x.aloneLike >= 4 && x.alone > 0.3);
  check('S36 the report counts every letter once, in x-heights and in the ruling\'s millimetres, and each letter cut out of a word is near as wide as the same letter written alone (0.7 to 1.8 of it, its half joins on)',
    report.reduce((a, x) => a + x.n, 0) === noisy.sum.n && report.filter((x) => x.kept).every((x) => Math.abs(x.mm / x.body - 21 / 5.2) < 1e-6) && wide.length >= 14 && wide.every((x) => x.ratio > 0.7 && x.ratio < 1.8), wide.map((x) => `${x.ch} ${x.ratio.toFixed(2)}/${x.spread.toFixed(2)}`).join(' '));
  const o = report.find((x) => x.ch === 'o');
  check('S36 a sheet that holds another letter is not compared with: six l filed as o count as written, not as like it, and move no width; of a letter in no word nothing is claimed',
    o.aloneN === 12 && o.aloneLike === 6 && K.aloneText(o) === '6 of 12' && Math.abs(o.alone - alone.get('o').width) < 1e-9 && alone.get('o').width > 0.45 && alone.get('z').like === null, JSON.stringify([alone.get('o'), alone.get('z')]));
  // never a silent guess, and never a nonsense glyph
  const called = (ink, word) => K.glyphRecords(asWord(surf, word, writeJoined(ink, 4, surf, { ...REAL, perRow: 1, seed: 5 })), TPL);
  const wrong = [['hand', 'time'], ['l', 'yarn'], ['and', 'hand'], ['loom', 'little']].map(([ink, word]) => ({ ink, word, recs: called(ink, word) })).map((x) => ({ ...x, share: K.cutSummary(x.recs).share }));
  check('S36 ink that is not the word it is called is flagged, not cut silently: hand called time, l called yarn, and called hand, loom called little', wrong.every((x) => x.share >= 0.5) && wrong[1].share === 1, wrong.map((x) => `${x.ink} as ${x.word} ${(100 * x.share).toFixed(0)}%`).join(', '));
  const lost = [called('l', 'yarn')], blank = (r) => r.flagged && r.why.join() === 'failed' && r.pieces.length === 0 && [r.width, r.body, r.left, r.entry, r.exit].every((x) => x === null) && typeof r.note === 'string';
  check('S36 a repetition that cannot be lined up fails whole: every letter is counted and flagged, with the reason and with no ink, width or vector of its own', lost.every((l) => l.length && l.every(blank)) && lost.every((l) => K.cutSummary(l).failed === K.cutSummary(l).reps && K.cutSummary(l).share === 1), lost.map((l) => l[0].note).join(' | '));
  const strange = K.glyphRecords(asWord(surf, 'and', writeJoined('and', 4, surf, { ...REAL, perRow: 1, seed: 5 })), { ...TPL, letters: new Map([...TPL.letters].map(([ch, f]) => [ch, ch === 'a' ? f.map((x) => ({ ...x, n: 0 })) : f])) });
  check('S36 a letter not learned from any word is flagged as that; its neighbours are still cut', strange.length === 12 && strange.filter((r) => r.ch === 'a').every((r) => r.why.includes('unknown')) && strange.filter((r) => r.ch === 'd' && !r.flagged).length >= 3, strange.map((r) => `${r.ch}:${r.why.join('+') || 'ok'}`).join(' '));
  // which ink is one word: a hand that joins its letters leaves no gaps inside a word to compare with
  const line = writeJoined('and', 6, surf, { ...REAL, perRow: 3, seed: 3, gap: 2.3 }), wide2 = asWord(surf, 'and', line), split = K.wordReps(wide2);
  const spread = asWord(surf, 'and', writeJoined('and', 6, surf, { ...REAL, perRow: 3, seed: 3, gap: 2.6, join: 0.6, lift: () => true }));
  check('S36 six joined words, three to a line, are six words of one stroke each, in reading order, though the page asked for four; unjoined ones too', split.length === 6 && split.every((x, k) => x.row === Math.floor(k / 3) && x.strokes.length === 1 && x.strokes[0].index === k) && K.wordReps(spread).length === 6, JSON.stringify([split.map((x) => x.strokes.map((q) => q.index)), K.wordReps(spread).length]));
  // the same pen events handed over twice
  const doubled = (w) => ({ ...w, strokes: w.strokes.map((st) => ({ samples: st.samples.flatMap((_, i) => (i % 4 ? [] : [...st.samples.slice(i, i + 4), ...(i % 12 === 0 ? st.samples.slice(i, i + 4) : [])])) })) });
  const fx = writeJoined('hand', 4, surf, { ...REAL, perRow: 1, seed: 8 }), once = RD.withoutRepeats(asWord(surf, 'hand', doubled(fx))), plain = RD.withoutRepeats(asWord(surf, 'hand', fx)), extra = doubled(fx).strokes.reduce((a, st) => a + st.samples.length, 0) - fx.strokes.reduce((a, st) => a + st.samples.length, 0);
  check('S36 groups of samples recorded twice are taken once: the ink is sample for sample the same as without them, their number is kept, and ink without any is not touched', extra > 100 && JSON.stringify(once.strokes.map((st) => st.samples)) === JSON.stringify(plain.strokes.map((st) => st.samples)) && once.repeats === extra && !plain.repeats && plain.strokes.every((st, i) => st.samples === fx.strokes[i].samples) && RD.withoutRepeats(once) === once, `${extra} doubled`);
  // what is learned
  const again = await M.learnModels(CUT_WORDS.map((w, i) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + i }))).reverse()), packed = M.unpackModels(JSON.parse(JSON.stringify(M.packModels(TPL))));
  check('S36 the same words teach the same letters, whatever order they come in, and what is kept between visits is exactly what was learned', again.key === TPL.key && packed.key === TPL.key && JSON.stringify([...packed.letters].map(([c, f]) => [c, f.map((x) => [...x.m, ...x.iv, ...x.lg, x.wm, x.ws, x.pc])])) === JSON.stringify([...TPL.letters].map(([c, f]) => [c, f.map((x) => [...x.m, ...x.iv, ...x.lg, x.wm, x.ws, x.pc])])), `${TPL.key} ${again.key}`);
  // the record on the specimen and in the export
  const { sp } = clean.all[1], kept = K.withCuts(sp, TPL);
  const doc = C.specimenRecord(sp, {}, TPL), stored = { ...kept, glyphs: [{ ch: 'x', marker: true }] };
  check('S36 the specimen export carries every letter with its pieces, its entry and exit vectors and whether it is flagged; an isolated letter carries none',
    doc.cutVersion === K.CUT_VERSION && doc.cutVersion === 3 && doc.cutModels === kept.cutModels && doc.glyphs.length === 12 && doc.glyphs.every((g) => g.pieces.length && g.entry.at.length === 2 && g.exit.at.length === 2 && Number.isFinite(g.entry.dir) && Number.isFinite(g.exit.dir) && g.flagged === false) &&
    !('glyphs' in C.specimenRecord({ ...asWord(surf, 'a', { strokes: write('a', 4, surf, {}) }), set: 'lower', promptId: 'lower-61' })));
  check('S36 glyphs stored by this version are read as stored; another version\'s, ones cut with other letters, or before a correction, are cut again; with no letters learned a stale word has none', K.glyphRecords(stored, TPL)[0].marker === true && K.glyphRecords({ ...stored, cutVersion: 2 }, TPL).length === 12 && K.glyphRecords({ ...stored, cutModels: 'x' }, TPL).length === 12 && K.glyphRecords({ ...stored, cuts: [{ strokes: [0], out: true }] }, TPL).length === 12 && K.glyphRecords({ ...stored, cutVersion: 2 }).length === 0);
}

/* S41: her corrections (hand-fix.js, hand-read.js, docs/hand-cut-3-plan.md). A cut is a sample of a stroke; a stroke is
   given to a letter whole; both are the truth afterwards. */
async function partFortyOne() {
  const F = await import(NODE_MOD['hand-fix.js'] || here('hand-fix.js'));
  const K = await import(NODE_MOD['hand-cut.js'] || here('hand-cut.js'));
  const M = await import(NODE_MOD['hand-models.js'] || here('hand-models.js'));
  const RD = { ...(await import(NODE_MOD['hand-read.js'] || here('hand-read.js'))), ...(await import(NODE_MOD['hand-samples.js'] || here('hand-samples.js'))) };
  const surf = surfaceFor(4, 21), TPL = await wordModels();
  // a stem written up and straight back down the same line, then on to the right: two strands of ink in one place
  const up = Array.from({ length: 21 }, (_, i) => [0, i / 10]), path = [...up, ...[...up].reverse().slice(1), ...Array.from({ length: 20 }, (_, i) => [(i + 1) / 10, 0])];
  const st = (index, uv) => ({ index, uv, bb: { x0: Math.min(...uv.map((q) => q[0])), x1: Math.max(...uv.map((q) => q[0])), y0: Math.min(...uv.map((q) => q[1])), y1: Math.max(...uv.map((q) => q[1])) } });
  const w = F.walkOf([st(0, path)]);
  let c = [10], dir = 0;
  for (const v of [1.2, 1.5, 1.8, 2, 1.8, 1.5, 1.2, 1]) { const n = F.slide(w, c, 0, [0.02, v], { dir }); dir = Math.sign(n - c[0]) || dir; c = [n]; }
  const back = F.slide(w, [12], 0, [0, 0.9], { dir: 1 });
  check('S41 a cut is dragged along the pen\'s own path: up a stem, over its tip and down the same line, it goes on to the second strand; turned round before the tip, it comes back down the first; it is always a sample of the stroke', c[0] === 30 && back === 9 && Number.isInteger(c[0]), `${c[0]} ${back}`);
  check('S41 it is never pulled across a loop, nor past its neighbours: with the pointer on the far strand it stays within reach along the ink', F.slide(w, [3], 0, [1.9, 0]) <= 3 + 12 && F.slide(w, [5, 10], 0, [0, 1.5]) < 10 && F.nudge(w, [5, 6], 0, 1) < 6, `${F.slide(w, [3], 0, [1.9, 0])}`);
  // "tin": t and i joined, a lift, n; then the crossbar and the dot
  const bar = [[-0.3, 1.2], [0.1, 1.2], [0.5, 1.2]], dot = [[1, 1.6], [1.05, 1.6]], body = path.map(([u, v]) => [u * 0.5, v]), n = [[2, 1], [2, 0.5], [2, 0], [2.2, 0.6], [2.4, 1], [2.6, 0.5], [2.6, 0]];
  const rep = { strokes: [st(0, body), st(1, n), st(2, bar), st(3, dot)] };
  const s = F.startOf(rep, 'tin', { at: [[0, 50], [1, 0]], own: [[2, 0], [3, 1]] });
  check('S41 a pen lift between two letters is known for one, and a cut in a stroke is not', F.isLift(s.walk, s.cuts[1]) && !F.isLift(s.walk, s.cuts[0]) && JSON.stringify(F.kept(s)) === JSON.stringify({ at: [[0, 50], [1, 0]], own: [[2, 0], [3, 1]] }), JSON.stringify(F.kept(s)));
  const g = F.assign(rep, s, 2, 1), lost = F.assign(rep, s, 1, 0), late = { strokes: [st(0, body), st(1, bar), st(2, n)] }, L0 = F.startOf(late, 'tin', { at: [[0, 50], [1, 0]], own: [] }), L1 = F.assign(late, L0, 1, 0);
  check('S41 a whole stroke is given to a letter with no cut moved: the crossbar to i; a stroke of the line given back to an earlier letter leaves the line, and the letter it was taken for begins at the next stroke',
    g.own.get(2) === 1 && g.cuts.join() === s.cuts.join() && L1 && L1.own.get(1) === 0 && F.isLift(L1.walk, L1.cuts[1]) && F.kept(L1).at[1].join() === '2,0' && (lost === null || F.inkOfLetter(rep, lost, 2).length > 0), JSON.stringify([F.kept(g), L1 && F.kept(L1)]));
  // whatever is done, every letter has ink and every sample one letter
  let tried = 0, broken = 0;
  // the last of them: a stroke that is a whole letter, given away with another letter after it
  const four = { strokes: [st(0, body), st(1, n), st(2, n.map(([u, v]) => [u + 2, v]))] }, F0 = F.startOf(four, 'tinn', { at: [[0, 50], [1, 0], [2, 0]], own: [] });
  for (const [base, R, word] of [[s, rep, [0, 1, 2]], [L0, late, [0, 1, 2]], [F0, four, [0, 1, 2, 3]]]) { let seen = [base];
    for (let depth = 0; depth < 3; depth++) seen = seen.flatMap((x) => R.strokes.flatMap((q) => word.map((j) => F.assign(R, x, q.index, j)).concat(F.inLine(R, x, q.index)))).filter((x) => { if (!x) return false; tried++;
      const ink = word.map((j) => F.inkOfLetter(R, x, j)), total = R.strokes.reduce((a, q) => a + q.uv.length, 0), have = ink.flat().reduce((a, r) => a + r.length, 0), seams = x.cuts.filter((i) => !F.isLift(x.walk, i)).length;
      if (ink.some((l) => !l.length) || x.cuts.some((i, k) => i <= (k ? x.cuts[k - 1] : 0)) || have !== total + seams) broken++; return true; }).slice(0, 40); }
  check('S41 after any three strokes given anywhere, every letter still has ink and every sample is in one letter (the one a cut stands on, in both)', tried > 500 && broken === 0, `${tried} tried, ${broken} broken`);
  // what she says is what is cut, whatever the page would have done
  const fx = writeJoined('hand', 4, surf, { ...REAL, perRow: 1, seed: 21 }), sp = asWord(surf, 'hand', fx), reps = K.wordReps(sp), before = K.glyphRecords(sp, TPL);
  const at = K.beginnings(before.filter((x) => x.rep === 1)).map(([k, i]) => [k, Math.round(i) + 9]), mine = RD.withCorrection(RD.withCorrection(sp, reps[1], { at, own: [], when: 1 }), reps[2], { out: true, when: 2 }), after = K.glyphRecords(mine, TPL), of = (l, k) => l.filter((x) => x.rep === k);
  check('S41 a corrected word is cut exactly where she put it, is hers, and is never flagged; the others are as they were; one left out counts for nothing',
    JSON.stringify(K.beginnings(of(after, 1))) === JSON.stringify(at) && of(after, 1).every((x) => x.by === 'her' && !x.flagged) && JSON.stringify(of(after, 0)) === JSON.stringify(of(before, 0)) && of(after, 2).every((x) => x.flagged && x.why.join() === 'out' && !x.pieces.length) && K.cutSummary(after).glyphs === 12, JSON.stringify([at, K.beginnings(of(after, 1))]));
  const tw = asWord(surf, 'time', writeJoined('time', 4, surf, { ...REAL, perRow: 1, seed: 4 })), tr = K.wordReps(tw)[0], tb = K.glyphRecords(tw, TPL).filter((x) => x.rep === 0), marks = tb.flatMap((x) => x.pieces.slice(x.pieces.length - x.marks).map((q) => [q.stroke, x.i]));
  const swap = K.glyphRecords(RD.withCorrection(tw, tr, { at: K.beginnings(tb).map(([k, i]) => [k, Math.round(i)]), own: marks.map(([k]) => [k, 3]), when: 1 }), TPL).filter((x) => x.rep === 0);
  check('S41 a dot and a crossbar go to the letter she gave them, not to the nearest one', marks.length === 2 && swap[3].marks === 2 && swap[0].marks === 0 && swap[1].marks === 0 && marks.every(([k]) => swap[3].pieces.some((q) => q.stroke === k)), JSON.stringify([marks, swap.map((x) => x.marks)]));
  // and it teaches: the same word cut by hand in a way the page would not, eight times over
  const words = CUT_WORDS.slice(0, 16).map((x, i) => asWord(surf, x, writeJoined(x, 4, surf, { ...REAL, perRow: 1, seed: 11 + i })));
  const m0 = await M.learnModels(words), shift = words.map((x) => (/^(and|hand)$/.test(x.text) ? K.wordReps(x).reduce((a, q, k) => RD.withCorrection(a, q, { at: K.beginnings(K.glyphRecords(x, m0).filter((z) => z.rep === k)).map(([z, i]) => [z, Math.round(i) + 14]), own: [], when: 1 }), x) : x));
  const m1 = await M.learnModels(shift), wOf = (m) => Math.max(...m.letters.get('d').map((f) => (f.n ? f.wm : 0)));
  check('S41 a correction teaches: her cuts change what the letter is taken to be, and letters learned before one are not good any more', m1.key !== m0.key && !M.stillGood(m0.basis, m1.basis) && M.stillGood(m0.basis, M.basisOf(words)) && wOf(m1) < wOf(m0), `d ${wOf(m0).toFixed(2)} → ${wOf(m1).toFixed(2)}`);
}

/* S37: which words to write next (hand-coverage.js). Every class and count is written down here. */
async function partThirtySeven() {
  const V = await import(NODE_MOD['hand-coverage.js'] || here('hand-coverage.js'));
  const K = await import(NODE_MOD['hand-cut.js'] || here('hand-cut.js'));
  const W = await import(here('hand-words.js'));
  const X = await import(NODE_MOD['hand-context.js'] || here('hand-context.js'));
  const cc = X.contextClasses([]);
  check('S37 a cell is a letter, how the one before is left and how the one after is entered; the start and the end of a word are contexts of their own; a letter never measured, and an entry when none was, is said to be so',
    V.cellsOf('Eva', cc).join(' ') === 'E|start|any v|none|any a|x3|end' && V.cellsOf('yarn', cc).join(' ') === 'y|start|any a|x2|any r|x1|any n|x3|end' &&
    V.cellsOf('it', { exit: { of: new Map([['i', 'x1']]) }, entry: { classes: [{}], of: new Map([['t', 'n2']]) } }).join(' ') === 'i|start|n2 t|x1|end' && V.cellText('a|x3|any', cc) === 'after an exit at 0.72, before another letter', V.cellsOf('yarn', cc).join(' '));
  const surf = surfaceFor(4, 21), good = { perRow: 1, slantMean: 20 }, TPL = await wordModels();
  const sp = (w, seed, o = {}, x = {}) => asWord(surf, w, writeJoined(w, 4, surf, { ...good, seed, ...o }), { createdAt: seed, ...x });
  const bad = { ...asWord(surf, 'time', writeJoined('hand', 4, surf, good)), createdAt: 9 };
  const cov = V.coverageOf([sp('and', 1), sp('and', 2), bad, sp('th', 3, {}, { set: 'joins' }), sp('Th', 4, { models: { T: 't' } }, { set: 'caps' })], TPL);
  check('S37 only whole words and only clean cuts count: two "and" fill a|start|any with 8, a misread word fills nothing and is counted as flagged, "th" and "Th" are not words',
    cov.have.get('a|start|any') === 8 && cov.have.size === 3 && !cov.have.get('t|start|any') && cov.flagged.get('t|start|any') === 4 && cov.glyphs.length === 40, JSON.stringify([...cov.have]));
  // the set cover on a vocabulary small enough to work out by hand
  // every letter written often enough, so that only the contexts decide (S45 is about the letters)
  const none = { have: new Map(), flagged: new Map(), words: new Set(), glyphs: [...'abcdefghijklmnopqrstuvwxyz'].flatMap((ch) => Array.from({ length: 12 }, () => ({ rec: { ch, flagged: false } }))) };
  const small = V.vocabulary([[], ['an', 'and', 'hand', 'zoo'], [], []]);
  const all = V.proposeWords(small, none, Infinity);
  const need = new Map(); for (const v of small) for (const c of v.cells) need.set(c, 0);
  for (const x of all) for (const c of V.cellsOf(x.w, cc)) need.set(c, need.get(c) + V.WORD_REPS);
  check('S37 run to the end, the words chosen fill every cell to 8 and not one is chosen that adds nothing', [...need.values()].every((n) => n >= V.CELL_N) && all.every((x) => x.adds > 0) && V.CELL_N === 8 && V.WORD_REPS === 4, `${all.map((x) => x.w).join(' ')} → ${Math.min(...need.values())}`);
  const covered = { ...none, have: new Map([...new Set(['an', 'and', 'hand'].flatMap((w) => V.cellsOf(w, cc)))].map((c) => [c, 8])), words: new Set(['an', 'and', 'hand']) };
  check('S37 a covered cell asks for nothing: with an, and, hand full, only zoo is left', V.proposeWords(small, covered, Infinity).every((x) => x.w === 'zoo'), V.proposeWords(small, covered, Infinity).map((x) => x.w).join(' '));
  const tie = V.proposeWords(V.vocabulary([[], ['nonunions', 'on'], [], []]), none, 1)[0], rare = V.proposeWords(V.vocabulary([[], ['met'], [], ['net']]), none, 1)[0];
  check('S37 short before long and common before rare, the gain a letter being equal', tie.w === 'on' && rare.w === 'met', `${tie.w} ${rare.w}`);
  // the real list
  const vocab = V.vocabulary(W.WORD_TIERS), first = V.proposeWords(vocab, none);
  const own = new Set(W.WORD_TIERS[0]);
  const asked = 'Dear Eva love yours thank you Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December'.split(' ');
  check('S37 her own vocabulary is in: Dear, Eva, love, yours, thank, you, every day and month, and the materials words; one word in three of a list is hers while any is unwritten',
    asked.every((w) => own.has(w)) && ['linen', 'twill', 'selvedge', 'yarn', 'weft'].every((w) => own.has(w)) && first.length === V.SESSION_WORDS && first.filter((x) => own.has(x.w)).length >= 4, first.map((x) => x.w).join(' '));
  check('S37 every word on the list is one word, no word twice, and every letter and capital can be reached', new Set(W.WORD_TIERS.flat()).size === W.WORD_TIERS.flat().length && W.WORD_TIERS.flat().every(V.isWord) && new Set(vocab.flatMap((v) => v.cells.map((c) => c[0]))).size === 52);
  const struck = V.vocabulary(W.WORD_TIERS, { struck: [first[0].w, first[1].w], added: ['Netlify', 'selvage', 'two words'] });
  const after = V.proposeWords(struck, none);
  check('S37 a struck word is never proposed again and is replaced; a word she adds is hers, a phrase is refused', after.length === V.SESSION_WORDS && !after.some((x) => x.w === first[0].w || x.w === first[1].w) && struck.find((v) => v.w === 'Netlify').tier === 0 && !struck.some((v) => v.w.includes(' ')), after.map((x) => x.w).join(' '));
  const st = V.coverageState(small, covered), st0 = V.coverageState(small, none), cells = new Set(small.flatMap((v) => v.cells));
  check('S37 what is uncovered is always said: cells full, cells left, and how many words remain by the same choice', st.total === cells.size && st.total - st.full === new Set(V.cellsOf('zoo', cc)).size && st.remaining === V.proposeWords(small, covered, Infinity).length && st0.full === 0 && st0.letters.reduce((n, l) => n + l.missing.length, 0) === cells.size &&
    /still uncovered/.test(V.stateLine(st)) && new RegExp(`about ${st.remaining} more word`).test(V.stateLine(st)), V.stateLine(st));
  // the advice on n: the same writing, first with the neighbours changing the letter, then not
  const words = ['an', 'and', 'can', 'van', 'any', 'many', 'pan', 'wan'];
  const spread = (o) => V.adviseN(V.coverageOf(words.flatMap((w, i) => [sp(w, 100 + i, o), sp(w, 200 + i, o)]), TPL));
  const calm = spread({ shapeSd: 0.01, wobble: 0.004 }), wild = spread({ shapeSd: 0.06, wobble: 0.01 });
  check('S37 the variance speaks: noisier writing needs more examples a cell than steady writing with the same joins; with too few cells it says so and gives no number',
    calm.ready && wild.ready && calm.n >= 1 && (wild.n == null || wild.n > calm.n) && wild.within > calm.within && V.adviseN(none).ready === false && !/takes \d/.test(V.adviceLine(V.adviseN(none))), `steady ${calm.n} (${calm.within.toFixed(3)} within, ${calm.across.toFixed(3)} across), noisy ${wild.n} (${wild.within.toFixed(3)}, ${wild.across.toFixed(3)})`);
  check('S37 the advice\'s own arithmetic: n = 4 within² / (across² − within²), rounded up; none when the neighbours change nothing', [calm, wild].every((a) => {
    const e2 = a.across ** 2 - a.within ** 2;
    return a.n === (e2 > 0 ? Math.max(1, Math.ceil(4 * a.within ** 2 / e2)) : null);
  }) && (wild.n == null || wild.n > 1), `steady ${calm.n}, noisy ${wild.n}`);
  const sum = K.cutSummary(cov.glyphs.map((g) => g.rec));
  check('S37 the flagged fraction is reported with its reasons', sum.flagged === 16 && Math.abs(sum.share - 0.4) < 1e-9 && /40 letters cut out of your words; 16 \(40%\) flagged and not counted: .* Of 12 written repetitions, 4 could not be lined up at all\./.test(V.cutLine(sum)), V.cutLine(sum));
}

/* Her letters in words, for the classes: glyph records made from the FIXTURE's own account of where each letter gave way to
   the next (writeJoined's truth), never by the cutter. Every small letter has three clean examples a side or more. */
const CLASS_WORDS = ['abacus', 'quick', 'jumped', 'over', 'lazy', 'dogs', 'box', 'wife', 'kept', 'vexing', 'zebra', 'squid', 'judge', 'hijack', 'majors', 'oxen', 'text', 'size', 'dozen', 'quilt', 'equal', 'flock', 'work', 'yoke', 'symbol', 'grow', 'than', 'why', 'five', 'bravely', 'crowd', 'known', 'myth', 'coffee'];
function glyphsFromTruth(words, { reps = 2, seed = 3, lift = () => false, ...o } = {}) {
  const surf = surfaceFor(4, 21);
  return words.flatMap((w, q) => {
    const W = writeJoined(w, reps, surf, { perRow: 1, slantMean: 24, wobble: 0.004, shapeSd: 0.02, seed: seed + q, lift: (k, i) => lift(w, i), ...o }), sp = { id: `truth-${w}`, text: w, surface: surf, strokes: W.strokes };
    return Array.from({ length: reps }, (_, rep) => rep).flatMap((rep) => [...w].map((ch, i) => {
      const base = surf.baselines[rep], ink = W.drawn[rep][i], inn = i ? W.truth[rep][i - 1] : null, out = i < w.length - 1 ? W.truth[rep][i] : null;
      const end = (stroke, s, kind) => { const l = W.strokes[stroke].samples, p = l[Math.max(0, s - 1)], q2 = l[Math.min(l.length - 1, s + 1)]; return { kind, at: [0, (base - l[s][1]) / 21], dir: (Math.atan2(p[1] - q2[1], q2[0] - p[0]) * 180) / Math.PI }; };
      // where a join from under the line comes up through it, else where the letter before stopped
      const meet = (j) => { const v = (k) => (base - W.strokes[j.stroke].samples[k][1]) / 21; let k = j.from; while (k < j.to && v(k) < -0.05) k++; return k; };
      const joint = (j) => end(j.stroke, meet(j), (base - W.strokes[j.stroke].samples[meet(j)][1]) / 21 > 0.35 ? 'top' : 'baseline'), last = ink.filter((d) => d.from > 0 || d.to > 0).slice(-1)[0];
      const from = inn && !inn.lift ? { stroke: inn.stroke, s: meet(inn) } : { stroke: ink[0].stroke, s: ink[0].from };
      return { sp, rec: { ch, i, rep, word: w, base: 0, size: 1, flagged: false, why: [], pieces: [{ stroke: from.stroke, from: from.s, to: ink[0].to }], entry: inn && !inn.lift ? joint(inn) : end(from.stroke, from.s, i ? 'lift' : 'start'), exit: out && !out.lift ? joint(out) : end(last.stroke, last.to, out ? 'lift' : 'end') } };
    }));
  });
}
let classGlyphs = null;
const inWords = () => (classGlyphs = classGlyphs || glyphsFromTruth(CLASS_WORDS));
/* S39: the context classes (hand-context.js, docs/hand-context-in-words-plan.md). The expected groups are read off
   the fixture's own letter models by hand: where a letter stops, and how tall the next one is. */
async function partThirtyNine() {
  const X = await import(NODE_MOD['hand-context.js'] || here('hand-context.js')), V = await import(NODE_MOD['hand-coverage.js'] || here('hand-coverage.js')), SL = await import(NODE_MOD['hand-slots.js'] || here('hand-slots.js'));
  const sets = (cl) => cl.map((c) => c.letters.join('')).join(' '), near = (a, b, tol) => Math.abs(a - b) <= tol, abc = [...'abcdefghijklmnopqrstuvwxyz'];
  // a browser with no words: Eva's ruling and her table (Dec 25)
  const t = X.contextClasses([]);
  check('S39 her own figures, in a browser with none of her words: r leaves by the top with v w o b, p is with the baseline letters, i j t x are not in the table, nothing is claimed about entries',
    t.source === 'table' && t.exit.of.get('r') === t.exit.of.get('v') && t.exit.of.get('r') === t.exit.of.get('o') && t.exit.of.get('b') === t.exit.of.get('w') && t.exit.of.get('w') === t.exit.of.get('r') &&
    t.exit.of.get('p') === t.exit.of.get('a') && t.exit.of.get('p') !== t.exit.of.get('g') && [...'ijtx'].every((c) => !t.exit.of.has(c)) && t.entry.classes.length === 0 && /fewer than 20/.test(X.classReport(t).head), sets(t.exit.classes));
  // from words
  const mine = inWords(), c = X.contextClasses(mine), row = (s, ch) => c[s].rows.find((r) => r.ch === ch), same = (s, l) => new Set([...l].map((ch) => c[s].of.get(ch))).size === 1;
  check('S39 from her letters in words: every small letter has a class on both sides, i j t and x with the rest, and nothing was written alone', c.source === 'words' && abc.every((ch) => c.exit.of.has(ch) && c.entry.of.has(ch)), `${sets(c.exit.classes)} | ${sets(c.entry.classes)}`);
  check('S39 how a letter is left is where it joins the next: b o r v w at the top, apart from every letter that joins from the baseline', same('exit', 'borvw') && [...'acdehiklmntu'].every((ch) => c.exit.of.get(ch) !== c.exit.of.get('o')) && row('exit', 'o').h > 0.6 && near(row('exit', 'n').h, 0, 0.1), c.exit.rows.map((r) => `${r.ch} ${r.h.toFixed(2)}`).join(' '));
  const sags = glyphsFromTruth(['why', 'who', 'obvl', 'oh'], { dip: 0.2 }).filter((g) => 'hl'.includes(g.rec.ch)).map((g) => X.joinsOf(g).into);      // the join sags across the top, then climbs
  check('S39 how a letter is entered is its own: b f h k l are climbed into to their full height and the small letters to theirs, whatever stands before', same('entry', 'bfhkl') && same('entry', 'aceimnorsuvwxz') && sags.length >= 8 && sags.every((e) => near(e.h, 2, 0.15)) && c.entry.of.get('h') !== c.entry.of.get('e') && near(row('entry', 'h').h, 2, 0.15) && near(row('entry', 'e').h, 1, 0.15), c.entry.rows.map((r) => `${r.ch} ${r.h.toFixed(2)}`).join(' '));
  const after = (ch, l) => mine.filter((g) => g.rec.ch === ch && l.includes(g.rec.word[g.rec.i - 1])).map((g) => X.joinsOf(g).into), low = glyphsFromTruth(['the', 'he', 'ne']).filter((g) => g.rec.ch === 'e' && g.rec.i).map((g) => X.joinsOf(g).into), high = glyphsFromTruth(['we', 'oe', 've']).filter((g) => g.rec.ch === 'e' && g.rec.i).map((g) => X.joinsOf(g).into);
  check('S39 where two letters meet is one point, so the height there is not the next letter\'s: an e after an o and an e after an h are climbed into alike, and only the join from the baseline says which way it sets off', [...low, ...high].every((e) => near(e.h, 1, 0.12)) && low.every((e) => e.dir > 15) && high.every((e) => e.dir === null), JSON.stringify([low[0], high[0]]));
  // each neighbour once: an e joins an l more steeply than it joins the small letters, and hers would be mostly "el"
  const more = Array.from({ length: 60 }, (_, k) => glyphsFromTruth(['el'], { seed: 200 + k })).flat(), many = X.contextClasses([...mine, ...more]), of = (cc, ch) => cc.exit.rows.find((r) => r.ch === ch), steep = of(X.contextClasses([...mine.filter((g) => g.rec.ch !== 'e'), ...more]), 'e').dir;
  check('S39 each different neighbour counts once: 120 more "el" leave the way an e is left where it was', of(many, 'e').n === of(c, 'e').n + 120 && steep - of(c, 'e').dir > 6 && Math.abs(of(many, 'e').dir - of(c, 'e').dir) < 0.35 * (steep - of(c, 'e').dir), JSON.stringify([of(c, 'e').dir, of(many, 'e').dir, steep]));
  // a pen lifted, a letter hardly written, a doubtful cut
  const up = X.contextClasses([...mine, ...glyphsFromTruth(['Tea', 'The', 'To'], { lift: (w, i) => i === 0 }), ...glyphsFromTruth(['Nan'], { reps: 1 })]), lifted = up.exit.classes.find((k) => k.capitals && k.capitals.includes('T'));
  check('S39 a letter the pen is lifted after is a class of its own, said as such, and a capital with one example takes the nearest class and is named', lifted && /pen is lifted/.test(lifted.text) && lifted.letters.length === 0 && lifted.capitals.join('') === 'T' && up.exit.of.get('N') === up.exit.of.get('o') && up.exit.few.join('') === 'N' && /^N: under 3 clean/m.test(X.classReport(up).notes.join('\n')) && up.entry.of.get('h') === up.entry.of.get('b'), JSON.stringify([up.exit.classes.map((k) => [k.id, k.letters.join(''), (k.capitals || []).join('')]), up.exit.few]));
  const off = X.contextClasses([...mine, ...glyphsFromTruth(['ho', 'hu'], { models: { h: 'x' } }).map((g) => ({ ...g, rec: { ...g.rec, flagged: true } }))]);
  check('S39 a doubtful cut says nothing about a class', off.key === c.key && off.exit.rows.find((r) => r.ch === 'h').n === row('exit', 'h').n);
  const rep = X.classReport(c), top = rep.exits.find((k) => k.letters.includes('v'));
  check('S39 what moved is said, letter by letter: t and i were not classed, g was with the higher ones', /\bi\b[^;]*: not classed before/.test(rep.exits.map((k) => k.note).join('; ')) && /g: counted as left at 0\.72 before/.test(rep.exits.map((k) => k.note).join('; ')) && top.note === 'none moved' && /Derived from your words: \d+ places/.test(rep.head), rep.exits.map((k) => `${k.letters.join('')}: ${k.note}`).join(' | '));
  // the grouping itself, on written-down letters
  const g = (rows) => sets(X.groupLetters(rows.map(([ch, h, dir]) => ({ ch, h, dir })), { h: 0.1, dir: 15 }, 3).classes);
  check('S39 height and direction count together: one height, two directions are two classes; one direction, two heights are two classes',
    g([['a', 0, -60], ['b', 0.02, -65], ['c', 0.01, 60], ['d', 0.03, 55], ['e', 0.8, 58], ['f', 0.82, 62]]).split(' ').sort().join() === 'ab,cd,ef', g([['a', 0, -60], ['b', 0.02, -65], ['c', 0.01, 60], ['d', 0.03, 55], ['e', 0.8, 58], ['f', 0.82, 62]]));
  // the whole way: words written, cut by the page's own cutter, classed, counted
  const surf = surfaceFor(4, 21), TPL = await wordModels(), cov = V.coverageOf(CUT_WORDS.map((w, i) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + i }), { createdAt: i })), TPL), cs = cov.classes, got = (side, ch) => cs[side].of.get(ch);
  check('S39 the same from words the page has cut: b o r v w are left at the top, b h l are entered tall, and the cells are counted by those classes', cs.source === 'words' && [...'orvw'].every((ch) => !cs.exit.of.has(ch) || got('exit', ch) === got('exit', 'o')) && got('exit', 'n') !== got('exit', 'o') && got('entry', 'h') === got('entry', 'l') && got('entry', 'h') !== got('entry', 'e') && [...cov.have.keys()].every((k) => !/any|none/.test(k)), `${sets(cs.exit.classes)} | ${sets(cs.entry.classes)}`);
  // the cells of a letter, as a table
  const TALL = /^before b f h k l or t$/, SMALL = /^before any letter but b f h k l t$/, HIGHS = /^after b o r v or w$/, LOWS = /^after any letter but b o r v w$/;
  const ts = SL.slotsOf(['the', 'then', 'letter', 'otter', 'at', 'time'].flatMap((w) => [...w].flatMap((ch, i) => (ch === 't' ? Array.from({ length: 5 }, (_, rep) => ({ rec: { ch, word: w, i, rep, flagged: false }, sp: { id: w } })) : []))), c), grid = SL.gridOf(ts), at = (r, k) => { const i = grid.rows.findIndex((x) => r.test(x)), j = grid.cols.findIndex((x) => k.test(x)); return i < 0 || j < 0 ? null : grid.n[i][j]; };
  check('S39 the cells of a t, the one before down the side and the one after across: the, then first before a tall letter; the two of letter and otter told apart, one before a t and one before an e',
    at(/^first/, TALL) === 10 && at(/^first/, SMALL) === 5 && at(LOWS, TALL) === 5 && at(HIGHS, TALL) === 5 && at(LOWS, SMALL) === 10 && at(LOWS, /^last/) === 5 && at(HIGHS, SMALL) === 0 && grid.n.flat().reduce((x, n) => x + n, 0) === 40 && grid.ready.length === 2 && new RegExp(`^t, 2 cells of ${grid.n.flat().filter(Boolean).length} with 8 or more`).test(SL.gridText('t', ts)[0]), SL.gridText('t', ts).join('\n'));
  check('S39 how many clean letters stand beside one with no class is counted: none of hers in words, and with the table every one that is not last', V.noClass(mine, c) === `0 of ${mine.length} clean letters stand beside one with no class.` && V.noClass(mine, t).startsWith(`${mine.filter((g) => g.rec.i < g.rec.word.length - 1 || 'ijtx'.includes(g.rec.word[g.rec.i - 1])).length} of`), V.noClass(mine, t));
  check('S39 the same words in another order give the same classes', X.contextClasses([...mine].reverse()).key === c.key && c.key !== t.key);
}

/* S38: the chooser's letters in context (wordsByForm, showWords in hand-choose.js). */
async function partThirtyEight() {
  const CH = await import(NODE_MOD['hand-choose.js'] || here('hand-choose.js'));
  const V = await import(NODE_MOD['hand-coverage.js'] || here('hand-coverage.js'));
  const surf = surfaceFor(4, 21);
  const alone = (ch, v, model, seed) => ({ id: `${ch}${v}`, promptId: `variants-${ch.codePointAt(0).toString(16)}-${v}`, set: 'variants', text: ch, variant: v, repsAsked: 6, createdAt: seed, surface: surf, strokes: write(ch, 6, surf, { seed, perRow: 6, slantMean: 20, shapeSd: 0.02, models: { [ch]: model } }) });
  const word = (w, model, seed) => asWord(surf, w, writeJoined(w, 4, surf, { seed, perRow: 1, slantMean: 20, shapeSd: 0.03, wobble: 0.008, models: { w: model } }), { createdAt: seed });
  const forms = CH.variantUnitsOf([alone('w', 'A', 'w', 3), alone('w', 'B', 'wround', 4)]).get('w');
  const words = ['own', 'weave', 'crow', 'sweet'], TPL = await wordModels(), TPR = await wordModels({ w: 'wround' });
  const sharp = V.glyphsOf(words.map((w, i) => word(w, 'w', 20 + i)), TPL).filter((g) => g.rec.ch === 'w'), round = V.glyphsOf(words.map((w, i) => word(w, 'wround', 40 + i)), TPR).filter((g) => g.rec.ch === 'w');
  const a = CH.wordsByForm(sharp, forms), b = CH.wordsByForm(round, forms);
  check('S38 the letters in her words are sorted to the form they show, joins and all: a w written sharp in four words goes to the sharp form, a round one to the round, none to the other',
    a.byForm.get('B').length === 0 && b.byForm.get('A').length === 0 && a.byForm.get('A').length >= 12 && b.byForm.get('B').length >= 12, `sharp ${a.byForm.get('A').length}/${a.byForm.get('B').length}/${a.unsorted.length}, round ${b.byForm.get('A').length}/${b.byForm.get('B').length}/${b.unsorted.length}`);
  const twins = CH.variantUnitsOf([alone('w', 'A', 'w', 3), alone('w', 'B', 'w', 4)]).get('w');
  const t = CH.wordsByForm(sharp, twins);
  check('S38 between two forms that look alike, a letter goes to neither, and is counted', t.unsorted.length >= 0.9 * sharp.length, `${t.unsorted.length} of ${sharp.length}`);
  const flagged = CH.wordsByForm(sharp.map((g, i) => (i < 5 ? { ...g, rec: { ...g.rec, flagged: true, why: ['close'] } } : g)), forms);
  check('S38 a flagged cut is never shown as evidence', flagged.flagged === 5 && [...flagged.byForm.values()].flat().length + flagged.unsorted.length === sharp.length - 5);
  const shown = CH.showWords(a.byForm.get('A'));
  check('S38 the words shown are different ones first', new Set(shown.slice(0, 4).map((x) => x.g.rec.word)).size === 4 && shown.length <= CH.WORDS_SHOWN, shown.map((x) => x.g.rec.word).join(' '));
  const sys = CH.systemFromStore({ specimens: [] });
  const L = CH.chooseLetter('w', sys, new Map(), new Map(), sharp), M = CH.chooseLetter('w', sys, new Map([['w', forms]]), new Map(), sharp);
  check('S38 a letter she never wrote alone can still be chosen, measured on the letters in her words and said to be; one she did is measured on its isolated reps',
    L.variants.length === 1 && L.variants[0].source === 'words' && L.variants[0].words.length === sharp.length && M.variants.length === 2 && M.variants.every((x) => x.source === 'alone') && M.variants[0].m.n === 6, `${L.variants.length} ${M.variants.map((x) => x.m.n)}`);
}
/* S46: capitals, and one scale (docs/hand-capitals-and-scale-plan.md). */
// capitals as this fixture draws them: [u, v] corners, in pen order. Not the starting shapes of hand-skeleton.js: other corners, some other orders
const DRAWN_CAPITALS = {
  E: [[[0.2, 1.75], [0.02, 0.1], [0.18, 1.7], [0.75, 1.75]], [[0.12, 0.9], [0.6, 0.98]], [[0, 0.02], [0.7, 0.05]]],
  H: [[[0.15, 1.7], [0.02, 0]], [[0.85, 1.75], [0.75, 0.02]], [[0.05, 0.85], [0.85, 0.95]]],
  F: [[[0.18, 1.7], [0.02, 0.02], [0.2, 1.7], [0.85, 1.8]], [[0.1, 0.9], [0.6, 0.98]]],
  F3: [[[0.18, 1.7], [0.02, 0.02]], [[0.12, 1.72], [0.85, 1.8]], [[0.1, 0.9], [0.6, 0.98]]],      // an F in three strokes
  T: [[[0.5, 1.75], [0.4, 0]], [[0.02, 1.7], [0.95, 1.8]]],
  I: [[[0.3, 1.7], [0.2, 0]], [[0, 1.7], [0.6, 1.75]], [[-0.1, 0], [0.5, 0.02]]],
  K: [[[0.12, 1.7], [0, 0]], [[0.8, 1.75], [0.12, 0.85], [0.8, 0.02]]],
};
function capitalWord(as, rest, surf, seed, createdAt) {
  const ch = as[0], room = { ...surf, left: 20 + 2 * surf.xh }, w = writeJoined(rest, 4, room, { ...REAL, perRow: 1, seed }), out = [], ends = [], tan = Math.tan((20 * Math.PI) / 180);
  let t = 1000;
  const put = (pts) => out.push({ samples: pts.map(([x, y]) => [x, y, (t += 4), 0.5, 10, -20, 0]) });
  surf.baselines.slice(0, 4).forEach((b, r) => {
    const mine = w.strokes.filter((s) => { const y = s.samples.map((q) => q[1]), m = (Math.min(...y) + Math.max(...y)) / 2; return surf.baselines.every((c) => Math.abs(m + 0.5 * surf.xh - b) <= Math.abs(m + 0.5 * surf.xh - c)); });
    const x1 = Math.min(...mine.flatMap((s) => s.samples.map((q) => q[0]))) - 0.2 * surf.xh, lean = (st) => st.map(([u, v]) => [u + v * tan, v]), cap = DRAWN_CAPITALS[as].map(lean), right = Math.max(...DRAWN_CAPITALS[as].flat().map(([u, v]) => u + 0.4 * v * tan));
    for (const st of cap) { const pts = []; st.forEach((p, i) => { if (i) for (let k = 1; k <= 12; k++) pts.push([st[i - 1][0] + ((p[0] - st[i - 1][0]) * k) / 12, st[i - 1][1] + ((p[1] - st[i - 1][1]) * k) / 12]); else pts.push(p); }); put(pts.map(([u, v]) => [x1 + (u - right) * surf.xh, b - (v + 0.09) * surf.xh])); }
    ends.push(out.length);
    for (const s of mine) put(s.samples);
  });
  return { sp: asWord(surf, ch + rest, { strokes: out }, { createdAt }), ends };
}
async function partFortySix() {
  const M = await import(NODE_MOD['hand-models.js'] || here('hand-models.js')), K = await import(NODE_MOD['hand-cut.js'] || here('hand-cut.js')), S = await import(NODE_MOD['hand-skeleton.js'] || here('hand-skeleton.js'));
  const RC = await import(NODE_MOD['hand-recut.js'] || here('hand-recut.js')), D = await import(NODE_MOD['hand-device.js'] || here('hand-device.js')), CH = await import(NODE_MOD['hand-choose.js'] || here('hand-choose.js')), V = await import(NODE_MOD['hand-coverage.js'] || here('hand-coverage.js'));
  // 1. the capitals
  check('S46 every letter, small and capital, has a shape to start from', [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].every((ch) => (S.SKELETON[ch] || []).length && S.SKELETON[ch].every((f) => f.length && f.every((st) => st.length > 1))));
  const surf = surfaceFor(4, 21), small = CUT_WORDS.slice(0, 24).map((x, i) => asWord(surf, x, writeJoined(x, 4, surf, { ...REAL, perRow: 1, seed: 11 + i }), { createdAt: 1 + i }));
  const caps = [['E', 'nter'], ['E', 'dit'], ['H', 'int'], ['H', 'ome'], ['F', 'elt'], ['F3', 'ine'], ['F3', 'rom'], ['T', 'ime'], ['T', 'hat'], ['K', 'nit'], ['I', 'taly'], ['I', 's']].map(([c, r], i) => capitalWord(c, r, surf, 70 + i, 100 + i));
  const lib = [...small, ...caps.map((x) => x.sp)], m = await M.learnModels(lib), rows = caps.map(({ sp, ends }) => {
    const g = K.glyphRecords(sp, m); let right = 0, flagged = g.filter((x) => x.flagged).length, tbar = 0;
    for (let r = 0; r < 4; r++) { const f = g.find((x) => x.rep === r && x.i === 0), from = r ? K.wordReps(sp)[r].strokes.reduce((a, s) => Math.min(a, s.index), 1e9) : 0, want = Array.from({ length: ends[r] - from }, (_, k) => from + k); if (f && f.pieces.map((p) => p.stroke).sort((a, b) => a - b).join() === want.join() && f.pieces.every((p) => p.from % 1 === 0 && p.to % 1 === 0)) right++; if (g.some((x) => x.rep === r && x.i > 0 && x.pieces.some((p) => want.includes(p.stroke)))) tbar++; }
    return { w: sp.text, reps: K.wordReps(sp).length, n: g.length, right, flagged, tbar };
  }), sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  check('S46 a capital written in several strokes is cut from its word at the lift: all of its strokes, and no others, in at least 44 of 48', rows.every((r) => r.reps === 4) && sum('right') >= 44, JSON.stringify(rows));
  check('S46 a word that begins with a capital is not flagged for it: under 5 in 100 of its letters', sum('flagged') / sum('n') < 0.05, `${sum('flagged')} of ${sum('n')}`);
  check('S46 a bar written over a capital before the next letter is the capital\'s, whatever t comes later (Enter, Edit, Hint, Felt)', rows.filter((r) => /t/.test(r.w.slice(1))).every((r) => r.tbar === 0) && caps.slice(0, 1).every(({ sp }) => K.glyphRecords(sp, m).filter((x) => x.ch === 't').every((x) => x.flagged || x.marks === 1)), JSON.stringify(rows.map((r) => [r.w, r.tbar])));
  // which strokes are set aside as dots and crossbars, before anything is read: never the capital's
  const RD = await import(NODE_MOD['hand-read.js'] || here('hand-read.js')), its = capitalWord('I', 'ts', surf, 90, 200);
  const aside = [...caps, its].map(({ sp, ends }) => [sp.text, K.wordReps(sp).map((rep, r) => { const from = Math.min(...rep.strokes.map((x) => x.index)), own = ends[r] - from, set = RD.inkOf(rep.strokes, sp.text).splits.map((x) => x.marks.map((q) => q.st.index - from)); return { taken: set.flat().filter((x) => x < own).length, t: set[0].filter((x) => x >= own).length }; })]);
  check('S46 the bars of a capital are not set aside as crossbars, with an i or a t in the word or without; the crossbar of a t after it is (Enter, Its)', aside.every(([, l]) => l.every((x) => x.taken === 0)) && aside.filter(([x]) => /^(Enter|Its|Felt)$/.test(x)).every(([, l]) => l.every((x) => x.t === 1)), JSON.stringify(aside));
  // 2. learned from everything
  const b0 = M.basisOf(lib), one = M.basisOf([...lib, { ...small[0], id: 'one-more', createdAt: 999 }]);
  check('S46 one word more: letters learned before it are still good while a list is being written, and not once everything is to count', M.stillGood(b0, one) && !M.stillGood(b0, one, true) && M.stillGood(b0, M.basisOf(lib), true) && !M.stillGood({ ...b0, version: b0.version - 1 }, b0));
  const w = (text, createdAt) => ({ text, createdAt }), list = { at: 1000, words: ['box', 'proxy'] };
  check('S46 a list is being written until its last word is, or for twelve hours', RC.beingWritten(list, [w('box', 1001)], 2000) && RC.beingWritten(list, [w('box', 1001), w('proxy', 999)], 2000) && !RC.beingWritten(list, [w('box', 1001), w('proxy', 1002)], 2000) && !RC.beingWritten(list, [], 1000 + 13 * 3600e3) && !RC.beingWritten(null, [], 1));
  // 3. one scale: the same ink, ruled once by a borrowed 6 px per mm and once, the screen measured, by 6.6
  const cal = { outer: { pxPerMm: 6, at: 1 }, inner: { pxPerMm: 6.6, at: 2 } }, at = (xh, ppm, scale, id) => ({ id, surface: { xh, pxPerMm: ppm, cssWidth: 900, cssHeight: 700 }, scale });
  const old = at(24, 6, { key: 'inner', pxPerMm: 6, source: 'borrowed', from: 'outer' }, 'old'), now = at(26.4, 6.6, { key: 'inner', pxPerMm: 6.6, source: 'measured', from: 'inner' }, 'now'), out = at(24, 6, { key: 'outer', pxPerMm: 6, source: 'measured', from: 'outer' }, 'out');
  const k = [old, now, out].map((x) => D.toTrueScale(x, cal));
  check('S46 a sheet written on a borrowed scale is brought to the true one of its screen; one measured when it was written, or whose screen never was, stays', Math.abs(k[0] - 6 / 6.6) < 1e-12 && k[1] === 1 && k[2] === 1 && D.toTrueScale(old, { outer: cal.outer }) === 1, JSON.stringify(k));
  const px = (g) => ({ ...asWord({ ...surfaceFor(4, g.surface.xh), baselines: surfaceFor(4, 24).baselines }, 'hand', writeJoined('hand', 4, surfaceFor(4, 24), { ...REAL, perRow: 1, seed: 5 }), { createdAt: 5 }), id: g.id, scale: g.scale, surface: { ...surfaceFor(4, 24), ...g.surface } });
  const pair = [px(old), px(now)], got = pair.map((sp) => CH.glyphsOnScale(V.glyphsOf([sp], m), cal).filter((g) => g.rec.ch === 'h')), raw = pair.map((sp) => V.glyphsOf([sp], m).filter((g) => g.rec.ch === 'h'));
  const L = (l) => CH.chooseLetter('h', CH.systemOf([]), new Map(), new Map(), l, []).variants[0].m, a = got.map(L), r = raw.map(L), near = (x, y) => Math.abs(x / y - 1) < 0.02;
  check('S46 the chooser measures the same ink alike whichever scale its lines were drawn by: height, depth and the drawn shape; without the scale it would read a tenth apart',
    got[0].length > 2 && got[1].length === got[0].length && near(a[0].top, a[1].top) && near(a[0].reg.strokes[0].at(-1)[0], a[1].reg.strokes[0].at(-1)[0]) && !near(r[0].top, r[1].top), JSON.stringify([a.map((x) => x.top), r.map((x) => x.top)]));
  const drill = (x) => ({ id: x.id, promptId: 'lower-6e', set: 'lower', text: 'n', reps: 6, createdAt: 9, ...x, surface: { ...surfaceFor(3, 24), ...x.surface, baselines: surfaceFor(3, 24).baselines }, strokes: write('n', 6, surfaceFor(3, 24), { perRow: 6, seed: 3 }).map((st) => ({ pointerType: 'pen', samples: st.samples })) });
  const xs = [old, now].map((x) => CH.systemFromStore({ specimens: [drill(x)], calibrations: cal }).xh), x0 = CH.systemFromStore({ specimens: [drill(old)] }).xh, alone = [old, now].map((x) => { const u = CH.variantUnitsOf([{ ...drill(x), promptId: 'variants-6e-A', set: 'variants', variant: 'A' }], cal).get('n').get('A')[0]; return Math.max(...u.strokes.map((s) => s.bb.y1)) - Math.min(...u.strokes.map((s) => s.bb.y0)); });
  check('S46 so are the heights she is held to, and the letters written alone', near(xs[0], xs[1]) && !near(x0, xs[1]) && near(alone[0], alone[1]), JSON.stringify([xs, x0, alone]));
}

/* S48: one letter as the ideal (hand-ideal.js, docs/hand-ideal-letters-plan.md). Letters drawn here by hand, so what each
   closes and leaves open is known; then her choice of one, and the letters it is taken from in fixture words. */
async function partFortyEight() {
  const mod = (x) => import(NODE_MOD[x] || here(x));
  const I = await mod('hand-ideal.js'), CH = await mod('hand-choose.js'), V = await mod('hand-coverage.js'), M = await mod('hand-models.js'), K = await mod('hand-cut.js');
  const ring = (cx, cy, rx, ry, a = 40, b = 400) => Array.from({ length: 41 }, (_, i) => { const t = ((a + ((b - a) * i) / 40) * Math.PI) / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  const lean = (polys, deg) => polys.map((uv) => uv.map(([u, v]) => [u + v * Math.tan((deg * Math.PI) / 180), v]));
  let k = 0;
  const made = (polys, sp = `s${k}`, word = 'w') => { const u = CH.unitFrom(polys); return { id: `m${k++}`, g: { sp: { id: sp }, rec: { word, i: 0, rep: 0, ch: '' } }, unit: u, trim: u }; };
  const stem = (x, top = 1) => [[x, top], [x, 0.08], [x + 0.08, 0], [x + 0.22, 0.05]];
  const DRAWN = {
    shut: [ring(0.3, 0.5, 0.3, 0.45), stem(0.6)], open: [[[0.45, 0.9], [0.2, 0.85], [0.02, 0.45], [0.15, 0.05], [0.4, 0.05], [0.6, 0.4], [0.72, 0.9], ...stem(0.72, 0.9)]],
    loopy: [ring(0.15, 0.72, 0.15, 0.2), [[0.02, 0.6], [0.05, 0.2], [0.25, 0], [0.5, 0.2], [0.68, 0.9], ...stem(0.68, 0.9)]],
    slim: [ring(0.09, 0.62, 0.09, 0.3), [[0.02, 0.5], [0.05, 0.15], [0.2, 0], [0.42, 0.15], [0.6, 0.9], ...stem(0.6, 0.9)]],
    torn: [ring(0.25, 0.5, 0.25, 0.45), [[0.4, 0.2], [0.75, 0.2], [0.9, 1], ...stem(0.9)]], dip: [ring(0.3, 0.5, 0.3, 0.45), [[0.58, 0.45], [0.85, 1], [0.8, 0.1], [0.95, 0]]],
    cup: [[[0, 0.95], [0, 0.2], [0.15, 0], [0.4, 0.1], [0.6, 0.9], ...stem(0.6, 0.9)]], lid: [[[0, 0.8], [0, 0.2], [0.15, 0], [0.4, 0.1], [0.5, 0.75], [0.1, 0.85], [0, 0.8]], stem(0.55, 0.85)],
    eye: [[[0, 0.4], [0.5, 0.6], [0.45, 0.9], [0.2, 0.95], [0.02, 0.5], [0.1, 0.1], [0.35, 0], [0.6, 0.15]]], blind: [[[0.4, 0.9], [0.1, 0.8], [0, 0.4], [0.1, 0.05], [0.4, 0], [0.6, 0.15]]],
    post: [stem(0), [[0.05, 1.5], [0.08, 1.46]]], bowed: [[...ring(0.1, 0.7, 0.13, 0.28, 250, 610), [0.05, 0.1], [0.2, 0]], [[0.05, 1.5], [0.08, 1.46]]], tailed: [[[0, 0.9], [0.05, 0.4], [0.35, 0.4], [0.5, 0.95], [0.4, -0.6]], ring(0.25, -0.75, 0.25, 0.25)],
  };
  const said = (ch, name, deg = 0) => I.doubtsOf(ch, made(lean(DRAWN[name], deg)), deg).map((d) => d.as).join();
  const want = [['a', 'shut', ''], ['a', 'open', 'u'], ['a', 'loopy', 'ei'], ['a', 'torn', 'ei'], ['a', 'dip', ''], ['u', 'cup', ''], ['u', 'lid', 'a'], ['u', 'loopy', 'ei'], ['u', 'slim', 'ei'], ['e', 'eye', ''], ['e', 'blind', 'i or c'], ['i', 'post', ''], ['i', 'bowed', 'e'], ['c', 'blind', ''], ['c', 'eye', 'e'], ['g', 'tailed', 'y'], ['y', 'tailed', ''], ['n', 'open', '']];
  const wrong = want.flatMap(([ch, d, as]) => [0, 25, 40].filter((deg) => said(ch, d, deg) !== as).map((deg) => `${ch} ${d} at ${deg}°: ${said(ch, d, deg) || 'clear'}`));
  check('S48 what a letter could be read as is seen in its ink, upright or leaning: an a whose top is open is a u, one that begins with a closed loop, a narrow one too, is an e and an i, one whose bowl closes is an a even with a dip beside it; a u that is lidded is an a; an e without its loop, an i with one; a tail’s loop is no bowl', wrong.length === 0, wrong.join('; '));
  // nearness: to her own letters, and only to those it is mistaken for
  const jit = (polys, q) => polys.map((uv) => uv.map(([u, v], i) => [u + 0.02 * Math.sin(q * 7 + i), v + 0.02 * Math.cos(q * 5 + i)])), refs = new Map();
  for (const [ch, d] of [['n', 'cup'], ['u', 'cup'], ['b', 'cup'], ['e', 'eye']]) refs.set(ch, Array.from({ length: 12 }, (_, q) => ({ sp: `r${q}`, id: `${ch}${q}`, pts: I.pointsOf(jit(ch === 'n' ? MODELS.n : DRAWN[d], ch === 'b' ? 99 : q)) })));
  const cup = made(jit(DRAWN.cup, 99)), read = I.readingOf('n', cup, 0, refs), good = I.readingOf('n', made(jit(MODELS.n, 98)), 0, refs), few = new Map([...refs, ['n', refs.get('n').slice(0, 5)]]);
  check('S48 a letter nearer to her u than to her own n’s could be read as u; never as a letter nobody takes an n for, though it is nearer still; and with too few n’s on other sheets nothing is said', read.doubts.length === 1 && read.doubts[0].as === 'u' && read.apart < 0.9 && good.clear && good.apart > 1 && I.nearestTo('n', cup, few) === null, JSON.stringify([read, good]));
  const own = new Map([...refs, ['n', [...refs.get('n'), ...Array.from({ length: 3 }, () => ({ sp: 'mine', id: 'x', pts: I.pointsOf(jit(DRAWN.cup, 99)) }))]]]);
  check('S48 the copies written beside it on the same sheet do not vouch for it', I.readingOf('n', { ...cup, g: { ...cup.g, sp: { id: 'mine' } } }, 0, own).doubts.length === 1);
  // the kinds
  const herd = [...Array.from({ length: 60 }, (_, q) => made(jit(DRAWN.shut, q))), ...['open', 'loopy', 'eye', 'cup'].flatMap((d) => Array.from({ length: 3 }, (_, q) => Object.assign(made(jit(DRAWN[d], q)), { kind: d })))];
  const kinds = I.kindsOf(herd, 6), of = new Set(kinds.map((x) => x.x.kind || 'shut')), like = I.likeThis(herd, herd[61], 3);
  check('S48 the letters shown are the ones that differ: every one of five kinds is there though one is five times as common as the rest together, each counted for the letters it stands for', of.size === 5 && kinds.length === 6 && kinds.reduce((a, x) => a + x.like, 0) === herd.length && new Set(kinds.map((x) => x.x.id)).size === 6, JSON.stringify(kinds.map((x) => [x.x.kind, x.like])));
  check('S48 more like one is the ones nearest to it, itself first', like[0] === herd[61] && like.every((x) => x.kind === 'open'));
  // out of words, evenly over all of them, a flagged cut never
  const surf = surfaceFor(4, 21), TPL = await wordModels(), words = ['hand', 'half', 'under', 'number', 'linen', 'women'].map((w, q) => K.withCuts(asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 31 + q }), { createdAt: 1000 + q }), TPL));
  const gl = CH.glyphsOnScale(V.glyphsOf(words, TPL)), ns = gl.filter((g) => g.rec.ch === 'n'), spoilt = ns.map((g, q) => (q === 0 ? { ...g, rec: { ...g.rec, flagged: true, why: ['near'] } } : g)), clean = spoilt.filter((g) => !g.rec.flagged), some = I.examplesOf(spoilt, 6);
  check('S48 they come evenly from everything she has written, not the newest, and never from a flagged cut', some.length === 6 && new Set(some.map((x) => x.g.rec.word)).size >= 3 && some.some((x) => x.g.sp.createdAt <= 1002) && some.some((x) => x.g.sp.createdAt >= 1004) && I.examplesOf(spoilt).length === clean.length, JSON.stringify(some.map((x) => x.g.rec.word)));
  // the one she takes
  const sys = { slant: 20, slantTol: 2, capSlant: 15, capSlantTol: 2, xh: 1, asc: 2, cap: 2, desc: 1, heightTol: 0.05, own: new Map(), natural: new Map() }, ex = I.examplesOf(ns), x = ex[3], pick = I.idealEntry('n', x, sys, '2026-12-31', 1);
  const G = await mod('hand-stand.js'), back = pick.median || pick.ink, stands = G.standingOf(back, 'n'), top = stands.height, sl = (G.stemOf(back, 'n') || {}).lean;
  check('S48 what is kept is that one letter: named, with its word, its ink as she wrote it, and the same ink on her slant and height', pick.source === 'one' && pick.glyph === x.id && pick.word === x.g.rec.word && JSON.stringify(pick.ink) === JSON.stringify(x.trim.strokes.map((st) => st.uv.map((q) => q.map((c) => Math.round(c * 1000) / 1000)))) && Math.abs(top - 1) < 0.02 && Math.abs(stands.foot) < 0.01 && Math.abs(sl - 20) < 1.5 && I.isIdeal(pick) && !I.isIdeal({ source: 'words' }), JSON.stringify([top, sl, pick.word]));
  const two = I.idealEntry('n', ex[7], sys, '2026-12-31', 1), d1 = CH.mergeSpec(CH.emptySpec(), { n: pick }, sys, 1), d2 = CH.mergeSpec(d1, { n: two }, sys, 2), d3 = CH.mergeSpec(d2, { n: two }, sys, 3);
  check('S48 another one taken the same day replaces it in the file, which keeps the first in its history; the same one again changes nothing', d2.revision === d1.revision + 1 && d2.letters[0].glyph === two.glyph && d2.letters[0].history.length === 1 && d2.letters[0].history[0].glyph === pick.glyph && d3.revision === d2.revision && CH.validateSpec(d2).length === 0, JSON.stringify([d1.revision, d2.revision, d3.revision]));
  const L = CH.chooseLetter('n', sys, new Map(), new Map(), ns, [CH.glyphId(ns[0]), CH.glyphId(ns[9])]), inTwo = L.variants[1].words[0];
  check('S48 the group it came from is known by the letter itself', L.variants.length === 2 && CH.pickedForm({ ...pick, form: 1, glyph: CH.glyphId(inTwo.g) }, L) === L.variants[1].v);
  check('S48 a letter chosen as a group is not yet one letter, and is listed in the chooser’s order', I.formOnly({ u: { source: 'words' }, a: { source: 'words' }, n: pick }, CH.CHOOSE_ORDER).join('') === 'au');
  // against what she has chosen
  const cups = Array.from({ length: 12 }, (_, q) => made(jit(DRAWN.cup, q))), close = I.closeApart(cups), picks = { a: { letter: 'a', ink: jit(DRAWN.cup, 40) }, o: { letter: 'o', ink: DRAWN.shut }, u: { letter: 'u', ink: jit(DRAWN.cup, 41) }, N: { letter: 'N', ink: jit(DRAWN.cup, 42) } };
  check('S48 a letter that looks like one already chosen is said to, by its name; one that does not is not, nor its own letter, nor one of the other case', I.chosenAlike('u', cups[0], picks, close * 1.3).map((r) => r.ch).join() === 'a' && I.chosenAlike('u', cups[0], picks, null).length === 0, JSON.stringify(I.chosenAlike('u', cups[0], picks, close * 1.3)));
}

/* S47: x and X, the letters whose strokes cross (hand-cross.js, docs/hand-crossing-letters-plan.md). The letters they stand
   among were learned from words with no x in them: an x needs no learned shape. What must be found is the ink the
   fixture drew for it (`drawn`), whatever the order of its strokes. */
const X_WORDS = ['oxen', 'axle', 'next', 'taxed', 'exit', 'waxy', 'oxide', 'mixed', 'coax', 'wax'], CAP_X_WORDS = ['Xenon', 'Xavier', 'Xeno', 'Xanthic', 'Xylem', 'Xenia'];
const X_ORDERS = { x: ['x', 'xup', 'xslash', 'xlate', 'xbows', 'x1'], X: ['X', 'Xup', 'Xslash', 'Xlate'] };
const ENDS_LOW = ['x', 'x1', 'X'];                 // the last stroke comes down to the left: no letter is joined on from there
/* S49 — the page (docs/hand-page-plan.md). The fixture puts every word where it is told (writePage) and keeps the record:
   that record, and the numbers in Eva's brief, are what the reader is held to. */
const sdOf = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
/* S50: the context slots and the slant (docs/hand-slots-plan.md). Words are made up here as records; the classes are the
   ones hand-context.js derives from letters written alone, and who is in which class is read from there, not from the key. */
const aloneLetters = () => { const surf = { ...surfaceFor(2, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 }; return [...'abcdefghijklmnopqrstuvwxyz'].map((ch, i) => ({ id: `alone-${ch}`, promptId: `lower-${ch}`, set: 'lower', text: ch, repsAsked: 6, createdAt: 1 + i, surface: surf, strokes: write(ch, 6, surf, { seed: i + 1, slantMean: 24, wobble: 0.006, shapeSd: 0.02 }) })); };
async function partFifty() {
  const mod = (x) => import(NODE_MOD[x] || here(x)), SL = await mod('hand-slots.js'), SH = await mod('hand-shear.js'), CH = await mod('hand-choose.js'), X = await mod('hand-context.js'), ST = await mod('hand-store.js'), S = await import(here('hand-score.js'));
  const cc = X.contextClasses(inWords()), json = (x) => JSON.stringify(x);
  const say = (word, i, n, flagged = 0) => Array.from({ length: n + flagged }, (_, k) => ({ sp: { id: `${word}${k >> 2}`, createdAt: k }, rec: { word, i, rep: k % 4, ch: word[i], flagged: k >= n } }));
  const words = [['The', 4], ['Tea', 8], ['To', 4], ['Tag', 3], ['Try', 2, 5], ['Ten', 1]], glyphs = words.flatMap(([w, n, f]) => say(w, 0, n, f)), slots = SL.slotsOf(glyphs, cc);
  const inOf = (ch) => cc.entry.of.get(ch), wantN = new Map();
  for (const [w, n] of words) wantN.set(inOf(w[1]), (wantN.get(inOf(w[1])) || 0) + n);
  const got = new Map(slots.map((x) => [inOf(x.words.length ? x.words[0][0][1] : 'r'), x.n]));
  check('S50 the slots are her own classes: every clean T counted once, by the class of the letter after it, doubtful cuts told apart and not counted', cc.source === 'words' && cc.entry.classes.length > 1 && json([...wantN].sort()) === json([...got].sort()) && slots.reduce((a, x) => a + x.flagged, 0) === 5 && slots.every((x) => x.glyphs.every((g) => x.key.split('>')[1].includes(g.rec.word[1]) && x.key.startsWith('start>'))), json(slots.map((x) => [x.key, x.n, x.flagged])));
  check('S50 a slot is solid at 8 clean examples and offered from 4; under that it is only listed', slots.every((x) => x.solid === (x.n >= 8) && x.offered === (x.n >= 4)) && slots.some((x) => x.solid));
  const inside = SL.slotsOf([...say('sort', 2, 4), ...say('pot', 1, 4), ...say('art', 1, 4), ...say('for', 2, 4)], cc), ends = inside.map((x) => x.key.split('>'));
  check('S50 inside a word both neighbours count: how the one before is left and how the one after is entered, with the start and the end of a word their own', inside.reduce((a, x) => a + x.n, 0) === 16 && ends.some((e) => e[1] === 'end') && ends.every(([b]) => b !== 'start') && inside.every((x) => x.glyphs.every((g) => { const [b, a] = x.key.split('>'); return b.includes(g.rec.word[g.rec.i - 1]) && (a === 'end' ? g.rec.i === g.rec.word.length - 1 : a.includes(g.rec.word[g.rec.i + 1])); })), json(ends));
  // the classes numbered the other way round
  const turned = (side) => { const n = side.classes.length, id = (i) => `z${n - i}`, map = new Map(side.classes.map((c, i) => [c.id, id(i)])); return { ...side, classes: side.classes.map((c, i) => ({ ...c, id: id(i) })).reverse(), of: new Map([...side.of].map(([ch, x]) => [ch, map.get(x)])) }; };
  check('S50 a slot is named by its letters, so classes numbered anew leave every choice where it was', json(SL.slotsOf(glyphs, { ...cc, exit: turned(cc.exit), entry: turned(cc.entry) }).map((x) => x.key)) === json(slots.map((x) => x.key)) && slots.every((x) => SL.isSlotKey(x.key)));
  // the main form everywhere, until one slot is given its own
  const sys = { slant: 20, slantTol: 2, capSlant: 15, capSlantTol: 2, xh: 1, asc: 2, cap: 1.8, desc: 1, heightTol: 0.05, own: new Map(), natural: new Map() };
  const entry = (ch, glyph, polys, date = '2026-12-31') => { const m = CH.measureVariant(ch, [CH.unitFrom(polys)], sys); m.reg = CH.regularise({ ...m, overlay: { median: polys } }, sys); return { ...CH.specEntry(ch, 'A', m, date, 'one'), glyph, word: glyph.split('/')[0], at: 0, ink: polys }; };
  const lean = (polys, d, h = 1) => polys.map((st) => st.map(([u, v]) => [u + v * h * Math.tan((d * Math.PI) / 180), v * h]));
  const D0 = [[[0, 1.7], [0, 0]], [[0, 1.7], [0.45, 1.6], [0.7, 1.1], [0.7, 0.6], [0.45, 0.1], [0, 0]]].map((st) => S.resampleStep(st, 0.05)), T0 = [[[0.4, 1.7], [0.4, 0]], [[0, 1.7], [0.9, 1.7]]].map((st) => S.resampleStep(st, 0.05));
  const picks = { T: entry('T', 'The/0/0', lean(T0, 12)), D: entry('D', 'Dot/0/0', lean(D0, -3, 0.8)), n: entry('n', 'hand/0/2', lean(MODELS.n, 17)) }, before = json(picks);
  const [s1, s2] = slots.filter((x) => x.offered), one = entry('T', 'Tea/1/0', lean(T0, 2), '2027-01-01');
  let own = {};
  const atFirst = slots.every((x) => SL.ownAt(own, 'T', x.key) === null);
  own = SL.giveOwn(own, 'T', s1.key, one);
  const given = SL.ownAt(own, 'T', s1.key) === one && SL.ownAt(own, 'T', s2.key) === null && SL.ownCount(own, 'T') === 1 && SL.ownCount(own, 'D') === 0, back = SL.backToMain(own, 'T', s1.key, '2027-01-02');
  check('S50 every slot is the main form until one is given its own; that slot alone changes, it can be put back, and the main forms are never touched', atFirst && given && SL.ownAt(back, 'T', s1.key) === null && SL.ownCount(back, 'T') === 0 && SL.ownCount(own, 'T') === 1 && json(picks) === before);
  check('S50 a form chosen for neighbours no longer grouped that way is kept and listed apart; one put back is not', json(SL.earlier(SL.giveOwn(own, 'T', 'start>qz', one), 'T', slots).map((x) => x.key)) === '["start>qz"]' && SL.earlier(back, 'T', []).length === 0);
  check('S50 two browsers\' slots are joined slot by slot, this one\'s kept where both have one', (() => { const two = ST.joinSlots({ T: { [s1.key]: picks.T, [s2.key]: one }, D: { 'start>end': picks.D } }, own); return two.T[s1.key] === one && two.T[s2.key] === one && two.D['start>end'] === picks.D; })());
  // through the file
  const where = (o) => ({ own: o, slots: new Map([['T', slots], ['D', [{ key: 'start>o', n: 6 }]]]) });
  const was = CH.mergeSpec(CH.emptySpec(), picks, sys, 1), v2 = { ...was, version: 2, letters: was.letters.map(({ slots: _s, ...e }) => e) }, now = CH.mergeSpec(v2, picks, sys, 2, [], where({}));
  const bare = ({ slots: _s, ...e }) => e, T = (d) => d.letters.find((e) => e.letter === 'T'), form = (d, key) => T(d).slots.find((x) => `${x.before}>${x.after}` === key)?.form;
  check('S50 a file from before slots: every letter keeps its entry to the byte as its main form, and every slot of it uses that', CH.validateSpec(v2).length === 0 && json(now.letters.map(bare)) === json(v2.letters) && now.version === 3 && T(now).slots.length === slots.filter((x) => x.n).length && now.letters.every((e) => e.slots.every((x) => x.form === null)) && T(now).slots.every((x) => x.n === slots.find((y) => y.key === `${x.before}>${x.after}`).n) && CH.validateSpec(now).length === 0, json(CH.validateSpec(now)));
  const f1 = CH.mergeSpec(now, picks, sys, 3, [], where(own)), again = CH.mergeSpec(f1, picks, sys, 4, [], where(own)), two = { ...picks, T: entry('T', 'Ten/0/0', lean(T0, 9), '2027-01-03') }, f2 = CH.mergeSpec(f1, two, sys, 5, [], where(own)), f3 = CH.mergeSpec(f2, two, sys, 6, [], where(back)), away = CH.mergeSpec(f1, {}, sys, 7, [], null), other = CH.mergeSpec(f1, two, sys, 8, [], null);
  check('S50 a slot\'s own form is in the file beside the main one, and the same again is no new revision', f1.revision === now.revision + 1 && form(f1, s1.key).glyph === 'Tea/1/0' && T(f1).slots.filter((x) => x.form).length === 1 && json(f1.letters.map(bare)) === json(now.letters.map(bare)) && again.revision === f1.revision && CH.validateSpec(f1).length === 0, json(CH.validateSpec(f1)));
  check('S50 another main form leaves the slot\'s own where it is; a slot put back goes back in the file, which keeps what it had in its history; a browser that holds none of it takes nothing away, even with another main form', form(other, s1.key)?.glyph === 'Tea/1/0' && T(other).glyph === 'Ten/0/0' && T(f2).glyph === 'Ten/0/0' && T(f2).history.length === 1 && form(f2, s1.key).glyph === 'Tea/1/0' && form(f3, s1.key) === null && T(f3).slots.find((x) => x.history).history[0].glyph === 'Tea/1/0' && form(away, s1.key).glyph === 'Tea/1/0' && away.revision === f1.revision);
  const spoil = (f) => { const d = JSON.parse(json(f1)); f(T(d)); return CH.validateSpec(d).length; };
  check('S50 a broken slot is listed: one twice, one with no neighbours, one holding another letter', spoil((e) => e.slots.push(e.slots[0])) > 0 && spoil((e) => { e.slots[0].before = '7'; }) > 0 && spoil((e) => { e.slots.find((x) => x.form).form.letter = 'D'; }) > 0);
  // the slant, shown
  const sheared = SH.shearedPicks(picks, own), rD = sheared.find((x) => x.ch === 'D'), rT = sheared.find((x) => x.ch === 'T'), sl = (st) => S.slantOf(CH.unitFrom(st)), high = (a, b) => a.every((l, i) => l.every((q, j) => Math.abs(q[1] - b[i][j][1]) < 0.002));
  check('S50 the picks turned 8° or more, the most turned first, a slot\'s own among them: D leaned −3 and is turned to 15, the T of one slot 2 to 15; the n and the T turned less are not there', json(sheared.map((x) => x.ch)) === '["D","T"]' && rT.key === s1.key && rD.shear > rT.shear && Math.abs(rD.shear - (picks.D.params.targetSlant - picks.D.params.measured.slant)) < 0.01, json(sheared.map((x) => [x.ch, x.shear, x.key])));
  check('S50 beside each other at one height, so only the slant differs: the left one leans as she wrote it, the right one is on the system', high(rD.plain, rD.sheared) && !high(rD.plain, picks.D.ink) && Math.abs(sl(rD.sheared) - 15) < 1.5 && sl(rD.plain) < 2 && Math.abs(Math.tan((sl(rD.plain) * Math.PI) / 180) * rD.scaleY - Math.tan((picks.D.params.measured.slant * Math.PI) / 180)) < 0.03, json([sl(rD.plain), sl(rD.sheared)]));
  const { ink: _i, ...groupD } = picks.D, g2 = SH.bothWays(groupD);
  check('S50 a group\'s average, kept only as it was turned, is turned back by the same law', g2.plain.every((st, i) => st.every((q, j) => Math.abs(q[0] - rD.plain[i][j][0]) < 0.003 && Math.abs(q[1] - rD.plain[i][j][1]) < 0.003)) && json(picks) === before);
}
/* S51: a letter cut from a word, read by its stem and from where it stands (hand-stand.js, docs/hand-stem-and-height-plan.md),
   and the letter list (hand-index.js). Every letter here is drawn to a height and a lean that are written down beside it. */
const tilt = (polys, d) => polys.map((st) => st.map(([u, v]) => [u + v * Math.tan((d * Math.PI) / 180), v]));
async function partFiftyOne() {
  const mod = (x) => import(NODE_MOD[x] || here(x)), G = await mod('hand-stand.js'), CH = await mod('hand-choose.js'), SH = await mod('hand-shear.js'), IX = await mod('hand-index.js'), SL = await mod('hand-slots.js'), X = await mod('hand-context.js'), S = await mod('hand-score.js');
  const json = (x) => JSON.stringify(x), pts = (l) => l.map((st) => S.resampleStep(st, 0.04)), near = (a, b, e) => Math.abs(a - b) <= e;
  const arc = (cx, cy, rx, ry, a, b, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  // an a from inside a word: its bowl stands at 0.14, it is 0.50 high, and both ends hang in the air where its joins were taken off
  const a = pts([[[0.1, 0.34], ...arc(0.35, 0.39, 0.27, 0.25, 40, 320), [0.72, 0.62], [0.66, 0.31]]]), sa = G.standingOf(a, 'a'), old = S.heightsOf(CH.unitFrom(a));
  check('S51 an a whose ends hang in the air is as tall as its ink, 0.50, from where its bowl stands; the scoring’s reader, made for letters written alone, takes the middle of its three low points', near(sa.foot, 0.14, 0.01) && near(sa.height, 0.5, 0.01) && old.top < 0.36, json([sa, old.top]));
  const m = pts([[[0, 0.48], [0.3, 1], [0.2, 0.28], [0.75, 0.95], [0.68, 0.41], [1.15, 0.84], [1.1, 0.48]]]), sm = G.standingOf(m, 'm');
  check('S51 an m with two feet on different heights and two ends in the air: 0.72, from the lower foot', near(sm.foot, 0.28, 0.01) && near(sm.height, 0.72, 0.01) && S.heightsOf(CH.unitFrom(m)).top < 0.6, json(sm));
  const i = (dot) => pts([[[0, 0.04], [0.2, 0.68], [0.05, 0.1]], dot]), speck = [[0.5, 1.56], [0.54, 1.58]], dash = [[0.4, 1.5], [0.85, 1.6]];
  check('S51 an i is measured without its dot, and so is one whose dot was drawn as a dash longer than a speck', near(G.standingOf(i(speck), 'i').height, 0.64, 0.01) && near(G.standingOf(i(dash), 'i').height, 0.64, 0.01) && json(G.marksOf(i(dash), 'i')) === '[false,true]' && json(G.marksOf(i(dash), 'E')) === '[false,false]');
  const j = pts([[[0, 0.11], [0.4, 0.9], [0.05, -0.8], [-0.2, -0.95], [-0.3, -0.7], [0.2, 0]], [[0.7, 1.9], [0.75, 1.95]]]), q = pts([[[0.1, 0.2], ...arc(0.35, 0.5, 0.3, 0.4, 60, 330), [0.7, 0.9], [0.3, -1.6], [0.7, -0.2]]]);
  check('S51 a letter that goes below the line stands on the line, or where it turns near it: a j on 0, a q on its bowl at 0.10', G.standingOf(j, 'j').foot === 0 && near(G.standingOf(j, 'j').height, 0.9, 0.01) && near(G.standingOf(q, 'q').foot, 0.1, 0.02), json([G.standingOf(j, 'j'), G.standingOf(q, 'q')]));
  // the lean
  const D = tilt(pts([[[0, 1.9], [0, 0]], [[0, 0], [0.5, 0.05], ...arc(0.4, 0.95, 0.6, 0.9, -80, 80), [0, 1.9]]]), 12), bowl = D.map((st, k) => (k ? st.map(([u, v]) => [u - 0.42 * v, v]) : st));
  check('S51 a D leans as its stem does, 12°, whatever its bowl does; the scoring’s reader averages the two', near(G.stemOf(bowl, 'D').lean, 12, 0.5) && S.slantOf(CH.unitFrom(bowl)) < 6, json([G.stemOf(bowl, 'D').lean, S.slantOf(CH.unitFrom(bowl))]));
  const H = pts([[[0.5, 1.9], [0, 0]], [[1.7, 1.9], [0.9, 0]], [[0.3, 0.9], [1.3, 1]]]), want = [Math.atan(0.5 / 1.9), Math.atan(0.8 / 1.9)].map((x) => (x * 180) / Math.PI);
  check('S51 an H has two stems and leans between them; the pen going up again is no stem', G.stemOf(H, 'H').stems.length === 2 && near(G.stemOf(H, 'H').lean, (want[0] + want[1]) / 2, 0.6) && G.stemOf([H[0], [...H[1]].reverse()], 'H').stems.length === 1, json([G.stemOf(H, 'H'), want]));
  const S0 = tilt(pts([arc(0.5, 1.4, 0.4, 0.5, 30, 270).concat(arc(0.5, 0.45, 0.4, 0.45, 90, -150))]), 20).map((st) => st.map(([u, v]) => [0.75 * u, 0.75 * v]));
  check('S51 a letter with no stem has no lean: S Q O C G and s o c e, however straight a part of it runs; nor has one whose downstrokes all curve or are too short', [...'SQOCGsoce'].every((ch) => G.stemOf(D, ch) === null) && G.stemOf(pts([arc(0, 0.9, 0.9, 0.9, 60, 240)]), 'J') === null && G.stemOf(pts([[[0, 0.4], [0.1, 0.9], [0.05, 0.5]]]), 'a') === null);
  // put on the system
  const sys = { slant: 20, slantTol: 2, capSlant: 15, capSlantTol: 2, xh: 0.9, asc: 2, cap: 1.9, desc: 1, heightTol: 0.05, own: new Map([['i', 1.3], ['t', 1.8]]), natural: new Map() };
  const entryOf = (ch, ink, o = {}) => ({ letter: ch, form: 1, date: '2026-12-31', source: 'one', glyph: `w/0/${ch}`, word: 'word', at: 1, params: { scaleY: 2.7, shearDeg: 17, sheared: true, targetSlant: 15, targetTop: 0.9, strokes: ink.length, reps: 1, exit: { dir: 3, height: 0.1 }, measured: { top: 0.33, slant: -2, depth: 0, slantLowConfidence: false } }, ink, median: ink, ...o });
  const lift = (l, d) => l.map((st) => st.map(([u, v]) => [u, v + d])), body = (e) => e.median.filter((_, k) => !G.marksOf(e.ink, e.letter)[k]).flat().map((p) => p[1]), at = (e) => [Math.min(...body(e)), Math.max(...body(e))];
  const was = { a: entryOf('a', a), m: entryOf('m', m), i: entryOf('i', i(speck)), D: entryOf('D', lift(bowl, 0.38)), S: entryOf('S', lift(S0, 0.3)), g: entryOf('a', a, { ink: undefined }) }, before = json(was), r = CH.readPicksAgain(was, { D: { 'start>e': entryOf('D', bowl), 'start>o': { main: true, date: 'x' } } }, sys), now = r.picks;
  check('S51 read again, each stands on the line and reaches its height exactly, however far above the line it was written', r.n === 6 && [['a', 0.9], ['m', 0.9], ['i', 0.9], ['D', 1.9], ['S', 1.9]].every(([ch, h]) => near(at(now[ch])[0], 0, 0.02) && near(at(now[ch])[1], h, 0.02)), json(Object.entries(now).map(([k, e]) => [k, ...at(e.ink ? e : was.a)])));
  const bare = ({ params: _p, median: _m, ...e }) => e;
  check('S51 no choice is changed by it: the same letter, example, word, date and ink, to the byte; a group’s average, which holds no ink, and a slot put back are left as they are; and a second time does nothing', json(was) === before && Object.keys(was).every((k) => json(bare(was[k])) === json(bare(now[k]))) && now.g === was.g && r.slots.D['start>o'].main === true && CH.readPicksAgain(now, r.slots, sys).picks === now);
  const dots = [was.i.ink, now.i.median].map((l) => l[1]), gap = (l) => l[1][0][1] - Math.max(...l[0].map((p) => p[1]));
  check('S51 the dot of an i is not stretched with it: its own shape, and the gap she left under it; an i’s body is as tall as an n', near(dots[0][1][1] - dots[0][0][1], dots[1][1][1] - dots[1][0][1], 0.002) && near(gap(was.i.ink), gap(now.i.median), 0.002) && CH.classOf('i') === 'xh' && CH.classOf('j') === 'xh', json([gap(was.i.ink), gap(now.i.median)]));
  const stemAt = (e, st) => G.stemOf(st, e.letter).lean, lefts = (st) => st.flat().map((p) => p[0]), wide = (st) => Math.max(...lefts(st)) - Math.min(...lefts(st));
  check('S51 a D is turned until its stem is on the capitals’ slant, by what its stem was off and no more', near(stemAt(now.D, now.D.median), 15, 0.7) && near(now.D.params.shearDeg, 15 - 12, 0.6) && now.D.params.targetSlant === 15, json([stemAt(now.D, now.D.median), now.D.params]));
  const angles = (st) => st.flatMap((l) => l.slice(1).map((p, k) => Math.atan2(p[1] - l[k][1], p[0] - l[k][0]))), dA = angles(was.S.ink).map((x, k) => Math.abs(x - angles(now.S.median)[k]));
  check('S51 an S is the S she wrote, larger or smaller: every direction in it is hers, and it is not turned', Math.max(...dA.map((x) => Math.min(x, 2 * Math.PI - x))) < 0.06 && now.S.params.sheared === false && now.S.params.shearDeg === 0 && now.S.params.measured.slant === null && near(wide(now.S.median) / wide(was.S.ink), now.S.params.scaleY, 0.01), json([Math.max(...dA), now.S.params]));
  const list = SH.shearedPicks({ D: now.D, S: now.S }, {}, 0), both = SH.bothWays(now.D), left = SH.leftAlone({ ...now, A: { letter: 'A', params: { sheared: false } } });
  check('S51 beside itself unturned it is the same height and leans as she wrote it, and the letters left alone are named with why', list.map((x) => x.ch).join() === 'D' && both.plain.flat().every((p, k) => near(p[1], both.sheared.flat()[k][1], 0.002)) && stemAt(now.D, both.plain) < 15 && left.stemless.join() === 'S' && left.short.includes('a') && left.diagonal.join() === 'A' && /left at the lean you wrote/.test(SH.leftText(left)[0]), json(left));
  // the same through the file
  const f1 = CH.mergeSpec(CH.emptySpec(), { a: was.a, D: was.D }, sys, 1), f2 = CH.mergeSpec(f1, { a: now.a, D: now.D }, sys, 2), f3 = CH.mergeSpec(f2, { a: now.a, D: now.D }, sys, 3), f4 = CH.mergeSpec(f2, { a: was.a }, sys, 4), one = (d) => d.letters.find((e) => e.letter === 'a');
  check('S51 in the file a choice read again is one new revision with nothing in its history, for nothing was replaced; an older reading never goes back over a newer', f2.revision === 2 && one(f2).params.scaleY === now.a.params.scaleY && one(f2).history.length === 0 && json(one(f2).ink) === json(was.a.ink) && f3.revision === 2 && f4.revision === 2 && one(f4).params.scaleY === now.a.params.scaleY && CH.validateSpec(f2).length === 0);
  // the letter list
  const cc = X.contextClasses(inWords()), words = ['The', 'Tea', 'To', 'sort', 'pot'], ink = { strokes: D.map((uv) => ({ uv, size: 2 })) };
  const glyphs = words.flatMap((w, k) => [0, 1, 2, 3].flatMap((rep) => [...w].map((ch, n) => ({ sp: { id: `sheet-${k}` }, rec: { ch, word: w, i: n, rep, flagged: rep === 3, why: w === 'pot' && rep === 2 ? ['out'] : [] } }))));
  const doc = IX.letterIndex(glyphs, cc, () => ink, 1), text = IX.indexText(doc), back = IX.readIndex(JSON.parse(text)), of = (ch) => glyphs.filter((g) => g.rec.ch === ch && !g.rec.why.includes('out'));
  check('S51 the letter list: a row for every letter cut from her words, with its word, its place and the class on either side; a word she left out is not in it', doc.rows.length === glyphs.length - 3 && doc.rows.every((x) => x.length === doc.columns.length && x[1][x[2]] === x[0] && (x[2] === 0) === (x[3] === 'start') && (x[2] === x[1].length - 1) === (x[4] === 'end')) && doc.rows.filter((x) => !x[5]).length === [...'TheTeaTosortpot'].length, json(doc.rows.slice(0, 2)));
  check('S51 read back, it counts the slots as the letters themselves do, doubtful cuts told apart', [...'Torts'].every((ch) => json(SL.slotsReport(ch, SL.slotsOf(back.glyphs.get(ch) || [], back.classes))) === json(SL.slotsReport(ch, SL.slotsOf(of(ch), cc)))) && SL.slotsReport('T', SL.slotsOf(back.glyphs.get('T'), back.classes)).length > 1, SL.slotsReport('T', SL.slotsOf(back.glyphs.get('T'), back.classes)).join(' / '));
  const real = glyphsFromTruth(['the', 'over']), rdoc = IX.letterIndex(real, cc, () => ink, 1), cell = (w, n, c) => rdoc.rows.find((x) => x[1] === w && x[2] === n)[rdoc.columns.indexOf(c)];
  check('S51 each row says how the letter is entered and left: the h of the climbed into to 2 from the baseline, the e after it to 1; the o of over left at the top, and nothing said where there is no neighbour', !!cell('the', 1, 'into') && near(cell('the', 1, 'into')[0], 2, 0.15) && cell('the', 1, 'into')[1] > 20 && near(cell('the', 2, 'into')[0], 1, 0.15) && cell('over', 0, 'left')[0] > 0.6 && near(cell('the', 1, 'left')[0], 0, 0.1) && cell('the', 0, 'into') === null && cell('the', 2, 'left') === null && /hand-context\.js/.test(rdoc.note) && (IX.indexText(rdoc).length - IX.indexText({ ...rdoc, rows: [] }).length) / rdoc.rows.length < 110, json(rdoc.rows.slice(0, 3)));
  check('S51 there is no ink in it, and a letter takes under 110 characters, so 10,000 of them are about a megabyte', !/"(strokes|samples|ink|uv|median)"/.test(text) && (text.length - IX.indexText({ ...doc, rows: [] }).length) / doc.rows.length < 110 && (() => { try { IX.readIndex({ ...doc, version: 9 }); return false; } catch { return true; } })(), ((text.length - IX.indexText({ ...doc, rows: [] }).length) / doc.rows.length).toFixed(1));
}
/* S52: the last foot of an a, m, i or h put back (hand-foot.js, docs/hand-stem-and-height-plan.md). The words are written by the
   fixture and cut by the page's own cutter; where a leg's bottom is comes from the ink written, not from hand-foot.js. */
async function partFiftyTwo() {
  const mod = (x) => import(NODE_MOD[x] || here(x)), F = await mod('hand-foot.js'), CH = await mod('hand-choose.js'), K = await mod('hand-cut.js'), I = await mod('hand-ideal.js'), S = await mod('hand-score.js');
  const json = (x) => JSON.stringify(x), pts = (l) => S.resampleStep(l, 0.03), low = (l) => l.reduce((a, p, i) => (p[1] < l[a][1] ? i : a), 0);
  // where the pen turns
  const sharp = pts([[0.3, 0.9], [0, 0], [0.5, 0.8]]), round = pts([[0.3, 0.9], [0.05, 0.12], ...Array.from({ length: 13 }, (_, i) => { const t = Math.PI * (1 + i / 12); return [0.15 + 0.1 * Math.cos(t), 0.1 + 0.1 * Math.sin(t)]; }), [0.6, 0.7]]), sag = pts([[0.3, 0.9], [0, 0.1], [0.6, 0], [0.9, 0.5]]);
  const at = (l) => { const from = l.findIndex((p) => p[1] < 0.35), t = F.turnAt(l, from); return { t, p: l[t] }; }, gone = F.turnAt(sharp, sharp.length - 6);
  check('S52 the pen turns at the point of a sharp foot, at the bottom of a round one, and, where the join goes on sinking slowly, at the corner and not along it; once it is climbing there is nothing to find', Math.abs(at(sharp).t - low(sharp)) <= 1 && at(round).p[1] < 0.02 && at(round).p[0] < 0.2 && at(sag).p[0] < 0.06 && gone === sharp.length - 6, json([at(sharp).p, at(round).p, at(sag).p]));
  // letters chosen out of written words
  const surf = surfaceFor(4, 21), TPL = await wordModels(), sys = { slant: 20, slantTol: 2, capSlant: 15, capSlantTol: 2, xh: 0.9, asc: 2, cap: 1.9, desc: 1, heightTol: 0.05, own: new Map(), natural: new Map() };
  const words = ['hand', 'time', 'minimum', 'half', 'that', 'him', 'just', 'jam', 'aim', 'under'].map((w, q) => K.withCuts(asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 31 + q }), { createdAt: 1000 + q }), TPL));
  const glyphs = words.flatMap((sp) => sp.glyphs.filter((r) => !r.flagged).map((rec) => ({ rec, sp, k: 1 }))), pick = (g) => I.idealEntry(g.rec.ch, I.examplesOf([g])[0], sys, '2026-12-31');
  const before = (e) => { const { foot, ...x } = e; return CH.readAgain({ ...x, ink: F.inkBefore(e), params: { ...e.params, reading: null } }, sys); };
  const legs = glyphs.filter((g) => 'amihu'.includes(g.rec.ch) && g.rec.i < g.rec.word.length - 1 && g.rec.exit.kind === 'baseline').map((g) => { const e = pick(g); return { g, e, was: before(e), whole: CH.unitOf(g).strokes[e.foot ? e.foot.stroke : 0].uv }; });
  const end = (e) => e.ink[e.foot.stroke][e.ink[e.foot.stroke].length - 1], tail = (x) => x.whole.slice(-20), bottom = (x) => tail(x)[low(tail(x))], added = (x) => x.e.ink[x.e.foot.stroke].slice(-x.e.foot.added - 1);
  const short = legs.map((x) => x.was.ink[x.e.foot.stroke]).map((l, i) => l[l.length - 1][1] - bottom(legs[i])[1]), left = legs.map((x) => end(x.e)[1] - bottom(x)[1]);
  check('S52 an a, m, i, h or u cut from a word stopped short of the bottom of its leg, by 0.16 of an x-height in the middle; with its foot back it ends there', legs.length > 30 && short.sort((a, b) => a - b)[short.length >> 1] > 0.12 && Math.max(...left) < 0.045 && left.filter((d) => d < 0.015).length > 0.85 * left.length, json([legs.length, short[short.length >> 1], Math.max(...left)]));
  check('S52 and not past it: the foot comes back going down all the way, and no ink of the stroke that climbs to the next letter with it', legs.every((x) => { const a = added(x), b = bottom(x); return a.every((p, i) => !i || p[1] < a[i - 1][1] + 0.03) && end(x.e)[0] <= b[0] + 0.03; }), json(legs.filter((x) => end(x.e)[0] > bottom(x)[0] + 0.03).map((x) => [x.g.rec.word, x.g.rec.ch, end(x.e), bottom(x)])));
  const key = (p) => p.map((v) => v.toFixed(3)).join(), beside = legs.map((x) => { const n = glyphs.find((g) => g.sp === x.g.sp && g.rec.rep === x.g.rec.rep && g.rec.i === x.g.rec.i + 1); return n && { own: new Set(x.e.ink.flat().map(key)), next: pick(n).ink.flat() }; }).filter(Boolean);
  check('S52 set beside the letter written after it, the two hold no point of ink in common, so they do not overlap at the join', beside.length > 25 && beside.every((b) => !b.next.some((p) => b.own.has(key(p)))));
  // the choices she has: restored from the word, or left
  const of = new Map(); for (const g of glyphs) { if (!of.has(g.rec.ch)) of.set(g.rec.ch, []); of.get(g.rec.ch).push(g); }
  const one = (ch) => legs.find((x) => x.g.rec.ch === ch && x.e.foot.added), j = pick(of.get('j')[0]), n = before(pick(of.get('n')[0])), olds = { a: one('a').was, m: one('m').was, i: one('i').was, h: one('h').was, j: before(j), n }, kept = json(olds);
  const slot = { a: { 'x>y': one('a').was, 'start>y': { main: true, date: 'x' } } }, r = F.restoreFeet(olds, slot, of, sys), now = r.picks, same = (a, b) => ['letter', 'form', 'date', 'source', 'glyph', 'word', 'at'].every((k) => a[k] === b[k]);
  check('S52 her choices get the same foot a new one gets, in a slot too; each is the same letter, example, word, place and date, and holds every point it held, to the byte', [...'amih'].every((ch) => json([now[ch].ink, now[ch].median]) === json([one(ch).e.ink, one(ch).e.median]) && now[ch].foot.added > 2 && same(now[ch], olds[ch]) && json(F.inkBefore(now[ch])) === json(olds[ch].ink)) && json(r.slots.a['x>y'].ink) === json(now.a.ink) && r.slots.a['start>y'].main === true && json(olds) === kept && r.missing.length === 0, json([...'amih'].map((ch) => [ch, now[ch].foot.added, same(now[ch], olds[ch])])));
  check('S52 a j gets nothing: it was left off on the way out of its tail; its ink and its figures are as they were, and it is said', now.j.foot.added === 0 && json(now.j.ink) === json(olds.j.ink) && json(now.j.params) === json(olds.j.params) && json(now.j.median) === json(olds.j.median) && /nothing to put back/.test(F.footText(F.feetOf(now).find((x) => x.ch === 'j'))));
  check('S52 no other letter is touched, a second time does nothing, and one whose word is not here is left for later and named', now.n === olds.n && F.restoreFeet(now, r.slots, of, sys).picks === now && (() => { const q = F.restoreFeet(olds, {}, new Map([['a', of.get('a')]]), sys); return q.picks.m === olds.m && !q.picks.m.foot && q.picks.a.foot.added > 0 && q.missing.join() === 'm,i,h,j'; })());
  const g0 = one('m').g, big = { ...olds.m, ink: olds.m.ink.map((st) => st.map(([u, v]) => [u, v].map((x) => Math.round(x * 1037) / 1000))) }, other = of.get('m').find((g) => g.sp !== g0.sp), f = F.footOf(big, g0);
  check('S52 found again after its sheet was measured anew, by the ink itself; never in another word’s ink', f && f.add.length === now.m.foot.added && Math.abs(f.add[f.add.length - 1][1] - 1.037 * end(now.m)[1]) < 0.004 && F.footOf(olds.m, other) === null && F.withFoot(olds.m, other, sys) === olds.m);
  // cut above the bottom: as far as the cut, and said
  const rec = g0.rec, pc = rec.pieces[rec.pieces.length - 1], st = K.wordReps(g0.sp)[rec.rep].strokes.find((x) => x.index === pc.stroke), last = st.uv.findIndex((p) => Math.abs(p[0] - olds.m.ink[0][olds.m.ink[0].length - 1][0]) < 0.001 && Math.abs(p[1] - olds.m.ink[0][olds.m.ink[0].length - 1][1]) < 0.001);
  const early = F.withFoot(olds.m, { ...g0, rec: { ...rec, pieces: [{ ...pc, to: last + 1.5 }] } }, sys);
  check('S52 where the cut itself stands above the bottom the foot ends at the cut, for what is past it is the next letter’s, and it says so', early.foot.added === 1 && early.foot.cut === true && /as far as the cut/.test(F.footText(F.feetOf({ m: early })[0])) && !now.m.foot.cut, json([early.foot, last]));
  // read again with it, shown, and in the file
  const top = (e) => Math.max(...e.median[e.foot.stroke].map((p) => p[1])), foot = (e) => Math.min(...e.median.flat().map((p) => p[1]));
  check('S52 it is read again with its foot: it stands on the line and reaches its height', [...'amih'].every((ch) => Math.abs(top(now[ch]) - (ch === 'h' ? 2 : 0.9)) < 0.005 && Math.abs(foot(now[ch])) < 0.005 && now[ch].median[now[ch].foot.stroke].length === now[ch].ink[now[ch].foot.stroke].length), json([...'amih'].map((ch) => [top(now[ch]), foot(now[ch])])));
  const shown = F.feetOf(now), m = shown.find((x) => x.ch === 'm'), mw = olds.m.median.flat();
  check('S52 shown before and after: before is the drawing it had, to a thousandth; what came back is drawn apart', shown.map((x) => x.ch).join('') === 'amihj' && m.plain.flat().every((p, i) => Math.abs(p[1] - mw[i][1]) < 0.002 && Math.abs(p[0] - mw[i][0]) < 0.004) && m.added.length === now.m.foot.added + 1 && (F.footSvg(m).match(/data-foot=/g) || []).length === 3 && /of its last foot put back, to where the pen turns/.test(F.footText(m)) && /not looked at yet/.test(F.footText(F.feetOf({ m: olds.m })[0])), F.footText(m));
  // every letter that ends going down, and every letter's stem (Eva: not one at a time, and not in silence)
  const inkOf = (ch, ink, o = {}) => ({ ...olds.n, letter: ch, word: 'own', at: 0, glyph: `none/0/${ch}`, ink, ...o }), down = pts([[0.2, 0.9], [0, 0.3]]), flat = pts([[0.2, 0.9], [0, 0], [0.4, 0]]), v = of.get('v') || [];
  const rows = F.clippedOf({ ...now, d: inkOf('d', [down], { word: 'and', at: 2 }), w: inkOf('w', [down]), n: inkOf('n', [flat]), D: inkOf('D', [down], { ink: undefined }) }, of), rowOf = (ch) => rows.find((x) => x.ch === ch), un = F.clippedOf(olds, of);
  check('S52 every choice whose ink ended with the pen going down is listed, whatever its letter: with its foot back, with how much further the pen went, as the letter’s own end where it ends its word, or as a word that is not here; one that ends level is not', rows.map((x) => x.ch).join('') === 'amihdw' && [...'amih'].every((ch) => rowOf(ch).foot === now[ch].foot.down && un.find((x) => x.ch === ch).foot === null && Math.abs(un.find((x) => x.ch === ch).more - now[ch].foot.down) < 0.002 && un.find((x) => x.ch === ch).how === 'baseline') && rowOf('d').how === 'lift' && rowOf('w').how === null && /own end/.test(F.clippedText(rows).join()) && /not put back/i.test(F.clippedText(un).join()), json([rows, un]));
  const top0 = { rec: { ...g0.rec, exit: { ...g0.rec.exit, kind: 'top' } }, sp: g0.sp, k: 1 }, dip = F.clippedOf({ m: olds.m }, new Map([['m', [top0]]]));
  check('S52 one that dips into a join across the top is said to be the join and not a foot', dip[0].how === 'top' && /the join, not a foot/.test(F.clippedText(dip).join()));
  const SH = await mod('hand-shear.js'), stem = pts([[0.6, 1.9], [0, 0]]), shortA = pts([[0.1, 0.5], [0, 0.2], [0.3, 0.55], [0.2, 0.2]]), longA = [...shortA, ...pts([[0.2, 0.2], [0.05, -0.1]]).slice(1)];
  const st2 = SH.stemRows({ k: inkOf('k', [stem], { params: { ...olds.n.params, sheared: false, shearDeg: 0 } }), S: inkOf('S', [stem], { params: { ...olds.n.params, sheared: false } }), a: inkOf('a', [longA], { params: { ...olds.n.params, sheared: true, shearDeg: 4 }, foot: { stroke: 0, added: longA.length - shortA.length } }), r: inkOf('r', [shortA], { params: { ...olds.n.params, sheared: false } }), n: olds.n }), said = SH.stemText(st2).join(' ');
  check('S52 every letter says whether a stem is read and whether it is turned: a k with one that is kept from turning by the list is named with its lean, never passed over; an S and an r with none each say why; an a that has one only with its foot is said to have moved', st2.length === 5 && Math.abs(st2[0].has - 17.5) < 1 && st2[0].why === 'diagonal' && st2[1].why === 'round' && st2[2].had === null && st2[2].has !== null && st2[3].why === 'none' && st2[4].turned && /so it is not turned: k 17\.\d°\./.test(said) && /No stem found, so not turned: r\./.test(said) && /Changed by their foot coming back: a, a stem now/.test(said), said);
  const f1 = CH.mergeSpec(CH.emptySpec(), olds, sys, 1), f2 = CH.mergeSpec(f1, now, sys, 2), f3 = CH.mergeSpec(f2, now, sys, 3), f4 = CH.mergeSpec(f2, olds, sys, 4), inFile = (d, ch) => d.letters.find((e) => e.letter === ch);
  check('S52 in the file it is one new revision, the foot in the ink and nothing in the history; a browser that has not looked yet never takes it off', f2.revision === 2 && f3.revision === 2 && f4.revision === 2 && json(inFile(f2, 'm').ink) === json(now.m.ink) && json(inFile(f4, 'm').ink) === json(now.m.ink) && f2.letters.every((e) => e.history.length === 0) && CH.validateSpec(f2).length === 0);
}
/* S53: the slant from stems only, over everything written (hand-slant.js, docs/hand-slant-target-plan.md). The lean each letter
   was written at is the fixture's, so what is read is held to what was written. */
const STEM_LETTERS = 'abcdefghijklmnopqrstuvwxyzDFIJKMNSTWX';
const STEM_PINS = {
  'stem-1': '18.7 20.0 - 19.8 - 21.0 21.8 20.0 20.0 21.1 20.0 20.0 20.0 20.0 - 20.0 20.0 20.0 - 19.3 17.7 3.7 9.3 42.4 21.4 41.9 20.0 22.8 20.0 21.5 20.0 16.6 -3.1 - 20.0 11.2 41.7',
  'stem-2': '19.4 20.0 - 19.5 - 21.0 - 20.0 20.0 21.1 20.0 20.0 20.0 20.0 - 20.0 20.0 20.0 - 19.3 17.7 3.7 9.3 42.4 21.4 41.9 20.0 22.8 20.0 21.5 20.0 16.6 -3.1 - 20.0 11.2 41.7',
  'stem-3': '20.0 20.0 - 20.0 - 20.0 - 20.0 20.0 20.0 20.0 20.0 20.0 20.0 - 20.0 20.0 20.0 - 20.0 20.0 3.7 9.3 42.4 20.0 42.4 20.0 22.8 20.0 20.0 20.0 16.6 -3.0 - 20.0 11.2 41.7',
};
async function partFiftyThree() {
  const mod = (x) => import(NODE_MOD[x] || here(x)), L = await mod('hand-slant.js'), G = await mod('hand-stand.js'), CH = await mod('hand-choose.js'), IX = await mod('hand-index.js'), X = await mod('hand-context.js'), K = await mod('hand-cut.js'), S = await mod('hand-score.js');
  const json = (x) => JSON.stringify(x), pts = (l) => S.resampleStep(l, 0.03), near = (a, b, d) => a != null && Math.abs(a - b) <= d, tan = (d) => Math.tan((d * Math.PI) / 180);
  const inkAt = (ch, slant, o = {}) => write(ch, 1, { xh: 100, baselines: [0], left: 0 }, { slantMean: slant, ...o }).map((s) => s.samples.map((q) => [q[0] / 100, -q[1] / 100]));
  // the way a stem is measured, held to its name
  const read = (def) => [...STEM_LETTERS].map((ch) => { const s = G.stemOf(inkAt(ch, 20), ch, def); return s ? s.lean.toFixed(1) : '-'; }).join(' ');
  check('S53 a stem is read as its name says: any change to what is read needs a new name, so a target measured the old way can never pass for the new', Object.keys(G.STEM_DEFS).every((d) => read(d) === STEM_PINS[d]), json(Object.keys(G.STEM_DEFS).map((d) => [d, read(d)])));
  const runs = (ch, def) => [10, 20, 30].flatMap((sl) => [1, 2, 3, 4, 5, 6].map((seed) => { const s = G.stemOf(inkAt(ch, sl, { seed, shapeSd: 0.03, wobble: 0.004 }), ch, def); return s && s.lean - sl; })), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  const voters = [...STEM_LETTERS].filter(L.votes), off = voters.map((ch) => [ch, runs(ch, L.STEM)]), arms = [...'vwNXx'].map((ch) => [ch, mid(runs(ch, 'stem-1').filter((x) => x != null))]);
  check('S53 every letter that votes has its stem read at the slant it was written at, within three degrees (a u, whose stems curve, within four): k, K and r too; what would be read in a v, w, x, N or X is 9 degrees off or more, and they do not vote', voters.join('') === 'abdfhijklmnpqrtuDFIJKT' && off.every(([ch, l]) => l.every((x) => x != null) && near(mid(l), 0, ch === 'u' ? 4 : 3)) && arms.every(([ch, x]) => Math.abs(x) > 9 && !L.votes(ch)), json([off.map(([ch, l]) => [ch, +(mid(l) ?? 99).toFixed(1)]), arms]));
  check('S53 no letter without a stem votes: the round ones, g among them, and those built on diagonals; M, N, y and Y neither', [...'SQOCGsoceg' + 'vwxyzAMNVWXYZ'].every((ch) => !L.votes(ch)) && G.stemOf(inkAt('g', 20), 'g', L.STEM) === null && !L.votes('.') && !L.votes('1'));
  // a narrow bowl, as Eva writes an a: its near side is long and straight enough to be taken for a stem
  const lean = (l, d) => l.map(([u, v]) => [u + v * tan(d), v]), bowl = [[0.62, 0.55], [0.6, 0.95], [0.45, 1], [0.3, 0.7], [0, 0.12], [0.1, 0], [0.3, 0.1], [0.62, 0.6]], leg = [[0.64, 0.95], [0.64, 0.05]];
  const a = (...l) => [pts(lean(l.flat(), 15))], whole = (def) => G.stemOf(a(bowl, leg), 'a', def), cut = (def) => G.stemOf(a(bowl, [[0.64, 0.95], [0.64, 0.7]]), 'a', def);
  check('S53 in an a, d or q the side of the bowl is never the stem: an a with a narrow bowl is read by its leg, and one whose leg was cut short has none, where before both gave the bowl', near(whole(L.STEM).lean, 15, 2) && cut(L.STEM) === null && whole('stem-1').lean > 30 && cut('stem-1').lean > 30, json([whole(L.STEM), cut(L.STEM), whole('stem-1'), cut('stem-1')]));
  // everything written: words and letters alone, the round letters leaning another way
  const surf = surfaceFor(4, 21), TPL = await wordModels(), small = 27, big = 18, other = -4, round = 'oscegvwxyz';
  const sheets = ['hand', 'time', 'that', 'bird', 'milk', 'quilt', 'path', 'hidden'].map((w, q) => K.withCuts(asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, slantMean: small, perRow: 1, seed: 51 + q }), { createdAt: 1000 + q }), TPL));
  const alone = (ch, sl, k) => ({ id: `alone-${ch}`, promptId: `lower-${ch}`, set: ch === ch.toLowerCase() ? 'lower' : 'upper', text: ch, repsAsked: 6, createdAt: 1 + k, surface: { ...surfaceFor(2, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 }, strokes: write(ch, 6, surfaceFor(2, 21), { seed: k + 1, slantMean: sl, wobble: 0.006, shapeSd: 0.02 }) });
  const singles = [...'abdfhiklmnpqrtu' + round, ...'DFIJKTSMNX'].map((ch, k) => alone(ch, round.includes(ch) || 'SMNX'.includes(ch) ? other : ch === ch.toLowerCase() ? small : big, k));
  const sys = CH.systemFromStore({ specimens: [...singles, ...sheets] }), by = new Map();
  for (const sp of sheets) for (const rec of sp.glyphs) { if (!by.has(rec.ch)) by.set(rec.ch, []); by.get(rec.ch).push({ rec, sp, k: 1 }); }
  const t = L.slantTargets(sys.natural, by, CH.unitOf);
  check('S53 over words and letters written alone the slant comes back as it was written, small letters 27, capitals 18, though the letters with no stem lean another way; read from whole letters as it is today, the small ones come out too upright', near(t.lower.slant, small, 1) && near(t.capital.slant, big, 1.2) && sys.slant < small - 1.5, json([t.lower.slant, t.capital.slant, sys.slant, sys.capSlant]));
  const clean = [...by].filter(([ch]) => L.votes(ch)).reduce((n, [, l]) => n + l.filter((g) => !g.rec.flagged).length, 0), own = (s) => [...s].reduce((n, ch) => n + sys.natural.get(ch).length, 0);
  const doubt = new Map([...by].map(([ch, l]) => [ch, l.map((g) => ({ ...g, rec: { ...g.rec, flagged: true } }))])), dbl = new Map([...sys.natural].map(([ch, l]) => [ch, [...l, { unit: CH.unitOf((by.get(ch) || by.get('t'))[0]), rec: sheets[0].id }]])), t2 = L.slantTargets(dbl, by, CH.unitOf);
  check('S53 each letter counts once: a sheet of words by its cut letters and not again as letters written alone, a doubtful cut not at all; how many were looked at, and how many had no stem, is said', t.looked === clean + own('abdfhiklmnpqrtuDFIJKT') && t.lower.n + t.capital.n === t.looked - t.none && t.none < 0.1 * t.looked && t2.looked === t.looked && L.slantTargets(sys.natural, doubt, CH.unitOf).lower.from.words.n === 0 && t.lower.from.words.n + t.lower.from.alone.n === t.lower.n, json([t.looked, clean, t.none, t.lower.n, t2.looked]));
  const q = L.targetOf([10, 20, 22, 24, 26, 28, 30, 32, 34, 36, 70].map((x, i) => ({ ch: i < 9 ? 'a' : 'b', lean: x, from: 'alone' })));
  check('S53 with how many and how far they spread: the middle half and eight in ten; and the middle with each letter counted once', q.n === 11 && q.slant === 28 && json(q.half) === '[23,33]' && json(q.most) === '[20,36]' && q.byLetter === (26 + 53) / 2 && json(q.letters) === '[{"ch":"a","n":9,"slant":26},{"ch":"b","n":2,"slant":53}]', json(q));
  // what each choice would be turned by: shown, never applied
  const entry = (ch, sl, turned) => ({ letter: ch, word: 'own', ink: inkAt(ch, sl).map((l) => pts(l)), params: { sheared: turned != null, shearDeg: turned ?? 0, measured: {} } });
  const picks = { b: entry('b', 20, 2), k: entry('k', 35, null), y: entry('y', 35, null), T: entry('T', 10, 9), g: entry('g', 20, 2), v: entry('v', 20, null), N: entry('N', 20, null), a: { ...entry('a', 20, null), ink: a(bowl) } }, kept = json(picks), W = L.wouldTurn(picks, t), w = (ch) => W.find((x) => x.ch === ch);
  check('S53 what every choice would be turned by is its slant less its own stem, a capital by the capitals’; the six Eva is holding are shown with theirs and marked; a g, a v and an a with no leg say why they have none', W.length === 8 && near(w('b').would, t.lower.slant - 20, 1.2) && w('b').state === 'turn' && near(w('T').would, t.capital.slant - 10, 1.2) && [...'kyN'].every((ch) => w(ch).state === 'held' && w(ch).now === null && /if you say so; not turned until then/.test(L.turnSays(w(ch))[2])) && near(w('k').would, t.lower.slant - 35, 1.2) && L.HELD === 'kKMNyY' && w('g').state === 'round' && w('g').would === null && w('v').state === 'diagonal' && w('v').lean === null && w('a').state === 'none', json(W));
  const ny = CH.regularise({ ch: 'k', top: 2, slant: 30, target: 2, lowConfidence: true, overlay: { median: picks.k.ink } }, sys);
  check('S53 and nothing is applied: her choices are as they were, a new one is still turned by the slant in use, and k is not turned', json(picks) === kept && ny.sheared === false && CH.slantTarget('b', sys).slant === sys.slant && CH.slantTarget('T', sys).slant === sys.capSlant && json(G.IN_USE) === '{"target":"whole-1","letters":"stem-1"}' && /Nothing below has been applied/.test(L.targetText(t, sys)[0]));
  // the stamp
  check('S53 a letter is never turned by a slant measured another way: without the same name on both there is no turn to give', L.turnTo(t.lower, 20, L.STEM) === t.lower.slant - 20 && L.turnTo(t.lower, 20, 'stem-1') === null && L.turnTo({ ...t.lower, def: 'whole-1' }, 20, L.STEM) === null && L.turnTo({ slant: 20 }, 20, L.STEM) === null && L.wouldTurn(picks, { lower: { ...t.lower, def: 'whole-1' }, capital: t.capital }).find((x) => x.ch === 'b').would === null && /not the same measurement, which is the fault/.test(L.targetText(t, sys).join(' ')));
  const one = { n: { letter: 'n', form: 1, date: '2026-12-31', params: {}, median: null } }, f1 = CH.mergeSpec(CH.emptySpec(), one, { ...sys, slantRead: undefined }, 1), f2 = CH.mergeSpec(f1, one, sys, 2), f3 = CH.mergeSpec(f2, one, sys, 3);
  check('S53 the file says how its slant and its letters were measured; one that does not say is written again, once, with nothing else changed', !f1.system.slantRead && json(f2.system.slantRead) === '{"target":"whole-1","letters":"stem-1"}' && f2.revision === 2 && f3.revision === 2 && json(f2.letters) === json(f1.letters) && f2.letters[0].history.length === 0 && CH.validateSpec(f2).length === 0, json([f1.revision, f2.revision, f3.revision]));
  const doc = IX.letterIndex([...by.values()].flat(), X.contextClasses(inWords()), CH.unitOf, 1), back = IX.readIndex(JSON.parse(IX.indexText(doc))), fromList = L.targetsFromList(back.glyphs, back.leanRead), { leanRead: _l, ...old } = doc;
  check('S53 the letter list says it too, and gives the slant of the words in it; one exported before says stem-1', doc.leanRead === L.STEM && fromList.lower.n === t.lower.from.words.n && near(fromList.lower.slant, t.lower.from.words.slant, 0.06) && fromList.lower.def === L.STEM && IX.readIndex(old).leanRead === 'stem-1' && L.targetsFromList(back.glyphs, 'stem-1').lower.def === 'stem-1', json([fromList.lower.slant, t.lower.from.words]));
}
/* S54: one slant or two (hand-families.js, docs/hand-two-slants-plan.md). Every letter is drawn at a slant written down here, so what the
   page calls writing and what it calls reading are held to what was drawn. */
async function partFiftyFour() {
  const mod = (x) => import(NODE_MOD[x] || here(x)), F = await mod('hand-families.js'), L = await mod('hand-slant.js'), G = await mod('hand-stand.js'), CH = await mod('hand-choose.js'), IX = await mod('hand-index.js'), SL = await mod('hand-slots.js'), X = await mod('hand-context.js'), S = await mod('hand-score.js');
  const json = (x) => JSON.stringify(x), near = (a, b, d) => a != null && Math.abs(a - b) <= d, tan = (d) => Math.tan((d * Math.PI) / 180), lean = (l, d) => S.resampleStep(l, 0.03).map(([u, v]) => [u + v * tan(d), v]);
  const arc = (cx, cy, r, a, b) => Array.from({ length: 31 }, (_, i) => { const t = ((a + ((b - a) * i) / 30) * Math.PI) / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  // a stroke pulled straight down and its foot; the leg of an arch, whose shoulder the pen comes over; a b, d or h's own shapes are put together of these
  const stem = (h, foot = 0.12) => [[-0.3, 0.45 * h], [0, h], [0, foot], ...arc(foot, foot, foot, 180, 290)], leg = (h, r, foot = 0) => [[-2 * r, 0.1], ...arc(-r, h - r, r, 180, 0), [0, foot], ...(foot ? arc(foot, foot, foot, 180, 290) : [])];
  const DRAWN = { l: [stem(2)], t: [stem(1.8)], i: [stem(0.95)], h: [[...stem(2, 0).slice(0, 3), ...leg(1, 0.22).map(([u, v]) => [u + 0.44, v])]], k: [stem(2, 0).slice(0, 3)], f: [stem(2, 0).slice(0, 3)], r: [stem(0.95, 0).slice(0, 3)], j: [stem(0.95, 0).slice(0, 3)],
    m: [leg(0.95, 0.24, 0.15)], n: [leg(0.95, 0.24, 0.15)], u: [stem(0.95, 0.2)], p: [stem(1.9, 0).slice(0, 3)], b: [stem(2, 0).slice(0, 3)], d: [[[0, 0.3], ...stem(2, 0.1).slice(1)]], a: [leg(0.95, 0.2, 0.1)], q: [leg(1.5, 0.2, 0.1)] };
  const draw = (ch, sl) => DRAWN[ch].map((st) => lean(st, sl)), whole = (ch, sl) => G.stemOf(draw(ch, sl), ch, 'stem-2'), mid = (ch, sl) => G.stemOf(draw(ch, sl), ch, 'stem-3');
  check('S54 on strokes drawn at 28° the leg of an arch is read 3° or more too upright whole, and a straight stem hardly; by its middle half every one is read within a degree', [...'mn'].every((ch) => 28 - whole(ch, 28).lean > 3) && [...'lthkb'].every((ch) => near(whole(ch, 28).lean, 28, 1)) && [...'ltihkfrjmnupb'].every((ch) => near(mid(ch, 28).lean, 28, 1)), json([...'mnlthkb'].map((ch) => [ch, whole(ch, 28).lean.toFixed(1), mid(ch, 28).lean.toFixed(1)])));
  // her writing, made up: each word in one piece on its own sheet, each letter at the slant asked for
  const WORDS = ['time', 'milk', 'until', 'mild', 'built', 'hand', 'third', 'blank', 'quilt', 'lamp', 'just', 'after', 'kind', 'unit'], unitOf = (g) => ({ strokes: g.ink.map((uv, index) => ({ index, uv })) });
  const written = (slantOf) => { const by = new Map(); WORDS.forEach((w, k) => { for (let rep = 0; rep < 4; rep++) [...w].forEach((ch, i) => { if (!DRAWN[ch]) return; const o = { rec: { ch, word: w, i, rep, flagged: false, why: [] }, sp: { id: `s${k}` }, ink: draw(ch, slantOf(ch, k, rep)) }; by.set(ch, [...(by.get(ch) || []), o]); }); }); return by; };
  const none = new Map(), straight = (ch) => F.STRAIGHT.includes(ch);
  const one = F.twoSlants(none, written(() => 28), unitOf), q1 = one.tests;
  check('S54 letters all written at one slant: read whole there is a gap between l t i and m n, and by the middle half there is none, in the letters, inside a word, or inside an h; the page says it is the reading', q1.plain.whole > 2.5 && near(q1.plain.mid, 0, 0.5) && q1.word.whole > 2 && near(q1.word.mid, 0, 0.5) && q1.word.more === 0 && q1.h.whole > 1 && near(q1.h.mid, 0, 0.7) && near(q1.tall.whole, 0, 1) && near(one.one['stem-3'].lower.slant, 28, 0.4) && / (is )?the reading and -?0\.\d° /.test(F.testText(one).at(-1)), json(F.testText(one).slice(1)));
  const two = F.twoSlants(none, written((ch) => (straight(ch) ? 31 : 24)), unitOf), q2 = two.tests;
  check('S54 and written at two, 31 and 24, the seven degrees are still there by the middle half, and in the tall stems alone; each group comes back at its own slant, and one slant falls between', near(q2.plain.mid, 7, 0.6) && near(q2.word.mid, 7, 0.6) && q2.word.more === q2.word.n && near(q2.tall.mid, 7, 0.6) && near(two.two['stem-3'].straight.slant, 31, 0.5) && near(two.two['stem-3'].curved.slant, 24, 0.5) && near(q2.h.mid, 0, 0.7) && /%\) is the writing/.test(F.testText(two).at(-1)) && !/%\) is the writing/.test(F.testText(F.twoSlants(none, written(() => 28).set('m', []).set('n', []).set('a', []).set('q', []), unitOf)).at(-1)), json(F.testText(two).slice(1)));
  // the whole way round: joined words, cut by the page's own cutter
  const KC = await mod('hand-cut.js'), surf = surfaceFor(4, 21), TPL = await wordModels(), real = new Map();
  ['time', 'milk', 'hand', 'that', 'bird', 'path', 'hidden', 'until', 'number', 'little', 'thumb', 'linen'].forEach((w, k) => { const sp = KC.withCuts(asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 541 + k }), { createdAt: 1000 + k }), TPL); for (const rec of sp.glyphs) real.set(rec.ch, [...(real.get(rec.ch) || []), { rec, sp, k: 1 }]); });
  const q3 = F.twoSlants(none, real, CH.unitOf).tests;
  check('S54 joined words written at one slant and cut as hers are: by the middle half the groups are within a degree of each other, in all and inside a word, and the stem of an h within two and a half of its arch, where read whole it is four or more off', near(q3.groups.mid, 0, 1) && near(q3.groupsInWords.mid, 0, 1) && near(q3.plain.mid, 0, 1) && near(q3.h.mid, 0, 2.5) && q3.h.whole > 3.5, json(F.testText({ tests: q3 }).slice(2)));
  // sheets that lean differently, and hold more of one group than the other
  const sheet = F.twoSlants(none, written((_, k) => ({ 0: 20, 1: 35, 3: 22, 4: 36 }[k] ?? 28)), unitOf).tests, wonky = F.twoSlants(none, (() => { const by = written(() => 28); for (const ch of 'tl') by.set(ch, by.get(ch).map((g) => ({ ...g, sp: { id: `alone-${g.sp.id}` }, ink: draw(ch, 40) }))); return by; })(), unitOf).tests;
  check('S54 a word written more upright than another makes no gap inside a word: letters are held against letters of the same writing of it only', near(sheet.word.mid, 0, 0.5) && wonky.plain.mid > 3 && near(wonky.word.mid, 0, 0.5) && q1.word.n === 4 * WORDS.filter((w) => /[lti]/.test(w) && /[mn]/.test(w)).length, json([sheet.word, wonky.plain.mid, wonky.word, q1.word.n]));
  check('S54 the two groups are Eva’s, and between them hold every small letter that votes', [...'abcdefghijklmnopqrstuvwxyz'].every((ch) => L.votes(ch) === (ch !== 'y' && F.familyOf(ch) !== null)) && [...F.STRAIGHT].sort().join('') === 'fhijklrt' && [...F.CURVED].sort().join('') === 'abdmnpqu');
  // both options, for every choice
  const entry = (ch, sl, now) => ({ letter: ch, word: 'own', ink: draw(ch, sl), params: { sheared: now != null, shearDeg: now ?? 0, measured: {} } }), caps = new Map([['D', [{ rec: 'c', unit: unitOf({ ink: draw('b', 18) }) }]]]);
  const t = F.twoSlants(caps, written((ch) => (straight(ch) ? 31 : 24)), unitOf), picks = { t: entry('t', 34, -11), m: entry('m', 20, 2), k: entry('k', 36, null), s: { ...entry('l', 20, null), letter: 's' }, v: { ...entry('l', 20, null), letter: 'v' }, D: { ...entry('b', 12, 6), letter: 'D' } }, kept = json(picks), rows = F.bothTurns(picks, t), r = (ch) => rows.find((x) => x.ch === ch), lower = t.one['stem-3'].lower.slant;
  check('S54 every choice is shown with its turn under one slant and under two: a t left by less, an m right by less, a capital the same either way, a k held, an s and a v with why they have none', near(r('t').one['stem-3'], lower - 34, 1) && near(r('t').two['stem-3'], 31 - 34, 1) && near(r('m').one['stem-3'], lower - 20, 1) && near(r('m').two['stem-3'], 24 - 20, 1) && near(r('D').one['stem-3'], 6, 1) && r('D').one['stem-3'] === r('D').two['stem-3'] && r('k').state === 'held' && near(r('k').two['stem-3'], 31 - 36, 1) && /if you say so/.test(F.bothSays(r('k')).join()) && [r('s'), r('v')].every((x) => x.one['stem-3'] === null && x.two['stem-3'] === null) && /no stem/.test(F.bothSays(r('s')).join()) && /diagonals/.test(F.bothSays(r('v')).join()) && F.bothText(rows).length === 6, json(F.bothText(rows)));
  check('S54 the target and the letter are always read the same way, the whole stem by the whole stem’s slant and the middle half by the middle half’s', t.one['stem-2'].lower.def === 'stem-2' && t.two['stem-3'].curved.def === 'stem-3' && near(r('m').one['stem-2'], t.one['stem-2'].lower.slant - whole('m', 20).lean, 0.01) && near(r('m').one['stem-3'], t.one['stem-3'].lower.slant - mid('m', 20).lean, 0.01), json(r('m')));
  check('S54 and nothing is applied: the choices are as they were, and the slant in use is still the one from whole letters', json(picks) === kept && json(G.IN_USE) === '{"target":"whole-1","letters":"stem-1"}' && CH.slantTarget('m', { slant: 22, capSlant: 18 }).slant === 22);
  // from the letter list
  const gl = [...written((ch) => (straight(ch) ? 31 : 24)).values()].flat(), cc = X.contextClasses(inWords()), doc = IX.letterIndex(gl, cc, unitOf, 1), back = IX.readIndex(JSON.parse(IX.indexText(doc))), fl = F.twoFromList(back.glyphs), h = doc.rows.find((x) => x[0] === 'h'), m = doc.rows.find((x) => x[0] === 'm'), col = (row, c) => row[doc.columns.indexOf(c)];
  check('S54 the letter list holds enough to make the same comparison: the middle half, the lean down the stem in five stretches, and each stroke pulled down', doc.midRead === 'stem-3' && near(fl.tests.plain.mid, q2.plain.mid, 0.1) && near(fl.tests.word.mid, q2.word.mid, 0.1) && near(fl.two['stem-3'].curved.slant, two.two['stem-3'].curved.slant, 0.1) && col(h, 'downs').length === 2 && col(m, 'along').length === 5 && col(m, 'along')[0] < 15 && near(col(m, 'along')[2], 24, 1.5) && F.twoFromList(new Map([['l', [{ rec: { rep: 0 }, sp: { id: 'x' }, lean: 20, mid: null }]]])) === null, json([h, m]));
  // the contexts of a small letter
  const word = (w, ch) => [...w].map((c, i) => [c, i]).filter(([c]) => c === ch).flatMap(([c, i]) => [0, 1, 2, 3].map((rep) => ({ rec: { ch: c, word: w, i, rep, flagged: rep === 3, why: [] }, sp: { id: w } }))), ts = SL.slotsOf(['the', 'letter', 'what', 'time', 'path'].flatMap((w) => word(w, 't')), cc), sides = SL.sidesText(ts), sum = (x) => [...x.matchAll(/ (\d+)(?=[;.])/g)].reduce((a, [, n]) => a + Number(n), 0);
  check('S54 a small t stands in every place a word has, counted slot by slot and by each neighbour alone, every clean example once each way', ts.length >= 5 && ts.reduce((a, p) => a + p.n, 0) === 18 && sides.length === 2 && sides.every((x) => sum(x) === 18) && /first in the word 6/.test(sides[0]) && /last in the word 3/.test(sides[1]) && SL.sidesText([]).length === 0, json([SL.slotsReport('t', ts), sides]));
}
async function partFortyNine() {
  const P = await import(NODE_MOD['hand-page.js'] || here('hand-page.js')), KEEP = await import(NODE_MOD['hand-page-store.js'] || here('hand-page-store.js'));
  const noise = (r) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r()), few = (r, sd) => Math.max(-2, Math.min(2, noise(r))) * sd;
  const rules = Array.from({ length: 9 }, (_, i) => (2.7 + 4 * i) * 24);
  const page = (k, o = {}, width = 27.8, rows = 8) => { const lines = P.linesFor(k, width, rows), w = writePage(lines.map((l) => l.split(' ')), { seed: 100 * k + 1, shapeSd: 0.03, wobble: 0.006, ...o }); return { lines, ...w }; };
  const read = (w, o = {}) => P.readPage({ strokes: w.strokes, xh: 24, baselines: null, lines: w.lines, pen: 3, ...o });
  // reading: nothing is given away about where the lines or the words are
  const bad = { lines: [], words: [], base: 0, pitch: 0, gap: 0 };
  let n = 0;
  for (let k = 0; k < 8; k++) for (const joined of [false, true]) {
    const r = rng(k * 7 + 3), lv = [2.7];
    for (let i = 1; i < 9; i++) lv.push(lv[i - 1] + 3.3 + 1.2 * r());
    const w = page(k, { joined, level: (i) => lv[i], rise: (l, i, x) => 0.02 * x + few(r, 0.12), gap: () => Math.max(0.2, 0.9 + few(r, 0.35)) }, [39.6, 27.8, 19.3][k % 3], [5, 8, 4][k % 3]), R = read(w);
    n++;
    if (!R || R.lines !== w.lines.length) { bad.lines.push(`${k}${joined}`); continue; }
    if (!R.sure || R.words.map((x) => x.text).join(' ') !== w.truth.map((x) => x.text).join(' ')) { bad.words.push(`${k}${joined}`); continue; }
    R.words.forEach((x, i) => { bad.base = Math.max(bad.base, Math.abs(x.base - w.truth[i].v)); });
    bad.gap = Math.max(bad.gap, Math.abs(R.space.spread - sdOf(w.truth.filter((x) => x.gap != null).map((x) => x.gap))));
    const close = Math.min(...R.words.flatMap((a, i) => R.words.flatMap((b, j) => (b.line === a.line + 1 && Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) ? [w.truth[i].v - w.truth[j].v] : []))));
    bad.pitch = Math.max(bad.pitch, Math.abs(R.pitch.closest.value - close));
  }
  check(`S49 ${n} pages with drifting baselines, uneven pitch and erratic spaces: every line found and every word named, none told where they are`, !bad.lines.length && !bad.words.length, JSON.stringify(bad));
  check('S49 … each word\'s baseline within 0.1 of where it was written, the closest two lines within 0.1, the spread of the gaps within 0.06', bad.base < 0.1 && bad.pitch < 0.1 && bad.gap < 0.06, JSON.stringify(bad));
  // the target: geometry, in Eva's own numbers
  check('S49 the field is ruled at four x-heights, and her letters take 3.9 of them', P.PITCH === 4 && P.EXTENT === 3.9 && P.pageRows(900, 24).every((b, i, a) => !i || Math.abs(b - a[i - 1] - 96) < 1e-9), JSON.stringify([P.PITCH, P.EXTENT]));
  const clean = { shapeSd: 0, wobble: 0 }, at = (pitch, o = {}) => read(page(1, { ...clean, level: (i) => 2.7 + pitch * i, ...o }));
  const tight = at(3.8), right = at(4), up = at(4, { rise: (l, i) => (l === 2 && i === 2 ? 0.2 : 0) });
  check('S49 lines 3.8 apart all fail, lines four apart all pass, and at four one word 0.2 too high fails its own line alone',
    tight.fails.length === tight.lines - 1 && right.fails.length === 0 && up.fails.length === 1 && up.fails[0].line === 2, JSON.stringify([tight.fails.length, right.fails.length, up.fails.map((f) => [f.line, f.value])]));
  const met = at(2);
  check('S49 and where the ink of two lines does meet it says so; four apart it does not', met.met > 0 && right.met === 0, JSON.stringify([met.met, right.met]));
  // drift
  const fl = read(page(2, { ...clean, rise: () => 0.3 }), { baselines: rules }), climb = read(page(2, { ...clean, rise: (l, i, x) => 0.03 * x }), { baselines: rules });
  check('S49 on rules a page that floats evenly has no drift, and the float is said; a climbing line has drift, and drift by itself is not uneven spacing',
    fl.drift.value < 0.03 && Math.abs(fl.drift.float - 0.3) < 0.03 && climb.drift.value > 0.12 && climb.space.spread < 0.06, JSON.stringify([fl.drift.value, fl.drift.float, climb.drift.value, climb.space.spread]));
  const low = read(page(2, clean), { baselines: rules.slice(0, 3) });
  check('S49 a line written below the last rule is read against the rule that would have come next', low.lines > 3 && low.drift.value < 0.03, JSON.stringify([low.lines, low.drift]));
  // order and mistakes
  const w0 = page(0, clean), R0 = read(w0), first = w0.truth.filter((x) => x.line === 0).length;
  const mid = (s) => s.samples.reduce((a, q) => a + q[1], 0) / s.samples.length, small = (s) => { const y = s.samples.map((q) => q[1]); return Math.max(...y) - Math.min(...y) < 0.25 * 24; };
  const l0 = w0.strokes.filter((s) => mid(s) < 4.2 * 24), l1 = w0.strokes.filter((s) => mid(s) >= 4.2 * 24 && mid(s) < 8.2 * 24), rest = w0.strokes.filter((s) => mid(s) >= 8.2 * 24);
  let t = 0;
  const late = { lines: w0.lines, strokes: [...l0.filter((s) => !small(s)), ...l1, ...l0.filter(small), ...rest].map((s) => ({ samples: s.samples.map((q) => { t += 4; return [q[0], q[1], t, ...q.slice(3)]; }) })) }, RL = read(late);
  check('S49 the bars and dots of a line put in after the next line was written go back to their own: the page reads the same', l0.filter(small).length > 2 && RL.lines === R0.lines && RL.words[first].text === R0.words[first].text && Math.abs(RL.space.spread - R0.space.spread) < 1e-9 && Math.abs(RL.drift.value - R0.drift.value) < 1e-9, JSON.stringify([l0.filter(small).length, RL.lines, R0.lines]));
  const twice = read({ lines: w0.lines, strokes: w0.strokes.map((s) => ({ samples: s.samples.flatMap((q, i) => ((i + 1) % 4 ? [q] : [q, ...s.samples.slice(i - 3, i + 1)])) })) });
  check('S49 pen samples the phone sent twice change nothing', JSON.stringify(twice) === JSON.stringify(R0));
  const other = read(w0, { lines: ['it is a fox', 'no one sees'] });
  check('S49 another sentence than the one asked for: the word spaces are not read, the lines still are', !other.sure && other.space.spread === null && other.pitch.each.length === w0.lines.length - 1 && other.drift.value < 0.05, JSON.stringify([other.sure, other.space, other.drift.value]));
  const cut = w0.lines.slice(0, -1), some = read({ strokes: writePage(cut.map((l) => l.split(' ')), { ...clean, seed: 1 }).strokes, lines: w0.lines });
  check('S49 a page that stops a line short is read for the words that were written', some.sure && some.words.map((x) => x.text).join(' ') === cut.join(' ') && some.lines === cut.length, some.words.map((x) => x.text).join(' '));
  check('S49 no ink, no reading', P.readPage({ strokes: [], xh: 24, lines: w0.lines }) === null);
  // the sentence and the session
  const sizes = [[39.6, 5], [27.8, 8], [19.3, 4]], picks = sizes.map(([w, rows]) => P.SENTENCES.map((_, k) => { const id = P.chooseSentence(k, w, rows), l = P.linesFor(id, w, rows); return { id, n: l.length, whole: P.breakLines(P.SENTENCES[id], w).join(' ') === P.SENTENCES[id] }; }));
  check('S49 on each of the Duo\'s layouts a sentence takes three lines or more and no more than fit; a new one each session', picks.every((l, i) => l.every((x) => x.n >= 3 && x.n <= sizes[i][1] && x.whole) && new Set(l.map((x) => x.id)).size === P.SENTENCES.length), JSON.stringify(picks.map((l) => l.map((x) => x.n).join(''))));
  check('S49 three stages, ruled then faded then none; half an hour away ends the session', P.STAGES.map((x) => x.rules).join() === 'ruled,faded,none' && P.isLive({ stage: 2, lastAt: 0 }, 29 * 60000) && !P.isLive({ stage: 2, lastAt: 0 }, 31 * 60000) && !P.isLive(null, 0));
  // week by week: raw, a line a stage, and the same target whatever she wrote
  const stage = (k, st, day, o) => { const w = page(k, { ...clean, ...o }); return { stage: st, rules: P.stageOf(st).rules, createdAt: new Date(2027, 0, day, 12).getTime(), lines: w.lines, surface: { xh: 24, baselines: rules, inkWidthMm: 0.5, pxPerMm: 6, xHeightMm: 4, calibrated: true }, strokes: w.strokes }; };
  const good = [{ id: 'a', createdAt: 1, stages: [stage(1, 1, 4), stage(1, 3, 4, { rise: (l, i) => 0.1 * (i % 2) })] }], poor = [{ id: 'b', createdAt: 2, stages: [stage(1, 1, 4, { rise: (l, i) => 0.5 * (i % 2) }), stage(2, 1, 12, { rise: (l, i) => 0.7 * (i % 2) })] }];
  const gw = P.pageWeeks(good), bw = P.pageWeeks(poor), m = (k) => P.PAGE_MEASURES.find((x) => x.key === k), touch = (svg) => (/data-touch="([\d.]+)"/.exec(svg) || [])[1];
  check('S49 the chart holds raw x-heights, one line a stage, a point a week', Object.keys(gw.measures.drift).join() === '1,3' && bw.weeks.join() === '2027-01-04,2027-01-11' && bw.measures.drift[1].length === 2 && Math.abs(gw.measures.drift[3][0].mean - P.readingOfStage(good[0].stages[1]).drift.value) < 1e-12, JSON.stringify([gw.measures, bw.weeks]));
  check('S49 the line where lines touch is at 3.9, and it is the same line over a good record and a poor one', P.PAGE_MEASURES.filter((x) => x.touch != null).length === 3 && ['drift', 'closest', 'pitch'].every((k) => touch(P.pageChartSvg(gw, m(k))) === touch(P.pageChartSvg(bw, m(k)))) && Number(touch(P.pageChartSvg(bw, m('closest')))) === 3.9 && m('space').touch === undefined, JSON.stringify(P.PAGE_MEASURES.map((x) => x.touch)));
  const src = fs.readFileSync(path.join(REPO, 'hand-page.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  check('S49 no letter is scored: of the scoring engine it takes the resampler and the slant and nothing else', /import \{ resampleStep, slantOf \} from '\.\/hand-score\.js'/.test(src) && !/\b(GOOD|READERS|toScore|scoreAttempt|heightsOf|shapeDistance)\b/.test(src));
  // kept apart, and in the one file
  await KEEP.putSession({ ...good[0], unfinished: [{ stage: 2, strokes: good[0].stages[0].strokes.slice(0, 2), surface: {} }] });
  const out = JSON.parse(JSON.stringify(await KEEP.exportSessions())), again = await KEEP.importSessions([...out, { ...out[0], id: 'c' }, { id: 'broken' }]);
  check('S49 sessions are exported whole, unfinished ink included, and come back once: here already, new, and unreadable are told apart', out.length === 1 && out[0].stages.length === 2 && out[0].unfinished[0].strokes.length === 2 && JSON.stringify(again) === JSON.stringify({ added: 1, skipped: 1, invalid: 1 }) && (await KEEP.listSessions()).length === 2, JSON.stringify(again));
  check('S49 they are in a database of their own, which nothing that reads letters opens', /const DB = 'em-hand-page'/.test(fs.readFileSync(path.join(REPO, 'hand-page-store.js'), 'utf8')) &&
    fs.readdirSync(REPO).filter((f) => /^hand.*\.js$/.test(f) && !['hand.js', 'hand-page-view.js', 'hand-page-store.js', 'hand-build.js'].includes(f)).every((f) => !/hand-page-store|em-hand-page/.test(fs.readFileSync(path.join(REPO, f), 'utf8'))));
}
async function partFortySeven() {
  const M = await import(NODE_MOD['hand-models.js'] || here('hand-models.js')), K = await import(NODE_MOD['hand-cut.js'] || here('hand-cut.js')), RD = await import(NODE_MOD['hand-read.js'] || here('hand-read.js')), X = await import(NODE_MOD['hand-cross.js'] || here('hand-cross.js')), A = await import(NODE_MOD['hand-align.js'] || here('hand-align.js'));
  const surf = surfaceFor(4, 21), TPL = await wordModels(), rows = [], late = [];
  for (const [ch, orders] of Object.entries(X_ORDERS)) for (const order of orders) {
    const row = { order, n: 0, xFlagged: 0, letters: 0, flagged: 0, off: 0, partly: 0, y: 0 };
    (ch === 'x' ? X_WORDS : CAP_X_WORDS).forEach((w, i) => {
      const fx = writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 31 + i, models: { [ch]: order }, lift: (_, l) => w[l] === ch && ENDS_LOW.includes(order) }), sp = asWord(surf, w, fx), recs = K.glyphRecords(sp, TPL), j = judgeCuts(recs, fx.truth, w.length);
      row.letters += recs.length; row.flagged += j.flagged; row.off += j.off; row.y += recs.filter((r) => r.ch === 'y' && r.flagged).length;
      for (const r of recs.filter((q) => q.ch === ch)) {
        row.n++; if (r.flagged) { row.xFlagged++; continue; }
        // both strokes, nearly to their ends (a bow's last touch may go to the next letter)
        if (!fx.drawn[r.rep][r.i].every((d) => { const L = d.to - d.from, got = r.pieces.filter((p) => p.stroke === d.stroke).reduce((a, p) => a + Math.max(0, Math.min(p.to, d.to) - Math.max(p.from, d.from)), 0); return got >= 0.85 * L; })) row.partly++;
        if (/late/.test(order) && r.i < w.length - 1) late.push({ sp, r, d: fx.drawn[r.rep][r.i][1] });
      }
    });
    rows.push(row);
  }
  const say = JSON.stringify(rows);
  check('S47 an x or an X is not flagged, in whatever order and direction its two strokes were drawn, joined or lifted, the second put in after the word or not: under 5 in 100 in every one of ten orders', rows.every((r) => r.n >= 24 && r.xFlagged < 0.05 * r.n), say);
  check('S47 both of its strokes are its own, at least 95 in 100 times in every order', rows.every((r) => r.partly <= 0.05 * r.n), say);
  check('S47 it begins and ends where it was joined, and the letters beside it (the y of waxy too) are cut as well as in any word', rows.every((r) => r.off <= 0.06 * r.letters && r.flagged <= 0.06 * r.letters && r.y <= 1), say);
  // up into the stem of a tall letter, and never cut inside an arm
  const tall = ['axle', 'exbar', 'oxhide', 'boxkin'].flatMap((w, i) => { const fx = writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 50 + i, models: { x: 'xup' } }); return K.glyphRecords(asWord(surf, w, fx), TPL).filter((r) => r.ch === 'x').map((r) => ({ w, r, d: fx.drawn[r.rep][r.i] })); });
  check('S47 a second stroke that runs up into a tall letter (the h of oxhide) ends half way up the climb, not at the top of its stem', tall.every(({ r, d }) => !r.flagged && r.exit.at[1] > 0.6 && r.exit.at[1] < 1.6 && r.pieces.some((p) => p.stroke === d[1].stroke && Math.abs(p.to - d[1].to) < 22)), JSON.stringify(tall.map(({ w, r, d }) => [w, r.why.join(), r.exit && r.exit.at[1], r.pieces.at(-1), d[1]])));
  let inside = 0, seen = 0;
  for (const [ch, order] of [['x', 'xup'], ['x', 'xslash'], ['X', 'Xslash']]) (ch === 'x' ? X_WORDS : CAP_X_WORDS).forEach((w, i) => { const sp = asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 31 + i, models: { [ch]: order } })); K.wordReps(sp).forEach((rep) => { const r = RD.readWord(RD.inkOf(rep.strokes, w), TPL.letters, { cross: true }); if (!r || !r.limits) return; r.letters.forEach((l, j) => { if (!l.arms) return; seen++; if (r.spans[j][0] > l.arms.lo || r.spans[j][1] < l.arms.hi) inside++; }); }); });
  check('S47 it is cut outside its arms: no join runs into one', seen > 90 && inside === 0, `${inside} of ${seen}`);
  // the stroke put in after the word
  check('S47 a second stroke put in after the word is a piece of the x, marked as that, last, whole, and counted in its width', late.length >= 40 && late.every(({ sp, r, d }) => {
    const p = r.pieces[r.pieces.length - 1], u = K.glyphUnit(sp, r), all = u.strokes.flatMap((s) => s.uv.map((q) => q[0]));
    return p.cross === true && p.stroke === d.stroke && p.from === 0 && p.to === d.to && r.marks === 1 && Math.abs(r.left - Math.min(...all)) < 2e-4 && Math.abs(r.width - (Math.max(...all) - Math.min(...all))) < 3e-4;
  }), `${late.length} of them`);
  check('S47 taking the joins off such an x leaves its second stroke whole', late.every(({ sp, r }) => { const u = K.glyphUnit(sp, r), t = K.trimJoins(u, 0.1, 0.1); return t && t.strokes.at(-1).uv.length === u.strokes.at(-1).uv.length && t.strokes[0].uv.length < u.strokes[0].uv.length; }));
  // what is a crossing and what is only a loop
  const track = (model, i) => { const t = Math.tan((20 * Math.PI) / 180); return A.trackOf(writeJoined('n', 1, surf, { perRow: 1, slantMean: 20, seed: 60 + i, models: { n: model } }).strokes.map((s) => s.samples.map(([x, y]) => { const v = (surf.baselines[0] - y) / 21; return [x / 21 - v * t, v]; }))); };
  const loops = [...['bj', 'gj', 'yj', 'a', 'e', 'o', 'l', 'd', 'n', 'u', 'v', 'w', 'q', 's', 't', 'z']].map((m, i) => [m, X.crossingsOf(track(m, i), 'x').length]), real = Object.entries(X_ORDERS).flatMap(([ch, l]) => l.map((m, i) => [m, X.crossingsOf(track(m, i), ch).length]));
  const bows = [[[0, 0.92], [0.14, 1], [0.27, 0.8], [0.3, 0.5], [0.26, 0.2], [0.12, 0], [0, 0.05]], [[0.62, 0.95], [0.48, 1], [0.34, 0.8], [0.32, 0.5], [0.35, 0.2], [0.48, 0], [0.64, 0.05]]];
  loops.push(['a stroke touching itself', X.crossingsOf(A.trackOf([bows.flat()]), 'x').length]); real.push(['two bows', X.crossingsOf(A.trackOf(bows), 'x').length]);
  check('S47 a crossing is found in every x and X, and in no other letter: not in a loop, a bowl or a t', loops.every(([, n]) => n === 0) && real.every(([, n]) => n >= 1), JSON.stringify([loops, real]));
  // nothing else moves
  const x0 = asWord(surf, 'next', writeJoined('next', 4, surf, { ...REAL, perRow: 1, seed: 34 })), a0 = asWord(surf, 'and', writeJoined('and', 4, surf, { ...REAL, perRow: 1, seed: 34 })), was = (sp) => { const c = K.withCuts(sp, TPL); return { ...c, cutModels: c.cutModels.replace(/\/x\d+$/, '') }; };
  check('S47 a word with no x in it keeps the cut it had, and one with an x is cut again, once', K.isCurrentCut(was(a0), TPL) && K.isCurrentCut(was(a0)) && !K.isCurrentCut(was(x0), TPL) && !K.isCurrentCut(was(x0)) && K.isCurrentCut(K.withCuts(x0, TPL), TPL) && K.withCuts(a0, TPL).cutModels === `${TPL.key}/0`);
  const rep = K.wordReps(x0)[0], ink = RD.inkOf(rep.strokes, 'next');
  check('S47 no other letter is learned otherwise: what her letters are learned from is read as it was', !RD.readWord(ink, TPL.letters).limits && !!RD.readWord(ink, TPL.letters, { cross: true }).limits && M.MODEL_VERSION === 4 && K.CUT_VERSION === 3);
  // her own cut of a word stands, crossing or not
  const xs = K.glyphRecords(x0, TPL).filter((r) => r.rep === 0), at = K.beginnings(xs).map(([k, i], n) => [k, Math.round(i) + (n === 1 && i > 0 ? 3 : 0)]), mine = K.glyphRecords(RD.withCorrection(x0, rep, { at, own: [], when: 1 }), TPL).filter((r) => r.rep === 0);
  check('S47 where she cut the word herself, her cuts stand', JSON.stringify(K.beginnings(mine)) === JSON.stringify(at) && mine.every((r) => r.by === 'her' && !r.flagged));
}

/* S34: navigation (docs/hand-navigation.md). The up link's history step and the
   stack it reads (hand-nav.js), and the chooser as a resumable task
   (chooserProgress in hand-choose.js). Every expected value is written down here. */
const p3Picks = (CH, one) => Object.fromEntries(CH.CHOOSE_ORDER.map((ch) => [ch, one]));
async function partThirtyFour() {
  const N = await import(NODE_MOD['hand-nav.js'] || here('hand-nav.js'));
  const CH = await import(NODE_MOD['hand-choose.js'] || here('hand-choose.js'));
  // the stack a visit builds: home → lessons → L2 → drill, then scoring replaces the drill with its review
  let nav = { stack: [], i: -1 };
  for (const h of ['', '#/lessons', '#/lesson/L2', '#/drill/L2/n']) nav = N.recordEntry(nav, h, 'push');
  nav = N.recordEntry(nav, '#/review/x1', 'replace');
  check('S34 the stack after home → lessons → L2 → drill, scoring replacing the drill with its review',
    JSON.stringify(nav) === JSON.stringify({ stack: ['#/', '#/lessons', '#/lesson/L2', '#/review/x1'], i: 3 }), JSON.stringify(nav));
  const up = N.upStep(nav.stack, nav.i, '#/lesson/L2');
  check('S34 an up link to a parent that is an earlier entry goes back to it (history.go), never pushes',
    up.go === -1 && N.upStep(nav.stack, nav.i, '#/').go === -3 && N.upStep(nav.stack, 1, '').go === -1, JSON.stringify(up));
  const deep = N.upStep(['#/choose/e'], 0, '#/');
  check('S34 an up link whose parent is not behind it (a deep link, a launch from the icon) replaces the current entry',
    deep.replace === '#/' && deep.go === undefined && N.upStep(nav.stack, 1, '#/lesson/L2').replace === '#/lesson/L2', JSON.stringify(deep));
  let back = N.recordEntry(nav, '#/lessons', 'pop', 1);
  back = N.recordEntry(back, '#/lesson/L3', 'push');
  check('S34 going back then following a link drops the forward entries; a pop takes the entry\'s own index',
    JSON.stringify(back) === JSON.stringify({ stack: ['#/', '#/lessons', '#/lesson/L3'], i: 2 }), JSON.stringify(back));
  check('S34 a hole left by a pop is never taken for home', N.upStep([, '#/x'], 1, '#/').replace === '#/', JSON.stringify(N.upStep([, '#/x'], 1, '#/')));
  // the chooser's progress: picks per case, the letters in the order of their strokes, the next one that is ready
  const one = { source: 'one' }, picks = { a: one, b: one, c: one, A: one }, held = (o) => new Map(Object.entries(o));
  const p1 = CH.chooserProgress(picks, held({ e: 40, a: 30, l: 12, i: 11, f: 8 }));
  check('S34 the chooser goes by stroke: i l t, n m h r b p, o c e a d g q, v w x y k z, s f j u, then the capitals',
    p1.letters.map((x) => x.ch).join('') === 'iltnmhrbpoceadgqvwxykzsfjuABCDEFGHIJKLMNOPQRSTUVWXYZ', p1.letters.map((x) => x.ch).join(''));
  check('S34 the chooser\'s progress: 3 of 26 lowercase decided, 1 of 26 capitals; l, with 12 clean examples, is next; i with 11 and f with 8 are open, and thin',
    p1.lower.decided === 3 && p1.lower.total === 26 && p1.upper.decided === 1 && p1.upper.total === 26 && p1.next === 'l' && p1.ready === 2 && p1.thin === 2 && p1.waiting === 44 && !p1.letters.find((x) => x.ch === 'i').ready && p1.letters.find((x) => x.ch === 'f').n === 8, JSON.stringify({ ...p1, letters: 0 }));
  const p2 = CH.chooserProgress(picks, held({ f: 11 }));
  check('S34 with only thin letters left the next is one of those; with none in her words there is none', p2.next === 'f' && p2.ready === 0 && p2.thin === 1 && p2.waiting === 47 && CH.chooserProgress(picks, held({})).next === null, JSON.stringify({ ...p2, letters: 0 }));
  const p3 = CH.chooserProgress(Object.fromEntries(CH.CHOOSE_ORDER.map((ch) => [ch, one])), held({ i: 50 }));
  check('S34 every letter picked: 26 and 26 decided, nothing next', p3.decided === 52 && p3.next === null && p3.ready === 0 && p3.waiting === 0, JSON.stringify({ ...p3, letters: 0 }));
  // the state Eva was in on Jan 1: every capital one letter, every lowercase a group's average (and two picks from before a source was kept)
  const all = held(Object.fromEntries(CH.CHOOSE_ORDER.map((ch) => [ch, 50]))), her = Object.fromEntries(CH.CHOOSE_ORDER.map((ch) => [ch, ch >= 'a' ? (ch === 'd' || ch === 'n' ? { variant: 'A' } : { source: 'words' }) : one]));
  const p4 = CH.chooserProgress(her, all);
  check('S34 a letter chosen only as a group is not decided: 0 of 26 lowercase and 26 capitals, 26 as a group, and the first of them is next',
    p4.lower.decided === 0 && p4.upper.decided === 26 && p4.grouped === 26 && p4.ready === 26 && p4.next === 'i' && p4.letters.every((x) => x.picked !== x.grouped), JSON.stringify({ ...p4, letters: 0 }));
  const nextOf = (p, after) => CH.chooserProgress(p, all, after).next;
  check('S34 the next one is the next left after the letter in front of her, and round to the start: i passed over gives l, u gives i again, and the last one left gives itself',
    nextOf(her, 'i') === 'l' && nextOf({ ...her, l: one, t: one }, 'i') === 'n' && nextOf(her, 'u') === 'i' && nextOf({ ...p3Picks(CH, one), e: { source: 'words' } }, 'e') === 'e', JSON.stringify([nextOf(her, 'i'), nextOf(her, 'u')]));
}
async function partThirtyThree(CAT) {
  const CH = await import(NODE_MOD['hand-choose.js'] || here('hand-choose.js'));
  const { ruledRows } = await import(here('hand-ink.js'));
  const xh = 9, surf = { xh, baselines: ruledRows(304, xh), left: 6, pxPerMm: 9 / 4, calibrated: true, xHeightMm: 4 };
  const rows = surf.baselines.length, perRow = 6, reps = perRow * rows, FLOAT = 0.1;
  const T0 = new Date(2026, 11, 1, 9).getTime();
  const make = (float) => {
    const written = { ...surf, baselines: surf.baselines.map((b) => b - float * xh) };   // y down: up the page
    const specimens = [0, 1, 2].map((d) => ({ id: `xr${float}-${d}`, promptId: 'p-a', text: 'a', reps, createdAt: T0 + d * 86400000, surface: surf,
      strokes: write('a', reps, written, { perRow, seed: 900 + d, heightSd: 0.1 }) }));
    // the fixture's own geometry: per instance, its top above the ruled line and where it sits
    const inst = specimens.flatMap((sp) => sp.strokes.map((st, k) => {
      const base = surf.baselines[Math.floor(k / perRow)], ys = st.samples.map((q) => q[1]);
      return { row: `${sp.id}/${Math.floor(k / perRow)}`, line: (base - Math.min(...ys)) / xh, sits: (base - Math.max(...ys)) / xh };
    }));
    const rep = CAT.fullReport({ specimens });
    return { specimens, inst, rep, cat: rep.catalogue, sys: CH.systemOf(CAT.recordsOf({ specimens })) };
  };
  const on = make(0), up = make(FLOAT);
  const total = 3 * reps;
  const La = (c) => c.letters.find((e) => e.ch === 'a');
  check(`S33 a line of six a's is six letters: the catalogue and the chooser's system each count every repetition (${total}), not every line (${3 * rows})`,
    [on, up].every((x) => La(x.cat)?.vs.height?.n === total && x.cat.overall.xhN === total && x.sys.n.xh === total && x.sys.instances === total),
    [on, up].map((x) => `cat ${La(x.cat)?.vs.height?.n} sys ${x.sys.n.xh}/${x.sys.instances}`).join(' | '));
  const med = CAT.median;
  const perInst = med(on.inst.map((i) => i.line - i.sits));
  const rowsMax = new Map(); for (const i of on.inst) rowsMax.set(i.row, Math.max(rowsMax.get(i.row) ?? -Infinity, i.line - i.sits));
  const perLine = med([...rowsMax.values()]);
  check('S33 the x-height is the median of per-instance letter tops, not of each line\'s tallest: catalogue and chooser read the fixture\'s per-instance median within 0.02, and the per-line maximum stands more than 0.05 above it',
    Math.abs(on.cat.overall.xh - perInst) <= 0.02 && Math.abs(on.sys.xh - perInst) <= 0.02 && perLine - perInst > 0.05,
    `fixture ${perInst.toFixed(3)} (per-line max ${perLine.toFixed(3)}), catalogue ${on.cat.overall.xh?.toFixed(3)}, chooser ${on.sys.xh?.toFixed(3)}`);
  const lineUp = med(up.inst.map((i) => i.line)), sitsUp = med(up.inst.map((i) => i.sits));
  check('S33 written 0.10 above the ruled line, the letter top does not move (under 0.01, catalogue and chooser); the ruled-line reading moves 0.10 ± 0.01 and lands on the fixture\'s own; the float reads 0.10 ± 0.01',
    Math.abs(up.cat.overall.xh - on.cat.overall.xh) < 0.01 && Math.abs(up.sys.xh - on.sys.xh) < 0.01 &&
    Math.abs(up.cat.overall.xhLine - on.cat.overall.xhLine - FLOAT) <= 0.01 && Math.abs(up.sys.xhLine - on.sys.xhLine - FLOAT) <= 0.01 &&
    Math.abs(up.cat.overall.xhLine - lineUp) <= 0.02 && Math.abs(up.cat.overall.float - sitsUp) <= 0.01 && Math.abs(up.sys.float - sitsUp) <= 0.01 && Math.abs(sitsUp - FLOAT) < 1e-9,
    `top ${on.cat.overall.xh?.toFixed(3)} → ${up.cat.overall.xh?.toFixed(3)} (chooser ${on.sys.xh?.toFixed(3)} → ${up.sys.xh?.toFixed(3)}); from the line ${on.cat.overall.xhLine?.toFixed(3)} → ${up.cat.overall.xhLine?.toFixed(3)} (fixture ${lineUp.toFixed(3)}); float ${up.cat.overall.float?.toFixed(3)} / ${up.sys.float?.toFixed(3)}`);
  const text = CAT.reportText(up.rep);
  const o = up.cat.overall;
  check('S33 the report names both references: the letter top, and the ruled-line reading with the float that separates them',
    /LETTER TOP/.test(text) && text.includes(`Read from the RULED LINE instead`) && text.includes(`the same letters read ${o.xhLine.toFixed(2)} ruled x-heights (n ${total})`) &&
    text.includes(`sit a median ${o.float.toFixed(2)} ruled x-heights above the line`) && !/NaN|undefined/.test(text),
    (text.split('\n').find((l) => /RULED LINE/.test(l)) || 'missing').slice(0, 160));
}

async function partTwentyNine(CAT, S) {
  const { ruledRows } = await import(here('hand-ink.js'));
  const xh = 9, surf = { xh, baselines: ruledRows(304, xh), left: 6, pxPerMm: 9 / 4, calibrated: true, xHeightMm: 4 };
  const rows = surf.baselines.length, reps = 2 * rows;
  const T0 = new Date(2026, 11, 1, 9).getTime();
  let id = 0;
  const LET = [['n', 'n', 25], ['l', 'lasc', 25], ['y', 'ylong', 25], ['D', 'D', 0], ['I', 'I', 0], ['m', 'mlow', 25], ['x', 'x', 25], ['w', 'w', 25]];
  const specimens = [];
  for (let d = 0; d < 3; d++) for (const [ch, model, slantMean] of LET) specimens.push({ id: `m${id++}`, promptId: `p-${ch}`, text: ch, reps, createdAt: T0 + d * 86400000 + id * 60000,
    surface: surf, strokes: write(ch, reps, surf, { perRow: 2, seed: 600 + id, slantMean, shapeSd: 0.02, models: { [ch]: model } }) });
  // 1. rows, through the scoring's own segmentation (a hand-score mutant reaches this)
  const perRep = specimens.flatMap((sp) => S.segment(sp.strokes, surf, { kind: 'letter', text: sp.text }).reps.map((r) => ({ ch: sp.text, h: S.heightsOf({ row: r.row, strokes: r.letters.flatMap((c) => c.strokes) }) })));
  const resting = perRep.filter((p) => p.ch !== 'y');
  const unseated = resting.filter((p) => !p.h.resting || Math.abs(p.h.bottom) > 0.15);
  const ys = perRep.filter((p) => p.ch === 'y');
  check(`S29 portrait rows (${rows} of them, the page's own 3.6-x-height pitch, two repetitions a row): every repetition is its own unit and every resting letter sits on the baseline it was given`,
    rows >= 8 && Math.abs((surf.baselines[1] - surf.baselines[0]) / xh - 3.6) < 1e-9 && perRep.length === 3 * LET.length * reps && unseated.length === 0,
    `${perRep.length} units, ${unseated.length} unseated: ${unseated.slice(0, 4).map((p) => `${p.ch} ${p.h.bottom?.toFixed(2)}`).join(', ')}`);
  check('S29 a descender as long as the ascenders (2.0 x-heights) drawn as its own stroke stays with its letter: every y is 1.0 tall and descends 2.0',
    ys.length === 3 * reps && ys.every((p) => Math.abs(p.h.top - 1) < 0.15 && Math.abs(p.h.depth - 2) < 0.15), ys.slice(0, 3).map((p) => `${p.h.top?.toFixed(2)}/${p.h.depth?.toFixed(2)}`).join(' '));
  // 2. the catalogue
  const rep = CAT.fullReport({ specimens }), cat = rep.catalogue, L = (ch) => cat.letters.find((e) => e.ch === ch);
  const near = (a, b, tol) => a != null && Math.abs(a - b) <= tol;
  check('S29 every instance is measured for height and slant (n = every repetition, not the shape cap)', LET.every(([ch]) => L(ch).vs.height?.n === 3 * reps && L(ch).vs.slant?.n === 3 * reps), LET.map(([ch]) => `${ch} ${L(ch).vs.height?.n}`).join(' '));
  check('S29 the row audit: every stroke assigned on its own; a bottom anchor would move exactly the long tails off every row but the last; no resting letter off its baseline',
    cat.rows.disagree === 3 * 2 * (rows - 1) && cat.rows.sitOff === 0 && cat.rows.sitN === 3 * reps * LET.filter(([ch]) => ch !== 'y').length, JSON.stringify({ d: cat.rows.disagree, off: cat.rows.sitOff, n: cat.rows.sitN }));
  check('S29 the x-height is the LETTER TOP over the x-height letters: 1.00 ruled, and an m whose arches stop at 0.75 is 1.00 tall (its high turning points read 0.75)',
    near(cat.overall.xh, 1, 0.03) && near(L('m').vs.height?.median, 1, 0.04) && CAT.median(L('m').bodies.filter((x) => x != null)) < 0.8 && CAT.XH_LETTERS === XH_RESTATED,
    `xh ${cat.overall.xh} m top ${L('m').vs.height?.median} m body ${CAT.median(L('m').bodies.filter((x) => x != null))}`);
  check('S29 ascender, cap height and descender as multiples of the x-height: l 2.75, D and I 1.75, y descends 2.00',
    near(L('l').vs.height?.ratio, 2.75, 0.06) && near(L('D').vs.height?.ratio, 1.75, 0.05) && near(L('I').vs.height?.ratio, 1.75, 0.05) && near(L('y').vs.depth?.ratio, 2, 0.06),
    ['l', 'D', 'I'].map((c) => `${c} ${L(c).vs.height?.ratio?.toFixed(2)}`).join(' ') + ` y ${L('y').vs.depth && L('y').vs.depth?.ratio?.toFixed(2)}`);
  check('S29 stem letters measure cleanly: upright D and I within 2° of 0 in a hand whose l reads within 2° of 25',
    near(L('D').vs.slant?.median, 0, 2) && near(L('I').vs.slant?.median, 0, 2) && near(L('l').vs.slant?.median, 25, 2), ['D', 'I', 'l'].map((c) => `${c} ${L(c).vs.slant?.median?.toFixed(1)}`).join(' '));
  const stemSl = cat.letters.filter((e) => !DIAG_RESTATED.includes(e.ch)).flatMap((e) => e.slants).filter((x) => x != null);
  check('S29 diagonal letters (x, w, y) are flagged low confidence and kept out of the overall slant and the "leans" test',
    ['x', 'w', 'y'].every((c) => L(c).vs.slant?.lowConfidence && !L(c).outliers.some((o) => /lean/.test(o))) && !L('l').vs.slant?.lowConfidence && cat.overall.slant === CAT.median(stemSl) && cat.overall.slantN === stemSl.length,
    `x ${L('x').vs.slant?.median?.toFixed(1)}° ${L('x').outliers} overall ${cat.overall.slant?.toFixed(1)}`);
  const text = CAT.reportText(rep);
  check('S29 the report gives every letter top, the cap heights, ascenders and descenders with their n, flags the diagonals, and states the row audit',
    /LETTER TOP/.test(text) && /Cap height \(× x-height\): D 1\.7\d \(n 54\), I 1\.7\d \(n 54\)/.test(text) && /Descenders.*y (1\.9|2\.0)\d \(n 54\)/.test(text) && /\| x \| 54 \|.*LOW CONFIDENCE \|/.test(text) && /A bottom anchor would move 48 of/.test(text) && !/NaN|undefined/.test(text),
    (text.split('\n').find((l) => /Cap height/.test(l)) || '').slice(0, 120));
}

function partTwentySeven(CAT, S) {
  const { surf, att } = catAttempts();
  const T = (d, mins = 0) => CAT_T0 + d * CAT_DAY + mins * 60000;
  const build = (attempts, specimens = []) => { const rec = CAT.recordsOf({ attempts, specimens }); return { rec, cat: CAT.buildCatalogue(rec) }; };
  const L = (cat, ch) => cat.letters.find((e) => e.ch === ch);
  // 1. instances
  {
    const A = [
      att('L4', 'v', 'v', 8, { seed: 1 }, T(0)),
      att('L2', 'word', 'hymn', 6, { seed: 2, fit: 0.25 }, T(0, 1)),
      att('L7', 'rn', 'rn', 6, { seed: 3, advance: 0.5 }, T(0, 2)),               // the r and n touch: joined, not split
      att('L6', 'w-sharp', 'w', 8, { seed: 4, models: { w: 'wsharp' } }, T(0, 3)),
      { ...att('L9', 'sig', 'signature', 4, { construction: ['sig'], advance: 0.3, gap: 2.2 }, T(0, 4)) },
    ];
    const { cat } = build(A);
    check('S27 a letter drill gives one instance per repetition (v: 8)', L(cat, 'v') && L(cat, 'v').n === 8, String(L(cat, 'v') && L(cat, 'v').n));
    check('S27 a word is split into its letters by the scoring\'s segmentation (hymn × 6: h y m n, 6 each)', ['h', 'y', 'm'].every((c) => L(cat, c) && L(cat, c).n === 6) && L(cat, 'n').n === 6, ['h', 'y', 'm', 'n'].map((c) => `${c} ${L(cat, c) && L(cat, c).n}`).join(', '));
    check('S27 a joined word is not split, and is counted (rn × 6 joined)', cat.joined === 6 && !L(cat, 'r'), `joined ${cat.joined}`);
    check('S27 the L6 bake-off letters are kept out of the natural catalogue (no w), and counted', !L(cat, 'w') && cat.bakeoffInstances === 8, `bake-off ${cat.bakeoffInstances}`);
    check('S27 the signature is left out (a mark, not letters)', cat.signature === 1 && !L(cat, 's'), `signature ${cat.signature}`);
    const y = L(cat, 'y');
    check('S27 a word letter carries its context (y in hymn: after h, before m, medial)', !!y && y.instances.every((i) => i.prev === 'h' && i.next === 'm' && i.pos === 'medial'));
    const frame = L(cat, 'v').overlay.frames[0], unit = L(cat, 'v').instances[0].unit;
    check('S27 the overlay keeps every raw sample, and a median is drawn over the set built the same way',
      frame.reduce((n, st) => n + st.pts.length, 0) === unit.strokes.reduce((n, st) => n + st.uv.length, 0) && Array.isArray(L(cat, 'v').overlay.median));
    const sh = S.READERS.shape({ units: L(cat, 'v').instances.map((i) => i.unit), drill: { kind: 'letter', text: 'v' } });
    check('S27 the scatter is the shape reader\'s own answer on the pooled instances (one reading per metric)', sh.metric.value === L(cat, 'v').scatter);
  }
  // 2. ranking, minimums, the n
  {
    const A = [0, 1, 2].flatMap((d) => [att('L4', 'v', 'v', 4, { shapeSd: 0.02, seed: 10 + d }, T(d)), att('L2', 'n', 'n', 4, { shapeSd: 0.07, seed: 20 + d }, T(d, 1)),
      att('L3', 'o', 'o', 1, { seed: 30 + d }, T(d, 2))]);
    const { cat } = build(A);
    const v = L(cat, 'v'), n = L(cat, 'n'), o = L(cat, 'o');
    check('S27 the ranking is best to worst by shape scatter (v at 0.02 noise before n at 0.07)', v.rank === 1 && n.rank === 2 && cat.ranked[0] === v, `v ${v.rank} n ${n.rank}`);
    check(`S27 a letter under ${CAT.RANK_MIN_N} instances is not ranked (o: 3)`, o.rank == null && cat.unranked.includes(o));
    check(`S27 under ${CAT.CLUSTER_MIN_N} instances the verdict is "not enough data", never a form (v: 12 is enough, o: 3 is not)`,
      o.verdict.kind === 'insufficient' && /3 instances/.test(CAT.verdictText(o)) && v.verdict.kind !== 'insufficient', CAT.verdictText(o));
    check(`S27 nothing is "ready" under ${CAT.READY_N} over ${CAT.READY_DAYS} days (v: 12 over 3 is provisional)`, v.ready && !v.ready.ok && v.ready.want >= CAT.READY_N);
  }
  // 3. one form or more, and the predictor
  {
    const r = rng(5);
    const one = build([0, 1, 2].map((d) => att('L4', 'v', 'v', 8, { shapeSd: 0.06, seed: 40 + d }, T(d)))).cat;
    check('S27 one form written with noise reads as one form (silhouette under the bar)', L(one, 'v').verdict.kind === 'one', `${CAT.verdictText(L(one, 'v'))}`);
    const cons = Array.from({ length: 24 }, () => (r() < 0.5 ? 'y' : 'yd'));
    const rnd = build([0, 1, 2].map((d) => att('L4', 'y', 'y', 8, { shapeSd: 0.02, seed: 50 + d, construction: cons.slice(d * 8, d * 8 + 8) }, T(d)))).cat;
    check('S27 two forms at random read as two forms with NO predictor', L(rnd, 'y').verdict.kind === 'many-unpredicted', CAT.verdictText(L(rnd, 'y')));
    check('S27 …and the letter is flagged as built two ways', L(rnd, 'y').build.twoWays, JSON.stringify(L(rnd, 'y').build.groups));
    const P = [0, 1, 2].flatMap((d) => [att('L2', 'word', 'hymn', 6, { shapeSd: 0.02, seed: 60 + d, fit: 0.25 }, T(d)), att('L4', 'y', 'y', 8, { shapeSd: 0.02, seed: 70 + d, models: { y: 'yd' } }, T(d, 2))]);
    const pr = build(P).cat;
    check('S27 two forms that follow the context read as predicted, and the confounded predictors are named together',
      L(pr, 'y').verdict.kind === 'many-predicted' && L(pr, 'y').verdict.by.length >= 2 && L(pr, 'y').verdict.by.some((b) => /drill/.test(b)), CAT.verdictText(L(pr, 'y')));
    const D = [0, 1, 2, 3].map((d) => att('L4', 'y', 'y', 8, { shapeSd: 0.02, seed: 80 + d, models: d < 2 ? {} : { y: 'yd' } }, T(d)));
    const dr = build(D).cat;
    check('S27 a form that changed between days is predicted by the day (a drift, said as one)', L(dr, 'y').verdict.kind === 'many-predicted' && L(dr, 'y').verdict.by.length === 1 && /day/.test(L(dr, 'y').verdict.by[0]), CAT.verdictText(L(dr, 'y')));
    const p = L(dr, 'y').pairs;
    check('S27 across days scatters more than within an attempt when the form drifted', p.across.mean > 1.5 * p.attempt.mean, `${p.across.mean.toFixed(3)} vs ${p.attempt.mean.toFixed(3)}`);
    const oneDay = build([0, 1].map((k) => att('L4', 'v', 'v', 8, { shapeSd: 0.03, seed: 90 + k }, T(0, k)))).cat;
    check('S27 written on one day: no across-day pair, and the report says so', L(oneDay, 'v').pairs.across.n === 0 && /one day/.test(CAT.reportText(CAT.analyse(oneDay, CAT.recordsOf({ attempts: [0, 1].map((k) => att('L4', 'v', 'v', 8, { shapeSd: 0.03, seed: 90 + k }, T(0, k))) })))));
  }
  // 4. outliers against the overall medians
  {
    const A = [['n', 'L2', 'n'], ['m', 'L2', 'm'], ['h', 'L2', 'h'], ['v', 'L4', 'v'], ['l', 'L1', 'l'], ['i', 'L1', 'i'], ['o', 'L3', 'o'], ['u', 'L5', 'u'], ['c', 'L3', 'c']].map(([t, l, d], k) => att(l, d, t, 8, { shapeSd: 0.02, seed: 100 + k }, T(k % 3, k)));
    A.push(att('L4', 'x', 'x', 8, { shapeSd: 0.02, seed: 119, models: { x: 'x106' } }, T(2, 31)));   // 6% tall: far by z, under the size floor (and diagonal: outside the slant test)
    A.push(att('L2', 'b', 'b', 8, { shapeSd: 0.02, slantMean: 15, seed: 120 }, T(1, 30)));
    const { cat } = build(A);
    check('S27 a letter written 15° off the rest is flagged as leaning, against the overall median, and nothing else is flagged', L(cat, 'b').outliers.includes('leans right of the rest') && cat.letters.every((e) => e.ch === 'b' || e.outliers.length === 0), `${L(cat, 'b').outliers} | ${L(cat, 'b').vs.slant.diff.toFixed(1)}°`);
  }
  // 5. warm-up, speed, recalibration
  {
    const A = [];
    for (let k = 0; k < 8; k++) for (let j = 0; j < 4; j++) A.push(att('L4', 'v', 'v', 8, { shapeSd: j === 0 ? 0.09 : 0.02, seed: 200 + 4 * k + j }, T(Math.floor(k / 2), (k % 2) * 120 + j)));
    const rec = CAT.recordsOf({ attempts: A });
    const w = CAT.warmUp(CAT.scoredRecords(rec));
    check('S27 warm-up: a noisy first attempt in each sitting is found (8 sittings)', w.verdict === 'warm-up' && w.sittings === 8 && w.meanDiff < 0, JSON.stringify(w));
    const few = CAT.warmUp(CAT.scoredRecords(CAT.recordsOf({ attempts: A.slice(0, 8) })));
    check('S27 warm-up under three sittings is not enough data', few.verdict === 'insufficient');
    const B = [];
    for (let k = 0; k < 8; k++) B.push(att('L4', 'v', 'v', 8, k % 2 ? { shapeSd: 0.07, msPerSample: 2, seed: 300 + k } : { shapeSd: 0.015, msPerSample: 8, seed: 300 + k }, T(k % 3, k)));
    const sp = CAT.speedQuality(CAT.buildCatalogue(CAT.recordsOf({ attempts: B })));
    check('S27 speed against quality: faster letters written looser read as "faster is less consistent", with its n (64 written, the cap of 60 measured)', sp.verdict === 'faster-worse' && sp.n === CAT.CAP && sp.rho > 0, JSON.stringify({ v: sp.verdict, rho: sp.rho, n: sp.n }));
    const k = CAT.proposeCalibration(CAT.scoredRecords(rec));
    const vals = CAT.scoredRecords(rec).map((x) => x.metrics.shape.value);
    const p10 = (() => { const a = [...vals].sort((x, y) => x - y), i = (a.length - 1) * 0.1, lo = Math.floor(i); return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (i - lo); })();
    check('S27 recalibration: the proposed "good" is her best decile (10th percentile, restated here), and nothing is applied', Math.abs(k.good.shape.proposed - p10) < 1e-12 && k.good.shape.proposed < k.good.shape.median && k.applied === false && S.GOOD.shape === 0.13 && k.good.shape.current === S.GOOD.shape, `${k.good.shape.proposed} vs ${p10}`);
    check(`S27 recalibration: a metric under ${CAT.CALIB_MIN} attempts proposes nothing (spacing on letter drills: 0)`, k.good.spacing.proposed === null && k.good.spacing.n === 0 && k.ready === false);
    check('S27 recalibration: a metric that never varied gets weight 0, said (construction always 100)', k.weights.construction.constant === true && k.weights.construction.rho === 0);
  }
  // 6. the paper comparison on capture specimens: the ampersand, capitals
  {
    const sp = [0, 1, 2].map((d) => ({ id: `s${d}`, promptId: 'punct-26', text: '&', reps: 6, createdAt: T(d), surface: surf, strokes: write('&', 4, surf, { seed: 400 + d, models: { '&': 'amp3ticks' }, perRow: 8 }) }));
    const rec = CAT.recordsOf({ specimens: sp });
    const rep = CAT.analyse(CAT.buildCatalogue(rec), rec);
    const amp = rep.paper.find((x) => /ampersand/.test(x.claim)), caps = rep.paper.find((x) => /Capitals/.test(x.claim));
    check('S27 paper: her own ampersand (opening left, the bar in two ticks) matches the paper finding, with its n', amp.verdict === 'match' && /in 12 of 12/.test(amp.evidence), amp.verdict + ' ' + amp.evidence);
    check('S27 paper: no capitals in the data → "insufficient", never a verdict', caps.verdict === 'insufficient');
    const text = CAT.reportText(rep);
    check('S27 the report carries every letter and no NaN or undefined', /\| & \|/.test(text) && !/NaN|undefined/.test(text));
  }
  // 7. "collapses" is a size claim: a slope with no knee is not a collapse (her first export: rho 0.08, no knee)
  {
    const { rec, cat } = build([]);
    const sp = (knee, word) => ({ verdict: 'faster-worse', rho: 0.08, p: 0.011, n: 1146, table: [], knee, natural: { word, wordN: 102 } });
    const claim = (x) => CAT.paperComparison(cat, rec, x).find((i) => /collapses/.test(i.claim));
    const slope = claim(sp(null, 12.2)), atWords = claim(sp({ from: 10.4, fifth: 2 }, 12.2)), above = claim(sp({ from: 16.9, fifth: 4 }, 12.2));
    check('S27 paper: a faster-is-worse slope with no knee is "diverge", said as nothing collapsing; a knee at or under her word speed is "match"; a knee above it "diverge"',
      slope.verdict === 'diverge' && /nothing collapses/.test(slope.evidence) && atWords.verdict === 'match' && above.verdict === 'diverge' && /faster than you write words/.test(above.evidence),
      [slope, atWords, above].map((i) => i.verdict).join(','));
  }
  // 8. nothing stored: the report says so, and no sentence claims a day or a ruling it never saw
  {
    const text = CAT.reportText(CAT.fullReport({}));
    check('S27 an empty export reports "Nothing stored yet" — not "written on one day", not "ruled at  mm"',
      /Nothing stored yet/.test(text) && !/written on one day/.test(text) && !/ruled at\s+mm/.test(text) && /no record carries a ruled size/.test(text) && !/NaN|undefined/.test(text));
  }
  // 9. days are LOCAL days: the CLI counts them in --tz, else the export's own zone, else the machine's
  {
    const at = Date.UTC(2026, 11, 15, 23, 40);                 // 23:40 and 00:20 UTC: one evening, across midnight UTC
    const doc = { format: 'em-hand', version: 2, scoringVersion: 2, attempts: [att('L4', 'v', 'v', 8, { seed: 11 }, at), att('L4', 'v', 'v', 8, { seed: 12 }, at + 40 * 60000)], specimens: [] };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hand-cat-')), f = path.join(dir, 'export.json');
    const run = (d, ...extra) => { fs.writeFileSync(f, JSON.stringify(d)); const r = spawnSync(process.execPath, [path.join(REPO, 'tools', 'hand-catalogue.mjs'), f, ...extra], { encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } }); return { days: (/over (\d+) days?/.exec(r.stdout) || [])[1], zone: r.stderr }; };
    const utc = run(doc), la = run(doc, '--tz', 'America/Los_Angeles'), own = run({ ...doc, timeZone: 'America/Los_Angeles' }), over = run({ ...doc, timeZone: 'America/Los_Angeles' }, '--tz', 'UTC');
    fs.rmSync(dir, { recursive: true, force: true });
    check('S27 the CLI counts days in the writer\'s zone: one evening across midnight UTC is 2 days on a UTC machine, 1 in --tz America/Los_Angeles, 1 by the export\'s own timeZone, and --tz wins over it; it says which zone it used',
      utc.days === '2' && la.days === '1' && own.days === '1' && over.days === '2' && /--tz/.test(la.zone) && /export's own zone/.test(own.zone) && /names none/.test(utc.zone),
      JSON.stringify({ utc: utc.days, la: la.days, own: own.days, over: over.days }));
  }
}

/* S9: L4, the diagonals. */
function partNine(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L4');
  const models = LESSON_MODELS.L4;
  check('S9 L4 is playable', lesson && lesson.ready === true);
  for (const d of lesson.drills) {
    const opts = d.kind === 'letter' ? { perRow: 4 } : { perRow: d.kind === 'rhythm' ? 2 : 3, fit: 0.3 };
    const r = S.scoreAttempt(write(d.text, d.reps, surf, { ...opts, models }), surf, d);
    const ms = all(r);
    const want = d.kind === 'rhythm' ? d.reps * d.text.length : d.reps;
    check(`S9 L4/${d.id} (${d.text}): a perfect set scores 100 on every metric that applies, ${want} units`,
      r.headline === 100 && r.units.length === want && Object.values(ms).every((v) => v === null || v === 100), `${r.units.length} units ${JSON.stringify(ms)}`);
  }
  const drill = (text) => ({ kind: 'letter', text });
  const sc = (text, opts, d = drill(text)) => S.scoreAttempt(write(text, 8, surf, { perRow: 4, models, ...opts }), surf, d);
  const isolate = (name, text, opts, key) => {
    name = gname(name); opts = gscale(opts);
    const ms = all(sc(text, opts));
    const rest = Object.entries(ms).filter(([k, v]) => k !== key && k !== 'shape' && v !== null);
    check(`S9 ${name}: moves ${key} (${ms[key]}); the rest stay ≥ 92`, ms[key] != null && ms[key] < 90 && rest.every(([, v]) => v >= 92), JSON.stringify(ms));
  };
  isolate('v slant sd 4°', 'v', { slantSd: 4 }, 'slant');
  isolate('x slant sd 4°', 'x', { slantSd: 4 }, 'slant');
  isolate('w height sd 10%', 'w', { heightSd: 0.1 }, 'xheight');
  isolate('v height sd 10%', 'v', { heightSd: 0.1 }, 'xheight');
  {
    // a k's arms are diagonals read for slant, like x's arms and s's spine: their angle follows the letter's
    // proportions, so a height change tilts them. At v2's 10% that stayed under the bar; v3's targets need
    // the distortion sized in their units (25%), and at that size the arms visibly tilt too, as on s and x.
    const ms = all(sc('k', gscale({ heightSd: 0.1 })));
    check(`${gname('S9 k height sd 10% (an ascender letter: its full height)')}: moves xheight (${ms.xheight}); baseline, shape and construction stay ≥ 92 (slant reads the arms, which a height change tilts)`,
      ms.xheight < 90 && ms.baseline >= 92 && ms.shape >= 92 && ms.construction >= 92, JSON.stringify(ms));
  }
  isolate('y baseline sd 0.1 xh (the v sits, the diagonal hangs)', 'y', { baselineSd: 0.1 }, 'baseline');
  isolate('z baseline sd 0.1 xh', 'z', { baselineSd: 0.1 }, 'baseline');
  {
    // the defect the split exists for: unsplit, a v's two arms are one run and a
    // pure height change on w read as a slant change (slant < 50 under v1's
    // L1–L3 reading); split at the point, the w's slant does not move
    const w = all(sc('w', { heightSd: 0.1 })).slant;
    check('S9 split runs: a w whose height varies keeps its slant (≥ 95; read unsplit it fell under 50)', w != null && w >= 95, `slant ${w}`);
  }
  // the diagonals: collect first, then judge
  {
    const v = sc('v', {}).diagonals, x = sc('x', {}).diagonals, z = sc('z', {}).diagonals;
    const near = (o, a) => o && Math.abs(o.mean - a) < 0.5;
    check('S9 v reads its two arms apart: \\ and / both at 16.7° from vertical, one each per repetition',
      v && near(v.falling, 16.7) && near(v.rising, 16.7) && v.falling.n === 8 && v.rising.n === 8, v ? `\\ ${v.falling && v.falling.mean.toFixed(2)} / ${v.rising && v.rising.mean.toFixed(2)}` : 'none');
    check('S9 x reads 28.8° both ways; z reads one / diagonal and no \\', near(x && x.falling, 28.8) && near(x && x.rising, 28.8) && z && !z.falling && near(z.rising, 28.8));
    const wide = sc('v', { construction: ['v', 'vwide'] }).diagonals;
    check('S9 half the v opened to 23°: the reading rises and spreads', wide && wide.rising.mean > 18.5 && wide.rising.sd > 2.5, wide ? `/ ${wide.rising.mean.toFixed(2)} ± ${wide.rising.sd.toFixed(2)}` : 'none');
    const lean = sc('v', { slantMean: 10 }).diagonals;
    check('S9 a 10° lean moves the two kinds apart (/ steeper from vertical, \\ nearer it)', lean && lean.rising && lean.rising.mean > 20 && (!lean.falling || lean.falling.mean < 12), JSON.stringify(lean && { r: lean.rising, f: lean.falling }));
    check('S9 a stem is not a diagonal (l reads none)', sc('l', {}).diagonals === null);
  }
  {
    const x1 = sc('x', { construction: ['x', 'x', 'x1', 'x', 'x', 'x', 'x', 'x'] });
    check('S9 an x made in one stroke once in eight: construction flags it', x1.metrics.construction.score < 100 && /1 of 8 in 1 stroke/.test(x1.metrics.construction.detail), x1.metrics.construction.detail);
    const y4 = write('y', 1, surf, { models }), y2 = write('y', 1, surf, {});
    check('S9 the lesson writes its own y (two diagonals), L2\'s hymn keeps the cup', y4.length === 2 && y2.length === 1);
  }
}

/* S10: L5, the rest. */
function partTen(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L5');
  check('S10 L5 is playable', lesson && lesson.ready);
  for (const d of lesson.drills) {
    const r = S.scoreAttempt(write(d.text, d.reps, surf, { perRow: 4 }), surf, d);
    const ms = all(r);
    check(`S10 L5/${d.id} (${d.text}): a perfect set scores 100 on every metric that applies`,
      r.headline === 100 && r.units.length === d.reps && Object.values(ms).every((v) => v === null || v === 100), JSON.stringify(ms));
  }
  const D = (text, extra = {}) => ({ kind: 'letter', text, ...extra });
  const sc = (text, opts, d = D(text)) => S.scoreAttempt(write(text, 8, surf, { perRow: 4, ...opts }), surf, d);
  const isolate = (name, text, opts, key) => {
    name = gname(name); opts = gscale(opts);
    const ms = all(sc(text, opts));
    const rest = Object.entries(ms).filter(([k, v]) => k !== key && k !== 'shape' && v !== null);
    check(`S10 ${name}: moves ${key} (${ms[key]}); the rest stay ≥ 92`, ms[key] != null && ms[key] < 90 && rest.every(([, v]) => v >= 92), JSON.stringify(ms));
  };
  isolate('u slant sd 4°', 'u', { slantSd: 4 }, 'slant');
  isolate('f slant sd 4°', 'f', { slantSd: 4 }, 'slant');
  {
    // an s's spine is a diagonal, read for slant like x's arms (v1's L5 reading cut it into pieces and read
    // none); its angle follows the letter's proportions, so a height change moves slant too, as on x
    const ms = all(sc('s', gscale({ heightSd: 0.1 })));
    check(`${gname('S10 s height sd 10%')}: moves xheight (${ms.xheight}); baseline and construction stay ≥ 92 (slant reads the spine, which a height change tilts)`,
      ms.xheight < 90 && ms.baseline >= 92 && ms.construction >= 92, JSON.stringify(ms));
  }
  isolate('u height sd 10%', 'u', { heightSd: 0.1 }, 'xheight');
  isolate('s baseline sd 0.1 xh', 's', { baselineSd: 0.1 }, 'baseline');
  isolate('u baseline sd 0.1 xh', 'u', { baselineSd: 0.1 }, 'baseline');
  {
    const j = sc('j', {});
    check('S10 a j hangs: measured from the ruled line, its baseline drift n/a with the reason', j.heights.every((h) => h.resting === false && h.bottom === 0) &&
      j.metrics.baseline.score === null && /no point resting on the baseline in 8 of 8/.test(j.metrics.baseline.detail) && /from the ruled baseline/.test(j.heightKind), j.metrics.baseline.detail);
    const longH = all(sc('j', { construction: ['j', 'jlong'] }));
    check('S10 half the j with a 35% longer descender: hanging, it moves no baseline or height score (the v1 fallback read it as both, baseline < 50)',
      longH.baseline === null && longH.xheight === 100, `hanging ${JSON.stringify(longH)}`);
    const jl = sc('j', { construction: ['j', 'jlong'] }).extents;
    const j0 = j.extents;
    check('S10 the descender reach is read (1.00 x-heights) and spreads when half the j fall further',
      !!(j0 && j0.depth && Math.abs(j0.depth.mean - 1) < 0.02 && jl && jl.depth && jl.depth.sd > 0.15 && jl.depth.mean > 1.1), JSON.stringify({ j0: j0 && j0.depth, jl: jl && jl.depth }));
    const f = sc('f', {}).extents, fb = sc('f', { baselineSd: 0.1 }).extents;
    check('S10 f\'s ascender reach is read (1.98) and a baseline shift leaves it alone (it is measured from where the letter sits)',
      !!(f && f.top && Math.abs(f.top.mean - 1.98) < 0.02 && fb && fb.top && fb.top.sd < 0.01), JSON.stringify({ f: f && f.top, under: fb && fb.top }));
    const s5 = sc('s', {});
    check('S10 s reads its slant from its spine (a perfect set: 100 on every metric, slant included)', s5.metrics.slant.score === 100 && s5.headline === 100);
    check('S10 an x-height letter has no reach note (u)', sc('u', {}).extents === null);
  }
}

/* S11: L7, joins and the confusable pairs. */
function partEleven(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L7');
  check('S11 L7 is playable and the three pairs are declared both ways',
    lesson && lesson.ready &&
    [['rn', 'm'], ['cl', 'd'], ['vv', 'w']].every(([a, b]) => Lmod.findDrill('L7', a).pair === b && Lmod.findDrill('L7', b).pair === a));
  for (const d of lesson.drills) {
    const r = S.scoreAttempt(write(d.text, d.reps, surf, { perRow: 3, fit: 0.3 }), surf, d);
    const ms = all(r);
    check(`S11 L7/${d.id} (${d.text}): a perfect set scores 100 on every metric that applies, ${d.reps} units`,
      r.headline === 100 && r.units.length === d.reps && Object.values(ms).every((v) => v === null || v === 100), `${r.units.length} units ${JSON.stringify(ms)}`);
  }
  const rn = Lmod.findDrill('L7', 'rn');
  {
    const joined = S.scoreAttempt(write('rn', 6, surf, { perRow: 3, fit: 0.05 }), surf, rn);
    check('S11 six JOINED rn are six repetitions: the gaps show no break, and the reading nearer the six asked for is every gap a word gap (the count rule makes three)',
      joined.units.length === 6 && joined.joins && joined.joins.joined === 6 && joined.notes.some((x) => /join \(or touch\) in every one of 6/.test(x)),
      `${joined.units.length} units`);
    const mixed = S.scoreAttempt(write('rn', 6, surf, { perRow: 3, fit: 0.05 }).concat([]), surf, rn);
    const apart = S.scoreAttempt(write('rn', 6, surf, { perRow: 3, fit: 0.3 }), surf, rn);
    check('S11 the same six apart read as six that stand apart', apart.units.length === 6 && apart.joins && apart.joins.joined === 0 && mixed.joins.of === 6);
  }
  {
    const r = S.scoreAttempt(write('tilt', 6, surf, { perRow: 3, advanceSd: 0.15 }), surf, { kind: 'word', text: 'tilt', reps: 6 });
    check('S11 a noisily spaced tilt is six words of four letters: its gaps show no break, and the count rule is the reading nearer the six asked for (v1\'s gap rule cut it at every letter)',
      r.seg.reps.length === 6 && r.seg.reps.every((x) => x.letters.length === 4), r.seg.reps.map((x) => x.letters.length).join(','));
    {
      // one letter gap pinched to 0.2 xh (still two clusters): a jump among the letter gaps (0.2 → 0.56, ×2.8)
      // out-ratios the true break (0.88 → 1.64, ×1.9); the break kept splits the gaps into the two heaviest classes
      const st = write('tilt', 6, surf, { perRow: 3 });
      const shift = 0.68 * surf.xh;
      for (const k of [4, 5, 6]) st[k].samples = st[k].samples.map((q) => [q[0] - shift, ...q.slice(1)]);
      const p = S.scoreAttempt(st, surf, { kind: 'word', text: 'tilt', reps: 6 });
      check('S11 a pinched letter gap does not split the words: the break is the heaviest two-class split, not the largest ratio',
        p.seg.reps.length === 6 && p.seg.reps.every((x) => x.letters.length === 4), p.seg.reps.map((x) => x.letters.length).join(','));
    }
  }
  const units = (text, opts) => S.scoreAttempt(write(text, 6, surf, { perRow: 3, fit: 0.3, ...opts }), surf, Lmod.findDrill('L7', text) || rn).units;
  const noisy = (seed) => ({ wobble: 0.009, shapeSd: 0.03, seed });
  const reads = [['rn', 'm'], ['cl', 'd'], ['vv', 'w']].map(([a, b]) => [a, b, S.distinguishability(units(a, noisy(3)), units(b, noisy(5)))]);
  check('S11 each confusable pair, written with noise, reads as distinct (cross ≥ 2× the own spread)', reads.every(([, , r]) => r && r.distinct && r.ratio >= 2),
    reads.map(([a, b, r]) => `${a}/${b} ${r ? r.ratio.toFixed(2) : '—'}`).join(', '));
  const self = ['m', 'd', 'w'].map((x) => S.distinguishability(units(x, noisy(3)), units(x, noisy(9))));
  check('S11 a set read against another set of the same letter is not distinct (ratio near 1)', self.every((r) => r && !r.distinct && r.ratio < 1.5), self.map((r) => r && r.ratio.toFixed(2)).join(', '));
  const rnAsM = S.distinguishability(units('rn', { ...noisy(3), construction: ['m'] }), units('m', noisy(5)));
  check('S11 an rn written as m scores as the same shape', rnAsM && !rnAsM.distinct, rnAsM && rnAsM.ratio.toFixed(2));
}

/* S12: L8, word endings and whole words. */
function partTwelve(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L8');
  check('S12 L8 is playable', lesson && lesson.ready);
  for (const d of lesson.drills) {
    const r = S.scoreAttempt(write(d.text, d.reps, surf, { perRow: 3, fit: 0.3 }), surf, d);
    const ms = all(r);
    check(`S12 L8/${d.id} (${d.text}): a perfect set scores 100 on every metric that applies, ${d.reps} units of ${d.text.replace(/^-/, '').length} letters`,
      r.headline === 100 && r.units.length === d.reps && r.seg.reps.every((x) => x.letters.length === d.text.replace(/^-/, '').length) && Object.values(ms).every((v) => v === null || v === 100), `${r.units.length} units ${JSON.stringify(ms)}`);
  }
  const the = Lmod.findDrill('L8', 'the');
  const sc = (opts) => S.scoreAttempt(write('the', 6, surf, { perRow: 3, fit: 0.3, ...opts }), surf, the);
  const isolate = (name, opts, key) => {
    name = gname(name); opts = gscale(opts);
    const ms = all(sc(opts));
    // since v4 spacing's target is 0.025: a word's slant moves its letters' bbox centres a little (2% of the advance
    // at slant sd 3.3°), which that target reads — so a SLANT distortion is not held to leave spacing alone (k's precedent, S9)
    const rest = Object.entries(ms).filter(([k, v]) => k !== key && k !== 'shape' && !(key === 'slant' && k === 'spacing') && v !== null);
    check(`S12 the, ${name}: moves ${key} (${ms[key]}); the rest stay ≥ 92${key === 'slant' ? ' (spacing excepted: centres move with slant)' : ''}`, ms[key] != null && ms[key] < 90 && rest.every(([, v]) => v >= 92), JSON.stringify(ms));
  };
  isolate('slant sd 4°', { slantSd: 4 }, 'slant');
  isolate('height sd 10%', { heightSd: 0.1 }, 'xheight');
  isolate('advance sd 0.15 xh', { advanceSd: 0.15 }, 'spacing');
  {
    // the restatement: t, h and e's own extents in the fixture plus two 0.3 gaps
    const ext = (pts) => { const us = pts.flat().map((q) => q[0]); return Math.max(...us) - Math.min(...us); };
    const want = ext(MODELS.t) + ext(MODELS.h) + ext(MODELS.e) + 2 * 0.3;
    const w = sc({}).widths, ws = sc({ advanceSd: 0.15 }).widths;
    check(`S12 the word width is the whole word's (${want.toFixed(3)} x-heights restated from the fixture) and spreads with the advance`,
      !!(w && Math.abs(w.mean - want) < 0.02 && w.sd < 1e-6 && ws && ws.sd > 0.05), JSON.stringify({ w: w && w.mean, spread: ws && ws.sd }));
    check('S12 a two-letter drill has no width note (rn)', S.scoreAttempt(write('rn', 6, surf, { perRow: 3, fit: 0.3 }), surf, Lmod.findDrill('L7', 'rn')).widths === null);
  }
}

/* S13: L6, the bake-off. */
function partThirteen(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const all = (r) => Object.fromEntries(Object.entries(r.metrics).map(([k, m]) => [k, m.score]));
  const lesson = Lmod.findLesson('L6');
  const inGroups = (lesson.bakeoff || []).flatMap((g) => g.drills);
  check('S13 L6 is playable and its bake-off covers every drill: three w, two &, each a named candidate',
    lesson && lesson.ready && inGroups.length === lesson.drills.length && lesson.drills.every((d) => inGroups.includes(d.id) && d.variant) &&
    lesson.bakeoff.find((g) => g.id === 'w').drills.length === 3 && lesson.bakeoff.find((g) => g.id === 'amp').drills.length === 2);
  for (const d of lesson.drills) {
    const r = S.scoreAttempt(write(d.text, d.reps, surf, { perRow: 4, models: modelsFor('L6', d.id) }), surf, d);
    const ms = all(r);
    check(`S13 L6/${d.id}: a perfect set of its own construction scores 100 on every metric that applies`,
      r.headline === 100 && r.units.length === d.reps && Object.values(ms).every((v) => v === null || v === 100), JSON.stringify(ms));
  }
  // the measurement: three attempts at each w, written with different steadiness
  const scatter = (id, noise, seed) => S.scoreAttempt(write('w', 8, surf, { perRow: 4, models: modelsFor('L6', id), shapeSd: noise, wobble: noise / 3, seed }), surf, Lmod.findDrill('L6', id)).metrics.shape.value;
  const cand = (id, noise) => ({ id, label: Lmod.findDrill('L6', id).variant, scatters: [3, 5, 7].map((seed) => scatter(id, noise, seed)) });
  const res = S.bakeOff([cand('w-round', 0.04), cand('w-sharp', 0.01), cand('w-rise', 0.025)]);
  check('S13 the bake-off ranks by measured shape scatter: the w written most steadily (sharp) leads, then rising, then round; settled at 3 each',
    res.leader && res.leader.id === 'w-sharp' && res.ranked.map((r) => r.id).join() === 'w-sharp,w-rise,w-round' && res.settled,
    res.ranked.map((r) => `${r.id} ${(100 * r.mean).toFixed(2)}%`).join(', '));
  const thin = S.bakeOff([{ id: 'a', label: 'a', scatters: [0.05, 0.06] }, { id: 'b', label: 'b', scatters: [0.04, 0.05, 0.05] }, { id: 'c', label: 'c', scatters: [] }]);
  check('S13 not settled until every candidate has three attempts; an untried candidate is listed last, never as the leader',
    !thin.settled && thin.leader.id === 'b' && thin.ranked[2].id === 'c' && thin.ranked[2].n === 0 && thin.ranked[2].mean === null);
}

/* S20: the ampersand's bar (Eva, Dec 4). Both bake-off candidates carry one
   bar crossing THROUGH the body; her current habit (two ticks with a gap where
   the body is) is read as such and kept out of the bake-off. */
function partTwenty(S, Lmod, RS) {
  const surf = surfaceFor(3, 21);
  const run = (id, models, o = {}) => S.scoreAttempt(write('&', 8, surf, { perRow: 4, models, ...o }), surf, Lmod.findDrill('L6', id));
  const kinds = (r) => (r.bar ? r.bar.per.join(',') : 'no record');
  for (const id of ['amp-e', 'amp-3']) {
    const d = Lmod.findDrill('L6', id);
    check(`S20 L6/${id}'s drill note asks for the bar THROUGH the body, never two ticks`, /THROUGH the body/.test(d.note) && /never two ticks/.test(d.note), d.note);
    const clean = run(id, modelsFor('L6', id)), noisy = run(id, modelsFor('L6', id), { shapeSd: 0.03, wobble: 0.01, seed: 7 });
    check(`S20 L6/${id}: the candidate's own construction carries the bar through the body in every repetition (clean and noisy)`,
      clean.bar && clean.bar.through === 8 && clean.bar.n === 8 && noisy.bar && noisy.bar.through === 8 &&
      clean.notes.includes('The bar crosses through the body in every one of 8.') && S.barCrossesAll(RS.scoresOf(clean)), `${kinds(clean)} / ${kinds(noisy)}`);
  }
  const ticks = run('amp-3', { '&': 'amp3ticks' }), ticksNoisy = run('amp-3', { '&': 'amp3ticks' }, { shapeSd: 0.03, wobble: 0.01, seed: 7 });
  check('S20 two ticks above and below with a gap where the body is are read as ticks, not through, in every repetition (eight units, clean and noisy)',
    ticks.units.length === 8 && ticks.bar && ticks.bar.ticks === 8 && ticks.bar.through === 0 && ticksNoisy.bar && ticksNoisy.bar.ticks === 8, `${ticks.units.length} units: ${kinds(ticks)} / ${kinds(ticksNoisy)}`);
  check('S20 the ticks are said plainly and the attempt is kept out of the bake-off',
    ticks.notes.some((n) => /through the body in 0 of 8; in 8 it is two ticks/.test(n)) && !S.barCrossesAll(RS.scoresOf(ticks)) &&
    JSON.stringify(RS.scoresOf(ticks).bar) === JSON.stringify({ n: 8, through: 0, ticks: 8 }), ticks.notes.join(' | '));
  const w = S.scoreAttempt(write('w', 8, surf, { perRow: 4, models: modelsFor('L6', 'w-sharp') }), surf, Lmod.findDrill('L6', 'w-sharp'));
  check('S20 a drill that is not an ampersand carries no bar record and is never left out by it',
    w.bar === null && !('bar' in RS.scoresOf(w)) && S.barCrossesAll(RS.scoresOf(w)) && S.barCrossesAll(undefined));
  const bk = S.bakeOff([{ id: 'a', label: 'a', scatters: [0.02], leftOut: 2 }, { id: 'b', label: 'b', scatters: [] }]);
  check('S20 the bake-off reports how many attempts each candidate had left out', bk.ranked[0].leftOut === 2 && bk.ranked[1].leftOut === 0);
}

/* S21: the signature's time limit is calibrated, never guessed (Eva, Dec 4):
   the first session's signatures with no limit, the limit at their median. */
function partTwentyOne(S, Lmod, RS) {
  const surf = surfaceFor(3, 21);
  const d = Lmod.findDrill('L9', 'sig');
  const cal = (ds) => S.signatureCalibration({ durations: ds });
  check('S21 the limit is the MEDIAN of the calibration signatures (odd and even counts), and needs ten of them',
    S.SIG_CALIBRATION_REPS === 10 && cal([5, 1, 9, 3, 7, 2, 8, 4, 6, 100]).limitMs === 5.5 && cal([5, 1, 9, 3, 7, 2, 8, 4, 6, 100, 0.5]).limitMs === 5 &&
    cal([1, 2, 3, 4, 5, 6, 7, 8, 9]) === null && cal([]) === null && cal([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).n === 10);
  const slow = [1, 1, 1, 1, 1, 9, 9, 9].map((x) => x / 2);     // three of eight drawn at 4.5x the time
  const strokes = write(d.text, 8, surf, { perRow: 3, ...DRILL_OPTS['L9/sig'], msSlow: slow });
  const none = S.scoreAttempt(strokes, surf, d);
  check('S21 with no limit given, none is applied: every signature counts (no guessed 3 s)', none.units.length === 8 && none.over === 0 && none.limitMs === Infinity, `${none.units.length} of ${(none.all || []).length}, limit ${none.limitMs}`);
  const calD = RS.scoredDrill(d, { calibration: true }, 2000), unc = RS.scoredDrill(d, {}, null), held = RS.scoredDrill(d, {}, 2000);
  check('S21 a calibration session is scored with no limit and asks for ten; an uncalibrated one has no limit; a calibrated one is held to it',
    calD.timeLimitMs === Infinity && calD.reps === 10 && unc.timeLimitMs === Infinity && held.timeLimitMs === 2000, JSON.stringify([calD.timeLimitMs, calD.reps, unc.timeLimitMs, held.timeLimitMs]));
  // six at one pace, four at twice it: the median is the steady pace, the mean is not (a mean-taking limit must fail)
  const ten = write(d.text, 10, surf, { perRow: 4, ...DRILL_OPTS['L9/sig'], msSlow: [1, 1, 1, 1, 1, 1, 2, 2, 2, 2] });
  const calR = S.scoreAttempt(ten, surf, calD);
  const med = S.signatureCalibration(calR);
  const sorted = (calR.durations || []).slice().sort((a, b) => a - b);   // report, never throw (a mutant may drop the signature path)
  check('S21 a calibration attempt of ten: all ten count, and the limit is the median of their own durations',
    (calR.all || []).length === 10 && calR.units.length === 10 && med && med.limitMs === (sorted[4] + sorted[5]) / 2, med ? `${(calR.all || []).length}, ${med.limitMs.toFixed(0)} ms` : 'null');
  const rec = { id: 'c1', drillKey: 'L9/sig', lessonId: 'L9', drillId: 'sig', text: d.text, createdAt: 1, scoringVersion: 0, calibration: true,
    surface: { xh: surf.xh, baselines: surf.baselines }, strokes: ten };
  const rr = RS.rescoreAttempt(rec, { fallbackLimitMs: 1 });
  check('S21 a calibration attempt is rescored with no limit, whatever the page\'s limit is now', rr && rr.scores.units === 10, rr ? String(rr.scores.units) : 'null');
}

/* S22: the capture sets mirror the paper specimen sheets (Eva, Dec 4): join
   contexts, confusable pairs (read with L7's distinguishability), word endings,
   capital into lowercase, her ampersand and signature; the isolated sets kept. */
function partTwentyTwo(C) {
  const set = (id) => C.SPECIMEN_SETS.find((x) => x.id === id);
  const texts = (id) => (set(id) ? set(id).prompts.map((p) => p.text).join(' ') : 'missing');
  check('S22 the isolated sets are kept as they were (lowercase, capitals, figures, punctuation)',
    texts('lower') === 'abcdefghijklmnopqrstuvwxyz'.split('').join(' ') && texts('upper') === 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').join(' ') &&
    texts('figures') === '0 1 2 3 4 5 6 7 8 9' && texts('punct') === '. , ; : ! ? \' " - ( ) & @ /');
  check('S22 the join contexts are the sheet\'s: th ch sh wh ph gh / ck ng nk qu / fi fl ff ffi / ti ci si', texts('joins') === 'th ch sh wh ph gh ck ng nk qu fi fl ff ffi ti ci si', texts('joins'));
  check('S22 the word endings are the sheet\'s twelve', texts('endings') === 'time ones many hand most work very going well after under half', texts('endings'));
  check('S22 capital into lowercase: Th Wh Ch Sh Ph, then proper nouns', /^Th Wh Ch Sh Ph( [A-Z][a-z]+)+$/.test(texts('caps')), texts('caps'));
  const pairs = set('pairs');
  const pairOf = (t) => (pairs.prompts.find((p) => p.text === t) || {}).pair || [];
  check('S22 the confusable pairs: rn/m, cl/d, vv/w, ri/n, ii/n, each prompt naming its partners',
    texts('pairs') === 'rn m cl d vv w ri n ii' && pairOf('rn').join() === 'pairs-m' && pairOf('n').join() === 'pairs-ri,pairs-ii' && pairOf('ii').join() === 'pairs-n', texts('pairs'));
  const marks = set('marks');
  check('S22 her ampersand and her signature are capture items in their own right (the signature cut at wide gaps, as L9 cuts it)',
    marks && marks.prompts.length === 2 && marks.prompts[0].text === '&' && marks.prompts[1].scoring === 'signature' && C.promptDrill(marks.prompts[1]).scoring === 'signature');
  const ids = C.SPECIMEN_SETS.flatMap((x) => x.prompts.map((p) => p.id));
  check('S22 every prompt id is unique (it keys the stored specimens)', new Set(ids).size === ids.length, `${ids.length} prompts`);
  // specimens written from the fixtures, read back through the export and the pair readout
  const surf = surfaceFor(3, 21);
  let n = 0;
  const sp = (promptId, text, reps, opts) => ({ id: `s${n++}`, promptId, set: promptId.split('-')[0], text, repsAsked: reps, createdAt: n,
    surface: { xh: surf.xh, baselines: surf.baselines, pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 },
    strokes: write(text, reps, surf, { perRow: 3, fit: 0.3, ...opts }).map((st) => ({ pointerType: 'pen', samples: st.samples })) });
  const th = C.specimenRecord(sp('joins-th', 'th', 6, {}));
  const sig = C.specimenRecord(sp('marks-signature', 'your signature', 8, { ...DRILL_OPTS['L9/sig'], fit: undefined }));
  const thStrokes = MODELS.t.length + MODELS.h.length;
  check('S22 a join specimen splits into its repetitions (six th, each the t\'s and the h\'s strokes); the signature into eight, cut at wide gaps',
    th.repetitions.length === 6 && th.repetitions.every((r) => r.strokes.length === thStrokes) && sig.repetitions.length === 8,
    `${th.repetitions.length} th (${th.repetitions.map((r) => r.strokes.length).join(',')} strokes, want ${thStrokes}), ${sig.repetitions.length} signatures`);
  const noisy = (seed) => ({ wobble: 0.009, shapeSd: 0.03, seed });
  const all = [['rn', 3], ['m', 5], ['cl', 3], ['d', 5], ['vv', 3], ['w', 5], ['ri', 3], ['n', 5], ['ii', 7]].map(([t, seed]) => sp(`pairs-${t}`, t, 6, noisy(seed)));
  const read = C.pairReadout(all);
  // the fixture's ri is an r beside an i — drawn close to an n, which is the very confusion
  // the readout exists to say; the other four are written apart
  const st = (a) => (read.find((r) => r.a === a) || {}).state;
  check('S22 each confusable pair is read with L7\'s own measure: rn/m, cl/d, vv/w, ii/n distinct; the fixture\'s ri, close to n, said to be the same shape',
    read.length === 5 && ['rn', 'cl', 'vv', 'ii'].every((a) => st(a) === 'distinct') && st('ri') === 'same', read.map((r) => `${r.a}/${r.b} ${r.state} ${r.r ? r.r.ratio.toFixed(2) : ''}`).join(', '));
  const asM = C.pairReadout([...all, { ...sp('pairs-rn', 'rn', 6, { ...noisy(3), construction: ['m'] }), createdAt: 999 }]);
  check('S22 the readout reads the LATEST specimen of each side: an rn written later as m scores as the same shape', asM[0].state === 'same', asM[0].state);
  const half = C.pairReadout(all.filter((x) => x.promptId !== 'pairs-d'));
  check('S22 a pair with one side unwritten says which to write', half[1].state === 'missing' && half[1].missing.join() === 'd' && half[0].state === 'distinct');
}

/* S23: the progress chart is drawn at the width it is shown at (Eva's ruling 6:
   a chart structurally right and unreadable passes every other test). One
   viewBox unit is one CSS pixel; week labels never crowd; the seam's label fits. */
function partTwentyThree(PG) {
  const DAY = 86400000, t0 = new Date(2026, 9, 12, 12).getTime();
  const list = Array.from({ length: 8 }, (_, w) => ({ id: `w${w}`, drillKey: 'L1/l', createdAt: t0 + w * 7 * DAY, scoringVersion: 2,
    ...(w < 4 ? { rescored: [{ from: 1, at: 9, scores: {} }] } : {}), scores: { headline: 50 + w, metrics: {} } }));
  const ser = PG.weeklySeries(list);
  const at = (width) => {
    const svg = PG.chartSvg(ser, 'headline', { current: 2, width });
    const vb = (svg.match(/viewBox="0 0 (\d+) (\d+)"/) || []).slice(1).map(Number);
    const w = Number((svg.match(/<svg [^>]*\bwidth="(\d+)"/) || [])[1]);
    const xs = [...svg.matchAll(/<text class="hd-chart-tick" data-week="[^"]+" x="([\d.]+)"/g)].map((m) => Number(m[1]));
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    const seam = (svg.match(/<g class="hd-chart-seam"[^>]*>.*?<text x="([\d.]+)"[^>]*text-anchor="(\w+)">([^<]*)</) || []);
    return { vb, w, n: xs.length, minGap: Math.min(...gaps), seam };
  };
  const phone = at(342), pad = at(640);
  check('S23 the chart is drawn at the width it is shown at: viewBox width = width attribute (one unit, one CSS pixel)',
    phone.vb[0] === 342 && phone.w === 342 && pad.vb[0] === 640 && pad.w === 640, JSON.stringify([phone.vb, phone.w, pad.vb, pad.w]));
  check('S23 week labels never crowd: at least 64 px apart on a phone, every week labelled when there is room (eight at 640 px)',
    phone.n >= 2 && phone.minGap >= 64 && pad.n === 8, `phone ${phone.n} labels, ${phone.minGap.toFixed(0)} px apart; iPad ${pad.n}`);
  // the seam's words, at 11 px mono (~6.6 px a character), fit on the side they are drawn
  const fits = (c) => { const x = Number(c.seam[1]), len = (c.seam[3] || '').length * 6.6; return c.seam[2] === 'end' ? x - len >= 0 : x + len <= c.vb[0]; };
  check('S23 the seam\'s label fits inside the chart (the short form on a phone)', phone.seam.length && fits(phone) && fits(pad) && /rescored up to here/.test(phone.seam[3]),
    `${phone.seam[3]} | ${pad.seam[3]}`);
}

/* S14: L9, the signature. */
function partFourteen(S, Lmod) {
  const surf = surfaceFor(3, 21);
  const d = Lmod.findDrill('L9', 'sig');
  const run = (o = {}, lim) => S.scoreAttempt(write(d.text, 8, surf, { perRow: 3, ...DRILL_OPTS['L9/sig'], ...o }), surf, { ...d, ...(lim ? { timeLimitMs: lim } : {}) });
  const ms = (r) => Object.fromEntries(Object.entries(r.metrics || {}).map(([k, m]) => [k, m?.score]));
  const perfect = run();
  check('S14 L9 is playable and scored as a signature: shape and duration only — slant, x-height, baseline, spacing not computed at all',
    Lmod.findLesson('L9').ready && d.scoring === 'signature' && Object.keys(perfect.metrics).sort().join() === 'duration,shape', Object.keys(perfect.metrics).join());
  check('S14 eight signatures are eight repetitions (cut by wide gaps, not by the placeholder text\'s nine letters); a perfect set scores 100',
    perfect.units.length === 8 && perfect.headline === 100 && perfect.metrics.shape?.score === 100 && perfect.metrics.duration?.score === 100, JSON.stringify(ms(perfect)));
  const sh = ms(run(gscale({ shapeSd: 0.05, seed: 3 }))), tm = ms(run({ msSd: 0.15, seed: 3 }));
  // shape's bar is the isolation checks' own 90 since v3 (its noise sized in v3's units leaves duration alone only up to there)
  check('S14 shape noise moves shape and leaves duration; timing noise moves duration and leaves shape', sh.shape < 90 && sh.duration >= 95 && tm.duration < 85 && tm.shape === 100, JSON.stringify({ sh, tm }));
  const slow = run({ msSlow: { 1: 5, 4: 5, 6: 5 } }, 3000);   // a calibrated limit of 3 s
  check('S14 three of eight over the time limit: they do not count, the note says so, and duration is scaled by the share inside (5 of 8)',
    slow.units.length === 5 && slow.all.length === 8 && slow.over === 3 && slow.metrics.duration?.score === Math.round(100 * 5 / 8) && slow.headline < 100 &&
    (slow.notes || []).some((x) => /^3 of 8 took longer than 3\.0 s and do not count/.test(x)), JSON.stringify({ h: slow.headline, d: slow.metrics.duration?.score, n: slow.units.length }));
  const none = run({}, 300);
  check('S14 a limit nothing meets: no score, and the note says all were too slow', none.headline === null && none.units.length === 0 && (none.notes || []).some((x) => /^8 of 8 took longer than 0\.3 s/.test(x)));
}

/* S15: the weekly progress series and its chart. */
function seedAttempts() {
  // local dates: Sun 29 Nov 23:59 is week 23 Nov; Mon 30 Nov 00:00 is week 30 Nov; the week of 7 Dec is empty
  const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
  const A = (id, key, t, v, h, shape) => {
    const a = { id, drillKey: key, createdAt: t, scores: { headline: h, metrics: { shape: { score: shape, value: shape / 1000 } } } };
    if (v != null) a.scoringVersion = v;
    return a;
  };
  return [
    A('a1', 'L1/l', at(2026, 11, 24), null, 60, 50),     // unstamped = v0
    A('a2', 'L1/l', at(2026, 11, 29, 23, 59), 0, 80, 70), // Sunday, still week 23 Nov
    A('a3', 'L2/n', at(2026, 11, 30, 0, 0), 0, 90, 90),   // Monday: week 30 Nov
    A('a4', 'L2/n', at(2026, 12, 2), 1, 50, 40),          // same week, the newer engine
    A('a5', 'L1/l', at(2026, 12, 15), 1, 70, 60),         // after an empty week
  ];
}
function partFifteen(PG) {
  const atts = seedAttempts();
  check('S15 a week starts on Monday at local midnight (Sunday 23:59 is the week before)',
    PG.weekOf(atts[1].createdAt) === '2026-11-23' && PG.weekOf(atts[2].createdAt) === '2026-11-30', `${PG.weekOf(atts[1].createdAt)} ${PG.weekOf(atts[2].createdAt)}`);
  const s = PG.weeklySeries(atts);
  check('S15 every week from the first to the last, the empty one included', s.weeks.join() === '2026-11-23,2026-11-30,2026-12-07,2026-12-14', s.weeks.join());
  const h = s.metrics.headline || {};
  const pts = (v) => (h[v] || []).map((p) => `${p.week}:${p.mean}`).join(' ');
  check('S15 the means are per version: v0 70 then 90; v1 50 then 70 — a week with both versions is two points, never their mean',
    pts(0) === '2026-11-23:70 2026-11-30:90' && pts(1) === '2026-11-30:50 2026-12-14:70', `v0 ${pts(0)} | v1 ${pts(1)}`);
  const svg = PG.chartSvg(s, 'headline', { current: 1 });
  const paths = [...svg.matchAll(/<path[^>]*data-version="(\d+)" d="([^"]*)"/g)].map((m) => ({ v: +m[1], n: (m[2].match(/[ML]/g) || []).length }));
  check('S15 the chart draws each version as its own line (v0 two points, v1 two points) and never joins them',
    paths.length === 2 && paths.find((p) => p.v === 0)?.n === 2 && paths.find((p) => p.v === 1)?.n === 2, JSON.stringify(paths));
  check('S15 the chart marks where v1 starts, labelled', /data-break="1"/.test(svg) && /scoring v1 from here/.test(svg) && PG.versionBreaks(s)[0]?.week === '2026-11-30', JSON.stringify(PG.versionBreaks(s)));
  const l2 = PG.weeklySeries(atts, (a) => a.drillKey.startsWith('L2/'));
  check('S15 a lesson filter keeps only that lesson\'s attempts', l2.weeks.join() === '2026-11-30' && (l2.metrics.headline[0] || []).length === 1, l2.weeks.join());
  // the raw measurements (Eva, Dec 16): segmented by READING, not by scoring version
  const at = (d) => new Date(2026, 11, d, 12).getTime();
  const M = (id, d, v, val, sc, extra = {}) => ({ id, drillKey: 'L1/l', createdAt: at(d), scoringVersion: v, ...extra,
    scores: { headline: sc, metrics: { shape: { score: sc, value: val }, slant: { score: sc, value: 10 * val } } } });
  const same = [M('m1', 1, 2, 0.20, 40), M('m2', 2, 3, 0.10, 90), M('m3', 9, 4, 0.30, 20), M('m4', 10, 4, 0.10, 60, { rescored: [{ from: 3, at: 1, scores: {} }] })];
  const ms = PG.weeklyMeasures(same), sc = PG.weeklySeries(same);
  const mpts = (ms.measures.shape || {})['2'] || [];
  check('S15 measurements: v2, v3 and v4 read alike, so they are ONE line with no break, where the scores split into three versions',
    ms.readings.join() === '2' && mpts.length === 2 && PG.readingBreaks(ms).length === 0 && sc.versions.join() === '2,3,4' && PG.versionBreaks(sc).length === 2,
    JSON.stringify({ readings: ms.readings, pts: mpts, versions: sc.versions }));
  check('S15 measurements are the raw values in their own unit (shape 0.15 then 0.20; slant 1.5° then 2.0°), never the scores',
    mpts.map((p) => +p.mean.toFixed(6)).join() === '0.15,0.2' && ms.measures.slant['2'].map((p) => +p.mean.toFixed(6)).join() === '1.5,2', JSON.stringify(mpts));
  const msvg = PG.measureChartSvg(ms, 'shape', { version: 4, target: 0.13 });
  check('S15 the measurement chart is one line in its own unit, lower is better, with the target as a labelled dashed line and no seam for a re-score that did not re-measure',
    (msvg.match(/<path[^>]*data-reading=/g) || []).length === 1 && !/data-break=/.test(msvg) && !/data-seam=/.test(msvg) && /data-target="0.13"/.test(msvg) &&
    /target \(scoring v4\) 13%/.test(msvg) && /lower is better/.test(msvg) && /data-tick="0"[^>]*>0</.test(msvg) && /data-tick="0.25"[^>]*>25%</.test(msvg), msvg.slice(0, 160));
  // spacing, not yet calibrated (v5): charted, never as a run of zeros; its target is the label
  const SP = (id, d) => ({ id, drillKey: 'L2/word', createdAt: at(d), scoringVersion: 5, scores: { headline: 80, metrics: { shape: { score: 80, value: 0.1 }, spacing: { score: 0, value: 0.2 } } } });
  const sp = [SP('s1', 1), SP('s2', 2)];
  const spS = PG.weeklySeries(sp), spM = PG.weeklyMeasures(sp);
  const zc = PG.chartSvg(spS, 'spacing', { current: 5 }), zs = PG.chartSvg(spS, 'shape', { current: 5 });
  const zm = PG.measureChartSvg(spM, 'spacing', { version: 5 }), zh = PG.measureChartSvg(spM, 'shape', { version: 5 });
  check('S28 the spacing score chart says "not yet calibrated (n=15)" and draws no line of zeros; another metric\'s chart is unchanged',
    /data-uncalibrated="spacing"/.test(zc) && /not yet calibrated \(n=15\)/.test(zc) && !/<path/.test(zc) && !/<circle/.test(zc) && !/data-uncalibrated/.test(zs) && /<path/.test(zs), zc.slice(0, 200));
  check('S28 the spacing measurement is still charted in its own unit, with the label in place of a target; shape keeps its target',
    /not yet calibrated \(n=15\)/.test(zm) && !/data-target=/.test(zm) && /<path[^>]*data-reading=/.test(zm) && /data-target=/.test(zh) && !/not yet calibrated/.test(zh), zm.slice(0, 200));
  const two = PG.weeklyMeasures([...atts, { ...M('m5', 16, 4, 0.1, 60), rescored: [{ from: 1, at: 1, scores: {} }] }]);
  const tsvg = PG.measureChartSvg(two, 'shape', { version: 4 });
  check('S15 a different way of measuring is its own line, with a "measured differently from here" break and the re-measured seam',
    two.readings.join() === '0,1,2' && (tsvg.match(/<path[^>]*data-reading=/g) || []).length === 3 && (tsvg.match(/measured differently from here/g) || []).length === 2 &&
    /data-seam="1-4"/.test(tsvg) && /re-measured up to here/.test(tsvg), JSON.stringify({ readings: two.readings, breaks: PG.readingBreaks(two) }));
}

/* S16: streaks and the daily target. */
function partSixteen(PG) {
  const t = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
  check('S16 a day is a local calendar day (23:59 and 00:00 fall on two days)', PG.dayOf(t(2026, 12, 2, 23, 59)) === '2026-12-02' && PG.dayOf(t(2026, 12, 3, 0, 0)) === '2026-12-03');
  const att = (ms, scored = true) => ({ createdAt: ms, scores: scored ? { headline: 80 } : null });
  const many = (y, m, d, n) => Array.from({ length: n }, (_, i) => att(t(y, m, d, 9, i)));
  const base = [...many(2026, 11, 20, 3), ...many(2026, 11, 21, 3), ...many(2026, 11, 22, 3), ...many(2026, 11, 23, 1),
    ...many(2026, 11, 30, 3), ...many(2026, 12, 1, 4), ...many(2026, 12, 2, 3), ...many(2026, 12, 3, 1), att(t(2026, 12, 3), false)];
  const c = PG.dailyCounts(base);
  check('S16 dailyCounts counts scored attempts per day (an unscored record is not one)', c['2026-12-03'] === 1 && c['2026-12-01'] === 4 && c['2026-11-23'] === 1, JSON.stringify(c));
  const now = t(2026, 12, 3, 15);
  const a = PG.streak(c, 3, now);
  check('S16 today unfinished (1 of 3) does not break the streak: 3 days running to yesterday, best 3',
    a.today === 1 && !a.metToday && a.current === 3 && a.best === 3, JSON.stringify(a));
  const b = PG.streak(PG.dailyCounts([...base, ...many(2026, 12, 3, 2)]), 3, now);
  check('S16 today met: the streak counts it (4), and so does best', b.metToday && b.current === 4 && b.best === 4, JSON.stringify(b));
  const miss = PG.streak(PG.dailyCounts(base.filter((x) => PG.dayOf(x.createdAt) !== '2026-12-02')), 3, now);
  check('S16 a finished day below the target breaks it (yesterday missed: current 0, best still 3)', miss.current === 0 && miss.best === 3, JSON.stringify(miss));
  const one = PG.streak(c, 1, now);
  check('S16 the target is read: at 1 a day, Nov 20–23 is a run of 4 and today counts (current 4)', one.metToday && one.current === 4 && one.best === 4, JSON.stringify(one));
}

/* S17: the full-data export and import (memory store in Node). */
function exportFixtures() {
  const stroke = { pointerType: 'pen', samples: [[1, 2, 0, 0.5, 10, -5, 0], [3, 4, 8, 0.6, 11, -4, 0]] };
  const at = (id, v) => { const a = { id, drillKey: 'L1/l', createdAt: 1764000000000 + id.length, fields: ['x', 'y', 't', 'pressure', 'tiltX', 'tiltY', 'twist'], strokes: [stroke], surface: { pxPerMm: 5.2, xh: 20, baselines: [60] }, scores: { headline: 77, metrics: {} } }; if (v != null) a.scoringVersion = v; return a; };
  return {
    attempts: [at('att-old'), at('att-new-1', 1)],
    specimens: [{ id: 'sp-1', promptId: 'lower-61', set: 'lower', text: 'a', createdAt: 1764000000500, strokes: [stroke], surface: { pxPerMm: 5.2, xh: 20, baselines: [60] } }],
  };
}
async function partSeventeen(ST) {
  const wipe = async () => { await ST.clearAll(); for (const sp of await ST.listSpecimens()) await ST.deleteSpecimen(sp.id); };
  const sortById = (xs) => [...xs].sort((a, b) => (a.id < b.id ? -1 : 1));
  const same = (x, y) => JSON.stringify(sortById(x)) === JSON.stringify(sortById(y));
  const fx = exportFixtures();
  await wipe();
  for (const a of fx.attempts) await ST.putAttempt(a);
  for (const sp of fx.specimens) await ST.putSpecimen(sp);
  const doc = JSON.parse(JSON.stringify(await ST.exportAll(1)));
  check('S17 the export is one v2 file holding every attempt and every specimen, and the engine version',
    doc.format === 'em-hand' && doc.version === 2 && doc.scoringVersion === 1 && doc.attempts.length === 2 && doc.specimens?.length === 1 && doc.specimenCount === 1, JSON.stringify({ v: doc.version, a: doc.attempts.length, s: doc.specimens?.length }));
  check('S17 the export names the writer\'s time zone (the catalogue counts local days)', typeof doc.timeZone === 'string' && doc.timeZone === Intl.DateTimeFormat().resolvedOptions().timeZone, String(doc.timeZone));
  await wipe();
  const r = await ST.importAll(doc, 1);
  const backA = await ST.listAttempts(), backS = await ST.listSpecimens();
  check('S17 imported into an empty browser, attempts and specimens come back verbatim (raw samples, surface, every field)',
    r.added === 2 && r.specimensAdded === 1 && same(backA, fx.attempts) && same(backS, fx.specimens), JSON.stringify(r));
  check('S17 an unstamped attempt stays unstamped through the round trip (v0, never re-stamped)', backA.find((a) => a.id === 'att-old') && !('scoringVersion' in backA.find((a) => a.id === 'att-old')));
  const doc2 = JSON.parse(JSON.stringify(doc));
  doc2.attempts[0].scores.headline = 3;
  const r2 = await ST.importAll(doc2, 1);
  check('S17 re-importing skips by id and never overwrites what is here', r2.added === 0 && r2.skipped === 2 && r2.specimensSkipped === 1 && same(await ST.listAttempts(), fx.attempts), JSON.stringify(r2));
  await wipe();
  const v1 = { format: 'em-hand', version: 1, attempts: fx.attempts };
  const r3 = await ST.importAll(JSON.parse(JSON.stringify(v1)), 1);
  check('S17 a version-1 file (no specimens) still imports', r3.added === 2 && r3.specimensAdded === 0, JSON.stringify(r3));
  let refused = null;
  try { await ST.importAll({ ...doc, version: 3 }, 1); } catch (e) { refused = e.message; }
  check('S17 a newer export is refused whole, never half-read', refused && /newer/.test(refused) && (await ST.listAttempts()).length === 2, refused);
  await wipe();
  const bad = { ...doc, attempts: [...doc.attempts, { id: 'broken' }], specimens: [...doc.specimens, { id: 7 }] };
  const r4 = await ST.importAll(JSON.parse(JSON.stringify(bad)), 1);
  check('S17 an unreadable record is left out and counted, the rest imported', r4.invalid === 2 && r4.added === 2 && r4.specimensAdded === 1, JSON.stringify(r4));
  await wipe();
}

/* S8: the specimen export. */
function partEight(C) {
  const surf = surfaceFor(3, 21);
  const ppm = 5.2;
  const mkSp = (text, reps, opts) => ({
    id: `sp-${text}`, promptId: `p-${text}`, set: 'test', text, repsAsked: reps, createdAt: 1, timeOrigin: 1000,
    surface: { xh: surf.xh, baselines: surf.baselines, pxPerMm: ppm, cssWidth: 900, cssHeight: 700 },
    device: { userAgent: 'test', dpr: 2, coalescedSupported: true },
    strokes: write(text, reps, surf, opts).map((st, i) => ({ pointerType: 'pen', samples: st.samples.map((q, k) => [q[0], q[1], q[2], 0.3 + 0.001 * k, 11 + i, -21, 3]) })),
  });
  const t = mkSp('t', 6, { perRow: 3, wobble: 0.01 });
  const hand = mkSp('hand', 4, { perRow: 2, fit: 0.35 });
  const doc = JSON.parse(JSON.stringify(C.specimenExport([t, hand], { pxPerMm: ppm, calibrated: true, xHeightMm: 4, inkWidthMm: 0.5 }, new Date(0))));
  check('S8 the export names its format and schema version', doc.format === C.SPECIMEN_FORMAT && doc.schemaVersion === C.SPECIMEN_SCHEMA && doc.specimens.length === 2 && doc.fields.join() === 'x,y,t,pressure,tiltX,tiltY,twist');
  const rt = doc.specimens.find((x) => x.text === 't'), rh = doc.specimens.find((x) => x.text === 'hand');
  const exact = [t, hand].every((sp) => { const r = doc.specimens.find((x) => x.id === sp.id); return r.strokes.length === sp.strokes.length && r.strokes.every((s, i) => s.order === i && JSON.stringify(s.samples) === JSON.stringify(sp.strokes[i].samples) && s.t0 === sp.strokes[i].samples[0][2] && s.sampleCount === sp.strokes[i].samples.length); });
  check('S8 every raw sample is carried exactly (x, y, t, pressure, tilt, twist), strokes in drawn order', exact);
  check('S8 repetitions: six t, four hand, every stroke in exactly one', rt.repetitions.length === 6 && rh.repetitions.length === 4 &&
    [rt, rh].every((r) => r.repetitions.flatMap((x) => x.strokes).sort((a, b) => a - b).join() === r.strokes.map((s) => s.order).join()),
    `${rt.repetitions.length} t, ${rh.repetitions.length} hand`);
  check('S8 a t\'s crossbar, drawn second but starting further left, stays second (order is the pen\'s, not the page\'s)',
    rt.repetitions.every((x) => x.strokes.length === 2 && x.strokes[0] < x.strokes[1] && x.svg.paths[0].stroke === x.strokes[0]), JSON.stringify(rt.repetitions[0].strokes));
  let bad = null, verts = 0, samples = 0;
  for (const r of [rt, rh]) for (const rep of r.repetitions) {
    let left = Infinity;
    for (const o of rep.strokes) for (const q of r.strokes[o].samples) left = Math.min(left, q[0]);
    const base = r.surface.baselines[rep.row];
    for (const pth of rep.svg.paths) {
      const sm = r.strokes[pth.stroke].samples;
      const toks = pth.d.trim().split(/\s+/);
      const cmds = toks.filter((x) => /^[A-Za-z]$/.test(x));
      verts += cmds.length; samples += sm.length;
      if (cmds.length !== sm.length || cmds[0] !== 'M' || cmds.slice(1).some((c) => c !== 'L')) { bad = bad || `${r.text} stroke ${pth.stroke}: ${cmds.length} commands for ${sm.length} samples (${[...new Set(cmds)].join('')})`; continue; }
      for (let i = 0; i < sm.length; i++) {
        const x = Number(toks[3 * i + 1]), y = Number(toks[3 * i + 2]);
        if (Math.abs(x - (sm[i][0] - left) / ppm) > 6e-4 || Math.abs(y - (sm[i][1] - base) / ppm) > 6e-4) { bad = bad || `${r.text} stroke ${pth.stroke} vertex ${i} at ${x},${y}`; break; }
      }
    }
  }
  check(`S8 every derived SVG path has one vertex per raw sample (${verts} === ${samples}), M then L only, each at its millimetre position`, !bad && verts === samples && samples > 0, bad || '');
  // schema 2: pressure is carried only where the pen reported it varying
  const flat = (sp, flag) => { const o = { ...sp, id: `${sp.id}-flat`, strokes: sp.strokes.map((st) => ({ ...st, samples: st.samples.map((q, k, all) => [q[0], q[1], q[2], k === all.length - 1 ? 0 : 0.5, q[4], q[5], q[6]]) })) }; if (flag !== undefined) o.pressureSupported = flag; return o; };
  const flagged = flat(t, false), legacy = flat(hand), keptOn = { ...hand, id: 'hand-on', pressureSupported: true };
  const d2 = JSON.parse(JSON.stringify(C.specimenExport([flagged, legacy, keptOn], { pxPerMm: ppm, calibrated: true, xHeightMm: 4, inkWidthMm: 0.5 }, new Date(0))));
  const rf = d2.specimens.find((x) => x.id === flagged.id), rl = d2.specimens.find((x) => x.id === legacy.id), ro = d2.specimens.find((x) => x.id === 'hand-on');
  const dropped = (rec, sp) => rec.fields.join() === 'x,y,t,tiltX,tiltY,twist' && rec.strokes.every((st, i) => st.samples.length === sp.strokes[i].samples.length &&
    st.samples.every((q, k) => { const o = sp.strokes[i].samples[k]; return q.length === 6 && q[0] === o[0] && q[1] === o[1] && q[2] === o[2] && q[3] === o[4] && q[4] === o[5] && q[5] === o[6]; }));
  check('S8 a pen with no pressure sensing: the export omits the pressure column (fields say so, six numbers a row, x y t and tilt exact) rather than writing a constant',
    d2.schemaVersion === 2 && rf.pressureSupported === false && !rf.pressureInferred && dropped(rf, flagged), JSON.stringify({ fields: rf.fields, row: rf.strokes[0].samples[0] }));
  check('S8 a session stored before the flag existed is read from its own samples (constant → no pressure column), and says it was inferred',
    rl.pressureSupported === false && rl.pressureInferred === true && dropped(rl, legacy), JSON.stringify({ f: rl.fields, inf: rl.pressureInferred }));
  check('S8 a pen whose pressure varies keeps the column, every value as stored; the export\'s own fields list every column a specimen may carry',
    ro.pressureSupported === true && ro.fields.join() === 'x,y,t,pressure,tiltX,tiltY,twist' && ro.strokes.every((st, i) => JSON.stringify(st.samples) === JSON.stringify(hand.strokes[i].samples)) && d2.fields.join() === 'x,y,t,pressure,tiltX,tiltY,twist');
  check('S8 each specimen carries the sample rate measured from its own timestamps', [rf, rl, ro].every((x) => Number.isFinite(x.sampleRateHz) && x.sampleRateHz > 0), [rf, rl, ro].map((x) => x.sampleRateHz).join(', '));
  let refused = false;
  try { C.readSpecimenExport({ ...doc, schemaVersion: C.SPECIMEN_SCHEMA + 1 }); } catch { refused = true; }
  check('S8 a newer specimen schema is refused whole', refused && C.readSpecimenExport(doc) === doc);
  const ids = C.SPECIMEN_SETS.flatMap((x) => x.prompts.map((p) => p.id));
  const open = C.SPECIMEN_SETS.filter((x) => x.open).flatMap((x) => x.prompts);
  let walk = 0, cur = open[0];
  while (cur) { walk++; cur = C.nextPrompt(cur.id); }
  check(`S8 the prompt sets: ${ids.length} prompts, unique ids, the next-prompt walk visits every one that is still open`, new Set(ids).size === ids.length && walk === open.length && open.length > 20 && C.SPECIMEN_SETS.every((x) => x.prompts.length > 0));
}

/* S24: what /hand knows about the device (hand-device.js). The Apple Pencil
   (USB-C) has no pressure sensing; the Duo's sample rate is unmeasured. Both
   are read from the samples, never assumed, and nothing scores pressure. */
function partTwentyFour(S, Lmod, D, only = null) {
  const st = (ps, t0 = 0, dt = 4) => ({ samples: ps.map((p, i) => [10 + i, 20 + i, t0 + i * dt, p, 12, -20, 0]) });
  const vary = D.pressureSupport([st([0.2, 0.35, 0.5, 0.42, 0])]);
  check('S24 a pen whose pressure varies within a stroke is pressure-supported (range and distinct values read; the lift\'s 0 left out)',
    vary.supported === true && vary.min === 0.2 && vary.max === 0.5 && vary.distinct === 4 && vary.samples === 4, JSON.stringify(vary));
  const flat = D.pressureSupport([st([0.5, 0.5, 0.5, 0.5, 0]), st([0.5, 0.5, 0])]);
  check('S24 a constant pressure is not supported, though the lift reports 0 at the end of every stroke',
    flat.supported === false && flat.distinct === 1 && flat.min === 0.5 && flat.max === 0.5, JSON.stringify(flat));
  const across = D.pressureSupport([st([0.5, 0.5]), st([0.7, 0.7])]);
  check('S24 "varies" is within a stroke: two strokes each constant at a different value is not pressure (a browser constant can change between strokes)', across.supported === false, JSON.stringify(across));
  check('S24 with no pen-down sample there is nothing to judge from (null, not false)', D.pressureSupport([]).supported === null && D.pressureSupport([st([0])]).supported === null);
  const r = D.sampleRate([st([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], 0, 4), st([0.5, 0.5, 0.5], 0, 10), st([0.5, 0.5, 0.5, 0.5, 0.5], 0, 5), st([0.5, 0.5]), st([0.5, 0.5, 0.5], 5, 0)]);
  // the answer is 200, deliberately not 240: an assumed "240 Hz" (an iPad figure) must not pass by luck
  check('S24 the sample rate is measured from each stroke\'s own timestamps and the median taken (250, 100, 200 Hz → 200; strokes of under 3 samples or no duration left out)',
    Math.abs(r.hz - 200) < 1e-9 && r.strokes === 3, JSON.stringify(r));
  check('S24 with nothing to measure the rate is null (never a figure)', D.sampleRate([st([0.5, 0.5])]).hz === null);
  const rec = D.inputRecord([st([0.5, 0.5, 0.5, 0])], { moves: 4, coalesced: 10 });
  check('S24 the record an attempt carries: the flag, the range, the rate, coalesced samples per move', rec.pressureSupported === false && rec.pressure.distinct === 1 && rec.sampleRateHz === 250 && rec.coalescedPerMove === 2.5, JSON.stringify(rec));
  // the scoring engine never reads pressure: every ready drill, perfect and noisy, scores the same with the column replaced.
  // It rescores every fixture three times, so under a score mutant it runs only when the mutant names it (the page
  // mutants' own rule: a mutant runs the checks it claims) — paid 65 times over, it took the control past CI's limit.
  if (Array.isArray(only) && !only.some((b) => b.startsWith('S24 the scoring engine never reads pressure'))) return;
  const surf = surfaceFor(3, 21);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const noP = (k, v) => (Array.isArray(v) && v.length === 7 && v.every((x) => typeof x === 'number') ? [v[0], v[1], v[2], v[4], v[5], v[6]] : v);
  const moved = [];
  let n = 0;
  for (const lesson of Lmod.LESSONS.filter((l) => l.ready)) {
    for (const d of lesson.drills) {
      const base = d.kind === 'letter' ? { perRow: 4 } : { perRow: d.kind === 'rhythm' ? 2 : 3, fit: 0.3 };
      for (const extra of [{}, { wobble: 0.01, slantSd: 2, heightSd: 0.05, baselineSd: 0.03, shapeSd: 0.02, seed: 13 }]) {
        const strokes = write(d.text, d.reps, surf, { ...base, ...(DRILL_OPTS[`${lesson.id}/${d.id}`] || {}), ...extra, models: modelsFor(lesson.id, d.id) });
        const drill = d.scoring === 'signature' ? { ...d, timeLimitMs: Infinity } : d;
        const ref = JSON.stringify(S.scoreAttempt(strokes, surf, drill), noP);
        for (const f of [() => rnd(), () => 0, () => 1]) {
          const alt = strokes.map((s2) => ({ ...s2, samples: s2.samples.map((q) => { const c = [...q]; c[3] = f(); return c; }) }));
          if (JSON.stringify(S.scoreAttempt(alt, surf, drill), noP) !== ref) { moved.push(`${lesson.id}/${d.id}`); break; }
        }
        n++;
      }
    }
  }
  check(`S24 the scoring engine never reads pressure: ${n} fixtures (every ready drill, perfect and noisy) score identically with pressure random, 0 or 1`, moved.length === 0 && n > 40, moved.slice(0, 6).join(', '));
}

/* S25: the fold, the screen and the drill gate (hand-device.js). */
function partTwentyFive(D) {
  const near = (a, b) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) < 1e-9);
  const view = { x: 0, y: 0, w: 890, h: 626 };
  const mid = D.creaseFor('626x890@3', {}, { landscape: true, angle: 90 });
  const half = D.planLayout({ view, folds: true, crease: mid, marginPx: 26, panel: 'second' });
  check('S25 no line placed, one side of the crease chosen, sideways: the crease is assumed to halve the LONG side (it runs DOWN the middle), the canvas the right half less the margin',
    mid.by === 'assumed' && half.foldBy === 'assumed' && half.rule === 'half' && near(half.canvas, { x: 471, y: 0, w: 419, h: 626 }) && near(half.chrome, { x: 0, y: 0, w: 419, h: 626 }) && near(half.fold, { x: 419, y: 0, w: 52, h: 626 }), JSON.stringify(half));
  // the line she placed: 400 px of 890 from the left, sideways with the phone turned to 90
  const K3 = '626x890@3', placed = { [K3]: { landscape: { f: 0.45, at: 7, angle: 90, view: [890, 626] } } };
  const cr = (o, c = placed, k = K3) => D.creaseFor(k, c, o);
  const m2 = D.planLayout({ view, folds: true, crease: cr({ landscape: true, angle: 90 }), marginPx: 26, panel: 'second' }), m1 = D.planLayout({ view, folds: true, crease: cr({ landscape: true, angle: 90 }), marginPx: 26, panel: 'first' });
  check('S25 the line placed on the crease is where the layout splits: 0.45 of 890 is 400.5 px, the two sides start and end 26 px from it, and it is called measured',
    m2.foldBy === 'measured' && near(m2.canvas, { x: 426.5, y: 0, w: 463.5, h: 626 }) && near(m1.canvas, { x: 0, y: 0, w: 374.5, h: 626 }) && near(m2.fold, { x: 374.5, y: 0, w: 52, h: 626 }), JSON.stringify([m2, m1]));
  const f4 = (q) => [q.by, Math.round(q.f * 100) / 100, q.turned].join();
  check('S25 it belongs to its own screen, and follows the phone round: sideways the other way is its mirror; upright a quarter turn puts the left end at the bottom or at the top; one placed upright too is used upright',
    f4(cr({ landscape: true, angle: 270 })) === 'measured,0.55,false' && f4(cr({ landscape: false, angle: 180 })) === 'measured,0.55,true' && f4(cr({ landscape: false, angle: 0 })) === 'measured,0.45,true' && f4(cr({ landscape: true, angle: 90 }, placed, '466x678@3')) === 'assumed,0.5,false' &&
    f4(cr({ landscape: false, angle: 0 }, { [K3]: { ...placed[K3], portrait: { f: 0.48, at: 8, angle: 0 } } })) === 'measured,0.48,false' && f4(cr({ landscape: true, angle: null })) === 'measured,0.45,false', [270, 180, 0].map((a) => f4(cr({ landscape: a === 270, angle: a }))).join(' '));
  const ins = D.planLayout({ view, insets: { left: 44, right: 44, bottom: 21 }, folds: true, crease: mid, marginPx: 26, panel: 'second' });
  check('S25 the canvas is clipped to the safe area (a notch and a home indicator)', near(ins.canvas, { x: 471, y: 0, w: 375, h: 605 }), JSON.stringify(ins.canvas));
  const up = D.planLayout({ view: { x: 0, y: 0, w: 626, h: 890 }, folds: true, marginPx: 26, panel: 'second' });
  check('S25 upright the crease runs ACROSS (it still halves the long side): the canvas is the lower half', up.rule === 'half' && !up.landscape && near(up.canvas, { x: 0, y: 471, w: 626, h: 419 }), JSON.stringify(up.canvas));
  const wh = [D.planLayout({ view, folds: true, marginPx: 26 }), D.planLayout({ view, folds: true, crease: cr({ landscape: true, angle: 90 }), marginPx: 26 })];
  check('S25 by default the canvas takes the whole window under the bar, the line placed or not (no rectangle is written: CSS fills it), and the crease band is still told',
    wh.every((q) => q.rule === 'whole' && q.canvas === null && q.fold) && wh[0].foldBy === 'assumed' && wh[1].foldBy === 'measured', JSON.stringify(wh));
  const flat = ['whole', 'first', 'second'].map((panel) => D.planLayout({ view: { x: 0, y: 0, w: 466, h: 678 }, folds: false, marginPx: 26, panel }));
  check('S25 a screen without a crease (the outer one, a desktop window) keeps the whole whatever the setting: no canvas rect, no fold', flat.every((q) => q.rule === 'whole' && q.canvas === null && q.fold === null && q.foldBy === null));
  const all = [ins, half, up, m1, m2];
  check('S25 no canvas ever meets the fold band (assumed or measured, sideways or upright)', all.every((pl) => pl.canvas && pl.fold && !D.rectsMeet(pl.canvas, pl.fold) && pl.canvas.w > 0 && pl.canvas.h > 0),
    all.map((pl) => pl.rule).join(','));
  const T0 = 1e12, ask = (o) => D.askToCalibrate({ source: 'borrowed', now: T0, ...o });
  check('S25 an unmeasured screen is asked about before each sitting: never on a measured one, not within half an hour of "write anyway" or the last stroke, again after it',
    ask({}) && ask({ source: 'guess' }) && !ask({ source: 'measured' }) && !ask({ skippedAt: T0 - 29 * 60e3 }) && ask({ skippedAt: T0 - 31 * 60e3 }) && ask({ skippedAt: T0 + 5000 }));
  check('S25 a screen key survives turning the phone, and changes with the display scale (DPR) or the size (the other screen)',
    D.screenKey(890, 626, 3) === D.screenKey(626, 890, 3) && D.screenKey(890, 626, 3) !== D.screenKey(890, 626, 2) && D.screenKey(890, 626, 3) !== D.screenKey(466, 678, 3), D.screenKey(890, 626, 3));
  const role = (o) => D.screenRole(o).role;
  check('S25 the outer screen: a mark wins; else the Duo\'s own size; else a calibrated diagonal under 165 mm (5.4 in → outer, 7.6 in → inner); else unknown',
    role({ mark: 'outer', known: 'inner' }) === 'outer' && role({ known: 'inner', diagMm: 137 }) === 'inner' && role({ diagMm: 137.2 }) === 'outer' && role({ diagMm: 193 }) === 'inner' && role({}) === 'unknown' && Math.abs(D.OUTER_INNER_SPLIT_MM - 165.1) < 1e-9);
  check('S25 there is NO drill gate: hand-device.js exports none, and no export refuses (Eva, Dec 16: never hard-block writing on detection)',
    typeof D.drillGate === 'undefined' && !Object.keys(D).some((k) => /gate/i.test(k)));
  check('S25 the turn-sideways hint: only upright AND a short line (under 90 % of 135 mm); never sideways, never a long line, never on a missing width',
    D.layoutHint({ landscape: false, widthMm: 77 }) === true && D.layoutHint({ landscape: true, widthMm: 77 }) === false && D.layoutHint({ landscape: false, widthMm: 130 }) === false && D.layoutHint({ landscape: false, widthMm: NaN }) === false);
  const cfg = D.configRecord({ role: 'inner', roleBy: 'known size', key: '890x626@3', landscape: false, crease: { by: 'measured', f: 0.45, at: 7, turned: false }, creaseMm: 66.44, rule: 'half', panel: 2, canvasWidthMm: 77.04, canvasHeightMm: 100 });
  const cfg0 = D.configRecord({});
  check('S25 the configuration stamped on an attempt: folded / which screen / orientation / the crease in force, measured or assumed, and where / usable canvas; folded is null when the screen is not known',
    cfg.folded === false && cfg.screen === 'inner' && cfg.orientation === 'portrait' && JSON.stringify(cfg.fold) === '{"by":"measured","f":0.45,"mm":66.4,"at":7}' && cfg0.fold === null && cfg.canvasWidthMm === 77 && cfg.screenKey === '890x626@3' && D.configRecord({ role: 'outer' }).folded === true && cfg0.folded === null && cfg0.canvasWidthMm === null, JSON.stringify([cfg, cfg0]));
}

/* S35: which screen, and whose millimetre (hand-device.js; Eva, Dec 22). */
function partThirtyFive(D, C) {
  const rs = (sw, sh, vw, vh) => D.resolveScreen({ screenW: sw, screenH: sh, viewW: vw, viewH: vh, dpr: 3 }).key;
  check('S35 Safari reports the outer screen (466 × 678) with the phone open: a window that cannot fit in it is on the INNER screen, sideways, upright or with the browser bars, and has its own key',
    [[951, 669], [669, 951], [951, 543], [594, 902]].every(([w, h]) => rs(466, 678, w, h) === '669x951@3') && rs(669, 951, 951, 543) === '669x951@3');
  check('S35 folded, the outer screen keeps its key: full window, sideways, or the narrower one Safari leaves beside its bars',
    [[466, 678], [678, 466], [382, 580]].every(([w, h]) => rs(466, 678, w, h) === '466x678@3'));
  check('S35 another device whose report cannot hold the window gets a key of its own, the same one both ways up', rs(400, 800, 900, 700) === rs(400, 800, 700, 900) && rs(400, 800, 900, 700) !== rs(400, 800, 390, 700));
  const outer = { '466x678@3': { pxPerMm: 6.03, at: 5 } };
  const m = D.calibrationFor('466x678@3', outer), b = D.calibrationFor('669x951@3', outer), g = D.calibrationFor('669x951@3', {});
  check('S35 the scale in use says whose it is: measured on its own screen; borrowed from the one screen measured, naming it; a guess when nothing was measured',
    m.source === 'measured' && m.from === '466x678@3' && b.source === 'borrowed' && b.from === '466x678@3' && b.key === '669x951@3' && b.pxPerMm === 6.03 && g.source === 'guess' && g.from === null && Math.abs(g.pxPerMm - 96 / 25.4) < 1e-12, JSON.stringify([m, b, g]));
  const both = { ...outer, '669x951@3': { pxPerMm: 5.9, at: 9 } };
  check('S35 two screens, two measurements: neither replaces the other', D.calibrationFor('466x678@3', both).pxPerMm === 6.03 && D.calibrationFor('669x951@3', both).pxPerMm === 5.9 && D.calibrationFor('669x951@3', both).source === 'measured');
  const ad = D.calibrationFor('466x678@3', { '466x678@3': { pxPerMm: 6, adopted: true, at: null } });
  check('S35 a calibration made before screens were told apart is borrowed, never measured: which screen it was made on is not known', ad.source === 'borrowed' && ad.from === null && ad.adopted === true);
  // records from before the stamp, the shapes of the Dec 18 export: 951 wide sideways, 304 wide upright
  const old = (w, h, o = {}) => ({ surface: { pxPerMm: 6.03, calibrated: true, cssWidth: w, cssHeight: h, dpr: 3, screenKey: '466x678@3', ...o } });
  const wide = D.calibrationOf(old(951, 279), outer), tall = D.calibrationOf(old(304, 814), outer), small = D.calibrationOf(old(466, 300), outer);
  check('S35 a stored record with no stamp is worked out, and says so: a surface 951 px wide, or 814 px tall, cannot have been on the 466 × 678 screen its scale was measured on — borrowed, written on the inner one',
    [wide, tall].every((c) => c.source === 'borrowed' && c.from === '466x678@3' && c.key === '669x951@3' && c.inferred) && small.source === 'measured' && small.inferred, JSON.stringify([wide, tall, small]));
  check('S35 an unstamped record that says it was not calibrated is a guess; one that names no screen is unknown; a stamp is taken as written',
    D.calibrationOf(old(951, 279, { calibrated: false }), outer).source === 'guess' && D.calibrationOf({ surface: { pxPerMm: 5, calibrated: true, cssWidth: 900, cssHeight: 700 } }, outer).source === 'unknown' &&
    D.calibrationOf({ ...old(951, 279), scale: { source: 'measured', key: 'k' } }, outer).key === 'k');
  // written on the inner screen by the outer one's scale, and the inner one measured since
  const stamped = { ...old(951, 279), scale: b }, now = D.calibrationOf(stamped, both), was = D.calibrationOf({ ...old(466, 300), scale: m }, { '466x678@3': { pxPerMm: 7, at: 99 } });
  check('S35 a screen measured after something was written on it gives that writing its true scale, and says so; what was measured when it was written stays as it was',
    now.source === 'measured' && now.pxPerMm === 5.9 && now.later === true && now.writtenAt === 6.03 && now.from === '669x951@3' && was.pxPerMm === 6.03 && !was.later && D.calibrationOf(stamped, outer) === b, JSON.stringify([now, was]));
  const sp = { id: 's', promptId: 'lower-61', set: 'lower', text: 'a', createdAt: 1, strokes: [], ...old(951, 279) };
  sp.surface.xh = 24; sp.surface.baselines = [60];
  const doc = C.specimenExport([sp, { ...sp, id: 't', scale: b, config: { screen: 'inner' } }], { pxPerMm: 6.03, calibrated: true, xHeightMm: 4, inkWidthMm: 0.5, calibrations: outer, screenKey: '466x678@3' }, new Date(0));
  // a missing record is a red check, never a crash
  const [s0, s1] = doc.specimens.map((x) => x.scale || {});
  check('S35 the specimen export carries it on every specimen (worked out for an old one), with the layout it was written in and every screen measured',
    s0.source === 'borrowed' && s0.inferred === true && s1.source === 'borrowed' && !s1.inferred && doc.specimens[1].config.screen === 'inner' && doc.calibration.screens['466x678@3'].pxPerMm === 6.03, JSON.stringify(doc.specimens.map((x) => x.scale)));
}

/* S26: the two modes and the writing panel (hand-device.js). */
function partTwentySix(D, I) {
  check('S26 folded (the outer screen) is phone mode; the inner screen and an unknown one are tablet mode; the feedback view is tablet mode\'s',
    D.modeOf('outer') === 'phone' && D.modeOf('inner') === 'tablet' && D.modeOf('unknown') === 'tablet' && D.TABLET_VIEWS.includes('drill') && D.TABLET_VIEWS.includes('feedback'));
  const ok = D.panelReport(135 * 5.67, 11.15 * 4 * 5.67 + 1, 5.67, 4, I.ruledRows);   // three rows need 2.7 + 2 × 3.6 + 1.25 x-heights
  const narrow = D.panelReport(110 * 5.67, 400, 5.67, 4, I.ruledRows);
  const low = D.panelReport(150 * 5.67, 2.7 * 4 * 5.67 + 1.25 * 4 * 5.67 + 3.6 * 4 * 5.67, 5.67, 4, I.ruledRows);
  check('S26 the panel is measured against its working target (~135 mm, ~3 rows at 4 mm, judged at 4 mm whatever the setting): 135 mm and 3 rows meets it; 110 mm, or 2 rows, is short',
    !ok.short && ok.rows === 3 && !D.panelReport(135 * 5.67, 11.15 * 4 * 5.67 + 1, 5.67, 8, I.ruledRows).short && Math.abs(ok.widthMm - 135) < 1e-9 && narrow.short && low.rows === 2 && low.short, JSON.stringify({ ok, narrow: narrow.widthMm, low: low.rows }));
  check('S26 the report never moves the x-height: it is the setting × px per mm, whatever the panel',
    [ok, narrow, low].every((r) => Math.abs(r.xhPx - 4 * 5.67) < 1e-12) && D.PANEL_TARGET.xHeightMm === 4 && D.PANEL_TARGET.widthMm === 135 && D.PANEL_TARGET.rows === 3);
}

/* ------------------------------------------------------------- part 2 */
const MIME = { '.woff2': 'font/woff2', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
function serve(overrides = {}) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const rel = u === '/' ? 'index.html' : u.slice(1);
      if (overrides[rel] != null) { res.writeHead(200, { 'content-type': MIME[path.extname(rel)] || 'text/plain' }); res.end(overrides[rel]); return; }
      const f = path.join(REPO, rel);
      if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

/* Counts what the page draws on its INK canvas. Installed before any page
   script, on the prototype, so the page cannot route around it. */
const COUNTER = `(() => {
  const P = CanvasRenderingContext2D.prototype;
  const log = { moveTo: 0, lineTo: 0, curves: 0, pts: [], widths: [], strokes: 0 };
  window.__inkLog = log;
  window.__inkReset = () => { log.moveTo = 0; log.lineTo = 0; log.curves = 0; log.pts = []; log.widths = []; log.strokes = 0; };
  const isInk = (ctx) => ctx.canvas && ctx.canvas.classList && ctx.canvas.classList.contains('hd-ink');
  const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { if (isInk(this)) fn(this, a); return orig.apply(this, a); }; };
  wrap('moveTo', (c, a) => { log.moveTo++; log.pts.push(['M', a[0], a[1]]); });
  wrap('lineTo', (c, a) => { log.lineTo++; log.pts.push(['L', a[0], a[1]]); });
  for (const n of ['quadraticCurveTo', 'bezierCurveTo', 'arcTo', 'arc', 'ellipse', 'roundRect']) wrap(n, () => { log.curves++; });
  wrap('stroke', (c) => { log.strokes++; log.widths.push(c.lineWidth); });
})();`;

async function browserRun(overrides, opts = {}) {
  const { chromium } = require('playwright');
  const srv = await serve(overrides);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: !!opts.touch });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(COUNTER);
  // this screen measured at 5.2 px per mm, unless a part brings its own settings
  await ctx.addInitScript(`try { if (!localStorage.getItem('hand.settings.v1')) {
    const w = screen.width, h = screen.height, key = Math.min(w, h) + 'x' + Math.max(w, h) + '@' + devicePixelRatio;
    localStorage.setItem('hand.settings.v1', JSON.stringify(${opts.settings ? JSON.stringify(opts.settings) : "{ keySeen: true, calibrations: { [key]: { pxPerMm: 5.2, at: 1, screen: { w, h, dpr: devicePixelRatio } } } }"})); } } catch {}`);
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 5).join(' | ')));
  const cdp = await ctx.newCDPSession(page);
  try { return await opts.body({ page, base, cdp, errors, ctx }); }
  finally { await browser.close(); srv.close(); }
}

/* A trusted pen stroke through CDP, one dispatch per sample. */
async function penStroke(cdp, pts, { pressure = (i) => 0.5, pointerType = 'pen' } = {}) {
  const ev = (type, p, i) => cdp.send('Input.dispatchMouseEvent', {
    type, x: p[0], y: p[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
    pointerType, force: pressure(i), tiltX: 12, tiltY: -20, twist: 0,
  });
  await ev('mousePressed', pts[0], 0);
  for (let i = 1; i < pts.length; i++) await ev('mouseMoved', pts[i], i);
  await ev('mouseReleased', pts[pts.length - 1], pts.length - 1);
}
async function touchStroke(cdp, pts) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1], id: 1 }] });
  for (let i = 1; i < pts.length; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pts[i][0], y: pts[i][1], id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function surfaceOrigin(page) { return page.evaluate(() => { const r = document.querySelector('.hd-ink').getBoundingClientRect(); return [r.left, r.top]; }); }
async function geometry(page) { return page.evaluate(() => ({ xh: __hand.surface.xh, baselines: __hand.surface.baselines })); }

/* Write a fixture's strokes onto the page as pen strokes. */
async function writeFixture(page, cdp, text, reps, opts) {
  const [ox, oy] = await surfaceOrigin(page);
  const g = await geometry(page);
  const strokes = write(text, reps, { xh: g.xh, baselines: g.baselines, left: 24 }, opts);
  for (const s of strokes) await penStroke(cdp, s.samples.map((q) => [ox + q[0], oy + q[1]]));
  return strokes;
}

/* S40 — which version is running (docs/hand-build-marker-plan.md): the words, when an open counts as an update, and
   the deploy step that stamps the commit, run on a copy. */
async function buildChecks() {
  const V = await import(here('hand-version.js'));
  const F = await import(here('tools/hand-build-file.mjs'));
  const T = await import(here('tools/stamp-build.mjs'));
  const committed = V.parseBuild(fs.readFileSync(path.join(REPO, 'hand-build.js'), 'utf8'));
  check('S40 the committed hand-build.js is unstamped and carries the fingerprint of /hand\'s files as they are', !!committed && committed.commit === null && committed.builtAt === null && Number.isFinite(Date.parse(committed.codeAt)) && committed.code === F.codeOf(REPO), JSON.stringify(committed));
  const a = { code: 'aaaaaaaaaaaa', codeAt: '2026-12-26T12:00:00.000Z', commit: null, builtAt: null, host: null }, b = { code: 'bbbbbbbbbbbb', commit: '0123456789abcdef0123456789abcdef01234567', builtAt: '2026-12-27T12:00:00.000Z', host: 'Netlify' };
  check('S40 the line: unstamped says so and gives the code and its date; stamped gives the short commit, the time and the code', /^build: commit not stamped by this host · code aaaaaaaaaaaa of 2026-12-2\d \d\d:\d\d$/.test(V.buildLine(a)) && /^build 0123456 · built 2026-12-2\d \d\d:\d\d · code bbbbbbbbbbbb$/.test(V.buildLine(b)), `${V.buildLine(a)} | ${V.buildLine(b)}`);
  check('S40 an update is a change of /hand\'s own files: nothing on a first visit or the same code, said once for a new code or for stored data with no record',
    V.updateText(null, a, false) === null && V.updateText({ code: a.code }, { ...b, code: a.code }, true) === null && /it was code aaaaaaaaaaaa/.test(V.updateText({ code: a.code, commit: null }, b, true)) && /now on 0123456/.test(V.updateText(null, b, true)));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hand-stamp-'));
  try {
    for (const f of ['hand-build.js', 'offline-manifest.json']) fs.copyFileSync(path.join(REPO, f), path.join(dir, f));
    const entry = () => { const m = JSON.parse(fs.readFileSync(path.join(dir, 'offline-manifest.json'), 'utf8')); return { version: m.version, e: [...m.core.entries, ...m.full.entries].find((x) => x.url === '/hand-build.js') }; };
    const before = entry();
    for (const [env, host] of [[{ CF_PAGES_COMMIT_SHA: b.commit }, 'Cloudflare Pages'], [{ COMMIT_REF: b.commit, CONTEXT: 'deploy-preview' }, 'Netlify deploy-preview']]) {
      T.stamp(dir, env, new Date(b.builtAt));
      const text = fs.readFileSync(path.join(dir, 'hand-build.js'), 'utf8'), got = V.parseBuild(text), after = entry();
      check(`S40 the deploy step on ${host}: the commit and time are written, the code is kept, and the offline manifest's entry moves with them`,
        got.commit === b.commit && got.builtAt === b.builtAt && got.host === host && got.code === committed.code && got.codeAt === committed.codeAt && !!before.e && after.e.hash !== before.e.hash && after.e.bytes === Buffer.byteLength(text) && after.version !== before.version, JSON.stringify(got));
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function partTwo(overrides = {}, only = null) {
  const want = (id) => !only || only.some((o) => id.startsWith(o));
  await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
    await page.goto(`${base}/hand.html#/lessons`);
    await page.waitForSelector('#lessonList li');
    if (want('P0')) {
      const n = await page.locator('#lessonList li').count();
      check('P0 the page loads, and /hand#/lessons lists the ten lessons', n === 10, `${n} lessons`);
    }

    await page.goto(`${base}/hand.html#/drill/L1/l`);
    await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
    await page.waitForTimeout(100);
    const [ox, oy] = await surfaceOrigin(page);
    const g = await geometry(page);

    // P1-P4: one shaky stroke with a zigzag, varying pressure
    const b = g.baselines[0];
    const pts = [];
    for (let i = 0; i <= 60; i++) pts.push([ox + 80 + (i % 2 ? 1.7 : -1.3) + i * 0.15, oy + b - 2 * g.xh + i * (2 * g.xh / 60)]);
    await page.evaluate(() => __inkReset());
    await penStroke(cdp, pts, { pressure: (i) => 0.1 + 0.85 * Math.abs(Math.sin(i / 5)) });
    const live = await page.evaluate(() => ({ ...__inkLog, pts: __inkLog.pts.length }));
    const s1 = await page.evaluate(() => __hand.surface.strokes.map((s) => ({ type: s.pointerType, samples: s.samples })));
    const stroke = s1[s1.length - 1];
    if (want('P1')) {
      check('P1 a pen stroke is stored as one stroke of pointerType pen', s1.length === 1 && stroke.type === 'pen', JSON.stringify(s1.map((s) => s.type)));
      check(`P1 every dispatched sample is stored (${pts.length} dispatched)`, stroke.samples.length === pts.length, `${stroke.samples.length} stored`);
      // the browser hands pointer coordinates over as float32: one float32 step of the coordinate is the bar
      const worst = Math.max(...stroke.samples.map((q, i) => Math.max(Math.abs(q[0] - (pts[i][0] - ox)), Math.abs(q[1] - (pts[i][1] - oy)))));
      check('P1 stored coordinates are the dispatched ones, unmoved (within float32)', worst < 1e-3, `worst ${worst.toExponential(2)} px`);
      const fieldsOk = stroke.samples.every((q) => q.length === 7 && Number.isFinite(q[2]) && q[3] > 0);
      check('P1 each sample carries x, y, t, pressure, tiltX, tiltY, twist', fieldsOk, JSON.stringify(stroke.samples[3]));
      const ts = stroke.samples.map((q) => q[2]);
      check('P1 timestamps never run backwards', ts.every((t, i) => i === 0 || t >= ts[i - 1]));
    }
    if (want('P3')) {
      check('P3 live drawing issues one lineTo per sample after the first', live.lineTo === pts.length - 1 + 1 /* the first sample is drawn as a dot */ && live.curves === 0, `lineTo ${live.lineTo}, curves ${live.curves}`);
    }
    // P2: full redraw
    await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
    const red = await page.evaluate(() => __inkLog);
    if (want('P2')) {
      const n = stroke.samples.length;
      check('P2 redraw: moveTo + lineTo === captured samples', red.moveTo + red.lineTo === n && red.moveTo === 1, `moveTo ${red.moveTo} + lineTo ${red.lineTo} vs ${n} samples`);
      const same = red.pts.length === n && red.pts.every((p, i) => p[1] === stroke.samples[i][0] && p[2] === stroke.samples[i][1]);
      check('P2 redraw: every vertex IS a sample, in order, to the bit', same);
      check('P2 redraw: no curve, arc or ellipse call on the ink canvas', red.curves === 0, String(red.curves));
    }
    if (want('P4')) {
      const ws = [...new Set([...live.widths, ...red.widths])];
      const expected = await page.evaluate(() => Math.max(1, __hand.settings().inkWidthMm * __hand.settings().pxPerMm));
      check('P4 one constant line width while pressure ran 0.1 → 0.95', ws.length === 1 && Math.abs(ws[0] - expected) < 1e-5 /* the canvas stores lineWidth as float32 */, `widths ${ws.join(',')} (expected ${expected})`);
    }

    // P5: coalesced events (synthetic, with an explicit coalesced list)
    if (want('P5')) {
      await page.evaluate(() => __hand.surface.clear());
      const r = await page.evaluate(([x0, y0]) => {
        const ink = document.querySelector('.hd-ink');
        const mk = (type, x, y, t, extra = {}) => new PointerEvent(type, { pointerId: 7, pointerType: 'pen', clientX: x, clientY: y, pressure: 0.4, bubbles: true, cancelable: true, isPrimary: true, ...extra });
        ink.dispatchEvent(mk('pointerdown', x0, y0));
        let supported = true;
        let total = 1;
        for (let k = 1; k <= 5; k++) {
          const subs = [0, 1, 2, 3].map((j) => mk('pointermove', x0 + k * 8 + j * 2, y0 + k * 6 + j * 1.5));
          const e = mk('pointermove', x0 + k * 8 + 6, y0 + k * 6 + 4.5, 0, { coalescedEvents: subs });
          if (e.getCoalescedEvents().length !== 4) supported = false;
          ink.dispatchEvent(e);
          total += 4;
        }
        ink.dispatchEvent(mk('pointerup', x0 + 40 + 6, y0 + 30 + 4.5));
        const s = __hand.surface.strokes[0];
        return { supported, total, stored: s ? s.samples.length : 0 };
      }, [ox + 300, oy + g.baselines[0] - g.xh]);
      check('P5 the browser builds coalesced lists for the test', r.supported);
      check(`P5 every coalesced sample is stored (${r.total} in 5 moves of 4)`, r.stored === r.total, `${r.stored} stored`);
    }

    // P6: touch ignored, finger toggle allows it
    if (want('P6')) {
      await page.evaluate(() => __hand.surface.clear());
      await touchStroke(cdp, [[ox + 400, oy + 100], [ox + 420, oy + 130], [ox + 440, oy + 160]]);
      const n0 = await page.evaluate(() => ({ n: __hand.surface.strokes.length, ignored: __hand.surface.stats.ignored.touch }));
      check('P6 a touch (palm) writes nothing', n0.n === 0 && n0.ignored > 0, JSON.stringify(n0));
      await page.evaluate(() => __hand.setSettings({ allowFinger: true }));
      await touchStroke(cdp, [[ox + 400, oy + 100], [ox + 420, oy + 130], [ox + 440, oy + 160]]);
      const n1 = await page.evaluate(() => __hand.surface.strokes.map((s) => s.pointerType));
      check('P6 with the testing toggle on, a finger writes', n1.length === 1 && n1[0] === 'touch', JSON.stringify(n1));
      await page.evaluate(() => { __hand.setSettings({ allowFinger: false }); __hand.surface.clear(); });
    }

    // P7: a whole drill: eight l's, score, feedback
    if (want('P7') || want('P8')) {
      await page.evaluate(() => __hand.surface.clear());
      const fx = await writeFixture(page, cdp, 'l', 8, { slantSd: 2.5, wobble: 0.01, perRow: 8, gap: 1.6 });
      const count = await page.textContent('#drillCount');
      check('P7 the drill counts eight repetitions as they are written', count.trim() === '8 / 8', count);
      const totalSamples = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P7 eight letters: drawn vertices === stored samples (${totalSamples})`, red.moveTo + red.lineTo === totalSamples && red.moveTo === 8, `${red.moveTo} + ${red.lineTo}`);
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      await page.waitForTimeout(150);
      const fbv = await page.evaluate(() => {
        const r = __hand.feedback().result;
        return { headline: r.headline, units: r.units.length, bars: document.querySelectorAll('#fbBars li').length, text: document.querySelector('#fbHeadline').textContent, median: !!r.overlay.median };
      });
      check('P7 the feedback view shows a headline and six bars', Number.isFinite(fbv.headline) && fbv.bars === 6 && fbv.text === String(fbv.headline), JSON.stringify(fbv));
      check('P7 eight repetitions superimposed with a median', fbv.units === 8 && fbv.median);
      const inked = await page.evaluate(() => {
        const c = document.getElementById('fbCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let ink = 0, petrol = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; if (d[i] > 150 && d[i + 1] > 150) ink++; if (d[i + 1] > 120 && d[i] < 90 && d[i + 2] > 120) petrol++; }
        return { ink, petrol };
      });
      check('P7 the overlay canvas carries ink and the petrol median', inked.ink > 50 && inked.petrol > 20, JSON.stringify(inked));
      await page.click('#fbStep');
      const w1 = await page.textContent('#fbWhich');
      await page.click('#fbNext');
      const w2 = await page.textContent('#fbWhich');
      check('P7 step-through moves one repetition at a time', /\d+ \/ 8/.test(w1) && w1 !== w2, `${w1} → ${w2}`);
      await page.click('#fbReplay');
      await page.waitForTimeout(120);
      const cap = await page.textContent('#fbCaption');
      check('P7 replay runs at recorded speed', /replaying repetition/.test(cap), cap);
      const hash = await page.evaluate(() => location.hash);

      if (want('P8')) {
        await page.reload();
        await page.waitForFunction(() => __hand.feedback().result);
        const again = await page.evaluate(() => ({ h: __hand.feedback().result.headline, n: __hand.feedback().attempt.strokes.reduce((a, s) => a + s.samples.length, 0) }));
        check('P8 after a reload the attempt comes back from IndexedDB, every sample', again.n === totalSamples && again.h === fbv.headline, JSON.stringify(again));
        const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('hand.progress.v1')).drills['L1/l']);
        check('P8 progress records the best and the attempt count', prog && prog.best === fbv.headline && prog.attempts === 1, JSON.stringify(prog));
        await page.goto(`${base}/hand.html#/settings`);
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dataExport')]);
        const doc = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
        const a = doc.attempts[0];
        check('P8 export: one attempt, raw samples as rows of the declared fields', doc.format === 'em-hand' && doc.attempts.length === 1 && a.fields.join() === 'x,y,t,pressure,tiltX,tiltY,twist' && a.strokes.reduce((n, s) => n + s.samples.length, 0) === totalSamples, `${doc.attempts.length} attempts`);
        check('P8 export carries the surface (px per mm, x-height, baselines)', a.surface && a.surface.pxPerMm === 5.2 && a.surface.baselines.length > 0);
        void hash;
      }
    }
    if (want('P0')) check('P0 no page errors', errors.length === 0, errors.join(' | '));
  } });

  if (want('P9')) {
    // her line 40 % of the way across; 26 px (5 mm) either side of it stays clear
    const L9 = { x: 0, y: 0, width: 446, height: 820 }, R9 = { x: 498, y: 0, width: 682, height: 820 };
    await browserRun(overrides, { touch: true, settings: { keySeen: true, foldV: 2, fold: 'second', creases: { '820x1180@1': { landscape: { f: 0.4, at: 1, angle: null } } }, calibrations: { '820x1180@1': { pxPerMm: 5.2, at: 1 } } }, body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0);
      await page.waitForTimeout(100);
      const rects = () => page.evaluate(() => ({ ink: document.querySelector('.hd-ink').getBoundingClientRect().toJSON(), bar: document.querySelector('.hd-bar').getBoundingClientRect().toJSON(), plan: __hand.plan() }));
      const r = await rects();
      const is = (a, sg) => Math.abs(a.left - sg.x) < 0.5 && Math.abs(a.top - sg.y) < 0.5 && Math.abs(a.width - sg.width) < 0.5 && Math.abs(a.height - sg.height) < 0.5;
      const inside = (a, sg) => a.left >= sg.x - 0.5 && a.top >= sg.y - 0.5 && a.right <= sg.x + sg.width + 0.5 && a.bottom <= sg.y + sg.height + 0.5;
      check('P9 the fold placed at 40 %, one side chosen: the canvas is everything right of her line, the bar left of it',
        is(r.ink, R9) && inside(r.bar, L9) && r.plan.foldBy === 'measured', JSON.stringify({ ink: r.ink, bar: r.bar }));
      const g = await geometry(page);
      const [ox, oy] = await surfaceOrigin(page);
      await penStroke(cdp, [[ox + 60, oy + g.baselines[0] - g.xh], [ox + 62, oy + g.baselines[0] - g.xh / 2], [ox + 64, oy + g.baselines[0]]]);
      const n = await page.evaluate(() => __hand.surface.strokes.length);
      check('P9 a pen stroke on that side is ink', n === 1, String(n));
      await page.evaluate(() => { __hand.setSettings({ fold: 'first' }); window.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(150);
      const r2 = await rects();
      check('P9 the setting puts the canvas on the left of her line and the bar on the right', is(r2.ink, L9) && inside(r2.bar, R9), JSON.stringify(r2.ink));
      check('P9 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P10')) {
    await browserRun(overrides, { body: async ({ page, base }) => {
      await page.goto(`${base}/hand.html#/calibrate`);
      await page.waitForSelector('#calCanvas');
      await page.evaluate(() => { const s = document.getElementById('calScale'); s.value = '7.5'; s.dispatchEvent(new Event('input')); });
      await page.click('#calSave');
      const st = await page.evaluate(() => JSON.parse(localStorage.getItem('hand.settings.v1')));
      check('P10 calibration stores px per mm', st.pxPerMm === 7.5 && st.calibrated === true, JSON.stringify(st));
      await page.goto(`${base}/hand.html#/drill/L1/i`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      const xh = await page.evaluate(() => __hand.surface.xh);
      check('P10 the ruled x-height follows it (4 mm × 7.5 px/mm = 30 px)', Math.abs(xh - 30) < 1e-9, String(xh));
    } });
  }

  if (want('P11')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L2/p`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      const glyph = await page.textContent('#drillGlyph');
      check('P11 L2 opens on its p drill', glyph.trim() === 'p', glyph);
      const fx = await writeFixture(page, cdp, 'p', 8, { slantSd: 2, wobble: 0.008, perRow: 4, gap: 1.6 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P11 eight p: drawn vertices === stored samples (${total}), descenders included`, red.moveTo + red.lineTo === total && red.curves === 0, `${red.moveTo} + ${red.lineTo}`);
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      await page.waitForTimeout(150);
      const fbv = await page.evaluate(() => {
        const r = __hand.feedback().result;
        return { units: r.units.length, headline: r.headline, branch: r.branch && r.branch.units, notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent),
          next: document.getElementById('fbNextDrill').getAttribute('href'), nextText: document.getElementById('fbNextDrill').textContent };
      });
      check('P11 eight repetitions scored, a branch read in each', fbv.units === 8 && Number.isFinite(fbv.headline) && fbv.branch === 8, JSON.stringify(fbv));
      check('P11 the feedback lists where the arch leaves the stem', fbv.notes.some((x) => /leaves the stem at/.test(x)), fbv.notes.join(' | '));
      check('P11 next drill after p is the word', fbv.next === '#/drill/L2/word', `${fbv.next} ${fbv.nextText}`);
      const nx = await page.evaluate(() => ({ a: __hand.nextDrill('L1', 'tilt'), b: __hand.nextDrill('L2', 'word') }));
      check('P11 after L1\'s last drill the next is L2\'s warm-up; after L2\'s, L3\'s',
        nx.a && nx.a.lessonId === 'L2' && nx.a.drill.id === 'warm' && nx.b && nx.b.lessonId === 'L3' && nx.b.drill.id === 'warm', JSON.stringify(nx));
      check('P11 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P12')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L3/g`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      const glyph = await page.textContent('#drillGlyph');
      check('P12 L3 opens on its g drill', glyph.trim() === 'g', glyph);
      const fx = await writeFixture(page, cdp, 'g', 8, { slantSd: 2, wobble: 0.008, perRow: 4, gap: 1.6 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P12 eight g: drawn vertices === stored samples (${total}), round bowls and all, no curve call`, red.moveTo + red.lineTo === total && red.curves === 0, `${red.moveTo} + ${red.lineTo}`);
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      await page.waitForTimeout(150);
      const fbv = await page.evaluate(() => {
        const r = __hand.feedback().result;
        return { units: r.units.length, headline: r.headline, bowls: r.bowl && r.bowl.count, anti: r.bowl && r.bowl.anti,
          notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent),
          next: document.getElementById('fbNextDrill').getAttribute('href') };
      });
      check('P12 eight repetitions scored, a bowl read in each, every one anticlockwise', fbv.units === 8 && Number.isFinite(fbv.headline) && fbv.bowls === 8 && fbv.anti === 8, JSON.stringify(fbv));
      check('P12 the feedback says how wide the bowl is and where it starts', fbv.notes.some((x) => /bowl is .* wide .* starts at about/.test(x)), fbv.notes.join(' | '));
      check('P12 next drill after g is q', fbv.next === '#/drill/L3/q', fbv.next);
      await page.click('#fbStep');
      const cap = await page.textContent('#fbCaption').catch(() => '');
      check('P12 the step caption names the bowl', /bowl .* of its height wide/.test(cap || ''), cap);
      check('P12 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P13')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      await writeFixture(page, cdp, 'l', 4, { wobble: 0.01, slantSd: 2, perRow: 4 });
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      const V = await page.evaluate(() => __hand.SCORING_VERSION);
      const stored = await page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const g = r.result.transaction('attempts').objectStore('attempts').getAll(); g.onsuccess = () => res(g.result); };
      }));
      const mine = stored[0];
      check(`P13 the stored attempt carries the scoring version (v${V})`, stored.length === 1 && mine.scoringVersion === V, JSON.stringify(stored.map((a) => a.scoringVersion)));
      // two old attempts from before the stamp, each recorded with a 99, and a summary in the old shape: one
      // holds its raw samples (the rescore event reaches it), one holds none (nothing to rescore from: it
      // stays under v0, apart)
      const old = { ...mine, id: 'old-unstamped', createdAt: mine.createdAt - 86400000, scores: { ...mine.scores, headline: 99 } };
      delete old.scoringVersion;
      const empty = { ...old, id: 'old-empty', createdAt: mine.createdAt - 2 * 86400000, strokes: [] };
      await page.evaluate((list) => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const a of list) t.objectStore('attempts').put(a); t.oncomplete = res; };
      }), [old, empty]);
      await page.evaluate(() => localStorage.setItem('hand.progress.v1', JSON.stringify({ drills: { 'L1/l': { best: 99, attempts: 2, history: [] } } })));
      await page.goto(`${base}/hand.html#/lesson/L1`);
      await page.reload();   // a hash-only goto is a same-document navigation: the summary must be read afresh
      await page.waitForFunction(() => window.__hand && document.querySelector('#drillList li'));
      await page.waitForTimeout(150);
      const row = await page.evaluate(() => [...document.querySelectorAll('#drillList li')].find((li) => li.querySelector('.hd-item-glyph').textContent === 'l').querySelector('.hd-item-state').textContent);
      const best = await page.evaluate(() => __hand.progress().drills['L1/l']);
      const after = await page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const g = r.result.transaction('attempts').objectStore('attempts').getAll(); g.onsuccess = () => res(g.result); };
      }));
      const ro = after.find((a) => a.id === 'old-unstamped'), re = after.find((a) => a.id === 'old-empty');
      check(`P13 on load, the old attempt with its raw samples is rescored under v${V} (its scores now the engine's), its first record kept (v0, 99); the one with none is left under v0`,
        ro && ro.scoringVersion === V && ro.scores.headline === mine.scores.headline && ro.rescored && ro.rescored.length === 1 && ro.rescored[0].from === 0 && ro.rescored[0].scores.headline === 99 &&
        re && !('scoringVersion' in re) && !re.rescored, JSON.stringify({ v: ro && ro.scoringVersion, h: ro && ro.scores.headline, first: ro && ro.rescored, empty: re && re.scoringVersion }));
      check('P13 an old summary is rebuilt: this version\'s best counts the rescored attempt and never the unrescored 99',
        best && best.best === mine.scores.headline && best.attempts === 2, JSON.stringify({ best: best && best.best, attempts: best && best.attempts }));
      check('P13 the lesson names the attempt it does not compare ("not compared: 1 under scoring v0 (best 99)")', /not compared: 1 under scoring v0 \(best 99\)/.test(row), row);
      await page.goto(`${base}/hand.html#/review/${mine.id}`);
      await page.waitForFunction(() => __hand.feedback().result && document.getElementById('fbTrend').textContent);
      const trend = await page.textContent('#fbTrend');
      check('P13 the trend counts this version (the rescored attempt with it) and names the other', new RegExp(`attempt 2 under scoring v${V}`).test(trend) && /1 earlier attempt under another scoring version, not compared/.test(trend), trend);
      await page.goto(`${base}/hand.html#/review/old-unstamped`);
      await page.waitForFunction(() => __hand.feedback().attempt && __hand.feedback().attempt.id === 'old-unstamped');
      await page.waitForTimeout(100);
      const eb = await page.textContent('#fbEyebrow');
      check('P13 a rescored attempt\'s review says when, and what it was first recorded as', new RegExp(`rescored with scoring v${V} on .+; first recorded as 99 under v0`).test(eb), eb);
      check('P13 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P23')) {
    await browserRun(overrides, { body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/settings`);
      await page.waitForFunction(() => window.__hand);
      const fx = exportFixtures();
      const idb = (fn, arg) => page.evaluate(([src, a]) => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const f = new Function('db', 'a', 'res', src); f(r.result, a, res); };
      }), [fn, arg]);
      const put = `const t = db.transaction(['attempts','specimens'], 'readwrite'); for (const x of a.attempts) t.objectStore('attempts').put(x); for (const x of a.specimens) t.objectStore('specimens').put(x); t.oncomplete = res;`;
      const wipe = `const t = db.transaction(['attempts','specimens'], 'readwrite'); t.objectStore('attempts').clear(); t.objectStore('specimens').clear(); t.oncomplete = res;`;
      const all = `const t = db.transaction(['attempts','specimens']); const o = {}; t.objectStore('attempts').getAll().onsuccess = (e) => { o.attempts = e.target.result; }; t.objectStore('specimens').getAll().onsuccess = (e) => { o.specimens = e.target.result; }; t.oncomplete = () => res(o);`;
      await idb(put, fx);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dataExport')]);
      const file = await dl.path();
      const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      const V = await page.evaluate(() => __hand.SCORING_VERSION);
      check('P23 export writes one v2 file: 2 attempts, 1 specimen, the engine version', doc.version === 2 && doc.attempts.length === 2 && doc.specimens.length === 1 && doc.scoringVersion === V && /2 attempts and 1 specimen/.test(await page.textContent('#dataStatus')), JSON.stringify({ v: doc.version, a: doc.attempts.length, s: doc.specimens.length }));
      await idb(wipe);
      await page.setInputFiles('#dataImport', file);
      await page.waitForFunction(() => /imported/.test(document.getElementById('dataStatus').textContent), null, { timeout: 5000 }).catch(() => {});
      const status = await page.textContent('#dataStatus');
      const back = await idb(all);
      const sortById = (xs) => JSON.stringify([...xs].sort((a, b) => (a.id < b.id ? -1 : 1)));
      // the import stores the file's records as they are; the rescore event then moves each older one to
      // this version, keeping its first record — so a record minus the event's three fields is the file's
      const strip = (a) => { const { scoringVersion, scores, rescored, ...rest } = a; return rest; };
      const fxById = Object.fromEntries(fx.attempts.map((a) => [a.id, a]));
      const evented = back.attempts.every((a) => {
        const f = fxById[a.id];
        return f && JSON.stringify(strip(a)) === JSON.stringify(strip(f)) && a.scoringVersion === V && a.rescored && a.rescored.length === 1 &&
          a.rescored[0].from === (f.scoringVersion ?? 0) && JSON.stringify(a.rescored[0].scores) === JSON.stringify(f.scores);
      });
      check('P23 imported back: the specimens verbatim, every attempt as the file holds it and then rescored once (from its own version, its first scores kept)',
        back.attempts.length === 2 && evented && sortById(back.specimens) === sortById(fx.specimens), status);
      check('P23 the status says what was imported and what was rescored', new RegExp(`^imported 2 attempts and 1 specimen; 0 already here; 2 rescored under scoring v${V} \\(first scores kept\\)$`).test(status), status);
      check('P23 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P22')) {
    await browserRun(overrides, { body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/`);
      await page.waitForFunction(() => window.__hand);
      await page.evaluate(() => new Promise((res) => {
        const n = new Date(), at = (back, h, i) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - back, h, 0, i).getTime();
        const list = [];
        for (const back of [1, 2]) for (let i = 0; i < 3; i++) list.push({ id: `s${back}-${i}`, drillKey: 'L1/l', createdAt: at(back, 12, i), scoringVersion: 1, scores: { headline: 80, metrics: {} } });
        list.push({ id: 't0', drillKey: 'L1/l', createdAt: at(0, 0, 1), scoringVersion: 1, scores: { headline: 80, metrics: {} } });
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const a of list) t.objectStore('attempts').put(a); t.oncomplete = res; };
      }));
      const line = async (target) => {
        await page.goto(`${base}/hand.html#/settings`); await page.goto(`${base}/hand.html#/`);
        await page.waitForFunction((t) => new RegExp(`of ${t}\\b.*streak`).test(document.getElementById('streakLine').textContent), target, { timeout: 5000 }).catch(() => {});
        return page.textContent('#streakLine');
      };
      const at3 = await line(3);
      check('P22 the home page: today 1 of 3, a streak of 2 days with today not counted yet, best 2', at3 === 'today 1 of 3 · streak 2 days (today not counted yet) · best 2 days', at3);
      await page.evaluate(() => __hand.setSettings({ dailyTarget: 1 }));
      const at1 = await line(1);
      check('P22 the target is the setting\'s: at 1 a day, today meets it and the streak is 3', at1 === 'today 1 of 1 — target met · streak 3 days · best 3 days', at1);
      await page.goto(`${base}/hand.html#/settings`);
      const sl = await page.evaluate(() => ({ v: document.getElementById('setDailyTarget').value, out: document.getElementById('setDailyTargetOut').textContent }));
      check('P22 the settings page carries the daily target slider', sl.v === '1' && sl.out === '1 attempt a day', JSON.stringify(sl));
      check('P22 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P21')) {
    await browserRun(overrides, { body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/`);
      await page.waitForFunction(() => window.__hand);
      const V = await page.evaluate(() => __hand.SCORING_VERSION);
      // the seeds' newer engine is this page's; a4 was first recorded under v0 and rescored (the seam). None
      // holds strokes, so the rescore event leaves them as they are
      const seeds = seedAttempts().map((a) => (a.scoringVersion === 1 ? { ...a, scoringVersion: V, ...(a.id === 'a4' ? { rescored: [{ from: 0, at: 1, scores: { headline: 30 } }] } : {}) } : a));
      await page.evaluate((atts) => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const a of atts) t.objectStore('attempts').put(a); t.oncomplete = res; };
      }), seeds);
      const read = async (hash) => {
        await page.goto(`${base}/hand.html${hash}`);
        await page.waitForFunction(() => document.querySelector('[data-view="progress"]') && !document.querySelector('[data-view="progress"]').hidden && document.getElementById('progSummary').textContent);
        await page.waitForTimeout(100);
        return page.evaluate(() => ({
          summary: document.getElementById('progSummary').textContent,
          charts: [...document.querySelectorAll('#progCharts svg.hd-chart')].map((c) => c.dataset.metric),
          paths: [...document.querySelectorAll('#progCharts svg[data-metric="headline"] path[data-version]')].map((p) => ({ v: p.dataset.version, n: (p.getAttribute('d').match(/[ML]/g) || []).length, current: p.classList.contains('hd-chart-line--current') })),
          breaks: [...document.querySelectorAll('#progCharts svg[data-metric="headline"] [data-break]')].map((b) => b.textContent),
          seams: [...document.querySelectorAll('#progCharts svg[data-metric="headline"] [data-seam]')].map((b) => `${b.dataset.seam}: ${b.textContent}`),
          lesson: document.getElementById('progLesson').value,
          measures: [...document.querySelectorAll('#progMeasures svg.hd-chart')].map((c) => c.dataset.measure),
          measuresFirst: (() => { const a = document.querySelector('#progMeasures svg'), b = document.querySelector('#progCharts svg'); return !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); })(),
          measLines: [...document.querySelectorAll('#progMeasures svg[data-measure="shape"] path[data-reading]')].map((p) => p.dataset.reading),
          measBreaks: [...document.querySelectorAll('#progMeasures svg[data-measure="shape"] [data-break]')].map((b) => b.textContent),
          measTarget: document.querySelector('#progMeasures svg[data-measure="shape"] [data-target]')?.textContent || '',
          measSummary: document.getElementById('progMeasSummary').textContent,
        }));
      };
      const all = await read('#/progress');
      check(`P21 the page leads with the raw measurements: a shape-scatter chart in its own unit, above the score charts, with v${V}'s target and its own break where the way of measuring changed`,
        all.measures.join() === 'shape' && all.measuresFirst && all.measLines.length === 2 && all.measLines[0] === '0' && /^measured differently from here(repeated pen samples dropped)?$/.test(all.measBreaks.join()) &&
        new RegExp(`target \\(scoring v${V}\\) 13%`).test(all.measTarget) && /lower is better/.test(all.measSummary) && /measured differently from the week of 2026-11-30/.test(all.measSummary),
        JSON.stringify({ m: all.measures, first: all.measuresFirst, lines: all.measLines, breaks: all.measBreaks, t: all.measTarget, s: all.measSummary }));
      check('P21 one chart per metric present (overall, shape)', all.charts.join() === 'headline,shape', all.charts.join());
      check(`P21 each scoring version is its own line (v0 two points, v${V} two points, v${V} drawn as current)`,
        all.paths.length === 2 && all.paths.every((p) => p.n === 2) && all.paths.find((p) => p.v === String(V))?.current && !all.paths.find((p) => p.v === '0')?.current, JSON.stringify(all.paths));
      check(`P21 a labelled break where v${V} starts, and the summary names the change`,
        all.breaks.length === 1 && all.breaks[0].startsWith(`scoring v${V} from here`) && new RegExp(`5 attempts over 4 weeks · scoring changed: v${V} from the week of 2026-11-30`).test(all.summary), all.summary);
      check(`P21 the seam is drawn and named: one attempt first recorded under v0, rescored as v${V}, up to the week of 2026-11-30`,
        all.seams.length === 1 && all.seams[0].startsWith(`0-${V}: `) && /first recorded under v0, rescored up to here/.test(all.seams[0]) &&
        new RegExp(`1 first recorded under v0, rescored as v${V} \\(up to the week of 2026-11-30\\)`).test(all.summary), JSON.stringify(all.seams) + ' ' + all.summary);
      const l2 = await read('#/progress/L2');
      check('P21 the lesson filter narrows the series (L2: 2 attempts, 1 week)', l2.lesson === 'L2' && /^2 attempts over 1 week/.test(l2.summary), l2.summary);
      check('P21 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P32')) {
    const CAT = await import(here('hand-catalogue.js'));
    const { att } = catAttempts();
    const T = (d, mins = 0) => CAT_T0 + d * CAT_DAY + mins * 60000;
    const seeds = [0, 1, 2].flatMap((d) => [att('L4', 'v', 'v', 8, { shapeSd: 0.03, seed: 500 + d }, T(d)), att('L2', 'word', 'hymn', 6, { shapeSd: 0.02, seed: 510 + d, fit: 0.25 }, T(d, 1)),
      att('L4', 'y', 'y', 8, { shapeSd: 0.02, seed: 520 + d, models: { y: 'yd' } }, T(d, 2))]);
    for (const vp of [{ width: 1180, height: 820 }, { width: 390, height: 844 }]) {
      await browserRun(overrides, { viewport: vp, body: async ({ page, base, errors }) => {
        await page.goto(`${base}/hand.html#/`);
        await page.waitForFunction(() => window.__hand);
        await page.evaluate((atts) => new Promise((res) => {
          const r = indexedDB.open('em-hand');
          r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const a of atts) t.objectStore('attempts').put(a); t.oncomplete = res; };
        }), seeds);
        await page.goto(`${base}/hand.html#/catalogue`);
        await page.waitForFunction(() => window.__hand.catalogue().report && document.querySelectorAll('.hd-cat-card').length, null, { timeout: 120000 });
        await page.waitForTimeout(150);
        const got = await page.evaluate(() => ({
          status: document.getElementById('catStatus').textContent,
          cards: [...document.querySelectorAll('.hd-cat-card')].map((c) => {
            const cv = c.querySelector('canvas');
            let inked = 0;
            if (cv) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) inked++; }
            const e = window.__hand.catalogue().report.catalogue.letters.find((x) => x.ch === c.dataset.letter);
            return { ch: c.dataset.letter, canvas: !!cv, inked, text: c.textContent, head: (c.querySelector('p') || {}).textContent || '', n: e ? e.n : null, days: e ? e.days : null };
          }),
          rows: [...document.querySelectorAll('#catRank tr')].length,
          text: window.__hand.catalogue().text,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        const tag = vp.width < 500 ? ' (390 px)' : '';
        if (!tag) {
          const node = CAT.reportText(CAT.fullReport({ attempts: seeds }), { generatedAt: (got.text.match(/, (\d{4}-\d\d-\d\d)$/m) || [])[1] });
          check('P32 the page lists the records, days and letters it read', /9 records over 3 days · 120 letters read · 5 distinct/.test(got.status), got.status);
          check('P32 one card per letter (h m n v y), each with its overlay drawn', got.cards.map((c) => c.ch).sort().join('') === 'hmnvy' && got.cards.every((c) => c.canvas && c.inked > 50), got.cards.map((c) => `${c.ch}:${c.inked}`).join(' '));
          check('P32 every card opens with its own n and days (the report\'s), and carries its form verdict and readiness', got.cards.every((c) => c.head.startsWith(`n ${c.n} `) && c.head.includes(` ${c.days} day`) && /forms:/.test(c.text) && /(provisional|meets its bar)/.test(c.text)), got.cards.map((c) => c.head.slice(0, 24)).join(' | '));
          check('P32 y reads as two forms predicted by context, said on its card', /2 forms of .* predicted by/.test(got.cards.find((c) => c.ch === 'y').text));
          check('P32 the ranking table has a row per letter', got.rows === 6, String(got.rows));
          check('P32 the copied report is the Node tool\'s report on the same data, word for word', got.text === node, got.text.split('\n').find((l, i) => l !== node.split('\n')[i]) || '');
        }
        check(`P32 nothing scrolls sideways${tag}`, got.overflow <= 0, String(got.overflow));
        check(`P32 no page errors${tag}`, errors.length === 0, errors.join(' | '));
      } });
    }
  }

  if (want('P33')) {
    // the target hand: capture a variant by hand, then the chooser on seeded variants
    const surf = { ...surfaceFor(3, 21), pxPerMm: 5.2 };
    let t0 = new Date(2026, 11, 10, 9).getTime();
    const seed = (promptId, set, text, opts, extra = {}) => ({ id: `p33-${promptId}-${t0}`, promptId, set, text, repsAsked: 6, createdAt: (t0 += 3600e3),
      surface: { ...surf, cssWidth: 900, cssHeight: 700 }, strokes: write(text, 6, surf, { slantMean: 20, perRow: 6, shapeSd: 0.01, ...opts }).map((st) => ({ pointerType: 'pen', samples: st.samples })), ...extra });
    const seeds = [...'nmhlocuevadbit'].map((ch, i) => seed(`lower-${ch.codePointAt(0).toString(16)}`, 'lower', ch, { seed: 80 + i }));
    // n in her words: joined, two words, and one whose ink is not the word it is called (flagged)
    const joined = (w, ink, sd) => ({ ...seed(`word-${w}`, 'word', w, {}), repsAsked: 4, strokes: writeJoined(ink, 4, { ...surfaceFor(4, 21) }, { perRow: 1, slantMean: 20, shapeSd: 0.02, wobble: 0.006, seed: sd }).strokes.map((st) => ({ pointerType: 'pen', samples: st.samples })), surface: { ...surfaceFor(4, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 } });
    seeds.push(joined('and', 'and', 95), joined('linen', 'linen', 96), joined('time', 'time', 98), joined('meet', 'meet', 99), joined('ten', 'hand', 97));
    seeds.push(seed('variants-6e-A', 'variants', 'n', { seed: 91 }, { variant: 'A' }), seed('variants-6e-B', 'variants', 'n', { seed: 92, slantMean: 28 }, { variant: 'B' }));
    for (const vp of [{ width: 1180, height: 820 }, { width: 390, height: 844 }]) {
      const tag = vp.width < 500 ? ' (390 px)' : '';
      await browserRun(overrides, { viewport: vp, body: async ({ page, base, cdp, errors }) => {
        if (!tag) {
          // an unfinished isolated form from before Dec 24 is the one way its prompt still opens: labelled, and saved with its form
          const kept = write('a', 6, { ...surfaceFor(3, 20.8) }, { perRow: 3, shapeSd: 0.01, seed: 33 }).map((st) => ({ pointerType: 'pen', pointerId: 1, samples: st.samples }));
          await page.goto(`${base}/hand.html#/`);
          await page.evaluate((strokes) => {
            localStorage.setItem('hand.drafts.v1', JSON.stringify({ '#/variants/variants-61-A': { screenKey: '820x1180@1', lattice: '820x1180@1|landscape', cssW: 1180, cssH: 700, at: 1, strokes } }));
            const st = JSON.parse(localStorage.getItem('hand.settings.v1')); st.variantForms = { a: 2 }; localStorage.setItem('hand.settings.v1', JSON.stringify(st));
          }, kept);
          await page.goto(`${base}/hand.html#/variants/variants-61-A`); await page.reload();
          await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.strokes.length > 0, null, { timeout: 8000 }).catch(() => {});
          const head = await page.evaluate(() => ({ glyph: document.getElementById('drillGlyph').textContent, ask: document.getElementById('drillAsk').textContent, bar: document.querySelector('.hd-prompt').textContent }));
          check('P33 the prompt says "lowercase a — form 1 of 2" and shows the letter alone: no capital beside it, no form called by a letter',
            head.glyph === 'a' && /^write lowercase a — form 1 of 2 × 6/.test(head.ask) && !/\bA\b/.test(head.bar) && !/variant/i.test(head.bar), JSON.stringify(head));
          await page.click('#btnScore', { timeout: 4000 }).catch(() => {});
          await page.waitForFunction(() => location.hash === '#/capture', null, { timeout: 8000 }).catch(() => {});
          const sp = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('em-hand'); r.onsuccess = () => { r.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (e) => res(e.target.result.map((x) => ({ promptId: x.promptId, set: x.set, variant: x.variant }))); }; }));
          check('P33 the draft is saved with its form, not lost', sp.length === 1 && sp[0].promptId === 'variants-61-A' && sp[0].set === 'variants' && sp[0].variant === 'A', JSON.stringify(sp));
          await page.evaluate(() => { location.hash = '#/variants/variants-61-A'; });
          await page.waitForFunction(() => location.hash === '#/variants', null, { timeout: 5000 }).catch(() => {});
          check('P33 with nothing unfinished, an isolated form cannot be asked for: its address leads to the reference', (await page.evaluate(() => location.hash)) === '#/variants');
          await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('em-hand'); r.onsuccess = () => { const t = r.result.transaction('specimens', 'readwrite'); t.objectStore('specimens').clear(); t.oncomplete = res; }; }));
        } else await page.goto(`${base}/hand.html#/`);
        await page.waitForFunction(() => window.__hand);
        await page.evaluate((items) => new Promise((res) => {
          const r = indexedDB.open('em-hand');
          r.onsuccess = () => { const t = r.result.transaction('specimens', 'readwrite'); for (const x of items) t.objectStore('specimens').put(x); t.oncomplete = res; };
        }), seeds);
        await page.goto(`${base}/hand.html#/choose/n`);
        await page.reload();   // the specimens were put in the store behind the page's back
        await page.waitForFunction(() => document.querySelectorAll('.hd-choose-card').length >= 2, null, { timeout: 60000 });
        await page.waitForTimeout(150);
        const got = await page.evaluate(() => ({
          cards: [...document.querySelectorAll('.hd-choose-card')].map((c) => ({ v: c.dataset.form, title: c.querySelector('h3').textContent, words: [...c.querySelectorAll('canvas[data-word]')].map((cv) => cv.dataset.word), inked: [...c.querySelectorAll('canvas')].map((cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) k++; return k; }), text: c.textContent, checked: c.querySelector('input[name="pick"]').checked })),
          system: document.getElementById('chooseSystem').textContent,
          coverage: document.getElementById('chooseCoverage').textContent, below: (document.getElementById('chooseWords') || {}).textContent || '',
          accent: [...document.querySelectorAll('canvas[data-word]')].map((cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let a = 0, g = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60) { if (d[i + 1] - d[i] > 40) a++; else g++; } return [a, g]; }),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        if (!tag) {
          check('P33 the chooser shows lowercase n\'s two forms side by side, named "lowercase n — form 1 of 2" and "… 2 of 2", each with her isolated ink and the regularised median drawn',
            got.cards.map((c) => c.title).join('|') === 'lowercase n — form 1 of 2|lowercase n — form 2 of 2' && got.cards.every((c) => c.inked.length >= 2 && c.inked.every((k) => k > 50)), JSON.stringify(got.cards.map((c) => [c.title, c.inked])));
          const inWords = got.cards.flatMap((c) => c.words);
          check('P33 beside the isolated median, the words each form came from, with that letter picked out in the accent and the rest of the word in ink; the misread word is not among them but is said to be flagged',
            inWords.includes('and') && inWords.includes('linen') && !inWords.includes('ten') && got.accent.length === inWords.length && got.accent.every(([a, g]) => a > 40 && g > a) && /flagged as ambiguous and not shown/.test(got.below), JSON.stringify({ inWords, accent: got.accent.slice(0, 3), below: got.below }));
          check('P33 nothing on the chooser calls a form by a letter', !/variant/i.test(got.cards.map((c) => c.text).join(' ') + got.system + got.coverage) && !/form [A-C]\b/.test(got.cards.map((c) => c.text).join(' ')));
          check('P33 each card carries the five measured criteria and its rank; the system line names her medians', got.cards.every((c) => /rank \d of 2/.test(c.text) && /1 system fit/.test(c.text) && /2 distinguishability/.test(c.text) && /3 repeatability/.test(c.text) && /4 join/.test(c.text) && /5 economy/.test(c.text)) && /Your system, from \d+ letters of natural writing/.test(got.system), got.system);
          check('P33 nothing is preselected: no form picked until she picks', got.cards.every((c) => !c.checked));
          check('P33 the coverage report says how many letters were cut from her words and how many are flagged, and what the isolated reference holds', /\d+ letters cut out of your words; \d+ \([\d.]+%\) flagged/.test(got.coverage) && /On their own/.test(got.coverage) && /Fewest in your words/.test(got.coverage), got.coverage.slice(0, 200));
          await page.click('.hd-choose-card[data-form="2"] input[name="pick"]');
          await page.waitForFunction(() => __hand.settings().targetPicks && __hand.settings().targetPicks.n);
          const spec = await page.evaluate(async () => JSON.parse(await __hand.specText()));
          const entry = spec.letters.find((e) => e.letter === 'n');
          check('P33 a pick lands in settings and in the downloaded spec (n, form 2, its date and regularised parameters, revision 1)',
            entry && entry.form === 2 && !('variant' in entry) && /^\d{4}-\d\d-\d\d$/.test(entry.date) && entry.params && Array.isArray(entry.median) && spec.revision === 1 && spec.format === 'em-hand-target', JSON.stringify({ revision: spec.revision, entry: entry && { v: entry.form, d: entry.date } }));
        }
        check(`P33 nothing scrolls sideways${tag}`, got.overflow <= 0, String(got.overflow));
        check(`P33 no page errors${tag}`, errors.length === 0, errors.join(' | '));
      } });
    }
  }

  if (want('P34')) {
    /* Navigation (docs/hand-navigation.md), on the Duo's two layouts: the inner screen sideways and the outer
       screen upright. Every route reachable from home by visible links (no typed URL); home's first screen is
       the practice block with its start button; every route's up link chain reaches home; the in-app back and
       the browser back agree (no growth, no return to the page left); a review's browser back skips the emptied
       drill; the chooser says where it stands and resumes at the next undecided letter. */
    const ROUTE_HEADS = ['lessons', 'lesson', 'drill', 'page', 'capture', 'capture/<id>', 'variants', 'choose', 'picks', 'progress', 'catalogue', 'calibrate', 'fold', 'settings', 'settings/data', 'diag'];
    const headOf = (h) => { const [a, b] = (h || '#/').slice(2).split('/'); if (!a) return 'home'; if ((a === 'capture' || a === 'variants') && b) return `${a}/<id>`; if (a === 'settings' && b === 'data') return 'settings/data'; return a; };
    for (const [tag, vp, dsf] of [['inner, sideways', { width: 890, height: 626 }, 1], ['outer, upright', { width: 466, height: 678 }, 3]]) {
      await browserRun(overrides, { touch: true, viewport: vp, body: async ({ page, base, cdp, errors }) => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: true, width: vp.width, height: vp.height, deviceScaleFactor: dsf, screenWidth: vp.width, screenHeight: vp.height });
        // a tap or click on something a mutant removed must fail a check, never abort the run
        const tap = (sel) => page.tap(sel, { timeout: 4000 }).catch(() => {});
        const click = (sel) => page.click(sel, { timeout: 4000 }).catch(() => {});
        const links = () => page.evaluate(() => [...document.querySelectorAll('.hd-view:not([hidden]) a[href^="#/"]')]
          .filter((a) => { const r = a.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(a).visibility !== 'hidden'; }).map((a) => a.getAttribute('href')));
        await page.goto(`${base}/hand.html`);
        await page.waitForFunction(() => window.__hand && document.getElementById('menuCapture').textContent.length > 0, null, { timeout: 8000 }).catch(() => {});
        // home's first screen
        const first = await page.evaluate(() => {
          const r = (id) => document.getElementById(id).getBoundingClientRect();
          const prac = r('practice'), start = r('startWriting');
          return { pracTop: prac.top, startBottom: start.bottom, startH: start.height, vh: innerHeight, start: document.getElementById('startWriting').getAttribute('href'), today: document.getElementById('todayLine').textContent, streak: document.getElementById('streakLine').textContent,
            groups: [...document.querySelectorAll('#homeMenu .hd-menu-h')].map((h) => h.textContent) };
        });
        check(`P34 home's first screen is today's practice: the next drill, the streak against the target, and the start button whole on screen and 44 px or taller (${tag})`,
          first.startBottom <= first.vh && first.startH >= 44 && /^#\/drill\//.test(first.start) && /next, /.test(first.today) && /today \d+ of \d+/.test(first.streak), JSON.stringify(first));
        check(`P34 below it, the rest in four labelled groups: practice, review, decisions, technical (${tag})`, first.groups.join() === 'practice,review,decisions,technical', first.groups.join());
        // every route reachable by visible links from home (no typed URL)
        const seen = new Set(['home']), queue = [['#/', 0]], visited = new Set(['#/']);
        while (queue.length) {
          const [h, d] = queue.shift();
          if (d > 3) continue;
          await page.evaluate((x) => { location.hash = x; }, h);
          await page.waitForTimeout(h.startsWith('#/catalogue') || h.startsWith('#/choose') ? 600 : 150);
          for (const l of await links()) {
            seen.add(headOf(l));
            if (!visited.has(l) && !/^#\/(drill|capture\/|variants\/|review)/.test(l) && visited.size < 40) { visited.add(l); queue.push([l, d + 1]); }
          }
        }
        const missing = ROUTE_HEADS.filter((r) => !seen.has(r));
        check(`P34 every route is reachable from home by visible links, no typed URL (${tag})`, missing.length === 0, missing.length ? `not reached: ${missing.join(', ')}` : [...seen].join(', '));
        // up from every route reaches home, one visible up link at a time
        const chains = [];
        for (const start of ['#/lessons', '#/lesson/L2', '#/drill/L2/n', '#/capture', '#/capture/word-and', '#/capture/lower-61', '#/cuts', '#/variants', '#/choose', '#/picks', '#/page', '#/page/none', '#/progress', '#/catalogue', '#/calibrate', '#/fold', '#/settings', '#/settings/data', '#/diag']) {
          await page.goto(`${base}/hand.html${start}`);
          await page.waitForTimeout(250);
          const chain = [start];
          for (let k = 0; k < 5; k++) {
            const h = await page.evaluate(() => location.hash || '#/');
            if (h === '#/') break;
            const up = await page.evaluate(() => { const a = document.querySelector('.hd-view:not([hidden]) a[data-up]'); if (!a) return null; const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), h: r.height, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
            if (!up) { chain.push('NO UP LINK'); break; }
            if (up.h < 40) chain.push(`(up link ${Math.round(up.h)} px tall)`);
            await tap(`.hd-view:not([hidden]) a[data-up]`);
            await page.waitForTimeout(200);
            chain.push(await page.evaluate(() => location.hash || '#/'));
          }
          chains.push(chain);
        }
        const bad = chains.filter((c) => c[c.length - 1] !== '#/' || c.some((x) => /^\(|NO UP/.test(x)) || c.length > 5);
        check(`P34 from every route, the up link (40 px or taller) leads home in at most four steps (${tag})`, bad.length === 0, (bad.length ? bad : chains.slice(0, 4)).map((c) => c.join(' → ')).join(' | '));
        // the in-app back and the browser back agree
        await page.goto(`${base}/hand.html#/`);
        await page.waitForTimeout(200);
        const len0 = await page.evaluate(() => history.length);
        await tap('#homeMenu a[href="#/choose"]'); await page.waitForTimeout(400);
        await tap('.hd-view:not([hidden]) a[data-up]'); await page.waitForTimeout(250);
        const afterUp = await page.evaluate(() => ({ h: location.hash || '#/', len: history.length }));
        await page.goBack().catch(() => {}); await page.waitForTimeout(250);
        const afterBack = await page.evaluate(() => location.hash || '#/');
        check(`P34 home → chooser → its up link goes back (history does not grow), and browser back from home does not return to the chooser (${tag})`,
          afterUp.h === '#/' && afterUp.len === len0 + 1 && afterBack !== '#/choose', JSON.stringify({ len0, afterUp, afterBack }));
        // a review's browser back skips the emptied drill
        await page.goto(`${base}/hand.html#/`);
        await page.waitForTimeout(200);
        await tap('#homeMenu a[href="#/lessons"]'); await page.waitForTimeout(200);
        await tap('a[href="#/lesson/L1"]'); await page.waitForTimeout(200);
        await tap('#drillList a[href="#/drill/L1/l"]');
        await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0 && location.hash === '#/drill/L1/l', null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(150);
        await writeFixture(page, cdp, 'l', 6, { perRow: 6, seed: 34 });
        await page.waitForFunction(() => !document.getElementById('btnScore').disabled, null, { timeout: 5000 }).catch(() => {});
        await click('#btnScore');
        await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result, null, { timeout: 15000 }).catch(() => {});
        const atReview = await page.evaluate(() => location.hash);
        await page.goBack().catch(() => {}); await page.waitForTimeout(300);
        const fromReview = await page.evaluate(() => location.hash || '#/');
        await page.goForward().catch(() => {}); await page.waitForTimeout(300);
        await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().rendered, null, { timeout: 8000 }).catch(() => {});
        await tap('#fbBack'); await page.waitForTimeout(300);
        const upFromReview = await page.evaluate(() => location.hash || '#/');
        await page.goBack().catch(() => {}); await page.waitForTimeout(300);
        const backFromLesson = await page.evaluate(() => location.hash || '#/');
        check(`P34 scoring REPLACES the drill: browser back from the review goes to the lesson, not to the emptied surface; the review's up link goes to the lesson, and browser back from there to the lessons (${tag})`,
          /^#\/review\//.test(atReview) && fromReview === '#/lesson/L1' && upFromReview === '#/lesson/L1' && backFromLesson === '#/lessons', JSON.stringify({ atReview, fromReview, upFromReview, backFromLesson }));
        // the chooser as a resumable task: three picks seeded, variants for d and e
        const surf = { ...surfaceFor(3, 21), pxPerMm: 5.2 };
        let t0 = new Date(2026, 11, 12, 9).getTime();
        const seed = (ch, v, sd) => ({ id: `p34-${ch}${v}`, promptId: `variants-${ch.codePointAt(0).toString(16)}-${v}`, set: 'variants', text: ch, variant: v, repsAsked: 6, createdAt: (t0 += 3600e3),
          surface: { ...surf, cssWidth: 900, cssHeight: 700 }, strokes: write(ch, 6, surf, { perRow: 6, shapeSd: 0.01, seed: sd }).map((st) => ({ pointerType: 'pen', samples: st.samples })) });
        await page.evaluate((items) => new Promise((res) => {
          const r = indexedDB.open('em-hand');
          r.onsuccess = () => { const t = r.result.transaction('specimens', 'readwrite'); for (const x of items) t.objectStore('specimens').put(x); t.oncomplete = res; };
        }), ['linen', 'time', 'twill', 'little', 'minimum'].map((w, k) => asWord({ ...surfaceFor(4, 21) }, w, writeJoined(w, 4, surfaceFor(4, 21), { ...REAL, perRow: 1, seed: 11 + k }), { createdAt: t0 + k })).concat([seed('d', 'A', 341)]));
        await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('hand.settings.v1') || '{}'); const one = (letter) => ({ letter, form: 1, source: 'one', date: '2026-12-12', params: {}, median: null, glyph: 'x', word: 'x', ink: [[[0, 0], [0.4, 0.8]]] }); s.targetPicks = { a: one('a'), b: one('b'), c: one('c') }; localStorage.setItem('hand.settings.v1', JSON.stringify(s)); });
        await page.goto(`${base}/hand.html#/`);
        await page.reload();
        await page.waitForFunction(() => /[1-9]\d* open to choose/.test(document.getElementById('menuChoose').textContent), null, { timeout: 60000 }).catch(() => {});
        const homeChoose = await page.evaluate(() => ({ line: document.getElementById('menuChoose').textContent, next: [...document.querySelectorAll('#menuChooseNextRow a')].map((a) => [a.getAttribute('href'), a.textContent]) }));
        await tap('#menuChooseNextRow a[data-next-letter]');
        await page.waitForFunction(() => document.querySelectorAll('.hd-choose-card').length >= 1 && /lowercase decided/.test(document.getElementById('chooseProgress').textContent), null, { timeout: 60000 }).catch(() => {});
        const atChoose = await page.evaluate(() => ({ h: location.hash, line: document.getElementById('chooseProgress').textContent, letter: document.getElementById('chooseLetter').value }));
        await click('.hd-choose-card input[name="pick"]');
        await page.waitForFunction(() => /1 of them chosen only as a group/.test(document.getElementById('chooseProgress').textContent), null, { timeout: 30000 }).catch(() => {});
        const asGroup = await page.evaluate(() => ({ source: (__hand.settings().targetPicks.i || {}).source, line: document.getElementById('chooseProgress').textContent, option: document.querySelector('#chooseLetter option[value="i"]').textContent, fam: document.querySelector('#chooseFamily [data-family="i"] span').textContent }));
        check(`P34 i chosen as a group stays open: still 3 of 26, said to be only a group, in the list and beside its family too (${tag})`,
          asGroup.source === 'words' && /^3 of 26 lowercase decided/.test(asGroup.line) && /chosen as a group, open/.test(asGroup.option) && asGroup.fam === 'i a group', JSON.stringify(asGroup));
        await page.waitForFunction(() => document.querySelector('#idealGrid button') && /looked at/.test(document.getElementById('idealSay').textContent), null, { timeout: 60000 }).catch(() => {});
        await click('#idealGrid li:first-child button'); await click('#idealTake');
        await page.waitForFunction(() => __hand.settings().targetPicks && __hand.settings().targetPicks.i && /4 of 26/.test(document.getElementById('chooseProgress').textContent), null, { timeout: 30000 }).catch(() => {});
        const afterPick = await page.evaluate(() => ({ line: document.getElementById('chooseProgress').textContent, next: document.querySelector('#chooseProgress a[data-next-letter]') && document.querySelector('#chooseProgress a[data-next-letter]').getAttribute('href') }));
        await page.goto(`${base}/hand.html#/choose`);
        // the last view's cards are still there for a moment (same document): wait for the letter, and read whatever it is
        await page.waitForFunction(() => document.querySelectorAll('.hd-choose-card').length >= 1 && document.getElementById('chooseLetter').value === 'l', null, { timeout: 60000 }).catch(() => {});
        const resumed = await page.evaluate(() => document.getElementById('chooseLetter').value);
        check(`P34 home says where the chooser stands ("3 of 26 lowercase decided · 0 of 26 capitals") with the next letter that is ready, i, one tap away (${tag})`,
          /^3 of 26 lowercase decided · 0 of 26 capitals/.test(homeChoose.line) && homeChoose.next.length === 1 && homeChoose.next[0][0] === '#/choose/i', JSON.stringify(homeChoose));
        check(`P34 the chooser opens on i with the same line at its top; one i taken moves it to 4 of 26 and the next by stroke, l, one tap away; opened bare, it resumes at l (${tag})`,
          atChoose.h === '#/choose/i' && atChoose.letter === 'i' && /^3 of 26 lowercase decided/.test(atChoose.line) && /^4 of 26 lowercase decided/.test(afterPick.line) && afterPick.next === '#/choose/l' && resumed === 'l', JSON.stringify({ atChoose, afterPick, resumed }));
        check(`P34 no page errors (${tag})`, errors.length === 0, errors.join(' | '));
      } });
    }
  }

  if (want('P20')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      const sign = async (limitS) => {
        await page.goto(`${base}/hand.html#/drill/L9/sig`);
        await page.waitForFunction(() => window.__hand);
        await page.evaluate((v) => __hand.setSettings({ signatureLimitMs: v * 1000 }), limitS);
        await page.reload();
        await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
        await page.waitForTimeout(100);
        const ask = await page.textContent('#drillAsk');
        const [ox, oy] = await surfaceOrigin(page);
        const g = await geometry(page);
        const strokes = write('signature', 4, { xh: g.xh, baselines: g.baselines, left: 24 }, { perRow: 2, ...DRILL_OPTS['L9/sig'] });
        for (const st of strokes) await penStroke(cdp, st.samples.map((q) => [ox + q[0], oy + q[1]]));
        const total = strokes.reduce((n, st) => n + st.samples.length, 0);
        await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
        const red = await page.evaluate(() => __inkLog);
        await page.click('#btnScore');
        await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
        await page.waitForTimeout(150);
        return { ask, ink: red.moveTo === strokes.length && red.moveTo + red.lineTo === total && red.curves === 0, fb: await page.evaluate(() => ({
          headline: __hand.feedback().result.headline, units: __hand.feedback().result.units.length,
          bars: [...document.querySelectorAll('#fbBars .hd-bar-label')].map((x) => x.textContent),
          notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent) })) };
      };
      const ok = await sign(30);
      check('P20 the ask names the time limit', /each within 30\.0 s/.test(ok.ask), ok.ask);
      check('P20 the signature\'s ink is raw (vertices === samples, one moveTo a stroke, no curve)', ok.ink);
      check('P20 four signatures scored on shape and duration only (no slant, x-height, baseline or spacing bar)', ok.fb.units === 4 && ok.fb.bars.join() === 'shape,duration' && Number.isFinite(ok.fb.headline), JSON.stringify(ok.fb));
      const slow = await sign(0.05);
      check('P20 under a 0.05 s limit none count: no score, and the note says so', slow.fb.headline === null && slow.fb.notes.some((x) => /^4 of 4 took longer than 0\.1 s/.test(x) || /took longer than .* and do not count/.test(x)), JSON.stringify(slow.fb));
      check('P20 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P26')) {
    await browserRun(overrides, { body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/variants`);
      await page.waitForFunction(() => window.__hand && document.getElementById('varSets').children.length > 0);
      const surf = surfaceFor(3, 21);
      const sp = (promptId, text, seed) => ({ id: `p26-${promptId}`, promptId, set: 'pairs', text, repsAsked: 6, createdAt: seed,
        surface: { xh: surf.xh, baselines: surf.baselines, pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 },
        strokes: write(text, 6, surf, { perRow: 3, fit: 0.3, wobble: 0.009, shapeSd: 0.03, seed }).map((st) => ({ pointerType: 'pen', samples: st.samples })) });
      const list = [sp('pairs-rn', 'rn', 3), sp('pairs-m', 'm', 5)];
      await page.evaluate((items) => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const t = r.result.transaction('specimens', 'readwrite'); for (const x of items) t.objectStore('specimens').put(x); t.oncomplete = res; };
      }), list);
      await page.reload();
      // the panel's heading is drawn whatever it holds: wait on it, then read the pairs (report, never throw)
      await page.waitForFunction(() => document.querySelector('#capPairs h2') && document.getElementById('varSets').children.length > 0);
      const info = await page.evaluate(() => {
        const at = (k) => document.querySelector(`#capPairs [data-pair="${k}"]`);
        return { sets: [...document.querySelectorAll('#varSets tr[data-set]')].map((h) => h.textContent), links: document.querySelectorAll('.hd-view:not([hidden]) a[href*="/capture/"], .hd-view:not([hidden]) a[href*="/variants/"]').length,
          rnm: at('rn-m') && at('rn-m').dataset.state, rnmText: at('rn-m') ? at('rn-m').textContent : 'no rn-m line', cld: at('cl-d') ? at('cl-d').textContent : 'no cl-d line' };
      });
      check('P26 the reference lists what was captured before words (lowercase, capitals, joins, pairs, endings, capital into lowercase) with its counts, and asks for none of it again',
        ['Lowercase', 'Capitals', 'Join contexts', 'Word endings', 'Capital into lowercase'].every((t) => info.sets.some((x) => x.startsWith(t))) && info.sets.some((x) => x === 'Confusable pairs2') && info.links === 0, info.sets.join(' | '));
      check('P26 the confusable pairs are read from the stored specimens: rn/m distinct, cl/d said to be unread',
        info.rnm === 'distinct' && /rn vs m: distinct/.test(info.rnmText) && /cl vs d: not read — cl and d were never captured alone/.test(info.cld), `${info.rnmText} | ${info.cld}`);
      check('P26 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P25')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      const origin = new URL(base).origin, away = [];
      await page.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
        away.push(u); return route.abort();
      });
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      const fonts = await page.evaluate(async () => {
        const out = {};
        for (const f of ['500 20px Fraunces', '300 20px Fraunces', '400 13px "IBM Plex Mono"', '500 13px "IBM Plex Mono"']) {
          const faces = await document.fonts.load(f, 'Hand');
          out[f] = faces.length && faces.every((x) => x.status === 'loaded');
        }
        out.sheets = [...document.styleSheets].map((s) => s.href || '').filter(Boolean);
        return out;
      });
      const [ox, oy] = await surfaceOrigin(page);
      const g = await geometry(page);
      const strokes = write('l', 8, { xh: g.xh, baselines: g.baselines, left: 24 }, { perRow: 8 });
      for (const st of strokes) await penStroke(cdp, st.samples.map((q) => [ox + q[0], oy + q[1]]));
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      const stored = await page.evaluate(() => __hand.feedback().attempt && __hand.feedback().attempt.id);
      check('P25 both typefaces load from the repository, not a font service',
        Object.entries(fonts).filter(([k]) => k !== 'sheets').every(([, v]) => v === true) && fonts.sheets.every((h) => h.startsWith(origin)), JSON.stringify(fonts));
      check('P25 offline: a drill scores and saves, and not one request left the origin', !!stored && away.length === 0, away.join(' | ') || 'none');
      check('P25 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P27')) {
    await browserRun(overrides, { body: async ({ page, base, errors }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${base}/hand.html`);
      await page.waitForFunction(() => window.__hand);
      const V = await page.evaluate(() => __hand.SCORING_VERSION);
      const DAY = 86400000, now = Date.now();
      const list = Array.from({ length: 8 }, (_, w) => ({ id: `p27-${w}`, drillKey: 'L1/l', lessonId: 'L1', drillId: 'l', text: 'l', kind: 'letter', createdAt: now - (7 - w) * 7 * DAY,
        scoringVersion: V, surface: { xh: 30, baselines: [80] }, strokes: [], scores: { headline: 50 + w, units: 8, metrics: { shape: { score: 50 + w, value: 0.1 } } } }));
      await page.goto(`${base}/hand.html`);
      await page.waitForFunction(() => window.__hand);
      await page.evaluate((items) => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const x of items) t.objectStore('attempts').put(x); t.oncomplete = res; };
      }), list);
      await page.goto(`${base}/hand.html#/progress`);
      await page.reload();
      await page.waitForFunction(() => document.querySelectorAll('#progCharts svg').length > 0);
      const charts = await page.evaluate(() => [...document.querySelectorAll('#progMeasures svg, #progCharts svg')].map((svg) => {
        const vb = svg.viewBox.baseVal.width, shown = svg.getBoundingClientRect().width;
        const tick = svg.querySelector('.hd-chart-tick');
        return { vb, shown, px: tick ? tick.getBoundingClientRect().height : 0, host: document.getElementById('progCharts').clientWidth };
      }));
      check('P27 on a phone every chart is drawn at scale 1, as wide as its column (labels at their own size, not shrunk)',
        charts.length >= 3 && charts.every((c) => Math.abs(c.shown - c.vb) < 1 && c.vb <= c.host && c.vb >= c.host - 1 && c.px >= 9), JSON.stringify(charts[0]));
      await page.goto(`${base}/hand.html#/lessons`);
      await page.waitForFunction(() => document.querySelectorAll('.hd-item-title').length > 3);
      const rows = await page.evaluate(() => [...document.querySelectorAll('.hd-lessons .hd-item')].map((a) => ({
        row: a.getBoundingClientRect().width, title: a.querySelector('.hd-item-title').getBoundingClientRect().width,
        lines: Math.round(a.querySelector('.hd-item-title').getBoundingClientRect().height / parseFloat(getComputedStyle(a.querySelector('.hd-item-title')).lineHeight || 24)) })));
      check('P27 on a phone a lesson title keeps the row\'s width (no title squeezed into a narrow column)',
        rows.length >= 8 && rows.every((r) => r.title >= 0.6 * r.row), rows.map((r) => `${Math.round(r.title)}/${Math.round(r.row)}`).join(' '));
      check('P27 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P24')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L9/sig`);
      await page.waitForFunction(() => window.__hand);
      const fresh = await page.evaluate(() => __hand.settings().signatureLimitMs);
      // the page records the pen's REAL event times, so a slow signature is made by pausing
      // between its strokes (pauseMs before each stroke after the first, by repetition)
      const per = MODELS.sig.length;
      const sign = async (n, pauses) => {
        await page.goto(`${base}/hand.html#/drill/L9/sig`);
        await page.reload();
        await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
        await page.waitForTimeout(100);
        const ask = await page.textContent('#drillAsk');
        const [ox, oy] = await surfaceOrigin(page);
        const g = await geometry(page);
        const strokes = write('signature', n, { xh: g.xh, baselines: g.baselines, left: 24 }, { perRow: 3, ...DRILL_OPTS['L9/sig'] });
        for (let i = 0; i < strokes.length; i++) {
          const pause = pauses[Math.floor(i / per)];
          if (pause && i % per) await page.waitForTimeout(pause);
          await penStroke(cdp, strokes[i].samples.map((q) => [ox + q[0], oy + q[1]]));
        }
        await page.click('#btnScore');
        await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result && __hand.feedback().rendered === __hand.feedback().attempt.id);
        return { ask, fb: await page.evaluate(() => ({ attempt: __hand.feedback().attempt, durations: __hand.feedback().result.durations, units: __hand.feedback().result.units.length,
          over: __hand.feedback().result.over, notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent) })),
          limit: await page.evaluate(() => __hand.settings().signatureLimitMs) };
      };
      // ten at two speeds (five paused 1 s between strokes): the median sits between them
      const c = await sign(10, { 5: 1000, 6: 1000, 7: 1000, 8: 1000, 9: 1000 });
      const sorted = c.fb.durations.slice().sort((a, b) => a - b);
      const med = (sorted[4] + sorted[5]) / 2;
      check('P24 a fresh profile has no limit and the first session asks for ten signatures with no time limit',
        fresh == null && /calibrating: sign 10 times at your natural speed/.test(c.ask) && /no time limit/.test(c.ask), `${fresh} | ${c.ask}`);
      check('P24 the calibration attempt counts all ten (no limit), is marked, and sets the limit at their median',
        c.fb.units === 10 && c.fb.over === 0 && c.fb.attempt.calibration === true && !('timeLimitMs' in c.fb.attempt) && c.limit === med && c.fb.attempt.calibratedLimitMs === med,
        `${c.fb.units} units, limit ${c.limit} vs median ${med}`);
      check('P24 the feedback says what was set', c.fb.notes.some((x) => new RegExp(`Your limit is now ${(med / 1000).toFixed(1)} s, the median of these 10`).test(x)), c.fb.notes.join(' | '));
      // the second session is held to it: three of eight paused 2 s between strokes, five at the calibration's own pace
      const h = await sign(8, { 1: 2000, 4: 2000, 6: 2000 });
      check('P24 the next session asks within the calibrated limit and is held to it',
        new RegExp(`each within ${(med / 1000).toFixed(1)} s`).test(h.ask) && h.fb.attempt.timeLimitMs === med && !h.fb.attempt.calibration &&
        h.fb.over === 3 && h.fb.units === 5 && [1, 4, 6].every((i) => h.fb.durations[i] > med + 500) && h.fb.durations.filter((d, i) => ![1, 4, 6].includes(i)).every((d) => d < med - 500),
        `${h.ask} | over ${h.fb.over} (durations ${h.fb.durations.map((d) => Math.round(d)).join(', ')}), ${h.fb.units} counted`);
      await page.goto(`${base}/hand.html#/settings`);
      await page.waitForFunction(() => document.getElementById('setSigLimitOut').textContent.length > 0);   // drawn either way: report, never throw
      const shown = await page.textContent('#setSigLimitOut');
      await page.evaluate(() => document.getElementById('setSigRecal').click());   // hidden when no limit is set: never a timeout
      const after = await page.evaluate(() => __hand.settings().signatureLimitMs);
      await page.goto(`${base}/hand.html#/drill/L9/sig`);
      await page.waitForFunction(() => window.__hand && __hand.surface);
      const ask2 = await page.textContent('#drillAsk');
      check('P24 settings shows the limit, and "calibrate again" clears it so the next session calibrates',
        new RegExp(`${(med / 1000).toFixed(1)} s`).test(shown) && after == null && /calibrating: sign 10/.test(ask2), `${shown} | ${after} | ${ask2}`);
      check('P24 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P19')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      const drill = async (id, noise, seed, text = 'w', models = modelsFor('L6', id)) => {
        await page.goto(`${base}/hand.html#/drill/L6/${id}`);
        await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
        await page.waitForTimeout(100);
        const [ox, oy] = await surfaceOrigin(page);
        const g = await geometry(page);
        const strokes = write(text, 8, { xh: g.xh, baselines: g.baselines, left: 24 }, { perRow: 4, gap: 1.6, models, shapeSd: noise, wobble: noise / 3, seed });
        for (const st of strokes) await penStroke(cdp, st.samples.map((q) => [ox + q[0], oy + q[1]]));
        const total = strokes.reduce((n, st) => n + st.samples.length, 0);
        await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
        const red = await page.evaluate(() => __inkLog);
        await page.click('#btnScore');
        await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result && document.querySelector('#fbNotes .hd-bake'));
        return red.moveTo + red.lineTo === total && red.curves === 0;
      };
      const inkA = await drill('w-sharp', 0.01, 3);
      const inkB = await drill('w-round', 0.05, 5);
      const bake = await page.textContent('#fbNotes .hd-bake');
      check('P19 both candidates\' ink is raw (vertices === samples, no curve)', inkA && inkB);
      check('P19 the candidate\'s feedback carries the ranking (sharp ahead of round, rising untried, not settled)', /^w bake-off so far: sharp .* · round .* · rising not tried — not settled/.test(bake), bake);
      // her current habit: the 3-like & with the bar as two ticks — scored, told, and left out of the bake-off
      const inkT = await drill('amp-3', 0.01, 3, '&', { '&': 'amp3ticks' });
      const tick = await page.evaluate(() => [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent).join(' | '));
      check('P19 an ampersand drawn with two ticks: raw ink, the ticks said, and the bake-off line says it is left out',
        inkT && /in 8 it is two ticks/.test(tick) && /Left out \(bar not through the body\): opening left 1/.test(tick), tick);
      // an attempt from another scoring version with a perfect scatter must not be counted
      await page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => {
          const t = r.result.transaction('attempts', 'readwrite');
          t.objectStore('attempts').put({ id: 'old-rise', drillKey: 'L6/w-rise', lessonId: 'L6', drillId: 'w-rise', text: 'w', kind: 'letter', createdAt: 1, scoringVersion: 0,
            surface: { xh: 30, baselines: [80] }, strokes: [], scores: { headline: 100, units: 8, metrics: { shape: { score: 100, value: 0.0001 } } } });
          t.oncomplete = res;
        };
      }));
      await page.goto(`${base}/hand.html#/lesson/L6`);
      await page.reload();
      await page.waitForFunction(() => !document.getElementById('bakeoff').hidden && /rising/.test(document.getElementById('bakeoff').textContent));
      const panel = await page.textContent('#bakeoff');
      check('P19 the lesson page ranks the candidates by shape scatter, steadier first, and says it is not settled',
        /Lowest shape scatter so far: sharp/.test(panel) && /sharp [\d.]+% \(1 attempt\) · round [\d.]+% \(1 attempt\)/.test(panel) && /not settled until every candidate has 3 attempts/.test(panel), panel);
      check('P19 an attempt from another scoring version is not counted (rising still "not tried")', /rising not tried/.test(panel) && /& — No attempts yet/.test(panel), panel);
      check('P19 the lesson page leaves out the ampersand whose bar did not cross the body, and says so', /& — No attempts yet/.test(panel) && /Left out: opening left 1 attempt\(s\) whose bar did not cross the body/.test(panel), panel);
      check('P19 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P18')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L8/ing`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      check('P18 L8 opens on its -ing drill', (await page.textContent('#drillGlyph')).trim() === '-ing');
      const fx = await writeFixture(page, cdp, '-ing', 6, { slantSd: 2, wobble: 0.008, perRow: 3, fit: 0.3, gap: 1.6 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P18 six "ing", dots included: drawn vertices === stored samples (${total}), no curve call`, red.moveTo === fx.length && red.moveTo + red.lineTo === total && red.curves === 0, `${red.moveTo} + ${red.lineTo}`);
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      await page.waitForTimeout(150);
      const fbv = await page.evaluate(() => ({ units: __hand.feedback().result.units.length, notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent),
        next: document.getElementById('fbNextDrill').getAttribute('href') }));
      check('P18 six words scored and the width note shown', fbv.units === 6 && fbv.notes.some((x) => /^Each ing is .* x-heights wide/.test(x)), JSON.stringify(fbv));
      check('P18 next drill after -ing is -ed; L7\'s last drill leads to L8', fbv.next === '#/drill/L8/ed' &&
        (await page.evaluate(() => { const n = __hand.nextDrill('L7', 'w'); return n && n.lessonId === 'L8' && n.drill.id === 'ing'; })), fbv.next);
      check('P18 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P17')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      const inkOk = [];
      const drillAndScore = async (id, text, opts) => {
        await page.goto(`${base}/hand.html#/drill/L7/${id}`);
        await page.waitForFunction((t) => window.__hand && __hand.surface && __hand.surface.baselines.length > 0 && document.getElementById('drillGlyph').textContent === t, text);
        await page.waitForTimeout(100);
        const fx = await writeFixture(page, cdp, text, 6, { perRow: 3, fit: 0.3, gap: 1.6, ...opts });
        const total = fx.reduce((n, st) => n + st.samples.length, 0);
        await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
        const red = await page.evaluate(() => __inkLog);
        inkOk.push(red.moveTo === fx.length && red.moveTo + red.lineTo === total && red.curves === 0);
        await page.click('#btnScore');
        await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().rendered === location.hash.slice('#/review/'.length) && document.querySelector('#fbNotes .hd-pair'));
        return fx;
      };
      const first = await drillAndScore('rn', 'rn', { wobble: 0.008, shapeSd: 0.02, seed: 3 });
      const lone = await page.textContent('#fbNotes .hd-pair');
      check('P17 an rn with no m yet asks for the m', /Write m too/.test(lone), lone);
      const fx = await drillAndScore('m', 'm', { wobble: 0.008, shapeSd: 0.02, seed: 5 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      const pairM = await page.evaluate(() => ({ text: document.querySelector('#fbNotes .hd-pair').textContent, pair: __hand.feedback().pair }));
      check('P17 m read against the rn: distinct, with the ratio stated', pairM.pair && pairM.pair.distinct && /^m and rn are distinct/.test(pairM.text) && /× the spread/.test(pairM.text), pairM.text);
      check(`P17 both drills' ink is raw: drawn vertices === stored samples, one moveTo a stroke, no curve (${first.length} + ${fx.length} strokes, ${total} samples in the m)`, inkOk.length === 2 && inkOk.every(Boolean), JSON.stringify(inkOk));
      await drillAndScore('rn', 'rn', { wobble: 0.008, shapeSd: 0.02, seed: 7, construction: ['m'] });
      const same = await page.evaluate(() => ({ text: document.querySelector('#fbNotes .hd-pair').textContent, pair: __hand.feedback().pair }));
      check('P17 an rn drill written as m: "rn and m score as the same shape", said plainly', same.pair && !same.pair.distinct && /^rn and m score as the same shape/.test(same.text), same.text);
      check('P17 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P16')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L5/j`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      const fx = await writeFixture(page, cdp, 'j', 8, { slantSd: 2, wobble: 0.008, perRow: 4, gap: 1.6 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P16 eight j, dots included: drawn vertices === stored samples (${total}), no curve call`, red.moveTo === 16 && red.moveTo + red.lineTo === total && red.curves === 0, `${red.moveTo} + ${red.lineTo}`);
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      await page.waitForTimeout(150);
      const fbv = await page.evaluate(() => ({
        units: __hand.feedback().result.units.length,
        bars: [...document.querySelectorAll('#fbBars li')].map((li) => li.textContent),
        notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent),
        next: document.getElementById('fbNextDrill').getAttribute('href'),
      }));
      const bl = fbv.bars.find((b) => /^baseline/.test(b)) || '';
      check('P16 eight j scored; baseline shows n/a with the reason the j hangs', fbv.units === 8 && /n\/a/.test(bl) && /hangs below the line/.test(bl), bl);
      check('P16 the feedback states the descender reach', fbv.notes.some((x) => /descender falls .* x-heights below/.test(x)), fbv.notes.join(' | '));
      check('P16 next drill after j is u; L4\'s last drill leads to L5', fbv.next === '#/drill/L5/u' &&
        (await page.evaluate(() => { const n = __hand.nextDrill('L4', 'word'); return n && n.lessonId === 'L5' && n.drill.id === 's'; })), fbv.next);
      check('P16 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P15')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/drill/L4/x`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      check('P15 L4 opens on its x drill', (await page.textContent('#drillGlyph')).trim() === 'x');
      const fx = await writeFixture(page, cdp, 'x', 8, { slantSd: 2, wobble: 0.008, perRow: 4, gap: 1.6 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P15 eight x, sixteen strokes: drawn vertices === stored samples (${total}), no curve call`, red.moveTo === 16 && red.moveTo + red.lineTo === total && red.curves === 0, `${red.moveTo} + ${red.lineTo}`);
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result);
      await page.waitForTimeout(150);
      const fbv = await page.evaluate(() => {
        const f = __hand.feedback();
        const dg = f.result.diagonals;
        return { units: f.result.units.length, diag: !!dg && !!dg.falling && !!dg.rising && dg.falling.n >= 7 && dg.rising.n >= 7, notes: [...document.querySelectorAll('#fbNotes li')].map((li) => li.textContent),
          next: document.getElementById('fbNextDrill').getAttribute('href') };
      });
      check('P15 eight repetitions scored, both arms read on (nearly) every x despite the pen\'s jitter', fbv.units === 8 && fbv.diag, JSON.stringify(fbv));
      check('P15 the feedback states the diagonals\' angles', fbv.notes.some((x) => /^Diagonals: .*° from vertical/.test(x)), fbv.notes.join(' | '));
      check('P15 next drill after x is y; after L3\'s last drill comes L4\'s warm-up', fbv.next === '#/drill/L4/y' &&
        (await page.evaluate(() => { const n = __hand.nextDrill('L3', 'word'); return n && n.lessonId === 'L4' && n.drill.id === 'warm'; })), fbv.next);
      check('P15 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P28')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      const restated = (strokes) => {   // the rate restated here from the stored timestamps (not hand-device.js)
        const per = strokes.filter((st) => st.samples.length >= 3).map((st) => (1000 * (st.samples.length - 1)) / (st.samples.at(-1)[2] - st.samples[0][2])).filter(Number.isFinite).sort((a, b) => a - b);
        const m = per.length >> 1;
        return per.length % 2 ? per[m] : (per[m - 1] + per[m]) / 2;
      };
      const readDb = () => page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => {
          const out = {};
          const t = r.result.transaction(['attempts', 'specimens']);
          t.objectStore('specimens').getAll().onsuccess = (e) => { out.specimens = e.target.result; };
          t.objectStore('attempts').getAll().onsuccess = (e) => { out.attempts = e.target.result; };
          t.oncomplete = () => res(out);
        };
      }));
      // a pen whose pressure varies, in capture mode
      await page.goto(`${base}/hand.html#/capture/word-ill`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0);
      await page.waitForTimeout(100);
      const [ox, oy] = await surfaceOrigin(page);
      const g = await geometry(page);
      const strokes = write('ill', 4, { xh: g.xh, baselines: g.baselines, left: 24 }, { perRow: 2, wobble: 0.006 });
      for (const st of strokes) await penStroke(cdp, st.samples.map((q) => [ox + q[0], oy + q[1]]), { pressure: (i) => 0.2 + 0.6 * Math.abs(Math.sin(i / 3)) });
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash === '#/capture', null, { timeout: 8000 }).catch(() => {});
      const db = await readDb();
      const sp = db.specimens[0];
      check('P28 a pen whose pressure varies: the capture session is flagged pressureSupported true, with the range it saw',
        !!sp && sp.pressureSupported === true && sp.device && sp.device.pressure && sp.device.pressure.distinct > 2 && sp.device.pressure.max > sp.device.pressure.min, sp && JSON.stringify({ f: sp.pressureSupported, p: sp.device.pressure }));
      const rate = sp ? restated(sp.strokes) : NaN;
      check('P28 the session records the sample rate it measured, the rate restated here from its stored timestamps (to the record\'s 0.1 Hz)',
        !!sp && Number.isFinite(sp.device.sampleRateHz) && Math.abs(sp.device.sampleRateHz - rate) <= 0.05 + 1e-9, sp && `${sp.device.sampleRateHz} vs ${rate}`);
      await page.goto(`${base}/hand.html#/capture`);
      await page.waitForFunction(() => /\d+ specimen/.test(document.getElementById('capStatus').textContent));
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#capExport')]);
      const doc = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
      const rec = doc.specimens && doc.specimens[0];
      check('P28 its export keeps the pressure column, every value as stored',
        !!rec && rec.pressureSupported === true && rec.fields.join() === 'x,y,t,pressure,tiltX,tiltY,twist' && rec.strokes.every((st, i) => JSON.stringify(st.samples) === JSON.stringify(sp.strokes[i].samples)), rec && rec.fields.join());
      // a pen whose pressure never varies, in a drill
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface && location.hash === '#/drill/L1/l');
      await page.waitForTimeout(100);
      await writeFixture(page, cdp, 'l', 8, { perRow: 4, wobble: 0.006 });
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/'), null, { timeout: 8000 }).catch(() => {});
      const db2 = await readDb();
      const a = db2.attempts[0];
      check('P28 a pen whose pressure never varies: the attempt is flagged pressureSupported false (one value seen)',
        !!a && a.pressureSupported === false && a.input.pressureSupported === false && a.input.pressure.distinct === 1, a && JSON.stringify({ f: a.pressureSupported, p: a.input.pressure }));
      check('P28 the attempt records its measured sample rate and coalesced samples per move',
        !!a && Math.abs(a.input.sampleRateHz - restated(a.strokes)) <= 0.05 + 1e-9 && Number.isFinite(a.input.coalescedPerMove) && a.input.coalescedPerMove >= 1, a && `${a.input.sampleRateHz} Hz, ${a.input.coalescedPerMove}/move`);
      check('P28 every attempt records its configuration: folded (or null if unknown), the screen and its key, orientation, the layout rule, the crease (none on a desktop window), the usable canvas in mm',
        !!a && !!a.config && (a.config.folded === true || a.config.folded === false || a.config.folded === null) && /^(inner|outer|unknown)$/.test(a.config.screen) && a.config.screenKey === a.surface.screenKey && /^(landscape|portrait)$/.test(a.config.orientation) && a.config.layout === a.surface.layout && a.config.fold === null && Math.abs(a.config.canvasWidthMm - a.surface.cssWidth / a.surface.pxPerMm) < 0.06, a && JSON.stringify(a.config));
      check('P28 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P29')) {
    const gate = (page) => page.evaluate(() => { const g = document.getElementById('drillGate'); const h = document.getElementById('turnHint'); return g ? 'GATE' : (h && !h.hidden ? 'hint' : null); });
    const inkRect = (page) => page.evaluate(() => document.querySelector('.hd-ink').getBoundingClientRect().toJSON());
    const settle = (page) => page.waitForTimeout(250);
    await browserRun(overrides, { touch: true, viewport: { width: 890, height: 626 }, body: async ({ page, base, cdp, errors }) => {
      /* another screen, emulated: CDP device metrics change the size and DPR but
         fire NO event (no resize, no resolution change — measured), where a real
         fold changes the viewport and fires resize. So the event is sent here. */
      const metrics = async (m) => {
        if (m) await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: false, ...m, screenWidth: m.width, screenHeight: m.height });
        else await cdp.send('Emulation.clearDeviceMetricsOverride');
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await settle(page);
      };
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0);
      await settle(page);
      const ink = await inkRect(page);
      const bar = await page.evaluate(() => document.querySelector('.hd-bar').getBoundingClientRect().toJSON());
      check('P29 a touch screen: the canvas is everything under the bar, the full width, and the bar is one short row (under 80 px of 626)',
        Math.abs(ink.left) < 0.5 && Math.abs(ink.right - 890) < 0.5 && Math.abs(ink.top - bar.bottom) < 0.5 && Math.abs(ink.bottom - 626) < 0.5 && bar.height < 80 && (await gate(page)) === null, JSON.stringify({ ink, bar }));
      // one side of the crease, by the setting: the right half, less the 5 mm margin
      await page.evaluate(() => { __hand.setSettings({ fold: 'second' }); window.dispatchEvent(new Event('resize')); });
      await settle(page);
      const side = await inkRect(page);
      check('P29 the setting keeps it to one side of the crease: sideways, the right half less 5 mm', Math.abs(side.left - (445 + 5 * 5.2)) < 0.5 && Math.abs(side.right - 890) < 0.5 && Math.abs(side.height - 626) < 0.5, JSON.stringify(side));
      await page.evaluate(() => { __hand.setSettings({ fold: 'whole' }); window.dispatchEvent(new Event('resize')); });
      await settle(page);
      // upright: NEVER refused. The pen writes; at most a dismissible hint appears.
      await page.setViewportSize({ width: 626, height: 890 });
      await settle(page);
      const upGate = await gate(page);
      const hintTxt = await page.evaluate(() => document.getElementById('turnHint').textContent);
      const [uox, uoy] = await surfaceOrigin(page);
      await penStroke(cdp, [[uox + 40, uoy + 60], [uox + 42, uoy + 80], [uox + 44, uoy + 100]]);
      const nUp = await page.evaluate(() => __hand.surface.strokes.length);
      check('P29 upright is NOT refused: no gate exists, the pen writes (1 stroke), and the only thing shown is the hint "turning sideways gives you a longer line"', upGate === 'hint' && /longer line/.test(hintTxt) && nUp === 1, `${upGate} "${hintTxt}" strokes ${nUp}`);
      await page.click('#turnHintClose');
      await page.reload();
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0);
      await settle(page);
      const dis = await gate(page);
      await page.setViewportSize({ width: 890, height: 626 });
      await settle(page);
      await page.setViewportSize({ width: 626, height: 890 });
      await settle(page);
      check('P29 dismissed, the hint stays dismissed (a reload and a turn and back do not bring it back)', dis === null && (await gate(page)) === null && (await page.evaluate(() => __hand.settings().hintTurnDismissed)) === true);
      await page.setViewportSize({ width: 890, height: 626 });
      await settle(page);
      // unfolding onto another screen: a new size and DPR is a new key
      const k1 = await page.evaluate(() => __hand.screen().key);
      await metrics({ width: 890, height: 626, deviceScaleFactor: 3 });
      const g2 = await gate(page);
      const nk = await page.evaluate(() => ({ key: __hand.screen().key, note: document.getElementById('inputNote').textContent, hidden: document.getElementById('inputNote').hidden }));
      const ask = await page.evaluate(() => ({ shown: !document.getElementById('calPrompt').hidden, text: document.getElementById('calPromptText').textContent }));
      check('P29 another screen (another size and DPR, as unfolding is) ASKS to be calibrated, over the surface, naming where its scale comes from; the note says it too', g2 === null && nk.key !== k1 && !nk.hidden && /not calibrated/.test(nk.note) && ask.shown && /has not been measured/.test(ask.text) && ask.text.includes(k1), `${g2}, ${JSON.stringify({ nk, ask })} vs ${k1}`);
      // calibrating is a choice, made from the Settings / calibrate page, never forced
      await page.evaluate(() => { location.hash = '#/calibrate'; });
      const calReady = () => page.waitForFunction(() => location.hash === '#/calibrate' && !document.querySelector('[data-view="calibrate"]').hidden && document.getElementById('calScreen').textContent.length > 0);
      await calReady().catch(() => {});
      const sline = await page.textContent('#calScreen');
      await page.evaluate(() => { const s2 = document.getElementById('calScale'); s2.value = '6'; s2.dispatchEvent(new Event('input')); });
      await page.click('#calSave');
      const back = await page.evaluate(() => !document.getElementById('calReturn').hidden && document.getElementById('calReturn').getAttribute('href'));
      const cals = await page.evaluate(() => JSON.parse(localStorage.getItem('hand.settings.v1')).calibrations);
      check('P29 the calibration is that screen\'s own: two screens, two calibrations (5.2 and 6), and the page names the screen',
        Object.keys(cals).length === 2 && cals[k1] && cals[k1].pxPerMm === 5.2 && Object.values(cals).some((c) => c.pxPerMm === 6) && /not calibrated/.test(sline), `${JSON.stringify(cals)} | ${sline} | back ${back}`);
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0);
      await settle(page);
      const x6 = await page.evaluate(() => __hand.surface.xh);
      check('P29 back on that screen: no prompt, the lines at its own millimetre (4 mm × 6 px/mm)', (await gate(page)) === null && Math.abs(x6 - 24) < 1e-9, String(x6));
      await metrics({ width: 626, height: 890, deviceScaleFactor: 3 });
      check('P29 turning the phone keeps the screen\'s calibration (and nothing blocks)', (await gate(page)) !== 'GATE' && (await page.evaluate(() => __hand.settings().pxPerMm)) === 6);
      await metrics({ width: 890, height: 626, deviceScaleFactor: 1 });   // the first screen again (clearing the override would drop the context's own emulation too)
      const x52 = await page.evaluate(() => __hand.surface.xh);
      check('P29 folded back to the first screen, its own calibration returns (4 mm × 5.2 px/mm)', (await gate(page)) === null && Math.abs(x52 - 20.8) < 1e-9, String(x52));
      // an uncalibrated screen writes with no click needed
      await metrics({ width: 890, height: 626, deviceScaleFactor: 2 });
      const g3 = await gate(page);
      const asked = await page.evaluate(() => !document.getElementById('calPrompt').hidden);
      await page.click('#calPromptSkip', { timeout: 3000 }).catch(() => {});
      const [ox, oy] = await surfaceOrigin(page);
      const gg = await geometry(page);
      await penStroke(cdp, [[ox + 60, oy + gg.baselines[0] - gg.xh], [ox + 62, oy + gg.baselines[0]], [ox + 63, oy + gg.baselines[0] + 1]]);
      const nAny = await page.evaluate(() => __hand.surface.strokes.length);
      await page.reload();
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0);
      await settle(page);
      const again = await page.evaluate(() => ({ asked: !document.getElementById('calPrompt').hidden, note: document.getElementById('inputNote').textContent }));
      check('P29 "write anyway" is one tap: the pen writes at once, it is not asked again in the same sitting, and the note goes on saying the scale is not this screen\'s', asked && g3 === null && nAny === 1 && !again.asked && /recorded as borrowed/.test(again.note), `${asked}, ${g3}, ${nAny}, ${JSON.stringify(again)}`);
      // the outer screen: calibrated to a diagonal under 165 mm
      await metrics({ width: 466, height: 678, deviceScaleFactor: 3 });
      await page.goto(`${base}/hand.html#/calibrate`);
      await calReady().catch(() => {});
      await page.evaluate(() => { const s2 = document.getElementById('calScale'); s2.value = '6'; s2.dispatchEvent(new Event('input')); });
      await page.click('#calSave');
      await page.goto(`${base}/hand.html#/lesson/L1`);
      await page.waitForSelector('#drillList li', { timeout: 8000 }).catch(() => {});
      const lesson = await page.evaluate(() => ({ links: document.querySelectorAll('#drillList a').length, rows: document.querySelectorAll('#drillList li').length, note: !document.getElementById('lessonOuter').hidden, role: __hand.screen().role }));
      await page.goto(`${base}/hand.html#/capture`);
      await page.waitForFunction(() => document.querySelectorAll('#captureSets .hd-cap-set').length > 0, null, { timeout: 8000 }).catch(() => {});
      const capLinks = await page.evaluate(() => document.querySelectorAll('#captureSets a').length);
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => window.__hand && __hand.surface);
      await settle(page);
      const outerWrite = await (async () => { const [qx, qy] = await surfaceOrigin(page); const g5 = await geometry(page); await penStroke(cdp, [[qx + 20, qy + g5.baselines[0] - g5.xh], [qx + 22, qy + g5.baselines[0]], [qx + 23, qy + g5.baselines[0] + 1]]); return page.evaluate(() => __hand.surface.strokes.length); })();
      check('P29 a screen calibrated to under 165 mm (466 × 678 px at 6 px/mm: 137 mm) is LABELLED outer and refused nothing: every drill linked, every capture prompt linked, the drill takes a pen stroke',
        lesson.role.role === 'outer' && lesson.rows > 0 && lesson.links === lesson.rows && !lesson.note && capLinks > 0 && (await gate(page)) !== 'GATE' && outerWrite === 1, JSON.stringify({ lesson, capLinks, outerWrite }));
      check('P29 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P30')) {
    await browserRun(overrides, { touch: true, viewport: { width: 890, height: 626 }, body: async ({ page, base, cdp, errors }) => {
      const settle = () => page.waitForTimeout(250);
      // a fold, emulated: CDP metrics fire no event (see P29), so the resize a real fold fires is sent here
      const metrics = async (m) => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: false, ...m, screenWidth: m.width, screenHeight: m.height });
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await settle();
      };
      const INNER = { width: 890, height: 626, deviceScaleFactor: 1 }, OUTER = { width: 466, height: 678, deviceScaleFactor: 3 };
      const gate = () => page.evaluate(() => (document.getElementById('drillGate') ? 'GATE' : null));
      const drillReady = () => page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0 && location.hash.startsWith('#/drill/'), null, { timeout: 8000 }).catch(() => {});
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await drillReady();
      await settle();
      const k1 = await page.evaluate(() => __hand.screen().key);
      // the outer screen calibrated (6 px/mm on 466 × 678: 137 mm diagonally, the outer one)
      await page.evaluate((k) => __hand.setSettings({ calibrations: { ...__hand.settings().calibrations, '466x678@3': { pxPerMm: 6, at: 1, screen: { w: 466, h: 678, dpr: 3 } } } }), k1);
      const [ox, oy] = await surfaceOrigin(page);
      const g = await geometry(page);
      const strokes = write('l', 3, { xh: g.xh, baselines: g.baselines, left: 24 }, { perRow: 4, wobble: 0.006 });
      for (const st of strokes) await penStroke(cdp, st.samples.map((q) => [ox + q[0], oy + q[1]]));
      // a fourth stroke, and the phone folds in the middle of it
      const b0 = g.baselines[0];
      const pre = []; for (let i = 0; i <= 10; i++) pre.push([ox + 300 + 0.4 * i, oy + b0 - 2 * g.xh + i * (0.15 * g.xh)]);
      const ev = (type, p) => cdp.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force: 0.5, tiltX: 10, tiltY: -20 });
      await ev('mousePressed', pre[0]);
      for (let i = 1; i < pre.length; i++) await ev('mouseMoved', pre[i]);
      await metrics(OUTER);
      for (let i = 0; i < 5; i++) await ev('mouseMoved', [20 + 7 * i, 40 + 9 * i]);
      await ev('mouseReleased', [60, 90]);
      // folded, the strokes are filed in the draft (under the screen they were written on) and off the surface
      const after = await page.evaluate((k) => { const d = __hand.drafts()['#/drill/L1/l'] || { strokes: [] }; return { n: d.strokes.length, key: d.screenKey === k, onSurface: __hand.surface.strokes.length, last: d.strokes.length ? d.strokes.at(-1).samples.map((q) => [q[0], q[1]]) : [], cut: __hand.surface.stats.cut }; }, k1);
      const rel = pre.map(([x, y]) => [x - ox, y - oy]);
      const exact = after.last.length === rel.length && after.last.every((q, i) => Math.abs(q[0] - rel[i][0]) < 1e-3 && Math.abs(q[1] - rel[i][1]) < 1e-3);
      check('P30 a fold mid-stroke: the open stroke ends at its last real sample — every sample before the fold kept exactly, none after, none at the cancel\'s place',
        after.n === 4 && exact && after.cut === 1 && after.key && after.onSurface === 0, `${after.n} strokes filed (under the inner screen: ${after.key}), last ${after.last.length} samples for ${rel.length} before the fold, cut ${after.cut}, ${after.onSurface} on the folded surface`);
      const folded = await page.evaluate(() => ({ gate: !!document.getElementById('drillGate'), phone: document.documentElement.classList.contains('hd-phone'), role: __hand.screen().role.role, surface: __hand.surface.css.w > 0 }));
      const [fx, fy] = await surfaceOrigin(page);
      const fg = await geometry(page);
      await penStroke(cdp, [[fx + 20, fy + fg.baselines[0] - fg.xh], [fx + 22, fy + fg.baselines[0]], [fx + 23, fy + fg.baselines[0] + 1]]);
      const wroteFolded = await page.evaluate(() => __hand.surface.strokes.length);
      check('P30 folded, the drill is NOT paused: no gate exists, the screen is labelled outer, and the pen writes on it (the stashed strokes wait under their own screen)', !folded.gate && folded.role === 'outer' && folded.surface && wroteFolded === 1, JSON.stringify({ folded, wroteFolded }));
      await page.evaluate(() => { __hand.surface.clear(); });
      // phone mode: today, the unfinished drill, the lessons, progress, the capture queue — no drill offered
      await page.goto(`${base}/hand.html#/`);
      await page.waitForFunction(() => document.getElementById('todayLine').textContent.length > 0, null, { timeout: 8000 }).catch(() => {});
      const home = await page.evaluate(() => ({ today: document.getElementById('todayLine').textContent, start: document.getElementById('startWriting').getAttribute('href'),
        resume: document.getElementById('resumeLine').textContent, resumeLinks: document.querySelectorAll('#resumeLine a').length, streak: document.getElementById('streakLine').textContent }));
      check('P30 folded home: today\'s lesson with its start button LINKED, the unfinished drill LINKED with its strokes kept, the streak against the target',
        /^L1 .* next, /.test(home.today) && !/unfold/.test(home.today) && /^#\/drill\/L1\//.test(home.start) && /L1 l \(4 strokes kept\)/.test(home.resume) && home.resumeLinks === 1 && /today \d+ of \d+/.test(home.streak), JSON.stringify(home));
      await page.goto(`${base}/hand.html#/capture`);
      await page.waitForFunction(() => /^start with these \d/.test((document.getElementById('wordGo') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
      const cap = await page.evaluate(() => ({ s: document.getElementById('wordNext').textContent.replace(/\s+/g, ' ').trim(), words: document.querySelectorAll('#wordNext .hd-words li').length, go: (document.getElementById('wordGo') || { getAttribute: () => '' }).getAttribute('href'), links: document.querySelectorAll('#captureSets a').length }));
      await page.goto(`${base}/hand.html#/progress`);
      await page.waitForFunction(() => document.getElementById('progSummary').textContent.length > 0, null, { timeout: 8000 }).catch(() => {});
      check('P30 folded: the capture page lists the next words with a start link, and the figures and marks are links; progress shows', cap.words === 12 && /^#\/capture\/word-/.test(cap.go) && !/unfold/.test(cap.s) && cap.links > 0, JSON.stringify({ words: cap.words, go: cap.go, links: cap.links }));
      // unfold: tablet mode, and the drill comes back from home with every stroke
      await metrics(INNER);
      await page.goto(`${base}/hand.html#/`);
      await page.waitForFunction(() => document.querySelectorAll('#resumeLine a').length > 0, null, { timeout: 8000 }).catch(() => {});
      await page.click('#resumeLine a', { timeout: 3000 }).catch(() => page.evaluate(() => { location.hash = '#/drill/L1/l'; }));
      await drillReady();
      await settle();
      const back = await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); return { n: __hand.surface.strokes.length, samples: __hand.surface.strokes.reduce((a, s) => a + s.samples.length, 0), ones: __hand.surface.strokes.filter((s) => s.samples.length === 1).length, log: { m: __inkLog.moveTo, l: __inkLog.lineTo }, tablet: document.documentElement.classList.contains('hd-tablet') }; });
      check('P30 unfolded (tablet mode), the drill resumes where it was: four strokes, drawn vertices === stored samples',
        back.n === 4 && back.tablet && (await gate()) === null && back.log.m === 4 && back.log.m + back.log.l === back.samples + back.ones, JSON.stringify(back));
      const kept = await page.evaluate(() => JSON.stringify(__hand.surface.strokes.map((s) => s.samples)));
      await page.reload();
      await drillReady();
      await page.waitForFunction(() => __hand.surface.strokes.length > 0, null, { timeout: 4000 }).catch(() => {});
      const reloaded = await page.evaluate(() => JSON.stringify(__hand.surface.strokes.map((s) => s.samples)));
      check('P30 a reload on the drill brings every stroke back from the draft, sample for sample', reloaded === kept, `${reloaded.length} vs ${kept.length} chars`);
      // a reload while folded keeps the draft; unfolding restores it
      await metrics(OUTER);
      await page.reload();
      await page.waitForFunction(() => window.__hand && __hand.surface, null, { timeout: 8000 }).catch(() => {});
      await settle();
      const whileFolded = await page.evaluate(() => ({ n: __hand.surface.strokes.length, d: (__hand.drafts()['#/drill/L1/l'] || { strokes: [] }).strokes.length }));
      await metrics(INNER);
      const unfolded = await page.evaluate(() => JSON.stringify(__hand.surface.strokes.map((s) => s.samples)));
      check('P30 reloaded folded (another screen): the draft is not touched, and unfolding puts every stroke back',
        (await gate()) === null && whileFolded.d === 4 && unfolded === kept, JSON.stringify(whileFolded));
      // a pointercancel is not a place the pen was
      const pc = await page.evaluate(([x0, y0]) => {
        const ink = document.querySelector('.hd-ink');
        const mk = (type, x, y) => new PointerEvent(type, { pointerId: 9, pointerType: 'pen', clientX: x, clientY: y, pressure: 0.5, bubbles: true, cancelable: true, isPrimary: true });
        ink.dispatchEvent(mk('pointerdown', x0, y0));
        for (let k = 1; k <= 4; k++) ink.dispatchEvent(mk('pointermove', x0 + k, y0 + 3 * k));
        ink.dispatchEvent(mk('pointercancel', 0, 0));
        const s = __hand.surface.strokes.at(-1);
        return { n: __hand.surface.strokes.length, len: s.samples.length, minX: Math.min(...s.samples.map((q) => q[0])) };
      }, [ox + 420, oy + b0 - g.xh]);
      check('P30 a pointercancel ends the stroke and adds no sample (its 0,0 is not where the pen was)', pc.n === 5 && pc.len === 5 && pc.minX > 300, JSON.stringify(pc));
      // the x-height is a scoring input: never shrunk to fit the panel
      const xh = await page.evaluate(() => ({ xh: __hand.surface.xh, panel: __hand.panel(), h: __hand.surface.css.h, w: __hand.surface.css.w }));
      const rows = (H, X) => { const pitch = 3.6 * X; let n = 0; for (let b = 2.7 * X; b + 1.25 * X <= H; b += pitch) n++; return n; };
      check('P30 the x-height is 4 mm × 5.2 px/mm exactly, and the panel is reported against its target (width in mm, rows at 4 mm)',
        Math.abs(xh.xh - 20.8) < 1e-9 && Math.abs(xh.panel.widthMm - xh.w / 5.2) < 1e-9 && xh.panel.rows === rows(xh.h, 20.8), JSON.stringify(xh));
      // a denser screen, its scale worked out from the canvas so that TWO rows fit (the height is 10 x-heights;
      // three need 11.15): a fixed figure stopped being short when the canvas grew, and shrinking lines went unseen
      const dense = xh.h / 40;
      const setPpm = (v) => page.evaluate(([k, v2]) => { __hand.setSettings({ calibrations: { ...__hand.settings().calibrations, [k]: { pxPerMm: v2, at: 2, screen: {} } } }); window.dispatchEvent(new Event('resize')); }, [k1, v]);
      // on an empty surface: strokes keep the scale they were written at
      await page.evaluate(() => { location.hash = '#/drill/L1/i'; });
      await page.waitForFunction(() => __hand.surface.strokes.length === 0, null, { timeout: 4000 }).catch(() => {});
      await setPpm(dense);
      await settle();
      const small = await page.evaluate(() => ({ xh: __hand.surface.xh, note: document.getElementById('inputNote').textContent, hidden: document.getElementById('inputNote').hidden, rows: __hand.surface.baselines.length }));
      check('P30 a panel short of its target is said with its numbers, and the lines are NOT shrunk (4 mm at the denser scale exactly; two rows, not three squeezed)',
        Math.abs(small.xh - xh.h / 10) < 1e-9 && !small.hidden && small.note.includes(`panel ${Math.round(xh.w / dense)} × `) && /mm: 2 rows at 4 mm \(target ~135 mm, ~3 rows — the lines are not shrunk to fit\)/.test(small.note) && small.rows === 2, JSON.stringify({ dense, ...small }));
      await setPpm(5.2);
      await page.evaluate(() => { location.hash = '#/drill/L1/l'; });
      await page.waitForFunction(() => __hand.surface.strokes.length > 0, null, { timeout: 4000 }).catch(() => {});
      await settle();
      // scoring ends the draft; folded, the feedback view waits for the inner screen
      await page.click('#btnScore', { timeout: 5000 }).catch(() => {});
      await page.waitForFunction(() => location.hash.startsWith('#/review/'), null, { timeout: 8000 }).catch(() => {});
      await settle();
      const gone = await page.evaluate(() => !__hand.drafts()['#/drill/L1/l']);
      await metrics(OUTER);
      const rv = await gate();
      await metrics(INNER);
      check('P30 scoring ends the draft; folded, the feedback view is NOT held back (nothing blocks it)',
        gone && rv === null && (await gate()) === null, `draft gone ${gone}, folded ${rv}`);
      check('P30 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P35')) {
    /* The Duo as Safari presents it: screen.width / height stay the OUTER
       screen's whatever is open, visualViewport goes on giving the portrait
       panel (stale), and NO event of any kind is sent on a change. The layout
       has to be right anyway. */
    const LIE = `for (const [k, v] of [['width', 669], ['height', 951]]) Object.defineProperty(VisualViewport.prototype, k, { get: () => v });
      const deaf = (e) => e.stopImmediatePropagation();
      for (const t of ['resize', 'orientationchange']) window.addEventListener(t, deaf, true);
      for (const t of ['resize', 'scroll']) visualViewport.addEventListener(t, deaf, true);
      if (screen.orientation) screen.orientation.addEventListener('change', deaf, true);`;
    const L = { outer: [466, 678], 'inner portrait': [669, 951], 'inner landscape': [951, 669] };
    const keyOf = { outer: '466x678@3', 'inner portrait': '669x951@3', 'inner landscape': '669x951@3' };
    const to = async (page, cdp, name) => {
      const [width, height] = L[name];
      await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: false, width, height, deviceScaleFactor: 3, screenWidth: 466, screenHeight: 678 });
      await page.waitForTimeout(300);
    };
    const ready = (page) => page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0, null, { timeout: 8000 }).catch(() => {});
    const specimens = (page) => page.evaluate(() => new Promise((res) => { const q = indexedDB.open('em-hand'); q.onsuccess = () => { q.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (e) => res(e.target.result.sort((a, b) => a.createdAt - b.createdAt)); }; }));
    const cals = { '466x678@3': { pxPerMm: 6.04, at: 1 }, '669x951@3': { pxPerMm: 6.03, at: 2 } };
    await browserRun(overrides, { touch: true, viewport: { width: 466, height: 678 }, init: LIE, settings: { keySeen: true, hintTurnDismissed: false, calibrations: cals }, body: async ({ page, base, cdp, errors }) => {
      await to(page, cdp, 'outer');
      await page.goto(`${base}/hand.html#/capture/word-an`);
      await ready(page);
      await page.waitForTimeout(300);
      const rowsOf = (H, X) => { let n = 0; for (let b = 2.7 * X; b + 1.25 * X <= H; b += 3.6 * X) n++; return n; };
      const look = async (name, how) => {
        const [W, H] = L[name];
        const m = await page.evaluate(() => {
          const box = (el) => { const q = el.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; };
          const host = document.getElementById('surfaceHost'), ink = document.querySelector('#surfaceHost .hd-ink'), rules = document.querySelector('#surfaceHost .hd-rules');
          // what is DRAWN: the painted extent of the rules canvas, in page pixels
          const q = rules.getBoundingClientRect(), kx = q.width / rules.width, ky = q.height / rules.height;
          const d = rules.getContext('2d').getImageData(0, 0, rules.width, rules.height).data;
          let x0 = 1e9, x1 = -1, y1 = -1;
          for (let y = 0; y < rules.height; y++) for (let x = 0; x < rules.width; x++) if (d[4 * (y * rules.width + x) + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; y1 = y; }
          const i = ink.getBoundingClientRect(), hits = [];
          for (const fx of [0.002, 0.5, 0.998]) for (const fy of [0.004, 0.5, 0.996]) hits.push(document.elementFromPoint(i.left + fx * i.width, i.top + fy * i.height) === ink);
          return { host: box(host), ink: box(ink), rules: box(rules), drawn: [q.left + x0 * kx, q.left + (x1 + 1) * kx, q.top + (y1 + 1) * ky], hits: hits.every(Boolean), win: [innerWidth, innerHeight],
            rows: __hand.surface.baselines.length, xh: __hand.surface.xh, panel: __hand.panel(), hint: !document.getElementById('turnHint').hidden, prompt: !document.getElementById('calPrompt').hidden, key: __hand.screen().key, bar: box(document.querySelector('.hd-bar')) };
        });
        const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.5);
        const ppm = cals[keyOf[name]].pxPerMm, h = m.ink[3] - m.ink[1];
        check(`P35 ${how}: the canvas that takes the pen and the ruled area drawn are ONE rectangle, the full width under the bar, inside the ${W} × ${H} window`,
          same(m.ink, m.rules) && same(m.ink, m.host) && Math.abs(m.drawn[0] - m.ink[0]) < 0.5 && Math.abs(m.drawn[1] - m.ink[2]) < 0.5 && m.drawn[2] <= m.ink[3] + 0.5 && m.hits &&
          same(m.ink, [0, m.ink[1], W, H]) && m.ink[1] >= m.bar[3] - 0.5 && m.win[0] === W, JSON.stringify(m));
        check(`P35 ${how}: the panel is this layout's (${(W / ppm).toFixed(0)} mm wide), its rows counted from its own height, the key its screen's, and "turn sideways" shows only upright`,
          Math.abs(m.panel.widthMm - W / ppm) < 0.05 && Math.abs(m.panel.heightMm - h / ppm) < 0.1 && m.rows === rowsOf(h, 4 * ppm) && m.rows > 0 && Math.abs(m.xh - 4 * ppm) < 1e-9 && m.key === keyOf[name] && m.hint === (H > W) && !m.prompt, JSON.stringify(m));
        // the pen, at the far right end of the last row and at the top left
        const x = m.ink[2] - 12, y = m.ink[1] + 2.7 * m.xh + 3.6 * m.xh * (m.rows - 1);
        const before = await page.evaluate(() => __hand.surface.strokes.length);
        const a = [[x, y - 10], [x + 2, y - 5], [x + 4, y]], b = [[m.ink[0] + 5, m.ink[1] + 5], [m.ink[0] + 6, m.ink[1] + 9], [m.ink[0] + 7, m.ink[1] + 14]];
        await penStroke(cdp, a); await penStroke(cdp, b);
        const got = await page.evaluate(() => __hand.surface.strokes.slice(-2).map((st) => st.samples.map((q) => [q[0], q[1]])));
        const ok = got.length === 2 && [a, b].every((want2, k) => { const last = got[k].at(-1); return Math.abs(last[0] - (want2[2][0] - m.ink[0])) < 0.5 && Math.abs(last[1] - (want2[2][1] - m.ink[1])) < 0.5; });
        check(`P35 ${how}: the pen writes at the end of the last line and in the top corner, each sample where the pen was`, ok, `${before} before, ${JSON.stringify(got)}`);
        return page.evaluate(() => __hand.surface.strokes.length);
      };
      const n = {};
      n.outer = await look('outer', 'folded');
      // every transition between the three, once each; the writing of each layout waits for it
      let at = 'outer';
      const keep = [];
      for (const next of ['inner portrait', 'inner landscape', 'outer', 'inner landscape', 'inner portrait', 'outer']) {
        await to(page, cdp, next);
        const back = await page.evaluate(() => __hand.surface.strokes.length);
        keep.push([next, back, n[next] || 0]);
        n[next] = await look(next, `${at} → ${next}`);
        at = next;
      }
      check('P35 the writing of each layout comes back with it, and none shows on another', keep.every(([, back, had]) => back === had), JSON.stringify(keep));
      // folded in the middle of a stroke, still with no event
      await page.evaluate(() => __hand.surface.clear());
      await to(page, cdp, 'inner landscape');
      await page.evaluate(() => __hand.surface.clear());
      const [ox, oy] = await surfaceOrigin(page);
      const ev = (type, q) => cdp.send('Input.dispatchMouseEvent', { type, x: q[0], y: q[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force: 0.5 });
      const pre = Array.from({ length: 9 }, (_, i) => [ox + 700 + i, oy + 100 + 5 * i]);
      await ev('mousePressed', pre[0]);
      for (const q of pre.slice(1)) await ev('mouseMoved', q);
      await to(page, cdp, 'outer');
      for (let i = 0; i < 4; i++) await ev('mouseMoved', [30 + 5 * i, 200 + 5 * i]);
      await ev('mouseReleased', [60, 230]);
      const mid = await page.evaluate(() => { const d = __hand.drafts()['#/capture/word-an']; const e = d && [d, ...(d.others || [])].find((x) => x.lattice === '669x951@3|landscape'); return { on: __hand.surface.strokes.length, len: e && e.strokes.at(-1).samples.length, cal: e && e.cal, waiting: document.getElementById('inputNote').textContent }; });
      check('P35 folded mid-stroke with no event sent: the stroke ends at its last real sample, is filed under the inner screen at the inner screen\'s scale, and nothing of it lands on the outer one',
        mid.on === 0 && mid.len === 9 && mid.cal && mid.cal.key === '669x951@3' && mid.cal.pxPerMm === 6.03 && /\d+ strokes? kept from another layout/.test(mid.waiting), JSON.stringify(mid));
      await look('outer', 'folded mid-stroke');
      // a lift that never arrives must not deafen the page
      const lost = await page.evaluate(() => {
        const ink = document.querySelector('.hd-ink'), q = ink.getBoundingClientRect(), n0 = __hand.surface.strokes.length;
        const mk = (type, id, x, y) => ink.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'pen', clientX: q.left + x, clientY: q.top + y, pressure: 0.5, bubbles: true, cancelable: true }));
        mk('pointerdown', 41, 50, 50); mk('pointermove', 41, 52, 60);          // no pointerup
        mk('pointerdown', 42, 90, 50); mk('pointermove', 42, 92, 60); mk('pointerup', 42, 92, 60);
        return __hand.surface.strokes.slice(n0).map((x) => x.samples.length);
      });
      check('P35 a pen lift the browser never delivered does not stop the next stroke: both are kept, neither gains a sample', lost.join() === '2,2', lost.join());
      check('P35 no page errors', errors.length === 0, errors.join(' | '));
    } });

    // one screen measured, the outer: Eva's own state on Dec 18
    await browserRun(overrides, { touch: true, viewport: { width: 466, height: 678 }, init: LIE, settings: { keySeen: true, hintTurnDismissed: true, wordsStruck: ASKED_WORDS, wordSession: { v: 2, at: 1, words: ['an', 'me', 'it'], classes: TABLE_KEY }, calibrations: { '466x678@3': { pxPerMm: 6.03, at: 1 } } }, body: async ({ page, base, cdp, errors }) => {
      await to(page, cdp, 'outer');
      await page.goto(`${base}/hand.html#/capture/word-an`);
      await ready(page);
      await page.waitForTimeout(300);
      const asks = () => page.evaluate(() => !document.getElementById('calPrompt').hidden);
      const o1 = await asks();
      await to(page, cdp, 'inner landscape');
      const i1 = await asks();
      const said = await page.textContent('#calPromptText');
      check('P35 only the outer screen measured: folded, nothing is asked; unfolded — though Safari still reports the outer screen — it asks before writing and names the borrowed scale', !o1 && i1 && /borrowed, from the other screen \(466x678@3\)/.test(said), `${o1} ${i1} ${said}`);
      const writeA = () => writeFixture(page, cdp, 'an', 4, { wobble: 0.008, perRow: 4, gap: 1.6 });
      await page.click('#calPromptSkip', { timeout: 3000 }).catch(() => {});
      await writeA();
      // calibrated with that writing still open: it keeps the scale it was written at
      const before = await page.evaluate(() => __hand.surface.xh);
      await page.evaluate(() => { location.hash = '#/calibrate'; });
      await page.waitForFunction(() => /669 × 951/.test(document.getElementById('calScreen').textContent), null, { timeout: 5000 }).catch(() => {});
      await page.evaluate(() => { const c = document.getElementById('calScale'); c.value = '5.8'; c.dispatchEvent(new Event('input')); });
      await page.click('#calSave', { timeout: 3000 }).catch(() => {});
      const stored = await page.evaluate(() => __hand.settings().calibrations);
      check('P35 the inner screen\'s calibration is stored beside the outer\'s, which is untouched', stored['466x678@3'].pxPerMm === 6.03 && !!stored['669x951@3'] && stored['669x951@3'].pxPerMm === 5.8, JSON.stringify(stored));
      // and through a reload: what comes back is the draft, not the page's memory
      await page.evaluate(() => { location.hash = '#/capture/word-an'; });
      await page.reload();
      await ready(page);
      await page.waitForFunction(() => __hand.surface.strokes.length > 0, null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(200);
      const held = await page.evaluate(() => __hand.surface.xh);
      await page.click('#btnScore', { timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => location.hash === '#/capture/word-me', null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(250);
      const fresh = await page.evaluate(() => __hand.surface.xh);
      await writeFixture(page, cdp, 'me', 4, { wobble: 0.008, perRow: 4, fit: 0.3, gap: 1.6 });
      await page.click('#btnScore', { timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => location.hash === '#/capture/word-it', null, { timeout: 5000 }).catch(() => {});
      const sp = await specimens(page);
      const c = sp.map((x) => x.scale || {});
      check('P35 every specimen records the key, its px per mm and whose it was: the one written before measuring is borrowed (6.03, from the outer) although it was saved after; the next is measured (5.8)',
        sp.length === 2 && c[0].source === 'borrowed' && c[0].from === '466x678@3' && c[0].key === '669x951@3' && c[0].pxPerMm === 6.03 && sp[0].surface.pxPerMm === 6.03 && sp[0].surface.calibrated === false && c[1].source === 'measured' && c[1].key === '669x951@3' && c[1].pxPerMm === 5.8 && sp[1].surface.pxPerMm === 5.8, JSON.stringify(c));
      check('P35 the lines under the unfinished writing do not move when the screen is calibrated; the next prompt is ruled at the new scale', Math.abs(before - 24.12) < 1e-9 && Math.abs(held - 24.12) < 1e-9 && Math.abs(fresh - 23.2) < 1e-9, `${before} ${held} ${fresh}`);
      // an attempt carries it too, and the prompt's own way through
      await to(page, cdp, 'outer');
      await page.evaluate(() => { location.hash = '#/drill/L1/l'; });
      await page.waitForFunction(() => document.getElementById('drillGlyph').textContent === 'l').catch(() => {});
      await page.waitForTimeout(300);
      await writeFixture(page, cdp, 'l', 8, { perRow: 4, wobble: 0.006 });
      await page.click('#btnScore', { timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => location.hash.startsWith('#/review/'), null, { timeout: 8000 }).catch(() => {});
      const at = await page.evaluate(() => __hand.feedback().attempt);
      check('P35 an attempt records it as well: folded, measured on the outer screen', !!at && !('calibration' in at) && at.scale && at.scale.source === 'measured' && at.scale.key === '466x678@3' && at.config.screen === 'outer' && at.config.folded === true, at && JSON.stringify({ c: at.scale, f: at.config }));
      // under an open ruler, a fold must not save one screen's scale as the other's
      await page.evaluate(() => { location.hash = '#/calibrate'; });
      await page.waitForFunction(() => /466 × 678/.test(document.getElementById('calScreen').textContent), null, { timeout: 5000 }).catch(() => {});
      await to(page, cdp, 'inner landscape');
      const ruler = await page.evaluate(() => ({ t: document.getElementById('calScreen').textContent, v: Number(document.getElementById('calScale').value) }));
      check('P35 unfolded with the ruler open: the ruler becomes the inner screen\'s, at the inner screen\'s scale', /669 × 951/.test(ruler.t) && Math.abs(ruler.v - 5.8) < 0.003, JSON.stringify(ruler));
      check('P35 no page errors (calibration)', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P37')) {
    // the inner screen, measured never, the outer's scale to borrow: her own state on Dec 27
    await browserRun(overrides, { touch: true, viewport: { width: 951, height: 669 }, settings: { keySeen: true, foldV: 2, fold: 'whole', hintTurnDismissed: true, wordsStruck: ASKED_WORDS, wordSession: { v: 2, at: 1, words: ['an', 'me', 'it'], classes: TABLE_KEY }, calibrations: { '466x678@1': { pxPerMm: 6.03, at: 1 } } }, body: async ({ page, base, cdp, errors }) => {
      const asks = () => page.evaluate(() => !document.getElementById('calPrompt').hidden);
      const ready = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.css.w > 0, null, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(250); };
      const later = (min) => page.evaluate((m) => { const now = Date.now.bind(Date); Date.now = () => now() + m * 60e3; document.dispatchEvent(new Event('visibilitychange')); return new Promise((r) => setTimeout(r, 120)); }, min);
      const specimen = async (w) => { await writeFixture(page, cdp, w, 4, { wobble: 0.008, perRow: 4, fit: 0.3, gap: 1.6 }); await page.click('#btnScore', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300); };
      const stored = () => page.evaluate(() => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { e.target.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (g) => res(g.target.result.sort((a, b) => a.createdAt - b.createdAt).map((x) => ({ scale: x.scale.source, fold: x.config.fold, text: x.text }))); }; }));
      await page.goto(`${base}/hand.html`);
      await ready('#/capture/word-an');
      const first = await asks();
      const covered = await page.evaluate(() => { const q = document.querySelector('.hd-ink').getBoundingClientRect(); return document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 3).closest('#calPrompt') !== null; });
      await page.click('#calPromptSkip', { timeout: 3000 }).catch(() => {});
      await later(20);
      const soon = await asks();
      await specimen('an');            // a stroke renews the sitting
      await later(20);
      const renewed = await asks();
      await later(31);
      const resumed = await asks();    // the app left open and come back to: no reload, no route change
      await ready('#/drill/L1/l');
      const drill = await asks();
      check('P37 an unmeasured screen asks before a capture or a drill, over the canvas; one tap to write anyway holds for the sitting (each stroke renews it) and it asks again half an hour later, the app never closed',
        first && covered && !soon && !renewed && resumed && drill, JSON.stringify({ first, covered, soon, renewed, resumed, drill }));
      // measured from the prompt itself, on to the fold
      await page.click('#calPromptGo', { timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => /669 × 951/.test(document.getElementById('calScreen').textContent), null, { timeout: 5000 }).catch(() => {});
      await page.evaluate(() => { const c = document.getElementById('calScale'); c.value = '6.4'; c.dispatchEvent(new Event('input')); });
      await page.click('#calSave', { timeout: 3000 }).catch(() => {});
      const next = await page.evaluate(() => ({ fold: !document.getElementById('calToFold').hidden, back: document.getElementById('calReturn').getAttribute('href') }));
      check('P37 calibrating from the prompt leads on to placing the fold, and back to the writing it came from', next.fold && next.back === '#/drill/L1/l', JSON.stringify(next));
      await page.evaluate(() => { location.hash = '#/'; });
      await page.waitForTimeout(250);
      const told = await page.evaluate(() => ({ notice: !document.getElementById('foldNotice').hidden, menu: document.getElementById('menuFold').textContent }));
      await page.click('#foldNotice a', { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(200);
      const led = await page.evaluate(() => { const h = location.hash; location.hash = '#/fold'; return h; });
      await page.waitForTimeout(200);
      // dragged from the middle to 440 px, then two taps on: 442
      const box = () => page.evaluate(() => { const q = document.getElementById('foldLine').getBoundingClientRect(), p = document.getElementById('foldPad').getBoundingClientRect(); return { x: q.left, h: q.height, pad: [p.left, p.top, p.width, p.height], card: document.getElementById('foldCard').getBoundingClientRect().toJSON() }; });
      const b0 = await box();
      await touchStroke(cdp, [[475, 500], [460, 505], [440, 510]]);
      const tap = (sel) => page.click(sel, { timeout: 3000 }).catch(() => {});   // what a fault removed must fail a check, never abort the run
      await tap('#foldPlus'); await tap('#foldPlus');
      const b1 = await box(), unsaved = await page.evaluate(() => __hand.crease());
      await tap('#foldSave');
      const saved = await page.evaluate(() => ({ c: __hand.crease(), s: __hand.settings().creases, at: document.getElementById('foldAt').textContent, st: document.getElementById('foldStatus').textContent, plan: __hand.plan() }));
      check('P37 the line starts in the middle and follows the finger, the arrows move it one pixel, it runs the whole height of a view that covers the whole window, and the words stay clear of it; nothing changes until it is saved',
        told.notice && led === '#/fold' && /middle is assumed/.test(told.menu) && Math.abs(b0.x - 475) < 1 && Math.abs(b1.x - 441.5) < 0.6 && b1.h === 669 && b1.pad.join() === '0,0,951,669' && (b1.card.left > b1.x + 14 || b1.card.right < b1.x - 14) && !!unsaved && unsaved.by === 'assumed', JSON.stringify({ told, b0, b1, unsaved }));
      const s1 = saved.s && saved.s['669x951@1'];
      check('P37 saved for this screen and this way up; the layout uses it at once: the band is 5 mm either side of 442 px, not of the middle',
        !!s1 && Math.abs(s1.landscape.f - 442 / 951) < 1e-9 && !s1.portrait && Object.keys(saved.s).length === 1 && !!saved.c && saved.c.by === 'measured' && Math.abs(saved.plan.fold.x - (442 - 32)) < 0.01 && Math.abs(saved.plan.fold.w - 64) < 1e-9 && /^69\.1 mm from the left, -5\.2 mm from the middle/.test(saved.at) && /saved for this screen: placed/.test(saved.st), JSON.stringify(saved));
      await ready('#/capture/word-me');
      await specimen('me');
      const sp = await stored();
      check('P37 each capture is stamped with the fold in force: assumed in the middle before, measured at 69.1 mm after; and with whose scale it was',
        sp.length === 2 && sp[0].scale === 'borrowed' && sp.every((x) => x.fold) && sp[0].fold.by === 'assumed' && sp[0].fold.f === 0.5 && sp[1].scale === 'measured' && sp[1].fold.by === 'measured' && sp[1].fold.mm === 69.1 && Number.isFinite(sp[1].fold.at), JSON.stringify(sp));
      await page.reload();
      await page.waitForFunction(() => window.__hand && __hand.crease);
      const kept = await page.evaluate(() => __hand.crease());
      await page.setViewportSize({ width: 466, height: 678 });
      await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: false, width: 466, height: 678, screenWidth: 466, screenHeight: 678, deviceScaleFactor: 1 });
      await page.evaluate(() => { location.hash = '#/fold'; window.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(300);
      const outer = await page.evaluate(() => ({ c: __hand.crease(), fold: __hand.plan().fold, ask: document.getElementById('foldAsk').textContent, line: document.getElementById('foldLine').hidden, save: document.getElementById('foldSave').disabled }));
      check('P37 it survives a reload; the outer screen has no fold and says so', !!kept && kept.by === 'measured' && outer.c === null && outer.fold === null && /does not fold/.test(outer.ask) && outer.line && outer.save, JSON.stringify({ kept, outer }));
      check('P37 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P31')) {
    await browserRun(overrides, { touch: true, viewport: { width: 890, height: 626 }, settings: { keySeen: true, foldV: 2, fold: 'second', creases: { '626x890@1': { landscape: { f: 0.4, at: 1766800000000, angle: null } } }, calibrations: { '626x890@1': { pxPerMm: 5.2, at: 1 } } }, body: async ({ page, base, cdp, errors }) => {
      await page.goto(`${base}/hand.html#/diag`);
      await page.waitForFunction(() => window.__hand && __hand.diagSurface && __hand.diagSurface.css.w > 0, null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(150);
      const r = await page.evaluate(() => document.getElementById('diagPad').getBoundingClientRect().toJSON());
      const strokes = [];
      for (let s2 = 0; s2 < 3; s2++) { const pts = []; for (let i = 0; i < 25; i++) pts.push([r.left + 40 + s2 * 150 + i * 1.7 + (i % 2) * 1.3, r.top + 30 + i * 4]); strokes.push(pts); }
      strokes.push([[r.left + 600, r.top + 60]]);   // a dot
      for (const pts of strokes) await penStroke(cdp, pts);
      await page.waitForTimeout(150);
      const st = await page.evaluate(() => { const s = __hand.diagSurface; __inkReset(); s.redraw(); return { n: s.strokes.length, samples: s.strokes.reduce((a, x) => a + x.samples.length, 0), log: { m: __inkLog.moveTo, l: __inkLog.lineTo, c: __inkLog.curves }, verdict: document.getElementById('diagPadOut').textContent, perStroke: s.strokes.map((x) => x.samples.map((q) => q[2])) }; });
      const want2 = st.samples + 1;   // the dot is drawn as a zero-length line: moveTo + lineTo
      check('P31 the scribble box is the real capture and checks itself on the device: its verdict (RAW, samples, vertices) matches what the gate counts on that canvas',
        st.n === 4 && st.log.m + st.log.l === want2 && st.log.c === 0 && new RegExp(`^✓ RAW: ${st.samples} samples stored in 4 strokes; ${want2} vertices drawn`).test(st.verdict), `${st.verdict} | gate ${st.log.m}+${st.log.l}`);
      const txt = await page.evaluate(() => ({ pen: document.getElementById('diagPen').innerText, screen: document.getElementById('diagScreen').innerText, fold: document.getElementById('diagFold').innerText, panel: document.getElementById('diagPanel').innerText }));
      const per = st.perStroke.filter((t) => t.length >= 3).map((t) => (1000 * (t.length - 1)) / (t.at(-1) - t[0])).sort((a, b) => a - b);
      const med = per.length % 2 ? per[per.length >> 1] : (per[per.length / 2 - 1] + per[per.length / 2]) / 2;
      check('P31 the pen: pointer types seen, the pressure verdict (a constant pen: NOT supported), tilt, and the sample rate measured from the stored timestamps (restated here)',
        /pointer types seen \(down\)\s+pen 4/.test(txt.pen) && /does not vary — NOT supported/.test(txt.pen) && /tiltX \/ tiltY/.test(txt.pen) && txt.pen.includes(`${med.toFixed(1)} median of 3 strokes`) && /coalesced events per move/.test(txt.pen), txt.pen.slice(0, 400));
      check('P31 the screen: DPR, visual viewport, safe-area insets, orientation, the screen key and role',
        /device pixel ratio\s+1/.test(txt.screen) && /visual viewport\s+890\.0 × 626\.0/.test(txt.screen) && /safe-area insets/.test(txt.screen) && /orientation\s+landscape/.test(txt.screen) && /screen key\s+626x890@1/.test(txt.screen), txt.screen.slice(0, 300));
      check('P31 the fold: MEASURED and where, the canvas right of it, the band 5 mm either side; nothing about detecting it is left',
        /fold position\s+MEASURED: 68\.5 mm from the left \(40\.0 % of the long side\), placed/.test(txt.fold) && /canvas rect\s+382, 0, 508 × 626/.test(txt.fold) && /fold band\s+330, 0, 52 × 626 \(measured: 5 mm either side of your line\)/.test(txt.fold) && !/segment/i.test(txt.fold), txt.fold);
      const rowsAt = (H, X) => { let n = 0; for (let b = 2.7 * X; b + 1.25 * X <= H; b += 3.6 * X) n++; return n; };   // the ruling, restated
      check('P31 the panel: px per mm for this screen, the panel in mm (508 / 5.2 = 97.7), rows at 4 mm (restated from the ruling), against the ~135 mm / ~3 row target',
        /px per mm \(this screen\)\s+5\.200/.test(txt.panel) && /= 97\.7 × 120\.4 mm/.test(txt.panel) && txt.panel.includes(`${rowsAt(626, 20.8)} at 4 mm (x-height 20.8 px)`) && /against the target\s+~135 mm wide, ~3 rows at 4 mm: SHORT/.test(txt.panel), txt.panel);
      await page.click('#diagCopy');
      await page.waitForTimeout(150);
      const rep = await page.evaluate(() => __hand.lastDiagReport || '');
      check('P31 copy report: one text with the scribble verdict and every section', /^\/hand diagnostics/.test(rep) && /scribble: ✓ RAW/.test(rep) && ['PEN', 'SCREEN', 'FOLD', 'PANEL'].every((h) => rep.includes(`\n${h}\n`)), rep.slice(0, 200));
      await page.click('#diagMarkOuter');
      const marked = await page.evaluate(() => __hand.screen().role);
      await page.click('#diagMarkClear');
      const cleared = await page.evaluate(() => __hand.screen().role);
      check('P31 a screen can be marked as the outer one (phone mode) and the mark cleared', marked.role === 'outer' && marked.by === 'mark' && cleared.role !== 'outer', `${JSON.stringify(marked)} → ${JSON.stringify(cleared)}`);
      check('P31 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P14')) {
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      const listed = () => page.waitForFunction(() => window.__hand && document.getElementById('wordNext').children.length > 0 && /uncovered/.test(document.getElementById('wordState').textContent) && !/…$/.test(document.getElementById('wordCut').textContent), null, { timeout: 20000 }).catch(() => {});
      const words = () => page.evaluate(() => [...document.querySelectorAll('#wordNext .hd-words li > span:first-child')].map((x) => x.textContent));
      await page.goto(`${base}/hand.html#/capture`);
      await listed();
      const first = await words(), said = await page.evaluate(() => ({ state: document.getElementById('wordState').textContent, cut: document.getElementById('wordCut').textContent, rows: document.querySelectorAll('#wordMissing tr[data-letter]').length, prompts: [...document.querySelectorAll('.hd-view:not([hidden]) a[href^="#/capture/"]')].map((a) => a.getAttribute('href').slice(10)) }));
      check('P14 capture proposes twelve whole words to strike from before anything is written, and says what is uncovered and about how many words remain, letter by letter',
        first.length === 12 && first.every((w) => /^[A-Za-z][a-z]+$/.test(w)) && /\d+ still uncovered/.test(said.state) && /about \d+ more words/.test(said.state) && said.rows === 52 && /nothing has been cut/.test(said.cut), `${first.join(' ')} | ${said.state}`);
      check('P14 no isolated letter is asked for: every prompt on the page is a word or a mark that is not a letter', said.prompts.length > 20 && said.prompts.every((h) => /^(word|figures|punct|marks)-/.test(h)), said.prompts.filter((h) => !/^(figures|punct)-/.test(h)).join(' '));
      await page.click(`#wordNext [data-strike="${first[1]}"]`); await page.waitForTimeout(100); await listed();
      const second = await words();
      await page.fill('#wordAddText', 'an'); await page.click('#wordAdd button'); await page.waitForTimeout(100);
      await page.fill('#wordAddText', 'two words'); await page.click('#wordAdd button'); await page.waitForTimeout(100);
      await page.reload(); await listed();
      const third = await words(), kept = await page.evaluate(() => ({ struck: __hand.settings().wordsStruck, added: __hand.settings().wordsAdded }));
      check('P14 a struck word is replaced and stays struck through a reload; a word of her own is taken, a phrase is not', !second.includes(first[1]) && second.length === 12 && !third.includes(first[1]) && kept.struck.join() === first[1] && kept.added.join() === 'an', JSON.stringify({ second, kept }));
      await page.click('#wordGo');
      await page.waitForFunction((w) => window.__hand && __hand.surface && __hand.surface.baselines.length > 0 && location.hash === `#/capture/word-${w}`, third[0], { timeout: 8000 }).catch(() => {});
      const head = await page.evaluate(() => ({ glyph: document.getElementById('drillGlyph').textContent, ask: document.getElementById('drillAsk').textContent, note: document.getElementById('drillNote').textContent, btn: document.getElementById('btnScore').textContent }));
      check('P14 starting the list opens its first word on the writing surface, four times, with a save and not a score', head.glyph === third[0] && head.ask.startsWith(`write ${third[0]} × 4`) && /Word 1 of 12/.test(head.note) && head.btn === 'save', JSON.stringify(head));
      // the writing itself: a list of words the fixture can write
      const plant = ([...classes]) => { const st = JSON.parse(localStorage.getItem('hand.settings.v1')); st.wordSession = { v: 2, at: 1, words: ['and', 'me'], classes: classes[0] }; st.wordsStruck = classes[1]; localStorage.setItem('hand.settings.v1', JSON.stringify(st)); };
      const reopen = async () => { await page.goto(`${base}/hand.html#/capture`); await page.reload(); await listed(); };
      await page.evaluate(plant, ['the old classes', ASKED_WORDS]); await reopen();
      const held = await words();
      check('P14 a list half written is gone on with when a class has shifted: the classes come from her words, and move as she writes', held.join() === 'and,me' && /^This list: 0 of 2 written/.test(await page.evaluate(() => document.querySelector('#wordNext h2').textContent)), held.join(' '));
      await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('hand.settings.v1')); st.wordSession.v = 1; localStorage.setItem('hand.settings.v1', JSON.stringify(st)); }); await reopen();
      const stale = await words(), joins = await page.evaluate(() => document.getElementById('wordClasses').innerText);
      check('P14 a list chosen by an older order is not gone on with: a new one is proposed', stale.length === 12 && !/written/.test(await page.evaluate(() => document.querySelector('#wordNext h2').textContent)), stale.join(' '));
      check('P14 the classes in force are on the page, with their letters, and where they come from while she has few words', /0\.72\s+b g o r v w/.test(joins) && /fewer than 20 letters cut from your words/.test(joins) && /not classed at all/.test(joins), joins.slice(0, 400));
      await page.evaluate(plant, [TABLE_KEY, ASKED_WORDS]); await reopen();
      await page.click('#wordGo');
      await page.waitForFunction(() => window.__hand && __hand.surface && __hand.surface.baselines.length > 0 && location.hash === '#/capture/word-and', null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(150);
      const fx = await writeFixture(page, cdp, 'and', 4, { wobble: 0.008, slantSd: 2, perRow: 2, gap: 1.6 });
      const total = fx.reduce((n, s) => n + s.samples.length, 0);
      await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
      const red = await page.evaluate(() => __inkLog);
      check(`P14 four words: drawn vertices === captured samples (${total}), no curve call`, red.moveTo + red.lineTo === total && red.curves === 0, `${red.moveTo} + ${red.lineTo}`);
      const hashes = [];
      page.on('framenavigated', () => hashes.push(page.url()));
      await page.click('#btnScore');
      // a broken page may go nowhere: wait, but let the checks below report it (a red, never a throw)
      await page.waitForFunction(() => location.hash === '#/capture/word-me' || location.hash.startsWith('#/review/'), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(150);
      // the word is stored as written at once; its letters are cut behind it
      await page.evaluate(() => __hand.recut());
      const db = await page.evaluate(() => new Promise((res) => {
        const r = indexedDB.open('em-hand');
        r.onsuccess = () => {
          const out = {};
          const t = r.result.transaction(['attempts', 'specimens']);
          t.objectStore('specimens').getAll().onsuccess = (e) => { out.specimens = e.target.result; };
          t.objectStore('attempts').getAll().onsuccess = (e) => { out.attempts = e.target.result; };
          t.oncomplete = () => res(out);
        };
      }));
      for (const x of db.specimens) x.glyphs = x.glyphs || [];     // a word whose cut was never stored has none: a red, never a throw
      const sp = db.specimens[0];
      check('P14 save stores one specimen with every stroke as written (stroke and sample counts match the pen)',
        db.specimens.length === 1 && sp.promptId === 'word-and' && sp.set === 'word' && sp.strokes.length === fx.length && sp.strokes.every((s, i) => s.samples.length === fx[i].samples.length && s.samples[0].length === 7),
        `${db.specimens.length} specimen(s), ${sp && sp.strokes.length} strokes`);
      const glyphNow = await page.textContent('#drillGlyph');
      check('P14 capture scores nothing: no attempt stored, no review opened, the next word of the list (me) is up',
        db.attempts.length === 0 && !hashes.some((h) => h.includes('#/review/')) && glyphNow === 'me', `${db.attempts.length} attempts, glyph ${glyphNow}`);
      // no word was saved: the two checks above are the failure, and nothing below has a word to read
      if (!sp) return;
      check('P14 one word is enough to begin with: its letters are learned from it and cut, by this version, with the letters learned here', sp.cutVersion === 3 && /^[0-9a-z]+/.test(sp.cutModels || '') && !('cutTemplates' in sp) && sp.glyphs.length === 12 && sp.glyphs.filter((x) => !x.flagged).length >= 9, JSON.stringify((sp.glyphs || []).slice(0, 2)));
      // now the letters alone, and an older word still holding version 1's cut: both words are cut again, and the cuts kept
      const alone = ['a', 'n', 'd'].map((ch, i) => ({ id: `alone-${ch}`, promptId: `lower-${ch.charCodeAt(0).toString(16)}`, set: 'lower', text: ch, repsAsked: 6, createdAt: 10 + i, surface: sp.surface, strokes: write(ch, 6, { ...sp.surface, left: 24 }, { seed: 50 + i, wobble: 0.008, perRow: 3, gap: 1.6 }).map((st) => ({ pointerType: 'pen', samples: st.samples })) }));
      const old = { ...sp, id: 'old-word', createdAt: 5, glyphs: [{ ch: 'a', i: 0, rep: 0, width: 0, pieces: [], flagged: false, why: [] }], cutVersion: 1 };
      delete old.cutModels; old.cutTemplates = 'none';
      await page.evaluate((list) => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { const t = e.target.result.transaction('specimens', 'readwrite'); for (const x of list) t.objectStore('specimens').put(x); t.oncomplete = res; }; }), [...alone, old]);
      await page.goto(`${base}/hand.html#/capture`); await page.reload();
      await page.waitForFunction(() => /24 letters cut out/.test(document.getElementById('wordCut').textContent), null, { timeout: 15000 }).catch(() => {});
      const again = await page.evaluate(() => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { e.target.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (g) => res(g.target.result.filter((x) => x.set === 'word').map((x) => ({ glyphs: [], ...x }))); }; }));
      const widths = await page.evaluate(() => [...document.querySelectorAll('#wordWidths tr[data-letter]')].map((r) => [...r.children].map((c) => c.textContent)));
      check('P14 a word cut by an older version is cut again on the next open and the new cut is stored; the ink is untouched',
        again.length === 2 && again.every((x) => x.cutVersion === 3 && /^[0-9a-z]+/.test(x.cutModels || '') && !('cutTemplates' in x) && x.glyphs.length === 12 && x.glyphs.filter((q) => !q.flagged).length >= 10 && JSON.stringify(x.strokes) === JSON.stringify(sp.strokes)), JSON.stringify(again.map((x) => [x.cutVersion, x.cutModels, x.glyphs.length, x.glyphs.filter((q) => q.flagged).map((q) => q.why)])));
      check('P14 the page sets each letter cut out of her words beside the same letter written alone: a, d and n, near the same width', widths.map((r) => r[0]).join() === 'lowercase a,lowercase d,lowercase n' && widths.every((r) => r[1] === '8' && /6/.test(r[8]) && Math.abs(Number(r[10]) - 1) < 0.25), JSON.stringify(widths));
      await page.waitForFunction(() => /\d+ specimen/.test(document.getElementById('capStatus').textContent));
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#capExport')]);
      const doc = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
      const rec = doc.specimens && doc.specimens.find((x) => x.id === sp.id), cutNew = again.find((x) => x.id === sp.id);
      const cmds = rec ? rec.repetitions.flatMap((r) => r.svg.paths.map((p) => p.d.split(/\s+/).filter((x) => /^[ML]$/.test(x)).length)).reduce((a, b) => a + b, 0) : 0;
      check(`P14 the export downloads: schema ${doc.schemaVersion}, four repetitions, one path vertex per sample (${cmds} === ${total})`,
        doc.format === 'em-hand-specimens' && doc.schemaVersion === 2 && rec && rec.repetitions.length === 4 && cmds === total && /^hand-specimens-/.test(dl.suggestedFilename()), dl.suggestedFilename());
      check('P14 the word is saved cut into its letters, each with its entry and exit vectors, and the export carries them',
        cutNew && cutNew.glyphs.map((x) => x.ch).join('') === 'andandandand' && cutNew.glyphs.every((x) => x.entry && x.exit && x.entry.at.length === 2 && typeof x.flagged === 'boolean') && JSON.stringify(rec.glyphs) === JSON.stringify(cutNew.glyphs) && rec.cutVersion === cutNew.cutVersion && !!rec.cutModels && rec.cutModels === cutNew.cutModels, cutNew && JSON.stringify(cutNew.glyphs[1]));
      await page.waitForFunction(() => /letters cut out/.test(document.getElementById('wordCut').textContent), null, { timeout: 8000 }).catch(() => {});
      const cutNow = await page.textContent('#wordCut');
      check('P14 the page reports how many letters were cut and what share was flagged', /^24 letters cut out of your words; \d+ \([\d.]+%\) flagged and not counted/.test(cutNow), cutNow);
      check('P14 the pen reported one pressure throughout: the session is flagged pressureSupported false and the export carries no pressure column',
        sp && sp.pressureSupported === false && rec && rec.pressureSupported === false && rec.fields.join() === 'x,y,t,tiltX,tiltY,twist' && rec.strokes.every((st) => st.samples.every((q) => q.length === 6)), rec && JSON.stringify({ flag: rec.pressureSupported, fields: rec.fields }));
      check('P14 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P38')) {
    /* THE PENCIL IS HEARD WHILE HER WORDS ARE CUT (Dec 28). A library of a real size, none of it cut by this version, and
       a pen landing the moment the page is up. The bar scales itself: the page may be deaf for a small share of the time
       the cutting takes, whatever machine this is; cutting on the page's own thread is deaf for nearly all of it. */
    const surf = { ...surfaceFor(12, 21), pxPerMm: 5.2 }, pen = (l) => l.map((st) => ({ pointerType: 'pen', samples: st.samples }));
    const lib = [];
    for (const [n, ch] of [...'minuteho'].entries()) for (let k = 0; k < 5; k++) lib.push({ id: `one-${ch}${k}`, promptId: `lower-${ch.charCodeAt(0).toString(16)}`, set: 'lower', text: ch, repsAsked: 6, createdAt: n * 10 + k, surface: surf, strokes: pen(write(ch, 6, surf, { seed: n * 10 + k + 1, wobble: 0.02, slantSd: 3, perRow: 3 })) });
    for (let k = 0; k < 6; k++) lib.push({ id: `many-${k}`, promptId: 'word-minimum', set: 'word', text: ['minimum', 'the', 'minute'][k % 3], repsAsked: 4, createdAt: 1000 + k, surface: surf, strokes: pen(writeJoined(['minimum', 'the', 'minute'][k % 3], 4, surf, { seed: k + 7, wobble: 0.02, perRow: 1 }).strokes) });
    const open = async (page, base) => {
      await page.goto(`${base}/hand.html#/diag`); await page.waitForTimeout(300);
      await page.evaluate((list) => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { const t = e.target.result.transaction('specimens', 'readwrite'); for (const x of list) t.objectStore('specimens').put(x); t.oncomplete = res; }; }), lib);
      await page.goto(`${base}/hand.html#/`); await page.reload();
      await page.evaluate(() => { window.__deaf = 0; let l = performance.now(); setInterval(() => { const n = performance.now(); if (n - l > 150) window.__deaf += n - l; l = n; }, 10); });
      await page.evaluate(() => { const t = performance.now(); __hand.recut().then((r) => { window.__cut = { ms: performance.now() - t, by: r.by }; }); location.hash = '#/drill/L1/l'; });
      await page.waitForFunction(() => window.__hand.surface && document.querySelector('#surfaceHost canvas').getBoundingClientRect().height > 100, null, { timeout: 15000 }).catch(() => {});
    };
    const wordsNow = (page) => page.evaluate(() => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { e.target.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (g) => res(g.target.result.filter((x) => x.set === 'word').map((x) => [x.cutVersion || 0, (x.glyphs || []).length])); }; }));
    const strokes = async (page, cdp, n) => { const h = await page.locator('#surfaceHost').boundingBox(); for (let k = 0; k < n; k++) await penStroke(cdp, Array.from({ length: 8 }, (_, i) => [h.x + 60 + k * 30 - i, h.y + 80 + i * 6])); };
    await browserRun(overrides, { body: async ({ page, base, cdp, errors }) => {
      await open(page, base);
      await strokes(page, cdp, 5);
      const early = await page.evaluate(() => ({ kept: __hand.surface.strokes.length, done: !!window.__cut }));
      await page.waitForFunction(() => window.__cut, null, { timeout: 60000 }).catch(() => {});
      const m = await page.evaluate(() => ({ cut: window.__cut, deaf: Math.round(window.__deaf) })), w = await wordsNow(page);
      check('P38 a pen landing as the page opens is heard while her words are being cut: every stroke kept, before the cutting is done', early.kept === 5 && !early.done, JSON.stringify(early));
      check('P38 the page is deaf for under a fifth of the time the cutting takes: it is done in a worker', !!m.cut && m.cut.by === 'worker' && m.deaf < 0.2 * m.cut.ms, JSON.stringify(m));
      check('P38 every word is cut and stored by the end', w.length === 6 && w.every(([v, n]) => v === 3 && n >= 12), JSON.stringify(w));
      check('P38 no page errors', errors.length === 0, errors.join(' | '));
    } });
    await browserRun(overrides, { init: 'delete window.Worker;', body: async ({ page, base, cdp }) => {
      await open(page, base);
      await strokes(page, cdp, 5);
      const cutBy = async () => (await wordsNow(page)).filter(([v]) => v === 3).length, a = await cutBy();
      await page.waitForTimeout(1000);
      const b = await cutBy();
      const mid = await page.evaluate(() => ({ kept: __hand.surface.strokes.length, done: !!window.__cut }));
      await page.waitForFunction(() => window.__cut, null, { timeout: 60000 }).catch(() => {});
      const w = await wordsNow(page), by = await page.evaluate(() => window.__cut && window.__cut.by);
      check('P38 a browser with no worker: the strokes are kept, the page waits for the pen to rest, and the words are cut all the same', mid.kept === 5 && !mid.done && a === b && by === 'page' && w.length === 6 && w.every(([v, n]) => v === 3 && n >= 12), JSON.stringify({ mid, a, b, by, w }));
    } });
  }

  if (want('P40')) {
    /* Repeated samples, sheets set aside, choices taken back (docs/hand-samples-and-sheets-plan.md), on a phone's width.
       The browser hands every group of events over twice, as her phone does. */
    const twiceOver = `{ const own = PointerEvent.prototype.getCoalescedEvents; PointerEvent.prototype.getCoalescedEvents = function () { const l = own.call(this), g = l.length ? l : [this]; return [...g, ...g]; }; }`;
    await browserRun(overrides, { viewport: { width: 466, height: 678 }, init: twiceOver, body: async ({ page, base, cdp, errors }) => {
      const surf = { ...surfaceFor(3, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 };
      const pen = (l) => l.map((st) => ({ pointerType: 'pen', samples: st.samples }));
      const sheet = (set, id, ch, at, variant) => ({ id: `p40-${id}`, promptId: id, set, text: ch, ...(variant ? { variant } : {}), repsAsked: 6, createdAt: at, timeOrigin: 0, device: {}, surface: surf, strokes: pen(write(ch, 6, surf, { perRow: 6, slantMean: 20, shapeSd: 0.01, seed: 6 })) });
      const specimens = [...'abcdefghij'].map((ch, i) => sheet('variants', `variants-${ch.codePointAt(0).toString(16)}-A`, ch, DEC24 + i * 60000, 'A')).concat([sheet('lower', 'lower-63', 'c', DEC24 - 9e8), sheet('lower', 'lower-6e', 'n', DEC24 - 8e8)]);
      const ink = pen(write('n', 8, surf, { perRow: 4, wobble: 0.01, slantSd: 2, seed: 5 }));
      const attempts = [{ id: 'p40-n', drillKey: 'L2/n', lessonId: 'L2', drillId: 'n', text: 'n', kind: 'letter', repsAsked: 8, createdAt: DEC24, scoringVersion: 5, scores: { headline: 12, metrics: { shape: { score: 1, value: 0.9 } } }, surface: surf, strokes: doubledStrokes(ink) }];
      const store = (list) => page.evaluate((a) => new Promise((res) => { const r = indexedDB.open('em-hand'); r.onsuccess = () => { const t = r.result.transaction(['attempts', 'specimens'], 'readwrite'); for (const k of Object.keys(a)) for (const x of a[k]) t.objectStore(k).put(x); t.oncomplete = res; }; }), list);
      const all = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('em-hand'), o = {}; r.onsuccess = () => { const t = r.result.transaction(['attempts', 'specimens']); for (const k of ['attempts', 'specimens']) t.objectStore(k).getAll().onsuccess = (e) => { o[k] = e.target.result; }; t.oncomplete = () => res(o); }; }));
      await page.goto(`${base}/hand.html#/`);
      await page.waitForFunction(() => window.__hand);
      await store({ attempts, specimens });
      await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('hand.settings.v1')); const p = (letter, form) => ({ letter, form, date: '2026-12-26', params: {}, median: null }); s.targetPicks = { c: p('c', 1), d: p('d', 2), n: p('n', 1) }; s.variantForms = { c: 3 }; localStorage.setItem('hand.settings.v1', JSON.stringify(s)); });
      await page.reload();
      await page.waitForFunction(() => /lowercase decided/.test(document.getElementById('menuChoose').textContent), null, { timeout: 15000 }).catch(() => {});
      let now = await all();
      for (let i = 0; i < 40 && now.specimens.filter((x) => x.unusable).length < 10; i++) { await page.waitForTimeout(100); now = await all(); }
      const V = await page.evaluate(() => __hand.SCORING_VERSION), old = now.attempts.find((x) => x.id === 'p40-n'), count = (l) => l.reduce((n, st) => n + st.samples.length, 0);
      check(`P40 on opening, the stored attempt is cleaned of its copies and rescored under v${V}, its first score kept`, !!old && old.scoringVersion === V && count(old.strokes) === count(ink) && old.repeats === count(attempts[0].strokes) - count(ink) && old.rescored && old.rescored[0].scores.headline === 12 && old.scores.headline > 50, JSON.stringify(old && { v: old.scoringVersion, n: count(old.strokes), h: old.scores.headline }));
      check('P40 the ten sheets are marked in the store, their ink still there; the plain line of c is not', now.specimens.length === 12 && now.specimens.filter((x) => x.unusable).length === 10 && now.specimens.every((x) => x.strokes.length >= 6) && !now.specimens.find((x) => x.promptId === 'lower-63').unusable);
      const home = await page.textContent('#menuChoose'), st = await page.evaluate(() => __hand.settings());
      check('P40 the choices for c and d are taken back, n\'s stays, and home says two are to be made again', /^0 of 26 lowercase decided/.test(home) && /2 to choose again/.test(home) && Object.keys(st.targetPicks).join() === 'n' && st.targetDropped.length === 2 && st.targetDropped.every((x) => x.why && x.droppedAt), home);
      const chooser = () => page.evaluate(() => ({ redo: document.getElementById('chooseRedo').innerText, shown: !document.getElementById('chooseRedo').hidden, mine: !!document.querySelector('#chooseRedo [data-redo]'), dropped: document.getElementById('chooseDropped').textContent, options: [...document.querySelectorAll('#chooseLetter option')].map((o) => o.textContent), title: [...document.querySelectorAll('.hd-choose-card h3')].map((h) => h.textContent), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
      await page.goto(`${base}/hand.html#/choose/c`);
      await page.waitForFunction(() => document.querySelector('.hd-choose-card') && document.getElementById('chooseLetter').value === 'c', null, { timeout: 30000 }).catch(() => {});
      const c0 = await chooser();
      check('P40 the chooser says c is not settled, what was chosen, when and why it was taken back; the list marks it; the form is judged on the sheet that does hold a c, and "3 forms" said over the others is not repeated',
        c0.shown && c0.mine && /lowercase c is not settled/.test(c0.redo) && /form 1, chosen 2026-12-26, dropped/.test(c0.redo) && /do not hold this letter/.test(c0.redo) && c0.options.includes('lowercase c — needs choosing again, none yet') && !c0.options.some((o) => /lowercase [abdefghij]\b/.test(o)) && c0.title.join() === 'lowercase c — form 1 of 1' && /Choices taken back: 2/.test(c0.dropped) && /lowercase d: form 2/.test(c0.dropped) && c0.wide <= 0, JSON.stringify(c0));
      await page.click('.hd-choose-card input[name="pick"]', { timeout: 5000 }).catch(() => {});
      await page.waitForFunction(() => __hand.settings().targetPicks.c && !document.querySelector('#chooseRedo [data-redo]'), null, { timeout: 8000 }).catch(() => {});
      await page.reload();
      await page.waitForFunction(() => document.querySelector('.hd-choose-card'), null, { timeout: 30000 }).catch(() => {});
      const c1 = await chooser(), s1 = await page.evaluate(() => __hand.settings());
      check('P40 chosen again, c is settled and stays so when the page is opened anew; the old choice is still on record', !!s1.targetPicks.c && !!s1.targetPicks.c.source && !c1.mine && !/not settled/.test(c1.redo) && /1 letter to choose again: d/.test(c1.redo) && /Choices taken back: 2/.test(c1.dropped), c1.redo);
      await page.goto(`${base}/hand.html#/variants`);
      await page.waitForFunction(() => document.querySelector('#varTable table'), null, { timeout: 8000 }).catch(() => {});
      const v = await page.evaluate(() => ({ read: [...document.querySelectorAll('#varTable [data-letter]')].map((r) => r.dataset.letter).join(''), aside: [...document.querySelectorAll('#varAside [data-aside]')].map((r) => r.dataset.aside).join(''), text: document.getElementById('varAside').innerText }));
      check('P40 the page of isolated letters lists them apart, set aside', v.read === 'cn' && v.aside === 'abcdefghij' && /10 sheets do not hold the letter they are filed under/.test(v.text), JSON.stringify(v));
      // written now, on a browser that hands everything over twice
      await page.goto(`${base}/hand.html#/drill/L1/l`);
      await page.waitForFunction(() => __hand.surface && __hand.surface.baselines.length > 0 && !document.querySelector('[data-view="drill"]').hidden);
      await page.waitForTimeout(150);
      const [ox, oy] = await surfaceOrigin(page), g = await geometry(page);
      for (const s of write('l', 4, { xh: g.xh, baselines: g.baselines, left: 24 }, { wobble: 0.01, slantSd: 2, perRow: 4 })) await penStroke(cdp, s.samples.map((q) => [ox + q[0], oy + q[1]]));
      const drawn = await page.evaluate(() => __hand.surface.strokes.reduce((n, x) => n + x.samples.length, 0));
      await page.click('#btnScore');
      await page.waitForFunction(() => location.hash.startsWith('#/review/') && __hand.feedback().result, null, { timeout: 8000 }).catch(() => {});
      const mine = (await all()).attempts.find((x) => x.id !== 'p40-n');
      check('P40 written now, every event is still drawn, and what is stored is each sample once, with the count', !!mine && mine.repeats > 50 && count(mine.strokes) + mine.repeats === drawn && mine.strokes.every((x) => x.samples.every((q, i) => !i || q[2] !== x.samples[i - 1][2] || q[0] !== x.samples[i - 1][0] || q[1] !== x.samples[i - 1][1])), JSON.stringify(mine && { drawn, repeats: mine.repeats, kept: count(mine.strokes) }));
      // the charts and the exports
      await page.goto(`${base}/hand.html#/progress`);
      await page.waitForFunction(() => document.querySelector('#progMeasures svg'), null, { timeout: 8000 }).catch(() => {});
      const p = await page.evaluate(() => ({ m: [...document.querySelectorAll('#progMeasures svg[data-measure="shape"] [data-seam]')].map((x) => [...x.querySelectorAll('text')].map((q) => q.textContent).join('|')), s: [...document.querySelectorAll('#progCharts svg[data-metric="headline"] [data-seam]')].map((x) => x.textContent), said: document.getElementById('progMeasSummary').textContent, out: [...document.querySelectorAll('#progMeasures svg[data-measure="shape"], #progCharts svg[data-metric="headline"]')].map((svg) => { const b = svg.getBoundingClientRect(); return Math.max(...[...svg.querySelectorAll('[data-seam] text')].map((q) => { const r = q.getBoundingClientRect(); return Math.max(b.left - r.left, r.right - b.right); })); }) }));
      check('P40 both kinds of chart mark where the measuring changed, with the reason, inside the chart, and the page says it in words', p.m.length === 1 && /v5, re-measured up to here/.test(p.m[0]) && /repeated pen samples dropped/.test(p.m[0]) && p.s.length === 1 && /repeated pen samples dropped/.test(p.s[0]) && /1 first measured under v5, re-measured as v\d+ \(repeated pen samples dropped\)/.test(p.said) && p.out.every((x) => x <= 1), JSON.stringify(p));
      await page.goto(`${base}/hand.html#/settings`);
      const take = async (btn) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click(btn)]); return JSON.parse(fs.readFileSync(await dl.path(), 'utf8')); };
      const plain = await take('#dataExport');
      await page.click('#dataRaw');
      const raw = await take('#dataExport');
      await page.goto(`${base}/hand.html#/capture`);
      const on = await page.isChecked('#capRaw'), rawS = await take('#capExport');
      const n = (d, k) => d.attempts.reduce((a, x) => a + x.strokes.reduce((b, q) => b + (q[k] || q.samples).length, 0), 0);
      check('P40 the raw pen stream is in an export only when its box is ticked; the one box holds for both exports', plain.rawStream === false && [...plain.attempts, ...plain.specimens].every((x) => x.strokes.every((q) => !('rawSamples' in q))) && raw.rawStream === true && n(raw, 'rawSamples') === count(attempts[0].strokes) + drawn && n(raw, 'samples') === n(plain, 'samples') && on && rawS.rawStream === true, JSON.stringify({ on, plain: n(plain, 'samples'), raw: n(raw, 'rawSamples'), seeded: count(attempts[0].strokes), drawn, flags: [plain.rawStream, raw.rawStream, rawS.rawStream], clean: n(raw, 'samples'), lost: raw.rawStreamLost }));
      check('P40 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P41')) {
    /* Ready to choose (docs/hand-ready-to-choose-plan.md), on the inner screen, with only the outer one ever measured. */
    const surf = { ...surfaceFor(4, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 };
    const lib = ['hand', 'half', 'under', 'number', 'river', 'error', 'time', 'linen', 'women', 'little'].map((w, k) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + k }), { createdAt: 1000 + k, scale: { key: '669x951@1', pxPerMm: 5.2, source: 'borrowed', from: '466x678@1' } }));
    const done = { at: 900, words: lib.map((x) => x.text), classes: TABLE_KEY };
    await browserRun(overrides, { touch: true, viewport: { width: 669, height: 951 }, settings: { keySeen: true, wordSession: done, calibrations: { '466x678@1': { pxPerMm: 6.165, at: 1, screen: { w: 466, h: 678, dpr: 1 } } } }, body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/diag`); await page.waitForTimeout(200);
      await page.evaluate((list) => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { const t = e.target.result.transaction('specimens', 'readwrite'); for (const x of list) t.objectStore('specimens').put(x); t.oncomplete = res; }; }), lib);
      await page.goto(`${base}/hand.html#/`); await page.reload();
      await page.evaluate(() => __hand.recut());
      const cal = await page.evaluate(() => ({ shown: !document.getElementById('calNotice').hidden, text: document.getElementById('calNotice').textContent }));
      check('P41 home asks for the inner screen by name, though the outer one is measured, and says what is stored until then', cal.shown && /The inner screen \(669 × 951\) has not been measured/.test(cal.text) && /outer one has/.test(cal.text) && /other screen’s scale/.test(cal.text), cal.text);
      // her word on a cut, exported in the same second
      const at = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(250); };
      await at('#/cuts/hand/1');
      await page.click('#cutFollow'); for (let i = 0; i < 3; i++) await page.click('#cutOn');
      await page.click('#cutSave'); await page.waitForTimeout(200);
      await at('#/cuts/half'); await page.click('#cutAccept'); await page.waitForTimeout(200);
      const doc = await page.evaluate(async () => { const s = await import('/hand-store.js'), c = await import('/hand-capture.js'); return c.specimenExport(await s.listSpecimens(), __hand.settings()); });
      const rec = (w) => doc.specimens.find((x) => x.text === w), first = rec('hand').glyphs.filter((g) => g.rep === 0);
      check('P41 a correction and an acceptance are in an export made in the same second, on the letters: which was which, and the letters she moved',
        doc.checked.written === 40 && doc.checked.corrected === 1 && doc.checked.accepted === 4 && doc.checked.lettersMoved === 2 && first.map((g) => (g.moved ? 'm' : '-')).join('') === 'mm--' && first.every((g) => g.by === 'her' && g.how === 'corrected') && rec('half').glyphs.every((g) => g.by === 'her' && g.how === 'accepted') && rec('hand').glyphs.filter((g) => g.rep > 0).every((g) => g.by === 'page') && rec('hand').cuts[0].before.at.length === 3, JSON.stringify([doc.checked, first.map((g) => [g.by, g.how, g.moved])]));
      await at('#/cuts');
      check('P41 the page of cuts says what is kept', /1 corrected by you \(2 letters moved\)/.test(await page.textContent('#cutSaid')) && /4 accepted as cut/.test(await page.textContent('#cutSaid')), await page.textContent('#cutSaid'));
      // a finished list is not what comes next
      await at('#/capture');
      await page.waitForFunction(() => /letters cut out/.test(document.getElementById('wordCut').textContent), null, { timeout: 60000 }).catch(() => {});
      const next = await page.evaluate(() => ({ h: document.querySelector('#wordNext h2').textContent, w: [...document.querySelectorAll('#wordNext .hd-words li > span:first-child')].map((x) => x.textContent), few: document.getElementById('wordLetters').textContent }));
      check('P41 with her last list finished, the next one is the twelve she asked for, and the letters short and the capitals to go are counted', next.h === 'The next 12 words' && next.w.join(' ') === ASKED_WORDS.slice(0, 12).join(' ') && /q 0/.test(next.few) && /Capitals: 0 of 26 have begun 3 different words; 78 words to go/.test(next.few), JSON.stringify(next));
      // the chooser
      const ready = async (ch) => { await page.waitForFunction((x) => document.getElementById('chooseLetter').value === x && document.querySelector('.hd-choose-card') && !/measuring/.test(document.getElementById('chooseStatus').textContent) && document.querySelectorAll('#chooseFamily [data-family]').length > 0, ch, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(700); };
      const look = () => page.evaluate(() => ({ fam: [...document.querySelectorAll('#chooseFamily [data-family]')].map((x) => x.dataset.family).join(''), here: (document.querySelector('#chooseFamily [aria-current]') || { dataset: {} }).dataset.family, inked: [...document.querySelectorAll('#chooseFamily [data-family]')].filter((x) => { const c = x.querySelector('canvas'); if (c.width < 10) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 120) n++; return n > 60; }).map((x) => x.dataset.family).join(''),
        ready: document.getElementById('chooseReady').hidden ? '' : document.getElementById('chooseReady').textContent, forms: document.getElementById('chooseForms').hidden ? '' : document.getElementById('chooseForms').textContent, titles: [...document.querySelectorAll('.hd-choose-card h3')].map((x) => x.textContent), n: [...document.querySelectorAll('.hd-choose-card')].map((x) => Number((/(\d+) of them show/.exec(x.textContent) || [0, 0])[1])), groups: [...document.querySelectorAll('#chooseLetter optgroup')].map((g) => g.label), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
      await at('#/choose/r'); await ready('r');
      const r0 = await look();
      check('P41 r stands with the letters built on the same arch, n m h r b p, drawn side by side; the list is by stroke', r0.fam === 'nmhrbp' && r0.here === 'r' && /n/.test(r0.inked) && /r/.test(r0.inked) && !/p/.test(r0.inked) && r0.groups.slice(0, 2).join() === 'stems,arches' && r0.wide <= 0, JSON.stringify(r0));
      check('P41 r may be more than one form: two groups, how clear they are, and hers to sort', /may be more than one form/.test(r0.forms) && /where 0\.5 is clear/.test(r0.forms) && r0.titles.join('|') === 'lowercase r — form 1 of 2|lowercase r — form 2 of 2' && r0.n.every((k) => k > 0) && r0.ready === '', JSON.stringify(r0));
      const off = await page.isDisabled('#formsSort');
      await page.click('.hd-choose-card[data-form="2"] .hd-choose-words button'); await page.click('.hd-choose-card[data-form="1"] .hd-choose-words button');
      const on = await page.isDisabled('#formsSort');
      await page.click('#formsSort', { timeout: 3000 }).catch(() => {}); await ready('r');
      const r1 = await look(), seeds = await page.evaluate(() => (__hand.settings().formSeeds || {}).r);
      check('P41 tapping one example of each form sorts the rest to them, in her order, and it is kept', off && !on && /sorted to the examples you tapped/.test(r1.forms) && !!seeds && seeds.length === 2 && r1.n.reduce((a, b) => a + b, 0) === r0.n.reduce((a, b) => a + b, 0) && r1.titles.length === 2, JSON.stringify([off, on, r1.forms, seeds, r1.n]));
      await page.click('#formsOne', { timeout: 3000 }).catch(() => {}); await ready('r');
      const r2 = await look();
      check('P41 said to be one form, it is one', r2.titles.join() === 'lowercase r — form 1 of 1' && /You said it is one form/.test(r2.forms), JSON.stringify(r2.titles));
      await at('#/choose/f'); await ready('f');
      const f0 = await look();
      check('P41 a letter with few examples is open like the rest, and how few is said', /lowercase f: only 4 clean examples in your words so far/.test(f0.ready) && /You can choose it now/.test(f0.ready) && f0.fam === 'sfju' && f0.titles.length === 1, JSON.stringify(f0));
      // the inner screen measured since: the chooser brings what was written before to its scale, and the word drawn behind a letter with it
      const sysText = () => page.textContent('#chooseSystem'), before = await sysText();
      await page.evaluate(() => { const s = __hand.settings(); s.calibrations = { ...s.calibrations, '669x951@1': { pxPerMm: 5.5, at: 2, screen: { w: 669, h: 951, dpr: 1 } } }; });
      await at('#/choose/n'); await ready('n'); await page.waitForTimeout(500);
      const scaled = await sysText();
      check('P41 with the inner screen measured, what was written before is brought to its scale, and the page says how many sheets and by how much', !/brought to/.test(before) && /10 sheets were written before that screen was measured/.test(scaled) && /× 0\.945/.test(scaled), JSON.stringify([before, scaled]));
      check('P41 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }
  if (want('P49')) {
    /* The page: a whole session written on it, and what it must leave alone. Pen events are made in the page (thousands a
       stage); that real ones are captured and drawn sample for sample is P1's. */
    await browserRun(overrides, { touch: true, viewport: { width: 951, height: 669 }, body: async ({ page, base, errors }) => {
      const hash = () => page.evaluate(() => location.hash), press = async (sel) => { const was = await hash(); await page.click(sel, { timeout: 4000 }).catch(() => {}); await page.waitForFunction((h) => location.hash !== h, was, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400); };
      const kept = () => page.evaluate(async () => { const made = (await indexedDB.databases()).map((d) => d.name), all = (name, store) => new Promise((res) => { if (!made.includes(name)) { res([]); return; } const o = indexedDB.open(name); o.onerror = () => res(null); o.onsuccess = () => { const db = o.result; if (![...db.objectStoreNames].includes(store)) { db.close(); res([]); return; } const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { db.close(); res(q.result); }; }; }); return { attempts: (await all('em-hand', 'attempts')).length, specimens: (await all('em-hand', 'specimens')).length, sessions: await all('em-hand-page', 'sessions'), settings: localStorage.getItem('hand.settings.v1') }; });
      const ruled = () => page.evaluate(() => { const c = document.querySelector('.hd-rules'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let most = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > most) most = d[i]; return most; });
      const ink = async (o = {}) => {
        const s = await page.evaluate(() => { const r = document.querySelector('.hd-ink').getBoundingClientRect(), c = __hand.page().current; return { ox: r.left, oy: r.top, xh: __hand.surface.xh, base: __hand.surface.baselines, lines: c ? c.lines : [] }; });
        const { strokes } = writePage(s.lines.map((l) => l.split(' ')), { xh: s.xh, level: (i) => (s.base[i] ?? 0) / s.xh, joined: true, ...o });
        await page.evaluate(({ st, ox, oy }) => { const el = document.querySelector('.hd-ink'); for (const q of st) { const ev = (type, p) => el.dispatchEvent(new PointerEvent(type, { pointerType: 'pen', pointerId: 7, clientX: ox + p[0], clientY: oy + p[1], pressure: 0.5, bubbles: true, cancelable: true })); ev('pointerdown', q[0]); for (const p of q.slice(1)) ev('pointermove', p); ev('pointerup', q[q.length - 1]); } }, { st: strokes.slice(0, o.only || strokes.length).map((x) => x.samples.filter((_, i, a) => i % 3 === 0 || i === a.length - 1).map((q) => [q[0], q[1]])), ox: s.ox, oy: s.oy });
        return s;
      };
      await page.goto(`${base}/hand.html#/`);
      await page.waitForFunction(() => window.__hand, null, { timeout: 8000 }).catch(() => {});
      // picks she has made, in the settings where the chooser keeps them
      await page.evaluate(() => __hand.setSettings({ targetPicks: { a: { source: 'one', letter: 'a' } } }));
      const before = await kept();
      await page.evaluate(() => { location.hash = '#/page/3'; }); await page.waitForTimeout(300);
      check('P49 the unruled page cannot be opened first: it leads back to the start', (await hash()) === '#/page', await hash());
      await press('#pageStart');
      const seen = [];
      for (const n of [1, 2, 3]) {
        const at = await hash(), strong = await ruled(), s = await ink(n === 2 ? { rise: (l, i) => (l === 1 && i === 1 ? 0.3 : 0) } : {});
        seen.push({ at, strong, lines: s.lines.length, gap: (s.base[1] - s.base[0]) / s.xh, text: await page.evaluate(() => document.getElementById('pageText').innerText), count: await page.textContent('#drillCount') });
        if (n === 1) {
          await page.evaluate(() => { __inkReset(); __hand.surface.redraw(); });
          seen.raw = await page.evaluate(() => ({ drawn: __inkLog.moveTo + __inkLog.lineTo, curves: __inkLog.curves, samples: __hand.surface.strokes.reduce((a, x) => a + x.samples.length, 0), widths: new Set(__inkLog.widths).size }));
          await page.reload(); await page.waitForTimeout(600);
          seen.back = await page.evaluate(() => ({ at: location.hash, strokes: __hand.surface ? __hand.surface.strokes.length : 0, count: document.getElementById('drillCount').textContent }));
        }
        await press('#btnScore');
      }
      check('P49 one press after another: ruled, then faint, then no lines at all, four x-heights apart, the same sentence', seen.map((x) => x.at).join() === '#/page/1,#/page/2,#/page/3' && seen[0].strong > 2 * seen[1].strong && seen[1].strong > 20 && seen[2].strong === 0 && Math.abs(seen[0].gap - 4) < 1e-6 && new Set(seen.map((x) => x.text)).size === 1 && seen[0].lines >= 3 && seen.every((x) => x.count === `${x.lines} / ${x.lines} lines`), JSON.stringify(seen.map(({ text, ...x }) => x)));
      check('P49 the ink is the pen\'s own samples here too, and a reload in the middle loses none of it', !!seen.raw && seen.raw.samples > 200 && seen.raw.drawn === seen.raw.samples && seen.raw.curves === 0 && seen.raw.widths === 1 && seen.back.at === '#/page/1' && seen.back.strokes > 20 && seen.back.count === seen[0].count, JSON.stringify([seen.raw, seen.back]));
      const after = await kept(), rec = (after.sessions || [])[0] || { stages: [] };
      check('P49 a session is kept as its three pages, and nothing of it among the attempts or the specimens', rec.stages.map((x) => x.rules).join() === 'ruled,faded,none' && after.attempts === 0 && after.specimens === 0 && after.sessions.length === 1, JSON.stringify([after.attempts, after.specimens, rec.stages.map((x) => x.rules)]));
      check('P49 the settings, where the chosen letters are, are the same to the byte', before.settings === after.settings && /"targetPicks":\{"a"/.test(after.settings));
      const told = await page.evaluate(() => ({ at: location.hash, fails: [...document.querySelectorAll('.hd-page-verdict')].map((x) => x.dataset.fails), text: document.getElementById('pageStages').innerText, drawn: [...document.querySelectorAll('.hd-page-stage canvas')].map((c) => c.height) }));
      check('P49 the page read back: the one word put 0.3 too high on faint lines is the one line too close, said in words', told.fails.join() === '0,1,0' && /Line 2 is too close to the line above/.test(told.text) && told.drawn.every((h) => h > 100) && !/score/i.test(told.text), JSON.stringify([told.at, told.fails]));
      await page.evaluate(() => { location.hash = '#/progress/page'; }); await page.waitForTimeout(400);
      const ch = await page.evaluate(() => ({ figs: [...document.querySelectorAll('#progPageCharts svg.hd-chart')].map((x) => x.dataset.page), stages: new Set([...document.querySelectorAll('#progPageCharts circle')].map((x) => x.dataset.stage)).size, touch: document.querySelector('[data-page="closest"] [data-touch]')?.dataset.touch, scores: getComputedStyle(document.getElementById('progCharts')).display }));
      check('P49 week by week: the raw measurements, a line a stage, the 3.9 where lines touch, and no score', ch.figs.join() === 'drift,closest,pitch,space' && ch.stages === 3 && ch.touch === '3.9' && ch.scores === 'none', JSON.stringify(ch));
      // a session left for more than half an hour begins again at the ruled page, its ink kept
      await page.evaluate(() => { location.hash = '#/page'; }); await page.waitForTimeout(300);
      await press('#pageStart'); await ink(); await press('#btnScore'); await ink({ only: 6 });
      await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('hand.page.v1')); s.lastAt -= 31 * 60000; localStorage.setItem('hand.page.v1', JSON.stringify(s)); location.hash = '#/page'; });
      await page.reload(); await page.waitForTimeout(500);
      await press('#pageStart');
      const fresh = await hash(), left = (await kept()).sessions.find((x) => x.unfinished);
      check('P49 after half an hour away the next one starts at the ruled page, and what was left unfinished is kept', fresh === '#/page/1' && !!left && left.stages.length === 1 && left.unfinished[0].stage === 2 && left.unfinished[0].strokes.length === 6 && (await page.evaluate(() => __hand.surface.strokes.length)) === 0, JSON.stringify([fresh, left && left.unfinished.map((x) => x.strokes.length)]));
      // an ordinary drill after it has its own ruling back
      await page.evaluate(() => { location.hash = '#/drill/L1/i'; }); await page.waitForTimeout(400);
      const d = await page.evaluate(() => ({ gap: (__hand.surface.baselines[1] - __hand.surface.baselines[0]) / __hand.surface.xh, text: document.getElementById('pageText').hidden, ask: document.getElementById('drillAsk').textContent }));
      check('P49 a letter drill opened next has its own ruling and its own words', Math.abs(d.gap - 3.6) < 1e-6 && d.text && /write i × 8/.test(d.ask), JSON.stringify(d));
      check('P49 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P50')) {
    /* The context slots and the slant on the page (docs/hand-slots-plan.md): letters written alone for the classes, words that
       begin with a T, and a main T chosen before slots existed. */
    const surf = { ...surfaceFor(4, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 };
    const words = ['hand', 'half', 'under', 'number', 'river', 'error', 'time', 'linen', 'women', 'little', 'the', 'heron', 'just', 'very', 'cloud', 'vow', 'swampy', 'yoga', 'speck', 'always'].map((w, k) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + k }), { createdAt: 1000 + k }));
    const caps = [['T', 'he'], ['T', 'o'], ['T', 'en'], ['T', 'ime'], ['T', 'ent'], ['F', 'elt'], ['E', 'dit']].map(([c, r], i) => capitalWord(c, r, surf, 70 + i, 2000 + i).sp), lib = [...aloneLetters(), ...words, ...caps];
    const main = { letter: 'T', form: 1, date: '2026-12-31', source: 'one', glyph: 'w-The-2000/0/0', word: 'The', at: 0, params: { targetTop: 1.9, scaleY: 1, shearDeg: 17, sheared: true, targetSlant: 17, measured: { slant: 0, top: 1.7 } }, ink: MODELS.T, median: MODELS.T.map((st) => st.map(([u, v]) => [u + v * Math.tan((17 * Math.PI) / 180), v])) };
    const mainS = { ...main, letter: 'S', glyph: 'w-Sun-1/0/0', word: 'Sun', ink: MODELS.S || MODELS.s, median: MODELS.T };
    // an i chosen before its foot was kept, and a j, from words on the page (hand-foot.js)
    const KC = await import(NODE_MOD['hand-cut.js'] || here('hand-cut.js')), LM = await import(NODE_MOD['hand-models.js'] || here('hand-models.js')), learned = await LM.learnModels(lib), stems = (w, ch) => { const sp = KC.withCuts(lib.find((x) => x.text === w), learned), rec = sp.glyphs.find((r) => r.ch === ch && !r.flagged), ink = KC.trimJoins(KC.glyphUnit(sp, rec), rec.i ? 0.3 : 0, 0.25).strokes.map((st) => st.uv.map((p) => p.map((v) => Math.round(v * 1000) / 1000))); return { ...main, letter: ch, glyph: `${sp.id}/${rec.rep}/${rec.i}`, word: w, at: rec.i, ink, median: ink }; }, mainI = stems('time', 'i'), mainJ = stems('just', 'j');
    await browserRun(overrides, { touch: true, viewport: { width: 890, height: 626 }, settings: { keySeen: true, targetPicks: { T: main, S: mainS, i: mainI, j: mainJ } }, body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/`);
      await page.evaluate((list) => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { const t = e.target.result.transaction('specimens', 'readwrite'); for (const x of list) t.objectStore('specimens').put(x); t.oncomplete = res; }; }), lib);
      await page.reload(); await page.evaluate(() => __hand.recut());
      const drawn = (sel) => page.evaluate((x) => { const c = document.querySelector(x); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; }, sel);
      const look = () => page.evaluate(() => ({ slots: [...document.querySelectorAll('#chooseSlots [data-slot]')].map((x) => ({ key: x.dataset.slot, own: 'own' in x.dataset, n: Number((x.textContent.match(/(\d+) clean/) || [])[1]), says: x.querySelector('figcaption').textContent })), say: document.querySelector('#chooseSlots .hd-ideal-say')?.textContent, head: document.getElementById('idealHead').textContent, words: [...new Set([...document.querySelectorAll('#idealGrid .hd-ideal-cap:first-of-type')].map((x) => x.textContent.split(' ')[0]))], own: __hand.settings().targetSlots, picks: JSON.stringify(__hand.settings().targetPicks), over: document.documentElement.scrollWidth - innerWidth }));
      const ready = () => page.waitForFunction(() => document.querySelector('#chooseSlots [data-slot]') && document.querySelector('#idealGrid button') && /looked at/.test(document.getElementById('idealSay').textContent), null, { timeout: 60000 });
      await page.evaluate(() => { location.hash = '#/choose/T'; }); await ready(); await page.waitForTimeout(600);
      const a = await look();
      check('P50 under T, the slots its words hold, each already using the main T: nothing to answer, nothing stored', a.slots.length >= 2 && a.slots.every((x) => !x.own && x.says === 'your main T' && x.n >= 4) && a.slots.reduce((t, x) => t + x.n, 0) >= 16 && /Every slot uses your main T/.test(a.say) && /only the letter after it differs/.test(a.say) && JSON.stringify(a.own) === '{}' && JSON.parse(a.picks).T.glyph === main.glyph, JSON.stringify(a.slots));
      check('P50 each slot draws the form it uses beside what she usually writes there', await drawn('[data-slot-form="0"]') > 40 && await drawn('[data-slot-usual="0"]') > 40);
      const again = JSON.parse(a.picks), same = ({ params: _p, median: _m, ...e }) => JSON.stringify(e), high = Math.max(...again.T.median.flat().map((q) => q[1]));
      check('P50 the T and S chosen before Jan 1 are read again when the chooser opens: the example, its word, date and ink are the same, to the byte; the S is not turned any more', same(again.T) === same(main) && same(again.S) === same(mainS) && again.T.params.reading === 2 && Math.abs(high - again.T.params.targetTop) < 0.01 && again.S.params.sheared === false, JSON.stringify([again.T.params, again.S.params]));
      const feet = (ch, was) => { const { foot, ink, ...e } = again[ch], { ink: old, ...o } = was; return { foot, ends: ink[0].length - old[0].length, held: JSON.stringify(ink.map((st, i) => st.slice(0, old[i].length))) === JSON.stringify(old), same: same(e) === same(o) }; }, fi = feet('i', mainI), fj = feet('j', mainJ);
      check('P50 an i chosen before gets its last foot back from the word it came from, and a j gets nothing; both are the same letter, example, word and date, and hold every point they held', fi.held && fi.same && fi.foot?.added > 2 && fi.ends === fi.foot.added && fj.held && fj.same && fj.foot?.added === 0 && fj.ends === 0, JSON.stringify([fi, fj]));
      const key = a.slots[1].key, after = key.split('>')[1];
      await page.click(`[data-slot-edit="${key}"]`, { timeout: 4000 }).catch(() => {}); await ready(); await page.waitForTimeout(400);
      const b = await look();
      check('P50 a slot opened shows only the letters written in it, and still nothing is changed', /for one slot/.test(b.head) && b.words.length > 0 && b.words.every((w) => after.includes(w[1])) && JSON.stringify(b.own) === '{}', JSON.stringify([key, b.head, b.words]));
      await page.click('#idealGrid li:first-child button', { timeout: 4000 }).catch(() => {}); await page.click('#idealTake', { timeout: 4000 }).catch(() => {}); await page.waitForSelector('#chooseSlots [data-own]', { timeout: 8000 }).catch(() => {});
      const c = await look(), spec = JSON.parse(await page.evaluate(() => __hand.specText())), T = spec.letters.find((e) => e.letter === 'T');
      check('P50 taken, that slot alone has its own form; the main T and every other slot are as they were, to the byte', c.slots.filter((x) => x.own).map((x) => x.key).join() === key && c.picks === a.picks && /1 slot has its own form/.test(c.say) && Object.keys(c.own.T || {}).join() === key, JSON.stringify([c.say, Object.keys(c.own.T || {})]));
      check('P50 the file holds the main T and, in that slot only, the other', spec.version === 3 && T.glyph === main.glyph && T.slots.filter((x) => x.form).map((x) => `${x.before}>${x.after}`).join() === key && T.slots.filter((x) => !x.form).length >= a.slots.length - 1, JSON.stringify(T && T.slots.map((x) => [x.before, x.after, x.n, !!x.form])));
      await page.click('#idealSlotOff', { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(300);
      await page.reload(); await ready();
      const d = await look();
      check('P50 opened again it is still there, and the page is back on the main T', d.slots.filter((x) => x.own).length === 1 && /your ideal capital T/.test(d.head) && d.picks === a.picks);
      await page.click(`[data-slot-main="${key}"]`, { timeout: 4000 }).catch(() => {}); await page.waitForFunction(() => document.querySelector('#chooseSlots [data-slot]') && !document.querySelector('#chooseSlots [data-own]'), null, { timeout: 8000 }).catch(() => {});
      const e = await look(), spec2 = JSON.parse(await page.evaluate(() => __hand.specText()));
      check('P50 put back, it is the main T again, on the page and in the file', e.slots.every((x) => !x.own) && e.picks === a.picks && spec2.letters.find((x) => x.letter === 'T').slots.every((x) => !x.form), JSON.stringify(e.slots));
      // what the slots are, and what the slant does
      await page.click('a[href="#/picks"]'); await page.waitForSelector('#picksShear figure, #picksShear p', { timeout: 30000 }); await page.waitForFunction(() => /Measured as/.test(document.getElementById('picksTarget').textContent), null, { timeout: 30000 }); await page.waitForFunction(() => document.querySelector('[data-both]'), null, { timeout: 30000 }).catch(() => {}); await page.click('#picksRest summary'); await page.waitForTimeout(200);
      const p = await page.evaluate(() => ({ two: document.getElementById('picksTwo').textContent, both: [...document.querySelectorAll('[data-both]')].map((x) => [...x.children].map((c) => c.textContent)), small: [...document.querySelectorAll('[data-slots-of="t"] tr[data-slot]')].map((x) => [x.dataset.slot, Number(x.children[1].textContent)]), smallSays: document.querySelector('[data-slots-of="t"]').textContent, of: [...document.querySelectorAll('#picksSlots > [data-slots-of]')].map((x) => x.dataset.slotsOf).join(''), rows: [...document.querySelectorAll('[data-slots-of="T"] tr[data-slot]')].map((x) => [x.dataset.slot, Number(x.children[1].textContent)]), shear: [...document.querySelectorAll('[data-shear]')].map((x) => [x.dataset.shear, x.querySelectorAll('path[data-way]').length, x.querySelector('figcaption').textContent]), basis: document.getElementById('picksTarget').textContent, would: [...document.querySelectorAll('[data-would]')].map((x) => [...x.children].map((c) => c.textContent)), left: document.getElementById('picksLeft').textContent, stems: [document.getElementById('picksStems').textContent, document.querySelectorAll('[data-stem-of]').length], ends: document.getElementById('picksEnds').textContent, feet: [...document.querySelectorAll('[data-foot-of]')].map((x) => [x.dataset.footOf, x.querySelectorAll('path[data-foot]').length, x.querySelector('figcaption').textContent]), over: document.documentElement.scrollWidth - innerWidth, picks: JSON.stringify(__hand.settings().targetPicks) }));
      check('P50 small t, f, r and s first, each with its slots, how many examples each holds and its neighbours counted one at a time; the capitals below, the same as under the letter', p.of === 'tfrs' && a.slots.every((x) => p.rows.some(([k, n]) => k === x.key && n === x.n)) && p.small.length >= 3 && p.small.some(([k]) => k.startsWith('start>')) && p.small.some(([k]) => !k.startsWith('start>')) && /By the letter before: .*first in the word \d+/.test(p.smallSays) && /By the letter after: /.test(p.smallSays), JSON.stringify([p.of, p.rows, p.small]));
      const grid = await page.evaluate(() => ({ head: [...document.querySelectorAll('[data-slots-of="t"] [data-grid] thead th')].slice(1).map((x) => x.textContent), rows: [...document.querySelectorAll('[data-slots-of="t"] [data-grid] tbody tr')].map((x) => [x.children[0].textContent, ...[...x.children].slice(1).map((c) => Number(c.textContent))]), classes: document.getElementById('picksClasses').textContent, over: document.documentElement.scrollWidth - innerWidth }));
      check('P50 above them the cells of the small t as a table, the letter before down the side and the letter after across, every clean example in one; and how the letters are grouped, from her words', grid.head.length >= 2 && grid.head.some((x) => /^before .*\bh\b/.test(x)) && grid.rows.some(([r]) => r === 'first in the word') && grid.rows.flatMap((r) => r.slice(1)).reduce((x, n) => x + n, 0) === p.small.reduce((x, [, n]) => x + n, 0) && /Derived from your words/.test(grid.classes) && /left at .*: [a-z ]*\bo\b/.test(grid.classes) && /climbs to/.test(grid.classes) && /\d+ of \d+ clean letters stand beside one with no class/.test(grid.classes) && grid.over <= 0, JSON.stringify(grid));
      const copied = await page.evaluate(async () => { let got = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { got = x; } } }); document.getElementById('picksCopy').click(); await new Promise((r) => setTimeout(r, 400)); return got; });
      check('P50 one slant or two: the comparisons, both targets and every choice under each, on the page and in what is copied, with small t first there; nothing is changed by looking', /Straight against arch: l t i and m n/.test(p.two) && /What is left by the middle half is in your writing/.test(p.two) && /Two: i f r h l j t k \d+\.\d°/.test(p.two) && p.both.length === 4 && p.both.some((x) => x[0] === 'i' && x[1] === 'straight' && /^[+-]\d/.test(x[4]) && /^[+-]\d/.test(x[5]) && x[4] !== x[5]) && /^t, \d+ cells? of \d+ with 8 or more:\n/.test(copied) && /\nt: \d+ clean examples in \d+ slots/.test(copied) && /\nThe classes:\n {2}Derived from your words/.test(copied) && /\nr: \d+ clean/.test(copied) && /One slant, or two:/.test(copied) && / {2}i \(straight\): stem/.test(copied) && p.picks === a.picks, JSON.stringify([p.two.slice(0, 900), p.both, copied.slice(0, 500)]));
      if (process.env.SHOT_TWO) { await (await page.$('#picksTwo')).screenshot({ path: process.env.SHOT_TWO }); await (await page.$('[data-slots-of="t"]')).screenshot({ path: process.env.SHOT_TWO.replace('.png', '-t.png') }); }
      check('P50 the T, whose stem she wrote upright, stands beside itself as written, with what the slant rests on said and the letters left alone; nothing is changed by looking', p.shear.length === 1 && p.shear[0][0] === 'T' && p.shear[0][1] === 2 && /its stem leaned -?0\.\d°, turned \+2\d\.\d° to 2\d\.\d°/.test(p.shear[0][2]) && /^S: no stem to read/.test(p.left) && /Nothing below has been applied/.test(p.basis) && /Capitals: -?\d+\.\d°, the middle of \d+ stems?\. /.test(p.basis) && p.would.some(([ch, , now, then]) => ch === 'T' && /^\+2\d/.test(now) && /^[+-]\d+\.\d°$/.test(then)) && /Measured as “stem-2”/.test(p.basis) && p.picks === a.picks, JSON.stringify([p.shear, p.would, p.basis.slice(0, 700)]));
      check('P50 and beside them the i without its last foot and with it, the part that came back drawn apart, and the j that had none to get', p.feet.map((x) => x.slice(0, 2).join()).join(' ') === 'i,3 j,2' && /of its last foot put back, to where the pen turns/.test(p.feet[0][2]) && /nothing to put back/.test(p.feet[1][2]), JSON.stringify(p.feet));
      check('P50 and above them, every chosen letter with whether a stem is read and whether it is turned, and those that were stored ending with the pen going down', p.stems[1] === 4 && /A stem is read in \d of 4 letters/.test(p.stems[0]) && /Round, so none is looked for: S/.test(p.stems[0]) && /i from “time”: 0\.\d\d of its foot is put back/.test(p.ends), JSON.stringify([p.stems, p.ends]));
      if (process.env.SHOT_SLANT) await (await page.$('#picksTarget')).screenshot({ path: process.env.SHOT_SLANT });
      if (process.env.SHOT_FEET) { await page.evaluate(() => document.getElementById('picksFeet').previousElementSibling.scrollIntoView()); await page.screenshot({ path: process.env.SHOT_FEET }); }
      await page.setViewportSize({ width: 466, height: 678 }); await page.waitForTimeout(200);
      const over = [await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)];
      await page.evaluate(() => { location.hash = '#/choose/T'; }); await ready(); over.push((await look()).over);
      // the letter list, handed over from the settings page
      await page.evaluate(() => { location.hash = '#/settings/data'; }); await page.waitForSelector('#dataLetters', { state: 'visible' });
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#dataLetters')]), got = JSON.parse(fs.readFileSync(await dl.path(), 'utf8')), rowsT = got.rows.filter((x) => x[0] === 'T' && x[5]);
      check('P50 the letter list downloads: her letters one to a row, the T’s the page counts, and no ink', /^hand-letters-.*\.json$/.test(dl.suggestedFilename()) && got.format === 'em-hand-letters' && rowsT.length === p.rows.reduce((t, x) => t + x[1], 0) && !('strokes' in got) && /listed \d+ letters, \d+ KB/.test(await page.textContent('#dataStatus')), JSON.stringify([got.rows.length, rowsT.length, await page.textContent('#dataStatus')]));
      const wide = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > innerWidth + 1).map((x) => `${x.tagName.toLowerCase()}#${x.id} ${Math.round(x.getBoundingClientRect().right)}`).slice(0, 4));
      over.push(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
      check('P50 all three fit the outer screen', over.every((x) => x <= 0), `${over.join()} ${wide.join(' | ')}`);
      check('P50 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }
  if (want('P42')) {
    /* One letter as the ideal (docs/hand-ideal-letters-plan.md), on the inner screen held sideways and on the outer one. */
    const surf = { ...surfaceFor(4, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 };
    const lib = ['hand', 'half', 'under', 'number', 'river', 'error', 'time', 'linen', 'women', 'little'].map((w, k) => asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + k }), { createdAt: 1000 + k }));
    const group = { letter: 'e', form: 1, date: '2026-12-30', source: 'words', params: {}, median: MODELS.e };
    await browserRun(overrides, { touch: true, viewport: { width: 890, height: 626 }, settings: { keySeen: true, targetPicks: { e: group } }, body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/`);
      await page.evaluate((list) => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { const t = e.target.result.transaction('specimens', 'readwrite'); for (const x of list) t.objectStore('specimens').put(x); t.oncomplete = res; }; }), lib);
      await page.reload(); await page.evaluate(() => __hand.recut());
      const open = async (ch) => { await page.evaluate((x) => { location.hash = `#/choose/${x}`; }, ch); await page.waitForFunction((x) => document.getElementById('idealHead').textContent.endsWith(` ${x}`) && document.querySelector('#idealGrid button') && /looked at/.test(document.getElementById('idealSay').textContent), ch, { timeout: 60000 }); };
      const look = () => page.evaluate(() => ({ tiles: [...document.querySelectorAll('#idealGrid button')].map((b) => b.dataset.ideal), inked: [...document.querySelectorAll('#idealGrid canvas')].every((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n > 60; }),
        say: document.getElementById('idealSay').textContent, pressed: document.querySelectorAll('#idealGrid [aria-pressed="true"]').length, one: !document.getElementById('idealOne').hidden, over: document.documentElement.scrollWidth - innerWidth, picks: __hand.settings().targetPicks, before: (document.getElementById('chooseIdeal').compareDocumentPosition(document.getElementById('chooseVariants')) & 4) > 0 }));
      await open('n');
      const a = await look();
      check('P42 a letter opens on twelve of her own, drawn, above the groups, with nothing taken and how many read clearly said', a.tiles.length === 12 && new Set(a.tiles).size === 12 && a.inked && a.before && a.pressed === 0 && !a.one && !a.picks.n && /^\d+ of \d+ n’s looked at read clearly as an n\./.test(a.say), JSON.stringify([a.tiles.length, a.inked, a.say]));
      check('P42 a letter chosen as a group before is listed as not yet one letter', /not yet one letter: e/.test(await page.textContent('#chooseLoose')));
      await page.click('#idealGrid li:nth-child(4) button');
      const b = await look(), why = await page.textContent('[data-ideal-why]');
      check('P42 tapped, it is shown in its word with what it could be read as, and still nothing is taken', b.one && b.pressed === 1 && !b.picks.n && /reads clearly as an n|could be read as/.test(why), why);
      await page.click('#idealMore');
      const c = await look();
      check('P42 more like it: the twelve nearest, that one first', c.tiles[0] === a.tiles[3] && c.tiles.length === 12 && c.tiles.join() !== a.tiles.join(), JSON.stringify([a.tiles[3], c.tiles[0]]));
      await page.click('#idealGrid li:nth-child(2) button'); await page.click('#idealTake', { timeout: 3000 }).catch(() => {}); await page.waitForSelector('[data-ideal-chosen]', { timeout: 5000 }).catch(() => {});
      const d = await look(), kept = await page.getAttribute('[data-ideal-chosen]', 'data-ideal-chosen', { timeout: 3000 }).catch(() => null);
      check('P42 taken, it is hers: that very letter, its ink kept, the group of e left as it was, and no group shown as chosen in its place', d.picks.n && d.picks.n.glyph === c.tiles[1] && d.picks.n.source === 'one' && d.picks.n.ink?.length > 0 && kept === c.tiles[1] && JSON.stringify(d.picks.e) === JSON.stringify(group) && await page.evaluate(() => !document.querySelector('.hd-choose-card input:checked')), JSON.stringify([d.picks.n && d.picks.n.glyph, kept]));
      const on = await page.evaluate(() => { const a = document.querySelector('#idealOne a[data-next-letter]'), r = a && a.getBoundingClientRect(); return { to: a && a.getAttribute('href'), tall: r && r.height, line: document.getElementById('chooseProgress').textContent, home: [...document.querySelectorAll('#chooseProgress a[data-next-letter]')].map((x) => x.dataset.nextLetter).join() }; });
      check('P42 under the letter just taken, the next one left is one tap away; e, chosen only as a group, still counts as open', on.to === '#/choose/m' && on.home === 'm' && on.tall >= 24 && /^1 of 26 lowercase decided/.test(on.line) && /1 of them chosen only as a group so far/.test(on.line), JSON.stringify(on));
      await page.click('#idealOne a[data-next-letter]', { timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => document.getElementById('chooseLetter').value === 'm' && document.getElementById('idealHead').textContent.endsWith(' m') && document.querySelector('#idealGrid button'), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(500);
      const there = await page.evaluate(() => ({ ch: document.getElementById('chooseLetter').value, top: document.getElementById('idealHead').getBoundingClientRect().top, past: document.querySelector('#chooseProgress a[data-next-letter]')?.dataset.nextLetter }));
      check('P42 that tap opens the next letter at the place where it is chosen, and passing over it offers the one after', there.ch === 'm' && there.top >= 0 && there.top < 120 && there.past === 'r', JSON.stringify(there));
      await page.reload(); await open('n');
      check('P42 it is still there when the page is opened again', await page.getAttribute('[data-ideal-chosen]', 'data-ideal-chosen', { timeout: 3000 }).catch(() => null) === c.tiles[1]);
      await open('e');
      await page.click('#idealShow [data-show="all"]'); await page.waitForTimeout(100);
      await page.click('#idealGrid li:first-child button'); await page.click('#idealTake', { timeout: 3000 }).catch(() => {}); await page.waitForSelector('[data-ideal-chosen]', { timeout: 5000 }).catch(() => {});
      const e = await look();
      check('P42 one letter taken in place of the group: nothing is left to settle', e.picks.e?.source === 'one' && await page.evaluate(() => !document.getElementById('chooseLoose')));
      await page.setViewportSize({ width: 466, height: 678 }); await open('l');
      const f = await look();
      check('P42 on the outer screen it fits', f.over <= 0 && f.tiles.length > 0, String(f.over));
      check('P42 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }
  if (want('P39')) {
    /* CHECKING THE CUTS (Eva, Dec 30): a word large, its cuts marks ON the ink that slide along the pen's path; lifts shown
       and not asked for; a whole stroke tapped and given to a letter; each letter's shape live; one tap says it is right. */
    const surf = { ...surfaceFor(4, 21), pxPerMm: 5.2, cssWidth: 900, cssHeight: 700 };
    const lib = ['time', 'hand', 'and', 'many', 'the', 'minimum', 'under', 'most'].map((w, k) => ({ ...asWord(surf, w, writeJoined(w, 4, surf, { ...REAL, perRow: 1, seed: 11 + k, lift: w === 'hand' ? (rep, n) => n === 1 : null })), createdAt: 1000 + k }));
    const stored = (page) => page.evaluate(() => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { e.target.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (g) => res(Object.fromEntries(g.target.result.map((x) => [x.text, { cuts: x.cuts || [], models: x.cutModels, glyphs: x.glyphs || [], strokes: JSON.stringify(x.strokes) }]))); }; }));
    await browserRun(overrides, { viewport: { width: 951, height: 669 }, body: async ({ page, base, errors }) => {
      await page.goto(`${base}/hand.html#/diag`); await page.waitForTimeout(300);
      await page.evaluate((list) => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { const t = e.target.result.transaction('specimens', 'readwrite'); for (const x of list) t.objectStore('specimens').put(x); t.oncomplete = res; }; }), lib);
      await page.goto(`${base}/hand.html#/`); await page.reload();
      await page.evaluate(() => __hand.recut());
      const at = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(250); };
      const now = () => page.evaluate(() => { const c = __hand.cuts(); return { hash: location.hash, cuts: c.fix ? [...c.fix.cuts] : [], own: c.fix ? [...c.fix.own] : [], sel: c.sel, stroke: c.stroke, say: document.getElementById('cutSel').textContent, tiles: [...document.querySelectorAll('#cutTiles canvas')].map((x) => x.toDataURL().length + ':' + x.toDataURL().slice(-60)) }; });
      const spot = (n) => page.evaluate((k) => { const c = __hand.cuts(), q = c.fix.walk.pts[k], b = document.getElementById('cutPad').getBoundingClientRect(); return [b.left + c.box.X(q.u), b.top + c.box.Y(q.v)]; }, n);
      const strokeAt = (n) => page.evaluate((k) => { const c = __hand.cuts(), uv = c.copy.rep.strokes.find((x) => x.index === k).uv, [u, v] = uv[uv.length >> 1], b = document.getElementById('cutPad').getBoundingClientRect(); return [b.left + c.box.X(u), b.top + c.box.Y(v)]; }, n);
      await at('#/cuts');
      const go = await page.getAttribute('#cutGo', 'href');
      check('P39 the list of words leads into one written word, large', /^#\/cuts\/[a-z]+\/\d$/.test(go) && (await page.$$('#cutWords a')).length === 8, go);
      await at('#/cuts/time/1');
      const a = await now();
      // every lit pixel of the word lies on the ink, or on a mark that sits on it: no line is drawn across the word
      const stray = await page.evaluate(() => { const cv = document.getElementById('cutPad'), c = __hand.cuts(), k = cv.width / cv.getBoundingClientRect().width, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, pts = c.copy.rep.strokes.flatMap((x) => x.uv.map(([u, v]) => [c.box.X(u) * k, c.box.Y(v) * k])); let n = 0, lit = 0;
        for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) { if (!d[4 * (y * cv.width + x) + 3]) continue; lit++; if (!pts.some(([a, b]) => Math.hypot(a - x, b - y) < 14 * k)) n++; } return { n, lit }; });
      check('P39 the cuts are marks on the ink: nothing at all is drawn away from the word, no line through it', a.cuts.length === 3 && stray.lit > 300 && stray.n === 0, JSON.stringify(stray));
      let [x, y] = await spot(a.cuts[1]);
      await page.mouse.move(x, y); await page.mouse.down();
      for (let n = 1; n <= 12; n++) { const [u, v] = await spot(a.cuts[1] + n); await page.mouse.move(u, v); }
      const during = await now();
      await page.mouse.up();
      const b = await now();
      check('P39 a mark dragged goes along the stroke, sample by sample, the others stay; the letters on both sides change shape while it moves, the others do not',
        b.cuts[1] > a.cuts[1] + 6 && Number.isInteger(b.cuts[1]) && b.cuts[0] === a.cuts[0] && b.cuts[2] === a.cuts[2] && during.tiles[1] !== a.tiles[1] && during.tiles[2] !== a.tiles[2] && during.tiles[0] === a.tiles[0] && during.tiles[3] === a.tiles[3], JSON.stringify([a.cuts, b.cuts]));
      const bar = b.own.find(([, l]) => l === 0), dot = b.own.find(([, l]) => l === 1);
      if (bar) { [x, y] = await strokeAt(bar[0]); await page.mouse.click(x, y); }
      const chosen = await now();
      await page.click('#cutTiles button:nth-child(4)');
      const given = await now();
      check('P39 a tap on a stroke chooses the whole stroke and says whose it is; a tap on a letter gives it to that letter, and no cut moves', !!bar && !!dot && chosen.stroke === bar[0] && /belongs to t/.test(chosen.say) && JSON.stringify(given.own.find(([k]) => k === bar[0])) === JSON.stringify([bar[0], 3]) && given.cuts.join() === b.cuts.join(), JSON.stringify([bar, chosen.say, given.own]));
      await page.click('#cutTiles button:nth-child(1)');
      const own = (await now()).own, cutsNow = (await now()).cuts, want2 = await page.evaluate(() => { const c = __hand.cuts(); return c.fix.cuts.map((k) => [c.fix.walk.pts[k].stroke, c.fix.walk.pts[k].s]); });
      await page.click('#cutSave'); await page.waitForTimeout(250);
      const s1 = await stored(page), next = await now();
      check('P39 one tap says it is right: the cuts are stored as samples of strokes, with whose every dot and bar is, and the next written word is there',
        s1.time.cuts.length === 1 && JSON.stringify(s1.time.cuts[0].at) === JSON.stringify(want2) && JSON.stringify(s1.time.cuts[0].own) === JSON.stringify(own) && cutsNow.length === 3 && next.hash === '#/cuts/time/2', JSON.stringify([s1.time.cuts, next.hash]));
      await page.click('#cutUndo'); await page.waitForTimeout(250);
      const u1 = await stored(page), un = await now();
      await page.keyboard.press('Tab'); await page.keyboard.press('ArrowRight');
      const keyed = await now();
      await page.keyboard.press('Enter'); await page.waitForTimeout(250);
      const s2 = await stored(page);
      check('P39 it can be taken back, and the keys do it all: Tab chooses a cut, an arrow moves it, Enter says it is right', u1.time.cuts.length === 0 && un.hash === '#/cuts/time/1' && un.cuts.join() === a.cuts.join() && keyed.sel === 0 && keyed.cuts[0] > a.cuts[0] && s2.time.cuts.length === 1, JSON.stringify([un.cuts, keyed.cuts]));
      // a pen lift
      await at('#/cuts/hand/1');
      const h0 = await now(), lift = await page.evaluate(() => { const c = __hand.cuts(); return c.fix.cuts.findIndex((k) => c.fix.walk.pts[k].s === 0); });
      if (lift >= 0) { [x, y] = await spot(h0.cuts[lift]); await page.mouse.move(x, y); await page.mouse.down(); for (let n = 1; n <= 24; n++) { const [u, v] = await spot(h0.cuts[lift] + n); await page.mouse.move(u, v); } await page.mouse.up(); }
      const h1 = await now(), order = [];
      for (let n = 0; n < 4; n++) { await page.keyboard.press('Tab'); order.push((await now()).sel); }
      check('P39 a pen lift is a boundary already: it is shown, dragging does not move it, and Tab passes it by', lift === 1 && h1.cuts.join() === h0.cuts.join() && !order.includes(lift) && new Set(order).size === 2, JSON.stringify([lift, order]));
      // every copy of a word at once
      await at('#/cuts/many');
      const label = await page.textContent('#cutAccept');
      await page.click('#cutAccept'); await page.waitForTimeout(300);
      const s3 = await stored(page), many = s3.many.cuts;
      check('P39 all the copies of a word are said to be right in one tap', /4 are right/.test(label) && many.length === 4 && many.every((q) => q.at.length === 3), label);
      await at('#/cuts/the/1'); await page.click('#cutOut'); await page.waitForTimeout(250);
      // leaving: the letters are learned again from what she said, and it holds
      const before = await page.evaluate(() => __hand.models().key);
      await at('#/'); await page.evaluate(() => __hand.recut());
      const s4 = await stored(page), key = await page.evaluate(() => __hand.models().key), first = s4.time.glyphs.filter((g) => g.rep === 0), said = s4.time.cuts[0].at;
      check('P39 what she said is learned from, and is what is cut: new letters, every word cut with them, hers where she put them and never flagged; the ink untouched',
        key !== before && Object.values(s4).every((q) => String(q.models).startsWith(key)) && first.length === 4 && first.every((g) => g.by === 'her' && !g.flagged) && JSON.stringify(first.slice(1).map((g) => [g.pieces[0].stroke, g.pieces[0].from])) === JSON.stringify(said) && s4.the.glyphs.filter((g) => g.rep === 0).every((g) => g.why.join() === 'out') && lib.every((q) => s4[q.text].strokes === JSON.stringify(q.strokes)), JSON.stringify([before, key, said]));
      const node = await (async () => { const M = await import(here('hand-models.js')); const all = await page.evaluate(() => new Promise((res) => { indexedDB.open('em-hand').onsuccess = (e) => { e.target.result.transaction('specimens').objectStore('specimens').getAll().onsuccess = (g) => res(g.target.result); }; })); return (await M.learnModels(all)).key; })();
      check('P39 the letters learned here are the letters any other machine learns from the same words, to the last figure', node === key, `${node} ${key}`);
      check('P39 no page errors', errors.length === 0, errors.join(' | '));
    } });
    /* Measure the screen, then write. */
    await browserRun(overrides, { viewport: { width: 951, height: 669 }, settings: { keySeen: true, calibrations: { '466x678@1': { pxPerMm: 6.165, at: 1, screen: { w: 466, h: 678, dpr: 1 } } } }, body: async ({ page, base, errors }) => {
      const up = () => page.waitForFunction(() => window.__hand && document.getElementById('wordNext').children.length > 0, null, { timeout: 15000 }).catch(() => {});
      await page.goto(`${base}/hand.html#/capture`); await up();
      const words = await page.evaluate(() => [...document.querySelectorAll('#wordNext .hd-words li > span:first-child')].map((x) => x.textContent)), asked = await page.isVisible('#wordCal');
      check('P39 capture begins with the words she asked for, for j q x z f and k', words.join(' ') === 'flax quilt size just silk fabric weft zigzag next major equal dozen', words.join(' '));
      await page.click('#wordGo', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
      const h1 = await page.evaluate(() => location.hash);
      await page.click('#calSkipSession', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
      const h2 = await page.evaluate(() => location.hash);
      await page.evaluate(() => sessionStorage.removeItem('hand.calskip.v2'));                                        // another day
      await page.goto(`${base}/hand.html#/capture`); await page.reload(); await up();
      await page.click('#wordGo', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
      await page.click('#calPlus', { timeout: 3000 }).catch(() => {}); await page.click('#calSave', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500);
      const scale = await page.evaluate(() => __hand.settings().calibrations['669x951@1']);
      await page.click('#calReturn', { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
      const h3 = await page.evaluate(() => location.hash);
      await page.goto(`${base}/hand.html#/capture`); await page.reload(); await up();
      check('P39 on a screen never measured, starting to capture goes to measuring it first; writing without is one tap away; once measured it goes straight to the word and nothing asks again',
        asked && h1 === '#/calibrate' && h2 === '#/capture/word-flax' && scale && scale.pxPerMm > 0 && h3 === '#/capture/word-flax' && !(await page.isVisible('#wordCal')), JSON.stringify([asked, h1, h2, h3, scale]));
      check('P39 no page errors (measuring first)', errors.length === 0, errors.join(' | '));
    } });
  }

  if (want('P36')) {
    const { parseBuild, buildLine } = await import(here('hand-version.js'));
    const committed = parseBuild(fs.readFileSync(path.join(REPO, 'hand-build.js'), 'utf8')), { code } = committed;
    await browserRun(overrides, { viewport: { width: 466, height: 678 }, body: async ({ page, base, errors }) => {
      const shown = () => page.waitForFunction(() => document.querySelector('.hd-view:not([hidden])'), null, { timeout: 8000 }).catch(() => {});   // the note is part of the view, shown once the store has opened
      const state = async () => { await shown(); return page.evaluate(() => ({ home: document.getElementById('homeBuild').textContent, diag: document.getElementById('diagBuild').textContent,
        note: document.getElementById('updateNote').getClientRects().length ? document.getElementById('updateText').textContent : null, view: location.hash || '#/', mark: window.__mark === 1 })); };
      const ready = () => page.waitForFunction(() => window.__hand && /code /.test(document.getElementById('homeBuild').textContent), null, { timeout: 8000 }).catch(() => {});
      await page.goto(`${base}/hand.html#/`); await ready();
      const first = await state();
      await page.reload(); await ready();
      const second = await state();
      check('P36 home names the running build at its foot; an open of a browser that already holds data says it was updated, once',
        first.home === buildLine(committed) && first.home.includes(code) && /^Hand updated\./.test(first.note || '') && second.note === null, JSON.stringify({ first, second }));
      await page.evaluate(() => localStorage.setItem('hand.build.v1', JSON.stringify({ code: '000000000000', commit: null })));
      await page.reload(); await ready();
      const changed = await state();
      check('P36 a changed build is named with the one before it', (changed.note || '').includes(`code ${code} (it was code 000000000000)`), String(changed.note));
      await page.goto(`${base}/hand.html#/diag`);
      await page.waitForFunction(() => document.getElementById('diagPen').childElementCount > 0, null, { timeout: 8000 }).catch(() => {});
      const top = await page.evaluate(() => { const y = (id) => document.getElementById(id).getBoundingClientRect(); return { line: y('diagBuild').bottom, copy: y('diagCopy').top, text: document.getElementById('diagBuild').textContent }; });
      await page.locator('#diagCopy').click();
      const report = await page.evaluate(() => window.__hand.lastDiagReport || '');
      check('P36 diagnostics shows it at the top, above "copy report", and the copied report carries it on its second line',
        top.text.includes(code) && top.line <= top.copy && report.split('\n\n')[1] === `BUILD: commit not stamped · built not stamped · host not stamped · code ${code} of ${committed.codeAt}`, JSON.stringify({ top, second: report.split('\n\n')[1] }));
      // the server moves on while the app sits resumed: a Home Screen app is not reloaded by iOS on its own
      let served = { code: 'cccccccccccc', commit: 'c'.repeat(40), builtAt: '2026-12-27T12:00:00.000Z', host: 'Netlify' };
      await page.route('**/hand-build.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: `export const BUILD = ${JSON.stringify(served)};\n` }));
      const resume = () => page.evaluate(() => { window.__mark = 1; document.dispatchEvent(new Event('visibilitychange')); });
      await page.goto(`${base}/hand.html#/lessons`); await page.waitForSelector('#lessonList li');
      await resume(); await page.waitForTimeout(600);
      const away = await state();
      check('P36 resumed away from home with a newer build on the server: nothing reloads under her', away.mark && away.view === '#/lessons' && away.home.includes(code), JSON.stringify(away));
      await page.locator('[data-view="lessons"] a[data-up]').click();
      await page.waitForFunction(() => !window.__mark && window.__hand && /cccccccccccc/.test(document.getElementById('homeBuild').textContent), null, { timeout: 8000 }).catch(() => {});
      const home = await state();
      check('P36 back home the newer build is applied: the page reloads, names it and says it updated', !home.mark && home.home === buildLine(served) && /ccccccc \(it was code /.test(home.note || ''), JSON.stringify(home));
      served = { ...served, code: 'dddddddddddd', commit: 'd'.repeat(40) };
      await resume(); await page.waitForFunction(() => !window.__mark && /dddddddddddd/.test(document.getElementById('homeBuild').textContent), null, { timeout: 8000 }).catch(() => {});
      const applied = await state();
      check('P36 resumed on home it applies at once', !applied.mark && applied.home.includes('dddddddddddd'), JSON.stringify(applied));
      // a reload that did not bring the newer build (a saved copy answered): said on screen, never a loop
      served = { ...served, code: 'eeeeeeeeeeee', commit: 'e'.repeat(40) };
      await page.evaluate(() => sessionStorage.setItem('hand.reload.v1', 'eeeeeeeeeeee'));
      await resume(); await page.waitForTimeout(800);
      const stuck = await state();
      check('P36 a newer build already reloaded for once is not reloaded for again: home says it is there, on screen', stuck.mark && /newer version/.test(stuck.note || ''), JSON.stringify(stuck));
      check('P36 no page errors', errors.length === 0, errors.join(' | '));
    } });
  }
}

/* ---------------------------------------------------- negative control */
const MUTANTS = [
  { id: 'the-page-never-looks-for-the-foot', file: 'hand.js', breaks: ['P50'], from: "restoreFeet(r.picks, r.slots, choose.glyphs, choose.sys);", to: "restoreFeet(r.picks, r.slots, new Map(), choose.sys);" },
  { id: 'a-slot-writes-over-the-main-form', file: 'hand.js', breaks: ['P50'], from: "    if (ideal.slot) { slots.take(ch, ideal.slot, entry); return; }\n", to: "" },
  { id: 'a-slot-shows-every-letter', file: 'hand.js', breaks: ['P50'], from: "const at = ideal.ch === ch ? ideal.slot : null, id", to: "const at = null, id" },
  { id: 'the-file-leaves-the-slots-out', file: 'hand.js', breaks: ['P50'], from: "{ own: settings.targetSlots, slots:", to: "{ own: {}, slots:" },
  { id: 'the-unruled-page-keeps-its-rules', file: 'hand.js', breaks: ['P49'], from: "      if (how === 'none') return;\n", to: '' },
  { id: 'a-page-writes-the-settings', file: 'hand.js', breaks: ['P49'], from: "  const { n, lines } = current.page, geom", to: "  settings.lastPage = Date.now(); store.saveSettings(settings);\n  const { n, lines } = current.page, geom" },
  { id: 'an-unfinished-page-is-thrown-away', file: 'hand-page-view.js', breaks: ['P49'], from: "    if (left.length) {", to: "    if (false) {" },
  { id: 'a-correction-waits-for-the-worker', file: 'hand-check.js', breaks: ["P41"], from: "l.map((x) => x.copy.rep), here.models())", to: "l.map((x) => x.copy.rep), null)" },
  { id: 'every-copy-reads-accepted', file: 'hand-check.js', breaks: ["P41"], from: "saveCopy(right(ck.copy, ck.fix, ck.was)));\n", to: "saveCopy(right(ck.copy, ck.fix, ck.fix)));\n" },
  { id: 'the-inner-screen-is-not-named', file: 'hand.js', breaks: ["P41"], from: "scr.role.role === 'inner' ? 'The inner screen' :", to: "" },
  { id: 'the-chooser-is-not-told-the-scales', file: 'hand.js', breaks: ["P41"], from: "const calibrations = settings.calibrations || {}, sys", to: "const calibrations = {}, sys" },
  { id: 'a-thin-letter-is-not-said', file: 'hand.js', breaks: ["P41"], from: "$('chooseReady').hidden = at.get(ch).ready;", to: "$('chooseReady').hidden = true;" },
  { id: 'the-family-is-not-drawn', file: 'hand.js', breaks: ["P41"], from: "    else if (cv) drawForms(", to: "    else if (false) drawForms(" },
  { id: 'her-examples-are-not-kept', file: 'hand.js', breaks: ["P41"], from: "settings.formSeeds = s; store.saveSettings(settings);", to: "" },
  { id: 'opening-does-not-mark-the-sheets', file: 'hand.js', breaks: ["P40"], from: "progressReady.then(() => store.settleSpecimens()).catch(() => {});", to: "progressReady.catch(() => {});" },
  { id: 'the-chooser-does-not-say-it-is-unsettled', file: 'hand.js', breaks: ["P40"], from: "const back = ch && redo.includes(ch) ?", to: "const back = false ?" },
  { id: 'home-does-not-say-what-to-redo', file: 'hand.js', breaks: ["P40"], from: "+ (redo ? ` · ${redo} to choose again` : '');", to: ";" },
  { id: 'the-forms-she-said-still-count', file: 'hand.js', breaks: ["P40"], from: "filter(([ch]) => !off.has(ch)));", to: "filter(() => true));" },
  { id: 'a-pick-without-its-source', file: 'hand.js', breaks: ["P40"], from: "toISOString().slice(0, 10), x.source) };", to: "toISOString().slice(0, 10)) };" },
  { id: 'the-raw-box-does-nothing', file: 'hand.js', breaks: ["P40"], from: "settings.exportRaw = b.checked;", to: "" },
  { id: 'the-report-drops-the-build', file: 'hand.js', breaks: ['P36'], from: " buildReportLine(BUILD), `scribble:", to: " `scribble:" },
  { id: 'an-update-goes-unsaid', file: 'hand.js', breaks: ['P36'], from: "  if (text) showUpdate(text, 'ok',", to: "  if (!text) showUpdate(text, 'ok'," },
  { id: 'a-resumed-app-never-looks', file: 'hand.js', breaks: ['P36'], from: "if (!document.hidden) checkForNewer(); });", to: "if (document.hidden) checkForNewer(); });" },
  { id: 'the-up-link-pushes', file: 'hand.js', breaks: ['P34'], from: "  e.preventDefault();\n  upTo(a.getAttribute('href'));", to: "  return;" },
  { id: 'scoring-pushes-the-review', file: 'hand.js', breaks: ['P34'], from: "goTo(`#/review/${attempt.id}`, { replace: true });", to: "goTo(`#/review/${attempt.id}`);" },
  { id: 'the-chooser-is-off-the-home-list', file: 'hand.html', breaks: ['P34'], from: '        <li><a class="hd-menu-a" href="#/choose"><span class="hd-menu-name">choose the target hand</span><span class="hd-menu-state" id="menuChoose"></span></a></li>\n', to: '        <li hidden><span id="menuChoose"></span></li>\n' },
  { id: 'the-chooser-opens-at-the-first-letter', file: 'hand.js', breaks: ['P34'], from: "(cp.next || have[0] || null)", to: "(have[0] || null)" },
  { id: 'nothing-leads-on-from-a-letter-taken', file: 'hand.js', breaks: ['P42'], from: "${ideal.slot ? '' : nextHere(ch)}", to: "" },
  { id: 'an-ideal-is-taken-by-looking', file: 'hand.js', breaks: ['P42'], from: "  if (tapped) host.scrollIntoView({ block: 'nearest' });", to: "  if (tapped) { const t = $('idealTake'); if (t) t.click(); }" },
  { id: 'more-like-this-shows-the-kinds', file: 'hand.js', breaks: ['P42'], from: "{ ideal.like = x.id; drawIdeal(ch, L);", to: "{ drawIdeal(ch, L);" },
  { id: 'the-chooser-preselects-the-leader', file: 'hand.js', breaks: ['P33'], from: "${picked ? ' checked' : ''}>", to: "${picked || place === 1 ? ' checked' : ''}>" },
  { id: 'a-form-is-called-by-its-letter', file: 'hand-variants.js', breaks: ['P33'], from: "— form ${formNumber(v)} of", to: "— form ${v} of" },
  { id: 'the-capital-beside-the-lowercase', file: 'hand.js', breaks: ['P33'], from: "$('drillGlyph').textContent = prompt.text;", to: "$('drillGlyph').textContent = prompt.variant ? `${prompt.text} ${prompt.variant}` : prompt.text;" },
  { id: 'an-unfinished-form-cannot-be-reopened', file: 'hand.js', breaks: ['P33'], from: "parseVariantId(a) && draftHere()) {", to: "parseVariantId(a) && false) {" },
  { id: 'the-word-shown-without-its-letter-picked-out', file: 'hand.js', breaks: ['P33'], from: "  for (const st of unit.strokes) line(st.uv);\n", to: "" },
  { id: 'a-list-dropped-when-a-class-shifts', file: 'hand.js', breaks: ['P14'], from: "!ws.words.length) return null;", to: "!ws.words.length || ws.classes !== coverNow(specimens).classes.key) return null;" },
  { id: 'isolated-letters-still-asked-for', file: 'hand.js', breaks: ['P14'], from: "SPECIMEN_SETS.filter((set) => set.open).map(", to: "SPECIMEN_SETS.map(" },
  { id: 'a-strike-is-forgotten', file: 'hand.js', breaks: ['P14'], from: "  saveWords({ wordsStruck: [...new Set([...(settings.wordsStruck || []), w])],", to: "  saveWords({ wordsStruck: settings.wordsStruck || []," },
  // (the-word-is-saved-uncut was retired on Dec 27: the capture page cuts and stores any word it finds uncut, so the save's own cut only saves a render)
  { id: 'a-recut-is-not-kept', file: 'hand-recut.js', breaks: ["P14", "P38"], from: "      await store.changeSpecimen(sp.id, (now) => {", to: "      await (async () => {})(sp.id, (now) => {" },
  { id: 'words-are-cut-on-the-page', file: 'hand.js', breaks: ["P38"], from: "      try { r = await recutInWorker(learn); }", to: "      try { by = 'page'; r = await recutAll({ models, learn }); }" },
  { id: 'a-line-is-drawn-through-the-word', file: 'hand-check.js', breaks: ["P39"], from: "ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);", to: "ctx.beginPath(); ctx.rect(x - 1, 0, 2, cv.h);" },
  { id: 'a-lift-can-be-dragged-away', file: 'hand-check.js', breaks: ["P39"], from: "holds: !!best && (!best.lift || ck.sel === best.j),", to: "holds: !!best," },
  { id: 'the-letters-wait-for-the-pointer-to-lift', file: 'hand-check.js', breaks: ["P39"], from: "    g.dir = Math.sign(ck.fix.cuts[ck.sel] - was) || g.dir;\n    drawLarge();", to: "    g.dir = Math.sign(ck.fix.cuts[ck.sel] - was) || g.dir;" },
  { id: 'a-tapped-stroke-is-not-given', file: 'hand-check.js', breaks: ["P39"], from: "    say(''); ck.fix = next; ck.sel = null; drawLarge();\n", to: "    say(''); ck.sel = null; drawLarge();\n" },
  { id: 'what-she-put-right-is-not-learned', file: 'hand-check.js', breaks: ["P39"], from: "    here.changed();\n    return true;", to: "    return true;" },
  { id: 'capture-starts-on-a-screen-never-measured', file: 'hand.js', breaks: ["P39"], from: "if (!calAsked()) return; e.preventDefault(); measureFirst(", to: "return; measureFirst(" },
  { id: 'the-words-asked-for-are-not-first', file: 'hand-coverage.js', breaks: ["P39"], from: "const out = ASKED_WORDS.filter((w) =>", to: "const out = [].filter((w) =>" },
  { id: 'no-worker-and-no-waiting', file: 'hand.js', breaks: ['P38'], from: "while ((surface && surface.writing) || Date.now() - lastInk < 2000);", to: "while (false);" },
  { id: 'the-list-is-dropped-after-a-word', file: 'hand.js', breaks: ['P14'], from: "goTo(ss ? `#/capture/${wordPrompt(ss.next).id}` : '#/capture', { replace: true });", to: "goTo('#/capture', { replace: true });" },
  { id: 'the-saved-variant-loses-its-id', file: 'hand.js', breaks: ['P33'], from: "    ...(prompt.variant ? { variant: prompt.variant } : {}),\n", to: "" },
  { id: 'the-catalogue-card-drops-its-n', file: 'hand.js', breaks: ['P32'], from: '`<span class="hd-cat-v">n ${n}</span>${m < n', to: '`<span class="hd-cat-v"></span>${m < n' },
  { id: 'midpoint-quadratic-smoothing', breaks: ['P2', 'P3', 'P31'], from: 'for (let i = start + 1; i < samples.length; i++) ctx.lineTo(samples[i][0], samples[i][1]);',
    to: 'for (let i = start + 1; i < samples.length; i++) { const a = samples[i - 1], b = samples[i]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }' },
  { id: 'collinear-points-simplified', breaks: ['P2', 'P31'], from: 'for (let i = start + 1; i < samples.length; i++) ctx.lineTo(samples[i][0], samples[i][1]);',
    to: 'for (let i = start + 1; i < samples.length; i++) { if (i % 3 === 1 && i < samples.length - 1) continue; ctx.lineTo(samples[i][0], samples[i][1]); }' },
  { id: 'coalesced-samples-dropped', breaks: ['P5'], from: 'let list = typeof e.getCoalescedEvents === \'function\' ? e.getCoalescedEvents() : null;', to: 'let list = null;' },
  { id: 'pressure-modulates-width', breaks: ['P4'], from: 'ctx.lineWidth = widthPx;   // constant: never pressure, never velocity', to: 'ctx.lineWidth = widthPx * (0.5 + (window.__lastPressure || 0.5));' ,
    also: { from: '      e.pressure,\n', to: '      (window.__lastPressure = e.pressure),\n' } },
  { id: 'touch-accepted-as-ink', breaks: ['P6'], from: "if (e.pointerType === 'pen') return true;", to: "if (e.pointerType === 'pen' || e.pointerType === 'touch') return true;" },
  { id: 'samples-thinned-on-capture', breaks: ['P1'], from: 'for (const c of list) a.samples.push(sampleOf(c));', to: 'for (const c of list) { if (a.samples.length % 4 === 2) continue; a.samples.push(sampleOf(c)); }' },
  { id: 'charts-drawn-at-a-fixed-width', file: 'hand.js', breaks: ['P27'], from: "chartSvg(series, k, { current: SCORING_VERSION, width })", to: "chartSvg(series, k, { current: SCORING_VERSION })" },
  { id: 'lesson-state-keeps-its-column-on-a-phone', file: 'hand.css', breaks: ['P27'], from: "  .hd-item { grid-template-columns: 2.6em 1fr; }\n  .hd-item-state { grid-column: 2; grid-row: auto; text-align: left; }\n", to: "" },
  { id: 'old-attempts-not-rescored', file: 'hand.js', breaks: ['P13'], from: "const { attempts, changed } = rescoreAll(all, { fallbackLimitMs: settings.signatureLimitMs });", to: "const { attempts, changed } = { attempts: all, changed: [] };" },
  { id: 'the-fonts-come-from-a-font-service', file: 'hand.html', breaks: ['P25'], from: '<link rel="stylesheet" href="assets/fonts/hand/hand-fonts.css">', to: '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">' },
  { id: 'capture-pairs-not-shown', file: 'hand.js', breaks: ['P26'], from: "  const pairs = pairReadout(all);", to: "  const pairs = [];" },
  { id: 'the-first-session-is-not-calibrated', file: 'hand.js', breaks: ['P24'], from: "  const calibrating = drill.scoring === 'signature' && !settings.signatureLimitMs;", to: "  const calibrating = false;" },
  { id: 'calibrate-again-does-nothing', file: 'hand.js', breaks: ['P24'], from: "  settings.signatureLimitMs = null; settings.signatureCalibratedAt = null; store.saveSettings(settings);", to: "" },
  { id: 'the-bake-off-keeps-the-ticks', file: 'hand.js', breaks: ['P19'], from: "      const kept = mine.filter((a) => barCrossesAll(a.scores));", to: "      const kept = mine;" },
  { id: 'attempt-left-unstamped', file: 'hand.js', breaks: ['P13'], from: '    scoringVersion: result.version,\n', to: '' },
  { id: 'trend-compares-across-versions', file: 'hand.js', breaks: ['P13'], from: 'const same = before.filter((x) => store.versionOf(x) === v);', to: 'const same = before;' },
  { id: 'pair-read-against-itself', file: 'hand.js', breaks: ['P17'], from: "const r = distinguishability(fb.result.units, pr.units);", to: "const r = distinguishability(fb.result.units, fb.result.units);" },
  { id: 'bakeoff-counts-other-versions', file: 'hand.js', breaks: ['P19'], from: "const mine = list.filter((a) => store.versionOf(a) === SCORING_VERSION);", to: "const mine = list;" },
  { id: 'capture-scores-the-writing', file: 'hand.js', breaks: ['P14'], from: '  if (current.capture) { await saveSpecimen(); return; }\n', to: '' },
  { id: 'daily-target-not-read', file: 'hand.js', breaks: ['P22'], from: "streak(dailyCounts(attempts), settings.dailyTarget, Date.now())", to: "streak(dailyCounts(attempts), 3, Date.now())" },
  { id: 'attempt-carries-no-pressure-flag', file: 'hand.js', breaks: ['P28'], from: "    pressureSupported: inp.pressureSupported,\n    scale: scaleNow(),\n    config: configNow(),\n    input: {", to: "    scale: scaleNow(),\n    config: configNow(),\n    input: {" },
  { id: 'capture-session-carries-no-rate', file: 'hand.js', breaks: ['P28'], from: "  const inp = inputRecord(surface.strokes, surface.stats);\n  const sp = {", to: "  const inp = { ...inputRecord(surface.strokes, surface.stats), sampleRateHz: 240 };\n  const sp = {" },
  { id: 'one-calibration-for-every-screen', file: 'hand.js', breaks: ['P29'], from: "  const { key, w, h, stale } = resolveScreen({", to: "  const { w, h, stale } = resolveScreen({", also: { from: "viewH: view.h, dpr });\n", to: "viewH: view.h, dpr }), key = 'screen';\n" } },
  { id: 'the-outer-screen-refuses-drills', file: 'hand.js', breaks: ['P29'], from: "  const outer = false;   // drills are open on every screen (Eva, Dec 16)\n  $('lessonOuter').hidden = true;", to: "  const outer = scr.role.role === 'outer';\n  $('lessonOuter').hidden = !outer;" },
  { id: 'the-attempt-forgets-its-configuration', file: 'hand.js', breaks: ['P28'], from: "    config: configNow(),\n    input: {", to: "    input: {" },
  { id: 'the-hint-comes-back-after-dismissal', file: 'hand.js', breaks: ['P29'], from: "settings.hintTurnDismissed = true; ", to: "" },
  { id: 'the-page-believes-the-visual-viewport', file: 'hand.js', breaks: ['P35'], from: "  const q = viewProbe.getBoundingClientRect();\n  return { x: 0, y: 0, w: q.width, h: q.height };", to: "  const q = window.visualViewport;\n  return { x: 0, y: 0, w: q.width, h: q.height };" },
  { id: 'only-events-move-the-layout', file: 'hand.js', breaks: ['P35'], from: "  ro.observe(viewProbe); ro.observe($('surfaceHost'));", to: "" },
  { id: 'the-canvas-keeps-the-first-layout', breaks: ['P35'], from: "    state.css = { w: r.width, h: r.height };", to: "    state.css = window.__firstCss = window.__firstCss || { w: r.width, h: r.height };" },
  { id: 'the-rules-drawn-wider-than-the-canvas', breaks: ['P35'], from: "    for (const c of [rules, ink]) {", to: "    for (const c of [rules, ink]) {\n      if (c === ink) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); c.style.width = `${r.width * 0.8}px`; c.style.height = `${r.height}px`; continue; }" },
  { id: 'a-lost-lift-deafens-the-surface', breaks: ['P35'], from: "if (e.pointerType === 'pen' || e.pointerId === state.active.pointerId) cutActive(); else return;", to: "return;" },
  { id: 'the-reported-screen-is-believed', file: 'hand-device.js', breaks: ['P35'], from: "  const stale = !fitsScreen(viewW, viewH, [a, b]);", to: "  const stale = false;" },
  { id: 'an-unmeasured-screen-is-not-asked', file: 'hand.js', breaks: ['P29', 'P35', 'P37'], from: "  const ask = current.view === 'drill' && calAsked() && !(surface && surface.writing);", to: "  const ask = false;" },
  { id: 'write-anyway-is-for-ever', file: 'hand-device.js', breaks: ['P37'], from: "now - skippedAt < SITTING_MS", to: "true" },
  { id: 'a-stroke-does-not-renew-the-sitting', file: 'hand.js', breaks: ['P37'], from: "if (!entering && scr.cal.source !== 'measured' && !calAsked()) skipCal(); ", to: "" },
  { id: 'the-line-is-drawn-and-not-used', file: 'hand.js', breaks: ['P9', 'P37'], from: "creaseFor(scr.key, settings.creases,", to: "creaseFor(scr.key, {}," },
  { id: 'the-capture-forgets-the-fold', file: 'hand.js', breaks: ['P37'], from: "    crease, creaseMm: crease ?", to: "    crease: null, creaseMm: crease ?" },
  { id: 'the-outer-screen-folds', file: 'hand.js', breaks: ['P37'], from: "const folds = touchScreen() && scr.role.role !== 'outer';", to: "const folds = touchScreen();" },
  { id: 'diag-calls-a-measured-fold-assumed', file: 'hand.js', breaks: ['P31'], from: "`${crease.by.toUpperCase()}: ", to: "`ASSUMED: " },
  { id: 'the-specimen-forgets-whose-scale', file: 'hand.js', breaks: ['P35'], from: "    pressureSupported: inp.pressureSupported,\n    scale: scaleNow(),\n    config: configNow(),\n    fields: FIELDS,", to: "    pressureSupported: inp.pressureSupported,\n    config: configNow(),\n    fields: FIELDS," },
  { id: 'a-draft-takes-the-new-scale', file: 'hand.js', breaks: ['P35'], from: "  strokesCal = dr.cal || null;", to: "  strokesCal = null;" },
  { id: 'upright-writing-shows-sideways', file: 'hand.js', breaks: ['P35'], from: "`${key}|${landscape ? 'landscape' : 'portrait'}`", to: "`${key}|landscape`" },
  { id: 'the-ruler-keeps-the-last-screens-scale', file: 'hand.js', breaks: ['P35'], from: "if (scr.key !== keyBefore) enterCalibrate(); else drawRuler();", to: "drawRuler();" },
  { id: 'half-the-screen-by-default', file: 'hand-device.js', breaks: ['P29', 'P35'], from: "  if (panel === 'whole') return whole(fold, by);", to: "" },
  { id: 'a-fold-mid-stroke-keeps-writing', breaks: ['P30'], from: "    if (state.active && state.rect && (Math.abs(r.left - state.rect.left) > 0.01", to: "    if (false && state.active && state.rect && (Math.abs(r.left - state.rect.left) > 0.01" },
  { id: 'a-pointercancel-is-a-sample', breaks: ['P30'], from: "  ink.addEventListener('pointercancel', (e) => { const a = state.active; if (a && e.pointerId === a.pointerId) { e.preventDefault(); cutActive(); } });", to: "  ink.addEventListener('pointercancel', onUp);" },
  { id: 'the-lines-shrink-to-fit-the-panel', breaks: ['P30'], from: "    state.xh = g.xh;", to: "    state.xh = Math.min(g.xh, r.height / (3 * 3.6));" },
  { id: 'drafts-are-not-kept', file: 'hand.js', breaks: ['P30'], from: "  if (entering || current.view !== 'drill' || !surface) return;", to: "  return;" },
  { id: 'a-route-change-wipes-the-draft', file: 'hand.js', breaks: ['P30'], from: "  if (entering || current.view !== 'drill' || !surface) return;", to: "  if (current.view !== 'drill' || !surface) return;" },
  { id: 'the-feedback-waits-when-folded', file: 'hand.js', breaks: ['P30'], from: "  const writing = current.view === 'drill';", to: "  const writing = current.view === 'drill';\n  if (current.view === 'feedback' && scr.role.role === 'outer' && !document.getElementById('drillGate')) document.body.insertAdjacentHTML('beforeend', '<i id=drillGate></i>');" },
  { id: 'folded-home-is-told-not-linked', file: 'hand.js', breaks: ['P30'], from: "    btn.href = `#/drill/${t.lesson.id}/${t.drill.id}`;", to: "    btn.href = modeOf(scr.role.role) === 'phone' ? '#/lessons' : `#/drill/${t.lesson.id}/${t.drill.id}`;" },
  { id: 'diag-states-an-assumed-rate', file: 'hand.js', breaks: ['P31'], from: "`${rate.hz.toFixed(1)} median of", to: "`${(240).toFixed(1)} median of" },
  { id: 'measurements-not-drawn', file: 'hand.js', breaks: ['P21'], from: "MEASURES.filter((k) => meas.measures[k]).map((k) =>", to: "MEASURES.filter(() => false).map((k) =>" },
  { id: 'progress-ignores-the-lesson-filter', file: 'hand.js', breaks: ['P21'], from: "const pick = (a) => !sel.value || String(a.drillKey).startsWith(`${sel.value}/`);", to: "const pick = () => true;" },
];

/* Mutants of hand-score.js, judged by part one's S5. */
const SCORE_MUTANTS = [
  { id: 'a-doubtful-cut-fills-a-slot', file: 'hand-slots.js', breaks: ['S50 the slots are her own classes'], from: "if (g.rec.flagged) { p.flagged++; continue; }", to: "if (g.rec.flagged) p.flagged++;" },
  { id: 'a-slot-goes-by-its-number', file: 'hand-slots.js', breaks: ['S50 a slot is named by its letters'], from: "return c ? [...c.letters, ...(c.capitals || [])].sort().join('') : ''; };", to: "return c ? [...c.letters, ...(c.capitals || [])].sort().join('') + c.id.replace(/./g, (q) => 'abcdefghijklmnopqrstuvwxyz'[q.charCodeAt(0) % 26]) : ''; };" },
  { id: 'a-slot-never-goes-back', file: 'hand-slots.js', breaks: ['S50 every slot is the main form'], from: "const isOwn = (e) => !!e && !e.main;", to: "const isOwn = (e) => !!e;" },
  { id: 'an-end-in-the-air-is-a-foot', file: 'hand-stand.js', breaks: ['S51 an a whose ends', 'S51 an m with two feet'], from: "  let foot = lowest;", to: "  const mids = body.flatMap((uv) => extrema(uv).minima).sort((x, y) => x - y); let foot = mids[mids.length >> 1];" },
  { id: 'a-dash-counts-as-the-letter', file: 'hand-stand.js', breaks: ['S51 an i is measured without'], from: "|| ('ij'.includes(ch) && Math.min(...vs(uv)) >= tall.top)", to: "" },
  { id: 'a-tail-is-where-it-stands', file: 'hand-stand.js', breaks: ['S51 a letter that goes below'], from: "  if (lowest < NEAR[0]) {", to: "  if (false) {" },
  { id: 'a-bowl-counts-as-a-stem', file: 'hand-stand.js', breaks: ['S51 an H has two'], from: "(r) => r.down && r.len", to: "(r) => r.len" },
  { id: 'one-stem-is-enough', file: 'hand-stand.js', breaks: ['S51 an H has two'], from: "TWO_STEMS.includes(ch) ? 2 : 1", to: "1" },
  { id: 'a-round-letter-is-given-a-lean', file: 'hand-stand.js', breaks: ['S51 a letter with no stem'], from: "  if (round.includes(ch)) return null;\n", to: "" },
  { id: 'a-curve-is-a-stem', file: 'hand-stand.js', breaks: ['S51 a letter with no stem'], from: "const STEM_BEND = 0.16;", to: "const STEM_BEND = 9;" },
  { id: 'the-float-is-stretched-too', file: 'hand-choose.js', breaks: ['S51 read again, each stands'], from: "at = standingOf(e.ink, ch), stem", to: "at = { ...standingOf(e.ink, ch), foot: 0 }, stem" },
  { id: 'the-dot-is-stretched-with-the-stem', file: 'hand-choose.js', breaks: ['S51 the dot of an i'], from: "const marks = 'ij'.includes(ch) ?", to: "const marks = false ?" },
  { id: 'an-s-is-stretched-upwards-only', file: 'hand-choose.js', breaks: ['S51 an S is the S'], from: "STEMLESS.includes(ch) ? scaleY : 1,", to: "1," },
  { id: 'reading-again-counts-as-choosing-again', file: 'hand-choose.js', breaks: ['S51 in the file a choice read again'], from: "{ ...cur, params: e.params, median: e.median, ...(e.foot", to: "{ ...cur, history: [{ date: cur.date }], params: e.params, median: e.median, ...(e.foot" },
  { id: 'it-is-read-again-every-time', file: 'hand-choose.js', breaks: ['S51 no choice is changed'], from: " || e.params.reading === READING ||", to: " ||" },
  { id: 'the-foot-follows-the-join', file: 'hand-foot.js', breaks: ['S52'], from: "const stop = Math.min(turn, to);", to: "const stop = to;" },
  { id: 'the-foot-goes-past-the-cut', file: 'hand-foot.js', breaks: ['S52 where the cut'], from: "const stop = Math.min(turn, to);", to: "const stop = turn;" },
  { id: 'a-sinking-join-is-a-foot', file: 'hand-foot.js', breaks: ['S52 the pen turns'], from: "const LEVEL = 0.34;", to: "const LEVEL = 0.01;" },
  { id: 'no-foot-comes-back', file: 'hand-foot.js', breaks: ['S52 an a, m, i, h or u'], from: "  if (!f.add.length) return { ...e, foot };", to: "  return { ...e, foot };" },
  { id: 'every-letter-gets-a-foot', file: 'hand-foot.js', breaks: ['S52 no other letter'], from: "export const FOOTED = 'amihjuf';", to: "export const FOOTED = 'amihjufn';" },
  { id: 'a-foot-from-any-word', file: 'hand-foot.js', breaks: ['S52'], from: "const SAME = 0.0015;", to: "const SAME = 90;" },
  { id: 'a-sheet-measured-again-is-not-found', file: 'hand-foot.js', breaks: ['S52 found again'], from: "if (k > 0.5 && k < 2 && fits(end, k))", to: "if (false)" },
  { id: 'only-her-letters-are-listed', file: 'hand-foot.js', breaks: ['S52 every choice whose ink'], from: "    if (!endsFalling(end)) return null;", to: "    if (!endsFalling(end) || !FOOTED.includes(e.letter)) return null;" },
  { id: 'a-dip-in-the-join-is-a-foot', file: 'hand-foot.js', breaks: ['S52 one that dips'], from: "r.how === 'top' ?", to: "false ?" },
  { id: 'the-list-hides-a-stem', file: 'hand-shear.js', breaks: ['S52 every letter says'], from: "of((r) => r.has != null && !r.turned)", to: "[]" },
  { id: 'the-old-figures-stay-with-the-foot', file: 'hand-foot.js', breaks: ['S52 it is read again'], from: "  return readAgain({ ...e, ink, foot, params: { ...e.params, reading: null,", to: "  return readAgain({ ...e, ink, foot, params: { ...e.params," },
  { id: 'a-new-choice-has-no-foot', file: 'hand-ideal.js', breaks: ['S52'], from: "  return withFoot({ ...specEntry(", to: "  return ((e) => e)({ ...specEntry(" },
  { id: 'the-file-keeps-the-clipped-ink', file: 'hand-choose.js', breaks: ['S52 in the file'], from: "...(e.foot ? { foot: e.foot, ink: e.ink } : {})", to: "" },
  { id: 'a-doubtful-cut-is-listed-as-clean', file: 'hand-index.js', breaks: ['S51 the letter list', 'S51 read back'], from: "flagged ? 0 : 1,", to: "1," },
  { id: 'the-list-holds-words-she-left-out', file: 'hand-index.js', breaks: ['S51 the letter list'], from: "glyphs.filter((g) => !g.rec.why.includes('out'))", to: "glyphs" },
  { id: 'the-class-after-is-the-letter-s-own', file: 'hand-index.js', breaks: ['S51 the letter list'], from: "classAfter(word, i, cc), flagged", to: "classAfter(word, Math.max(0, i - 1), cc), flagged" },
  { id: 'a-new-main-form-drops-the-slots', file: 'hand-choose.js', breaks: ["S50 another main form"], from: "...(cur && cur.slots ? { slots: cur.slots } : {}) });", to: "});" },
  { id: 'the-file-forgets-a-slot-put-back', file: 'hand-choose.js', breaks: ["S50 another main form"], from: "const form = mine ? (mine.main ? null : numbered(mine)) : was ? was.form : null;", to: "const form = mine && !mine.main ? numbered(mine) : was ? was.form : null;" },
  { id: 'the-other-browsers-slot-wins', file: 'hand-store.js', breaks: ["S50 two browsers"], from: "{ ...((theirs || {})[ch] || {}), ...((mine || {})[ch] || {}) };", to: "{ ...((mine || {})[ch] || {}), ...((theirs || {})[ch] || {}) };" },
  { id: 'the-pair-differs-in-height-too', file: 'hand-shear.js', breaks: ["S50 beside each other at one height"], from: "target: p.measured.top * k, slant: null", to: "target: p.measured.top, slant: null" },
  { id: 'a-diagonal-counts-toward-the-slant', file: 'hand-slant.js', breaks: ['S53 every letter that votes', 'S53 no letter without a stem'], from: " && !NO_STEM.includes(ch) && !STEM_DEFS", to: " && !STEM_DEFS" },
  { id: 'a-round-letter-votes', file: 'hand-slant.js', breaks: ['S53 no letter without a stem'], from: " && !STEM_DEFS[STEM].round.includes(ch);", to: ";" },
  { id: 'the-stem-is-read-another-way-unsaid', file: 'hand-stand.js', breaks: ['S53 a stem is read as its name says'], from: "const STEEP = 50;", to: "const STEEP = 42;" },
  { id: 'the-bowl-is-the-stem', file: 'hand-stand.js', breaks: ['S53 in an a, d or q'], from: "bowls: 'adq' }, 'stem-3'", to: "bowls: '' }, 'stem-3'" },
  { id: 'the-slant-is-read-from-whole-letters', file: 'hand-slant.js', breaks: ['S53'], from: "import { stemOf, STEM_DEFS, IN_USE, WHOLE } from './hand-stand.js';", to: "import { STEM_DEFS, IN_USE, WHOLE } from './hand-stand.js';\nimport { slantOf } from './hand-score.js';\nimport { unitFrom } from './hand-choose.js';\nconst stemOf = (st) => { const lean = slantOf(unitFrom(st)); return lean == null ? null : { lean }; };" },
  { id: 'a-sheet-of-words-counts-twice', file: 'hand-slant.js', breaks: ['S53 each letter counts once'], from: "if (!words.has(x.rec)) add(", to: "add(" },
  { id: 'a-doubtful-cut-votes', file: 'hand-slant.js', breaks: ['S53 each letter counts once'], from: "if (!g.rec.flagged) add(ch, unitOf(g)", to: "add(ch, unitOf(g)" },
  { id: 'any-slant-will-do', file: 'hand-slant.js', breaks: ['S53 a letter is never turned by a slant'], from: " && target.def === def ?", to: " ?" },
  { id: 'the-new-slant-is-applied', file: 'hand-stand.js', breaks: ['S53 and nothing is applied'], from: "target: WHOLE, letters: 'stem-1'", to: "target: 'stem-2', letters: 'stem-2'" },
  { id: 'a-held-letter-is-turned', file: 'hand-slant.js', breaks: ['S53 what every choice'], from: "const state = held && s ? 'held' :", to: "const state = held && s ? 'turn' :" },
  { id: 'the-file-does-not-say-how', file: 'hand-choose.js', breaks: ['S53 the file says how'], from: "...(sys.slantRead ? { slantRead:", to: "...(false ? { slantRead:" },
  { id: 'the-shoulder-is-read-too', file: 'hand-stand.js', breaks: ["S54 on strokes", "S54 letters all"], from: "leanBetween(pts, 0.25, 0.75)", to: "leanBetween(pts, 0, 1)" },
  { id: 'words-are-held-against-other-words', file: 'hand-families.js', breaks: ["S54 a word written more"], from: "copy: g ? `${g.sp.id}/${g.rec.rep}` : null", to: "copy: g ? `${g.rec.rep}` : null" },
  { id: 'an-m-is-a-straight-letter', file: 'hand-families.js', breaks: ["S54"], from: "STRAIGHT = 'ifrhljtk', CURVED = 'mpadnbqu'", to: "STRAIGHT = 'ifrhljtkm', CURVED = 'padnbqu'" },
  { id: 'two-slants-are-one', file: 'hand-families.js', breaks: ["S54 every choice"], from: "familyOf(ch) === 'curved' ? curved : lower)", to: "familyOf(ch) === 'curved' ? lower : lower)" },
  { id: 'a-capital-takes-a-small-letters-slant', file: 'hand-families.js', breaks: ["S54 every choice"], from: "(isCap(ch) ? capital : low)", to: "low" },
  { id: 'the-middle-half-is-held-to-the-whole', file: 'hand-families.js', breaks: ["S54 letters all", "S54 every choice"], from: "lean: def === MID ? x.mid : x.whole", to: "lean: x.whole" },
  { id: 'the-h-is-held-against-itself-whole', file: 'hand-families.js', breaks: ["S54 letters all"], from: "whole: arch.lean, mid: arch.mid", to: "whole: arch.lean, mid: arch.lean" },
  { id: 'the-list-holds-the-stem-whole-twice', file: 'hand-index.js', breaks: ["S54 the letter list"], from: "stemOf(ink, ch, MID)", to: "stemOf(ink, ch, STEM)" },
  { id: 'a-doubtful-t-is-counted-beside-a-letter', file: 'hand-slots.js', breaks: ["S54 a small t"], from: "for (const p of slots) if (p.n) {", to: "for (let p of slots) { p = { ...p, n: p.n + p.flagged };" },
  { id: 'the-bar-is-softer-than-her-letters', file: 'hand-page.js', breaks: ['S49'], from: "fails: pairs.filter((p) => p.value <= EXTENT)", to: "fails: pairs.filter((p) => p.value <= 3.7)" },
  { id: 'a-page-that-floats-has-drift', file: 'hand-page.js', breaks: ['S49'], from: "o.w.off = o.d - float;", to: "o.w.off = o.d;" },
  { id: 'the-last-rule-takes-every-line-below-it', file: 'hand-page.js', breaks: ['S49'], from: "if (pitch && y > baselines[last])", to: "if (false)" },
  { id: 'a-late-bar-starts-a-line', file: 'hand-page.js', breaks: ['S49'], from: "else if (Math.abs(fall) > DROP) to = lines.reduce(", to: "else if (Math.abs(fall) > 99) to = lines.reduce(" },
  { id: 'a-gap-is-measured-ink-to-ink-leaning', file: 'hand-page.js', breaks: ['S49'], from: "const x = u - h * tan; if (x < x0)", to: "const x = u; if (x < x0)" },
  { id: 'a-session-never-ends', file: 'hand-page.js', breaks: ['S49'], from: "SESSION_MS = 30 * 60 * 1000", to: "SESSION_MS = 30 * 60 * 60 * 1000" },
  { id: 'the-target-follows-her-record', file: 'hand-page.js', breaks: ['S49'], from: "if (m.touch != null) { const y = f.y(m.touch); out += `<g class=\"hd-chart-target\" data-touch=\"${m.touch}\">", to: "if (m.touch != null) { const y = f.y(Math.min(...vals)); out += `<g class=\"hd-chart-target\" data-touch=\"${Math.min(...vals)}\">" },
  { id: 'the-engine-reads-the-copies', file: 'hand-score.js', breaks: ["S42 writing with copies"], from: "const samples = once(stroke.samples), raw =", to: "const samples = stroke.samples, raw =" },
  { id: 'dropping-copies-is-the-same-reading', file: 'hand-score.js', breaks: ["S7 every scoring version 0", "S42 the measurement chart"], from: "5: 2, 6: 3 };", to: "5: 2, 6: 2 };" },
  { id: 'two-samples-in-one-millisecond-are-one', file: 'hand-samples.js', breaks: ["S42 only a copy is dropped"], from: "    if (k < 0 || !same(out[k], p)) out.push(p);\n", to: "" },
  { id: 'the-stream-is-not-kept', file: 'hand-samples.js', breaks: ["S42 the stream as the phone sent it", "S42 the export leaves"], from: "...(raw ? { raw } : { rawSamples: stream }) };", to: "};" },
  { id: 'storage-keeps-the-copies', file: 'hand-store.js', breaks: ["S42 what is stored"], from: "marked(withoutRepeats(rec)) : withoutRepeats(rec));", to: "marked(rec) : rec);" },
  { id: 'the-raw-stream-is-always-exported', file: 'hand-samples.js', breaks: ["S42 the export leaves"], from: "return on && (raw || rawSamples) ?", to: "return (raw || rawSamples) ?" },
  { id: 'the-rate-counts-the-copies', file: 'hand-device.js', breaks: ["S42 the pen's rate"], from: "const q = once(s.samples || []);", to: "const q = s.samples || [];" },
  { id: 'a-seam-for-every-version', file: 'hand-progress.js', breaks: ["S42 the measurement chart"], from: "(seamAt[`${fr}-${r}`] ||=", to: "(seamAt[`${from}-${v}`] ||=" },
  { id: 'the-break-gives-no-reason', file: 'hand-progress.js', breaks: ["S42 the measurement chart"], from: "why = CHANGED[sm.to];", to: "why = null;" },
  { id: 'a-misfiled-sheet-is-read', file: 'hand-quarantine.js', breaks: ["S43 the sheets asked for", "S43 no one reads them", "S43 the catalogue"], from: "  return misfiled(sp) ? MISFILED_WHY : null;", to: "  return null;" },
  { id: 'any-a-to-j-sheet-is-misfiled', file: 'hand-quarantine.js', breaks: ["S43 the sheets asked for"], from: "sp.createdAt >= MISFILED_DAY[0] && sp.createdAt < MISFILED_DAY[1]", to: "true" },
  { id: 'letters-alone-read-the-misfiled', file: 'hand-alone.js', breaks: ["S43 no one reads them"], from: "sp.strokes.length && !unusable(sp))", to: "sp.strokes.length)" },
  { id: 'forms-read-the-misfiled', file: 'hand-variants.js', breaks: ["S43 no one reads them"], from: "    if (unusable(sp)) continue;\n", to: "" },
  { id: 'the-catalogue-reads-the-misfiled', file: 'hand-catalogue.js', breaks: ["S43 the catalogue"], from: "if (unusable(sp)) { setAside++; continue; }", to: "if (unusable(sp)) setAside++;" },
  { id: 'a-misfiled-sheet-is-not-marked', file: 'hand-store.js', breaks: ["S43 they are kept"], from: "marked(withoutRepeats(rec)) :", to: "withoutRepeats(rec) :" },
  { id: 'old-choices-stay', file: 'hand-quarantine.js', breaks: ["S43 the choices for a to j"], from: "  if (!gone.length) return settings;", to: "  return settings;" },
  { id: 'a-new-choice-is-dropped-too', file: 'hand-quarantine.js', breaks: ["S43 the choices for a to j", "S43 a letter chosen again"], from: "isMisfiledLetter(e.letter) && !e.source;", to: "isMisfiledLetter(e.letter);" },
  { id: 'a-dropped-choice-is-forgotten', file: 'hand-quarantine.js', breaks: ["S43 what was chosen is kept"], from: "targetDropped: joinDropped(settings.targetDropped, out) };", to: "targetDropped: settings.targetDropped || [] };" },
  { id: 'the-file-keeps-a-dropped-choice', file: 'hand-choose.js', breaks: ["S43 the target-hand file"], from: "const stale = base.letters.filter(isDroppedPick),", to: "const stale = []," },
  { id: 'a-choice-does-not-say-its-evidence', file: 'hand-choose.js', breaks: ["S43 a choice made now"], from: "date, source: source || null,", to: "date," },
  { id: 'a-lift-goes-to-the-pair-after', file: 'hand-lifts.js', breaks: ["S44 each lift is placed"], from: "if (g.exit.kind === 'lift') {", to: "if (g.entry.kind === 'lift') {" },
  { id: 'a-dot-is-a-lift', file: 'hand-lifts.js', breaks: ["S44 lifts a word"], from: "liftsOf = (w) => w.ink.splits[0].main.length - 1,", to: "liftsOf = (w) => w.rep.strokes.length - 1," },
  { id: 'an-up-link-always-replaces', file: 'hand-nav.js', breaks: ['S34 an up link to a parent that is an earlier entry'], from: "if (typeof stack[j] === 'string' && normHash(stack[j]) === t) return { go: j - i };", to: "if (false) return { go: j - i };" },
  { id: 'a-push-keeps-the-forward-entries', file: 'hand-nav.js', breaks: ['S34 going back then following'], from: "  else { stack.length = i + 1; stack.push(h);", to: "  else { stack.push(h);" },
  { id: 'a-hole-reads-as-home', file: 'hand-nav.js', breaks: ['S34 a hole'], from: "typeof stack[j] === 'string' && ", to: "" },
  { id: 'the-chooser-offers-a-thin-letter-first', file: 'hand-choose.js', breaks: ["S34 the chooser's progress"], from: "next = left.find((x) => x.ready) || left.find", to: "next = left.find" },
  { id: 'a-group-counts-as-decided', file: 'hand-choose.js', breaks: ['S34 a letter chosen only as a group'], from: "picked: isIdeal(p[ch]), grouped", to: "picked: !!p[ch], grouped" },
  { id: 'a-letter-passed-over-comes-straight-back', file: 'hand-choose.js', breaks: ['S34 the next one is the next left after'], from: "CHOOSE_ORDER.indexOf(after) + 1", to: "0 * CHOOSE_ORDER.indexOf(after)" },
  { id: 'a-thin-letter-is-shut', file: 'hand-choose.js', breaks: ["S34 with only thin"], from: " || left.find((x) => x.n) || null;", to: " || null;" },
  { id: 'an-open-top-is-not-seen', file: 'hand-ideal.js', breaks: ["S48 what a letter could be read as"], from: "export const OPEN = 0.25;", to: "export const OPEN = 9;" },
  { id: 'a-narrow-loop-is-not-seen', file: 'hand-ideal.js', breaks: ["S48 what a letter could be read as"], from: "export const LOOP = 0.01;", to: "export const LOOP = 0.03;" },
  { id: 'the-letter-is-read-leaning', file: 'hand-ideal.js', breaks: ["S48 what a letter could be read as"], from: "const k = Math.tan(rad(slant)), S = strokes", to: "const k = 0, S = strokes" },
  { id: 'a-tails-loop-is-a-bowl', file: 'hand-ideal.js', breaks: ["S48 what a letter could be read as"], from: "rings.filter((r) => (r.v[0] + r.v[1]) / 2 > 0)", to: "rings" },
  { id: 'a-dip-beside-a-bowl-is-a-gap', file: 'hand-ideal.js', breaks: ["S48 what a letter could be read as"], from: "parted = open && (ring < BOWL || gap.depth > TORN);", to: "parted = open;" },
  { id: 'mistaken-for-anything', file: 'hand-ideal.js', breaks: ["S48 a letter nearer to her u"], from: "(among && !among.includes(name)) || ", to: "" },
  { id: 'the-same-sheet-vouches', file: 'hand-ideal.js', breaks: ["S48 the copies written beside it"], from: "if (r.sp === x.g.sp.id) continue; ", to: "" },
  { id: 'the-kinds-are-a-sample', file: 'hand-ideal.js', breaks: ["S48 the letters shown"], from: "next = far.indexOf(Math.max(...far));", to: "next = heads.length * 5;" },
  { id: 'the-newest-only', file: 'hand-ideal.js', breaks: ["S48 they come evenly"], from: "return evenlySpaced(clean, cap).map(", to: "return clean.slice(-cap).map(" },
  { id: 'a-flagged-cut-is-offered', file: 'hand-ideal.js', breaks: ["S48 they come evenly"], from: "const clean = glyphs.filter((g) => !g.rec.flagged).sort(", to: "const clean = [...glyphs].sort(" },
  { id: 'one-letter-is-not-put-on-her-slant', file: 'hand-ideal.js', breaks: ["S48 what is kept"], from: "  m.reg = regularise(", to: "  m.reg = null && regularise(" },
  { id: 'another-the-same-day-is-lost', file: 'hand-choose.js', breaks: ["S48 another one taken"], from: " && cur.glyph === e.glyph) {", to: ") {" },
  { id: 'its-group-goes-by-number', file: 'hand-choose.js', breaks: ["S48 the group it came from"], from: "  if (holds) return holds.v;\n", to: "" },
  { id: 'the-capital-counts-as-alike', file: 'hand-ideal.js', breaks: ["S48 a letter that looks like one already chosen"], from: " && (p.letter === p.letter.toLowerCase()) === (ch === ch.toLowerCase())", to: "" },
  { id: 'a-late-second-stroke-stays-in-line', file: 'hand-cross.js', breaks: ["S47 an x or an X", "S47 it begins and ends"], from: "&& main.length > 1) next.push(", to: "&& false) next.push(" },
  { id: 'a-loop-is-a-crossing', file: 'hand-cross.js', breaks: ["S47 a crossing is found"], from: "      if (s != null ? top * foot > 0 : top * foot < 0 || I.at[p][0] === I.at[q][0]) continue;\n", to: "" },
  { id: 'two-bows-are-no-x', file: 'hand-cross.js', breaks: ["S47 a crossing is found", "S47 an x or an X"], from: "const TOUCH = 0.15;", to: "const TOUCH = 0;" },
  { id: 'an-arm-runs-up-the-next-stem', file: 'hand-cross.js', breaks: ["S47 a second stroke that runs up"], from: "if (ch !== 'X' && I.at[p][0] !== I.at[q][0]) for", to: "if (false) for" },
  { id: 'a-join-runs-into-the-x', file: 'hand-read.js', breaks: ["S47 it is cut outside its arms"], from: "[mine[j].arms ? mine[j].arms.hi - 2 : s, mine[j + 1].arms ? mine[j + 1].arms.lo + 2 : r.spans[j + 1][1]]", to: "[s, r.spans[j + 1][1]]" },
  { id: 'the-late-stroke-has-no-width', file: 'hand-cut.js', breaks: ["S47 a second stroke put in"], from: "const both = owned[j].filter((st) => cross(j, st));", to: "const both = [];" },
  { id: 'the-late-stroke-loses-a-join', file: 'hand-cut.js', breaks: ["S47 taking the joins off"], from: "st.size >= BODY_MIN && !st.cross)", to: "st.size >= BODY_MIN)" },
  { id: 'an-x-keeps-its-old-cut', file: 'hand-cut.js', breaks: ["S47 a word with no x"], from: " && String(sp.cutModels || '').endsWith(crossKey(sp.text || ''))", to: "" },
  { id: 'learning-reads-the-crossing-too', file: 'hand-read.js', breaks: ["S47 no other letter"], from: "margins = false, cross = false }", to: "margins = false, cross = true }" },
  { id: 'only-two-capitals-have-a-shape', file: 'hand-skeleton.js', breaks: ["S46 every letter"], from: "\n};", to: "\n};\nfor (const ch of 'BCDEFGHIKLMNOPQRSTUVWXYZ') delete SKELETON[ch];" },
  { id: 'a-capitals-arms-are-crossbars', file: 'hand-read.js', breaks: ["S46 the bars of a capital"], from: "if (/^[A-Z]./.test(text)) marks = marks.filter(", to: "if (false) marks = marks.filter(" },
  { id: 'a-new-word-waits-to-be-learned', file: 'hand-models.js', breaks: ["S46 one word more"], from: "  if (whole) return", to: "  if (false) return" },
  { id: 'a-list-left-half-way-lasts-for-ever', file: 'hand-recut.js', breaks: ["S46 a list is being"], from: " || now - session.at > LIST_LASTS", to: "" },
  { id: 'a-borrowed-scale-stays', file: 'hand-device.js', breaks: ["S46 a sheet written", "S46 the chooser measures", "S46 so are the heights"], from: "return Number.isFinite(k) && k > 0.5 && k < 2 ? k : 1;", to: "return 1;" },
  { id: 'the-scale-is-turned-about', file: 'hand-device.js', breaks: ["S46 a sheet written", "S46 the chooser measures"], from: "k = drawn / real;", to: "k = real / drawn;" },
  { id: 'the-words-are-not-scaled', file: 'hand-choose.js', breaks: ["S46 the chooser measures"], from: "const unitOf = (g) => onScale(glyphUnit(g.sp, g.rec), g.k);", to: "const unitOf = (g) => glyphUnit(g.sp, g.rec);" },
  { id: 'the-system-is-not-scaled', file: 'hand-choose.js', breaks: ["S46 so are the heights"], from: "unit: onScale(x.unit, k.get(x.rec))", to: "unit: x.unit" },
  { id: 'what-she-asked-for-is-padded-out', file: 'hand-coverage.js', breaks: ["S45 then box"], from: "x.why !== 'context' || out[0].why !== 'asked'", to: "true" },
  { id: 'the-chooser-goes-by-the-alphabet', file: 'hand-choose.js', breaks: ['S34 the chooser goes by stroke'], from: "export const CHOOSE_ORDER = FAMILIES.flatMap((f) => f.letters);", to: "export const CHOOSE_ORDER = FAMILIES.flatMap((f) => f.letters).sort((a, b) => a.toLowerCase() === a === (b.toLowerCase() === b) ? (a < b ? -1 : 1) : a.toLowerCase() === a ? -1 : 1);" },
  { id: 'capitals-counted-with-lowercase', file: 'hand-choose.js', breaks: ["S34 the chooser's progress"], from: "const lower = part(letters.filter((x) => !isCap(x.ch))),", to: "const lower = part(letters)," },
  { id: 'what-she-moved-is-not-said', file: 'hand-fix.js', breaks: ["S45 a cut she says is right"], from: "{ out.add(j); out.add(j + 1); }", to: "{ }" },
  { id: 'an-old-correction-becomes-accepted', file: 'hand-fix.js', breaks: ["S45 it is judged against"], from: "  if (prior && !prior.how && !since.length) return { ...at, when };\n", to: "" },
  { id: 'the-letters-do-not-carry-her-mark', file: 'hand-cut.js', breaks: ["S45 the letters carry"], from: "...(mine ? { how: mine.how || 'checked',", to: "...(false ? { how: mine.how || 'checked'," },
  { id: 'a-corrected-copy-makes-the-sheet-stale', file: 'hand-cut.js', breaks: ["S45 the letters carry"], from: "...(isCurrentCut(was, models) ? { cutModels: madeOf(next, models) } : {}) };", to: "};" },
  { id: 'the-export-does-not-count-them', file: 'hand-capture.js', breaks: ["S45 the export carries it"], from: "    checked: saidReport(specimens),", to: "    checked: saidReport([])," },
  { id: 'one-tap-for-a-sheet-is-not-known-again', file: 'hand-fix.js', breaks: ["S45 corrections from before that"], from: "<= AT_ONCE) ? 'accepted' : 'checked';", to: "<= AT_ONCE) ? 'checked' : 'checked';" },
  { id: 'contexts-before-letters', file: 'hand-coverage.js', breaks: ["S45 a letter never written comes before", "S45 the emptier letter", "S45 after them the letters"], from: "const LETTERS_FIRST = 1e6;", to: "const LETTERS_FIRST = 0;" },
  { id: 'all-short-letters-are-alike', file: 'hand-coverage.js', breaks: ["S45 the emptier letter first"], from: "* (s / LETTER_N); }", to: "; }" },
  { id: 'a-flagged-letter-counts', file: 'hand-coverage.js', breaks: ["S45 a letter with twelve"], from: "for (const g of cov.glyphs || []) if (!g.rec.flagged) out.set", to: "for (const g of cov.glyphs || []) out.set" },
  { id: 'no-capitals-pass', file: 'hand-coverage.js', breaks: ["S45 then the capitals"], from: "for (const { w } of out.length < limit ? capitalWords(vocab, cov) : [])", to: "for (const { w } of [])" },
  { id: 'one-capital-at-a-time', file: 'hand-coverage.js', breaks: ["S45 then the capitals"], from: "for (let k = 0; k < CAPITAL_WORDS; k++) for (const c of capitals) {", to: "for (const c of capitals) for (let k = 0; k < CAPITAL_WORDS; k++) {" },
  { id: 'the-same-letter-after-every-capital', file: 'hand-coverage.js', breaks: ["S45 then the capitals"], from: "after.get(c).has(v.w[1]) ? 0 : 4)", to: "after.get(c).has(v.w[1]) ? 4 : 0)" },
  { id: 'the-letters-she-named-are-forgotten', file: 'hand-choose.js', breaks: ["S45 a letter whose width"], from: "(spread >= WIDE || MULTI_ASKED.includes(ch))", to: "spread >= WIDE" },
  { id: 'the-groups-are-not-by-shape', file: 'hand-choose.js', breaks: ["S45 two ways of building"], from: "k = d.indexOf(Math.min(...d));\n    groups[k]", to: "k = x.g.rec.rep % 2;\n    groups[k]" },
  { id: 'her-examples-are-ignored', file: 'hand-choose.js', breaks: ["S45 sorted to the examples"], from: "seeded = mine.length > 1;", to: "seeded = false;" },
  { id: 'one-form-is-still-split', file: 'hand-choose.js', breaks: ["S45 the chooser lays them out"], from: "&& !(seeds && !seeds.length) ?", to: "?" },
  { id: 'a-pick-follows-the-number', file: 'hand-choose.js', breaks: ["S45 a form picked from her words"], from: "  if (!byShape) return", to: "  if (true) return" },
  { id: 'the-shear-ignores-the-scale', file: 'hand-choose.js', breaks: ['S31 the regularised median lands on the system: its stem'], from: "Math.tan(rad(slant)) / scaleY : 0;", to: "Math.tan(rad(slant)) : 0;" },
  { id: 'capitals-held-to-the-lowercase-slant', file: 'hand-choose.js', breaks: ['S31 a capital is held to the capitals'], from: "return isCap(ch) ? { slant: sys.capSlant, tol: sys.capSlantTol } : { slant: sys.slant, tol: sys.slantTol };", to: "return { slant: sys.slant, tol: sys.slantTol };" },
  { id: 'the-lowercase-slant-pools-the-capitals', file: 'hand-choose.js', breaks: ['S31 capitals get their own slant'], from: "const stem = (ch) => !DIAGONAL.includes(ch) && !isCap(ch);", to: "const stem = (ch) => !DIAGONAL.includes(ch);" },
  { id: 'a-diagonal-is-sheared', file: 'hand-choose.js', breaks: ['S31 a diagonal (v)'], from: "shear = !m.lowConfidence && m.slant != null && to != null;\n  return { ...drawnTo", to: "shear = m.slant != null && to != null;\n  return { ...drawnTo" },
  { id: 'the-fit-ranked-backwards', file: 'hand-choose.js', breaks: ['S31 the coherent variant ranks first'], from: "['fit', vs.map((x) => x.m.fit), 'low'],", to: "['fit', vs.map((x) => x.m.fit), 'high']," },
  { id: 'the-join-ranked-backwards', file: 'hand-choose.js', breaks: ['S31 an exit that runs on'], from: "['join', vs.map((x) => x.m.join), 'high'],", to: "['join', vs.map((x) => x.m.join), 'low']," },
  { id: 'capitals-compared-with-lowercase', file: 'hand-choose.js', breaks: ['S31 a capital is compared'], from: "    if (other === ch || caseOf(other) !== caseOf(ch) || other.length !== 1", to: "    if (other === ch || other.length !== 1" },
  { id: 'a-new-pick-forgets-the-old', file: 'hand-choose.js', breaks: ['S31 the same picks again'], from: "const history = cur ? [...(cur.history || []), { form: curBare.form, date: curBare.date, params: curBare.params, ...(curBare.glyph ? { glyph: curBare.glyph, word: curBare.word } : {}) }] : [];", to: "const history = [];" },
  { id: 'an-old-pick-loses-its-form', file: 'hand-choose.js', breaks: ['S31 a file or a pick from before'], from: "(Number.isInteger(e.form) ? e.form : formNumber(e.variant));", to: "e.form;" },
  { id: 'joins-counted-as-the-form', file: 'hand-choose.js', breaks: ['S38 the letters in her words are sorted'], from: "const TRIM_IN = [0, 0.5, 1], TRIM_OUT = [0, 0.45];", to: "const TRIM_IN = [0], TRIM_OUT = [0];" },
  { id: 'the-nearest-form-always-wins', file: 'hand-choose.js', breaks: ['S38 between two forms'], from: "if (ds[0].d > FORM_CLEAR * ds[1].d)", to: "if (false)" },
  { id: 'flagged-cuts-shown', file: 'hand-choose.js', breaks: ['S38 a flagged cut'], from: "const clean = glyphs.filter((g) => !g.rec.flagged)", to: "const clean = glyphs.filter(() => true)" },
  { id: 'words-only-letters-not-choosable', file: 'hand-choose.js', breaks: ['S38 a letter she never wrote alone'], from: "new Map(inWords.length ? [", to: "new Map(false ? [" },
  { id: 'words-run-into-each-other', file: 'hand-read.js', breaks: ["S36 six joined words"], from: "export const WORD_GAP = 1, SURE_GAP = 1.6;", to: "export const WORD_GAP = 4, SURE_GAP = 5;" },
  { id: 'repeated-samples-are-kept', file: 'hand-samples.js', breaks: ["S36 groups of samples", "S42 a sample handed over twice", "S42 writing with copies"], from: "  return out.length === samples.length ? samples : out;", to: "  return samples;" },
  { id: 'nothing-is-learned-from-her-words', file: 'hand-models.js', breaks: ["S36 joined words"], from: "    letters = learn(read, letters);\n", to: "" },
  { id: 'nothing-is-ever-flagged', file: 'hand-cut.js', breaks: ["S36 joined words"], from: "flagged: why[j].size > 0, why: [...w", to: "flagged: false, why: [...w" },
  { id: 'a-lift-is-not-trusted', file: 'hand-align.js', breaks: ["S36 partly joined"], from: "    if (I.lift[e + 1]) continue;\n    let low", to: "    if (I.lift[e + 1]) { C[e] = 8; continue; }\n    let low" },
  { id: 'the-size-of-a-word-is-assumed', file: 'hand-read.js', breaks: ["S36 a word written a third larger"], from: "[(u - (v - base) * shear) / scale, (v - base) / scale])));\n/* Her own", to: "[u - (v - base) * shear, v - base])));\n/* Her own" },
  { id: 'cut-on-the-ruled-line', file: 'hand-cut.js', breaks: ["S36 a word written a third larger"], from: "cutPoint(v.map((y) => (y - base) / scale))", to: "cutPoint(v.map((y) => y / scale))" },
  { id: 'the-cut-across-the-top-ignores-the-dip', file: 'hand-read.js', breaks: ["S36 joined words"], from: "if (d >= DIP && (!best || d > best.d))", to: "if (d >= 9 && (!best || d > best.d))" },
  { id: 'a-word-unlike-itself-is-cut-anyway', file: 'hand-cut.js', breaks: ["S36 a repetition that cannot be lined up", "S36 ink that is not the word"], from: "    if (far > ALL_UNLIKE || why.filter(", to: "    if (false && why.filter(" },
  { id: 'a-cut-with-other-letters-is-kept', file: 'hand-cut.js', breaks: ["S36 glyphs stored by this version"], from: "&& (!models || sp.cutModels === madeOf(sp, models));", to: ";" },
  { id: 'a-cut-from-before-a-correction-is-kept', file: 'hand-cut.js', breaks: ["S36 glyphs stored by this version"], from: "${mineKey(sp).length ? hashOf(mineKey(sp)) : '0'}", to: "0" },
  { id: 'part-of-a-letter-is-the-letter', file: 'hand-align.js', breaks: ["S36 a sheet that holds another letter"], from: "  return d / ks.length + Math.max(", to: "  return d / ks.length + 0 * Math.max(" },
  { id: 'kept-letters-are-not-what-was-learned', file: 'hand-models.js', breaks: ["S36 the same words teach"], from: "m: back(f.m, FINE), iv", to: "m: back(f.m, FINE + 1), iv" },
  { id: 'her-cuts-are-ignored', file: 'hand-cut.js', breaks: ["S41 a corrected word"], from: "const at = mine && mine.at && mine.at.length === text.length - 1 ? mine.at : null,", to: "const at = null," },
  { id: 'a-word-she-left-out-counts', file: 'hand-cut.js', breaks: ["S41 a corrected word"], from: "  if (mine && mine.out) return none('out', 'left out');\n", to: "" },
  { id: 'whose-the-dot-is-is-ignored', file: 'hand-cut.js', breaks: ["S41 a dot and a crossbar"], from: "inkOf(strokes, text, at && mine.own)", to: "inkOf(strokes, text)" },
  { id: 'a-correction-teaches-nothing', file: 'hand-models.js', breaks: ["S41 a correction teaches"], from: "fix: mine && mine.at,", to: "fix: null," },
  { id: 'a-cut-jumps-across-a-loop', file: 'hand-fix.js', breaks: ["S41 it is never pulled"], from: "|| Math.abs(p.L - here) > reach) return;", to: ") return;" },
  { id: 'a-lift-is-taken-for-a-cut', file: 'hand-fix.js', breaks: ["S41 a pen lift between"], from: "(w, i) => i > 0 && w.pts[i].s === 0;", to: "(w, i) => false;" },
  { id: 'a-letter-can-lose-all-its-ink', file: 'hand-fix.js', breaks: ['S41 after any three strokes'], from: "    if (c[k] > before) continue;\n", to: "    if (c[k] >= 0) continue;\n" },
  { id: 'the-export-drops-whose-scale', file: 'hand-capture.js', breaks: ["S35 the specimen export"], from: "    scale, ...(sp.config", to: "    ...(sp.config" },
  { id: 'a-screen-measured-later-changes-nothing', file: 'hand-device.js', breaks: ["S35 a screen measured after"], from: "if (since && !since.adopted && ", to: "if (false && " },
  { id: 'a-failed-word-keeps-its-ink', file: 'hand-cut.js', breaks: ['S36 a repetition that cannot be lined up'], from: "body: null, pieces: [], entry: null", to: "body: null, pieces: strokes.map((st) => ({ stroke: st.index, from: 0, to: st.uv.length - 1 })), entry: null" },
  { id: 'the-entry-vector-turned-round', file: 'hand-cut.js', breaks: ['S36 the pieces reassemble'], from: "const entry = (j && joint[j - 1]) ||", to: "const entry = (j && joint[j - 1] && { ...joint[j - 1], dir: joint[j - 1].dir + 180 }) ||" },
  { id: 'a-stale-cut-is-kept', file: 'hand-cut.js', breaks: ['S36 glyphs stored by this version'], from: "return sp.cutVersion === CUT_VERSION && Array.isArray(sp.glyphs)", to: "return Array.isArray(sp.glyphs)" },
  { id: 'marks-left-on-the-last-letter', file: 'hand-cut.js', breaks: ['S36 partly joined'], from: "    owned[j].push(m.st);", to: "    owned[owned.length - 1].push(m.st);" },
  { id: 'the-report-forgets-the-scale', file: 'hand-cut.js', breaks: ['S36 the report counts'], from: "mm: med(kept.map((x) => x.rec.body * x.mm))", to: "mm: med(kept.map((x) => x.rec.body))" },
  { id: 'the-letter-after-is-classed-by-its-exit', file: 'hand-coverage.js', breaks: ['S37 a cell is a letter'], from: "cc.entry.of.get(word[i + 1]) || 'none'", to: "cc.exit.of.get(word[i + 1]) || 'none'" },
  { id: 'classes-never-follow-her-letters', file: 'hand-coverage.js', breaks: ['S39 the same from words'], from: "classes = cc || contextClasses(all)", to: "classes = cc || contextClasses([])" },
  { id: 'the-entry-is-read-where-the-letters-meet', file: 'hand-context.js', breaks: ['S39 how a letter is entered', 'S39 where two letters meet'], from: "h: top, dir: joined", to: "h: from, dir: joined" },
  { id: 'the-climb-stops-at-a-sag', file: 'hand-context.js', breaks: ['S39 how a letter is entered'], from: ": h < from - SAG", to: ": h < from - TURNED" },
  { id: 'the-way-in-is-read-from-the-top-too', file: 'hand-context.js', breaks: ['S39 where two letters meet'], from: "&& from <= LOW && (way", to: "&& (way" },
  { id: 'forty-the-make-the-h', file: 'hand-context.js', breaks: ['S39 each different neighbour'], from: "near.set(e.by, [...(near.get(e.by) || []), e]);", to: "near.set(e, [e]);" },
  { id: 'a-doubtful-cut-makes-a-class', file: 'hand-context.js', breaks: ['S39 a doubtful cut'], from: "if (g.rec.flagged) continue;", to: "" },
  { id: 'a-lift-counts-as-a-join', file: 'hand-context.js', breaks: ['S39 a letter the pen is lifted after'], from: "rows.filter((r) => r.lifts > r.n)", to: "[]" },
  { id: 'the-cells-are-turned-round', file: 'hand-slots.js', breaks: ['S39 the cells of a t'], from: "part = (k) => (p) => p.key.split('>')[k]", to: "part = (k) => (p) => p.key.split('>')[1 - k]" },
  { id: 'the-list-drops-the-ways-in', file: 'hand-index.js', breaks: ['S51 each row says'], from: "into ? [r2(into.h), whole(into.dir)] : null", to: "null" },
  { id: 'words-chosen-without-looking-at-coverage', file: 'hand-coverage.js', breaks: ['S37 a covered cell asks for nothing'], from: "need.set(c, Math.max(0, target - (cov.have.get(c) || 0)));", to: "need.set(c, target);" },
  { id: 'long-words-first', file: 'hand-coverage.js', breaks: ['S37 short before long'], from: "const LENGTH_COST = 1.3;", to: "const LENGTH_COST = 0;" },
  { id: 'her-words-wait-their-turn', file: 'hand-coverage.js', breaks: ['S37 her own vocabulary'], from: "ownLeft > 0 && out.length % OWN_EVERY === 0) best", to: "false) best" },
  { id: 'a-struck-word-comes-back', file: 'hand-coverage.js', breaks: ['S37 a struck word'], from: "&& !seen.has(w) && !no.has(w)", to: "&& !seen.has(w)" },
  { id: 'the-advice-ignores-the-scatter', file: 'hand-coverage.js', breaks: ["S37 the advice's own arithmetic"], from: "const effect2 = a2 - w2;", to: "const effect2 = a2;" },
  { id: 'the-slope-on-five-reps', file: 'hand-choose.js', breaks: ['S31 scatter\'s slope'], from: "export const SLOPE_MIN = 6;", to: "export const SLOPE_MIN = 5;" },
  { id: 'a-line-pooled-into-one-letter', file: 'hand-catalogue.js', breaks: ['S33 a line of six', 'S33 the x-height is the median of per-instance'],
    from: "  const seg = segment(rec.strokes, { xh: rec.surface.xh, baselines: rec.surface.baselines }, d);",
    to: "  const seg0 = segment(rec.strokes, { xh: rec.surface.xh, baselines: rec.surface.baselines }, d); const byRow = new Map(); for (const r of seg0.reps) { if (!byRow.has(r.row)) byRow.set(r.row, { row: r.row, letters: [{ row: r.row, strokes: [] }] }); byRow.get(r.row).letters[0].strokes.push(...r.letters.flatMap((c) => c.strokes)); } const seg = { reps: [...byRow.values()] };" },
  { id: 'the-line-reading-is-the-letter-top', file: 'hand-catalogue.js', breaks: ['S33 written 0.10 above'], from: "  e.lineTops = allHs.map((h) => (h.top != null ? h.bottom + h.top : null));", to: "  e.lineTops = allHs.map((h) => h.top);" },
  { id: 'the-chooser-reads-from-the-ruled-line', file: 'hand-choose.js', breaks: ['S33 written 0.10 above'], from: "perLetter.set(ch, { tops: hs.map((h) => h.top),", to: "perLetter.set(ch, { tops: hs.map((h) => (h.top != null ? h.bottom + h.top : null))," },
  { id: 'the-catalogue-pools-the-variants', file: 'hand-catalogue.js', breaks: ['S30 the catalogue keeps', 'S31 the system is measured'], from: "(rec.variant ? variants : rec.bakeoff ? bake : natural).push(i);", to: "(rec.bakeoff ? bake : natural).push(i);" },
  { id: 'a-declaration-ignored', file: 'hand-variants.js', breaks: ['S30 how many forms'], from: "Number.isInteger(declared) ? declared : 0", to: "0" },
  { id: 'the-plain-line-mixed-into-a-form', file: 'hand-variants.js', breaks: ['S30 the reference counts'], from: "for (const [ch, m] of plain) if (!out.has(ch)) out.set(ch, m);", to: "for (const [ch, m] of plain) for (const sp of m.get('A')) add(out, ch, 'A', sp);" },
  { id: 'judgeable-on-one-session', file: 'hand-variants.js', breaks: ['S30 the bars'], from: "if (n >= JUDGE_REPS && sessions >= JUDGE_SESSIONS) return 'judgeable';", to: "if (n >= JUDGE_REPS) return 'judgeable';" },
  { id: 'the-export-drops-the-variant', file: 'hand-capture.js', breaks: ['S30 the specimen export'], from: "...(sp.variant ? { variant: sp.variant, form: 'ABC'.indexOf(sp.variant) + 1 } : {}), createdAt", to: "createdAt" },
  { id: 'forms-without-the-silhouette-bar', file: 'hand-catalogue.js', breaks: ['S27 one form written with noise'], from: "  if (best && best.sil >= SIL_MIN) return { verdict: 'many'", to: "  if (best) return { verdict: 'many'" },
  { id: 'a-verdict-on-four-strokes', file: 'hand-catalogue.js', breaks: ['S27 under 12 instances'], from: "  if (n < CLUSTER_MIN_N) return { verdict: 'insufficient', n, need: CLUSTER_MIN_N };\n", to: "" },
  { id: 'a-predictor-without-the-permutation', file: 'hand-catalogue.js', breaks: ['S27 two forms at random'], from: "const found = testable.filter((t) => t.p <= bar && t.V >= PRED_V_MIN)", to: "const found = testable.filter((t) => t.V > 0)" },
  { id: 'the-ranking-reversed', file: 'hand-catalogue.js', breaks: ['S27 the ranking is best to worst'], from: ".sort((a, b) => a.scatter - b.scatter);", to: ".sort((a, b) => b.scatter - a.scatter);" },
  { id: 'within-day-counted-as-across', file: 'hand-catalogue.js', breaks: ['S27 written on one day'], from: "(a.rec === b.rec ? cls.attempt : a.day === b.day ? cls.day : cls.across)", to: "(a.rec === b.rec ? cls.attempt : cls.across)" },
  { id: 'the-bake-off-pooled-with-her-own-hand', file: 'hand-catalogue.js', breaks: ['S27 the L6 bake-off letters'], from: "for (const i of r.list) (rec.variant ? variants : rec.bakeoff ? bake : natural).push(i);", to: "for (const i of r.list) (rec.variant ? variants : natural).push(i);" },
  { id: 'a-joined-word-split-by-guess', file: 'hand-catalogue.js', breaks: ['S27 a joined word'], from: "    } else joined++;", to: "    } else r.letters.forEach((c, j) => add(text[j] || text[text.length - 1], c, 'medial', '', '', ri));" },
  { id: 'the-recalibration-takes-the-mean', file: 'hand-catalogue.js', breaks: ['S27 recalibration: the proposed'], from: "proposed: vals.length >= CALIB_MIN && quantile(vals, 0.1) > 0 ? quantile(vals, 0.1) : null,", to: "proposed: vals.length >= CALIB_MIN && quantile(vals, 0.1) > 0 ? mean(vals) : null," },
  { id: 'an-outlier-by-z-alone', file: 'hand-catalogue.js', breaks: ['S27 a letter written 15'], from: " && Math.abs(e.vs.height.ratio - 1) >= OUTLIER_BODY)", to: ")" },
  { id: 'rows-anchored-at-the-bottom', breaks: ['S29 a descender as long as the ascenders'], from: "export function rowOf(bb, surface, anchor = 'centre') {", to: "export function rowOf(bb, surface, anchor = 'bottom') {" },
  { id: 'the-x-height-is-the-median-turning-point', file: 'hand-catalogue.js', breaks: ['S29 the x-height is the LETTER TOP'], from: "  e.tops = allHs.map((h) => h.top); ", to: "  e.tops = allHs.map((h) => h.body); " },
  { id: 'diagonals-read-for-the-overall-slant', file: 'hand-catalogue.js', breaks: ['S29 diagonal letters'], from: "export const DIAGONAL = 'vwxyzkAKMNVWXYZ';", to: "export const DIAGONAL = '';" },
  { id: 'the-row-audit-reads-one-anchor', file: 'hand-catalogue.js', breaks: ['S29 the row audit'], from: "if (rowOf(bb, r.surface, 'centre') !== rowOf(bb, r.surface, 'bottom')) disagree++;", to: "if (rowOf(bb, r.surface, 'centre') !== rowOf(bb, r.surface, 'centre')) disagree++;" },
  { id: 'branch-read-at-its-far-point', breaks: ['S5 every branching letter'], from: "if (eu * dir[1] - ev * dir[0] <= BRANCH_ON) break;", to: "break;" },
  { id: 'directions-compared-by-compass-bin', breaks: ['S5 a slant spread moves no h'], from: "if (d > SAME_DIR) return false;", to: "if (a.parts[i] !== b.parts[i]) return false;" },
  { id: 'branch-ignores-the-stem-slant', breaks: ['S5 a slanted stem'], from: "const dir = [Math.sin(a), Math.cos(a)];", to: "const dir = [0, 1];" },
  { id: 'construction-ignores-the-turn', breaks: ['S6 one o drawn clockwise'], from: "if (a.turns[i] && b.turns[i] && a.turns[i] !== b.turns[i]) return false;", to: "" },
  { id: 'turn-read-on-the-whole-stroke', breaks: ['S6 every o-family letter reads one bowl'], from: "const pts = uv.filter((p) => p[1] >= lo && p[1] <= hi);", to: "const pts = uv;" },
  { id: 'bowl-measured-over-the-whole-letter', breaks: ['S6 a g\'s tail'], from: "for (const p of s.uv) if (p[1] >= h.bottom - 0.02 && p[1] <= h.bottom + H + 0.02) {", to: "for (const p of s.uv) {" },
  { id: 'bottom-read-at-every-low-turning-point', breaks: ['S6 e sits on its bottom'], from: "const resting = nearBase.filter((v) => v <= floor + BOTTOM_GROUP);", to: "const resting = nearBase;" },
  { id: 'scoring-changed-without-a-bump', breaks: ['S7 every pinned drill'], from: "  slant: 2.5,        // degrees", to: "  slant: 2.7,        // degrees" },
  { id: 'slant-runs-never-split', breaks: ['S9 split runs'], from: "if (dir && sign && sign !== dir) { flush(); run = [pts[i - 1]]; }", to: "" },
  { id: 'slant-corner-is-a-drift', breaks: ['S6 o slant sd'], from: "if (dir && sign && sign !== dir) { flush(); run = [pts[i - 1]]; }", to: "if (run.length > 1 && Math.abs(ang - Math.atan2(Math.abs(run[1][0] - run[0][0]) * Math.sign(run[1][1] - run[0][1] || 1) * Math.sign(run[1][0] - run[0][0] || 1), Math.abs(run[1][1] - run[0][1])) * 180 / Math.PI) > 20) { flush(); run = [pts[i - 1]]; }" },
  { id: 'words-cut-at-every-gap-when-no-break', breaks: ['S11 a noisily spaced tilt'], from: "reps.push(...(asked && Math.abs(a.length - asked) < Math.abs(b.length - asked) ? a : b));", to: "reps.push(...a);" },
  { id: 'break-by-the-largest-ratio', breaks: ['S11 a pinched letter gap'], from: "const between = w0 * (1 - w0) * (m0 - m1) ** 2;", to: "const between = sorted[i + 1] / lo;" },
  { id: 'a-lesson-option-comes-back', breaks: ['S18 the scoring engine reads no drill field'], from: "  const per = ctx.units.map((u) => slantOf(u));", to: "  const per = ctx.units.map((u) => (ctx.drill.slantRuns === 'whole' ? null : slantOf(u)));" },
  { id: 'a-second-shape-path-for-words', breaks: ['S18 every metric is its reader'], from: "  const sh = READERS.shape(ctx);\n  out.metrics.shape = sh.metric;", to: "  const sh = READERS.shape(ctx);\n  out.metrics.shape = drill.kind === 'word' ? { ...sh.metric, value: sh.metric.value * 1.1, score: toScore(sh.metric.value * 1.1, GOOD.shape) } : sh.metric;" },
  { id: 'a-drill-field-read-by-destructuring', breaks: ['S18 a drill scores the same'], from: "  const per = ctx.units.map((u) => slantOf(u));", to: "  const { pair } = ctx.drill;\n  const per = ctx.units.map((u) => (pair ? null : slantOf(u)));" },
  { id: 'a-lesson-carries-a-reading-option', file: 'hand-lessons.js', breaks: ['S18 no lesson carries'], from: "id: 'L4', title: 'Diagonals', family: 'diag', ready: true,", to: "id: 'L4', title: 'Diagonals', family: 'diag', ready: true, slantRuns: 'split'," },
  { id: 'diagonal-runs-not-ended-at-a-turn', breaks: ['S9 v reads its two arms apart'], from: "const DIAG_MIN = 8, DIAG_MAX = 65, DIAG_LEN = 0.4, DIAG_TURN = 25;", to: "const DIAG_MIN = 8, DIAG_MAX = 65, DIAG_LEN = 0.4, DIAG_TURN = 180;" },
  { id: 'hanging-letter-sits-on-its-descender', breaks: ['S10 a j hangs', 'S10 half the j'], from: "const hangs = !resting.length;", to: "const hangs = false;" },
  { id: 'reach-measured-from-the-ruled-line', breaks: ['S10 f'], from: "    top: vmax - bottom,       // how far", to: "    top: vmax,       // how far" },
  { id: 'words-cut-by-count', breaks: ['S11 six JOINED rn'], from: "reps.push(...(asked && Math.abs(a.length - asked) < Math.abs(b.length - asked) ? a : b));", to: "reps.push(...b);" },
  { id: 'distinct-on-cross-alone', breaks: ['S11 a set read against another set'], from: "const ref = Math.max(wA, wB, SHAPE_FLOOR);", to: "const ref = SHAPE_FLOOR;" },
  { id: 'word-width-from-its-first-letter', breaks: ['S12 the word width'], from: "for (const c of r.letters) for (const st of c.strokes) { x0 = Math.min(x0, st.bb.x0); x1 = Math.max(x1, st.bb.x1); }", to: "for (const c of r.letters.slice(0, 1)) for (const st of c.strokes) { x0 = Math.min(x0, st.bb.x0); x1 = Math.max(x1, st.bb.x1); }" },
  { id: 'the-bar-never-crosses', breaks: ['S20 L6/amp-e: the candidate', 'S20 L6/amp-3: the candidate'], from: "    if (segCross(s.uv[i - 1], s.uv[i], body[j - 1], body[j])) return { kind: 'through' };", to: "    if (false && segCross(s.uv[i - 1], s.uv[i], body[j - 1], body[j])) return { kind: 'through' };" },
  { id: 'ticks-read-as-through', breaks: ['S20 two ticks', 'S20 the ticks are said'], from: "  return { kind: above && below ? 'ticks' : 'apart' };", to: "  return { kind: above && below ? 'through' : 'apart' };" },
  { id: 'the-bar-record-is-not-stored', file: 'hand-rescore.js', breaks: ['S20 the ticks are said'], from: "    ...(result.bar ? { bar: { n: result.bar.n, through: result.bar.through, ticks: result.bar.ticks } } : {}),\n", to: '' },
  { id: 'bakeoff-ranks-the-least-consistent-first', breaks: ['S13 the bake-off ranks'], from: "const tried = rows.filter((r) => r.n).sort((a, b) => a.mean - b.mean);", to: "const tried = rows.filter((r) => r.n).sort((a, b) => b.mean - a.mean);" },
  { id: 'signature-scored-as-letters', breaks: ['S14 L9 is playable'], from: "  if (drill.scoring === 'signature') return scoreSignature(strokes, surface, drill, seg);\n", to: "" },
  { id: 'a-guessed-limit-comes-back', breaks: ['S21 with no limit given'], from: "  const limit = drill.timeLimitMs || Infinity;", to: "  const limit = drill.timeLimitMs || 3000;" },
  { id: 'calibration-takes-the-mean', breaks: ['S21 the limit is the MEDIAN', 'S21 a calibration attempt of ten'], from: "  return { limitMs: d.length % 2 ? d[m] : (d[m - 1] + d[m]) / 2, n: d.length };", to: "  return { limitMs: d.reduce((a, b) => a + b, 0) / d.length, n: d.length };" },
  { id: 'calibration-takes-fewer-than-ten', breaks: ['S21 the limit is the MEDIAN'], from: "  if (d.length < SIG_CALIBRATION_REPS) return null;", to: "  if (d.length < 2) return null;" },
  { id: 'calibration-held-to-a-limit', file: 'hand-rescore.js', breaks: ['S21 a calibration session', 'S21 a calibration attempt is rescored'], from: "  if (a.calibration) return { ...drill, reps: SIG_CALIBRATION_REPS, timeLimitMs: Infinity };\n", to: '' },
  { id: 'time-limit-not-enforced', breaks: ['S14 three of eight'], from: "const inside = all.filter((u, i) => durations[i] <= limit);", to: "const inside = all.filter(() => true);" },
  { id: 'rescore-drops-the-first-record', file: 'hand-rescore.js', breaks: ['S19 the first record is kept'], from: "rescored: [...(a.rescored || []), { from: versionOf(a), at: now, scores: a.scores }]", to: "rescored: []" },
  { id: 'rescore-ignores-the-recorded-limit', file: 'hand-rescore.js', breaks: ['S19 a signature is rescored'], from: "timeLimitMs: a.timeLimitMs || fallbackLimitMs || Infinity };", to: "timeLimitMs: fallbackLimitMs || Infinity };" },
  { id: 'rescore-reaches-attempts-with-nothing-to-score', file: 'hand-rescore.js', breaks: ['S19 the event reaches', 'S19 an attempt with nothing'], from: "  return versionOf(a) < current && canRescore(a);", to: "  return versionOf(a) < current;" },
  { id: 'rescored-attempts-rescored-again', file: 'hand-rescore.js', breaks: ['S19 the event reaches'], from: "  return versionOf(a) < current && canRescore(a);", to: "  return canRescore(a);" },
  { id: 'every-week-labelled-however-narrow', file: 'hand-progress.js', breaks: ['S23 week labels never crowd'], from: "const every = n <= 1 ? 1 : Math.max(1, Math.ceil(LABEL_PX / (W / (n - 1))));", to: "const every = 1;" },
  { id: 'chart-scaled-to-its-box', file: 'hand-progress.js', breaks: ['S23 the chart is drawn at the width'], from: 'width="${width}" height="${height}" role="img"', to: 'width="100%" role="img"' },
  { id: 'seam-label-always-long', file: 'hand-progress.js', breaks: ['S23 the seam'], from: "const words = room >= 290 ?", to: "const words = true ?" },
  { id: 'seam-not-drawn', file: 'hand-progress.js', breaks: ['S19 the chart draws the seam', 'S15 a different way of measuring'], from: "  for (const [i, sm] of drawn.entries()) {", to: "  for (const [i, sm] of [].entries()) {" },
  { id: 'pairs-read-against-themselves', file: 'hand-capture.js', breaks: ['S22 each confusable pair'], from: "    const r = distinguishability(specimenUnits(A), specimenUnits(B));", to: "    const r = distinguishability(specimenUnits(A), specimenUnits(A));" },
  { id: 'pairs-read-the-first-specimen', file: 'hand-capture.js', breaks: ['S22 the readout reads the LATEST'], from: "if (!cur || sp.createdAt > cur.createdAt) latest.set(sp.promptId, sp);", to: "if (!cur) latest.set(sp.promptId, sp);" },
  { id: 'signature-prompt-cut-as-letters', file: 'hand-capture.js', breaks: ['S22 her ampersand'], from: "kind: p.text.length > 1 && !p.scoring ? 'word' : 'letter', text: p.text, reps: p.reps, ...(p.scoring ? { scoring: p.scoring } : {}) };", to: "kind: p.text.length > 1 ? 'word' : 'letter', text: p.text, reps: p.reps };" },
  { id: 'svg-path-thinned', file: 'hand-capture.js', breaks: ['S8 every derived SVG path'], from: 'for (let i = 0; i < samples.length; i++) {\n    const [x, y] = toLocal(samples[i]);', to: 'for (let i = 0; i < samples.length; i += 2) {\n    const [x, y] = toLocal(samples[i]);' },
  { id: 'strokes-ordered-by-position', file: 'hand-capture.js', breaks: ['S8 a t'], from: 'const orders = u.strokes.map((s) => s.index).sort((a, b) => a - b);', to: 'const orders = [...u.strokes].sort((a, b) => a.bb.x0 - b.bb.x0).map((s) => s.index);' },
  { id: 'pressure-and-tilt-dropped', file: 'hand-capture.js', breaks: ['S8 every raw sample'], from: '    samples: columns(s.samples),', to: '    samples: s.samples.map((q) => q.slice(0, 3)),' },
  { id: 'the-constant-pressure-column-is-exported', file: 'hand-capture.js', breaks: ['S8 a pen with no pressure sensing', 'S8 a session stored before'], from: '  const keep = pressure === true;', to: '  const keep = true;' },
  { id: 'the-lift-counts-as-pressure', file: 'hand-device.js', breaks: ['S24 a constant pressure is not supported'], from: "      if (!Number.isFinite(p) || p === 0) continue;", to: "      if (!Number.isFinite(p)) continue;" },
  { id: 'pressure-assumed-supported', file: 'hand-device.js', breaks: ['S24 a constant pressure is not supported', 'S24 "varies" is within a stroke'], from: "    if (seen.size > 1) varies = true;", to: "    varies = true;" },
  { id: 'pressure-varies-across-the-session', file: 'hand-device.js', breaks: ['S24 "varies" is within a stroke'], from: "    if (seen.size > 1) varies = true;", to: "    if (all.size > 1) varies = true;" },
  { id: 'the-rate-is-assumed', file: 'hand-device.js', breaks: ['S24 the sample rate is measured'], from: "    per.push((1000 * (q.length - 1)) / dt);", to: "    per.push(240);" },
  { id: 'scoring-reads-pressure', breaks: ['S24 the scoring engine never reads pressure'], from: "raw = samples.map((s) => [s[0], s[1]]);", to: "raw = samples.map((s) => [s[0], s[1] + 0.2 * ((s[3] ?? 0.5) - 0.5)]);" },
  { id: 'import-restamps-attempts', file: 'hand-store.js', breaks: ['S17 an unstamped attempt'], from: "await putAttempt(a); have.add(a.id); added++;", to: "await putAttempt({ ...a, scoringVersion: current }); have.add(a.id); added++;" },
  { id: 'export-omits-specimens', file: 'hand-store.js', breaks: ['S17 the export is one v2 file'], from: "const specimens = await listSpecimens();\n  const out", to: "const specimens = [];\n  const out" },
  { id: 'import-drops-specimens', file: 'hand-store.js', breaks: ['S17 imported into an empty browser'], from: "await putSpecimen(sp); haveSp.add(sp.id); specimensAdded++;", to: "haveSp.add(sp.id); specimensAdded++;" },
  { id: 'import-overwrites-existing', file: 'hand-store.js', breaks: ['S17 re-importing'], from: "if (have.has(a.id)) { skipped++; continue; }", to: "" },
  { id: 'export-names-no-zone', file: 'hand-store.js', breaks: ['S17 the export names the writer'], from: "    timeZone: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } })(),\n", to: "" },
  { id: 'a-slope-called-a-collapse', file: 'hand-catalogue.js', breaks: ['S27 paper: a faster-is-worse slope'], from: "verdict: speed.verdict === 'faster-worse' && atNatural ? 'match' : 'diverge',", to: "verdict: speed.verdict === 'faster-worse' ? (atNatural || !kn ? 'match' : 'diverge') : 'diverge'," },
  { id: 'spacing-back-in-the-headline', breaks: ['S28 the headline is the other five', 'S7 every pinned drill scores exactly as pinned'], from: "    if (!calibrated(k)) continue;   // measured and scored, but not in the headline (v5)\n", to: "" },
  { id: 'spacing-bar-lowered', breaks: ['S28 the threshold is the ruled one', 'S28 the headline is the other five'], from: "export const CALIBRATION_MIN = { attempts: 60, days: 3 };", to: "export const CALIBRATION_MIN = { attempts: 15, days: 1 };" },
  { id: 'spacing-evidence-inflated', breaks: ['S28 the evidence behind spacing', 'S28 the headline is the other five'], from: "  spacing: { attempts: 15, days: 1 },   // v4's 0.025", to: "  spacing: { attempts: 60, days: 3 },   // v4's 0.025" },
  { id: 'spacing-dropped-without-a-version-bump', breaks: ['S7 every pinned drill scores exactly as pinned', 'S28 scoring v5'], from: "export const SCORING_VERSION = 6;", to: "export const SCORING_VERSION = 4;" },
  { id: 'the-uncalibrated-score-chart-draws-zeros', file: 'hand-progress.js', breaks: ['S28 the spacing score chart'], from: "  const na = uncalibratedLabel(metric);", to: "  const na = null;" },
  { id: 'the-uncalibrated-measure-keeps-its-target', file: 'hand-progress.js', breaks: ['S28 the spacing measurement'], from: "  const na = uncalibratedLabel(key);", to: "  const na = null;" },
  { id: 'targets-moved-off-the-ruling', breaks: ['S7 scoring v4'], from: "  baseline: 0.061,   // RMS", to: "  baseline: 0.0606,  // RMS" },
  { id: 'a-target-bump-starts-a-new-reading', breaks: ['S7 every scoring version 0'], from: "4: 2, 5: 2, 6: 3 };", to: "4: 2, 5: 5, 6: 3 };" },
  { id: 'median-proposed-not-the-best-decile', file: 'hand-catalogue.js', breaks: ['S27 recalibration: the proposed'], from: "proposed: vals.length >= CALIB_MIN && quantile(vals, 0.1) > 0 ? quantile(vals, 0.1) : null,", to: "proposed: vals.length >= CALIB_MIN && md > 0 ? md : null," },
  { id: 'newer-export-read-anyway', file: 'hand-store.js', breaks: ['S17 a newer export'], from: "  if (!(doc.version <= EXPORT_VERSION)) throw new Error(`export version ${doc.version} is newer than this page reads (${EXPORT_VERSION})`);\n", to: "" },
  { id: 'streak-broken-by-an-unfinished-today', file: 'hand-progress.js', breaks: ['S16 today unfinished'], from: "let k = met(today) ? today : dayShift(today, -1);", to: "let k = today;" },
  { id: 'streak-counts-days-below-target', file: 'hand-progress.js', breaks: ['S16 a finished day below'], from: "const met = (k) => (counts[k] || 0) >= target;", to: "const met = (k) => (counts[k] || 0) >= 1;" },
  { id: 'weekly-mean-across-versions', file: 'hand-progress.js', breaks: ['S15 the means are per version'], from: "const v = versionOf(a), w = weekOf(a.createdAt);", to: "const v = 0, w = weekOf(a.createdAt);" },
  { id: 'chart-joins-versions', file: 'hand-progress.js', breaks: ['S15 the chart draws each version'], from: "const pts = byV[v];", to: "const pts = Object.values(byV).flat().sort((p, q) => (p.week < q.week ? -1 : 1));" },
  { id: 'measures-split-by-version', file: 'hand-progress.js', breaks: ['S15 measurements: v2, v3 and v4'], from: "const r = readingOf(a, table), w = weekOf(a.createdAt), v = versionOf(a);", to: "const r = String(versionOf(a)), w = weekOf(a.createdAt), v = versionOf(a);" },
  { id: 'measure-chart-plots-scores', file: 'hand-progress.js', breaks: ['S15 measurements are the raw values'], from: "      const x = m && m.value;", to: "      const x = m && m.score;" },
  { id: 'measure-chart-has-no-target', file: 'hand-progress.js', breaks: ['S15 the measurement chart is one line'], from: "  else if (Number.isFinite(target)) {\n    const y = r1(yAt(target));", to: "  else if (false) {\n    const y = r1(yAt(target));" },
  { id: 'weeks-start-on-sunday', file: 'hand-progress.js', breaks: ['S15 a week starts on Monday'], from: "const back = (start.getDay() + 6) % 7;", to: "const back = start.getDay();" },
  { id: 'the-chosen-side-is-ignored', file: 'hand-device.js', breaks: ['S25 no line placed, one side'], from: "  if (panel === 'whole') return whole(fold, by);", to: "  return whole(fold, by);" },
  { id: 'an-unfolded-window-is-the-outer-screen', file: 'hand-device.js', breaks: ['S35 Safari reports'], from: "  const stale = !fitsScreen(viewW, viewH, [a, b]);", to: "  const stale = false;" },
  { id: 'a-borrowed-scale-is-called-measured', file: 'hand-device.js', breaks: ['S35 the scale in use'], from: "pxPerMm: best[1].pxPerMm, source: 'borrowed'", to: "pxPerMm: best[1].pxPerMm, source: 'measured'" },
  { id: 'an-adopted-scale-is-called-measured', file: 'hand-device.js', breaks: ['S35 a calibration made before'], from: "  if (own && !own.adopted) return", to: "  if (own) return" },
  { id: 'an-old-record-is-taken-as-measured', file: 'hand-device.js', breaks: ['S35 a stored record with no stamp'], from: "  if (!fitsScreen(s.cssWidth, s.cssHeight, size)) {", to: "  if (false) {" },
  { id: 'the-crease-runs-the-wrong-way', file: 'hand-device.js', breaks: ['S25 no line placed, one side', 'S25 upright the crease'], from: "  if (landscape) {\n    const mid", to: "  if (!landscape) {\n    const mid" },
  { id: 'the-line-does-not-turn-with-the-phone', file: 'hand-device.js', breaks: ['S25 it belongs to its own screen'], from: "f: flip ? 1 - from.f : from.f,", to: "f: from.f," },
  { id: 'one-screens-line-on-another', file: 'hand-device.js', breaks: ['S25 it belongs to its own screen'], from: "const c = (creases || {})[key] || {};", to: "const c = Object.values(creases || {})[0] || {};" },
  { id: 'a-measured-screen-is-asked', file: 'hand-device.js', breaks: ['S25 an unmeasured screen'], from: "  return source !== 'measured' && !(", to: "  return !(" },
  { id: 'the-crease-keeps-no-margin', file: 'hand-device.js', breaks: ['S25 no line placed, one side'], from: "  let a, b, fold;\n", to: "  marginPx = 0;\n  let a, b, fold;\n" },
  { id: 'the-screen-key-turns-with-the-phone', file: 'hand-device.js', breaks: ['S25 a screen key survives'], from: "  const a = Math.round(Math.min(w, h)), b = Math.round(Math.max(w, h));", to: "  const a = Math.round(w), b = Math.round(h);" },
  { id: 'the-hint-shows-sideways-too', file: 'hand-device.js', breaks: ['S25 the turn-sideways hint'], from: "  return !landscape && Number.isFinite(widthMm)", to: "  return Number.isFinite(widthMm)" },
  { id: 'configuration-guesses-folded', file: 'hand-device.js', breaks: ['S25 the configuration stamped'], from: "folded: role === 'outer' ? true : role === 'inner' ? false : null,", to: "folded: role === 'outer'," },
  { id: 'the-outer-screen-by-size-alone', file: 'hand-device.js', breaks: ['S25 the outer screen'], from: "  if (Number.isFinite(diagMm)) return { role: diagMm < OUTER_INNER_SPLIT_MM ? 'outer' : 'inner', by: 'size' };", to: "" },
  { id: 'a-short-panel-is-never-said', file: 'hand-device.js', breaks: ['S26 the panel is measured'], from: "  const short = widthMm < PANEL_TARGET.widthMm * 0.9 ||", to: "  const short = false && widthMm < PANEL_TARGET.widthMm * 0.9 ||" },
  { id: 'the-outer-screen-is-a-tablet', file: 'hand-device.js', breaks: ['S26 folded'], from: "export function modeOf(role) { return role === 'outer' ? 'phone' : 'tablet'; }", to: "export function modeOf(role) { return 'tablet'; }" },
  { id: 'best-compared-across-versions', file: 'hand-store.js', breaks: ['S7 this version'], from: "const v = versionOf(attempt);\n  const d = progress.drills[key]", to: "const v = current;\n  const d = progress.drills[key]" },
];
async function scoreNegativeControl() {
  const dir = fs.mkdtempSync(path.join(REPO, '.hand-mutant-'));
  let ok = true;
  try {
    fs.copyFileSync(path.join(REPO, 'hand-lessons.js'), path.join(dir, 'hand-lessons.js'));
    fs.copyFileSync(path.join(REPO, 'hand-score.js'), path.join(dir, 'hand-score.js'));
    fs.copyFileSync(path.join(REPO, 'hand-store.js'), path.join(dir, 'hand-store.js'));
    fs.copyFileSync(path.join(REPO, 'hand-device.js'), path.join(dir, 'hand-device.js'));
    for (const f of ['hand-rescore.js', 'hand-capture.js', 'hand-progress.js', 'hand-variants.js', 'hand-choose.js', 'hand-catalogue.js']) fs.copyFileSync(path.join(REPO, f), path.join(dir, f));
    // every anchor checked before any mutant runs, in every shard: a refactor that moves one is found by the
    // first shard that starts, not only by the shard the mutant happens to fall in
    for (const m of SCORE_MUTANTS) {
      const n = fs.readFileSync(path.join(REPO, m.file || 'hand-score.js'), 'utf8').split(m.from).length - 1;
      if (n !== 1) { console.log(`REFUSED ${m.id}: anchor matches ${n} times`); ok = false; }
    }
    for (const [i, m] of SCORE_MUTANTS.entries()) {
      if (!mutantWanted(m) || !inShard(i)) continue;
      const file = m.file || 'hand-score.js';
      const src = fs.readFileSync(path.join(REPO, file), 'utf8');
      const n = src.split(m.from).length - 1;
      if (n !== 1) { console.log(`REFUSED ${m.id}: anchor matches ${n} times`); ok = false; continue; }
      // each mutant gets its own directory of every module, the mutated one under its real name: a module
      // that IMPORTS the mutated one (the chooser imports the catalogue) then sees the mutation too
      const sub = path.join(dir, m.id);
      fs.mkdirSync(sub);
      for (const g of fs.readdirSync(REPO)) if (/^hand-.*\.js$/.test(g)) fs.copyFileSync(path.join(REPO, g), path.join(sub, g));
      const f = path.join(sub, file);
      fs.writeFileSync(f, src.replace(m.from, m.to));
      const before = results.length;
      QUIET = true;
      const url = pathToFileURL(f).href;
      NODE_MOD = Object.fromEntries(fs.readdirSync(sub).map((g) => [g, pathToFileURL(path.join(sub, g)).href]));
      await partOne(file === 'hand-score.js' ? url : undefined, m.breaks, file === 'hand-store.js' ? url : undefined, file === 'hand-capture.js' ? url : undefined, file === 'hand-progress.js' ? url : undefined, file === 'hand-lessons.js' ? url : undefined, file === 'hand-rescore.js' ? url : undefined, file === 'hand-device.js' ? url : undefined, file === 'hand-catalogue.js' ? url : undefined);
      QUIET = false;
      NODE_MOD = {};
      const mine = results.slice(before);
      results.length = before;
      const failed = mine.filter((r) => !r.ok).map((r) => r.id);
      const missed = m.breaks.filter((b) => !failed.some((id) => id.startsWith(b)));
      const good = missed.length === 0;
      console.log(`${good ? 'ok  ' : 'FAIL'} mutant ${m.id}: fired ${failed.length} check${failed.length === 1 ? '' : 's'}${missed.length ? ` — MISSED ${missed.join(', ')}; it fired ${failed.map((x) => x.slice(0, 60)).join(' | ') || 'nothing'}` : ''}`);
      if (!good) ok = false;
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return ok;
}

async function negativeControl() {
  const srcOf = (m) => fs.readFileSync(path.join(REPO, m.file || 'hand-ink.js'), 'utf8');
  let ok = true;
  for (const m of MUTANTS) {
    const src = srcOf(m);
    const n = src.split(m.from).length - 1;
    if (n !== 1) { console.log(`REFUSED ${m.id}: anchor matches ${n} times`); ok = false; continue; }
    if (m.also && src.split(m.also.from).length - 1 !== 1) { console.log(`REFUSED ${m.id}: second anchor`); ok = false; }
  }
  if (!ok) return false;
  for (const [i, m] of MUTANTS.entries()) {
    if (!mutantWanted(m) || !inShard(i)) continue;
    let mutated = srcOf(m).replace(m.from, m.to);
    if (m.also) mutated = mutated.replace(m.also.from, m.also.to);
    const before = results.length;
    QUIET = true;
    await partTwo({ [m.file || 'hand-ink.js']: mutated }, m.breaks);
    QUIET = false;
    const mine = results.slice(before);
    results.length = before;
    const fired = [...new Set(mine.filter((r) => !r.ok).map((r) => r.id.split(' ')[0]))];
    const missed = m.breaks.filter((b) => !fired.includes(b));
    const good = missed.length === 0;
    console.log(`${good ? 'ok  ' : 'FAIL'} mutant ${m.id}: fired ${fired.join(', ') || 'nothing'}${missed.length ? ' — MISSED ' + missed.join(', ') : ''}`);
    if (!good) ok = false;
  }
  return ok;
}

async function writePins() {
  const S = await import(pathToFileURL(path.join(REPO, 'hand-score.js')).href);
  const L = await import(pathToFileURL(path.join(REPO, 'hand-lessons.js')).href);
  let pins = {};
  try { pins = (await import(pathToFileURL(PINS_FILE).href)).PINS || {}; } catch { /* first pin */ }
  const V = S.SCORING_VERSION;
  const now = pinRecords(S, L);
  const mine = pins[V] || {};
  const added = Object.keys(now).filter((k) => !mine[k]);
  for (const k of added) mine[k] = now[k];
  pins[V] = Object.fromEntries(Object.entries(mine).sort(([a], [b]) => a.localeCompare(b)));
  const body = Object.entries(pins).sort(([a], [b]) => a - b).map(([v, recs]) =>
    `  ${v}: {\n${Object.entries(recs).map(([k, r]) => `    ${JSON.stringify(k)}: ${JSON.stringify(r)},`).join('\n')}\n  },`).join('\n');
  fs.writeFileSync(PINS_FILE, `/* hand-scoring-pins.js — what the /hand scoring engine returns, per SCORING_VERSION,
   for every ready drill written perfectly and with noise (tools/hand-fixtures.mjs,
   fixed seeds). NOT loaded by the page: tools/verify-hand.mjs holds the engine to
   it (S7). Written by \`node tools/verify-hand.mjs --pin\`, which only ADDS a
   version's missing records and never overwrites one: a change that moves a
   pinned number is a SCORING_VERSION bump, and the old version's pins stay as
   its record. input = the fixture's sample count and coordinate sum (so a
   fixture change is told apart from a scoring change); metrics = [score, value]. */
export const PINS = {
${body}
};
`);
  console.log(`pinned ${added.length} new record${added.length === 1 ? '' : 's'} under scoring v${V} (${Object.keys(pins[V]).length} in all)`);
}

(async () => {
  if (PIN) { await writePins(); process.exit(0); }
  if (NEG) {
    const ok = (await scoreNegativeControl()) & (await negativeControl());
    console.log(ok ? `\nNEGATIVE CONTROL: every mutant${MUTANT_ONLY.length ? ` RUN (a subset: ${MUTANT_ONLY.join(', ')})` : ''}${SHARD ? ` in shard ${SHARD.k} of ${SHARD.n}` : ''} was caught by the check that names it` : '\nNEGATIVE CONTROL FAILED');
    process.exit(ok ? 0 : 1);
  }
  const nodeOnly = CHECK_ONLY.filter((c) => c in LATE);
  if (nodeOnly.length) {
    // --checks=S36,S41: these Node parts alone, for iteration (--checks=S39,P14: that one, then the page's)
    const C = await import(here('hand-capture.js'));
    for (const id of nodeOnly) await LATE[id](C);
    if (nodeOnly.length === CHECK_ONLY.length) { console.log(`\n${passes} passed, ${failures} failed (only ${nodeOnly.join(', ')})`); process.exit(failures ? 1 : 0); }
  } else {
    console.log('— part 1: the scoring engine (Node)');
    await partOne();
    await buildChecks();
  }
  if (!NO_BROWSER) { console.log('— part 2: the page (Chromium, simulated pen)'); await partTwo({}, CHECK_ONLY.length ? CHECK_ONLY : null); }
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
