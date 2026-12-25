/* hand-cut.js — cutting a written word into its letters. Pure: no DOM, no
   storage. Read docs/hand-words-plan.md first.

   WHERE A CUT GOES. One structural point, the same on every join, so each
   glyph carries half of the join and two glyphs meet at the same point:
     - an ordinary join: where the pen, coming up out of the first letter,
       crosses her BASELINE (the word's own resting line, not the ruled one). A
       descender's loop crosses it the same way. A join that never gets down to
       the baseline is cut at its lowest point;
     - a join out of o v w b r runs across the TOP and never nears the baseline
       (a baseline cut would saw the o in half): it is cut at the lowest point
       of that run, or at the run's middle when it has no dip;
     - a pen lift needs no cut.

   WHICH joins are between letters is found by fitting the KNOWN word to the
   ink. Every possible cut is a candidate; the ink between two of them is
   compared with the letter it would be (downstrokes, ascender, descender,
   width) and the cheapest reading of the whole word wins (dynamic programming).

   NOTHING IS GUESSED SILENTLY. An instance is FLAGGED, with the reason, when
   another reading is nearly as good, when the piece does not look like its
   letter, when the join shows no crossing, when letters are out of order, or
   when one crossbar serves two letters. Flagged glyphs are kept and counted
   apart; hand-coverage.js never counts one toward a cell.

   THE INK IS NOT TOUCHED. A glyph is a list of PIECES of the stored strokes,
   { stroke, from, to } in (fractional) sample numbers. Joining the pieces of a
   word's glyphs gives back every sample once; a cut between two samples is a
   point on the straight line between them, shared by both sides.

   A GLYPH RECORD (JSON, stored on the specimen and exported):
     { ch, i, rep, word, base, left, width, pieces: [{ stroke, from, to }],
       entry: { kind, at: [u, v], dir }, exit: { … }, flagged, why: [code, …] }
   units are x-heights, v up from the RULED baseline; `at` is measured from the
   glyph's own left edge (`left`, from the surface's left); `base` is where the
   word rests; `dir` is the pen's direction of travel, 0 = rightward, 90 = up.
   kind: 'start' / 'end' (of the word), 'lift', 'baseline', 'top'. At a cut, the
   exit of one glyph and the entry of the next are the same point and vector. */

import { segment, heightsOf, slantOf } from './hand-score.js';

/* Bump when any cut can move: stored glyphs of another version are recut. */
export const CUT_VERSION = 1;

/* Letters whose join leaves across the top (r's arm does, whatever class its
   exit is given); t and f leave by their crossbar when it runs on into the next letter. */
const TOP_JOIN = 'ovwbr', CROSSED = 'tf';
const ASC = 'bdfhkl', DESC = 'gjpqy';
const DOWNS = { a: [2], b: [2, 1], c: [1], d: [2], e: [1], f: [1], g: [2], h: [2], i: [1], j: [1], k: [2], l: [1], m: [3], n: [2], o: [1], p: [2], q: [2],
  r: [1], s: [1], t: [1], u: [2], v: [1], w: [2], x: [2, 1], y: [2], z: [1] };
const WIDTH = { i: 0.15, l: 0.15, j: 0.3, t: 0.25, f: 0.4, r: 0.45, s: 0.5, m: 1, w: 0.9 };
const WIDTH_DEFAULT = 0.6;
const FREE_LIFTS = { x: 1, k: 1, y: 1 };      // built in two strokes as often as one
const MARKED = 'ijtf';                       // letters that own a dot or a crossbar

const STEP = 0.02;           // the copy the analysis walks (x-heights)
const DIP = 0.03;            // a join across the top sags at least this much to be cut at its lowest point
const FLAT = 0.05;           // the bottom of a sag is flat within this (or a quarter of its depth, if less)
const FOOT = 0.4;            // a downstroke comes down at least this near the baseline (the dip into an e does not)
const PROM = 0.15;           // a turning point stands out by this much
const DOWN_MIN = 0.35;       // a downstroke falls at least this far
const TOP = 0.65;            // a join across the top runs above this
const RUN_MIN = 0.1;         // a run across the top is at least this wide
const ON_LINE = 0.05;        // within this of the baseline is on it
const REACH = 0.35;          // a "baseline" join whose lowest point is higher than this never came down
export const MARGIN = 0.5;   // another reading this close: ambiguous
export const MISFIT = 0.8;   // a piece this unlike its letter: flagged

