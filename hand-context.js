/* hand-context.js — how her letters are left and entered, and the context
   classes that follow from it. Pure: no DOM, no storage. Read
   docs/hand-context-classes-plan.md.

   NOTHING HERE IS ASSUMED ABOUT A LETTER. The classes a neighbour is counted
   by (hand-coverage.js) are derived from her ISOLATED letters: where the pen
   leaves a letter (height above where the letter sits, in x-heights) and which
   way it is travelling, and the same where it comes in. Isolated, because in a
   word a letter ends where hand-cut.js cut it, which is on the baseline or
   across the top by construction.

   THE LAST CONNECTING STROKE, not the last stroke drawn: a dot or a crossbar
   goes on nowhere, so i j t f x and a capital's bar are read from the stroke
   before it (`connecting`).

   THE CLASSES. Two letters differ by their heights and by their directions,
   each in units of her own rep-to-rep scatter, so neither counts for more than
   she can repeat. Ward's method joins the nearest groups; the number of groups
   is the one with the best silhouette from CLASSES_MIN to CLASSES_MAX. A group
   of one joins its nearest. Lowercase letters make the exit classes; a capital
   takes the class it is nearest. */

import { segment, unitsOf, heightsOf, slantOf } from './hand-score.js';
import { unusable } from './hand-quarantine.js';

export const END_LEN = 0.3;          // x-heights of a stroke's end (start) its direction is read over
export const REPS_MIN = 3;           // fewer written than this: the letter is not measured
export const LETTERS_MIN = 20;       // fewer lowercase letters measured than this: the table below stands in
export const CLASSES_MIN = 3, CLASSES_MAX = 6;
const NOISE_H = 0.05, NOISE_DIR = 10; // her scatter is never taken as smaller than this (x-heights, degrees)
const BORDERLINE = 0.1;              // a silhouette under this: the letter sits between two classes

/* Eva's own figures (Dec 25, from the Dec 18 specimens): exit height in
   x-heights, [reps]. t i j x are left out: theirs were read from the crossbar
   or the dot. Used only in a browser that does not hold her letters. */
export const HER_EXITS = { h: [0.04, 26], k: [0.03, 25], m: [0.07, 33], n: [0.10, 44], a: [0.13, 44], e: [0.13, 43], s: [0.14, 29], c: [0.19, 43], p: [0.21, 34],
  d: [0.22, 42], u: [0.23, 36], q: [0.23, 25], l: [0.32, 27], z: [0.41, 24], f: [0.44, 31], y: [0.51, 23], g: [0.61, 22], r: [0.71, 50], v: [0.71, 33], w: [0.71, 36], o: [0.77, 36], b: [0.83, 35] };
/* What was assumed until Dec 25, to say what moved. */
const ASSUMED = { 'top exit': 'ovwb', 'descender exit': 'gjyp', 'no exit': 'fqrstx', 'baseline exit': 'acdehiklmnuz' };
export const assumedOf = (ch) => Object.keys(ASSUMED).find((k) => ASSUMED[k].includes(ch)) || 'no exit';

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const isLetter = (t) => /^[A-Za-z]$/.test(t || '');
const isCap = (ch) => ch !== ch.toLowerCase();
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/* The direction (degrees, 0 = rightward, 90 = up) of the last `len` of a polyline, and where it ends. */
export function tailDir(pts, len = END_LEN) {
  if (pts.length < 2) return null;
  const end = pts[pts.length - 1];
  let L = 0, k = pts.length - 1;
  while (k > 0 && L < len) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); k--; }
  const a = pts[k];
  if (a[0] === end[0] && a[1] === end[1]) return null;
  return { dir: deg(Math.atan2(end[1] - a[1], end[0] - a[0])), end };
}
export function circMean(ds) {
  const xs = ds.filter((d) => d != null);
  if (!xs.length) return null;
  return deg(Math.atan2(xs.reduce((a, d) => a + Math.sin(rad(d)), 0), xs.reduce((a, d) => a + Math.cos(rad(d)), 0)));
}

/* ------------------------------------------------- the connecting strokes */
const tall = (st) => st.bb.y1 - st.bb.y0, mid = (st) => (st.bb.y0 + st.bb.y1) / 2;
/* A letter's strokes in the order drawn, without the marks a join never runs
   through. i j: everything but the stem that stands above its middle (the dot,
   whatever its shape). t f: everything but the tallest stroke (the crossbar).
   x: the second diagonal, unless it ends low on the right, where a join would
   begin. A capital: a flat bar in its body or above. */
