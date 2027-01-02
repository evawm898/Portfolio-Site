/* hand-context.js — how her letters are left and entered, and the context
   classes that follow from it. Pure: no DOM, no storage. Read
   docs/hand-context-in-words-plan.md.

   NOTHING HERE IS ASSUMED ABOUT A LETTER. The classes a neighbour is counted
   by (hand-coverage.js) are derived from her letters IN WORDS (Eva, Jan 2): the
   clean glyph records of hand-cut.js, never letters written alone, whose ends
   are not the ends she writes between two others.

   WHERE TWO LETTERS MEET IS ONE POINT. The exit of one glyph and the entry of
   the next are the same place and the same direction, so they cannot both be
   read from it: every letter would be "entered" wherever the one before it was
   left. So
     - a letter is LEFT at that point: how high it is above where the word
       rests, and which way the pen is going through it;
     - a letter is ENTERED by its own ink after that point: how high the pen
       climbs before it first turns down, and which way it sets off. An h is
       climbed into to its ascender, an e to the middle of the word, whatever
       stands before them. Which way is read from joins that come up from the
       baseline alone: out of an o every letter is entered level.
   Heights are in the word's own x-height (the record's `size`).

   EACH DIFFERENT NEIGHBOUR COUNTS ONCE: a letter's figure is the middle of its
   figures beside each neighbour, so that forty "the" do not make the h.

   WHERE THE PEN IS LIFTED after a letter more often than not, nothing joins it
   to the next: those letters are a class of their own (`lifted`).

   THE CLASSES. Two letters differ by their heights and by their directions,
   each in units of her own scatter, so neither counts for more than she can
   repeat. Ward's method joins the nearest groups; the number of groups is the
   one with the best silhouette. A group of one joins its nearest. Lowercase
   letters make the classes; a capital, and a letter with too few examples to
   help make them, takes the class it is nearest. */

import { slantOf } from './hand-score.js';

export const END_LEN = 0.3;          // x-heights of a stroke's end (start) its direction is read over
export const REPS_MIN = 3;           // fewer clean examples than this: the letter is placed in a class, and helps to make none
export const LETTERS_MIN = 20;       // fewer lowercase letters measured than this: the table below stands in
export const CLASSES_MIN = 2, CLASSES_MAX = 6;
const TABLE_MIN = 3;                 // the table's own: two classes put f y z with o and b
const TURNED = 0.12;                 // the pen has turned down once it is this far under the highest it has been, in x-heights
const SAG = 0.35;                    // a join across the top may sag this far before it climbs into the letter
const LOW = 0.35;                    // a join at or under this comes up from the baseline (hand-read.js TOP)
const NOISE_H = 0.05, NOISE_DIR = 10; // her scatter is never taken as smaller than this (x-heights, degrees)
const BORDERLINE = 0.1;              // a silhouette under this: the letter sits between two classes

/* Eva's own figures (Dec 25, from the Dec 18 specimens): exit height in
   x-heights, [reps], of letters written alone. t i j x were never in it. Used
   only in a browser that does not hold enough of her words. */
export const HER_EXITS = { h: [0.04, 26], k: [0.03, 25], m: [0.07, 33], n: [0.10, 44], a: [0.13, 44], e: [0.13, 43], s: [0.14, 29], c: [0.19, 43], p: [0.21, 34],
  d: [0.22, 42], u: [0.23, 36], q: [0.23, 25], l: [0.32, 27], z: [0.41, 24], f: [0.44, 31], y: [0.51, 23], g: [0.61, 22], r: [0.71, 50], v: [0.71, 33], w: [0.71, 36], o: [0.77, 36], b: [0.83, 35] };

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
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
/* ------------------------------------------------------- where letters meet */
/* A glyph { rec, sp } → { left, into }: how it is left for the letter after it and entered from the one before, or null on
   a side that has none. left: { lift } | { h, dir }; into: { lift, h, dir }, dir null unless the join came up from the
   baseline. Read off the stored samples by the record's own pieces: nothing is cut or segmented again. */
