/* hand-catalogue.js — the diagnostic read of Eva's own writing: a per-letter
   catalogue, and the analyses that say how far the data is from choosing a
   canonical form. Pure: no DOM, no storage, no clock. The page calls it on the
   attempts and specimens in IndexedDB (/hand#/catalogue); tools/
   hand-catalogue.mjs calls it on an exported file; tools/verify-hand.mjs (S27)
   on written-down writing whose answers are known.

   IT MEASURES AND REPORTS. It chooses no form, moves no lesson target and
   applies no recalibration: the recalibration is PROPOSED (proposeCalibration),
   shown beside the values in force, and applying it is a scoring-version bump
   that waits on Eva.

   ONE READING PER METRIC. Every measurement here is the scoring engine's own
   reader or feature function (READERS.shape, READERS.construction, overlayOf,
   heightsOf, slantOf, segment), handed instances pooled across attempts
   instead of one attempt's repetitions. Nothing re-implements a metric.

   EVERY NUMBER CARRIES ITS n, and a verdict is only given above its minimum
   sample: below it the answer is "not enough data", never a median of four
   strokes rendered as a verdict.

   INSTANCES. A record (a scored attempt, or a capture specimen) is segmented by
   the scoring's own `segment`. A letter drill's every repetition is one
   instance; a word's repetitions are split into letters when the segmentation
   found exactly as many letter clusters as the word has letters, and kept
   whole otherwise (JOINED letters cannot be told apart, and are counted, not
   guessed); a rhythm row's every letter is one. Kept out of the natural
   catalogue: the signature (a mark, not letters) and the L6 bake-off drills
   (prescribed constructions, not her own hand — they have their own section),
   and the isolated forms (hand-variants.js: written on request, which
   say nothing about how often she writes them — the chooser reads those).
   Capture specimens ARE included (they are where the capitals are), tagged by
   source, and source is one of the context predictors. */

import { segment, rowOf, READERS, overlayOf, heightsOf, slantOf, constructionOf, sameConstruction, scoreAttempt,
  SCORING_VERSION, GOOD, WEIGHTS, toScore, barOf, bakeOff, BAKEOFF_MIN, barCrossesAll } from './hand-score.js';
import { LESSONS } from './hand-lessons.js';
import { drillOf, scoredDrill } from './hand-rescore.js';
import { promptDrill } from './hand-capture.js';
import { isVariantSpecimen } from './hand-variants.js';
import { unusable } from './hand-quarantine.js';
import { withoutRepeats } from './hand-samples.js';
import { dayOf } from './hand-progress.js';
import { calibrationOf, toTrueScale } from './hand-device.js';

/* The minimums and bars. Each is a decision made without a ruling, named in
   docs/hand-catalogue-plan.md and on the page. */
export const CAP = 60;                 // instances measured per letter (evenly spaced in time); the rest counted
export const RANK_MIN_N = 8;           // a letter is ranked from this many instances
export const CLUSTER_MIN_N = 12;       // a one-or-more-forms verdict from this many
export const READY_N = 20;             // Eva's instinct: 20 repetitions …
export const READY_DAYS = 3;           // … over 3 or more separate days
export const READY_RSE = 0.05;         // and the letter's scatter known to ±10% (two standard errors)
export const SIL_MIN = 0.5;            // silhouette: Kaufman and Rousseeuw's "reasonable structure"
export const MIN_CLUSTER_SHARE = 0.15; // every form at least this share of the letter …
export const MIN_CLUSTER_N = 3;        // … and this many instances
export const PRED_V_MIN = 0.5;         // a predictor: Cramér's V at least this …
export const PRED_ALPHA = 0.05;        // … and a permutation p at most this, shared over the predictors tested
export const PERMS = 999;
export const SITTING_GAP_MS = 30 * 60 * 1000;
export const CALIB_MIN = 10;           // a metric is recalibrated from this many attempts
export const SPEED_MIN = 60;
export const OUTLIER_BODY = 0.1;      // a letter's height 10% off the x-height, at least, to be called small or large
/* HEIGHTS (Eva, Dec 18; docs/hand-measurement-check.md). The x-height is the
   LETTER TOP — heightsOf().top: the highest ink (dots left out) above where the
   letter sits — medianed over the x-height letters below. Every other letter's
   top (an ascender, a capital's cap height) and every descender's depth is a
   multiple of it. Until Dec 18 the catalogue used heightsOf().body, the median
   of the high turning points, which sits below the top on any letter with
   several tops: it is printed once beside the letter top, labelled, so the two
   can be reconciled. The same tops read from the RULED LINE (the letter top
   plus how far the writing floats above the line) are printed beside it too,
   labelled (Dec 19): an independent pass that measures from the line reads
   that figure, and the float is its own fact, not part of the letter. */
export const XH_LETTERS = 'acemnorsuvwxz';
export const ASC_LETTERS = 'bdfhkl';
export const DESC_LETTERS = 'gjpqy';
/* SLANT ON DIAGONAL LETTERS (Eva, Dec 18). slantOf reads near-vertical runs;
   a letter with no stem has only arms, and which arms fall inside its 40° cut
   decides the sign (w read −12° against an overall +21°). Their slant is
   reported with a LOW CONFIDENCE flag and kept out of the overall slant and
   the "leans" test. The capitals are this session's addition, for the same
   reason. */
export const DIAGONAL = 'vwxyzkAKMNVWXYZ';
export const SIT_TOL = 0.5;            // a letter sits on its baseline when its resting bottom is within this (xh)
const RESTS = (ch) => /[a-zA-Z0-9]/.test(ch) && !DESC_LETTERS.includes(ch);   // letters that should rest on the baseline
const ROUND = 'oceadgq', FLAT = 'mn', ASC = 'bdhkl';

/* ----------------------------------------------------------------- helpers */
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
export function median(a) { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function quantile(a, q) { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function seedOf(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function shuffle(a, r) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
/* A 95% interval for a statistic of a sample, by the bootstrap (seeded). */
function bootCI(xs, stat, seed, B = 400) {
  if (xs.length < 3) return null;
  const r = rng(seed); const vals = [];
  for (let b = 0; b < B; b++) { const s = Array.from(xs, () => xs[Math.floor(r() * xs.length)]); vals.push(stat(s)); }
  return [quantile(vals, 0.025), quantile(vals, 0.975)];
}
function ranks(a) {
  const idx = a.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]);
  const r = new Array(a.length);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2; i = j + 1; }
  return r;
}
function pearson(x, y) {
  const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}
export function spearman(x, y) { return pearson(ranks(x), ranks(y)); }
/* A permutation test of a rank correlation (two-sided), seeded. */
function spearmanTest(x, y, seed) {
  const rho = spearman(x, y);
  const r = rng(seed); const ry = ranks(y), rx = ranks(x);
  let hits = 0;
  for (let p = 0; p < PERMS; p++) if (Math.abs(pearson(rx, shuffle(ry, r))) >= Math.abs(rho) - 1e-12) hits++;
  return { rho, p: (hits + 1) / (PERMS + 1), n: x.length };
}

/* ----------------------------------------------------------------- records */
const BAKEOFF = new Map();             // drill key → { group, label }
for (const l of LESSONS) for (const g of l.bakeoff || []) for (const id of g.drills) {
  const d = l.drills.find((x) => x.id === id);
  BAKEOFF.set(`${l.id}/${id}`, { group: g.id, groupLabel: g.label, label: (d && d.variant) || id });
}
const SKIP_CHARS = new Set(['"', ' ']);   // a double quote is two side-by-side marks: the segmentation cannot keep it whole

/* attempts + specimens → one list of readable records, oldest first. */
export function recordsOf({ attempts = [], specimens = [], calibrations = {} } = {}) {
  const out = [];
  const ok = (r) => r && Array.isArray(r.strokes) && r.strokes.some((s) => s && s.samples && s.samples.length) &&
    r.surface && Array.isArray(r.surface.baselines) && Number.isFinite(r.surface.xh) && Number.isFinite(r.createdAt);
  let unreadable = 0, setAside = 0;
  for (const stored of attempts) {
    const a = withoutRepeats(stored), d = ok(a) ? drillOf(a) : null;
    if (!d) { unreadable++; continue; }
    out.push({ id: a.id, source: 'drill', key: a.drillKey, at: a.createdAt, strokes: a.strokes, surface: a.surface, drill: scoredDrill(d, a),
      attempt: a, bakeoff: BAKEOFF.get(a.drillKey) || null });
  }
  for (const stored of specimens) {
    const sp = withoutRepeats(stored);
    if (!ok(sp) || typeof sp.text !== 'string') { unreadable++; continue; }
    if (unusable(sp)) { setAside++; continue; }                    // it does not hold the letter it is filed under
    const p = { text: sp.text, reps: sp.reps || 6, ...(sp.scoring ? { scoring: sp.scoring } : {}) };
    if (/^sig/.test(String(sp.promptId))) p.scoring = 'signature';
    out.push({ id: sp.id, source: 'capture', key: `capture/${sp.promptId}`, at: sp.createdAt, strokes: sp.strokes, surface: sp.surface, drill: promptDrill(p), specimen: sp, bakeoff: null,
      // an isolated form written on request is not evidence of how she writes: kept apart, like the bake-off
      variant: isVariantSpecimen(sp) });
  }
  out.sort((a, b) => a.at - b.at);
  // sittings: a gap of SITTING_GAP_MS or more starts the next one
  let s = -1, last = -Infinity;
  for (const r of out) { if (r.at - last >= SITTING_GAP_MS) s++; r.sitting = s; r.day = dayOf(r.at); last = r.at; }
  for (const r of out) { r.scale = calibrationOf(r.attempt || r.specimen, calibrations); r.toTrue = toTrueScale(r.attempt || r.specimen, calibrations); }
  out.unreadable = unreadable;
  out.setAside = setAside;
  return out;
}