export function connecting(unit, ch) {
  const order = [...unit.strokes].sort((a, b) => a.index - b.index);
  if (order.length < 2) return order;
  let keep = order;
  if ('ijtf'.includes(ch)) {
    const stem = order.reduce((a, b) => (tall(b) > tall(a) ? b : a));
    keep = order.filter((st) => st === stem || ('ij'.includes(ch) && mid(st) <= mid(stem)));
  } else if (ch === 'x') {
    const last = order[order.length - 1], [u, v] = last.uv[last.uv.length - 1];
    const x0 = Math.min(...order.map((s) => s.bb.x0)), x1 = Math.max(...order.map((s) => s.bb.x1)), y0 = Math.min(...order.map((s) => s.bb.y0)), y1 = Math.max(...order.map((s) => s.bb.y1));
    if (!(u > (x0 + x1) / 2 && v < (y0 + y1) / 2)) keep = order.slice(0, -1);
  } else if (isCap(ch)) {
    keep = order.filter((st) => !(tall(st) < 0.35 && st.bb.x1 - st.bb.x0 > 2 * tall(st) && mid(st) > 0.35));
  }
  return keep.length ? keep : order;
}
/* A line of i's or j's as the segmentation cuts it, with every dot put back on its stem. The letters are found by
   horizontal overlap, and in slanted writing a dot stands clear to the right of its own stem: at 20 degrees each i
   came back as two letters, a stem and a dot. Other letters are handed back as they are. */
export function rejoinDots(units, ch) {
  if (ch !== 'i' && ch !== 'j') return units;
  const dot = (u) => u.strokes.every((st) => st.size < 0.45 && st.bb.y0 > 0.75), stems = units.filter((u) => !dot(u)), dots = units.filter(dot);
  if (!stems.length || !dots.length) return units;
  const lean = Math.tan(rad(median(stems.map((u) => slantOf(u)).filter((x) => x != null)) || 0));
  const foot = (sts) => mean(sts.map((st) => (st.bb.x0 + st.bb.x1) / 2 - mid(st) * lean));      // where it stands, set upright
  const out = stems.map((u) => ({ ...u, strokes: [...u.strokes] }));
  for (const d of dots) {
    const near = stems.map((u, i) => ({ i, x: u.row === d.row ? Math.abs(foot(u.strokes) - foot(d.strokes)) : Infinity })).reduce((a, b) => (b.x < a.x ? b : a));
    if (Number.isFinite(near.x)) out[near.i].strokes.push(...d.strokes);
  }
  for (const u of out) u.strokes.sort((a, b) => a.index - b.index);
  return out;
}
/* One written letter → how it is left and entered: { exit: { h, dir }, entry: { h, dir }, marks }. h from where the letter sits. */
export function endsOf(unit, ch) {
  const st = connecting(unit, ch), base = heightsOf(unit).bottom;
  const x = tailDir(st[st.length - 1].uv), e = tailDir([...st[0].uv].reverse());
  return {
    exit: x && { h: x.end[1] - base, dir: x.dir },
    entry: e && { h: e.end[1] - base, dir: ((e.dir + 360) % 360) - 180 },
    marks: unit.strokes.length - st.length,
  };
}

/* ------------------------------------------------------------ her letters */
const endsCache = new WeakMap();
function specimenEnds(sp) {
  let r = endsCache.get(sp);
  if (!r) {
    const drill = { kind: 'letter', text: sp.text, reps: sp.repsAsked };
    r = rejoinDots(unitsOf(segment(sp.strokes, { xh: sp.surface.xh, baselines: sp.surface.baselines }, drill), drill), sp.text).map((u) => ({ ...endsOf(u, sp.text), form: sp.variant || null }));
    endsCache.set(sp, r);
  }
  return r;
}
/* Every letter she wrote alone: Map ch → [ends]. */
export function isolatedEnds(specimens) {
  const out = new Map();
  for (const sp of specimens) if (isLetter(sp.text) && sp.surface && sp.strokes && !unusable(sp)) out.set(sp.text, [...(out.get(sp.text) || []), ...specimenEnds(sp)]);
  return out;
}
/* side 'exit' | 'entry' → [{ ch, h, dir, n, marks, list }], the letters written REPS_MIN times or more. */
export function measureSide(ends, side) {
  return [...ends].map(([ch, all]) => {
    const list = all.filter((e) => e[side]);
    return { ch, n: list.length, h: median(list.map((e) => e[side].h)), dir: circMean(list.map((e) => e[side].dir)), marks: list.filter((e) => e.marks).length, list };
  }).filter((r) => r.n >= REPS_MIN).sort((a, b) => (a.ch < b.ch ? -1 : 1));
}
const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/* Her rep-to-rep scatter over every letter: { h, dir }, robust (1.48 × the median deviation). */
export function scatterOf(rows, side) {
  const hs = rows.flatMap((r) => r.list.map((e) => Math.abs(e[side].h - r.h))), ds = rows.flatMap((r) => r.list.map((e) => turn(e[side].dir, r.dir)));
  return { h: Math.max(NOISE_H, 1.4826 * (median(hs) || 0)), dir: Math.max(NOISE_DIR, 1.4826 * (median(ds) || 0)) };
}

