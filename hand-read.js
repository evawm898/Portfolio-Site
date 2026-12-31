/* hand-read.js — a page of one word written several times → each written word,
   and each word's letters found along its ink. Pure: no DOM, no storage. Read
   docs/hand-cut-3-plan.md first.

   WHICH INK IS ONE WORD (wordReps). Between two of her words on a line there
   are more than one x-height of clear paper; inside one there is less. The
   scoring engine's own splitter compares gaps with each other, so a hand that
   joins its letters (no gaps inside a word) had two or three words taken for
   one. That reader is pinned by the scores and is not touched: words are split
   here.

   HER OWN CORRECTIONS (`cuts` on a specimen): [{ strokes, at, when }] or
   [{ strokes, out: true, when }]. `strokes` names the written word by the
   stored strokes it is made of; `at` holds, for each letter after the first,
   [stroke, sample] where it begins (sample 0 of a stroke: at a pen lift). `out`
   leaves the written word out altogether (a slip). They are the truth: a
   corrected word is cut there and nowhere else, whatever the version. */

import { segment, slantOf } from './hand-score.js';
import { onGrid, trackOf, align, rough, pathOf, STEP } from './hand-align.js';
import { CROSSED, hasCrossing, placings, anchorsOn } from './hand-cross.js';

/* A specimen whose text is a word: capture's own words, not "th" or a letter. */
const WORD_SETS = ['word', 'words', 'endings', 'caps'];
const FRAGMENTS = ['Th', 'Wh', 'Ch', 'Sh', 'Ph'];
export function isWordSpecimen(sp) {
  return !!sp && WORD_SETS.includes(sp.set) && /^[A-Za-z][a-z]+$/.test(sp.text || '') && !FRAGMENTS.includes(sp.text);
}
const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };

export const WORD_GAP = 1, SURE_GAP = 1.6;     // clear paper, in x-heights: less than the first never parts two words, more than the second always does
const WHOLE = 0.6;                             // between the two: only when both sides are this share of a whole word's width
const MARK = 0.45;                             // a stroke smaller than this is a dot or a touch, not a letter
const repsCache = new WeakMap();
/* The written words of a specimen, in reading order: { row, strokes } (hand-score's strokes, in drawn order). */
export function wordReps(sp) {
  let out = repsCache.get(sp);
  if (out) return out;
  out = [];
  const B = sp.surface.baselines, all = segment(sp.strokes, { xh: sp.surface.xh, baselines: B }, { kind: 'word', text: sp.text, reps: sp.repsAsked || 4 }).reps.flatMap((r) => r.strokes);
  // a dot far under its line belongs to the line below, whose i or j it stands over
  const strokes = all.map((st) => {
    const next = st.row + 1, dv = next < B.length ? (B[next] - B[st.row]) / sp.surface.xh : null;
    if (dv == null || st.size >= MARK || (st.bb.y0 + st.bb.y1) / 2 > -0.7) return st;
    const mu = (st.bb.x0 + st.bb.x1) / 2;
    return all.some((o) => o.row === next && o.size >= MARK && o.bb.x0 < mu && o.bb.x1 > mu)
      ? { ...st, row: next, uv: st.uv.map(([u, v]) => [u, v + dv]), bb: { ...st.bb, y0: st.bb.y0 + dv, y1: st.bb.y1 + dv } } : st;
  });
  const lines = [...new Set(strokes.map((s) => s.row))].sort((a, b) => a - b).map((row) => {
    const mine = strokes.filter((s) => s.row === row), big = mine.filter((s) => s.size >= MARK).sort((a, b) => a.bb.x0 - b.bb.x0), runs = [];
    for (const st of big.length ? big : mine) {
      const g = runs[runs.length - 1], gap = g ? st.bb.x0 - g.x1 : null;
      if (g && gap <= WORD_GAP) { g.strokes.push(st); g.x1 = Math.max(g.x1, st.bb.x1); } else runs.push({ strokes: [st], x0: st.bb.x0, x1: st.bb.x1, gap });
    }
    return { row, runs, small: big.length ? mine.filter((s) => s.size < MARK) : [] };
  });
  const join = (runs, whole) => runs.reduce((a, g) => {
    const p = a[a.length - 1];
    if (p && g.gap <= SURE_GAP && (whole == null || Math.min(p.x1 - p.x0, g.x1 - g.x0) < WHOLE * whole)) { p.strokes.push(...g.strokes); p.x1 = Math.max(p.x1, g.x1); } else a.push({ ...g, strokes: [...g.strokes] });
    return a;
  }, []);
  const whole = middle(lines.flatMap((l) => join(l.runs, null)).map((g) => g.x1 - g.x0));     // a whole word's width, from the gaps no one could doubt
  for (const { row, runs, small } of lines) {
    const words = join(runs, whole);
    for (const st of small) { const c = (st.bb.x0 + st.bb.x1) / 2, d = words.map((g) => Math.max(0, g.x0 - c, c - g.x1)); words[d.indexOf(Math.min(...d))].strokes.push(st); }
    for (const g of words) out.push({ row, strokes: g.strokes.sort((a, b) => a.index - b.index) });
  }
  repsCache.set(sp, out);
  return out;
}
const nameOf = (list) => [...list].sort((a, b) => a - b).join();
/* Her correction of a written word, or null. */
export function correctionOf(sp, rep) {
  const id = nameOf(rep.strokes.map((s) => s.index));
  return (sp.cuts || []).find((c) => nameOf(c.strokes) === id) || null;
}
/* The specimen with one written word's correction set (null takes it away). */
export function withCorrection(sp, rep, c) {
  const strokes = rep.strokes.map((s) => s.index).sort((a, b) => a - b), id = nameOf(strokes), rest = (sp.cuts || []).filter((x) => nameOf(x.strokes) !== id);
  return { ...sp, cuts: c ? [...rest, { strokes, ...c }] : rest };
}

