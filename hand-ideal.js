/* hand-ideal.js — choosing ONE letter Eva wrote as the ideal of its kind. Pure:
   no DOM, no storage. Read docs/hand-ideal-letters-plan.md first.

   A form (hand-choose.js) is a group and its average. This is the step after
   it: every letter in her words can be looked at, the ones that differ most
   first, then the ones most like the one she points at, and the one she takes
   is the target. Beside each it says what else the letter could be read as.

   TWO QUESTIONS, ANSWERED APART.
   · What is it nearest to (`nearestTo`)? The letter against her own other
     letters, and against pairs of them (an a against "ei" and "ci"), from
     words written on other sheets. Size and place on the line count here,
     unlike the shape metric's: an l and an e are told apart by them.
   · Why (`doubtsOf`)? Two things a reader goes by, measured on the ink set
     upright: the RINGS it closes, and the GAP open at its top between two
     peaks. An a with a gap is a u; with a ring before the gap it is an e and
     an i. Her most usual a can still be a doubtful one, so this is never
     judged by how usual the letter is.

   Nothing here changes her ink, and nothing is chosen for her. */

import { resampleStep } from './hand-score.js';
import { standingOf } from './hand-stand.js';
import { evenlySpaced } from './hand-catalogue.js';
import { trimJoins } from './hand-cut.js';
import { glyphId, unitOf, measureVariant, regularise, specEntry, isIdeal, SORT_CAP } from './hand-choose.js';
import { VARIANT_IDS, letterName } from './hand-variants.js';
import { withFoot } from './hand-foot.js';

/* ---------------------------------------------------------- one letter's ink */

const rad = (d) => (d * Math.PI) / 180;
const inkOf = (unit) => unit.strokes.map((st) => st.uv);
/* Most of the half joins taken off: they are the neighbours' doing. */
function bare(g, unit) {
  const { entry, exit, i, word } = g.rec;
  return trimJoins(unit, entry.kind === 'lift' || i === 0 ? 0 : 0.3, exit.kind === 'lift' || i === word.length - 1 ? 0 : 0.25) || unit;
}
/* glyphs of ONE letter → its clean examples, evenly over all she has written: [{ id, g, unit, trim }]. */
export function examplesOf(glyphs, cap = SORT_CAP) {
  const clean = glyphs.filter((g) => !g.rec.flagged).sort((a, b) => a.sp.createdAt - b.sp.createdAt || a.rec.rep - b.rec.rep || a.rec.i - b.rec.i);
  return evenlySpaced(clean, cap).map((g) => { const unit = unitOf(g); return unit && { id: glyphId(g), g, unit, trim: bare(g, unit) }; }).filter(Boolean);
}

/* ------------------------------------------------------------- how far apart */

const STEP = 0.09, WAY = 0.25;                   // x-heights between points; how much the direction of the ink counts
/* A drawing as points, each with its place and the direction of the ink there, about its own middle. */
export function pointsOf(strokes) {
  const P = [];
  for (const uv of strokes) {
    const pts = resampleStep(uv, STEP);
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = 2 * Math.atan2(b[1] - a[1], b[0] - a[0]); P.push([p[0], p[1], WAY * Math.cos(t), WAY * Math.sin(t)]); });
  }
  let x0 = Infinity, x1 = -Infinity;
  for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
  for (const p of P) p[0] -= (x0 + x1) / 2;
  return P;
}
const at = (x) => x.pts || (x.pts = pointsOf(inkOf(x.trim)));
function oneWay(A, B, du, most) {
  let s = 0;
  const limit = most * A.length;
  for (const a of A) {
    let m = Infinity;
    for (const b of B) {
      const x = a[0] - b[0] - du, y = a[1] - b[1];
      let d = x * x + y * y;
      if (d < m) { const p = a[2] - b[2], q = a[3] - b[3]; d += p * p + q * q; if (d < m) m = d; }
    }
    s += Math.sqrt(m);
    if (s > limit) return Infinity;
  }
  return s / A.length;
}
/* How far apart two drawings are, in x-heights: the mean gap from each point to the nearest of the other, both ways.
   `most`: anything further is not worth measuring, and comes back as it. */
