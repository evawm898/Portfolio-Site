/* hand-models.js — her letters as she writes them INSIDE WORDS, learned from
   the words themselves. Pure: no DOM, no storage. Read docs/hand-cut-3-plan.md
   first.

   WHY NOT FROM LETTERS WRITTEN ALONE. A letter changes shape between two
   others, so templates made of isolated letters describe other shapes than the
   ones in the ink; and most of the sheets filed as her lowercase a to j hold
   capitals. They failed on nearly every real word (Dec 30).

   HOW. Start from plain letter shapes (hand-skeleton.js). Lay every word's
   letters along its ink (hand-read.js). What each letter covered becomes that
   letter's model; lay them again (PASSES). Splitting a letter into two forms
   of its own was tried: two halves of her words then cut alike less often
   (94 % of cuts in one place, against 97 %), so a letter keeps the forms it
   started with. A word she has cut herself is never re-read: its letters are
   taken as she cut them, and count HERS times.

   A MODEL (one form): K states, each with a mean height and direction and how
   much they vary ({ K, m, iv, lg } — hand-align.js), its usual width and
   length, whether she lifts inside it, how common it is, and n, how many it was
   learned from. */

import { trackOf, part, pathOf } from './hand-align.js';
import { SKELETON } from './hand-skeleton.js';
import { isWordSpecimen, wordReps, correctionOf, inkOf, readWord } from './hand-read.js';

export const MODEL_VERSION = 4;                  // 4: every capital has a starting shape, and keeps the bars drawn from its stem
export const PASSES = 2;                         // the share flagged stops falling after the first reading; the second lets a letter that began badly find itself
export const SAMPLE = 8;                         // written copies of one word that are learned from; the rest are only cut
const HERS = 4;                                  // a letter she cut herself counts for this many
const SMALLEST = 0.04;                           // a form with less than this share is dropped
const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const spreadOf = (a, c) => 1.48 * middle(a.map((x) => Math.abs(x - c)));