/* ------------------------------------------------------ dots and crossbars */
const MARKED = 'ijtf';                       // letters that own a dot or a crossbar
export const TRIFLE = 0.25;                  // a touch of the pen this small is no stroke of a letter
/* What a stroke would be if it were not part of a letter's body: a dot, a crossbar, or nothing. `loose` also takes the
   ones that only might be. */
function markOf(st, base, loose = false) {
  const w = st.bb.x1 - st.bb.x0, h = st.bb.y1 - st.bb.y0, y = (st.bb.y0 + st.bb.y1) / 2 - base;
  if (st.size < (loose ? 0.45 : 0.3) && y > (loose ? 0.6 : 0.8)) return 'dot';
  if (h < (loose ? 0.6 : 0.35) && w >= 0.25 && w > (loose ? 1.1 : 2) * h && y > (loose ? 0.4 : 0.5)) return 'bar';
  return null;
}
/* A bar that starts at a first capital's own first stroke, with more of the word written after it, is the capital's (the arm
   of an E, the bar of an H, the top of a T), not the crossbar of a t further on. It stays in the body in every word, so the
   capital is one letter whether or not an i or a t comes later. */
const AT_STEM = 0.15;
const ofCapital = (st, inOrder, marks) => st !== inOrder[0] && st.bb.x0 < inOrder[0].bb.x1 + AT_STEM && inOrder.some((x) => x.index > st.index && !marks.some((m) => m.st === x));
/* A letter's (or a word's) strokes → { main, marks: [{ st, kind }] }, in writing order. Something is always main. */
export function bodyOf(strokes, base, text, loose = false) {
  const inOrder = [...strokes].sort((a, b) => a.index - b.index), wants = [...text].some((ch) => MARKED.includes(ch));
  let marks = wants ? inOrder.map((st) => ({ st, kind: markOf(st, base, loose) })).filter((m) => m.kind) : [];
  if (/^[A-Z]./.test(text)) marks = marks.filter((m) => !ofCapital(m.st, inOrder, marks));
  if (marks.length === inOrder.length) marks = [];
  return { main: inOrder.filter((st) => !marks.some((m) => m.st === st)), marks };
}

