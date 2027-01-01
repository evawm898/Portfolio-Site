/* hand-score.js — the /hand scoring engine. Pure: no DOM, no storage, no time.
   Runs the same in the page and in Node (tools/verify-hand.mjs drives it on
   written-down letters).

   WHAT IT SCORES. Self-consistency: how alike N repetitions of one thing are to
   EACH OTHER. There is no target letterform (that is deferred until a font
   exists), so every metric is a spread, never a distance to an ideal.

   WHAT IT NEVER DOES. Touch the ink. Analysis resamples a COPY of each stroke
   by arc length (straight-line interpolation along the raw polyline, which adds
   no shape the pen did not make) and measures that; the stored samples and the
   rendered polyline are the raw capture, always.

   INPUT
     strokes  [{ samples: [[x, y, t, pressure, tiltX, tiltY, twist], ...] }, ...]
              x, y in CSS px of the writing surface, y down; t in ms
     surface  { xh: x-height in CSS px, baselines: [y of each ruled row's baseline] }
     drill    { kind: 'letter' | 'word' | 'rhythm', text }

   OUTPUT  scoreAttempt() → { headline, metrics: {slant, xheight, baseline, shape,
           spacing, construction}, units, reps, overlay, notes }
   Each metric: { score 0-100 | null, value, unit, good, label, detail }.
   null = the metric does not apply to this drill (spacing on a single letter)
   or there was too little to measure; the headline re-weights over the rest.

   UNITS. Everything inside is measured in X-HEIGHTS (u right, v UP from the
   row's ruled baseline), so a 4 mm hand and a 6 mm hand score alike. */

import { ZONES } from './hand-lessons.js';
import { once } from './hand-samples.js';

export const FIELDS = ['x', 'y', 't', 'pressure', 'tiltX', 'tiltY', 'twist'];

/* SCORING_VERSION. Every stored attempt carries the version of the engine that
   scored it, and bests, trends and charts never compare across a version: they
   are segmented by it and the break is labelled. BUMP IT whenever a change
   alters any number this engine returns for an existing drill — a metric's
   definition, a "good" value, a weight, segmentation, the height or turn
   reading. tools/verify-hand.mjs holds the engine to its pins
   (hand-scoring-pins.js): every ready drill's numbers on fixed writing, per
   version, so a change that moves them without a bump fails the gate.
     0  unstamped: attempts stored before the stamp existed (Dec 1–3; scored by
        the L1, L2 or L3 engine — which one is not recorded)
     1  the engine as of L3 (#578): construction carries the stroke's turn, the
        bottom is the lowest group of near-baseline turning points
     2  ONE READING PER METRIC (Eva, Dec 4): every lesson reads slant in split
        runs, measures a hanging letter from the ruled line and cuts a word
        drill's repetitions at the writing's own gaps — what L4–L8 did under v1,
        now L1–L3 too; and the signature's shape scatter is the same reader as
        every drill's. Attempts under v1 are rescored (hand-rescore.js).
     3  THE TARGETS ARE HER OWN (Eva, Dec 16): each "good" value is her median
        over her first 68 scored attempts (one evening, a calibrated iPhone
        screen, every drill rescored by v2), rounded to two figures, so her
        typical attempt scores about 80. The weights did not move: 12 pairs of
        repeated attempts cannot rank six metrics (docs/hand-catalogue-plan.md).
        Every metric's DEFINITION is v2's; only the curve's scale changed.
     4  THE TARGETS ARE HER BEST DECILE (Eva, Dec 16, second ruling): each "good"
        value is her 10th percentile over the same 68 attempts — a quality she
        has demonstrably reached, which most attempts miss — two figures. Her
        median attempt scores 62 (v3: 80). The weights did not move, and every
        definition is still v2's. Eva: this is the last time the scale changes;
        re-anchoring as she improves is a deliberate bump like this one, never
        an automatic drift (nothing reads her data to move a target).
     5  SPACING LEAVES THE HEADLINE (Eva, Dec 16): its v4 target (0.025) rests on
        15 attempts and the best decile of that is a row of v's and two two-letter
        joins, so her median spacing score is 0 and it was a constant drag on
        every multi-letter composite. Spacing is still measured, scored and
        charted; the headline is the other five metrics, each at its own weight
        renormalised proportionally. A metric in HEADLINE_GATE enters the
        headline only when its target's evidence meets CALIBRATION_MIN (60
        attempts over 3 or more days); raising that evidence is a deliberate
        bump like this one. Every definition and target is v4's.
     6  A PEN SAMPLE COUNTS ONCE (Eva, Dec 30): her phone hands over the same
        group of pen events twice (hand-samples.js). Each copy made the pen jump
        back along its own line, so lengths, turning points and slant runs were
        read off strokes she did not write. The copies are left out before
        anything is measured. Every reader, target and weight is v5's; what they
        read is not, so this starts a new READING. */
export const SCORING_VERSION = 6;

/* READING: which measurement DEFINITION each scoring version reads. A bump that
   only moves a target or a weight keeps the reading, so the raw measurements
   (slant spread in degrees, x-height spread as a coefficient of variation, …)
   of two such versions are the same numbers: the progress page charts them
   across versions without a break. A bump that changes what is measured (a
   reader, segmentation, a height or turn reading) starts a new reading.
   tools/verify-hand.mjs holds every pinned value equal across the versions
   that share a reading (S7). Add the new version here with every bump. */
export const READING_OF = { 0: 0, 1: 1, 2: 2, 3: 2, 4: 2, 5: 2, 6: 3 };
export const READING_VERSION = READING_OF[SCORING_VERSION];
/* What a version changed, in the words the charts put on its break. */
export const CHANGED = { 6: 'repeated pen samples dropped' };

/* The value each metric calls "good" — mapped to a score of 80. The map is
   score = 100 · exp(-ln(1.25) · (value/good)²): 0 → 100, good → 80,
   2·good → 41, 3·good → 13. One curve for all six, so "80" means the same
   thing on every bar. */
export const GOOD = {
  slant: 2.5,        // degrees, sd of per-repetition slant (her best decile 2.548, n 68; v3 5.1, v2 3)
  xheight: 0.12,     // coefficient of variation of body height (her best decile 0.117, n 68; v3 0.15, v2 0.06)
  baseline: 0.061,   // RMS of bottoms about the fitted line, in x-heights (her best decile 0.0606, n 68; v3 0.092, v2 0.06)
  shape: 0.13,       // mean pairwise distance, fraction of the letter's RMS radius (her best decile 0.126, n 68; v3 0.16, v2 0.06)
  spacing: 0.025,    // coefficient of variation of inter-letter advance (her best decile 0.0247, n 15 — thin; v3 0.14, v2 0.12)
};
/* The earlier values, kept so the catalogue and the gate can say what moved. */
export const GOOD_V3 = { slant: 5.1, xheight: 0.15, baseline: 0.092, shape: 0.16, spacing: 0.14 };
export const GOOD_V2 = { slant: 3, xheight: 0.06, baseline: 0.06, shape: 0.06, spacing: 0.12 };

/* Shape and slant highest (the brief). Renormalised over the metrics that apply. */
export const WEIGHTS = { shape: 0.30, slant: 0.25, xheight: 0.15, baseline: 0.12, construction: 0.10, spacing: 0.08 };

/* THE HEADLINE GATE (v5). A metric listed here is measured, scored and charted
   always, but counts toward the headline only once the evidence its target rests
   on has reached CALIBRATION_MIN. The evidence is what the target was cut from
   (her attempts that carry the measurement, and the separate local days they
   were written on); it is changed only by a deliberate bump, never by reading
   her data. tools/verify-hand.mjs restates both figures (S28). */
export const CALIBRATION_MIN = { attempts: 60, days: 3 };
export const HEADLINE_GATE = {
  spacing: { attempts: 15, days: 1 },   // v4's 0.025: her best decile over 15 attempts, one evening
};
export function calibrated(key) {
  const e = HEADLINE_GATE[key];
  return !e || (e.attempts >= CALIBRATION_MIN.attempts && e.days >= CALIBRATION_MIN.days);
}
/* "not yet calibrated (n=15)", or null where the metric is in the headline. */
export function uncalibratedLabel(key) {
  return calibrated(key) ? null : `not yet calibrated (n=${HEADLINE_GATE[key].attempts})`;
}
/* The weights the headline uses: the metrics in it, renormalised to 1. */
export const HEADLINE_WEIGHTS = (() => {
  const kept = Object.entries(WEIGHTS).filter(([k]) => calibrated(k));
  const sum = kept.reduce((a, [, w]) => a + w, 0);
  return Object.fromEntries(kept.map(([k, w]) => [k, w / sum]));
})();