/* A model's numbers are whole steps of 1/16384 (1/64 for the weights), so what is kept between visits IS what was learned. */
const FINE = 16384, COARSE = 64;
const settled = (M) => {
  const to = (a, k) => { for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * k) / k; };
  to(M.m, FINE); to(M.lg, FINE); to(M.iv, COARSE);
  for (const k of ['wm', 'ws', 'pc']) M[k] = Math.round(M[k] * FINE) / FINE;
  return M;
};
/* One example as a model: what a letter starts from. */
export function modelOf(T, sv = 0.28, st = 0.5) {
  const K = Math.max(4, Math.min(120, Math.round(0.75 * T.n))), m = new Float64Array(3 * K), iv = new Float64Array(3 * K), lg = new Float64Array(K).fill(Math.log(sv * st * st));
  for (let k = 0; k < K; k++) {
    const i = Math.round((k * (T.n - 1)) / (K - 1));
    m.set([T.v[i], T.tx[i], T.ty[i]], 3 * k); iv.set([1 / sv ** 2, 1 / st ** 2, 1 / st ** 2], 3 * k);
  }
  return settled({ K, m, iv, lg, wm: Math.max(...T.u) - Math.min(...T.u), ws: 0.35, lm: T.n, lifts: T.lift.some(Boolean), pc: 0, n: 0 });
}
export function startingModels() {
  return new Map(Object.entries(SKELETON).map(([ch, forms]) => [ch, forms.map((f) => modelOf(trackOf(f)))]));
}
/* A form from the letters that were read as it: [{ g, p }], g = { I, s, e, w, weight }, p its path. */
function formFrom(M, list, all) {
  const { K } = M, a = new Float64Array(7 * K), m = new Float64Array(3 * K), iv = new Float64Array(3 * K), lg = new Float64Array(K), PRIOR = 3;
  let weight = 0, lifted = 0;
  for (const { g, p } of list) {
    weight += g.weight;
    let up = false;
    for (let i = 0; i < p.ks.length; i++) {
      const q = 7 * p.ks[i], v = g.I.v[g.s + i], x = g.I.tx[g.s + i], y = g.I.ty[g.s + i], w = g.weight;
      a[q] += w; a[q + 1] += w * v; a[q + 2] += w * x; a[q + 3] += w * y; a[q + 4] += w * v * v; a[q + 5] += w * x * x; a[q + 6] += w * y * y;
      if (i && g.I.lift[g.s + i]) up = true;
    }
    if (up) lifted += g.weight;
  }
  for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) {
    const q = 7 * k, n = a[q], old = M.m[3 * k + c], s0 = c ? 0.35 : 0.2, mu = (a[q + 1 + c] + PRIOR * old) / (n + PRIOR);
    const ss = a[q + 4 + c] - 2 * mu * a[q + 1 + c] + n * mu * mu + PRIOR * (old - mu) ** 2, s2 = Math.max((c ? 0.18 : 0.1) ** 2, (ss + PRIOR * s0 * s0) / (n + PRIOR));
    m[3 * k + c] = mu; iv[3 * k + c] = 1 / s2; lg[k] += 0.5 * Math.log(s2);
  }
  const ws = list.map((x) => x.g.w), wm = middle(ws);
  return settled({ K, m, iv, lg, wm, ws: Math.max(0.14, spreadOf(ws, wm)), lm: middle(list.map((x) => x.g.e - x.g.s + 1)), lifts: lifted > 0.3 * weight, pc: -0.5 * Math.log(Math.max(0.02, weight / all)), n: list.length });
}
const pathFor = (g, forms) => pathOf(g.I, forms, g.s, g.e, g.first, g.last);
const total = (l) => l.reduce((a, g) => a + g.weight, 0);
/* What the readings teach: `read` is [{ text, r, hers }]. Letters nobody has read yet keep what they had. */
export function learn(read, models) {
  const by = new Map();
  for (const { text, r, hers } of read) r.spans.forEach(([s, e], j) => {
    let a = Infinity, b = -Infinity;
    for (let i = s; i <= e; i++) { a = Math.min(a, r.I.u[i]); b = Math.max(b, r.I.u[i]); }
    if (!by.has(text[j])) by.set(text[j], []);
    by.get(text[j]).push({ I: r.I, s, e, w: b - a, per: r.costs[j] / (e - s + 1), first: j === 0, last: j === text.length - 1, weight: hers ? HERS : 1 });
  });
  const next = new Map(models);
  for (const [ch, all] of by) {
    let had = models.get(ch);
    if (!had || !had.length) { if (all.length < 4) continue; had = [modelOf(part(all[0].I, all[0].s, all[0].e))]; }
    // the odd ones out teach nothing, unless she cut them herself
    const c = middle(all.map((g) => g.per)), sd = spreadOf(all.map((g) => g.per), c), good = all.filter((g) => g.weight > 1 || g.per <= c + 2.5 * sd + 0.02), got = had.map(() => []);
    for (const g of good) { const p = pathFor(g, had); if (p) got[had.indexOf(p.M)].push({ g, p }); }
    const out = [];
    had.forEach((M, i) => {
      if (total(got[i].map((x) => x.g)) >= Math.max(good.length < 8 ? 1 : 3, SMALLEST * total(good))) out.push(formFrom(M, got[i], total(good)));
      else if (had.length === 1) out.push(M);
    });
    if (out.length) next.set(ch, out);
  }
  return next;
}