/* Whose millimetre each record's scale is: measured on its own screen, borrowed
   from another, a guess, or not told (hand-device.js calibrationOf). */
function scaleCounts(records) {
  const out = { measured: 0, borrowed: 0, guess: 0, unknown: 0, from: {} };
  for (const r of records) {
    const c = r.scale;
    if (!c) { out.unknown++; continue; }
    out[c.source]++;
    if (c.source === 'borrowed') { const k = c.from || 'a calibration with no screen named'; out.from[k] = (out.from[k] || 0) + 1; }
  }
  return out;
}
export function scaleText(s) {
  const n = s.measured + s.borrowed + s.guess + s.unknown;
  if (!n) return null;
  const parts = [`${s.measured} measured on the screen they were written on`, `${s.borrowed} borrowed${s.borrowed ? ` (${Object.entries(s.from).map(([k, v]) => `${v} from ${k}`).join(', ')})` : ''}`, `${s.guess} a guess`, ...(s.unknown ? [`${s.unknown} not recorded`] : [])];
  return `Scale (px per mm): ${parts.join(', ')}.` + (s.measured < n ? ' Slants, scatter and multiples of the x-height are free of the scale; a multiple of the ruling, which was drawn by it, or a figure in mm is only as good as it.' : '');
}

/* One record's letters. */
function instancesOfRecord(rec) {
  const d = rec.drill;
  if (d.scoring === 'signature') return { list: [], joined: 0, signature: 1 };
  const seg = segment(rec.strokes, { xh: rec.surface.xh, baselines: rec.surface.baselines }, d);
  const text = d.text.replace(/^-/, '');
  const ppm = rec.surface.pxPerMm;
  const mmPerXh = Number.isFinite(ppm) && ppm > 0 ? rec.surface.xh / ppm : null;
  const list = [];
  let joined = 0, order = 0;
  const add = (ch, cluster, pos, prev, next, rep) => {
    if (SKIP_CHARS.has(ch)) return;
    const strokes = [...cluster.strokes].sort((a, b) => a.index - b.index);
    const unit = { row: cluster.row, strokes };
    const penMs = strokes.reduce((s, st) => s + Math.max(0, st.t1 - st.t0), 0);
    const lenXh = strokes.reduce((s, st) => s + st.len, 0);
    list.push({ ch, unit, pos, prev, next, rep, order: order++, rec: rec.id, source: rec.source, key: rec.key, at: rec.at, day: rec.day, sitting: rec.sitting,
      mmPerXh, calibrated: !!rec.surface.calibrated, ruledMm: Number.isFinite(rec.surface.xHeightMm) ? rec.surface.xHeightMm : null,
      penMs, lenXh, t0: Math.min(...strokes.map((s) => s.t0)), bakeoff: rec.bakeoff });
  };
  seg.reps.forEach((r, ri) => {
    if (d.kind === 'rhythm') {
      r.letters.forEach((c, j) => add(text[0], c, 'rhythm', j ? text[0] : '', j + 1 < r.letters.length ? text[0] : '', ri));
    } else if (text.length === 1) {
      for (const c of r.letters) add(text, c, 'alone', '', '', ri);
    } else if (r.letters.length === text.length) {
      r.letters.forEach((c, j) => add(text[j], c, j === 0 ? 'initial' : j === text.length - 1 ? 'final' : 'medial', text[j - 1] || '', text[j + 1] || '', ri));
    } else joined++;
  });
  return { list, joined, signature: 0 };
}

export function instancesOf(records) {
  const natural = [], bake = [], variants = [];
  let joined = 0, signature = 0;
  for (const rec of records) {
    const r = instancesOfRecord(rec);
    joined += r.joined; signature += r.signature;
    for (const i of r.list) (rec.variant ? variants : rec.bakeoff ? bake : natural).push(i);
  }
  return { natural, bakeoff: bake, variants, joined, signature };
}

/* At most CAP, evenly spaced in time (deterministic), so every day keeps its share. */
export function evenlySpaced(list, cap = CAP) {
  if (list.length <= cap) return list;
  const out = [];
  for (let k = 0; k < cap; k++) out.push(list[Math.round((k * (list.length - 1)) / (cap - 1))]);
  return out;
}

/* ----------------------------------------------------------- the forms test */
/* Average-linkage agglomerative clustering on a distance matrix: the labels at
   every k from 2 to kmax. */
export function averageLinkage(D, kmax = 3) {
  const n = D.length;
  let clusters = Array.from({ length: n }, (_, i) => [i]);
  const out = {};
  const avg = (A, B) => { let s = 0; for (const a of A) for (const b of B) s += D[a][b]; return s / (A.length * B.length); };
  while (clusters.length > 1) {
    if (clusters.length <= kmax) {
      const lab = new Array(n);
      clusters.forEach((c, ci) => c.forEach((i) => { lab[i] = ci; }));
      out[clusters.length] = lab;
    }
    let bi = 0, bj = 1, best = Infinity;
    for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) {
      const d = avg(clusters[i], clusters[j]);
      if (d < best) { best = d; bi = i; bj = j; }
    }
    clusters[bi] = clusters[bi].concat(clusters[bj]);
    clusters.splice(bj, 1);
  }
  return out;
}
export function silhouette(D, lab) {
  const n = D.length, ks = [...new Set(lab)];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const own = [], other = new Map();
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      if (lab[j] === lab[i]) own.push(D[i][j]);
      else { if (!other.has(lab[j])) other.set(lab[j], []); other.get(lab[j]).push(D[i][j]); }
    }
    if (!own.length || ks.length < 2) continue;      // a singleton scores 0
    const a = mean(own), b = Math.min(...[...other.values()].map(mean));
    s += (b - a) / Math.max(a, b);
  }
  return s / n;
}
/* One form or more. A split is kept only with a silhouette of SIL_MIN or more
   and every cluster at least MIN_CLUSTER_N instances and MIN_CLUSTER_SHARE of
   the letter; below CLUSTER_MIN_N instances there is no verdict. */
export function forms(D) {
  const n = D.length;
  if (n < CLUSTER_MIN_N) return { verdict: 'insufficient', n, need: CLUSTER_MIN_N };
  const byK = averageLinkage(D, 3);
  const minSize = Math.max(MIN_CLUSTER_N, Math.ceil(MIN_CLUSTER_SHARE * n));
  let best = null;
  const tried = [];
  for (const k of [2, 3]) {
    const lab = byK[k]; if (!lab) continue;
    const sizes = Array.from({ length: k }, (_, c) => lab.filter((x) => x === c).length);
    const sil = silhouette(D, lab);
    tried.push({ k, sil, sizes });
    if (sizes.some((z) => z < minSize)) continue;
    if (!best || sil > best.sil) best = { k, sil, sizes, labels: lab };
  }
  const top = tried.reduce((m, t) => (!m || t.sil > m.sil ? t : m), null);
  if (best && best.sil >= SIL_MIN) return { verdict: 'many', n, k: best.k, silhouette: best.sil, sizes: best.sizes, labels: best.labels, minSize, tried };
  return { verdict: 'one', n, silhouette: top ? top.sil : null, minSize, tried };
}

/* Cramér's V of two label lists. */
export function cramersV(xs, ys) {
  const X = [...new Set(xs)], Y = [...new Set(ys)];
  if (X.length < 2 || Y.length < 2) return 0;
  const n = xs.length, cnt = new Map();
  for (let i = 0; i < n; i++) { const k = xs[i] + '\u0000' + ys[i]; cnt.set(k, (cnt.get(k) || 0) + 1); }
  const rx = new Map(), ry = new Map();
  for (let i = 0; i < n; i++) { rx.set(xs[i], (rx.get(xs[i]) || 0) + 1); ry.set(ys[i], (ry.get(ys[i]) || 0) + 1); }
  let chi = 0;
  for (const a of X) for (const b of Y) { const e = (rx.get(a) * ry.get(b)) / n; const o = cnt.get(a + '\u0000' + b) || 0; chi += (o - e) ** 2 / e; }
  return Math.sqrt(chi / (n * (Math.min(X.length, Y.length) - 1)));
}
export const PREDICTORS = [
  { id: 'prev', label: 'the letter before', of: (i) => i.prev || '(none)' },
  { id: 'next', label: 'the letter after', of: (i) => i.next || '(none)' },
  { id: 'pos', label: 'its place in the word', of: (i) => i.pos },
  { id: 'drill', label: 'the drill or prompt', of: (i) => i.key },
  { id: 'day', label: 'the day it was written (a change over time, not a context rule)', of: (i) => i.day },
];
/* Does anything predict which form? Each predictor with at least two levels of
   two or more instances is tested (levels under two are pooled as "other"). */