export const FLAGS = {
  uncut: 'the word could not be cut into its letters',
  close: 'another way of cutting it is nearly as good',
  unlike: 'the piece does not look like its letter',
  high: 'the join never comes down to the baseline',
  norun: 'no visible join across the top',
  order: 'the letters are out of order on the page',
  shared: 'one crossbar or dot serves two letters',
};

const isCap = (ch) => ch >= 'A' && ch <= 'Z';
const deg = (r) => (r * 180) / Math.PI;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/* The polyline at fractional sample s. */
export function pointAt(uv, s) {
  const i = Math.max(0, Math.min(uv.length - 1, Math.floor(s))), f = s - i;
  if (f <= 0 || i + 1 >= uv.length) return [uv[i][0], uv[i][1]];
  return [uv[i][0] + (uv[i + 1][0] - uv[i][0]) * f, uv[i][1] + (uv[i + 1][1] - uv[i][1]) * f];
}
/* A copy walked at STEP, each point knowing its fractional sample number. */
function walk(uv) {
  const out = [{ u: uv[0][0], v: uv[0][1], s: 0 }];
  let carry = 0;
  for (let i = 1; i < uv.length; i++) {
    const du = uv[i][0] - uv[i - 1][0], dv = uv[i][1] - uv[i - 1][1], L = Math.hypot(du, dv);
    if (!L) continue;
    let d = STEP - carry;
    for (; d <= L; d += STEP) out.push({ u: uv[i - 1][0] + (du * d) / L, v: uv[i - 1][1] + (dv * d) / L, s: i - 1 + d / L });
    carry = L - (d - STEP);
  }
  const e = uv[uv.length - 1];
  if (out[out.length - 1].s < uv.length - 1) out.push({ u: e[0], v: e[1], s: uv.length - 1 });
  return out;
}
/* The downstrokes of a walked stroke: [{ top, bottom }] as point numbers. */
function downstrokes(p, base) {
  const downs = [], isDown = (a, b) => p[a].v - p[b].v >= DOWN_MIN && p[b].v <= base + FOOT;
  let dir = 0, hi = 0, lo = 0;
  for (let i = 1; i < p.length; i++) {
    if (dir >= 0) {                                   // rising, or not decided
      if (p[i].v > p[hi].v) hi = i;
      if (dir === 0 && p[i].v < p[lo].v) lo = i;
      if (p[i].v <= p[hi].v - PROM) { dir = -1; lo = i; }
      else if (dir === 0 && p[i].v >= p[lo].v + PROM) { dir = 1; hi = i; }
    } else {
      if (p[i].v < p[lo].v) lo = i;
      if (p[i].v >= p[lo].v + PROM) { if (isDown(hi, lo)) downs.push({ top: hi, bottom: lo }); dir = 1; hi = i; }
    }
  }
  if (dir === -1 && isDown(hi, lo)) downs.push({ top: hi, bottom: lo });
  return downs;
}

/* The cut across the top somewhere in p[a..b]: where the join sags lowest after the pen has got to the top, else
   the middle of the last rightward run up there. Heights are smoothed (±4 points) so the pen's tremor is no dip. */