/* ------------------------------------------------------------ the reading */
/* Where a word rests and how tall its small letters are, from the turning points of its ink. */
export function restOf(strokes) {
  const lows = [], highs = [];
  for (const { uv } of strokes) {
    let lo = uv[0][1], hi = lo, down = true;
    for (const [, v] of uv) {
      if (down) { lo = Math.min(lo, v); if (v > lo + 0.25) { lows.push(lo); down = false; hi = v; } }
      else { hi = Math.max(hi, v); if (v < hi - 0.25) { highs.push(hi); down = true; lo = v; } }
    }
    if (down) lows.push(lo); else highs.push(hi);
  }
  const base = middle(lows) ?? 0, up = highs.filter((h) => h > base + 0.3).sort((a, b) => a - b);
  return { base, scale: up.length ? Math.max(0.35, Math.min(1.7, up[Math.floor(0.3 * up.length)] - base)) : 1 };
}
const TILT = 20;                               // degrees, for a word with no straight stroke to read a slant from
const SIZES = [0.8, 1, 1.25];                  // sizes a word is first tried at, against restOf's

/* The ink of a word ready to be read: { text, main strokes and marks read strictly and loosely, slant, where it rests }.
   `own`: she has said which strokes are no part of the line of writing, and whose they are ([[stroke, letter], …]). */
export function inkOf(strokes, text, own = null) {
  const all = [...strokes].sort((a, b) => a.index - b.index), real = all.filter((st) => st.size >= TRIFLE || (st.bb.y0 + st.bb.y1) / 2 > 0.55);
  const ink = real.length ? real : all, rest = restOf(ink), splits = [];
  if (own) {
    const whose = new Map(own), marks = all.filter((st) => whose.has(st.index)).map((st) => ({ st, kind: 'hers', letter: whose.get(st.index) }));
    if (marks.length < all.length) splits.push({ main: all.filter((st) => !whose.has(st.index)), marks });
  }
  const told = splits.length > 0;
  if (!told) for (const loose of [false, true]) { const s = bodyOf(ink, rest.base, text, loose); if (!splits.some((x) => x.main.length === s.main.length)) splits.push(s); }
  const main = splits[0].main, r = restOf(main);
  return { text, splits, specks: told ? [] : all.filter((st) => !ink.includes(st)), shear: onGrid(Math.tan(((slantOf({ strokes: main }) ?? TILT) * Math.PI) / 180)), base: onGrid(r.base), scale: onGrid(r.scale) };
}
const frame = (main, shear, base, scale) => trackOf(main.map((st) => st.uv.map(([u, v]) => [(u - (v - base) * shear) / scale, (v - base) / scale])));
/* Her own cuts as points of a track: the last point of every letter but the last. */
function fixedOn(I, main, at) {
  return at.map(([stroke, sample]) => {
    const k = main.findIndex((st) => st.index === stroke);
    if (k < 0) return null;
    let i = 0;
    while (i < I.n && (I.at[i][0] < k || (I.at[i][0] === k && I.at[i][1] < sample - 1e-6))) i++;
    return Math.max(0, i - 1);
  });
}
/* The word's own height and size, from where its points sit against the states they were given. */
function refit(r, letters) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  r.spans.forEach(([s, e], j) => {
    const p = letters[j].forms.length ? pathOf(r.I, letters[j].forms, s, e, j === 0, j === letters.length - 1) : null;
    if (p) for (let i = s; i <= e; i++) { const x = p.M.m[3 * p.ks[i - s]], y = r.I.v[i]; n++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
  });
  const d = n * sxx - sx * sx;
  if (n < 10 || !(d > 0)) return null;
  const k = (n * sxy - sx * sy) / d, b = (sy - k * sx) / n;
  return { base: onGrid(r.base + b * r.scale), scale: onGrid(Math.max(0.3, Math.min(1.8, r.scale * Math.max(0.8, Math.min(1.25, k))))) };
}
/* THE JOIN round a cut after point e: from the last turn of the pen before it to the first turn after it (up to down, or
   down to up, by more than TURN), so it is the same join whichever way the letters were read. Never past a lift, nor into
   more than the two letters lo..hi. */