export function predictForms(instances, labels, seedKey) {
  const tests = [];
  for (const P of PREDICTORS) {
    let vals = instances.map(P.of);
    const c = new Map(); for (const v of vals) c.set(v, (c.get(v) || 0) + 1);
    vals = vals.map((v) => (c.get(v) >= 2 ? v : '(other)'));
    const lv = new Map(); for (const v of vals) lv.set(v, (lv.get(v) || 0) + 1);
    const levels = [...lv.values()].filter((x) => x >= 2).length;
    if (levels < 2) { tests.push({ id: P.id, label: P.label, testable: false }); continue; }
    const V = cramersV(vals, labels);
    const r = rng(seedOf(`${seedKey}|${P.id}`));
    let hits = 0;
    for (let p = 0; p < PERMS; p++) if (cramersV(vals, shuffle(labels, r)) >= V - 1e-12) hits++;
    tests.push({ id: P.id, label: P.label, testable: true, V, p: (hits + 1) / (PERMS + 1), levels: lv.size });
  }
  const testable = tests.filter((t) => t.testable);
  const bar = testable.length ? PRED_ALPHA / testable.length : 0;
  const found = testable.filter((t) => t.p <= bar && t.V >= PRED_V_MIN).sort((a, b) => b.V - a.V || a.p - b.p);
  // predictors that explain it equally well cannot be told apart by this data
  const tied = found.length ? found.filter((t) => found[0].V - t.V <= 0.02) : [];
  return { tests, testable: testable.length, bar, found, tied };
}

/* ------------------------------------------------------------- one letter */
function groupsOf(cons) {
  const groups = [];
  cons.forEach((c, i) => {
    const g = groups.find((x) => sameConstruction(cons[x.ref], c));
    if (g) g.members.push(i); else groups.push({ ref: i, members: [i] });
  });
  return groups.sort((a, b) => b.members.length - a.members.length);
}
function widthOf(unit) {
  let x0 = Infinity, x1 = -Infinity;
  for (const s of unit.strokes) { x0 = Math.min(x0, s.bb.x0); x1 = Math.max(x1, s.bb.x1); }
  return x1 - x0;
}
/* The bootstrap relative standard error of a letter's scatter (the mean of
   its pairwise distances), resampling instances. */
function scatterRse(D, seed) {
  const n = D.length; if (n < 3) return null;
  const r = rng(seed); const vals = [];
  for (let b = 0; b < 200; b++) {
    const idx = Array.from({ length: n }, () => Math.floor(r() * n));
    let s = 0, k = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (idx[i] !== idx[j]) { s += D[idx[i]][idx[j]]; k++; }
    if (k) vals.push(s / k);
  }
  const m = mean(vals);
  return m > 0 ? sd(vals) / m : null;
}

export function letterEntry(ch, all) {
  const list = [...all].sort((a, b) => a.at - b.at || a.order - b.order);
  const n = list.length;
  const days = [...new Set(list.map((i) => i.day))];
  const records = new Set(list.map((i) => i.rec)).size;
  const sources = { drill: list.filter((i) => i.source === 'drill').length, capture: list.filter((i) => i.source === 'capture').length };
  const measured = evenlySpaced(list);
  const m = measured.length;
  const units = measured.map((i) => i.unit);
  const hs = units.map((u) => heightsOf(u));
  const e = { ch, n, measured: m, days: days.length, dayList: days, records, sources, instances: measured };
  // heights, slant and width on EVERY instance (cheap); shape scatter keeps its cap
  const allHs = list.map((i) => heightsOf(i.unit));
  e.diagonal = DIAGONAL.includes(ch);
  e.slants = list.map((i) => slantOf(i.unit));
  e.bodies = allHs.map((h) => h.body);          // the pre-Dec-18 quantity, kept for the one reconciling line
  e.tops = allHs.map((h) => h.top);             // the letter top: the x-height on an x-height letter
  e.depths = allHs.map((h) => h.depth);         // below where it sits: a descender's depth
  // the same tops read from the RULED LINE (v = 0) instead of from where the letter sits: the top
  // plus how far the letter floats. Reported beside the letter top, never used for it (Dec 19).
  e.lineTops = allHs.map((h) => (h.top != null ? h.bottom + h.top : null));
  e.lineLows = allHs.map((h) => (h.depth != null ? h.depth - h.bottom : null));   // lowest ink below the ruled line
  e.floats = allHs.map((h) => (h.resting ? h.bottom : null));                      // where it sits, above the line
  e.widths = list.map((i) => widthOf(i.unit));
  // does every instance sit on the baseline it was given? (a stroke given the wrong row sits 3.6 xh off)
  e.sit = RESTS(ch) ? { n: allHs.length, off: allHs.filter((h) => !h.resting || Math.abs(h.bottom) > SIT_TOL).length } : null;
  const mm = (xs) => xs.map((x, i) => (x != null && list[i].mmPerXh ? x * list[i].mmPerXh : null)).filter((x) => x != null);
  e.bodyMm = mm(e.bodies); e.widthMm = mm(e.widths); e.topMm = mm(e.tops);
  e.calibrated = list.filter((i) => i.calibrated).length;
  if (m < 2) { e.verdict = { kind: 'insufficient', why: 'one instance' }; return e; }
  const drill = { kind: 'letter', text: ch };
  const sh = READERS.shape({ units, drill });
  e.scatter = sh.metric.value; e.dist = sh.data.dist; e.medoid = sh.data.medoid;
  e.dev = e.dist.map((row) => row.reduce((a, b) => a + b, 0) / (m - 1));
  const cr = READERS.construction({ units, hs, notes: null });
  e.construction = cr.data;
  e.overlay = overlayOf(units, cr.data, hs);
  // the construction summary
  const cons = cr.data.counts;
  const counts = new Map(); for (const c of cons) counts.set(c.count, (counts.get(c.count) || 0) + 1);
  const modalCount = cr.data.modalCount;
  const sameCount = cons.filter((c) => c.count === modalCount);
  const groups = groupsOf(cons);
  const ref = cons[groups.find((g) => cons[g.ref].count === modalCount).ref];
  const sameBuild = cons.filter((c) => sameConstruction(c, ref)).length;
  // direction: of the strokes that turn in the modal build, how often the same way
  let dirSame = 0, dirOf = 0;
  for (const c of sameCount) for (let s = 0; s < c.count; s++) if (ref.turns[s] && c.turns[s]) { dirOf++; if (c.turns[s] === ref.turns[s]) dirSame++; }
  const second = groups[1];
  const twoWayMin = Math.max(2, Math.ceil(MIN_CLUSTER_SHARE * m));
  e.build = {
    n: m, modalCount, countShare: counts.get(modalCount) / m, counts: [...counts].sort((a, b) => b[1] - a[1]),
    modalOrder: ref.order, orderShare: sameBuild / sameCount.length, sameCountN: sameCount.length,
    dirShare: dirOf ? dirSame / dirOf : null, dirN: dirOf,
    groups: groups.map((g) => ({ order: `${cons[g.ref].count} stroke${cons[g.ref].count === 1 ? '' : 's'}: ${cons[g.ref].order}`, n: g.members.length })),
    twoWays: !!(second && second.members.length >= twoWayMin), twoWayMin,
  };
  // one form or more, and what predicts it
  e.forms = forms(e.dist);
  if (e.forms.verdict === 'many') {
    e.forms.predict = predictForms(measured, e.forms.labels, ch);
    // do the forms follow the builds? (1: each form is one construction)
    e.forms.buildV = cramersV(e.forms.labels, cons.map((_, i) => groups.findIndex((g) => g.members.includes(i))));
  }
  // within-attempt, within-day and across-day scatter
  const cls = { attempt: [], day: [], across: [] };
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
    const a = measured[i], b = measured[j];
    (a.rec === b.rec ? cls.attempt : a.day === b.day ? cls.day : cls.across).push(e.dist[i][j]);
  }
  e.pairs = Object.fromEntries(Object.entries(cls).map(([k, v]) => [k, { mean: v.length ? mean(v) : null, n: v.length }]));
  // readiness: the n this letter's own variance asks for
  const rse = scatterRse(e.dist, seedOf(`rse|${ch}`));
  const byVar = rse != null ? Math.ceil(m * (rse / READY_RSE) ** 2) : null;
  const minority = e.forms.verdict === 'many' ? Math.min(...e.forms.sizes) / m : null;
  const byForm = minority ? Math.ceil(5 / minority) : null;     // five of the rarer form
  const want = Math.max(READY_N, byVar || 0, byForm || 0);
  e.ready = { rse, byVar, byForm, want, wantDays: READY_DAYS, n, days: days.length, ok: n >= want && days.length >= READY_DAYS };
  e.verdict = verdictOf(e);
  return e;
}

function verdictOf(e) {
  const f = e.forms;
  if (!f || f.verdict === 'insufficient') return { kind: 'insufficient', why: `${e.measured} instance${e.measured === 1 ? '' : 's'}; a verdict needs ${CLUSTER_MIN_N}` };
  if (f.verdict === 'one') return { kind: 'one' };
  const pr = f.predict;
  if (!pr.testable) return { kind: 'many-untestable', why: 'every instance was written in the same context: nothing varied to test' };
  if (pr.found.length) return { kind: 'many-predicted', by: pr.tied.map((t) => t.label), V: pr.found[0].V, p: pr.found[0].p };
  return { kind: 'many-unpredicted' };
}