function topCut(p, a, b, base) {
  const W = 3, S = 4;
  let from = a;
  while (from <= b && p[from].v <= base + TOP) from++;
  if (from > b) return null;
  const sm = [];
  for (let i = from; i <= b; i++) { let t = 0, n = 0; for (let j = Math.max(from, i - S); j <= Math.min(b, i + S); j++) { t += p[j].v; n++; } sm.push(t / n); }
  let hi = 0, dip = null;
  for (let i = 1; i < sm.length; i++) {
    if (sm[i] > sm[hi]) { hi = i; continue; }
    let r = i;
    while (r + 1 < sm.length && sm[r + 1] >= sm[r]) r++;
    const depth = Math.min(sm[hi], sm[r]) - sm[i];
    if (sm[i] <= sm[i - 1] && depth >= DIP && (!dip || depth > dip.depth)) dip = { k: i, depth };
  }
  if (dip) { let k = dip.k; while (k > 0 && sm[k - 1] <= sm[dip.k] + Math.min(FLAT, dip.depth / 4)) k--; return from + k; }   // a flat bottom: where it begins
  let run = null, best = null;
  for (let i = from; i <= b; i++) {
    const q = p[Math.max(from, i - W)], r = p[Math.min(b, i + W)];
    const du = r.u - q.u, dv = r.v - q.v;
    const on = p[i].v > base + TOP && du > 0 && Math.abs(dv) <= du;
    if (on) { if (run) run[1] = i; else run = [i, i]; }
    if (run && (!on || i === b)) { if (p[run[1]].u - p[run[0]].u >= RUN_MIN) best = run; run = null; }
  }
  if (!best) return null;
  const [s, e] = best, mid = (p[s].u + p[e].u) / 2;
  let k = s;
  for (let i = s; i <= e; i++) if (Math.abs(p[i].u - mid) < Math.abs(p[k].u - mid)) k = i;
  return k;
}

/* One main stroke → its atoms and the candidate cuts between them. */
function atomsOf(st, base) {
  const p = walk(st.uv);
  const downs = downstrokes(p, base);
  const cuts = [];
  for (let d = 0; d + 1 < downs.length; d++) {
    const a = downs[d].bottom, b = downs[d + 1].top;
    // coming up: the LAST point on the baseline (a flat foot runs along it, a descender's loop crosses it), or,
    // when the join stays above it, its lowest point
    let k = a;
    if (p[a].v < base + ON_LINE) for (let i = b; i > a; i--) if (p[i].v <= base + ON_LINE) { k = i; break; }
    cuts.push({ k, kind: 'baseline', poor: p[a].v - base > REACH ? 'high' : null });
    // across the top: the run may straddle the peak the walk settled on
    let e = b;
    while (e < downs[d + 1].bottom && p[e].v > p[b].v - 0.25) e++;
    const t = topCut(p, a, e, base);
    // a pen that goes back LEFT past the stem before running across has drawn a crossbar on its way
    let back = p[a].u; for (let i = a; i <= (t ?? e); i++) back = Math.min(back, p[i].u);
    cuts.push(t != null && t > k ? { k: t, kind: 'top', poor: null, bar: p[a].u - back > 0.2 } : { k: Math.max(b, k + 1), kind: 'top', poor: 'norun' });
  }
  if (downs.length) {                                  // a crossbar that runs on into the next letter
    const t = topCut(p, 0, downs[0].top, base);
    if (t != null && t > 2) cuts.unshift({ k: t, kind: 'top', poor: null, bar: true });
  }
  const list = [{ k: 0 }, ...cuts.filter((c) => c.k > 0 && c.k < p.length - 1), { k: p.length - 1 }];
  const atoms = [];
  for (let i = 0; i + 1 < list.length; i++) {
    const a = list[i], b = list[i + 1];
    if (b.k <= a.k) continue;
    const pts = p.slice(a.k, b.k + 1);
    const mids = downs.map((d) => (d.top + d.bottom) / 2);
    let nd = mids.filter((m) => m >= a.k && m < b.k).length;
    if (!downs.length && list.length === 2 && st.bb.y1 - st.bb.y0 >= DOWN_MIN) nd = 1;      // a stem drawn upward
    atoms.push({ st, from: p[a.k].s, to: p[b.k].s, pts, nd, startsStroke: a.k === 0, cut: b.kind ? b : null });
  }
  return atoms;
}