const K80 = Math.log(1.25);
export function toScore(value, good) {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(100 * Math.exp(-K80 * (value / good) ** 2));
}

/* ------------------------------------------------------------------ geometry */

export const DOT_MAX = 0.3;          // a stroke whose bbox is under this (xh) is a dot, when it is not alone
const CLUSTER_TOL = 0.15;     // strokes closer than this horizontally belong to one glyph
const MIN_BOUNDARY_GAP = 0.25;
const SIG_GAP = 1.2;            // signature: the gap that starts the next repetition (x-heights)
const WORD_GAP = 0.6;           // words by gaps — the cut when the gaps have no clear break (x-heights)
const WORD_BREAK_RATIO = 1.8;   // a jump in the sorted gaps this large is a break between letter gaps and word gaps
const BODY_TOP_MAX = 1.3;     // a turning point higher than this above the bottom is an ascender, not the body
const BOTTOM_GROUP = 0.25;    // turning points this close to the lowest one are all "where it sits"

function bboxOf(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { x0, y0, x1, y1 };
}
function pathLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}
/* Arc-length resample of a COPY: points every `step` along the raw polyline, by
   linear interpolation between consecutive samples, plus the true last point.
   No point is moved off the polyline the pen drew. */
export function resampleStep(pts, step) {
  if (pts.length === 0) return [];
  const out = [[pts[0][0], pts[0][1]]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], ay = pts[i - 1][1], bx = pts[i][0], by = pts[i][1];
    const seg = Math.hypot(bx - ax, by - ay);
    if (seg === 0) continue;
    let d = step - carry;
    while (d <= seg) {
      const f = d / seg;
      out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
      d += step;
    }
    carry = seg - (d - step);
  }
  const last = pts[pts.length - 1];
  const tail = out[out.length - 1];
  if (tail[0] !== last[0] || tail[1] !== last[1]) out.push([last[0], last[1]]);
  return out;
}
/* Exactly n points evenly along the polyline. */
export function resampleCount(pts, n) {
  if (pts.length === 0) return [];
  if (pts.length === 1 || n === 1) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
  const L = pathLength(pts);
  if (L === 0) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
  const out = [];
  let i = 1, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = (L * k) / (n - 1);
    while (i < pts.length - 1 && acc + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < target) {
      acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      i++;
    }
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const f = seg === 0 ? 0 : Math.min(1, Math.max(0, (target - acc) / seg));
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
  }
  return out;
}

function mean(a) { return a.reduce((s, x) => s + x, 0) / a.length; }
function sd(a) { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); }
function median(a) { const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function mode(arr) {
  const m = new Map();
  for (const x of arr) m.set(x, (m.get(x) || 0) + 1);
  let best = null, n = -1;
  for (const [k, c] of m) if (c > n) { best = k; n = c; }
  return { value: best, count: n, counts: m };
}

/* ------------------------------------------------------------- segmentation */

/* Which ruled row a stroke belongs to, from its bounding box in surface px (y
   down). EVERY STROKE IS ASSIGNED ON ITS OWN — never one row per record — to
   the row whose writing band's centre (baseline − 0.5 xh) is nearest the
   stroke's own centre: the anchor the scoring uses ('centre').

   WHY THE CENTRE AND NOT THE BOTTOM (Eva asked, Dec 18; docs/hand-measurement-
   check.md). Rows are 3.6 x-heights apart (RULE in hand-ink.js), so the centre
   anchor mis-assigns only a stroke whose centre is more than 1.8 xh from its
   band's centre. A bottom anchor (the baseline nearest the stroke's lowest
   point, 'bottom') mis-assigns any stroke reaching more than 1.8 xh below its
   baseline — a long descender drawn as its own stroke — and any mark sitting
   more than 1.8 xh above it. 'bottom' exists so the catalogue can AUDIT the
   assignment (how often the two disagree on real writing); the scoring reads
   'centre'. */
export function rowOf(bb, surface, anchor = 'centre') {
  const { xh, baselines } = surface;
  const y = anchor === 'bottom' ? bb.y1 : (bb.y0 + bb.y1) / 2;
  const off = anchor === 'bottom' ? 0 : 0.5 * xh;
  let row = 0, best = Infinity;
  baselines.forEach((b, i) => { const d = Math.abs(y - (b - off)); if (d < best) { best = d; row = i; } });
  return row;
}

/* Normalise one stroke into row coordinates: u = x / xh, v = (baseline − y) / xh. */
function prepStroke(stroke, index, surface) {
  const samples = once(stroke.samples), raw = samples.map((s) => [s[0], s[1]]);
  const bb = bboxOf(raw);
  const { xh, baselines } = surface;
  const row = rowOf(bb, surface);
  const base = baselines[row];
  const uv = raw.map((p) => [p[0] / xh, (base - p[1]) / xh]);
  const b = bboxOf(uv);
  return {
    index, row, uv, bb: b,
    len: pathLength(uv),
    size: Math.max(b.x1 - b.x0, b.y1 - b.y0),
    t0: samples[0][2], t1: samples[samples.length - 1][2],
  };
}

/* Strokes → glyph clusters (per row, by horizontal overlap) → repetitions.
   A letter drill: each cluster is one repetition. A word or rhythm drill: the
   clusters of a row are cut at the writing's own word gaps (WORDS BY GAPS
   below) — found from the writing, not from a fixed width. */
/* The count rule: a row's clusters cut at its largest gaps, as many cuts as
   clusters ÷ letters says there should be repetitions. */
function byCount(clustersByRow, k) {
  const reps = [];
  const total = clustersByRow.reduce((n, r) => n + r.clusters.length, 0);
  const wantReps = Math.max(clustersByRow.length, Math.round(total / k));
  const gaps = [];
  for (const { clusters } of clustersByRow) {
    for (let i = 1; i < clusters.length; i++) gaps.push({ cluster: clusters[i], gap: clusters[i].x0 - clusters[i - 1].x1 });
  }
  gaps.sort((a, b) => b.gap - a.gap);
  const cuts = new Set(gaps.slice(0, Math.max(0, wantReps - clustersByRow.length)).filter((g) => g.gap > MIN_BOUNDARY_GAP).map((g) => g.cluster));
  for (const { clusters } of clustersByRow) {
    let cur = null;
    for (const c of clusters) {
      if (!cur || cuts.has(c)) { cur = { row: c.row, letters: [] }; reps.push(cur); }
      cur.letters.push(c);
    }
  }
  return reps;
}

export function segment(strokes, surface, drill) {
  const prepped = strokes.map((s, i) => (s.samples && s.samples.length ? prepStroke(s, i, surface) : null)).filter(Boolean);
  const rows = new Map();
  for (const s of prepped) { if (!rows.has(s.row)) rows.set(s.row, []); rows.get(s.row).push(s); }
  const k = drill.scoring === 'signature' ? 1 : Math.max(1, drill.text.replace(/^-/, '').length);
  const clustersByRow = [];
  for (const [row, list] of [...rows].sort((a, b) => a[0] - b[0])) {
    list.sort((a, b) => a.bb.x0 - b.bb.x0);
    const clusters = [];
    for (const s of list) {
      const c = clusters[clusters.length - 1];
      if (c && s.bb.x0 <= c.x1 + CLUSTER_TOL) { c.strokes.push(s); c.x1 = Math.max(c.x1, s.bb.x1); }
      else clusters.push({ row, strokes: [s], x0: s.bb.x0, x1: s.bb.x1 });
    }
    clustersByRow.push({ row, clusters });
  }
  const reps = [];
  if (drill.scoring === 'signature') {
    /* A SIGNATURE has no letter count to go by: a repetition starts at a new
       row or at a gap of SIG_GAP x-heights or more (the drill asks for a wide
       space between signatures); anything closer is one mark. */
    for (const { clusters } of clustersByRow) {
      let cur = null;
      clusters.forEach((c, i) => {
        if (!cur || c.x0 - clusters[i - 1].x1 >= SIG_GAP) { cur = { row: c.row, letters: [] }; reps.push(cur); }
        cur.letters.push(c);
      });
    }
  } else if (k === 1) {
    for (const { clusters } of clustersByRow) for (const c of clusters) reps.push({ row: c.row, letters: [c] });
  } else {
    /* WORDS BY GAPS (every lesson since scoring v2; L7–L8 only under v1). A
       count rule (clusters ÷ letters) assumes every letter is its own cluster,
       so JOINED letters read as too few clusters and the cut lands inside
       words (six joined rn read as three). A repetition starts at every gap
       wider than the writing's own natural break: the sorted gaps' largest
       break; with none, the count the drill asked for.

       THE BREAK: every place the sorted gaps jump by WORD_BREAK_RATIO or more
       is a candidate, and the one kept splits the gaps (in log) into the two
       classes farthest apart for their weight (Otsu's between-class variance)
       — v1 kept the largest ratio, and a jump among the small letter gaps
       (0.3 → 0.7) can out-ratio the true break while splitting one gap off
       the rest weighs little.

       NO BREAK: with ordinary letter-spacing noise the gaps run on without a
       jump (0.42 … 1.19, then 1.33 … 1.70), and six joined rn are six equal
       gaps: the writing alone cannot tell "every gap is a word gap" from
       "the word gaps are the largest few". Two readings then compete — every
       gap over WORD_GAP is a word gap, or the count rule (the largest gaps,
       as many as clusters ÷ letters says) — and the one whose repetition
       count is nearer what the drill asked for (`reps`) is kept; a tie keeps
       the count rule. v1 always took the first, and cut a noisily spaced
       "tilt" at every letter (found unifying L1–L3 onto this reader, Dec 4). */
    const all = [];
    for (const { clusters } of clustersByRow) for (let i = 1; i < clusters.length; i++) all.push(clusters[i].x0 - clusters[i - 1].x1);
    const sorted = all.filter((g) => g > 0).sort((a, b) => a - b);
    const logs = sorted.map((g) => Math.log(Math.max(g, 0.05)));
    const total = logs.reduce((a, b) => a + b, 0), N = logs.length;
    let cut = null, best = -1, run = 0;
    for (let i = 0; i + 1 < N; i++) {
      run += logs[i];
      const lo = Math.max(sorted[i], 0.05);
      if (sorted[i + 1] / lo < WORD_BREAK_RATIO) continue;
      const w0 = (i + 1) / N, m0 = run / (i + 1), m1 = (total - run) / (N - i - 1);
      const between = w0 * (1 - w0) * (m0 - m1) ** 2;
      if (between > best) { best = between; cut = Math.sqrt(lo * sorted[i + 1]); }
    }
    const byGap = (cutAt) => {
      const out = [];
      for (const { clusters } of clustersByRow) {
        let cur = null;
        clusters.forEach((c, i) => {
          if (!cur || c.x0 - clusters[i - 1].x1 > Math.max(cutAt, MIN_BOUNDARY_GAP)) { cur = { row: c.row, letters: [] }; out.push(cur); }
          cur.letters.push(c);
        });
      }
      return out;
    };
    if (cut != null) reps.push(...byGap(cut));
    else {
      const a = byGap(WORD_GAP), b = byCount(clustersByRow, k);
      const asked = drill.reps || 0;
      reps.push(...(asked && Math.abs(a.length - asked) < Math.abs(b.length - asked) ? a : b));
    }
  }
  for (const r of reps) r.strokes = r.letters.flatMap((c) => c.strokes).sort((a, b) => a.index - b.index);
  return { reps, strokeCount: prepped.length, k };
}

/* The thing compared for shape, slant, height and construction. A rhythm drill
   repeats one letter, so its units are the letters; otherwise the repetitions. */
export function unitsOf(seg, drill) {
  if (drill.kind === 'rhythm') {
    const out = [];
    seg.reps.forEach((r, ri) => r.letters.forEach((c) => out.push({ rep: ri, row: c.row, strokes: [...c.strokes].sort((a, b) => a.index - b.index) })));
    return out;
  }
  return seg.reps.map((r, ri) => ({ rep: ri, row: r.row, strokes: r.strokes }));
}

function isDot(stroke, unit) { return unit.strokes.length > 1 && stroke.size < DOT_MAX; }

/* ----------------------------------------------------------------- features */

/* Turning points of v along a stroke, with hysteresis (prominence p), the two
   ends included — a stem's top is usually where the pen came down. A stroke
   with less vertical range than 0.25 x-heights (a crossbar) has none. */
export function extrema(uv, p = 0.12) {
  const maxima = [], minima = [];
  const pts = resampleStep(uv, 0.04);
  if (pts.length < 2) return { maxima, minima };
  let lo = Infinity, hi = -Infinity;
  for (const q of pts) { if (q[1] < lo) lo = q[1]; if (q[1] > hi) hi = q[1]; }
  if (hi - lo < 0.25) return { maxima, minima };
  let state = 0, cMax = pts[0][1], cMin = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const v = pts[i][1];
    if (state === 0) {
      if (v > cMax) cMax = v; if (v < cMin) cMin = v;
      if (v <= cMax - p) { maxima.push(cMax); state = -1; cMin = v; }
      else if (v >= cMin + p) { minima.push(cMin); state = 1; cMax = v; }
    } else if (state === 1) {
      if (v > cMax) cMax = v;
      else if (v <= cMax - p) { maxima.push(cMax); state = -1; cMin = v; }
    } else {
      if (v < cMin) cMin = v;
      else if (v >= cMin + p) { minima.push(cMin); state = 1; cMax = v; }
    }
  }
  if (state === 1) maxima.push(cMax); else if (state === -1) minima.push(cMin);
  return { maxima, minima };
}

