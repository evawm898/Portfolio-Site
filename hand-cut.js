/* hand-cut.js — cutting a written word into its letters. Pure: no DOM, no
   storage. Read docs/hand-cut-rebuild-plan.md first.

   WHERE A LETTER BEGINS AND ENDS is decided by lining the KNOWN word up with
   the ink (hand-align.js), each letter against the same letter as she writes
   it alone (hand-templates.js). Pen lifts are taken as they are; how slowly the
   pen moves and how hard it turns only lean on the choice.

   WHERE THE CUT GOES. The alignment leaves a short stretch between two letters
   that belongs to neither: the join. The cut is inside it, at one structural
   point, so each glyph carries half the join and two glyphs meet:
     - where the join comes up through her BASELINE (the word's own resting
       line), or at its lowest point when it never gets down there;
     - a join that stays up at the top of the letters (out of an o, say) at the
       lowest point of its run across;
     - a pen lift needs no cut.

   A CUT THAT CANNOT BE RIGHT IS NOT EMITTED. When no reading keeps every letter
   within the widths she makes it, or a finished glyph is wider than that letter
   can be, or the ink is not the word, the whole REPETITION has failed: every
   letter of it gets a record with no ink, no width, and the reason. A
   repetition that was read can still have single letters FLAGGED: another
   reading is nearly as good, the piece does not look like its letter, the join
   beside it holds more than a join, the letters are out of order, or one
   crossbar serves two letters. Flagged and
   failed letters are counted; hand-coverage.js never counts one toward a cell.

   THE INK IS NOT TOUCHED. A glyph is a list of PIECES of the stored strokes,
   { stroke, from, to } in (fractional) sample numbers. Joining the pieces of a
   word's glyphs gives back every sample once; a cut between two samples is a
   point on the straight line between them, shared by both sides.

   A GLYPH RECORD (JSON, stored on the specimen and exported):
     { ch, i, rep, word, base, left, width, body, pieces: [{ stroke, from, to }],
       entry: { kind, at: [u, v], dir }, exit: { … }, flagged, why: [code, …] }
   units are x-heights, v up from the RULED baseline; `at` is measured from the
   glyph's own left edge (`left`, from the surface's left); `base` is where the
   word rests; `dir` is the pen's direction of travel, 0 = rightward, 90 = up.
   `width` is the whole glyph with its half joins, `body` the letter alone, set
   upright: the one to compare with a letter written alone. Both leave dots and
   crossbars out. kind: 'start' / 'end' (of the word), 'lift', 'baseline', 'top'.
   At a cut, the exit of one glyph and the entry of the next are the same point
   and vector. In a failed repetition pieces is [] and left, width, body, entry
   and exit are null. */

import { segment, heightsOf, slantOf } from './hand-score.js';
import { trackOf, align, stretchCost, widthBounds, STEP } from './hand-align.js';

/* Bump when any cut can move: stored glyphs of another version are recut. */
export const CUT_VERSION = 2;

const MARKED = 'ijtf';                       // letters that own a dot or a crossbar
const ON_LINE = 0.05;                        // within this of the baseline is on it
const BODY_MIN = 0.35;                       // a stroke of a letter's body is at least this large
const TOP = 0.35;                            // a join cut above this runs across the top
const REACH = 0.2;                           // the cut is looked for this far into the letters either side …
const DIP_REACH = 0.6, DIP = 0.015;          // … and its foot, or a dip across the top this deep, this far back into the letter before
const CLIMB = 0.6;                           // a letter that ends no higher than this has only climbed out of its foot
const SIZES = [0.75, 1, 1.3];                // sizes a word is first tried at, against letters written alone
export const TRIFLE = 0.25;                  // a touch of the pen this small is no stroke of a letter
export const MARGIN = 0.35;                 // another reading this close: ambiguous
export const UNLIKE = 0.2;                   // a letter costing this much a point does not look like itself …
export const DOUBT = 0.1, OTHER = 1.5;       // … nor does one costing this much when another letter explains the ink this many times better
export const PASSED = 0.42;                  // a join the pen comes down this far in holds a stroke of some letter
export const NOT_THE_WORD = 0.18;            // a word whose letters cost this much a point is not that word
const JOIN_ROOM = 0.9;                       // half joins may add this much to a glyph's width