function markOf(st, base) {
  const w = st.bb.x1 - st.bb.x0, h = st.bb.y1 - st.bb.y0, mid = (st.bb.y0 + st.bb.y1) / 2 - base;
  if (st.size < 0.3 && mid > 1.1) return 'dot';
  if (h < 0.35 && w >= 0.25 && w > 2 * h && mid > 0.5) return 'bar';
  return null;
}

/* What it costs to read atoms a..b as letter ch. */
function letterCost(ch, f, base) {
  const top = f.v1 - base, low = f.v0 - base;
  if (isCap(ch)) return (f.nd > 4 ? f.nd - 4 : f.nd ? 0 : 0.6) + (top < 1.2 ? 0.8 : 0) + 0.25 * Math.max(0, f.lifts - 3) + 1.5 * Math.max(0, f.gap - 0.15) + 0.3 * Math.max(0, f.w - 1.3);
  let c = Math.min(...DOWNS[ch].map((n) => Math.abs(n - f.nd)));
  if (ASC.includes(ch) ? top < 1.35 : ch !== 't' && top > 1.5) c += 0.8;
  if (DESC.includes(ch) ? low > -0.35 : ch !== 'f' && low < -0.45) c += 0.8;
  const w0 = WIDTH[ch] ?? WIDTH_DEFAULT;
  c += 0.3 * Math.abs(Math.log((f.w + 0.25) / (w0 + 0.25)));
  c += 0.25 * Math.max(0, f.lifts - (FREE_LIFTS[ch] || 0)) + 1.5 * Math.max(0, f.gap - 0.1);
  return c;
}
function cutCost(ch, atom, next) {
  if (!atom.cut) {                                     // a lift: two letters should not sit on top of each other
    const a = atom.box, b = next.box, over = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
    const small = Math.min(a[1] - a[0], b[1] - b[0]);
    return small > 0.1 && over / small > 0.5 ? 0.6 * (over / small) : 0;
  }
  const top = atom.cut.kind === 'top';
  const wrong = !isCap(ch) && top !== (TOP_JOIN.includes(ch) || (CROSSED.includes(ch) && !!atom.cut.bar));
  return (wrong ? 0.9 : 0.1) + (atom.cut.poor ? 0.2 : 0);
}

/* The cheapest reading: ends[j] = the last atom of letter j. `ban` forbids one boundary. */
function read(text, atoms, feat, base, ban = -1) {
  const n = text.length, A = atoms.length;
  if (A < n) return null;
  let prev = new Array(A).fill(Infinity);
  const back = [];
  for (let j = 0; j < n; j++) {
    const cur = new Array(A).fill(Infinity), bk = new Array(A).fill(-1);
    for (let b = j; b <= A - (n - j); b++) {
      if (b === ban && j < n - 1) continue;
      if (j === n - 1 && b !== A - 1) continue;
      for (let a = j === 0 ? 0 : b; a >= (j === 0 ? 0 : j); a--) {
        const before = j === 0 ? 0 : prev[a - 1];
        if (!Number.isFinite(before)) continue;
        const c = before + letterCost(text[j], feat(a, b), base) + (j < n - 1 ? cutCost(text[j], atoms[b], atoms[b + 1]) : 0);
        if (c < cur[b]) { cur[b] = c; bk[b] = a; }
      }
    }
    prev = cur; back.push(bk);
  }
  if (!Number.isFinite(prev[A - 1])) return null;
  const ends = new Array(n);
  for (let j = n - 1, b = A - 1; j >= 0; j--) { ends[j] = b; b = back[j][b] - 1; }
  return { cost: prev[A - 1], ends };
}

/* The pen's direction over `len` x-heights around walked point k. */
function dirAround(p, k, len = 0.08) {
  const w = Math.max(1, Math.round(len / STEP / 2));
  const a = p[Math.max(0, k - w)], b = p[Math.min(p.length - 1, k + w)];
  return a.u === b.u && a.v === b.v ? null : r4(deg(Math.atan2(b.v - a.v, b.u - a.u)));
}