/* Slant: the dominant angle of the near-vertical runs, from vertical, positive
   = the top leans RIGHT. Each run's axis is its principal direction (PCA).

   SPLIT RUNS (every lesson since scoring v2). Without them a run is every
   consecutive point within 40° of vertical, so a v's two arms (±17°) are ONE
   run, its PCA axis is whichever of the V's width and height is larger, and a
   v a little shorter than wide reads as leaning ~90°: on w a pure height change
   took slant to 0. A run ends where the pen REVERSES — goes up after going
   down (a v's point, a w's three) — which is exactly where two arms meet and
   is never true on an o's side, however tight: the side turns, but keeps
   going down. v1's L4–L8 reading ended a run where the direction had drifted
   20° from the run's first step, and an o's side drifts 80° (−40° to +40°):
   it came apart into runs too short to read and slant was unreadable on
   every round letter; a turn measured over any window does the same on a
   small round letter, whose side turns as fast as a v's point (found
   unifying L1–L3 onto this reader, Dec 4: a noisy c's slant read 0). A
   near-vertical step moves at least 0.077 xh in v, so the pen's jitter
   (≈ 0.01 xh) cannot fake a reversal. */
export function slantOf(unit) {
  let wsum = 0, asum = 0;
  for (const r of steepRuns(unit)) { wsum += r.len; asum += r.lean * r.len; }
  return wsum > 0 ? asum / wsum : null;
}
/* The near-vertical runs themselves, dots left out: [{ lean, len, down, pts }], `down`: the pen was pulled down it.
   `within`: degrees from vertical a run may go. */
export function steepRuns(unit, within = 40) {
  const out = [];
  for (const s of unit.strokes) {
    if (isDot(s, unit)) continue;
    const pts = resampleStep(s.uv, 0.1);
    if (pts.length < 2) continue;
    let run = [pts[0]], dir = 0;
    const flush = () => {
      if (run.length >= 3) {
        const L = pathLength(run);
        if (L >= 0.35) out.push({ lean: pcaAngle(run), len: L, down: run[run.length - 1][1] < run[0][1], pts: run });
      }
    };
    for (let i = 1; i < pts.length; i++) {
      let du = pts[i][0] - pts[i - 1][0], dv = pts[i][1] - pts[i - 1][1];
      const sign = Math.sign(dv);
      if (dv < 0) { du = -du; dv = -dv; }
      const ang = Math.atan2(du, dv) * 180 / Math.PI;
      if (Math.abs(ang) >= within) { flush(); run = [pts[i]]; dir = 0; continue; }
      if (dir && sign && sign !== dir) { flush(); run = [pts[i - 1]]; }   // the pen reversed: a point
      run.push(pts[i]);
      if (sign) dir = sign;
    }
    flush();
  }
  return out;
}
function pcaAngle(pts) {
  const mu = mean(pts.map((p) => p[0])), mv = mean(pts.map((p) => p[1]));
  let suu = 0, svv = 0, suv = 0;
  for (const p of pts) { const a = p[0] - mu, b = p[1] - mv; suu += a * a; svv += b * b; suv += a * b; }
  // principal axis angle from the u axis, then expressed from vertical
  const th = 0.5 * Math.atan2(2 * suv, suu - svv);
  let du = Math.cos(th), dv = Math.sin(th);
  if (dv < 0) { du = -du; dv = -dv; }
  return Math.atan2(du, dv) * 180 / Math.PI;
}

/* Heights. bottom = where the letter sits (median of the low turning points
   near the baseline), body = the median of high turning points that lie
   within the body (not an ascender top, not a dot).

   HANGING LETTERS (every lesson since scoring v2; L4–L8 only under v1). A j
   has no point resting on the baseline: its only low turning point is the tip
   of its descender, so the fallback (the lowest point) made the baseline metric
   measure the descender's length. A letter with no low turning point near the
   baseline is measured from the RULED baseline (v = 0) and is left out of
   baseline drift (`resting: false`). */