/* -------------------------------------------------------------- the whole */
function robustZ(values) {
  const xs = values.filter((x) => x != null);
  if (xs.length < 5) return values.map(() => null);
  const md = median(xs), mad = median(xs.map((x) => Math.abs(x - md))) * 1.4826;
  return values.map((x) => (x == null || !mad ? null : (x - md) / mad));
}

/* The catalogue: every letter, the ranking, the outliers. */
export function buildCatalogue(records) {
  const inst = instancesOf(records);
  const byCh = new Map();
  for (const i of inst.natural) { if (!byCh.has(i.ch)) byCh.set(i.ch, []); byCh.get(i.ch).push(i); }
  const letters = [...byCh].map(([ch, list]) => letterEntry(ch, list));
  return finishCatalogue(letters, inst, records);
}
/* Split so the page can build letters one at a time and yield between them. */
export function finishCatalogue(letters, inst, records) {
  // overall medians over every measured instance of every letter
  const pool = (k, keep = () => true) => letters.filter(keep).flatMap((e) => e[k] || []).filter((x) => x != null);
  const isXh = (e) => XH_LETTERS.includes(e.ch), stem = (e) => !e.diagonal;
  const xhLetters = letters.filter(isXh);
  const xhMeds = xhLetters.map((e) => ({ ch: e.ch, median: median(e.tops.filter((x) => x != null)), n: e.tops.filter((x) => x != null).length })).filter((x) => x.median != null);
  const overall = {
    // the x-height: the letter top over every instance of the x-height letters
    xh: median(pool('tops', isXh)), xhN: pool('tops', isXh).length, xhLetters: xhMeds.length,
    xhMm: median(pool('topMm', isXh)), xhMmN: pool('topMm', isXh).length,
    xhSpread: xhMeds.length ? { min: xhMeds.reduce((a, b) => (b.median < a.median ? b : a)), max: xhMeds.reduce((a, b) => (b.median > a.median ? b : a)),
      iqr: [quantile(xhMeds.map((x) => x.median), 0.25), quantile(xhMeds.map((x) => x.median), 0.75)] } : null,
    // the same letters' tops read from the ruled line, and how far they float: the reconciling line only (Dec 19)
    xhLine: median(pool('lineTops', isXh)), xhLineN: pool('lineTops', isXh).length,
    float: median(pool('floats', isXh)), floatN: pool('floats', isXh).length,
    ascLine: median(pool('lineTops', (e) => ASC_LETTERS.includes(e.ch))), ascLineN: pool('lineTops', (e) => ASC_LETTERS.includes(e.ch)).length,
    descLine: median(pool('lineLows', (e) => DESC_LETTERS.includes(e.ch))), descLineN: pool('lineLows', (e) => DESC_LETTERS.includes(e.ch)).length,
    // the pre-Dec-18 quantity on the same letters, for the reconciling line only
    bodyOld: median(pool('bodies', isXh)), bodyOldN: pool('bodies', isXh).length,
    slant: median(pool('slants', stem)), slantN: pool('slants', stem).length,
    width: median(pool('widths')), widthN: pool('widths').length,
  };
  for (const e of letters) {
    const t = e.tops.filter((x) => x != null), s = e.slants.filter((x) => x != null), w = e.widths, d = e.depths.filter((x) => x != null);
    e.vs = {
      height: t.length ? { median: median(t), n: t.length, ratio: overall.xh ? median(t) / overall.xh : null } : null,
      depth: d.length && DESC_LETTERS.includes(e.ch) ? { median: median(d), n: d.length, ratio: overall.xh ? median(d) / overall.xh : null } : null,
      slant: s.length ? { median: median(s), n: s.length, diff: overall.slant != null ? median(s) - overall.slant : null, lowConfidence: e.diagonal } : null,
      width: w.length ? { median: median(w), n: w.length, ratio: overall.width ? median(w) / overall.width : null } : null,
    };
  }
  // "runs small / large" among the x-height letters (an ascender is tall by design); "leans" among stem letters
  const zb = robustZ(letters.map((e) => (isXh(e) && e.vs.height ? e.vs.height.median : null)));
  const zs = robustZ(letters.map((e) => (stem(e) && e.vs.slant ? e.vs.slant.median : null)));
  letters.forEach((e, i) => {
    e.outliers = [];
    // far from the other letters (robust z ≥ 2) AND by a size the eye can see: 10% of height, or the
    // engine's own "good" slant spread (GOOD.slant) — a tight set of letters makes a tiny MAD
    if (zb[i] != null && Math.abs(zb[i]) >= 2 && Math.abs(e.vs.height.ratio - 1) >= OUTLIER_BODY) e.outliers.push(zb[i] < 0 ? 'runs small' : 'runs large');
    if (zs[i] != null && Math.abs(zs[i]) >= 2 && Math.abs(e.vs.slant.diff) >= GOOD.slant) e.outliers.push(zs[i] < 0 ? 'leans left of the rest' : 'leans right of the rest');
  });
  // the ranking: best (lowest scatter) to worst, ranked letters only
  const ranked = letters.filter((e) => e.scatter != null && e.measured >= RANK_MIN_N).sort((a, b) => a.scatter - b.scatter);
  ranked.forEach((e, i) => { e.rank = i + 1; });
  const unranked = letters.filter((e) => !ranked.includes(e)).sort((a, b) => b.n - a.n || (a.ch < b.ch ? -1 : 1));
  const days = [...new Set(records.map((r) => r.day))];
  const sittings = new Set(records.map((r) => r.sitting)).size;
  return {
    version: SCORING_VERSION, records: records.length, unreadable: records.unreadable || 0, setAside: records.setAside || 0,
    instances: inst.natural.length, bakeoffInstances: inst.bakeoff.length, variantInstances: (inst.variants || []).length, joined: inst.joined, signature: inst.signature,
    days: days.length, dayList: days, sittings, letters, ranked, unranked, overall,
    calibratedRecords: records.filter((r) => r.scale && r.scale.source === 'measured').length,
    scales: scaleCounts(records),
    rows: rowAudit(records, letters),
  };
}

/* Is every stroke on the row it belongs to? The scoring assigns each stroke on
   its own, by its centre (rowOf). Audited two ways on the writing itself: the
   strokes a BOTTOM anchor would put on another row (a disagreement is not an
   error by itself — a long descender stroke is exactly where the bottom anchor
   goes wrong — but it is where to look), and the letters that do not sit within
   SIT_TOL of the baseline they were given (a letter whose strokes were given a
   neighbouring row sits 3.6 x-heights off, or not on any baseline at all). */