export function apart(A, B, most = Infinity) {
  let best = most;
  for (const du of [0, -0.1, 0.1]) {
    const a = oneWay(A, B, du, 2 * best);
    if (a < 2 * best) best = Math.min(best, (a + oneWay(B, A, -du, 2 * best)) / 2);
  }
  return best;
}

/* ---------------------------------------------------------------- the kinds */

export const KINDS = 12;                         // shown at once
/* The kinds a letter comes in: `n` examples as unlike each other as they get, each then moved to the middle of the letters
   nearest to it, so that what is shown stands for several and not for one slip. → [{ x, like }], `like`: how many it stands for. */
export function kindsOf(examples, n = KINDS) {
  if (examples.length <= n) return examples.map((x) => ({ x, like: 1 }));
  const far = examples.map(() => Infinity), near = examples.map(() => 0), heads = [];
  // begin with the one nearest to a spread of the others
  const some = evenlySpaced(examples, 12);
  let next = 0, least = Infinity;
  examples.forEach((x, i) => { const s = some.reduce((a, y) => a + (y === x ? 0 : apart(at(x), at(y))), 0); if (s < least) { least = s; next = i; } });
  while (heads.length < n) {
    heads.push(next);
    examples.forEach((x, i) => { const d = i === next ? 0 : apart(at(x), at(examples[next]), far[i]); if (d < far[i]) { far[i] = d; near[i] = heads.length - 1; } });
    next = far.indexOf(Math.max(...far));
  }
  return heads.map((h, k) => {
    const mine = examples.filter((_, i) => near[i] === k), judge = evenlySpaced(mine, 12);
    let x = examples[h], low = Infinity;
    for (const a of evenlySpaced(mine, 24)) { const s = judge.reduce((t, b) => t + (a === b ? 0 : apart(at(a), at(b))), 0); if (s < low) { low = s; x = a; } }
    return { x, like: mine.length };
  });
}
/* The examples most like one of them, itself first. */
export function likeThis(examples, x, n = KINDS) {
  return examples.map((y) => ({ y, d: y === x ? -1 : apart(at(x), at(y)) })).sort((a, b) => a.d - b.d).slice(0, n).map((r) => r.y);
}

/* ------------------------------------------------ what it could be read as */

const CELL = 0.03, EDGE = 0.35, PEN = 0.05;      // x-heights: the grid's cell, the room round the letter, half the line
/* The rings a drawing closes and the gap open at its top, on the ink set upright by `slant`.
   → { rings: [{ area, u: [from, to], v: [from, to] }] (largest first), gap: { depth, u } }, all in x-heights, u from its left. */