export function joinsOf({ rec, sp }) {
  const k = rec.size || 1, joined = (e) => e.kind === 'baseline' || e.kind === 'top', up = (e) => (e.at[1] - rec.base) / k;
  let left = null, into = null;
  if (rec.i < rec.word.length - 1) left = joined(rec.exit) ? { h: up(rec.exit), dir: rec.exit.dir } : { lift: true };
  if (rec.i > 0) {
    const pc = rec.pieces[0], smp = sp.strokes[pc.stroke].samples, one = sp.surface.xh * k, from = up(rec.entry);
    const at = (s) => { const i = Math.floor(s), n = Math.min(smp.length - 1, i + 1), f = s - i; return [smp[i][0] + (smp[n][0] - smp[i][0]) * f, smp[i][1] + (smp[n][1] - smp[i][1]) * f]; };
    const o = at(pc.from);
    let p = o, top = from, least = from, peak = from, climbed = false, L = 0, way = null;
    for (let s = Math.floor(pc.from) + 1; s <= Math.ceil(pc.to); s++) {
      const q = at(Math.min(s, pc.to)), h = from + (o[1] - q[1]) / one;
      L += Math.hypot(q[0] - p[0], q[1] - p[1]) / one; p = q;
      if (!way && L >= END_LEN) way = q;
      top = Math.max(top, h); peak = Math.max(peak, h);
      if (!climbed && h < least) peak = least = h;
      climbed = climbed || h > least + TURNED;
      if (climbed ? h < peak - TURNED : h < from - SAG) break;      // it has climbed, and turned; or it went down into the letter
    }
    way = way || p;
    into = { lift: !joined(rec.entry), h: top, dir: joined(rec.entry) && from <= LOW && (way[0] !== o[0] || way[1] !== o[1]) ? deg(Math.atan2(o[1] - way[1], way[0] - o[0])) : null };
  }
  return { left, into };
}
/* Every clean glyph's side, by letter: [{ ch, n, h, dir, lifts, list: [{ h, dir, by }] }], `by` the neighbour. */
function measure(glyphs, side) {
  const by = new Map();
  for (const g of glyphs) {
    if (g.rec.flagged) continue;
    const e = joinsOf(g)[side];
    if (!e) continue;
    if (!by.has(g.rec.ch)) by.set(g.rec.ch, { ch: g.rec.ch, lifts: 0, list: [] });
    const r = by.get(g.rec.ch);
    if (e.lift) r.lifts++;
    if (e.h != null) r.list.push({ h: e.h, dir: e.dir, lift: !!e.lift, by: g.rec.word[g.rec.i + (side === 'left' ? 1 : -1)] });
  }
  return [...by.values()].map((r) => {
    const joined = r.list.filter((e) => !e.lift), list = joined.length ? joined : r.list, near = new Map();      // one the pen always lands on afresh is still climbed into
    for (const e of list) near.set(e.by, [...(near.get(e.by) || []), e]);
    const each = [...near.values()].map((l) => ({ h: median(l.map((e) => e.h)), dir: circMean(l.map((e) => e.dir)) }));
    return { ...r, list, n: list.length, h: median(each.map((e) => e.h)), dir: circMean(each.map((e) => e.dir)) };
  }).sort((a, b) => (a.ch < b.ch ? -1 : 1));
}
const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/* Her scatter from one example of a letter to the next, over every letter: { h, dir }, robust (1.48 × the median deviation). */
export function scatterOf(rows) {
  const hs = rows.flatMap((r) => r.list.map((e) => Math.abs(e.h - r.h))), ds = rows.flatMap((r) => r.list.filter((e) => e.dir != null && r.dir != null).map((e) => turn(e.dir, r.dir)));
  return { h: Math.max(NOISE_H, 1.4826 * (median(hs) || 0)), dir: Math.max(NOISE_DIR, 1.4826 * (median(ds) || 0)) };
}