/* Every written word of the word specimens: { sp, rep, k, text, ink, mine (her correction), fix (its cuts), out }. */
export function writtenWords(specimens) {
  return specimens.filter(isWordSpecimen).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).flatMap((sp) => wordReps(sp).map((rep, k) => {
    const c = correctionOf(sp, rep);
    const mine = c && c.at && c.at.length === sp.text.length - 1 ? c : null;
    return { sp, rep, k, text: sp.text, ink: inkOf(rep.strokes, sp.text, mine && mine.own), mine, fix: mine && mine.at, out: !!(c && c.out) };
  }));
}
/* What the models depend on: the words, and her corrections of them. Two libraries with one basis learn one thing. */
export function basisOf(specimens) {
  const letters = {};
  let hash = 2166136261, words = 0;
  const add = (s) => { for (let i = 0; i < s.length; i++) hash = Math.imul(hash ^ s.charCodeAt(i), 16777619); };
  for (const sp of specimens.filter(isWordSpecimen)) {
    const n = wordReps(sp).length;
    words += n;
    for (const ch of sp.text) letters[ch] = (letters[ch] || 0) + n;
    for (const c of sp.cuts || []) add(JSON.stringify([sp.id, c.strokes, c.at || null, c.own || null, !!c.out]));
  }
  return { version: MODEL_VERSION, words, letters, corrections: (hash >>> 0).toString(16) };
}
export const GROWN = 1.5;                        // a letter written this many times as often as when it was learned is learned again
/* Are models learned on `was` still good for `now`? Not after a correction, nor once a letter has grown. `whole`: only when
   they were learned from every word there is. */
export function stillGood(was, now, whole = false) {
  if (!was || was.version !== now.version || was.corrections !== now.corrections) return false;
  if (whole) return was.words === now.words && Object.entries(now.letters).every(([ch, n]) => n === was.letters[ch]);
  return Object.entries(now.letters).every(([ch, n]) => n < GROWN * (was.letters[ch] || 0) || n < 4);
}

/* Learn from every word there is. `each(done, of)` may be async; `after(pass, models, read)` sees every pass.
   → { version, key, basis, letters: Map letter → [form] }. */
export async function learnModels(specimens, { each = null, after = null } = {}) {
  const words = writtenWords(specimens).filter((w) => !w.out), seen = new Map();
  const from = words.filter((w) => { const n = seen.get(w.text) || 0; if (!w.fix) seen.set(w.text, n + 1); return w.fix || n < SAMPLE; });
  let letters = startingModels();
  for (let pass = 0; pass < PASSES && from.length; pass++) {
    const read = [];
    for (let i = 0; i < from.length; i++) {
      const w = from[i];
      if (each && i % 10 === 0) await each(pass * from.length + i, PASSES * from.length);
      const r = readWord(w.ink, letters, { at: w.fix, warm: w.warm });
      if (!r) { w.warm = null; continue; }
      w.warm = r.warm;
      read.push({ text: w.text, r, hers: !!w.fix, w });
    }
    letters = learn(read, letters);
    if (after) await after(pass, letters, read);
  }
  const m = { version: MODEL_VERSION, basis: basisOf(specimens), letters };
  return { ...m, key: keyOf(m) };
}
function keyOf(m) {
  let hash = 2166136261;
  for (const [, forms] of m.letters) for (const f of forms) for (let i = 0; i < f.m.length; i++) hash = Math.imul(hash ^ Math.round(f.m[i] * 1e3), 16777619);
  return `m${m.version}-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}
/* Models as JSON and back: kept between visits, so a word is cut at once and nothing is learned twice. */
const whole = (a, k) => Array.from(a, (x) => Math.round(x * k)), back = (a, k) => Float64Array.from(a, (x) => x / k);
export function packModels(m) {
  return { version: m.version, key: m.key, basis: m.basis, letters: Object.fromEntries([...m.letters].map(([ch, forms]) => [ch, forms.map((f) => ({ ...f, m: whole(f.m, FINE), iv: whole(f.iv, COARSE), lg: whole(f.lg, FINE) }))])) };
}
export function unpackModels(p) {
  if (!p || p.version !== MODEL_VERSION || !p.letters) return null;
  return { version: p.version, key: p.key, basis: p.basis, letters: new Map(Object.entries(p.letters).map(([ch, forms]) => [ch, forms.map((f) => ({ ...f, m: back(f.m, FINE), iv: back(f.iv, COARSE), lg: back(f.lg, FINE) }))])) };
}