export function ringsAndGap(strokes, slant = 0) {
  const k = Math.tan(rad(slant)), S = strokes.map((uv) => uv.map(([u, v]) => [u - v * k, v]));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const uv of S) for (const [u, v] of uv) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  const w = Math.ceil((x1 - x0 + 2 * EDGE) / CELL) + 1, h = Math.ceil((y1 - y0 + 2 * EDGE) / CELL) + 1, r = PEN / CELL, reach = Math.ceil(r), ink = new Uint8Array(w * h);
  for (const uv of S) for (let i = 0; i < uv.length; i++) {
    const a = uv[Math.max(0, i - 1)], b = uv[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / CELL));
    for (let q = 0; q <= n; q++) {
      const cx = (a[0] + ((b[0] - a[0]) * q) / n - x0 + EDGE) / CELL, cy = (a[1] + ((b[1] - a[1]) * q) / n - y0 + EDGE) / CELL;
      for (let y = Math.round(cy) - reach; y <= Math.round(cy) + reach; y++) for (let x = Math.round(cx) - reach; x <= Math.round(cx) + reach; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) ink[y * w + x] = 1;
    }
  }
  // the paper reached from outside, then every other piece of paper is a ring's inside
  const seen = new Uint8Array(ink), spread = (from) => {
    const q = [from], box = { n: 0, x: [Infinity, -1], y: [Infinity, -1] };
    seen[from] = 1;
    while (q.length) {
      const c = q.pop(), x = c % w, y = (c / w) | 0;
      box.n++; box.x = [Math.min(box.x[0], x), Math.max(box.x[1], x)]; box.y = [Math.min(box.y[0], y), Math.max(box.y[1], y)];
      if (x && !seen[c - 1]) { seen[c - 1] = 1; q.push(c - 1); }
      if (x < w - 1 && !seen[c + 1]) { seen[c + 1] = 1; q.push(c + 1); }
      if (y && !seen[c - w]) { seen[c - w] = 1; q.push(c - w); }
      if (y < h - 1 && !seen[c + w]) { seen[c + w] = 1; q.push(c + w); }
    }
    return box;
  };
  spread(0);
  const rings = [];
  for (let i = 0; i < w * h; i++) if (!seen[i]) { const b = spread(i); rings.push({ area: b.n * CELL * CELL, u: [b.x[0] * CELL - EDGE, (b.x[1] + 1) * CELL - EDGE], v: [b.y[0] * CELL - EDGE + y0, (b.y[1] + 1) * CELL - EDGE + y0] }); }
  // the gap: how far the ink's upper edge drops between two peaks, below the lower of them
  const top = Array.from({ length: w }, (_, x) => { for (let y = h - 1; y >= 0; y--) if (ink[y * w + x]) return y; return -1; });
  const left = [], right = new Array(w);
  let m = -1;
  for (let x = 0; x < w; x++) left.push((m = Math.max(m, top[x])));
  m = -1;
  for (let x = w - 1; x >= 0; x--) right[x] = m = Math.max(m, top[x]);
  let gap = { depth: 0, u: null };
  top.forEach((t, x) => { const d = t < 0 ? 0 : (Math.min(left[x], right[x]) - t) * CELL; if (d > gap.depth) gap = { depth: d, u: x * CELL - EDGE }; });
  return { rings: rings.sort((a, b) => b.area - a.area), gap, width: x1 - x0 };
}

/* x-heights, and square x-heights. Read off sheets of her own letters, Dec 31: under these a reader takes it for the letter. */
export const OPEN = 0.25;                        // a gap this deep at the top reads as open
export const TORN = 0.45;                        // one this deep parts the letter in two, closed bowl or not
export const RING = 0.05;                        // a bowl this large reads as closed
export const LOOP = 0.01;                        // a ring this large reads as a loop: an e needs one, and where none belongs it looks like an e
export const BOWL = 0.12;                        // a ring this large is the bowl itself, whatever stands beside it
const ARE = { closed: 'adgoq', open: 'uy', looped: 'e', plain: 'ic' };
/* Why a letter could be read as another: [{ as, why }], [] when nothing in its rings or its top says so (or the letter is
   not one these can speak about). `as` is what a reader would see. */
export function doubtsOf(ch, x, slant) {
  if (!Object.values(ARE).some((l) => l.includes(ch))) return [];
  const big = (l) => { const k = l.filter((st) => st.size >= 0.3); return (k.length ? k : l).map((st) => st.uv); };      // no dot
  const { gap } = ringsAndGap(big(x.trim.strokes), slant), { rings } = ringsAndGap(big(x.unit.strokes), slant);
  const body = rings.filter((r) => (r.v[0] + r.v[1]) / 2 > 0), ring = body.length ? body[0].area : 0, open = gap.depth > OPEN, parted = open && (ring < BOWL || gap.depth > TORN);      // a tail's loop is under the line
  if (ch === 'a' && parted) return ring >= LOOP ? [{ as: 'ei', why: 'the loop at the start closes by itself, and the top is open after it' }] : [{ as: 'u', why: 'the top is open' }];
  if (ch === 'd' && parted) return [{ as: 'cl', why: 'the bowl is open at the top' }];
  if (ARE.closed.includes(ch) && ring < RING) return [{ as: { a: 'u', d: 'l', g: 'y', o: 'v', q: 'y' }[ch], why: 'the bowl does not close' }];
  if (ch === 'u' && open && ring >= LOOP) return [{ as: 'ei', why: 'it begins with a closed loop' }];
  if (ARE.open.includes(ch) && ring >= RING && !open) return [{ as: ch === 'u' ? 'a' : 'g', why: 'the top is closed' }];
  if (ARE.open.includes(ch) && !open) return [{ as: ch === 'u' ? 'a' : 'g', why: 'the top is nearly closed' }];
  if (ch === 'e' && ring < LOOP) return [{ as: 'i or c', why: 'the loop is shut' }];
  if (ARE.plain.includes(ch) && ring >= LOOP) return [{ as: 'e', why: 'it has a loop' }];
  return [];
}