/* One written repetition of `text` → its glyph records. `strokes` are
   hand-score's (uv in x-heights, one point per sample, `index` = the stored stroke). */
export function cutWord(strokes, text, rep = 0) {
  const inOrder = [...strokes].sort((a, b) => a.index - b.index);
  const rest = heightsOf({ strokes: inOrder });
  const base = rest.resting ? rest.bottom : 0;
  const shear = Math.tan(((slantOf({ strokes: inOrder }) || 0) * Math.PI) / 180);
  const up = (u, v) => u - (v - base) * shear;         // the word stood upright
  const wantsMark = [...text].some((ch) => MARKED.includes(ch) || isCap(ch));
  let marks = wantsMark ? inOrder.map((st) => ({ st, kind: markOf(st, base) })).filter((m) => m.kind) : [];
  if (marks.length === inOrder.length) marks = [];
  const main = inOrder.filter((st) => !marks.some((m) => m.st === st));
  const atoms = main.flatMap((st) => atomsOf(st, base));
  for (const at of atoms) {
    const us = at.pts.map((q) => up(q.u, q.v));
    at.box = [Math.min(...us), Math.max(...us)];
    at.v0 = Math.min(...at.pts.map((q) => q.v)); at.v1 = Math.max(...at.pts.map((q) => q.v));
  }
  const memo = new Map();
  const feat = (a, b) => {
    const key = a * 1000 + b;
    let f = memo.get(key);
    if (f) return f;
    const at = atoms[b];
    if (a === b) f = { nd: at.nd, x0: at.box[0], x1: at.box[1], v0: at.v0, v1: at.v1, lifts: 0, gap: 0 };
    else {
      const p = feat(a, b - 1), lift = at.startsStroke;
      f = { nd: p.nd + at.nd, x0: Math.min(p.x0, at.box[0]), x1: Math.max(p.x1, at.box[1]), v0: Math.min(p.v0, at.v0), v1: Math.max(p.v1, at.v1),
        lifts: p.lifts + (lift ? 1 : 0), gap: Math.max(p.gap, lift ? Math.max(at.box[0] - p.x1, p.x0 - at.box[1]) : 0) };
    }
    f.w = f.x1 - f.x0;
    memo.set(key, f);
    return f;
  };
  const best = read(text, atoms, feat, base);
  if (!best) {
    // nothing to cut: the whole word's ink is kept once, on the first letter, and every letter is flagged
    return [...text].map((ch, i) => ({ ch, i, rep, word: text, base: r4(base), left: 0, width: 0, pieces: i ? [] : inOrder.map((st) => ({ stroke: st.index, from: 0, to: st.uv.length - 1 })),
      entry: null, exit: null, flagged: true, why: ['uncut'] }));
  }
  // how much worse the word reads with each boundary forbidden
  const margins = best.ends.slice(0, -1).map((b) => { const alt = read(text, atoms, feat, base, b); return alt ? alt.cost - best.cost : Infinity; });
  const spans = best.ends.map((b, j) => [j ? best.ends[j - 1] + 1 : 0, b]);
  const feats = spans.map(([a, b]) => feat(a, b));
  const why = feats.map((f, j) => {
    const w = new Set();
    if ((j && margins[j - 1] < MARGIN) || (j < margins.length && margins[j] < MARGIN)) w.add('close');
    if (letterCost(text[j], f, base) >= MISFIT) w.add('unlike');
    for (const b of [j ? best.ends[j - 1] : -1, j < text.length - 1 ? best.ends[j] : -1]) if (b >= 0 && atoms[b].cut && atoms[b].cut.poor) w.add(atoms[b].cut.poor);
    const c = (x) => (x.x0 + x.x1) / 2;
    if ((j && c(feats[j - 1]) >= c(f)) || (j + 1 < feats.length && c(feats[j + 1]) <= c(f))) w.add('order');
    return w;
  });
  // dots and crossbars: to the letter that owns one, by where they stand
  const owned = spans.map(() => []);
  for (const m of marks) {
    const mu = up((m.st.bb.x0 + m.st.bb.x1) / 2, (m.st.bb.y0 + m.st.bb.y1) / 2);
    const fits = (ch) => (m.kind === 'dot' ? 'ij'.includes(ch) : 'tf'.includes(ch)) || isCap(ch);
    const dist = feats.map((f, j) => (fits(text[j]) ? Math.max(0, f.x0 - mu, mu - f.x1) + 0.01 * Math.abs((f.x0 + f.x1) / 2 - mu) : Infinity));
    let j = dist.indexOf(Math.min(...dist));
    if (!Number.isFinite(dist[j])) {                   // a mark no letter here owns: the nearest letter, said
      const d = feats.map((f) => Math.abs((f.x0 + f.x1) / 2 - mu)); j = d.indexOf(Math.min(...d)); why[j].add('unlike');
    }
    owned[j].push(m);
    const a = up(m.st.bb.x0, (m.st.bb.y0 + m.st.bb.y1) / 2), b = up(m.st.bb.x1, (m.st.bb.y0 + m.st.bb.y1) / 2);
    if (m.kind === 'bar') feats.forEach((f, k) => { if (k !== j && 'tf'.includes(text[k]) && (f.x0 + f.x1) / 2 > a && (f.x0 + f.x1) / 2 < b) { why[k].add('shared'); why[j].add('shared'); } });
  }
  // the records
  const walks = new Map(main.map((st) => [st, walk(st.uv)]));
  const near = (p, s) => { let k = 0; while (k + 1 < p.length && p[k].s < s) k++; return k; };
  const vec = (kind, st, s) => ({ kind, abs: pointAt(st.uv, s), dir: dirAround(walks.get(st), near(walks.get(st), s), kind === 'baseline' || kind === 'top' ? 0.08 : 0.3) });
  const joint = best.ends.slice(0, -1).map((b) => (atoms[b].cut ? vec(atoms[b].cut.kind, atoms[b].st, atoms[b].to) : null));
  return spans.map(([a, b], j) => {
    const pieces = [];
    for (let k = a; k <= b; k++) {
      const at = atoms[k], last = pieces[pieces.length - 1];
      if (last && last.stroke === at.st.index && !at.startsStroke) last.to = at.to;
      else pieces.push({ stroke: at.st.index, from: at.from, to: at.to });
    }
    for (const m of owned[j]) pieces.push({ stroke: m.st.index, from: 0, to: m.st.uv.length - 1 });
    let x0 = Infinity, x1 = -Infinity;
    for (let k = a; k <= b; k++) for (const q of atoms[k].pts) { if (q.u < x0) x0 = q.u; if (q.u > x1) x1 = q.u; }
    const entry = j === 0 ? vec('start', atoms[a].st, atoms[a].from) : joint[j - 1] || vec('lift', atoms[a].st, atoms[a].from);
    const exit = j === text.length - 1 ? vec('end', atoms[b].st, atoms[b].to) : joint[j] || vec('lift', atoms[b].st, atoms[b].to);
    const rel = (e) => ({ kind: e.kind, at: [r4(e.abs[0] - x0), r4(e.abs[1])], dir: e.dir });
    return { ch: text[j], i: j, rep, word: text, base: r4(base), left: r4(x0), width: r4(x1 - x0), pieces, entry: rel(entry), exit: rel(exit), flagged: why[j].size > 0, why: [...why[j]] };
  });
}