export function heightsOf(unit) {
  const maxima = [], minima = [];
  let vmax = -Infinity, vmin = Infinity;
  for (const s of unit.strokes) {
    if (isDot(s, unit)) continue;
    const e = extrema(s.uv);
    maxima.push(...e.maxima); minima.push(...e.minima);
    if (s.bb.y1 > vmax) vmax = s.bb.y1; if (s.bb.y0 < vmin) vmin = s.bb.y0;
  }
  if (!Number.isFinite(vmax)) {
    for (const s of unit.strokes) { vmax = Math.max(vmax, s.bb.y1); vmin = Math.min(vmin, s.bb.y0); }
  }
  // where it sits: the low turning points near the baseline, the lowest group
  // only — an e starts mid-height and climbs, and that start is a turning point
  // (the ends are included), not a place the letter rests on.
  const nearBase = minima.filter((v) => v > -0.5 && v < 0.6);
  const floor = nearBase.length ? Math.min(...nearBase) : vmin;
  const resting = nearBase.filter((v) => v <= floor + BOTTOM_GROUP);
  const hangs = !resting.length;
  const bottom = resting.length ? median(resting) : hangs ? 0 : vmin;
  const bodyTops = maxima.filter((v) => v - bottom > 0.4 && v - bottom < BODY_TOP_MAX);
  return {
    bottom,
    resting: !hangs,
    body: bodyTops.length ? median(bodyTops) - bottom : null,
    full: vmax - bottom,
    top: vmax - bottom,       // how far the highest ink stands above where it sits
    depth: bottom - vmin,     // how far the lowest ink falls below it
  };
}

/* Branch height (the L2 family: n m h r b p). A branching stroke pulls down to
   the baseline (or the descender), climbs back up INSIDE the stem, then leaves
   it to make the arch. The branch is where it leaves: the first point after
   the stem's lowest point that stands BRANCH_OFF to the right of the stem's
   own line, walked back to the last point within BRANCH_ON of it (the down-run's principal axis, so a slanted stem is followed, not
   read as a departure). Measured from the unit's bottom, in x-heights. Only the
   first branch of each stroke counts (an m's second arch branches off its own
   middle leg, a different thing). Descriptive: it is a note, not a scored
   metric, so the headline is the same six metrics as every lesson. */
const BRANCH_OFF = 0.12;     // clearly off the stem
const BRANCH_ON = 0.03;      // still on it (the stem's own width of wobble)
const BRANCH_MIN_CLIMB = 0.2;
export function branchesOf(unit, bottom) {
  const out = [];
  for (const s of unit.strokes) {
    if (isDot(s, unit)) continue;
    const pts = resampleStep(s.uv, 0.02);
    if (pts.length < 8) continue;
    // the first descent: from the start down to its lowest point before the pen turns up by 0.12
    let imin = 0;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][1] < pts[imin][1]) imin = i;
      else if (pts[i][1] > pts[imin][1] + 0.12) break;
    }
    if (pts[0][1] - pts[imin][1] < 0.5) continue;          // no stem pulled down first
    const run = pts.slice(0, imin + 1);
    const a = pcaAngle(run) * Math.PI / 180;                // stem direction from vertical, + leans right
    const dir = [Math.sin(a), Math.cos(a)];                 // up the stem
    const base = pts[imin];
    for (let j = imin + 1; j < pts.length; j++) {
      const du = pts[j][0] - base[0], dv = pts[j][1] - base[1];
      const off = du * dir[1] - dv * dir[0];                // signed distance to the right of the stem line
      if (off > BRANCH_OFF) {
        // back to where it left: the last point still within BRANCH_ON of the stem line
        let k = j;
        while (k > imin + 1) {
          const eu = pts[k - 1][0] - base[0], ev = pts[k - 1][1] - base[1];
          if (eu * dir[1] - ev * dir[0] <= BRANCH_ON) break;
          k--;
        }
        if (pts[k][1] - base[1] >= BRANCH_MIN_CLIMB) out.push(pts[k][1] - bottom);
        break;
      }
    }
  }
  return out;
}

function unitCentreU(unit) {
  let x0 = Infinity, x1 = -Infinity;
  for (const s of unit.strokes) { x0 = Math.min(x0, s.bb.x0); x1 = Math.max(x1, s.bb.x1); }
  return (x0 + x1) / 2;
}
function unitLeftU(unit) { return Math.min(...unit.strokes.map((s) => s.bb.x0)); }

/* Construction: how many strokes, and which way each went (start → end chord,
   named by the nearest of eight compass directions with v up; a dot is 'dot',
   a stroke ending where it began is 'loop'). The NAME is for reading; two
   repetitions are "built the same way" when they have the same number of
   strokes, the same kind for each, and each chord within SAME_DIR of the other's
   — an angle, not a shared compass bin, so a chord near a bin's edge (an h's
   top-left to bottom-right, about 73° below horizontal) does not count as a
   change of construction when the slant moves it by a degree.

   A chord cannot tell an o drawn anticlockwise from one drawn clockwise (both
   end where they began), nor an a whose bowl went the wrong way round (the
   chord is the stem's). So each stroke also carries its TURN: the sign of the
   area it encloses (closed by its chord), read on the samples inside the body
   band only — a g's tail hooks the other way and would cancel its bowl. A turn
   counts only past TURN_MIN_AREA (a stem's wobble encloses nothing), and two
   strokes differ by turn only when BOTH turn, the opposite ways. */
const DIRS = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
const SAME_DIR = 45;
const TURN_MIN_AREA = 0.12;    // x-heights²: a quarter of an o's 0.47; an h's arch encloses 0.22, a t's foot hook 0.11
const BAND_SLACK = 0.1;        // the body band reaches this far past the bottom and the top
export function turnOf(uv, lo = -Infinity, hi = Infinity) {
  const pts = uv.filter((p) => p[1] >= lo && p[1] <= hi);
  if (pts.length < 3) return 0;
  let A = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    A += p[0] * q[1] - q[0] * p[1];
  }
  A /= 2;                       // > 0 anticlockwise (v is up)
  return Math.abs(A) < TURN_MIN_AREA ? 0 : Math.sign(A);
}
export function constructionOf(unit, h) {
  const lo = h ? h.bottom - BAND_SLACK : -Infinity;
  const hi = h ? h.bottom + (h.body ?? 1) + BAND_SLACK : Infinity;
  const angles = [], turns = [];
  const parts = unit.strokes.map((s) => {
    if (isDot(s, unit)) { angles.push(null); turns.push(0); return 'dot'; }
    turns.push(turnOf(s.uv, lo, hi));
    const a = s.uv[0], b = s.uv[s.uv.length - 1];
    const du = b[0] - a[0], dv = b[1] - a[1];
    if (Math.hypot(du, dv) < 0.2) { angles.push(null); return 'loop'; }
    const ang = Math.atan2(dv, du);
    angles.push(ang * 180 / Math.PI);
    return DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
  });
  const order = parts.map((p, i) => (turns[i] ? `${p} ${turns[i] > 0 ? 'anticlockwise' : 'clockwise'}` : p)).join(', ');
  return { count: unit.strokes.length, order, parts, angles, turns };
}
export function sameConstruction(a, b) {
  if (a.count !== b.count) return false;
  for (let i = 0; i < a.count; i++) {
    if (a.turns[i] && b.turns[i] && a.turns[i] !== b.turns[i]) return false;
    if ((a.angles[i] == null) !== (b.angles[i] == null)) return false;
    if (a.angles[i] == null) { if (a.parts[i] !== b.parts[i]) return false; continue; }
    const d = Math.abs(((a.angles[i] - b.angles[i] + 540) % 360) - 180);
    if (d > SAME_DIR) return false;
  }
  return true;
}

/* The bowl (the L3 family: o c e a d g q). Descriptive, like the branch: a note,
   not a scored metric. For one letter: its WIDTH, the horizontal extent of the
   ink inside the body band (so a d's ascender, a q's descender and a g's tail,
   which hooks left past the bowl, are not counted), as a fraction of its body
   height; where its first stroke STARTS, as a clock position about the bowl's
   centre (12 at the top, 3 at the right); and which way its main stroke TURNS
   (the stroke enclosing the most area inside the band). */