/* Her own letters to compare with: Map name → [{ sp, pts }], a name being a letter or a pair of neighbours. The same number
   of each, since the nearest of many is nearer than the nearest of few. `letters`: Map letter → glyphs. */
export const REFS = 12, REFS_LEAST = 6;
/* What each lowercase letter is mistaken for in joined writing. Nearness to anything else is chance, and is not said. */
const MISREAD = { a: 'u o d q ei ci', b: 'l h f li le', c: 'e l i r', d: 'a l cl el', e: 'c i l o', f: 'b l t', g: 'y q j', h: 'n b k l li', i: 'e l t r', j: 'y g i', k: 'h', l: 'e t b i h', m: 'n w in rn ni',
  n: 'u m r v h', o: 'a u e v c', p: 'n r y', q: 'g a', r: 'n v s i e', s: 'r j', t: 'l f i', u: 'a v n w ei ii', v: 'u r n w o', w: 'm u v ui', x: 'r', y: 'g j u', z: 'r' };
const mistaken = (ch) => (MISREAD[ch] ? MISREAD[ch].split(' ') : null);      // null: any (the capitals)
const PAIRS = [...new Set(Object.values(MISREAD).flatMap((l) => l.split(' ')).filter((x) => x.length > 1))];
export function referencesOf(letters) {
  const out = new Map(), lower = [...letters].filter(([ch]) => /^[a-zA-Z]$/.test(ch));
  const spreadOut = (l) => { const by = new Map(); for (const g of l) { if (!by.has(g.sp.id)) by.set(g.sp.id, []); by.get(g.sp.id).push(g); } const rows = evenlySpaced([...by.values()], REFS), got = []; for (let k = 0; got.length < REFS && rows.some((r) => r[k]); k++) for (const r of rows) if (r[k] && got.length < REFS) got.push(r[k]); return got; };
  const clean = (l) => l.filter((g) => !g.rec.flagged);
  const ref = (g, more = null) => { const a = unitOf(g), b = more && unitOf(more); return a && (!more || b) ? { sp: g.sp.id, id: glyphId(g), pts: pointsOf([...inkOf(more ? a : bare(g, a)), ...(b ? inkOf(b) : [])]) } : null; };
  for (const [ch, l] of lower) out.set(ch, spreadOut(clean(l)).map((g) => ref(g)).filter(Boolean));
  const next = new Map(lower.flatMap(([, l]) => clean(l)).map((g) => [glyphId(g), g]));
  for (const p of PAIRS) {
    const l = clean(letters.get(p[0]) || []).filter((g) => { const n = next.get(`${g.sp.id}/${g.rec.rep}/${g.rec.i + 1}`); return n && n.rec.ch === p[1]; });
    if (l.length) out.set(p, spreadOut(l).map((g) => ref(g, next.get(`${g.sp.id}/${g.rec.rep}/${g.rec.i + 1}`))).filter(Boolean));
  }
  return out;
}
const NEAR = 3;                                  // the mean of this many nearest
/* …of those from other sheets; null when there are fewer than `least` of them. */
function nearness(x, refs, least = NEAR) {
  const d = [];
  let n = 0;
  for (const r of refs) { if (r.sp === x.g.sp.id) continue; n++; d.push(apart(at(x), r.pts, d.length < NEAR ? Infinity : d[NEAR - 1])); d.sort((a, b) => a - b); d.length = Math.min(d.length, NEAR); }
  return n < least ? null : d.reduce((a, b) => a + b, 0) / NEAR;
}
/* What a letter is nearest to besides itself: { as, ratio }, ratio under 1 when it is nearer to that than to her own others
   of its letter; null when she has not written enough of it on other sheets to say. */