export const FLAGS = {
  failed: 'the word could not be lined up with its letters',
  close: 'another way of cutting it is nearly as good',
  unlike: 'the piece does not look like its letter',
  passed: 'the join beside it holds a downstroke, so part of a letter was left out',
  unknown: 'this letter has never been written alone, so there is nothing to compare it with',
  order: 'the letters are out of order on the page',
  shared: 'one crossbar or dot serves two letters',
};

const STEMS = 'ltf';                         // told apart by a bar or a hook, not by the body: none is evidence against another
const isCap = (ch) => ch >= 'A' && ch <= 'Z';
const deg = (r) => (r * 180) / Math.PI;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/* The polyline at fractional sample s. */
export function pointAt(uv, s) {
  const i = Math.max(0, Math.min(uv.length - 1, Math.floor(s))), f = s - i;
  if (f <= 0 || i + 1 >= uv.length) return [uv[i][0], uv[i][1]];
  return [uv[i][0] + (uv[i + 1][0] - uv[i][0]) * f, uv[i][1] + (uv[i + 1][1] - uv[i][1]) * f];
}

/* What a stroke would be if it were not part of a letter's body: a dot, a crossbar, or nothing. `loose` also takes the
   ones that only might be. */
function markOf(st, base, loose = false) {
  const w = st.bb.x1 - st.bb.x0, h = st.bb.y1 - st.bb.y0, mid = (st.bb.y0 + st.bb.y1) / 2 - base;
  if (st.size < (loose ? 0.45 : 0.3) && mid > (loose ? 0.95 : 1.1)) return 'dot';
  if (h < (loose ? 0.6 : 0.35) && w >= 0.25 && w > (loose ? 1.1 : 2) * h && mid > (loose ? 0.4 : 0.5)) return 'bar';
  return null;
}
/* A letter's (or a word's) strokes → { main, marks: [{ st, kind }] }, in writing order. Something is always main. */
export function bodyOf(strokes, base, text, loose = false) {
  const inOrder = [...strokes].sort((a, b) => a.index - b.index);
  const wants = [...text].some((ch) => MARKED.includes(ch));
  let marks = wants ? inOrder.map((st) => ({ st, kind: markOf(st, base, loose) })).filter((m) => m.kind) : [];
  if (marks.length === inOrder.length) marks = [];
  return { main: inOrder.filter((st) => !marks.some((m) => m.st === st)), marks };
}