const TURN = 0.18;
export function joinAt(I, e, lo, hi) {
  const go = (d, end) => {
    let max = e, min = e;
    for (let i = e + d; d < 0 ? i >= end : i <= end; i += d) {
      if (I.lift[d < 0 ? i + 1 : i]) return i - d;
      if (I.v[i] > I.v[max]) max = i;
      if (I.v[i] < I.v[min]) min = i;
      if (I.v[i] > I.v[min] + TURN && min !== e && (max === i || I.v[max] - I.v[min] > TURN)) return min;
      if (I.v[i] < I.v[max] - TURN && max !== e && (min === i || I.v[max] - I.v[min] > TURN)) return max;
      // a plain climb or fall: what it started from is no turn
      if (max === i && I.v[i] > I.v[min] + TURN && min === e) min = i;
      if (min === i && I.v[i] < I.v[max] - TURN && max === e) max = i;
    }
    return end;
  };
  return [go(-1, lo + 2), go(1, hi - 2)];
}
export const ON_LINE = 0.05, TOP = 0.35, DIP = 0.015;      // within this of the baseline is on it; a join that stays above this runs across the top; it is cut at a dip this deep
/* The one point of a join v[0..] (heights, evenly spaced) where it is cut: where it comes up through the resting line, or
   its lowest; across the top at its deepest dip, or half way. → { i, kind } */
export function cutPoint(v) {
  let low = 0;
  for (let i = 1; i < v.length; i++) if (v[i] < v[low]) low = i;
  if (v[low] <= ON_LINE) { let i = v.length - 1; while (v[i] > ON_LINE) i--; return { i, kind: 'baseline' }; }
  if (v[low] <= TOP) return { i: low, kind: 'baseline' };
  let best = null;
  const before = [], after = [];
  for (let i = 0, m = -Infinity; i < v.length; i++) before.push(m = Math.max(m, v[i]));
  for (let i = v.length - 1, m = -Infinity; i >= 0; i--) after[i] = m = Math.max(m, v[i]);
  for (let i = 1; i < v.length - 1; i++) { const d = Math.min(before[i], after[i]) - v[i]; if (d >= DIP && (!best || d > best.d)) best = { i, d }; }
  return { i: best ? best.i : v.length >> 1, kind: 'top' };
}
/* Every cut of a reading moved to its join's one point. */
function settle(I, spans, limits = null) {
  const ends = spans.slice(0, -1).map(([s, e], j) => {
    if (I.lift[e + 1]) return e;
    const [a, b] = joinAt(I, e, ...(limits ? limits[j] : [s, spans[j + 1][1]]));
    return b > a ? a + cutPoint(I.v.subarray(a, b + 1)).i : e;
  });
  if (ends.some((e, j) => e - (j ? ends[j - 1] + 1 : 0) < 2 || I.n - 1 - e < 3)) return spans;
  return spans.map(([s, e], j) => [j ? ends[j - 1] + 1 : s, j < ends.length ? ends[j] : e]);
}
/* A WORD WITH AN X (hand-cross.js). The crossing is looked for first, at each size the word may have; the x then holds the
   ink from arm to arm, and the other letters are laid along the rest as ever. → what readWord returns, with `limits`
   (joinAt's lo and hi for every cut, so a join never runs into an arm), or null when no crossing is to be found. */