export function bowlOf(cluster) {
  const unit = { strokes: cluster.strokes };
  const h = heightsOf(unit);
  const H = h.body ?? 1;
  const lo = h.bottom - BAND_SLACK, hi = h.bottom + H + BAND_SLACK;
  let x0 = Infinity, x1 = -Infinity;
  for (const s of unit.strokes) {
    if (isDot(s, unit)) continue;
    for (const p of s.uv) if (p[1] >= h.bottom - 0.02 && p[1] <= h.bottom + H + 0.02) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }
  }
  if (!Number.isFinite(x0) || x1 - x0 < 0.1) return null;
  const width = x1 - x0;
  const first = unit.strokes.find((s) => !isDot(s, unit));
  const p = first.uv[0];
  const deg = Math.atan2((p[1] - (h.bottom + H / 2)) / H, (p[0] - (x0 + x1) / 2) / width) * 180 / Math.PI;
  const clock = (((90 - deg) / 30) % 12 + 12) % 12;      // 0 = 12 o'clock
  let turn = 0, best = 0;
  for (const s of unit.strokes) {
    if (isDot(s, unit)) continue;
    const pts = s.uv.filter((q) => q[1] >= lo && q[1] <= hi);
    let A = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; A += a[0] * b[1] - b[0] * a[1]; }
    if (Math.abs(A / 2) > best) { best = Math.abs(A / 2); turn = turnOf(s.uv, lo, hi); }
  }
  return { width: width / H, clock, turn };
}
/* The ampersand's bar (L6). Descriptive, a note, not a scored metric. The
   BODY is the longest stroke; every other stroke (dots included: a short tick
   is still a mark) is bar. The bar is THROUGH when one of its segments crosses
   one of the body's; otherwise it is TICKS when it stands both above and below
   the body's middle without touching it (two marks with a gap where the body
   is), APART when it misses the body some other way, and NONE when the letter
   is one stroke. Eva's ruling (Dec 4): both bake-off candidates are drilled
   with the bar through, so the bake-off compares only attempts whose bar
   crossed in every repetition (hand.js), and the orientation is the one thing
   measured. */
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
export function barOf(unit) {
  const strokes = unit.strokes.filter((s) => s.uv.length);
  if (strokes.length < 2) return { kind: 'none' };
  let bi = 0;
  strokes.forEach((s, i) => { if (s.len > strokes[bi].len) bi = i; });
  const body = strokes[bi].uv, bars = strokes.filter((_, i) => i !== bi);
  for (const s of bars) for (let i = 1; i < s.uv.length; i++) for (let j = 1; j < body.length; j++)
    if (segCross(s.uv[i - 1], s.uv[i], body[j - 1], body[j])) return { kind: 'through' };
  let lo = Infinity, hi = -Infinity;
  for (const p of body) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  const mid = (lo + hi) / 2;
  const above = bars.some((s) => s.uv.every((p) => p[1] > mid)), below = bars.some((s) => s.uv.every((p) => p[1] < mid));
  return { kind: above && below ? 'ticks' : 'apart' };
}
/* An attempt's stored bar record (scoresOf): does it carry the bar through in
   every repetition? An attempt with no record (not an ampersand, or stored
   before the record existed) is not judged by it. */
export function barCrossesAll(scores) {
  const b = scores && scores.bar;
  return !b || (b.n > 0 && b.through === b.n);
}

/* The bake-off (L6). Each candidate construction carries the shape scatter of
   every attempt at it (under ONE scoring version); the ranking is by the mean,
   lowest first — the most consistent. It is a measurement, never a choice: the
   page reports it, and a ranking is only SETTLED once every candidate has
   BAKEOFF_MIN attempts. */
export const BAKEOFF_MIN = 3;
export function bakeOff(candidates) {
  const rows = candidates.map((c) => ({ id: c.id, label: c.label, n: c.scatters.length, mean: c.scatters.length ? mean(c.scatters) : null, leftOut: c.leftOut || 0 }));
  const tried = rows.filter((r) => r.n).sort((a, b) => a.mean - b.mean);
  const untried = rows.filter((r) => !r.n);
  return { ranked: [...tried, ...untried], leader: tried.length ? tried[0] : null, settled: rows.every((r) => r.n >= BAKEOFF_MIN) };
}

/* Distinguishability (L7's confusable pairs: rn/m, cl/d, vv/w). How far apart
   two of the writer's own forms are, against how far apart her repetitions of
   either are from each other. cross = the mean shape distance between every
   unit of A and every unit of B (the same normalised shapes and distance the
   shape metric uses); within = each set's own mean pairwise distance. The
   two forms are DISTINCT when cross is at least DISTINCT_RATIO times the
   larger within (floored at SHAPE_FLOOR, so a perfectly repeated pair is not
   called distinct on a division by zero). */
const DISTINCT_RATIO = 2;
const SHAPE_FLOOR = 0.03;
export function distinguishability(unitsA, unitsB) {
  if (unitsA.length < 2 || unitsB.length < 2) return null;
  const m = 60;
  const A = unitsA.map((u) => shapePoints(u, m)), B = unitsB.map((u) => shapePoints(u, m));
  const within = (X) => { let s = 0, n = 0; for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) { s += shapeDistance(X[i], X[j]); n++; } return s / n; };
  let cs = 0, cn = 0;
  for (const a of A) for (const b of B) { cs += shapeDistance(a, b); cn++; }
  const cross = cs / cn, wA = within(A), wB = within(B);
  const ref = Math.max(wA, wB, SHAPE_FLOOR);
  return { cross, withinA: wA, withinB: wB, ratio: cross / ref, distinct: cross >= DISTINCT_RATIO * ref };
}

/* Diagonals (the L4 family: v w x y k z). Descriptive: a note, not a scored
   metric. The straight runs of a letter's strokes that are neither stems
   (within DIAG_MIN of vertical) nor bars (past DIAG_MAX), at least DIAG_LEN
   long, each read as its principal axis's angle from vertical (+ = the top
   leans right, '/'; − = '\\'). A run ends where the pen's direction has drifted
   more than DIAG_TURN from the run's first step, so a v's two arms are two
   runs. Read at 0.1 xh steps: at finer steps the pen's own jitter (a quarter
   pixel on a 30 px x-height) reads as turns and breaks an arm into pieces too
   short to count. */
const DIAG_MIN = 8, DIAG_MAX = 65, DIAG_LEN = 0.4, DIAG_TURN = 25;
export function diagonalsOf(unit) {
  const out = [];
  for (const s of unit.strokes) {
    if (isDot(s, unit)) continue;
    const pts = resampleStep(s.uv, 0.1);
    if (pts.length < 3) continue;
    let start = 0, dir0 = null;
    const flush = (end) => {
      const run = pts.slice(start, end + 1);
      if (run.length >= 3 && pathLength(run) >= DIAG_LEN) {
        const a = pcaAngle(run);
        if (Math.abs(a) >= DIAG_MIN && Math.abs(a) <= DIAG_MAX) out.push(a);
      }
    };
    for (let i = 1; i < pts.length; i++) {
      const d = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) * 180 / Math.PI;
      if (dir0 == null) { dir0 = d; continue; }
      const turn = Math.abs(((d - dir0 + 540) % 360) - 180);
      if (turn > DIAG_TURN) { flush(i - 1); start = i - 1; dir0 = d; }
    }
    flush(pts.length - 1);
  }
  return out;
}

function clockText(c) {
  const half = Math.round(c * 2) / 2;
  const hr = Math.floor(half) === 0 ? 12 : Math.floor(half);
  return half % 1 ? `half past ${hr}` : `${hr} o'clock`;
}

/* Shape: each unit's ink as one ordered point set (strokes in drawn order, the
   points shared out by length), centred and scaled to unit RMS radius. */
export function shapePoints(unit, n) {
  const strokes = unit.strokes.filter((s) => s.len > 0 || s.uv.length);
  const L = strokes.reduce((a, s) => a + s.len, 0) || 1;
  const pts = [];
  for (const s of strokes) {
    const m = Math.max(1, Math.round((n * s.len) / L));
    pts.push(...resampleCount(s.uv, m));
  }
  const cu = mean(pts.map((p) => p[0])), cv = mean(pts.map((p) => p[1]));
  const r = Math.sqrt(mean(pts.map((p) => (p[0] - cu) ** 2 + (p[1] - cv) ** 2))) || 1;
  return pts.map((p) => [(p[0] - cu) / r, (p[1] - cv) / r]);
}
function meanNearest(A, B) {
  let s = 0;
  for (const a of A) {
    let best = Infinity;
    for (const b of B) { const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; if (d < best) best = d; }
    s += Math.sqrt(best);
  }
  return s / A.length;
}
/* Distance between two normalised shapes: the symmetric mean nearest-point
   distance (order-invariant, so a letter built in a different stroke order is
   counted once, by the construction metric, not twice), minimised over a
   rotation of ±15° (slant has its own metric; a wider search would let an n
   match a u). Position and scale are already normalised out. */