export function rowAudit(records, letters) {
  let strokes = 0, disagree = 0, multiRow = 0;
  for (const r of records) {
    if (!r.surface.baselines.length || r.drill.scoring === 'signature') continue;
    if (r.surface.baselines.length > 1) multiRow++;
    for (const st of r.strokes) {
      if (!st || !st.samples || !st.samples.length) continue;
      let y0 = Infinity, y1 = -Infinity;
      for (const q of st.samples) { if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      const bb = { x0: 0, x1: 0, y0, y1 };
      strokes++;
      if (rowOf(bb, r.surface, 'centre') !== rowOf(bb, r.surface, 'bottom')) disagree++;
    }
  }
  const sit = letters.filter((e) => e.sit);
  const off = sit.filter((e) => e.sit.off).map((e) => ({ ch: e.ch, off: e.sit.off, n: e.sit.n })).sort((a, b) => b.off - a.off);
  return { strokes, disagree, multiRow, sitN: sit.reduce((s, e) => s + e.sit.n, 0), sitOff: off.reduce((s, x) => s + x.off, 0), off };
}

/* ----------------------------------------------------- scored attempts (one ruler) */
/* Every drill attempt scored by THIS engine from its raw samples, so the
   analyses compare one ruler whatever version each was first recorded under. */
export function scoredRecords(records) {
  return records.filter((r) => r.source === 'drill' && r.drill.scoring !== 'signature').map((r) => {
    const res = scoreAttempt(r.strokes, { xh: r.surface.xh, baselines: r.surface.baselines }, r.drill);
    return { rec: r, headline: res.headline, metrics: Object.fromEntries(Object.entries(res.metrics).map(([k, mm]) => [k, { score: mm.score, value: mm.value }])), result: res };
  }).filter((s) => s.headline != null);
}
function withResiduals(scored) {
  const byKey = new Map();
  for (const s of scored) { if (!byKey.has(s.rec.key)) byKey.set(s.rec.key, []); byKey.get(s.rec.key).push(s.headline); }
  for (const s of scored) { const l = byKey.get(s.rec.key); s.resid = l.length >= 2 ? s.headline - median(l) : null; }
  return scored;
}

/* Warm-up: in each sitting with two or more scored attempts, the first
   attempt's score (as a residual from that drill's median) against the mean
   of the rest. A sign-flip permutation test over the sittings. */
export function warmUp(scored) {
  const S = withResiduals(scored);
  const bySit = new Map();
  for (const s of S) if (s.resid != null) { const k = s.rec.sitting; if (!bySit.has(k)) bySit.set(k, []); bySit.get(k).push(s); }
  const diffs = [];
  for (const [, l] of bySit) { if (l.length < 2) continue; l.sort((a, b) => a.rec.at - b.rec.at); diffs.push(l[0].resid - mean(l.slice(1).map((x) => x.resid))); }
  if (diffs.length < 3) return { verdict: 'insufficient', sittings: diffs.length, need: 3 };
  const m = mean(diffs);
  const r = rng(seedOf('warmup'));
  let hits = 0;
  for (let p = 0; p < PERMS; p++) { const mm = mean(diffs.map((d) => (r() < 0.5 ? -d : d))); if (Math.abs(mm) >= Math.abs(m) - 1e-12) hits++; }
  const p = (hits + 1) / (PERMS + 1);
  return { verdict: p <= PRED_ALPHA ? (m < 0 ? 'warm-up' : 'first-best') : 'none', meanDiff: m, ci: bootCI(diffs, mean, seedOf('warmup-ci')), p, sittings: diffs.length };
}
/* Fatigue: score residual against position in the sitting. */
export function fatigue(scored) {
  const S = withResiduals(scored);
  const bySit = new Map();
  for (const s of S) if (s.resid != null) { const k = s.rec.sitting; if (!bySit.has(k)) bySit.set(k, []); bySit.get(k).push(s); }
  const pos = [], res = [], buckets = [[1, 1], [2, 2], [3, 3], [4, 6], [7, 10], [11, Infinity]].map(([a, b]) => ({ from: a, to: b, xs: [] }));
  for (const [, l] of bySit) {
    if (l.length < 3) continue;
    l.sort((a, b) => a.rec.at - b.rec.at);
    l.forEach((s, i) => { pos.push(i + 1); res.push(s.resid); buckets.find((bk) => i + 1 >= bk.from && i + 1 <= bk.to).xs.push(s.resid); });
  }
  const table = buckets.filter((b) => b.xs.length).map((b) => ({ from: b.from, to: b.to, mean: mean(b.xs), n: b.xs.length }));
  if (pos.length < 12) return { verdict: 'insufficient', attempts: pos.length, need: 12, table };
  const t = spearmanTest(pos, res, seedOf('fatigue'));
  let length = null;
  if (t.rho < 0 && t.p <= PRED_ALPHA) { const firstDrop = table.find((b) => b.mean < 0 && b.from > 1); length = firstDrop ? firstDrop.from - 1 : null; }
  return { verdict: t.p <= PRED_ALPHA ? (t.rho < 0 ? 'fatigue' : 'improves') : 'none', rho: t.rho, p: t.p, attempts: pos.length, table, length };
}

/* Speed against quality: each instance's deviation (its mean shape distance
   to the rest of its letter) as a z-score within its letter, against its
   writing speed (ink length over pen-down time). */
export function speedQuality(cat) {
  const pts = [];
  for (const e of cat.letters) {
    if (!e.dev || e.measured < 6) continue;
    const mu = mean(e.dev), s = sd(e.dev);
    if (!s) continue;
    e.instances.forEach((i, k) => {
      if (!(i.penMs > 0)) return;
      const xhPerS = i.lenXh / (i.penMs / 1000);
      pts.push({ z: (e.dev[k] - mu) / s, xhPerS, mmPerS: i.mmPerXh ? xhPerS * i.mmPerXh : null, word: i.pos !== 'alone' && i.pos !== 'rhythm', calibrated: i.calibrated });
    });
  }
  const n = pts.length;
  const natural = {
    word: median(pts.filter((p) => p.word).map((p) => p.xhPerS)), wordN: pts.filter((p) => p.word).length,
    alone: median(pts.filter((p) => !p.word).map((p) => p.xhPerS)), aloneN: pts.filter((p) => !p.word).length,
  };
  if (n < SPEED_MIN) return { verdict: 'insufficient', n, need: SPEED_MIN, natural };
  const t = spearmanTest(pts.map((p) => p.xhPerS), pts.map((p) => p.z), seedOf('speed'));
  const sorted = [...pts].sort((a, b) => a.xhPerS - b.xhPerS);
  const q = Array.from({ length: 5 }, (_, k) => sorted.slice(Math.floor((k * n) / 5), Math.floor(((k + 1) * n) / 5)));
  const table = q.map((b) => ({ from: b[0].xhPerS, to: b[b.length - 1].xhPerS, z: mean(b.map((p) => p.z)), n: b.length,
    mmFrom: b[0].mmPerS, mmTo: b[b.length - 1].mmPerS }));
  // the knee: the first fifth from which the deviation stays half a letter-spread above the slowest fifth's
  let knee = null;
  for (let k = 1; k < 5; k++) if (table.slice(k).every((b) => b.z - table[0].z >= 0.5)) { knee = { from: table[k].from, mmFrom: table[k].mmFrom, fifth: k + 1 }; break; }
  return { verdict: t.p <= PRED_ALPHA ? (t.rho > 0 ? 'faster-worse' : 'faster-better') : 'none', rho: t.rho, p: t.p, n, table, knee, natural };
}

/* ------------------------------------------------------ the paper comparison */
/* Where the pen turns at the bottom: the share of the turn made within ±0.04
   x-heights of arc of the low point, of the turn made within ±0.2. A sharp
   point makes nearly all of it at once (→ 1); a round trough spreads it out. */
export function troughConcentration(unit) {
  const out = [];
  for (const s of unit.strokes) {
    const pts = resample(s.uv, 0.01);
    for (let i = 20; i < pts.length - 20; i++) {
      const v = pts[i][1];
      if (!(v <= pts[i - 1][1] && v < pts[i + 1][1])) continue;
      const up = (k) => Math.max(...pts.slice(Math.max(0, i - k), i + k + 1).map((p) => p[1])) - v;
      if (up(20) < 0.12) continue;      // a real trough, not jitter
      const turn = (k) => { const a = pts[i - k], b = pts[i], c = pts[i + k]; const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]); return Math.abs(((t2 - t1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); };
      const wide = turn(20);
      if (wide > 0.3) out.push(turn(4) / wide);
    }
  }
  return out;
}
function resample(pts, step) {
  if (!pts.length) return [];
  const out = [[pts[0][0], pts[0][1]]]; let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], seg = Math.hypot(bx - ax, by - ay);
    if (!seg) continue;
    let d = step - carry;
    while (d <= seg) { out.push([ax + ((bx - ax) * d) / seg, ay + ((by - ay) * d) / seg]); d += step; }
    carry = seg - (d - step);
  }
  return out;
}
/* Which way an ampersand's body opens: its ink's centre of mass against the
   centre of its box — ε opens right (its ink bulges left), a 3 opens left. */
export function ampOpens(unit) {
  const body = [...unit.strokes].sort((a, b) => b.len - a.len)[0];
  if (!body) return null;
  const pts = resample(body.uv, 0.01);
  const cx = mean(pts.map((p) => p[0]));
  return cx < (body.bb.x0 + body.bb.x1) / 2 ? 'right' : 'left';
}
function ciHas(ci, x) { return ci && x >= ci[0] && x <= ci[1]; }
const fmtCI = (ci, d = 2) => (ci ? `[${ci[0].toFixed(d)}, ${ci[1].toFixed(d)}]` : '');