export function nearestTo(ch, x, refs) {
  const own = nearness(x, refs.get(ch) || [], REFS_LEAST), upper = ch !== ch.toLowerCase();
  if (own == null) return null;
  let best = null;
  const among = mistaken(ch);
  for (const [name, l] of refs) {
    if (name.includes(ch) || (among && !among.includes(name)) || (name !== name.toLowerCase()) !== upper || l.length < REFS_LEAST) continue;
    const d = nearness(x, l);
    if (d != null && (!best || d < best.d)) best = { as: name, d };
  }
  return best && { as: best.as, ratio: best.d / own };
}
export const NEARER = 0.9;                       // nearer to another letter by this much: said
/* Everything said about one example: { doubts: [{ as, why, near }], clear, apart }. `apart`: how much further it is from the
   nearest letter it could be mistaken for than from its own kind; the higher, the more distinct. */
export function readingOf(ch, x, slant, refs) {
  const doubts = doubtsOf(ch, x, slant), n = refs && nearestTo(ch, x, refs);
  if (n && n.ratio < NEARER && !doubts.some((d) => d.as === n.as)) doubts.push({ as: n.as, why: `nearer to your ${n.as} than to your other ${ch}’s`, near: true });
  return { doubts, clear: !doubts.length, apart: n ? n.ratio : null };
}

/* ------------------------------------------------------- against the choices */

/* How far apart two of her own examples are, for the nearest quarter of all pairs of them. (At the middle pair, 4 in 10 of
   her clear a's and u's would count as alike, and the warning would mean nothing; here it is 1 or 2 in 10.) */
export function closeApart(examples) {
  const l = evenlySpaced(examples, 12), d = [];
  for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) d.push(apart(at(l[i]), at(l[j])));
  return d.length ? d.sort((a, b) => a - b)[d.length >> 2] : null;
}
/* The letters she has already chosen that this one is nearer to than `close` (closeApart of its own kind): [{ ch, ratio }], nearest first. */
export function chosenAlike(ch, x, picks, close) {
  if (!close) return [];
  return Object.values(picks || {}).filter((p) => p.letter !== ch && (p.letter === p.letter.toLowerCase()) === (ch === ch.toLowerCase()) && (p.ink || p.median))
    .map((p) => ({ ch: p.letter, ratio: apart(at(x), pointsOf(p.ink || p.median)) / close })).filter((r) => r.ratio < 1).sort((a, b) => a.ratio - b.ratio);
}

/* ----------------------------------------------------------------- the pick */

/* One letter as the target: the form's entry, measured on this letter alone, with the letter named and its ink as written
   (its last foot with it: hand-foot.js). */
const r3 = (v) => Math.round(v * 1000) / 1000;
export function idealEntry(ch, x, sys, date, form = 1) {
  const m = measureVariant(ch, [x.trim], sys);
  m.foot = standingOf(inkOf(x.trim), ch).foot;                              // one letter has no median: it is itself, where she wrote it
  m.reg = regularise({ ...m, overlay: { median: inkOf(x.trim) } }, sys);
  return withFoot({ ...specEntry(ch, VARIANT_IDS[form - 1], m, date, 'one'), glyph: x.id, word: x.g.rec.word, at: x.g.rec.i, ink: inkOf(x.trim).map((uv) => uv.map(([u, v]) => [r3(u), r3(v)])) }, x.g, sys);
}
export { isIdeal };
/* Letters picked as a form only, in the chooser's order. */
export const formOnly = (picks, order) => order.filter((ch) => picks && picks[ch] && !isIdeal(picks[ch]));
export const readAsText = (as) => (as.length > 1 && !as.includes(' ') ? `“${as}”` : as.includes(' ') ? as : letterName(as));