/* The ink between samples s0 and s1 of a stroke, walked finely: the sample numbers and the heights. */
const FINE = 0.02;
function finely(st, s0, s1) {
  const p = [];
  for (let i = Math.floor(s0); i < s1; i++) {
    const a = Math.max(i, s0), b = Math.min(i + 1, s1), A = pointAt(st.uv, a), B = pointAt(st.uv, b), n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / FINE));
    for (let m = 0; m < n; m++) p.push(a + ((b - a) * m) / n);
  }
  p.push(s1);
  return { p, v: p.map((s) => pointAt(st.uv, s)[1]) };
}
/* The deepest dip of a run across the top, or null when it has none. */
function dipOf(st, s0, s1, base) {
  const { p, v } = finely(st, s0, s1);
  let best = null;
  for (let i = 1; i < v.length - 1; i++) {
    if (v[i] >= v[i - 1] || v[i] > v[i + 1] || v[i] - base <= TOP) continue;
    const depth = Math.min(Math.max(...v.slice(0, i)), Math.max(...v.slice(i))) - v[i];
    if (depth >= DIP && (!best || depth > best.depth)) best = { i, depth };
  }
  return best && { st, s: p[best.i], kind: 'top' };
}
/* The structural point of a join: where it comes up through the baseline, or its lowest. */
function structural(st, s0, s1, base) {
  const { p, v } = finely(st, s0, s1), low = v.indexOf(Math.min(...v));
  let k = low;
  if (v[low] <= base + ON_LINE) { for (let i = v.length - 1; i >= 0; i--) if (v[i] <= base + ON_LINE) { k = i; break; } }
  return { st, s: p[k], kind: v[k] - base > TOP ? 'top' : 'baseline' };
}
/* How well any OTHER letter of the same case would explain the same ink: the least cost a point. */
function nearestOther(I, s, e, ch, templates, base, scale) {
  let best = Infinity;
  for (const [k, t] of templates.letters) if (k !== ch && isCap(k) === isCap(ch) && !(STEMS.includes(k) && STEMS.includes(ch))) best = Math.min(best, stretchCost(I, s, e, t.templates, base, scale) / (e - s + 1));
  return best;
}
/* The middle of a word's low turning points: where it rests, however far one tail swings under it. */
function midLow(strokes) {
  const lows = [];
  for (const { uv } of strokes) {
    let hi = uv[0][1], lo = uv[0][1], down = true;
    for (const [, v] of uv) {
      if (down) { lo = Math.min(lo, v); if (v > lo + 0.3) { lows.push(lo); down = false; hi = v; } }
      else { hi = Math.max(hi, v); if (v < hi - 0.3) { down = true; lo = v; } }
    }
    if (down && uv.length > 1) lows.push(lo);
  }
  lows.sort((a, b) => a - b);
  return lows.length ? lows[lows.length >> 1] : null;
}
/* The word's own height and size, from where its letters' tops and bottoms came out against the letters written alone. */
function refit(I, spans, letters, base, scale) {
  const pts = [];
  spans.forEach(([s, e], j) => {
    const T = letters[j].templates; if (!T.length) return;
    let lo = Infinity, hi = -Infinity;
    for (let i = s; i <= e; i++) { lo = Math.min(lo, I.v[i]); hi = Math.max(hi, I.v[i]); }
    const m = (f) => { const a = T.map(f).sort((x, y) => x - y); return a[a.length >> 1]; };
    pts.push([m((t) => Math.min(...t.v)), lo], [m((t) => Math.max(...t.v)), hi]);
  });
  if (pts.length < 2) return { base, scale };
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
  const k = sxx > 0.2 ? Math.max(0.55, Math.min(1.8, sxy / sxx)) : scale;
  return { base: my - k * mx, scale: k };
}

/* One written repetition of `text` → its glyph records. `strokes` are
   hand-score's (uv in x-heights, one point per sample, `index` = the stored
   stroke); `templates` are templatesFrom's. */