export function paperComparison(cat, records, speed) {
  const L = new Map(cat.letters.map((e) => [e.ch, e]));
  const items = [];
  const pick = (chars, k) => [...chars].flatMap((c) => (L.get(c) ? L.get(c)[k] : [])).filter((x) => x != null);
  const sizes = [...new Set(records.map((r) => r.surface.xHeightMm).filter(Number.isFinite))];
  const ruled = sizes.length === 0 ? 'no record carries a ruled size'
    : sizes.length === 1 ? `every record was ruled at ${sizes[0]} mm, so the guide sets the height you aim for` : `ruled at ${sizes.join(', ')} mm`;

  // 1. x-height on flat-topped letters, and the round overshoot
  {
    const flat = pick(FLAT, 'topMm'), round = pick(ROUND, 'topMm');
    const claim = 'Natural x-height 3.5 mm on flat-topped letters (m, n); round letters overshoot to about 4.5 mm';
    if (flat.length < 8 || round.length < 8) items.push({ claim, verdict: 'insufficient', evidence: `m, n: ${flat.length} measured in mm; round letters: ${round.length} (each needs 8, from calibrated screens)` });
    else {
      const f = median(flat), r = median(round), fci = bootCI(flat, median, 11), over = r / f - 1;
      const rr = rng(13), ov = [];
      for (let b = 0; b < 400; b++) {
        const a = flat.map(() => flat[Math.floor(rr() * flat.length)]), c = round.map(() => round[Math.floor(rr() * round.length)]);
        ov.push(median(c) / median(a) - 1);
      }
      const oci = [quantile(ov, 0.025), quantile(ov, 0.975)];
      const flatMatch = ciHas(fci, 3.5), overMatch = ciHas(oci, 4.5 / 3.5 - 1);
      items.push({ claim, verdict: flatMatch && overMatch ? 'match' : 'diverge',
        evidence: `m, n letter top ${f.toFixed(2)} mm ${fmtCI(fci)} (n ${flat.length}); round letters' top ${r.toFixed(2)} mm (n ${round.length}); overshoot ${(100 * over).toFixed(0)}% ${fmtCI(oci.map((x) => 100 * x), 0)} against the paper's 29%. ${ruled}.` });
    }
  }
  // 2. the legible band
  {
    const claim = 'Legible band about 3.5–4.5 mm; below 3.5 mm the forms merge';
    const bySize = sizes.map((z) => ({ z, recs: records.filter((r) => r.surface.xHeightMm === z && r.source === 'drill').length }));
    if (bySize.filter((b) => b.recs >= 3).length < 2 || !sizes.some((z) => z < 3.5)) items.push({ claim, verdict: 'insufficient', evidence: `${ruled}; testing it needs drills ruled both under and inside 3.5–4.5 mm (3 or more at each)` });
    else items.push({ claim, verdict: 'insufficient', evidence: `sizes ${bySize.map((b) => `${b.z} mm × ${b.recs}`).join(', ')} — compared on the page as each size's shape scatter (not yet reduced to a verdict)` });
  }
  // 3. ascender height
  {
    const claim = 'Ascender height about 1.6 × the x-height';
    const tops = pick(ASC, 'tops').filter((x) => x > 1.2);
    if (tops.length < 8 || !cat.overall.xh) items.push({ claim, verdict: 'insufficient', evidence: `${tops.length} ascenders measured (b d h k l; 8 needed)` });
    else {
      const ratios = tops.map((t) => t / cat.overall.xh);
      const md = median(ratios), ci = bootCI(ratios, median, 17);
      items.push({ claim, verdict: ciHas(ci, 1.6) ? 'match' : 'diverge', evidence: `${md.toFixed(2)} × your x-height (the letter top of ${XH_LETTERS.split('').join(' ')}) ${fmtCI(ci)} (n ${ratios.length})` });
    }
  }
  // 4. joining with size
  items.push({ claim: 'Joining behaviour changes with size; the hybrid exists at 4–4.5 mm', verdict: 'insufficient',
    evidence: sizes.length < 2 ? `${ruled}: one size cannot show a change with size` : `ruled at ${sizes.join(', ')} mm: joins by size are not yet reduced to a verdict` });
  // 5. collapse at natural speed
  {
    const claim = 'Letterform definition collapses at natural writing speed';
    if (!speed || speed.verdict === 'insufficient') items.push({ claim, verdict: 'insufficient', evidence: `${speed ? speed.n : 0} instances with a speed (${SPEED_MIN} needed)` });
    else {
      const w = speed.natural.word, kn = speed.knee;
      const atNatural = kn && w != null && w >= kn.from;
      /* "collapses" is a size claim, not a sign: a detectable slope with no fifth standing half a
         letter-spread above the slowest is a small effect, and calling it a collapse overstates it. */
      items.push({ claim, verdict: speed.verdict === 'faster-worse' && atNatural ? 'match' : 'diverge',
        evidence: `speed against deviation: Spearman ${speed.rho.toFixed(2)}, p ${speed.p.toFixed(3)}, n ${speed.n}` +
          (kn ? `; the deviation rises from ${kn.from.toFixed(1)} x-heights/s` + (atNatural ? '' : ', faster than you write words')
            : speed.verdict === 'faster-worse' ? '; faster is only slightly less consistent: no speed fifth sits half a letter-spread above the slowest, so nothing collapses at these speeds'
            : '; no knee found') +
          (w != null ? `; in words you write at ${w.toFixed(1)} x-heights/s (median of ${speed.natural.wordN})` : '') });
    }
  }
  // 6. capitals most consistent
  {
    const claim = 'Capitals are the most consistent thing I produce';
    const caps = cat.letters.filter((e) => /[A-Z]/.test(e.ch) && e.measured >= 6 && e.scatter != null);
    const lower = cat.letters.filter((e) => /[a-z]/.test(e.ch) && e.measured >= 6 && e.scatter != null);
    if (caps.length < 3 || lower.length < 3) items.push({ claim, verdict: 'insufficient', evidence: `${caps.length} capitals and ${lower.length} lowercase letters with 6+ instances (3 of each needed; capitals come only from capture mode)` });
    else {
      const c = median(caps.map((e) => e.scatter)), l = median(lower.map((e) => e.scatter));
      items.push({ claim, verdict: c < l ? 'match' : 'diverge', evidence: `median scatter: capitals ${(100 * c).toFixed(1)}% (${caps.length} letters), lowercase ${(100 * l).toFixed(1)}% (${lower.length} letters)` });
    }
  }
  // 7. the w
  {
    const claim = 'w reaches only about two thirds of x-height while v and x reach full; w built from round troughs, v a sharp point';
    const w = L.get('w'), v = L.get('v'), x = L.get('x');
    if (!w || w.measured < 6 || !v || v.measured < 6) items.push({ claim, verdict: 'insufficient', evidence: `w: ${w ? w.measured : 0}, v: ${v ? v.measured : 0}, x: ${x ? x.measured : 0} instances (6 of w and v needed; L6's prescribed w's are not counted)` });
    else {
      const ref = [...(v ? v.tops : []), ...(x && x.measured >= 6 ? x.tops : [])];
      const ratio = median(w.tops) / median(ref);
      const cw = w.instances.flatMap((i) => troughConcentration(i.unit)), cv = v.instances.flatMap((i) => troughConcentration(i.unit));
      const wSharp = median(cw), vSharp = median(cv);
      const heightMatch = ratio <= 0.8, shapeMatch = wSharp != null && vSharp != null && wSharp < 0.6 && vSharp >= 0.6;
      items.push({ claim, verdict: heightMatch && shapeMatch ? 'match' : heightMatch || shapeMatch ? 'partly' : 'diverge',
        evidence: `w's height ${(100 * ratio).toFixed(0)}% of v${x && x.measured >= 6 ? ' and x' : ''} (n ${w.tops.length} against ${ref.length}); ` +
          `the turn made at the low point (1 = a sharp point): w ${wSharp != null ? wSharp.toFixed(2) : '—'} (${cw.length} troughs), v ${vSharp != null ? vSharp.toFixed(2) : '—'} (${cv.length})` });
    }
  }
  // 8. the ampersand
  {
    const claim = 'The ampersand is mirrored relative to convention, with a bar that does not cross the body';
    const a = L.get('&');
    if (!a || a.measured < 6) items.push({ claim, verdict: 'insufficient', evidence: `${a ? a.measured : 0} of your own ampersands (capture mode; 6 needed — L6's prescribed ones are not counted)` });
    else {
      const opens = a.instances.map((i) => ampOpens(i.unit)), bars = a.instances.map((i) => barOf(i.unit).kind);
      const left = opens.filter((o) => o === 'left').length, through = bars.filter((b) => b === 'through').length;
      const mirrored = left > a.measured / 2, notThrough = through < a.measured / 2;
      items.push({ claim, verdict: mirrored && notThrough ? 'match' : mirrored || notThrough ? 'partly' : 'diverge',
        evidence: `opens left like a 3 in ${left} of ${a.measured} (the convention, ε, opens right); the bar crosses through the body in ${through} of ${a.measured}` });
    }
  }
  return items;
}

/* The L6 bake-off standings, scored by this engine. */
export function bakeoffStandings(scored) {
  const out = [];
  for (const l of LESSONS) for (const g of l.bakeoff || []) {
    const cands = g.drills.map((id) => {
      const key = `${l.id}/${id}`;
      const mine = scored.filter((s) => s.rec.key === key);
      const kept = mine.filter((s) => barCrossesAll({ bar: s.result.bar || undefined }));
      const d = l.drills.find((x) => x.id === id);
      return { id, label: (d && d.variant) || id, scatters: kept.map((s) => s.metrics.shape && s.metrics.shape.value).filter(Number.isFinite), leftOut: mine.length - kept.length };
    });
    out.push({ group: g.id, label: g.label, result: bakeOff(cands), min: BAKEOFF_MIN });
  }
  return out;
}

/* --------------------------------------------------------- the recalibration */
/* PROPOSED, never applied here. The value each metric calls "good" (score 80)
   becomes her BEST DECILE — the 10th percentile of her own attempts' values, a
   quality she has demonstrably reached that most attempts miss (Eva, Dec 16,
   second ruling; v3 used the median, which left no headroom); a weight
   becomes proportional to how REPEATABLE the metric is (the rank correlation
   between one attempt and the next on the same drill, floored at 0), so a
   metric that is mostly noise from one attempt to the next counts for less.
   Applying it is a deliberate scoring version bump with its pins and rescore
   event: Eva's ruling, never automatic. Scoring v4 applied the "good" half
   from her first 68 attempts; the weights stayed. This keeps proposing
   against whatever the engine now holds. */
export function proposeCalibration(scored) {
  const keys = Object.keys(GOOD);
  const good = {};
  for (const k of keys) {
    const vals = scored.map((s) => s.metrics[k] && s.metrics[k].value).filter((x) => Number.isFinite(x));
    const md = median(vals);
    good[k] = { current: GOOD[k], n: vals.length, median: md, p10: quantile(vals, 0.1), p90: quantile(vals, 0.9),
      proposed: vals.length >= CALIB_MIN && quantile(vals, 0.1) > 0 ? quantile(vals, 0.1) : null,
      scoreNow: md != null ? toScore(md, GOOD[k]) : null };
  }
  // repeatability: consecutive attempts of one drill
  const byKey = new Map();
  for (const s of scored) { if (!byKey.has(s.rec.key)) byKey.set(s.rec.key, []); byKey.get(s.rec.key).push(s); }
  const rel = {};
  for (const k of Object.keys(WEIGHTS)) {
    const xs = [], ys = [];
    for (const [, l] of byKey) {
      l.sort((a, b) => a.rec.at - b.rec.at);
      for (let i = 1; i < l.length; i++) {
        const a = l[i - 1].metrics[k], b = l[i].metrics[k];
        const va = k === 'construction' ? a && a.score : a && a.value, vb = k === 'construction' ? b && b.score : b && b.value;
        if (Number.isFinite(va) && Number.isFinite(vb)) { xs.push(va); ys.push(vb); }
      }
    }
    // a metric that never varied carries no information about the writing: weight 0, said
    const constant = xs.length >= CALIB_MIN && !(sd(xs) > 0 && sd(ys) > 0);
    rel[k] = { n: xs.length, constant, rho: xs.length < CALIB_MIN ? null : constant ? 0 : spearman(xs, ys) };
  }
  const usable = Object.entries(rel).filter(([, r]) => r.rho != null);
  const total = usable.reduce((s, [, r]) => s + Math.max(0, r.rho), 0);
  const allW = usable.length === Object.keys(WEIGHTS).length && total > 0;
  const weights = {};
  for (const k of Object.keys(WEIGHTS)) weights[k] = { current: WEIGHTS[k], ...rel[k], proposed: allW ? Math.max(0, rel[k].rho) / total : null };
  return { version: SCORING_VERSION, attempts: scored.length, good, weights, minN: CALIB_MIN,
    applied: false, ready: keys.every((k) => good[k].proposed != null) && allW };
}