/* ------------------------------------------------------ a stored specimen */

/* A specimen whose text is a word: capture's own words, not "th" or a letter. */
const WORD_SETS = ['word', 'words', 'endings', 'caps'];
const FRAGMENTS = ['Th', 'Wh', 'Ch', 'Sh', 'Ph'];
export function isWordSpecimen(sp) {
  return !!sp && WORD_SETS.includes(sp.set) && /^[A-Za-z][a-z]+$/.test(sp.text || '') && !FRAGMENTS.includes(sp.text);
}
const repsCache = new WeakMap();
/* Its written repetitions, by the scoring's own segmentation. */
export function wordReps(sp) {
  let r = repsCache.get(sp);
  if (!r) {
    r = segment(sp.strokes, { xh: sp.surface.xh, baselines: sp.surface.baselines }, { kind: 'word', text: sp.text, reps: sp.repsAsked }).reps;
    repsCache.set(sp, r);
  }
  return r;
}
/* Every glyph record of a word specimen: the stored ones when this version cut them. */
export function glyphRecords(sp) {
  if (!isWordSpecimen(sp)) return [];
  if (sp.cutVersion === CUT_VERSION && Array.isArray(sp.glyphs)) return sp.glyphs;
  return wordReps(sp).flatMap((rep, k) => cutWord(rep.strokes, sp.text, k));
}
/* A record's ink as a hand-score unit, so every reader works on a glyph as on a letter. */
export function glyphUnit(sp, rec) {
  const rep = wordReps(sp)[rec.rep];
  if (!rep) return null;
  const by = new Map(rep.strokes.map((st) => [st.index, st]));
  const strokes = rec.pieces.map((pc) => {
    const st = by.get(pc.stroke);
    if (!st) return null;
    const uv = pieceUv(st.uv, pc);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
    uv.forEach(([u, v], i) => { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); if (i) len += Math.hypot(u - uv[i - 1][0], v - uv[i - 1][1]); });
    const smp = sp.strokes[pc.stroke].samples, t = (s) => { const i = Math.floor(s), n = Math.min(smp.length - 1, i + 1); return smp[i][2] + (smp[n][2] - smp[i][2]) * (s - i); };
    return { index: pc.stroke, row: rep.row, uv, bb: { x0, y0, x1, y1 }, len, size: Math.max(x1 - x0, y1 - y0), t0: t(pc.from), t1: t(pc.to) };
  });
  return strokes.length && strokes.every(Boolean) ? { row: rep.row, strokes } : null;
}
/* A piece's points: the cut point, the samples inside it, the cut point. */
export function pieceUv(uv, { from, to }) {
  const out = [];
  if (from % 1) out.push(pointAt(uv, from));
  for (let i = Math.ceil(from); i <= Math.floor(to); i++) out.push([uv[i][0], uv[i][1]]);
  if (to % 1) out.push(pointAt(uv, to));
  return out;
}
/* A glyph's unit with `inn` x-heights taken off the start of its first main stroke and `out` off the end of its last
   (pieces are in writing order, marks last). null when that would leave too little to be the letter. */