export function shapeDistance(A, B) {
  let best = Infinity;
  for (let deg = -15; deg <= 15; deg += 1.5) {
    const th = deg * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
    const R = B.map((p) => [c * p[0] - s * p[1], s * p[0] + c * p[1]]);
    const d = (meanNearest(A, R) + meanNearest(R, A)) / 2;
    if (d < best) best = d;
  }
  return best;
}

/* ------------------------------------------------------------------ metrics */

function metric(key, label, value, unitLabel, detail, scoreOverride) {
  const score = scoreOverride !== undefined ? scoreOverride : (value == null ? null : toScore(value, GOOD[key]));
  return { key, label, value, unit: unitLabel, good: GOOD[key] ?? null, score, detail };
}

/* ONE READING PER METRIC (Eva, Dec 4). Each named metric is computed by
   exactly ONE reader below, and every scoring mode, lesson and drill calls that
   reader: the readers take a context ({ units, seg, drill, hs } — the signature
   adds all, durations, limit) and read nothing from a drill but its CONTENT
   (`text`, `kind`, `reps`) and the signature's `scoring` / `timeLimitMs`. Under v1 the
   lessons carried reading options (`slantRuns`, `hanging`, `words`) and L1–L3
   read three metrics by a different code path from L4–L8, and the signature's
   shape scatter was a second copy of the pairwise loop; tools/verify-hand.mjs
   (S18) fails if either kind of split comes back: a drill field outside the
   content list read by this file, a lesson that carries an option, a metric
   whose scored value is not its reader's answer on the same context, or a
   drill whose metrics move when its non-content fields are dropped.

   A reader returns { metric, data } — data is what the page draws beside the
   bar (distances, the medoid, the construction table). */
function readSlant(ctx) {
  const per = ctx.units.map((u) => slantOf(u));
  const sl = per.filter((x) => x != null);
  return { data: { per }, metric: sl.length >= 2
    ? metric('slant', LABELS.slant, sd(sl), '°', `leaning ${fmt(Math.abs(mean(sl)), 1)}° ${mean(sl) >= 0 ? 'right' : 'left'} of vertical on average, over ${sl.length}`)
    : metric('slant', LABELS.slant, null, '°', 'no near-vertical strokes to read') };
}
function readXHeight(ctx) {
  const { hs, drill } = ctx;
  const n = ctx.units.length;
  const bodies = hs.map((h) => h.body).filter((x) => x != null);
  let hv, which;
  const single = drill.kind === 'letter' && drill.text.length === 1 ? drill.text : null;
  const ascender = single && ZONES.asc.includes(single);
  if (!ascender && bodies.length >= Math.max(2, Math.ceil(0.6 * n))) { hv = bodies; which = 'body height'; }
  else { hv = hs.map((h) => h.full).filter((x) => x > 0); which = ascender ? `full height (${single} is an ascender letter)` : 'full height (no body turning points to read)'; }
  if (hs.some((h) => !h.resting)) which += ', from the ruled baseline where the letter has no point resting on it (so its place on the line shows here too)';
  return { metric: hv.length >= 2
    ? metric('xheight', LABELS.xheight, sd(hv) / mean(hv), '', `${which}: mean ${fmt(mean(hv), 2)} x-heights, ±${fmt(100 * sd(hv) / mean(hv), 1)}%`)
    : metric('xheight', LABELS.xheight, null, '', 'too few heights to read'), data: { which } };
}
/* Baseline drift — RMS of bottoms about a line fitted across each row. */
function readBaseline(ctx) {
  const { units, hs } = ctx;
  const pts = units.map((u, i) => ({ row: u.row, x: unitCentreU(u), v: hs[i].bottom, resting: hs[i].resting })).filter((p) => p.resting);
  const hanging = units.length - pts.length;
  const resid = [];
  let slopeNote = null;
  const byRow = new Map();
  for (const p of pts) { if (!byRow.has(p.row)) byRow.set(p.row, []); byRow.get(p.row).push(p); }
  const pooled = [];
  for (const [, list] of byRow) { if (list.length >= 3) resid.push(...fitResid(list).resid); else pooled.push(...list); }
  if (pooled.length >= 3) resid.push(...fitResid(pooled).resid);
  else if (pooled.length) { const m = mean(pooled.map((p) => p.v)); resid.push(...pooled.map((p) => p.v - m)); }
  if (pts.length >= 3) {
    const f = fitResid(pts);
    const deg = Math.atan(f.b) * 180 / Math.PI;
    if (Math.abs(deg) >= 0.5) slopeNote = `the row runs ${deg > 0 ? 'uphill' : 'downhill'} ${fmt(Math.abs(deg), 1)}°`;
  }
  const rms = Math.sqrt(mean(resid.map((r) => r * r)));
  return { metric: pts.length >= 3
    ? metric('baseline', LABELS.baseline, rms, 'xh', `bottoms wander ±${fmt(rms, 3)} x-heights about the fitted line` + (slopeNote ? `; ${slopeNote}` : ''))
    : metric('baseline', LABELS.baseline, null, 'xh', hanging ? `no point resting on the baseline in ${hanging} of ${units.length} (the letter hangs below the line), so there is no drift to read` : 'need three repetitions') };
}
/* Shape scatter — the mean pairwise distance (every drill, the signature
   included: under v1 the signature had its own copy at a fixed 72 points). */