/* ------------------------------------------------------------- the groups */
/* rows [{ ch, h, dir | null }] → { classes: [{ letters, h, dir }] low to high, tried: [{ k, s }], borderline: [ch] } */
export function groupLetters(rows, noise) {
  const useDir = rows.every((r) => r.dir != null), ds = rad(noise.dir);
  const at = new Map(rows.map((r) => [r.ch, useDir ? [r.h / noise.h, Math.cos(rad(r.dir)) / ds, Math.sin(rad(r.dir)) / ds] : [r.h / noise.h]]));
  const d = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  const centre = (g) => at.get(g[0]).map((_, i) => mean(g.map((c) => at.get(c)[i])));
  const cost = (a, b) => ((a.length * b.length) / (a.length + b.length)) * d(centre(a), centre(b)) ** 2;
  const settle = (groups) => {                         // a group of one joins the nearest
    const out = groups.map((g) => [...g]);
    for (let i; out.length > 1 && (i = out.findIndex((g) => g.length === 1)) >= 0;) {
      const [one] = out.splice(i, 1);
      out.reduce((a, b) => (d(centre(b), centre(one)) < d(centre(a), centre(one)) ? b : a)).push(...one);
    }
    return out;
  };
  const sil = (groups) => new Map(groups.flatMap((g) => g.map((c) => {
    const far = (o) => mean(o.filter((x) => x !== c).map((x) => d(at.get(c), at.get(x))));
    const own = far(g), other = Math.min(...groups.filter((o) => o !== g).map(far));
    return [c, own || other ? (other - own) / Math.max(own, other) : 0];
  })));
  let groups = rows.map((r) => [r.ch]), best = null;
  const tried = new Map();
  while (groups.length > 1) {
    if (groups.length <= CLASSES_MAX) {
      const g = settle(groups);
      if (g.length >= CLASSES_MIN && !tried.has(g.length)) {
        const each = sil(g), s = mean([...each.values()]);
        tried.set(g.length, s);
        if (!best || s > best.s) best = { g, s, each };
      }
    }
    let m = null;
    for (let i = 1; i < groups.length; i++) for (let j = 0; j < i; j++) { const c = cost(groups[i], groups[j]); if (!m || c < m.c) m = { c, i, j }; }
    groups[m.j] = [...groups[m.j], ...groups[m.i]]; groups.splice(m.i, 1);
  }
  if (!best) { best = { g: [rows.map((r) => r.ch)], s: null, each: new Map() }; }
  const by = new Map(rows.map((r) => [r.ch, r]));
  const classes = best.g.map((g) => ({ letters: [...g].sort(), h: mean(g.map((c) => by.get(c).h)), dir: useDir ? circMean(g.map((c) => by.get(c).dir)) : null })).sort((a, b) => a.h - b.h);
  const nearest = (r) => { const p = useDir ? [r.h / noise.h, Math.cos(rad(r.dir)) / ds, Math.sin(rad(r.dir)) / ds] : [r.h / noise.h]; return classes.reduce((a, c, i) => { const x = d(p, centre(c.letters)); return !a || x < a.x ? { i, x } : a; }, null).i; };
  return { classes, tried: [...tried].map(([k, s]) => ({ k, s })).sort((a, b) => a.k - b.k), borderline: [...best.each].filter(([, s]) => s < BORDERLINE).map(([c]) => c).sort(), nearest };
}

const WAY = ['right', 'up and right', 'up', 'up and left', 'left', 'down and left', 'down', 'down and right'];
export const wayText = (dir) => WAY[((Math.round(dir / 45) % 8) + 8) % 8];
export const heightText = (h) => (h <= -0.005 ? `${(-h).toFixed(2)} below` : Math.abs(h).toFixed(2));
const described = (c) => `${heightText(c.h)}${c.dir == null ? '' : ` heading ${wayText(c.dir)}`}`;

function sideOf(rows, side, noise) {
  const low = rows.filter((r) => LOWER.includes(r.ch)), g = groupLetters(low, noise), of = new Map(), forms = [];
  const pre = side === 'exit' ? 'x' : 'n';
  g.classes.forEach((c, i) => { c.id = `${pre}${i + 1}`; for (const ch of c.letters) of.set(ch, c.id); });
  if (side === 'exit') for (const r of rows) if (isCap(r.ch)) { const c = g.classes[g.nearest(r)]; of.set(r.ch, c.id); (c.capitals = c.capitals || []).push(r.ch); }
  for (const c of g.classes) c.text = g.classes.some((o) => o !== c && described(o) === described(c)) ? `${described(c)} (${c.letters.join(' ')})` : described(c);
  // a letter whose forms, on their own, would fall in different classes
  for (const r of rows) if (r.list) {
    const by = new Map();
    for (const e of r.list) by.set(e.form, [...(by.get(e.form) || []), e[side]]);
    const ids = new Set([...by.values()].filter((l) => l.length >= REPS_MIN).map((l) => g.classes[g.nearest({ h: median(l.map((e) => e.h)), dir: circMean(l.map((e) => e.dir)) })].id));
    if (ids.size > 1) forms.push(r.ch);
  }
  return { classes: g.classes, of, rows, tried: g.tried, borderline: g.borderline, forms, noise };
}