const SETTLE = 3;                              // readings of the word's size
function readCrossed(ink, models, margins) {
  const letters = [...ink.text].map((ch) => ({ key: ch, forms: CROSSED.includes(ch) ? [] : models.get(ch) || [] }));
  const lay = (way, base, scale) => {
    const I = frame(way.split.main, ink.shear, base, scale), arms = anchorsOn(I, way.split.main, way.arms), mine = arms && letters.map((l, j) => (arms.has(j) ? { ...l, arms: arms.get(j) } : l));
    const r = mine && I.n >= 3 * letters.length ? rough(I, mine) : null;
    return r && { ...r, I, way, base, scale, mine, score: r.cost + 1.5 * way.split.marks.length };
  };
  let best = null;
  for (let k = 0; k < ink.splits.length; k++) for (const s of SIZES) {
    const { main, marks } = ink.splits[k], scale = ink.scale * s;
    for (const w of placings(frame(main, ink.shear, ink.base, scale), main, ink.text, STEP)) {
      const aside = w.aside.map((x) => ({ st: x.st, kind: 'cross', letter: x.letter }));
      const r = lay({ arms: w.arms, k, split: aside.length ? { main: main.filter((st) => !aside.some((x) => x.st === st)), marks: [...marks, ...aside] } : ink.splits[k] }, ink.base, scale);
      if (r && (!best || r.score < best.score)) best = r;
    }
  }
  if (!best) return null;
  for (let t = 0; t < SETTLE; t++) { const f = refit(best, letters), r = f && lay(best.way, f.base, f.scale); if (!r || r.cost >= best.cost) break; best = r; }
  const { I, mine } = best, r = align(I, mine, { near: best.spans, margins }) || align(I, mine, { margins });
  if (!r) return null;
  const limits = r.spans.slice(0, -1).map(([s], j) => [mine[j].arms ? mine[j].arms.hi - 2 : s, mine[j + 1].arms ? mine[j + 1].arms.lo + 2 : r.spans[j + 1][1]]);
  return { ...best, ...r, spans: settle(I, r.spans, limits), limits, split: best.way.split, letters: mine };
}
/* Lay the word's letters along its ink. `models`: Map letter → [form]. `at`: her own cuts. `warm`: { split, base, scale }
   of an earlier reading, to go on from. `cross`: read an x by its crossing (the cutter does; learning does not, so that
   no other letter's shape depends on how an x is read). → null, or { I, spans, costs, cost, margin, base, scale, split, letters, warm }. */
export function readWord(ink, models, { at = null, warm = null, margins = false, cross = false } = {}) {
  if (cross && !at && hasCrossing(ink.text)) { const r = readCrossed(ink, models, margins); if (r) return r; }
  const letters = [...ink.text].map((ch) => ({ key: ch, forms: models.get(ch) || [] }));
  const at2 = (k, base, scale) => { const split = ink.splits[k]; return { I: frame(split.main, ink.shear, base, scale), split, k, base, scale }; };
  const quick = (k, base, scale) => {
    const f = at2(k, base, scale), r = f.I.n < 3 * letters.length ? null : rough(f.I, letters);
    return r && { ...f, ...r, score: r.cost + 1.5 * f.split.marks.length };
  };
  let best = null;
  if (at) {
    // her cuts say which strokes are the word's body: every stroke a letter begins on
    const k = Math.max(0, ink.splits.findIndex((s) => at.every(([st]) => s.main.some((x) => x.index === st))));
    let f = warm || { base: ink.base, scale: ink.scale };
    for (let t = 0; t < (warm ? 1 : 3); t++) {
      const h = at2(k, f.base, f.scale), fixed = fixedOn(h.I, h.split.main, at);
      if (fixed.some((x, i) => x == null || (i && x <= fixed[i - 1]))) return best;
      const r = align(h.I, letters, { fixed });
      if (!r) return best;
      best = { ...h, ...r };
      f = refit(best, letters) || f;
    }
  } else {
    if (warm) best = quick(warm.k, warm.base, warm.scale);
    else for (let k = 0; k < ink.splits.length; k++) for (const s of SIZES) { const r = quick(k, ink.base, ink.scale * s); if (r && (!best || r.score < best.score)) best = r; }
    if (!best) return null;
    for (let t = 0; t < (warm ? 0 : 3); t++) { const f = refit(best, letters), r = f && quick(best.k, f.base, f.scale); if (!r || r.cost >= best.cost) break; best = r; }
    const r = align(best.I, letters, { near: best.spans, margins }) || align(best.I, letters, { margins });
    if (!r) return null;
    best = { ...best, ...r, spans: settle(best.I, r.spans) };
  }
  const f = refit(best, letters) || best;
  return { ...best, letters, warm: { k: best.k, base: f.base, scale: f.scale } };
}