/* ------------------------------------------------------------ everything */
export function fullReport({ attempts = [], specimens = [], calibrations = {} } = {}) {
  const records = recordsOf({ attempts, specimens, calibrations });
  const cat = buildCatalogue(records);
  return analyse(cat, records);
}
export function analyse(cat, records) {
  const scored = scoredRecords(records);
  const speed = speedQuality(cat);
  return {
    catalogue: cat,
    warmUp: warmUp(scored),
    fatigue: fatigue(scored),
    speed,
    paper: paperComparison(cat, records, speed),
    bakeoff: bakeoffStandings(scored),
    calibration: proposeCalibration(scored),
    scoredAttempts: scored.length,
  };
}

/* ------------------------------------------------------------ the text report */
/* The heights and slant section: every letter's top as a multiple of the
   x-height (the letter top of the x-height letters), cap heights, ascenders and
   descenders, slant with diagonals flagged, and the row-assignment audit. Every
   number on every instance, with its n. */
export function heightsText(c) {
  const o = c.overall, L = [];
  const sgn = (x, d = 1) => (x == null ? '—' : `${x >= 0 ? '+' : ''}${x.toFixed(d)}`);
  L.push('## Heights and slant per letter (every instance)', '');
  L.push(`The x-height is the LETTER TOP — the highest ink, dots left out, above where the letter sits — medianed over ${XH_LETTERS.split('').join(' ')}: ` +
    `**${f2(o.xh)} ruled x-heights** (n ${o.xhN}, ${o.xhLetters} letters)${o.xhMm != null ? `, ${f2(o.xhMm)} mm (n ${o.xhMmN})` : ''}.` +
    (o.xhSpread ? ` Across those letters the medians run from ${f2(o.xhSpread.min.median)} (${o.xhSpread.min.ch}, n ${o.xhSpread.min.n}) to ${f2(o.xhSpread.max.median)} (${o.xhSpread.max.ch}, n ${o.xhSpread.max.n}); middle half ${f2(o.xhSpread.iqr[0])}–${f2(o.xhSpread.iqr[1])}.` : '') +
    (o.bodyOld != null ? ` (Before Dec 18 the catalogue read the median of each letter's high turning points instead, which sits below the top on a letter with several tops: ${f2(o.bodyOld)} on the same letters, n ${o.bodyOldN}.)` : ''));
  if (o.xhLine != null) L.push('', `Read from the RULED LINE instead — the highest ink above the line, which adds how far the writing floats — the same letters read ${f2(o.xhLine)} ruled x-heights (n ${o.xhLineN}), ` +
    `the ascenders (${ASC_LETTERS.split('').join(' ')}) ${f2(o.ascLine)} (n ${o.ascLineN}), and the descenders' (${DESC_LETTERS.split('').join(' ')}) lowest ink ${f2(o.descLine)} below the line (n ${o.descLineN}). ` +
    `The x-height letters sit a median ${f2(o.float)} ruled x-heights above the line (n ${o.floatN}): that float, not the letter, is the difference between ${f2(o.xhLine)} and ${f2(o.xh)}.`);
  L.push('', `Slant: the median over the stem letters is ${sgn(o.slant)}° (n ${o.slantN}). Letters with no stem (${DIAGONAL.split('').join(' ')}) are LOW CONFIDENCE — their arms, not a stem, decide the number — and are left out of that median and of the "leans" test.`, '');
  L.push('| letter | n | top × x-height | top, ruled x-heights | top, mm | below the baseline × x-height | slant (n) |', '|---|---|---|---|---|---|---|');
  const order = (e) => (/[a-z]/.test(e.ch) ? 0 : /[A-Z]/.test(e.ch) ? 1 : /[0-9]/.test(e.ch) ? 2 : 3);
  const byCh = [...c.letters].sort((a, b) => order(a) - order(b) || (a.ch < b.ch ? -1 : 1));
  for (const e of byCh) {
    const h = e.vs.height, d = e.vs.depth, sl = e.vs.slant;
    const mm = e.topMm.length ? `${f2(median(e.topMm))} (${e.topMm.length})` : '—';
    L.push(`| ${e.ch} | ${e.n} | ${h ? f2(h.ratio) : '—'} | ${h ? `${f2(h.median)} (${h.n})` : '—'} | ${mm} | ${d ? `${f2(d.ratio)} (${d.n})` : '—'} | ${sl ? `${sgn(sl.median)}° (${sl.n})${sl.lowConfidence ? ' LOW CONFIDENCE' : ''}` : '—'} |`);
  }
  const ratios = (keep) => byCh.filter(keep).filter((e) => e.vs.height).map((e) => `${e.ch} ${f2(e.vs.height.ratio)} (n ${e.vs.height.n})`);
  const caps = ratios((e) => /[A-Z]/.test(e.ch)), asc = ratios((e) => ASC_LETTERS.includes(e.ch) || e.ch === 't');
  const desc = byCh.filter((e) => e.vs.depth).map((e) => `${e.ch} ${f2(e.vs.depth.ratio)} (n ${e.vs.depth.n})`);
  L.push('', `- Cap height (× x-height): ${caps.length ? caps.join(', ') : 'no capitals (they come from capture mode)'}.`);
  L.push(`- Ascenders, top × x-height: ${asc.length ? asc.join(', ') : 'none written'}.`);
  L.push(`- Descenders, depth below the baseline × x-height: ${desc.length ? desc.join(', ') : 'none written'}.`);
  const r = c.rows;
  if (r) L.push(`- Rows: every stroke is assigned to its ruled row on its own, by its centre (${r.multiRow} record${r.multiRow === 1 ? '' : 's'} with more than one row). ` +
    `A bottom anchor would move ${r.disagree} of ${r.strokes} strokes to another row. ` +
    `${r.sitN - r.sitOff} of ${r.sitN} letters that should rest on the baseline sit within ${SIT_TOL} x-heights of the baseline they were given` +
    (r.off.length ? `; not: ${r.off.slice(0, 12).map((x) => `${x.ch} ${x.off} of ${x.n}`).join(', ')}.` : '.'));
  L.push('', `Width: the median over every letter is ${f2(o.width)} x-heights (n ${o.widthN}).`);
  return L;
}

/* One plain-text report (Markdown), the same from the page's "copy report"
   and from tools/hand-catalogue.mjs. Every number with its n. */