/* ------------------------------------------------------------- the groups */
/* rows [{ ch, h, dir | null }] → { classes: [{ letters, h, dir }] low to high, tried: [{ k, s }], borderline: [ch] } */
export function groupLetters(rows, noise, least = CLASSES_MIN) {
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
      if (g.length >= least && !tried.has(g.length)) {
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
  const nearest = (r) => { const p = useDir && r.dir != null ? [r.h / noise.h, Math.cos(rad(r.dir)) / ds, Math.sin(rad(r.dir)) / ds] : [r.h / noise.h]; return classes.reduce((a, c, i) => { const x = d(p, centre(c.letters)); return !a || x < a.x ? { i, x } : a; }, null).i; };
  return { classes, tried: [...tried].map(([k, s]) => ({ k, s })).sort((a, b) => a.k - b.k), borderline: [...best.each].filter(([, s]) => s < BORDERLINE).map(([c]) => c).sort(), nearest };
}

const WAY = ['right', 'up and right', 'up', 'up and left', 'left', 'down and left', 'down', 'down and right'];
export const wayText = (dir) => WAY[((Math.round(dir / 45) % 8) + 8) % 8];
export const heightText = (h) => (h <= -0.005 ? `${(-h).toFixed(2)} below` : Math.abs(h).toFixed(2));
const described = (c) => `${heightText(c.h)}${c.dir == null ? '' : ` heading ${wayText(c.dir)}`}`;

export const LIFTED = 'xl';
/* rows → one side's classes. Letters the pen is lifted after more often than not stand apart; those with REPS_MIN examples
   make the classes; the rest take the nearest. */
function sideOf(rows, side, noise, least) {
  const pre = side === 'exit' ? 'x' : 'n', of = new Map(), up = side === 'exit' ? rows.filter((r) => r.lifts > r.n) : [], on = rows.filter((r) => !up.includes(r) && r.h != null);
  const turns = on.some((r) => r.dir != null), make = on.filter((r) => LOWER.includes(r.ch) && r.n >= REPS_MIN && (!turns || r.dir != null)), g = groupLetters(make, noise, least), few = [];
  g.classes.forEach((c, i) => { c.id = `${pre}${i + 1}`; for (const ch of c.letters) of.set(ch, c.id); });
  // where each goes is settled before any is put there: the classes are measured from the letters that made them
  for (const [r, i] of on.filter((x) => !of.has(x.ch)).map((x) => [x, g.nearest(x)])) {
    const c = g.classes[i];
    of.set(r.ch, c.id);
    if (isCap(r.ch)) (c.capitals = c.capitals || []).push(r.ch); else c.letters = [...c.letters, r.ch].sort();
    if (r.n < REPS_MIN) few.push(r.ch);
  }
  for (const c of g.classes) c.text = g.classes.some((o) => o !== c && described(o) === described(c)) ? `${described(c)} (${c.letters.join(' ')})` : described(c);
  if (up.length) {
    for (const r of up) of.set(r.ch, LIFTED);
    g.classes.push({ id: LIFTED, letters: up.filter((r) => !isCap(r.ch)).map((r) => r.ch), capitals: up.filter((r) => isCap(r.ch)).map((r) => r.ch), h: null, dir: null, text: 'no join: the pen is lifted' });
  }
  return { classes: g.classes, of, rows, tried: g.tried, borderline: g.borderline, few, noise };
}

const NO_ENTRY = { classes: [], of: new Map(), rows: [], tried: [], borderline: [], few: [], noise: null };
/* The classes in force, from the glyphs of her words ({ rec, sp }, hand-coverage.js). source 'words': derived from them.
   source 'table': this browser does not hold enough of them, so exits are grouped by the heights she gave and nothing is
   claimed about entries. */
export function contextClasses(glyphs = []) {
  const x = measure(glyphs, 'left'), n = measure(glyphs, 'into');
  const enough = (rows) => rows.filter((r) => LOWER.includes(r.ch) && r.n >= REPS_MIN).length >= LETTERS_MIN;
  const measured = enough(x) && enough(n);
  const exit = measured ? sideOf(x, 'exit', scatterOf(x)) : sideOf(Object.entries(HER_EXITS).map(([ch, [h, k]]) => ({ ch, h, dir: null, n: k, lifts: 0 })), 'exit', { h: NOISE_H, dir: NOISE_DIR }, TABLE_MIN);
  const entry = measured ? sideOf(n, 'entry', scatterOf(n)) : NO_ENTRY;
  const key = [exit, entry].map((s) => [...s.of].sort().map(([c, id]) => c + id).join('')).join('|');
  return { source: measured ? 'words' : 'table', exit, entry, key };
}

/* --------------------------------------------------------------- in words */
/* What the table said of a letter's exit, which is what it was counted by until Jan 2. */
let table = null;
const before = (ch) => { table = table || contextClasses([]).exit; const id = table.of.get(ch); return id ? `counted as left at ${table.classes.find((c) => c.id === id).text}` : 'not classed'; };
/* The letters of an exit class that were not where most of them were: [{ ch, was }]. */
export function movedIn(c) {
  const all = [...c.letters, ...(c.capitals || [])], count = new Map();
  for (const ch of c.letters) count.set(before(ch), (count.get(before(ch)) || 0) + 1);
  const top = [...count].filter(([w]) => w !== 'not classed').sort((a, b) => b[1] - a[1]), lead = top.length ? top[0][0] : null;
  const by = new Map();
  for (const ch of all) if (before(ch) !== lead) by.set(before(ch), [...(by.get(before(ch)) || []), ch]);
  return [...by].map(([was, l]) => ({ was, letters: l }));
}
/* { head, exits: [{ text, letters, note }], entries: [...], notes: [line] } — what the page and tools/hand-words.mjs both print. */
export function classReport(cc) {
  const mine = cc.source === 'words', missing = (s) => [...LOWER].filter((ch) => !s.of.has(ch)), notes = [];
  const side = (s, name) => {
    if (s.borderline.length) notes.push(`${s.borderline.join(' ')}: between two ${name} classes, placed in the nearer.`);
    if (s.few.length) notes.push(`${s.few.join(' ')}: under ${REPS_MIN} clean examples, placed in the nearest ${name} class and not used to make one.`);
    if (s.tried.length > 1) notes.push(`${s.tried.reduce((a, t) => (t.s > a.s ? t : a)).k} ${name} classes separate your letters best (${s.tried.map((t) => `${t.k}: ${t.s.toFixed(2)}`).join(', ')}; 1 is a perfect split).`);
  };
  side(cc.exit, 'exit');
  if (mine) side(cc.entry, 'entry');
  const none = missing(cc.exit), noneIn = mine ? missing(cc.entry) : [];
  if (none.length) notes.push(`${none.join(' ')}: exit not ${mine ? 'seen in a word yet' : 'in the table'}, a class of its own.`);
  if (noneIn.length) notes.push(`${noneIn.join(' ')}: never after another letter yet, so the entry is not known.`);
  return {
    head: mine ? `Derived from your words: ${cc.exit.rows.reduce((a, r) => a + r.n + r.lifts, 0)} places where one letter gives way to the next. A letter is left at the height it joins the next one; it is entered by how high the pen climbs into it before it turns. In x-heights, from where the word rests.`
      : `This browser holds fewer than ${LETTERS_MIN} letters cut from your words, so exits are grouped by the heights you measured in December, without direction, and entries are not classed at all.`,
    exits: cc.exit.classes.map((c) => ({ text: c.text, lifted: c.id === LIFTED, letters: [...c.letters, ...(c.capitals || [])], note: mine ? movedIn(c).map((m) => `${m.letters.join(' ')}: ${m.was} before`).join('; ') || 'none moved' : '' })),
    entries: cc.entry.classes.map((c) => ({ text: c.text, letters: [...c.letters, ...(c.capitals || [])], note: '' })),
    notes,
  };
}