export function trimJoins(unit, inn, out) {
  if (!inn && !out) return unit;
  const drop = (uv, d) => { let k = 0, L = 0; while (k + 1 < uv.length && L < d) { L += Math.hypot(uv[k + 1][0] - uv[k][0], uv[k + 1][1] - uv[k][1]); k++; } return uv.slice(k); };
  const main = unit.strokes.filter((st) => st.size >= DOWN_MIN);
  if (!main.length) return null;
  const strokes = unit.strokes.map((st) => {
    let uv = st.uv;
    if (st === main[0]) uv = drop(uv, inn);
    if (st === main[main.length - 1]) uv = drop([...uv].reverse(), out).reverse();
    let len = 0;
    for (let i = 1; i < uv.length; i++) len += Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]);
    return { ...st, uv, len };
  });
  const total = (l) => l.reduce((a, st) => a + st.len, 0);
  return strokes.every((st) => st.uv.length > 1) && total(strokes) > 0.5 * total(unit.strokes) ? { ...unit, strokes } : null;
}
/* { glyphs, flagged, words, why: { code: n } } over a list of records. */
export function cutSummary(records) {
  const why = {};
  let flagged = 0;
  for (const r of records) { if (r.flagged) flagged++; for (const w of r.why) why[w] = (why[w] || 0) + 1; }
  return { glyphs: records.length, flagged, share: records.length ? flagged / records.length : null, why };
}