const pct = (x, d = 1) => (x == null ? '—' : `${(100 * x).toFixed(d)}%`);
const f2 = (x, d = 2) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(d));
export function verdictText(e) {
  const v = e.verdict;
  if (v.kind === 'insufficient') return `not enough data (${v.why})`;
  if (v.kind === 'one') return `one form (silhouette ${f2(e.forms.silhouette)}, under ${SIL_MIN})`;
  const f = e.forms, sizes = `${f.k} forms of ${f.sizes.join(' / ')} (silhouette ${f2(f.silhouette)})`;
  if (v.kind === 'many-predicted') return `${sizes}, predicted by ${v.by.join(' = ')} (V ${f2(v.V)}, p ${f2(v.p, 3)})${v.by.length > 1 ? ' — these cannot be told apart in this data' : ''}`;
  if (v.kind === 'many-untestable') return `${sizes}; ${v.why}`;
  return `${sizes}; no predictor found among ${f.predict.testable} tested`;
}
export function reportText(rep, { generatedAt = null } = {}) {
  const c = rep.catalogue, L = [];
  L.push(`# /hand catalogue — scoring v${c.version}${generatedAt ? `, ${generatedAt}` : ''}`, '');
  L.push(`${c.records} records (${c.calibratedRecords} on a screen measured for itself) over ${c.days} day${c.days === 1 ? '' : 's'} and ${c.sittings} sitting${c.sittings === 1 ? '' : 's'}; ` +
    `${c.instances} letters read; ${c.joined} joined word${c.joined === 1 ? '' : 's'} not split; ${c.bakeoffInstances} L6 bake-off letters kept apart;${c.variantInstances ? ` ${c.variantInstances} isolated letters written as a form on request kept apart;` : ''} ${c.signature} signature record${c.signature === 1 ? '' : 's'} left out; ${c.unreadable} unreadable.${c.setAside ? ` ${c.setAside} sheet${c.setAside === 1 ? '' : 's'} set aside: ${c.setAside === 1 ? 'it does' : 'they do'} not hold the letter filed under.` : ''}`, '');
  if (c.scales && scaleText(c.scales)) L.push(scaleText(c.scales), '');
  L.push('## Letters, best to worst (shape scatter, ranked at ' + RANK_MIN_N + '+ measured)', '');
  L.push('| rank | letter | n (measured) | days | scatter | form verdict | build | vs overall | ready? |', '|---|---|---|---|---|---|---|---|---|');
  const row = (e) => {
    const b = e.build;
    const build = b ? `${b.modalCount} stroke${b.modalCount === 1 ? '' : 's'} ${pct(b.countShare, 0)}; ${b.modalOrder} ${pct(b.orderShare, 0)} of ${b.sameCountN}${b.twoWays ? '; BUILT TWO WAYS: ' + b.groups.slice(0, 2).map((g) => `${g.order} (${g.n})`).join(' / ') : ''}` : '—';
    const vs = [e.vs && e.vs.height ? `top ${f2(e.vs.height.ratio)}× x-height (n ${e.vs.height.n})` : null, e.vs && e.vs.slant ? `slant ${e.vs.slant.diff >= 0 ? '+' : ''}${f2(e.vs.slant.diff, 1)}° (n ${e.vs.slant.n})${e.vs.slant.lowConfidence ? ' LOW CONFIDENCE (diagonal)' : ''}` : null,
      e.vs && e.vs.width ? `width ${f2(e.vs.width.ratio)}×` : null, ...(e.outliers || []).map((o) => o.toUpperCase())].filter(Boolean).join('; ');
    const ready = e.ready ? (e.ready.ok ? 'yes' : `provisional: wants ${e.ready.want} over ${e.ready.wantDays} days, has ${e.ready.n} over ${e.ready.days}`) : `provisional: wants ${READY_N} over ${READY_DAYS} days, has ${e.n} over ${e.days}`;
    return `| ${e.rank || '—'} | ${e.ch} | ${e.n}${e.measured < e.n ? ` (${e.measured})` : ''} | ${e.days} | ${e.scatter != null ? pct(e.scatter) : '—'} | ${verdictText(e)} | ${build} | ${vs || '—'} | ${ready} |`;
  };
  for (const e of [...c.ranked, ...c.unranked]) L.push(row(e));
  L.push('', ...heightsText(c), '');
  L.push('## Within an attempt, within a day, across days (mean shape distance between pairs)', '');
  L.push('| letter | same attempt | same day, another attempt | different days | across ÷ same attempt |', '|---|---|---|---|---|');
  for (const e of c.letters.filter((x) => x.pairs)) {
    const p = e.pairs, ratio = p.across.mean != null && p.attempt.mean ? f2(p.across.mean / p.attempt.mean) : '—';
    L.push(`| ${e.ch} | ${p.attempt.mean != null ? pct(p.attempt.mean) : '—'} (${p.attempt.n}) | ${p.day.mean != null ? pct(p.day.mean) : '—'} (${p.day.n}) | ${p.across.mean != null ? pct(p.across.mean) : (c.days < 2 ? 'one day only' : '—')} (${p.across.n}) | ${ratio} |`);
  }
  if (c.records === 0) L.push('', 'Nothing stored yet.');
  else if (c.days < 2) L.push('', 'All of this was written on one day: only within-day scatter can be reported, and it flatters the stability of every form.');
  const w = rep.warmUp, fa = rep.fatigue, sp = rep.speed;
  L.push('', '## Warm-up, fatigue, speed', '');
  L.push(`- Warm-up: ${w.verdict === 'insufficient' ? `not enough data (${w.sittings} sittings with two or more scored attempts of a repeated drill; ${w.need} needed)` :
    `first attempt minus the rest of its sitting, in score points from that drill's median: ${f2(w.meanDiff, 1)} ${w.ci ? `[${f2(w.ci[0], 1)}, ${f2(w.ci[1], 1)}]` : ''} over ${w.sittings} sittings, p ${f2(w.p, 3)} — ${w.verdict === 'warm-up' ? 'the first attempt scores worse: warm up first' : w.verdict === 'first-best' ? 'the first attempt scores better' : 'no warm-up effect found'}`}.`);
  L.push(`- Fatigue: ${fa.verdict === 'insufficient' ? `not enough data (${fa.attempts} attempts in sittings of three or more; ${fa.need} needed)` :
    `score residual against position in the sitting: Spearman ${f2(fa.rho)}, p ${f2(fa.p, 3)}, n ${fa.attempts} — ${fa.verdict === 'fatigue' ? `scores fall as the sitting goes on${fa.length ? `; about ${fa.length} attempts before the drop` : ''}` : fa.verdict === 'improves' ? 'scores rise as the sitting goes on' : 'no fatigue found'}`}.` +
    (fa.table && fa.table.length ? ` By position: ${fa.table.map((b) => `${b.from}${b.to !== b.from ? '–' + (Number.isFinite(b.to) ? b.to : '') : ''}: ${f2(b.mean, 1)} (${b.n})`).join(', ')}.` : ''));
  L.push(`- Speed against quality: ${sp.verdict === 'insufficient' ? `not enough data (${sp.n} letters with a speed; ${sp.need} needed)` :
    `Spearman ${f2(sp.rho)} between writing speed and how far a letter sits from the rest of its kind, p ${f2(sp.p, 3)}, n ${sp.n} — ${sp.verdict === 'faster-worse' ? 'faster is less consistent' : sp.verdict === 'faster-better' ? 'faster is MORE consistent' : 'no relation found'}${sp.knee ? `; it rises from ${f2(sp.knee.from, 1)} x-heights/s${sp.knee.mmFrom ? ` (${f2(sp.knee.mmFrom, 1)} mm/s)` : ''}` : ''}`}.` +
    ` Natural speed: words ${f2(sp.natural.word, 1)} x-heights/s (n ${sp.natural.wordN}), letters alone ${f2(sp.natural.alone, 1)} (n ${sp.natural.aloneN}).` +
    (sp.table ? ` By speed fifth (x-heights/s → deviation z): ${sp.table.map((b) => `${f2(b.from, 1)}–${f2(b.to, 1)} → ${f2(b.z)} (${b.n})`).join(', ')}.` : ''));
  L.push('', '## Against the paper diagnostic (September, gel pen on paper)', '');
  for (const p of rep.paper) L.push(`- **${p.verdict}** — ${p.claim}. ${p.evidence}`);
  L.push('', '## The L6 bake-off (scored by this engine)', '');
  for (const b of rep.bakeoff) L.push(`- ${b.label}: ${b.result.ranked.map((r) => (r.n ? `${r.label} ${pct(r.mean)} (${r.n} attempt${r.n === 1 ? '' : 's'})` : `${r.label} not tried`)).join(' · ')}${b.result.settled ? ' — settled' : ` — not settled (every candidate needs ${b.min})`}${b.result.ranked.some((r) => r.leftOut) ? `; left out (bar not through): ${b.result.ranked.filter((r) => r.leftOut).map((r) => `${r.label} ${r.leftOut}`).join(', ')}` : ''}.`);
  const k = rep.calibration;
  L.push('', `## Recalibration — PROPOSED, not applied (${k.attempts} attempts rescored by this engine; ${k.minN} needed per metric)`, '');
  L.push('| metric | "good" now | your median (n) | your 10th–90th % | your median scores now | proposed "good" (your best decile) |', '|---|---|---|---|---|---|');
  for (const [m, g] of Object.entries(k.good)) L.push(`| ${m} | ${g.current} | ${f2(g.median, 4)} (${g.n}) | ${f2(g.p10, 4)}–${f2(g.p90, 4)} | ${g.scoreNow ?? '—'} | ${g.proposed != null ? f2(g.proposed, 4) : 'not enough data'} |`);
  L.push('', '| metric | weight now | repeatability (n pairs) | proposed weight |', '|---|---|---|---|');
  for (const [m, wt] of Object.entries(k.weights)) L.push(`| ${m} | ${wt.current} | ${wt.rho == null ? 'not enough data' : `${f2(wt.rho)}${wt.constant ? ' (never varied)' : ''}`} (${wt.n}) | ${wt.proposed != null ? f2(wt.proposed) : '—'} |`);
  const thinW = Object.entries(k.weights).filter(([, wt]) => wt.rho == null).map(([m]) => m);
  L.push('', k.ready ? 'Every metric has enough data: the proposal is complete and waits on a ruling (scoring v' + (k.version + 1) + ').' :
    'The proposal is incomplete: a metric without enough data keeps its current value until it has.' +
    (thinW.length ? ` The weights are proposed together or not at all, since they share one total: ${thinW.join(', ')} ${thinW.length === 1 ? 'has' : 'have'} fewer than ${k.minN} pairs of repeated attempts.` : ''));
  const ready = c.letters.filter((e) => e.ready && e.ready.ok).length;
  L.push('', '## How far from choosing canonical forms', '');
  L.push(`${ready} of ${c.letters.length} letters meet their own bar (at least ${READY_N} instances over ${READY_DAYS}+ days, more where the letter's scatter needs it for a ±10% estimate, and five of a rarer form). ` +
    `The largest want: ${[...c.letters].filter((e) => e.ready).sort((a, b) => b.ready.want - a.ready.want).slice(0, 5).map((e) => `${e.ch} ${e.ready.want}`).join(', ') || '—'}.`);
  return L.join('\n');
}