export function cutWord(strokes, text, rep, templates) {
  const all = [...strokes].sort((a, b) => a.index - b.index);
  const real = all.filter((st) => st.size >= TRIFLE || (st.bb.y0 + st.bb.y1) / 2 > 0.9), inOrder = real.length ? real : all, specks = all.filter((st) => !inOrder.includes(st));
  const rest = heightsOf({ strokes: inOrder });
  let base = rest.resting ? rest.bottom : 0;
  const whole = [...text].map((ch) => {
    const t = templates.letters.get(ch);
    return t ? { key: ch, templates: t.templates, width: t.width, wide: 'tf'.includes(ch) ? Math.max(t.width, t.wide) : t.width, t } : { key: ch, templates: [], width: null, t: null };
  });
  const shear = Math.tan(((slantOf({ strokes: inOrder }) ?? templates.slant) * Math.PI) / 180);
  const failed = (note) => [...text].map((ch, i) => ({ ch, i, rep, word: text, base: r4(base), left: null, width: null, body: null, pieces: [], entry: null, exit: null, flagged: true, why: ['failed'], note }));

  /* Which strokes are dots and crossbars is itself a reading: the strict one, the loose one, and, after a capital, the
     same with the bars of the capital left in its body. The one the word fits best is kept. */
  const splits = [];
  for (const loose of [false, true]) {
    const s = bodyOf(inOrder, base, text, loose);
    splits.push(s);
    if (isCap(text[0])) { const lead = s.marks.filter((m) => inOrder.indexOf(m.st) < 4).map((m) => m.st); if (lead.length) splits.push({ main: inOrder.filter((st) => s.main.includes(st) || lead.includes(st)), marks: s.marks.filter((m) => !lead.includes(m.st)) }); }
  }
  const seen = new Set();
  let best = null;
  for (const s of splits) {
    const id = s.main.map((st) => st.index).join();
    if (seen.has(id)) continue; seen.add(id);
    const upright = (b) => trackOf(s.main.map((st) => st.uv.map(([u, v]) => [u - (v - b) * shear, v])));
    const I = upright(base);
    if (I.n < 2 * text.length) continue;
    // every t and f has its bar already: none of them is still to run into the letter after
    const barred = s.marks.filter((m) => m.kind === 'bar').length >= [...text].filter((ch) => 'tf'.includes(ch)).length;
    const mine = (l) => (barred ? l.map((x) => ({ ...x, templates: x.templates.filter((t) => !t.bar) })) : l), letters = mine(whole), few = mine(whole).map((l) => ({ ...l, templates: l.templates.slice(0, 2) }));     // few: enough to tell the size by
    let r = null;
    const other = midLow(s.main), bases = other == null || Math.abs(other - base) < 0.08 ? [base] : [base, other];
    for (const b of bases) for (const scale of SIZES) { const t = align(I, few, { base: b, scale, margins: false }); if (t && (!r || t.cost < r.cost)) r = { ...t, base: b, scale }; }
    if (!r) continue;
    for (let k = 0; k < 2; k++) { const f = refit(I, r.spans, letters, r.base, r.scale), t = align(I, few, { ...f, margins: false }); if (!t || t.cost >= r.cost) break; r = { ...t, ...f }; }
    if (!best || r.cost + 0.3 * s.marks.length < best.score) best = { ...r, I, letters, split: s, score: r.cost + 0.3 * s.marks.length };
  }
  if (!best) return failed('no reading keeps every letter within the widths she writes it');
  base = best.base;
  best = { ...best, ...align(best.I, best.letters, { base, scale: best.scale }) };       // now against every template, and with the runners-up
  const { I, letters, scale, spans, margin, split } = best, { main, marks } = split;
  const known = spans.flatMap(([s, e], j) => (letters[j].t ? [[best.costs[j], e - s + 1]] : []));
  if (known.length && known.reduce((a, k) => a + k[0], 0) > NOT_THE_WORD * known.reduce((a, k) => a + k[1], 0)) return failed('the ink does not look like this word');

  // the cut inside each join: a point of the track, or null at a pen lift
  const cuts = spans.slice(0, -1).map(([, e], j) => {
    const s = spans[j + 1][0];
    for (let i = e + 1; i <= s; i++) if (I.lift[i]) return { lift: i };
    let a = e, b = s;
    const far = Math.round(REACH / STEP);
    while (a > spans[j][0] + 1 && e - a < far && !I.lift[a]) a--;
    while (b < spans[j + 1][1] - 1 && b - s < far && !I.lift[b + 1]) b++;
    const c = structural(main[I.at[a][0]], I.at[a][1], I.at[b][1], base);
    if (c.kind !== 'top') {
      // a letter that ends climbing out of its foot (an e): the join began at the foot
      while (I.v[e] < base + CLIMB && a > spans[j][0] + 1 && e - a < DIP_REACH / STEP && !I.lift[a] && I.v[a] > base + ON_LINE && I.v[a - 1] < I.v[a]) a--;
      return structural(main[I.at[a][0]], I.at[a][1], I.at[b][1], base);
    }
    while (a > spans[j][0] + 1 && e - a < DIP_REACH / STEP && !I.lift[a]) a--;
    return dipOf(main[I.at[a][0]], I.at[a][1], I.at[b][1], base) || c;
  });

  const box = spans.map(([s, e]) => { let x0 = Infinity, x1 = -Infinity; for (let i = s; i <= e; i++) { x0 = Math.min(x0, I.u[i]); x1 = Math.max(x1, I.u[i]); } return { x0, x1, w: x1 - x0 }; });
  const after = (c) => { if (c.lift != null) return c.lift; const k = main.indexOf(c.st); let i = 0; while (I.at[i][0] < k || (I.at[i][0] === k && I.at[i][1] < c.s)) i++; return i; };
  const place = (i) => ({ st: main[I.at[i][0]], s: I.at[i][1] });
  // the ink of letter j: its pieces, stroke by stroke, from one cut to the next
  const run = (j) => {
    const a = j === 0 ? 0 : after(cuts[j - 1]), b = (j === text.length - 1 ? I.n : after(cuts[j])) - 1, out = [];
    if (j && cuts[j - 1].lift == null) out.push({ stroke: cuts[j - 1].st.index, from: cuts[j - 1].s, to: cuts[j - 1].s, st: cuts[j - 1].st });
    for (let i = a; i <= b; i++) { const { st, s } = place(i), last = out[out.length - 1]; if (last && last.st === st) last.to = s; else out.push({ stroke: st.index, from: s, to: s, st }); }
    if (j < text.length - 1 && cuts[j].lift == null) { const last = out[out.length - 1]; if (last && last.st === cuts[j].st) last.to = cuts[j].s; else out.push({ stroke: cuts[j].st.index, from: cuts[j].s, to: cuts[j].s, st: cuts[j].st }); }
    return out;
  };
  const runs = spans.map((_, j) => run(j));
  const spread = (ps, f) => { let x0 = Infinity, x1 = -Infinity; for (const pc of ps) for (const q of pieceUv(pc.st.uv, pc)) { const x = f(q); x0 = Math.min(x0, x); x1 = Math.max(x1, x); } return [x0, x1]; };
  const why = spans.map(([s, e], j) => {
    const w = new Set(), t = letters[j].t, per = best.costs[j] / (e - s + 1), c = (x) => (x.x0 + x.x1) / 2;
    if ((j && margin[j - 1] < MARGIN) || (j < margin.length && margin[j] < MARGIN)) w.add('close');
    if (!t) w.add('unknown'); else if (per > UNLIKE || (per > DOUBT && per > OTHER * nearestOther(I, s, e, text[j], templates, base, scale))) w.add('unlike');
    if ((j && best.falls[j - 1] > PASSED) || (j < best.falls.length && best.falls[j] > PASSED)) w.add('passed');
    if ((j && c(box[j - 1]) >= c(box[j])) || (j + 1 < box.length && c(box[j + 1]) <= c(box[j]))) w.add('order');
    return w;
  });
  // most of its letters look like others: this is not the word, or not a reading of it
  if (why.filter((w) => w.has('unlike')).length >= Math.max(2, text.length / 2)) return failed('most of its letters do not look like themselves');
  // a finished glyph wider than its letter can be: the reading is wrong somewhere, so none of it is kept
  for (let j = 0; j < text.length; j++) {
    const [x0, x1] = spread(runs[j], ([u, v]) => u - (v - base) * shear);
    if ((x1 - x0) / scale > widthBounds(letters[j].width, letters[j].wide)[1] + JOIN_ROOM) return failed(`its ${text[j]} came out ${((x1 - x0) / scale).toFixed(1)} x-heights wide`);
  }

  // dots, crossbars and specks: to the letter that owns one, by where they stand
  const up = (u, v) => u - (v - (rest.resting ? rest.bottom : 0)) * shear;
  const owned = spans.map(() => []);
  const nearest = (st, fits) => {
    const mu = up((st.bb.x0 + st.bb.x1) / 2, (st.bb.y0 + st.bb.y1) / 2);
    const d = box.map((f, j) => (fits(text[j]) ? Math.max(0, f.x0 - mu, mu - f.x1) + 0.01 * Math.abs((f.x0 + f.x1) / 2 - mu) : Infinity));
    const j = d.indexOf(Math.min(...d));
    return Number.isFinite(d[j]) ? j : -1;
  };
  for (const m of marks) {
    let j = nearest(m.st, (ch) => (m.kind === 'dot' ? 'ij'.includes(ch) : 'tf'.includes(ch)));
    if (j < 0) j = nearest(m.st, (ch) => MARKED.includes(ch) || isCap(ch));
    owned[j].push(m.st);
    const y = (m.st.bb.y0 + m.st.bb.y1) / 2, a = up(m.st.bb.x0, y), b = up(m.st.bb.x1, y);
    if (m.kind === 'bar') box.forEach((f, k) => { const c = (f.x0 + f.x1) / 2; if (k !== j && 'tf'.includes(text[k]) && c > a && c < b) { why[k].add('shared'); why[j].add('shared'); } });
  }
  for (const st of specks) owned[nearest(st, () => true)].push(st);

  // the records
  const vec = (kind, st, s, len) => {
    const near = (d) => { const p0 = pointAt(st.uv, s); let t = s, p = p0; const end = d < 0 ? 0 : st.uv.length - 1; while (t !== end) { t = d < 0 ? Math.max(0, Math.ceil(t) - 1) : Math.min(end, Math.floor(t) + 1); p = pointAt(st.uv, t); if (Math.hypot(p[0] - p0[0], p[1] - p0[1]) >= len) break; } return p; };
    const p = near(-1), q = near(1);
    return { kind, abs: pointAt(st.uv, s), dir: p[0] === q[0] && p[1] === q[1] ? null : r4(deg(Math.atan2(q[1] - p[1], q[0] - p[0]))) };
  };
  // the width of the letter itself: of a t or an f, its stem, without a bar that ran on from it
  const bodyWidth = (j) => {
    if (!'tf'.includes(text[j])) return box[j].w;
    let best = null;
    for (let i = spans[j][0], a = i; i <= spans[j][1]; i++) if (i === spans[j][1] || I.lift[i + 1]) {
      const v = I.v.slice(a, i + 1), u = I.u.slice(a, i + 1), tall = Math.max(...v) - Math.min(...v);
      if (!best || tall > best.tall) best = { tall, w: Math.max(...u) - Math.min(...u) };
      a = i + 1;
    }
    return best.w;
  };
  const joint = cuts.map((c) => (c.lift != null ? null : vec(c.kind, c.st, c.s, 0.05)));
  return spans.map((_, j) => {
    const ps = runs[j], pieces = ps.map(({ stroke, from, to }) => ({ stroke, from, to }));
    for (const st of owned[j]) pieces.push({ stroke: st.index, from: 0, to: st.uv.length - 1 });
    const [x0, x1] = spread(ps, (q) => q[0]), head = ps[0], tail = ps[ps.length - 1];
    const entry = (j && joint[j - 1]) || vec(j ? 'lift' : 'start', head.st, head.from, 0.3), exit = joint[j] || vec(j < text.length - 1 ? 'lift' : 'end', tail.st, tail.to, 0.3);
    const rel = (e) => ({ kind: e.kind, at: [r4(e.abs[0] - x0), r4(e.abs[1])], dir: e.dir });
    return { ch: text[j], i: j, rep, word: text, base: r4(base), left: r4(x0), width: r4(x1 - x0), body: r4(bodyWidth(j) / scale), pieces, entry: rel(entry), exit: rel(exit), flagged: why[j].size > 0, why: [...why[j]] };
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
/* Were its stored glyphs cut by this version, against these templates? */
export function isCurrentCut(sp, templates = null) {
  return sp.cutVersion === CUT_VERSION && Array.isArray(sp.glyphs) && (!templates || sp.cutTemplates === templates.key);
}
/* Every glyph record of a word specimen: the stored ones while they are current, else cut now. With no templates
   there is nothing to line the word up with, so a stale word has none. */
export function glyphRecords(sp, templates = null) {
  if (!isWordSpecimen(sp)) return [];
  if (isCurrentCut(sp, templates)) return sp.glyphs;
  return templates ? wordReps(sp).flatMap((rep, k) => cutWord(rep.strokes, sp.text, k, templates)) : [];
}
/* The word with its glyphs cut by this version (the ink and everything else as they were). */
export function withCuts(sp, templates) {
  return { ...sp, glyphs: glyphRecords(sp, templates), cutVersion: CUT_VERSION, cutTemplates: templates.key };
}
/* A record's ink as a hand-score unit, so every reader works on a glyph as on a letter. */
export function glyphUnit(sp, rec) {
  const rep = wordReps(sp)[rec.rep];
  if (!rep || !rec.pieces.length) return null;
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
  const main = unit.strokes.filter((st) => st.size >= BODY_MIN);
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
/* Over a list of records: { glyphs, flagged, share, reps, failed (repetitions), why: { code: letters } }. */
export function cutSummary(records) {
  const why = {};
  let flagged = 0, reps = 0, failed = 0;
  for (const r of records) {
    if (r.flagged) flagged++;
    if (r.i === 0) { reps++; if (r.why.includes('failed')) failed++; }
    for (const w of r.why) why[w] = (why[w] || 0) + 1;
  }
  return { glyphs: records.length, flagged, share: records.length ? flagged / records.length : null, reps, failed, why };
}
/* THE TEST OF THE CUT (Eva, Dec 27): each letter cut out of her words beside the same letter written alone. One row a
   letter, { ch, n, flagged, kept, body, spread, low, high, whole, mm, alone, aloneN, ratio }:
     body    the median width of the kept letters without their joins, at the size of the letters written alone
     spread  their standard deviation over their mean; low and high, the extremes
     whole   the median width with the half joins, as written; mm, `body` in millimetres of the ruling it was written on
     alone   the median width written alone; ratio = body / alone. Widths are in x-heights. */
export function cutReport(glyphs, templates) {
  const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const by = new Map();
  for (const { rec, sp } of glyphs) { if (!by.has(rec.ch)) by.set(rec.ch, []); by.get(rec.ch).push({ rec, mm: sp.surface.xh / sp.surface.pxPerMm }); }
  return [...by].sort((a, b) => (a[0] === a[0].toLowerCase() ? 0 : 1) - (b[0] === b[0].toLowerCase() ? 0 : 1) || (a[0] < b[0] ? -1 : 1)).map(([ch, l]) => {
    const kept = l.filter((x) => !x.rec.flagged), w = kept.map((x) => x.rec.body), t = templates && templates.letters.get(ch), mean = w.reduce((a, b) => a + b, 0) / w.length;
    const body = med(w), alone = t ? t.width : null;
    return { ch, n: l.length, flagged: l.length - kept.length, kept: kept.length, body, spread: w.length > 1 && mean > 0 ? Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / (w.length - 1)) / mean : null,
      low: w.length ? Math.min(...w) : null, high: w.length ? Math.max(...w) : null, whole: med(kept.map((x) => x.rec.width)), mm: med(kept.map((x) => x.rec.body * x.mm)), alone, aloneN: t ? t.n : 0, ratio: body != null && alone ? body / alone : null };
  });
}