function readShape(ctx) {
  const { units } = ctx;
  const n = units.length;
  const what = ctx.drill.scoring === 'signature' ? "the signature's size" : 'letter size';
  if (n < 2) return { metric: metric('shape', LABELS.shape, null, '', 'too few to compare'), data: { dist: [], medoid: 0 } };
  const m = n > 12 ? 48 : 72;
  const shapes = units.map((u) => shapePoints(u, m));
  const dist = Array.from({ length: n }, () => new Array(n).fill(0));
  let sum = 0, pairs = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = shapeDistance(shapes[i], shapes[j]);
    dist[i][j] = dist[j][i] = d; sum += d; pairs++;
  }
  const scatter = sum / pairs;
  const medoid = dist.map((row) => row.reduce((a, b) => a + b, 0)).reduce((bi, s, i, arr) => (s < arr[bi] ? i : bi), 0);
  const worst = dist.map((row) => row.reduce((a, b) => a + b, 0) / (n - 1)).reduce((bi, s, i, arr) => (s > arr[bi] ? i : bi), 0);
  return { metric: metric('shape', LABELS.shape, scatter, '', `mean pairwise distance ${fmt(100 * scatter, 1)}% of ${what}; repetition ${worst + 1} sits furthest from the rest`), data: { dist, medoid } };
}
function readSpacing(ctx) { return { metric: spacingOf(ctx.seg, ctx.drill) }; }
function readConstruction(ctx) {
  const { units, hs, notes } = ctx;
  const n = units.length;
  const cons = units.map((u, i) => constructionOf(u, hs[i]));
  const cm = mode(cons.map((c) => c.count));
  const sameCount = cons.map((c, i) => i).filter((i) => cons[i].count === cm.value);
  // the reference build: the one the most others agree with (ties: the earliest)
  let ref = sameCount[0], refAgree = -1;
  for (const i of sameCount) {
    const a = sameCount.filter((j) => sameConstruction(cons[i], cons[j])).length;
    if (a > refAgree) { ref = i; refAgree = a; }
  }
  const same = cons.map((c) => sameConstruction(c, cons[ref]));
  const om = { value: cons[ref].order, count: refAgree };
  const countFrac = cm.count / n, orderFrac = om.count / sameCount.length;
  const cScore = Math.round(100 * (0.6 * countFrac + 0.4 * orderFrac));
  let cDetail;
  if (cm.counts.size > 1) {
    const parts = [...cm.counts].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${c} of ${n} in ${k} stroke${k === 1 ? '' : 's'}`);
    cDetail = `built differently: ${parts.join(', ')}`;
    if (notes) notes.push(`Construction varies — ${parts.join(', ')}.`);
  } else if (orderFrac < 1) {
    cDetail = `${cm.value} stroke${cm.value === 1 ? '' : 's'} every time, but the order or direction changed in ${sameCount.length - om.count} of ${n}`;
  } else cDetail = `${cm.value} stroke${cm.value === 1 ? '' : 's'} every time, same order and direction (${om.value})`;
  return { metric: metric('construction', LABELS.construction, countFrac, '', cDetail, cScore),
    data: { counts: cons, modal: om.value, modalCount: cm.value, same } };
}
/* Duration (the signature only): the spread (coefficient of variation) of the
   repetitions' times inside the limit, scaled by the share inside it. */
function readDuration(ctx) {
  const { durations, limit } = ctx;
  const kept = durations.filter((d) => d <= limit);
  if (kept.length < 2) return { metric: { key: 'duration', label: 'duration', value: null, unit: '', good: SIG_GOOD_DURATION, score: null, detail: 'too few signatures inside the time limit' } };
  const cv = sd(kept) / mean(kept);
  const share = kept.length / durations.length;
  return { metric: { key: 'duration', label: 'duration', value: cv, unit: '', good: SIG_GOOD_DURATION, score: Math.round(toScore(cv, SIG_GOOD_DURATION) * share),
    detail: `${fmt(mean(kept) / 1000, 2)} s on average, ±${fmt(100 * cv, 1)}%; ${kept.length} of ${durations.length} inside the ${fmt(limit / 1000, 1)} s limit` } };
}
export const READERS = { slant: readSlant, xheight: readXHeight, baseline: readBaseline, shape: readShape, spacing: readSpacing, construction: readConstruction, duration: readDuration };
/* The drill fields this file may read (S18 holds it): content, plus the
   signature's mode and limit. A reading option on a lesson is not one. */
export const DRILL_FIELDS_READ = ['text', 'kind', 'reps', 'scoring', 'timeLimitMs'];

/* THE SIGNATURE (L9, `scoring: 'signature'`). A mark, not letters: slant,
   x-height, baseline and spacing mean nothing for it and are not computed at
   all. Two metrics only: SHAPE scatter (the same reader as every drill) and
   DURATION — the spread (coefficient of variation) of each repetition's time
   from the pen's first touch to its last lift. And a TIME LIMIT per repetition
   (`drill.timeLimitMs`; none — Infinity — while calibrating or uncalibrated): a
   repetition over it does not count — a signature that only works slowly is
   not a signature — the note says how many, and the duration score is scaled
   by the share INSIDE the limit (5 of 8 inside: × 0.625), so a slow set cannot
   score as a fast one. Fewer than two inside the limit: no score. */
/* The limit is never guessed (Eva, Dec 4). The first signature session
   CALIBRATES it: SIG_CALIBRATION_REPS signatures with no limit, and the limit
   is set at their MEDIAN duration; every later session enforces it, and
   settings can ask for a fresh calibration. signatureCalibration reads a
   scored calibration attempt: the median of every repetition's duration, or
   null if fewer than SIG_CALIBRATION_REPS were written. */
export const SIG_CALIBRATION_REPS = 10;
export function signatureCalibration(result) {
  const d = (result && result.durations || []).filter((x) => Number.isFinite(x)).slice().sort((a, b) => a - b);
  if (d.length < SIG_CALIBRATION_REPS) return null;
  const m = d.length >> 1;
  return { limitMs: d.length % 2 ? d[m] : (d[m - 1] + d[m]) / 2, n: d.length };
}
export const SIG_GOOD_DURATION = 0.12;
export const SIG_WEIGHTS = { shape: 0.6, duration: 0.4 };
export function durationOf(unit) {
  let t0 = Infinity, t1 = -Infinity;
  for (const s of unit.strokes) { t0 = Math.min(t0, s.t0); t1 = Math.max(t1, s.t1); }
  return t1 - t0;
}
function scoreSignature(strokes, surface, drill, seg) {
  const limit = drill.timeLimitMs || Infinity;
  const all = unitsOf(seg, drill);
  const durations = all.map(durationOf);
  const inside = all.filter((u, i) => durations[i] <= limit);
  const over = all.length - inside.length;
  const notes = [];
  const ctx = { units: inside, all, durations, limit, seg, drill };
  const out = { version: SCORING_VERSION, seg, units: inside, all, durations, limitMs: limit, over, notes, metrics: {}, headline: null, counted: inside.length, signature: true, ctx };
  if (over) notes.push(`${over} of ${all.length} took longer than ${fmt(limit / 1000, 1)} s and do not count: a signature that only works slowly is not a signature.`);
  if (inside.length < 2) {
    if (!all.length) notes.push('Nothing written yet.');
    else if (!over) notes.push('Write at least two signatures to compare them.');
    out.metrics.shape = { key: 'shape', label: LABELS.shape, value: null, unit: '', good: GOOD.shape, score: null, detail: 'too few signatures inside the time limit' };
    out.metrics.duration = readDuration(ctx).metric;
    out.overlay = overlayOf(inside, null);
    return out;
  }
  const sh = readShape(ctx);
  out.metrics.shape = sh.metric;
  out.shapeDistances = sh.data.dist;
  out.medoid = sh.data.medoid;
  out.metrics.duration = readDuration(ctx).metric;
  out.headline = Math.round(SIG_WEIGHTS.shape * out.metrics.shape.score + SIG_WEIGHTS.duration * out.metrics.duration.score);
  out.construction = null;
  out.overlay = overlayOf(inside, null);
  return out;
}

export function scoreAttempt(strokes, surface, drill) {
  const seg = segment(strokes, surface, drill);
  if (drill.scoring === 'signature') return scoreSignature(strokes, surface, drill, seg);
  const units = unitsOf(seg, drill);
  const notes = [];
  const n = units.length;
  const out = { version: SCORING_VERSION, seg, units, notes, metrics: {}, headline: null, counted: n };
  if (n < 2) {
    notes.push(n === 0 ? 'Nothing written yet.' : 'Write at least two repetitions to compare them.');
    for (const k of Object.keys(WEIGHTS)) out.metrics[k] = metric(k, LABELS[k], null, '', 'not enough repetitions');
    out.overlay = overlayOf(units, null);
    return out;
  }
  const hs = units.map((u) => heightsOf(u));
  const ctx = { units, seg, drill, hs, notes };
  out.ctx = ctx;
  const slr = READERS.slant(ctx);
  out.metrics.slant = slr.metric;
  out.slants = slr.data.per;
  const xr = READERS.xheight(ctx);
  out.metrics.xheight = xr.metric;
  out.heightKind = xr.data.which;
  out.metrics.baseline = READERS.baseline(ctx).metric;
  const sh = READERS.shape(ctx);
  out.metrics.shape = sh.metric;
  out.shapeDistances = sh.data.dist;
  out.medoid = sh.data.medoid;
  out.metrics.spacing = READERS.spacing(ctx).metric;
  const cr = READERS.construction(ctx);
  out.metrics.construction = cr.metric;
  out.construction = cr.data;
  const cons = cr.data.counts;

  // branch height (descriptive)
  out.branch = null;
  if (/[nmhrbp]/.test(drill.text)) {
    const per = units.map((u, i) => branchesOf(u, hs[i].bottom));
    const hsB = per.flat();
    const withB = per.filter((b) => b.length).length;
    if (hsB.length >= 2) {
      out.branch = { heights: per, mean: mean(hsB), sd: sd(hsB), units: withB };
      notes.push(`The arch leaves the stem at ${fmt(mean(hsB), 2)} x-heights on average, ±${fmt(sd(hsB), 2)}` +
        (withB < n ? ` (found in ${withB} of ${n}; the rest branch without climbing back up the stem, or were lifted)` : '') + '.');
    }
  }

  // the bowl (descriptive): every o-family letter, letter by letter
  out.bowl = null;
  if (/[oceadgq]/.test(drill.text)) {
    const text = drill.text.replace(/^-/, '');
    const per = units.map((u, i) => {
      const letters = drill.kind === 'rhythm' ? [{ strokes: u.strokes }] : seg.reps[u.rep].letters;
      const chars = drill.kind === 'rhythm' ? [text[0]] : letters.length === text.length ? text.split('') : null;
      if (!chars) return [];
      return letters.map((c, j) => ('oceadgq'.includes(chars[j]) ? bowlOf(c) : null)).filter(Boolean);
    });
    const all = per.flat();
    if (all.length >= 2) {
      const ws = all.map((b) => b.width);
      // the start, as a mean on the clock face (so 11:30 and 12:30 average to 12)
      const sx = mean(all.map((b) => Math.cos(b.clock * Math.PI / 6))), sy = mean(all.map((b) => Math.sin(b.clock * Math.PI / 6)));
      const clock = ((Math.atan2(sy, sx) * 6 / Math.PI) % 12 + 12) % 12;
      const anti = all.filter((b) => b.turn > 0).length, clockwise = all.filter((b) => b.turn < 0).length;
      out.bowl = { per, width: mean(ws), widthSd: sd(ws), clock, anti, clockwise, count: all.length };
      notes.push(`The bowl is ${fmt(mean(ws), 2)} of its height wide on average, ±${fmt(sd(ws), 2)}, and starts at about ${clockText(clock)}.`);
      if (clockwise && anti) notes.push(`It goes anticlockwise in ${anti} of ${all.length} and clockwise in ${clockwise}.`);
      else if (clockwise) notes.push(`Every bowl goes clockwise (${clockwise} of ${all.length}).`);
      else if (anti) notes.push(`Every bowl goes anticlockwise (${anti} of ${all.length}).`);
    }
  }

  // joins (descriptive): a multi-letter drill, how often its letters touch
  out.joins = null;
  if (seg.k > 1 && drill.kind === 'word') {
    const per = seg.reps.map((r) => r.letters.length < seg.k);
    out.joins = { joined: per.filter(Boolean).length, of: per.length, per };
    notes.push(per.every(Boolean) ? `The letters join (or touch) in every one of ${per.length}.`
      : per.some(Boolean) ? `The letters join (or touch) in ${out.joins.joined} of ${per.length} and stand apart in the rest.`
        : `The letters stand apart in every one of ${per.length}.`);
  }

  // word width (descriptive): a word of three letters or more, how wide each repetition is
  out.widths = null;
  if (seg.k >= 3 && drill.kind === 'word') {
    const ws = seg.reps.map((r) => {
      let x0 = Infinity, x1 = -Infinity;
      for (const c of r.letters) for (const st of c.strokes) { x0 = Math.min(x0, st.bb.x0); x1 = Math.max(x1, st.bb.x1); }
      return x1 - x0;
    });
    if (ws.length >= 2) {
      out.widths = { per: ws, mean: mean(ws), sd: sd(ws) };
      notes.push(`Each ${drill.text.replace(/^-/, '')} is ${fmt(mean(ws), 2)} x-heights wide on average, ±${fmt(100 * sd(ws) / mean(ws), 1)}%.`);
    }
  }

  // ascender and descender reach (descriptive): a single letter that has them
  out.extents = null;
  if (drill.kind === 'letter' && drill.text.length === 1) {
    const tops = hs.map((h) => h.top), deps = hs.map((h) => h.depth);
    const asc = mean(tops) > BODY_TOP_MAX, desc = mean(deps) > 0.3;
    if (asc || desc) {
      out.extents = { top: asc ? { mean: mean(tops), sd: sd(tops) } : null, depth: desc ? { mean: mean(deps), sd: sd(deps) } : null };
      const ph = [asc ? `the ascender reaches ${fmt(mean(tops), 2)} x-heights above where the letter sits, ±${fmt(sd(tops), 2)}` : null,
        desc ? `the descender falls ${fmt(mean(deps), 2)} x-heights below where the letter sits, ±${fmt(sd(deps), 2)}` : null].filter(Boolean).join('; ');
      notes.push(ph.charAt(0).toUpperCase() + ph.slice(1) + '.');
    }
  }

  // the ampersand's bar (descriptive): through the body, or not
  out.bar = null;
  if (drill.text === '&' && units.length) {
    const per = units.map((u) => barOf(u).kind);
    const n = per.length, through = per.filter((k) => k === 'through').length, ticks = per.filter((k) => k === 'ticks').length;
    out.bar = { per, n, through, ticks };
    if (through === n) notes.push(`The bar crosses through the body in every one of ${n}.`);
    else notes.push(`The bar crosses through the body in ${through} of ${n}` +
      (ticks ? `; in ${ticks} it is two ticks, above and below, with a gap where the body is` : '') +
      '. Draw it through the body: the bake-off compares only attempts whose bar crosses in every one.');
  }

  // diagonals (descriptive): every L4-family letter
  out.diagonals = null;
  if (/[vwxyzk]/.test(drill.text) && !/[hmnbp]/.test(drill.text)) {
    const per = units.map(diagonalsOf);
    const all = per.flat();
    const fw = all.filter((a) => a > 0), bk = all.filter((a) => a < 0).map((a) => -a);
    if (all.length >= 2) {
      out.diagonals = { per, rising: fw.length ? { mean: mean(fw), sd: sd(fw), n: fw.length } : null, falling: bk.length ? { mean: mean(bk), sd: sd(bk), n: bk.length } : null };
      const part = (x, name) => (x ? `${name} at ${fmt(x.mean, 1)}° from vertical, ±${fmt(x.sd, 1)}° (${x.n})` : null);
      notes.push(`Diagonals: ${[part(out.diagonals.falling, '\\ strokes'), part(out.diagonals.rising, '/ strokes')].filter(Boolean).join('; ')}.`);
    }
  }

  // headline
  let w = 0, s = 0;
  for (const [k, wt] of Object.entries(WEIGHTS)) {
    if (!calibrated(k)) continue;   // measured and scored, but not in the headline (v5)
    const sc = out.metrics[k] && out.metrics[k].score;
    if (sc == null) continue;
    w += wt; s += wt * sc;
  }
  out.headline = w > 0 ? Math.round(s / w) : null;
  out.heights = hs;
  out.overlay = overlayOf(units, out.construction, hs);
  return out;
}

const LABELS = {
  slant: 'slant', xheight: 'x-height', baseline: 'baseline', shape: 'shape', spacing: 'spacing', construction: 'construction',
};
export { LABELS };

function fitResid(list) {
  const mx = mean(list.map((p) => p.x)), mv = mean(list.map((p) => p.v));
  let sxx = 0, sxv = 0;
  for (const p of list) { sxx += (p.x - mx) ** 2; sxv += (p.x - mx) * (p.v - mv); }
  const b = sxx > 1e-9 ? sxv / sxx : 0;
  const a = mv - b * mx;
  return { a, b, resid: list.map((p) => p.v - (a + b * p.x)) };
}

function spacingOf(seg, drill) {
  const k = seg.k;
  if (k < 2) return metric('spacing', LABELS.spacing, null, '', 'single letter: no spacing to measure');
  const text = drill.text.replace(/^-/, '');
  const sameLetter = new Set(text).size === 1;
  const centres = (rep) => rep.letters.map((c) => {
    let x0 = Infinity, x1 = -Infinity;
    for (const s of c.strokes) { x0 = Math.min(x0, s.bb.x0); x1 = Math.max(x1, s.bb.x1); }
    return (x0 + x1) / 2;
  });
  if (sameLetter) {
    const cvs = [];
    for (const r of seg.reps) {
      if (r.letters.length < 3) continue;
      const c = centres(r);
      const adv = c.slice(1).map((x, i) => x - c[i]);
      cvs.push(sd(adv) / mean(adv));
    }
    if (!cvs.length) return metric('spacing', LABELS.spacing, null, '', 'letters ran together: no gaps to measure');
    const v = mean(cvs);
    return metric('spacing', LABELS.spacing, v, '', `advance from letter to letter varies ±${fmt(100 * v, 1)}%`);
  }
  // different letters: compare each position's advance across repetitions
  const full = seg.reps.filter((r) => r.letters.length === k);
  if (full.length < 2) return metric('spacing', LABELS.spacing, null, '', `only ${full.length} repetition${full.length === 1 ? '' : 's'} with ${k} separate letters (joined letters cannot be spaced)`);
  const adv = full.map((r) => { const c = centres(r); return c.slice(1).map((x, i) => x - c[i]); });
  const cvs = [];
  for (let j = 0; j < k - 1; j++) { const col = adv.map((a) => a[j]); cvs.push(sd(col) / mean(col)); }
  const v = mean(cvs);
  return metric('spacing', LABELS.spacing, v, '', `each letter-to-letter advance varies ±${fmt(100 * v, 1)}% across ${full.length} words`);
}

/* ------------------------------------------------------------------ overlay */

/* Every unit in one frame: its left edge at u = 0 and its bottom (where it sits)
   at v = 0. No scaling — the overlay shows the size spread as it is. The
   median: units sharing the modal construction, each stroke resampled to the
   same count, the coordinate-wise median per point. With fewer than two such
   units the medoid (the real repetition nearest the others) stands in. */
export function overlayOf(units, construction, hs) {
  const frames = units.map((u, i) => {
    const du = unitLeftU(u);
    const dv = hs ? hs[i].bottom : Math.min(...u.strokes.map((s) => s.bb.y0));
    return u.strokes.map((s) => ({ index: s.index, pts: s.uv.map((p) => [p[0] - du, p[1] - dv]) }));
  });
  let medianStrokes = null, medianKind = null;
  if (construction) {
    const group = units.map((u, i) => i).filter((i) => construction.same[i]);
    if (group.length >= 2) {
      medianStrokes = [];
      for (let s = 0; s < construction.modalCount; s++) {
        const len = median(group.map((i) => pathLength(frames[i][s].pts)));
        const K = Math.max(6, Math.min(120, Math.round(len / 0.05)));
        const rs = group.map((i) => resampleCount(frames[i][s].pts, K));
        const med = [];
        for (let q = 0; q < K; q++) med.push([median(rs.map((r) => r[q][0])), median(rs.map((r) => r[q][1]))]);
        medianStrokes.push(med);
      }
      medianKind = `median of ${group.length} repetitions built the same way`;
    }
  }
  return { frames, median: medianStrokes, medianKind };
}

function fmt(x, d) { return Number.isFinite(x) ? x.toFixed(d) : '—'; }