const NO_ENTRY = { classes: [], of: new Map(), rows: [], tried: [], borderline: [], forms: [], noise: null };
/* The classes in force. source 'letters': derived from her isolated letters. source 'table': this browser does not
   hold enough of them, so exits are grouped by the heights she gave and nothing is claimed about entries. */
export function contextClasses(specimens = []) {
  const ends = isolatedEnds(specimens), x = measureSide(ends, 'exit'), n = measureSide(ends, 'entry');
  const enough = (rows) => rows.filter((r) => LOWER.includes(r.ch)).length >= LETTERS_MIN;
  const measured = enough(x) && enough(n);
  const exit = measured ? sideOf(x, 'exit', scatterOf(x, 'exit')) : sideOf(Object.entries(HER_EXITS).map(([ch, [h, k]]) => ({ ch, h, dir: null, n: k, marks: 0 })), 'exit', { h: NOISE_H, dir: NOISE_DIR });
  const entry = measured ? sideOf(n, 'entry', scatterOf(n, 'entry')) : NO_ENTRY;
  const key = [exit, entry].map((s) => [...s.of].sort().map(([c, id]) => c + id).join('')).join('|');
  return { source: measured ? 'letters' : 'table', exit, entry, key };
}

/* --------------------------------------------------------------- in words */
/* The letters of a class whose old class is not the one most of them had: [{ ch, was }]. All of them when none leads. */
export function movedIn(c) {
  const count = new Map();
  for (const ch of c.letters) count.set(assumedOf(ch), (count.get(assumedOf(ch)) || 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]), lead = top.length === 1 || top[0][1] > top[1][1] ? top[0][0] : null;
  return { lead, moved: c.letters.filter((ch) => assumedOf(ch) !== lead).map((ch) => ({ ch, was: assumedOf(ch) })) };
}
/* { head, exits: [{ text, letters, note }], entries: [...], notes: [line] } — what the page and tools/hand-words.mjs both print. */
export function classReport(cc) {
  const missing = (s) => [...LOWER].filter((ch) => !s.of.has(ch));
  const notes = [];
  const side = (s, name) => {
    if (s.borderline.length) notes.push(`${s.borderline.join(' ')}: between two ${name} classes, placed in the nearer.`);
    if (s.forms.length) notes.push(`${s.forms.join(' ')}: the forms you wrote have different ${name}s; the letter is classed by all of them together.`);
    if (s.tried.length > 1) notes.push(`${s.classes.length} ${name} classes separate your letters best (${s.tried.map((t) => `${t.k}: ${t.s.toFixed(2)}`).join(', ')}; 1 is a perfect split).`);
  };
  side(cc.exit, 'exit');
  if (cc.source === 'letters') side(cc.entry, 'entry');
  const none = missing(cc.exit), noneIn = cc.source === 'letters' ? missing(cc.entry) : [];
  if (none.length) notes.push(`${none.join(' ')}: exit not measured${cc.source === 'table' ? ' (read from a dot or a crossbar in the table)' : ` (under ${REPS_MIN} written alone)`}, a class of its own.`);
  if (noneIn.length) notes.push(`${noneIn.join(' ')}: entry not measured, a class of its own.`);
  const marked = cc.exit.rows.filter((r) => r.marks).map((r) => r.ch);
  if (marked.length) notes.push(`${marked.join(' ')}: a dot or crossbar was drawn apart from the stroke that connects, and is not read.`);
  return {
    head: cc.source === 'letters' ? `Derived from ${cc.exit.rows.reduce((a, r) => a + r.n, 0)} letters you wrote alone, by the height and direction of the last connecting stroke.`
      : `This browser holds fewer than ${LETTERS_MIN} of your letters written alone, so exits are grouped by the heights you measured, without direction, and entries are not classed at all.`,
    exits: cc.exit.classes.map((c) => { const m = movedIn(c); return { text: c.text, letters: [...c.letters, ...(c.capitals || [])], note: m.moved.length ? `${m.lead ? '' : 'a new class: '}${m.moved.map((x) => `${x.ch} was ${x.was}`).join(', ')}` : 'none moved' }; }),
    entries: cc.entry.classes.map((c) => ({ text: c.text, letters: c.letters, note: '' })),
    notes,
  };
}
