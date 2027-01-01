/* hand-page.js — /hand#/page: a sentence over several lines, read for the PAGE
   and never for the letters. Pure: no DOM, no storage. Read
   docs/hand-page-plan.md first.

   Three readings, and no others:
     drift   how far each word's baseline stands from the line it was meant for
     pitch   how far apart successive baselines are, and the closest they come
     space   the gaps between words along a line, and how much they vary
   Nothing here scores a letter, and nothing here is compared with her own past.

   THE TARGET IS GEOMETRY (Eva, Jan 1). From the top of her ascenders to the
   bottom of her descenders is EXTENT x-heights. Two baselines that close
   together put the lower line's ascenders on the upper line's descenders, so a
   line FAILS where any word of it stands EXTENT or less under a word above it.
   That is a fact about the page, not a percentile: it never moves with how she
   has been writing.

   THE UNIT is the x-height the page is ruled for (settings, 4 mm), in all three
   stages, the unruled one too. EXTENT, PITCH and every reading are in it.

   THE PAGE IS READ THE SAME WAY IN EVERY STAGE, without looking at the rules:
   lines are found by the pen returning to the left, words by matching the gaps
   to the sentence she was given. The rules are used for one thing only: in the
   ruled stages they are the intended line. */

import { once } from './hand-samples.js';
import { resampleStep, slantOf } from './hand-score.js';
import { RULE } from './hand-ink.js';
import { weekOf, chartFrame } from './hand-progress.js';

export const EXTENT = 3.9;           // her ascenders and descenders together (Eva, Jan 1)
export const PITCH = 4;              // the ruled field: baseline to baseline
export const ROOM = PITCH - EXTENT;  // what is left between two lines at that pitch
/* How a page is read. Move it when a reading changes: stored pages keep their ink and are read again. */
export const PAGE_READING = 1;
export const STAGES = [
  { n: 1, rules: 'ruled', name: 'ruled', ask: 'copy it line for line, on the lines' },
  { n: 2, rules: 'faded', name: 'faded', ask: 'the same again, on faint lines' },
  { n: 3, rules: 'none', name: 'no lines', ask: 'the same again, with no lines' },
];
export const stageOf = (n) => STAGES[n - 1] || null;

/* ------------------------------------------------------------ the sentence */
export const SENTENCES = [
  'The early ferry left the quay before the fog had lifted off the bay and nobody on the deck could see the lighthouse until they had nearly passed it',
  'My neighbour keeps bees behind the garage and gives away half of the honey every July because her family is tired of finding it in everything they eat',
  'Nobody told the painter that the yellow had already dried by the time the light changed so he packed up his brushes and finished the sky from memory',
  'If the kettle is still warm you could put two cups by the window and look for the good biscuits while I find out why the front door will not close',
  'The path along the river floods by February and dries out long before the lambs are born which gives us about six weeks to fix the broken bridge',
  'We packed the glasses in old newspaper and carried them by hand but only the big blue jug broke on the way and nobody had really liked it anyway',
  'She types quickly but always prefers to plan the day by hand in a small grey notebook that she keeps in the pocket of whichever coat is nearest',
  'The bakery on the corner sells out of rye bread by eight and closes early on Fridays so we buy two loaves on Thursday and freeze the better one',
  'My grandfather fixed clocks for a living and never once arrived anywhere on time himself although he always blamed the traffic and not his watch',
  'Keep the plant by the kitchen window and only water it lightly when the leaves begin to drop because it forgives a dry week but never a wet one',
  'The old map shows a footpath over the hill that nobody in the village remembers walking and we have promised ourselves to look for it this spring',
  'It rained all through the holiday so we played cards by the fire and finally read the long books that everybody buys and hardly anybody finishes',
];
/* About how wide each letter is written, in x-heights, before her own scale is found. */
const WIDTH = { i: 0.3, l: 0.3, j: 0.4, t: 0.5, f: 0.5, r: 0.5, s: 0.5, m: 1, w: 1, I: 0.35 };
const LETTER_GAP = 0.25, WORD_SPACE = 0.9;
const letterWidth = (ch) => WIDTH[ch] || (ch >= 'A' && ch <= 'Z' ? 0.9 : 0.65);
const wordWidth = (w) => [...w].reduce((s, ch) => s + letterWidth(ch), 0) + LETTER_GAP * (w.length - 1);

/* The sentence broken into lines no wider than `width` x-heights, as evenly as that many lines allow. */
export function breakLines(text, width) {
  const words = text.split(' '), n = words.length, room = Math.max(4, width - 1.5);
  const wide = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += wordWidth(words[i]) + (i > a ? WORD_SPACE : 0); return s; };
  const best = Array.from({ length: n + 1 }, () => [Infinity, Infinity, 0]);      // [lines, raggedness, from]
  best[0] = [0, 0, 0];
  for (let b = 1; b <= n; b++) for (let a = b - 1; a >= 0; a--) {
    const w = wide(a, b);
    if (w > room && b - a > 1) break;
    const lines = best[a][0] + 1, rag = best[a][1] + Math.max(0, room - w) ** 2;
    if (lines < best[b][0] || (lines === best[b][0] && rag < best[b][1])) best[b] = [lines, rag, a];
  }
  const out = [];
  for (let b = n; b > 0; b = best[b][2]) out.unshift(words.slice(best[b][2], b).join(' '));
  return out;
}
export const MIN_LINES = 3;
/* The sentence for the k-th session: the next in turn that fills three lines or more and fits the rows there are; with no
   such one, the next in turn, as many lines of it as fit. */
export function chooseSentence(k, width, rows) {
  const turn = SENTENCES.map((_, i) => (k + i) % SENTENCES.length);
  const fits = turn.find((i) => { const n = breakLines(SENTENCES[i], width).length; return n >= MIN_LINES && n <= rows; });
  return fits ?? turn[0];
}
export function linesFor(textId, width, rows = Infinity) {
  return breakLines(SENTENCES[textId] || SENTENCES[0], width).slice(0, Math.max(MIN_LINES, rows));
}

/* The field: baselines PITCH x-heights apart, room for an ascender over the first and a descender under the last. */
export function pageRows(heightPx, xh) {
  const out = [];
  for (let b = (RULE.top + RULE.asc + 1) * xh; b + (EXTENT - 2.5) * xh <= heightPx; b += PITCH * xh) out.push(b);
  return out;
}
/* How many lines can be both asked for and written in `heightPx`, when each line asked for takes `perLine` px of it. */
export function rowsWithWords(heightPx, xh, perLine) {
  let n = 0;
  while (n < 12 && pageRows(heightPx - perLine * (n + 1), xh).length > n) n++;
  return n;
}
export const FADED = 0.3;            // how strongly the rules are drawn in stage 2

/* ------------------------------------------------------------- a session */
/* One session is the three stages in a row. It is over when the third is written, or after half an hour without a
   stroke: the next one begins at the ruled page again, never where the last one stopped. */
export const SESSION_MS = 30 * 60 * 1000;
export const isLive = (s, now) => !!s && s.stage >= 1 && s.stage <= STAGES.length && now - s.lastAt >= 0 && now - s.lastAt < SESSION_MS;

/* ------------------------------------------------------- reading the page */
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/* Strokes in x-heights, v up, in the order they were written. */
function prepare(strokes, xh) {
  return strokes.map((st, index) => {
    const s = once(st.samples || []);
    if (!s.length) return null;
    const uv = s.map((q) => [q[0] / xh, -q[1] / xh]), us = uv.map((p) => p[0]), vs = uv.map((p) => p[1]);
    const lo = (l) => l.reduce((m, x) => Math.min(m, x), Infinity), hi = (l) => l.reduce((m, x) => Math.max(m, x), -Infinity);
    const bb = { x0: lo(us), x1: hi(us), y0: lo(vs), y1: hi(vs) };
    return { index, uv, bb, size: Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0), mid: (bb.y0 + bb.y1) / 2, t0: s[0][2] };
  }).filter(Boolean).sort((a, b) => a.t0 - b.t0);
}

/* LINES. A new one starts when the pen comes back to the left and lower down, or simply well lower down. Everything else
   belongs to the line it stands on, so a dot or a bar put in later goes to the line it was put in on. */
const DROP = 1.5, FAR_DROP = 2.5;
function findLines(S) {
  const left = Math.min(...S.map((s) => s.bb.x0)), wide = Math.max(...S.map((s) => s.bb.x1)) - left, lines = [];
  const level = (l, x) => { const near = l.strokes.filter((s) => Math.abs((s.bb.x0 + s.bb.x1) / 2 - x) < 8); return median((near.length ? near : l.strokes).map((s) => s.mid)); };
  for (const s of S) {
    const cur = lines[lines.length - 1], x = (s.bb.x0 + s.bb.x1) / 2, fall = cur ? level(cur, x) - s.mid : Infinity;
    const back = cur && s.bb.x0 < cur.x1 - 1.5 && s.bb.x0 < left + 0.35 * wide;
    let to = cur;
    if (!cur || fall > FAR_DROP || (fall > DROP && back)) lines.push(to = { strokes: [], x0: Infinity, x1: -Infinity });
    else if (Math.abs(fall) > DROP) to = lines.reduce((a, b) => (Math.abs(level(b, x) - s.mid) < Math.abs(level(a, x) - s.mid) ? b : a));
    to.strokes.push(s); to.x0 = Math.min(to.x0, s.bb.x0); to.x1 = Math.max(to.x1, s.bb.x1);
  }
  return lines;
}
export function countLines(strokes, xh) { const S = prepare(strokes, xh); return S.length ? findLines(S).length : 0; }

/* Where the pen turned up again, or stopped, at the bottom of a move: [[u, v], …]. A bar or a dot has none. */
function lowPoints(s) {
  if (s.bb.y1 - s.bb.y0 < 0.25) return [];
  const p = resampleStep(s.uv, 0.04), out = [], PROM = 0.12;
  let low = p[0], high = p[0][1], down = true;      // a stroke that starts by rising started at a low
  for (const q of p) {
    if (down) { if (q[1] < low[1]) low = q; else if (q[1] > low[1] + PROM) { out.push(low); down = false; high = q[1]; } } else if (q[1] > high) high = q[1]; else if (q[1] < high - PROM) { down = true; low = q; }
  }
  if (down && p.length > 1) out.push(low);
  return out;
}
/* The densest 0.25 of a list of heights, its median; nearest `want` of equals. */
function thickest(vs, want) {
  const s = [...vs].sort((a, b) => a - b);
  let best = null;
  for (let i = 0; i < s.length; i++) {
    const g = s.filter((v) => v >= s[i] && v <= s[i] + 0.25), m = median(g);
    if (!best || g.length > best.n || (g.length === best.n && Math.abs(m - want) < Math.abs(best.m - want))) best = { n: g.length, m };
  }
  return best ? best.m : null;
}
/* A straight line through where the writing rests: the one most low points agree with. A descender's are another line lower
   down with fewer on it. It is only where to look; the words are read for themselves. */
function restingLine(low) {
  const flat = { a: thickest(low.map((p) => p[1]), Math.max(...low.map((p) => p[1]))) ?? 0, b: 0 };
  let best = flat, most = low.filter((p) => Math.abs(p[1] - flat.a) < 0.25).length;
  for (let i = 0; i < low.length; i++) for (let j = i + 1; j < low.length; j++) {
    const du = low[j][0] - low[i][0];
    if (Math.abs(du) < 3) continue;
    const b = (low[j][1] - low[i][1]) / du;
    if (Math.abs(b) > 0.25) continue;
    const a = low[i][1] - b * low[i][0], n = low.filter((p) => Math.abs(p[1] - a - b * p[0]) < 0.25).length;
    if (n > most) { most = n; best = { a, b }; }
  }
  return (x) => best.a + best.b * x;
}

/* The ink of a line as runs along it, upright and between the baseline and the x-height: what the eye sees a gap between.
   An ascender leaning over the next word, or a tail under it, closes no gap. */
function runsAlong(line, tan) {
  const at = (s) => { let x0 = Infinity, x1 = -Infinity; for (const [u, v] of s.uv) { const h = v - line.rest(u); if (h > -0.15 && h < 1.15) { const x = u - h * tan; if (x < x0) x0 = x; if (x > x1) x1 = x; } } return { s, x0, x1 }; };
  const all = line.strokes.map(at), runs = [];
  for (const r of all.filter((x) => x.x1 >= x.x0).sort((a, b) => a.x0 - b.x0)) {
    const c = runs[runs.length - 1];
    if (c && r.x0 <= c.x1) { c.strokes.push(r.s); c.x1 = Math.max(c.x1, r.x1); } else runs.push({ strokes: [r.s], x0: r.x0, x1: r.x1 });
  }
  // dots, and bars above the x-height: with the run they stand over
  for (const { s } of all.filter((x) => x.x1 < x.x0)) {
    const u = (s.bb.x0 + s.bb.x1) / 2, x = u - (s.mid - line.rest(u)) * tan;
    const near = runs.reduce((a, c) => { const d = Math.max(c.x0 - x, x - c.x1, 0); return !a || d < a.d ? { c, d } : a; }, null);
    if (near) near.c.strokes.push(s);
  }
  return runs;
}

/* WORDS. The sentence is known, so its words are laid onto the runs in order, each as wide as its letters make it, at her
   scale. The widest gaps alone would not do: a page whose spaces are erratic has word spaces narrower than some gaps
   between letters, and that is exactly what this drill is about. → [{ line, a, b, words: [i, …] }] or null. */
const DOUBLE = 3;                    // what it costs to read one unbroken run as two words
function layWords(lines, words) {
  const runs = lines.flatMap((l, line) => l.runs.map((r) => ({ ...r, line }))), R = runs.length, W = words.length;
  if (!R || W < lines.length) return null;
  const want = words.map(wordWidth), total = want.reduce((a, b) => a + b, 0);
  const ink = lines.reduce((s, l) => s + l.runs[l.runs.length - 1].x1 - l.runs[0].x0, 0);
  let space = 0.8, out = null;
  for (let pass = 0; pass < 4; pass++) {
    const scale = Math.max(0.3, (ink - space * (W - lines.length)) / total);
    const cost = Array.from({ length: R + 1 }, () => Array(W + 1).fill(null));
    cost[0][0] = { c: 0 };
    for (let i = 0; i < R; i++) for (let j = 0; j < W; j++) {
      const here = cost[i][j];
      if (!here) continue;
      let enter = 0, inside = 0;
      if (i && runs[i - 1].line === runs[i].line) enter = Math.min(2.5, ((runs[i].x0 - runs[i - 1].x1 - 0.9) / 0.6) ** 2 / 2);
      for (let e = i; e < R && runs[e].line === runs[i].line; e++) {
        if (e > i) inside += ((runs[e].x0 - runs[e - 1].x1) / 0.35) ** 2 / 2;
        const w = runs[e].x1 - runs[i].x0;
        for (const k of [1, 2]) {
          if (j + k > W) continue;
          const ask = scale * (want[j] + (k > 1 ? want[j + 1] : 0)), loose = words[j].length < 3 && k === 1 ? 0.45 : 0.25;
          const c = here.c + enter + inside + Math.log(Math.max(w, 0.1) / ask) ** 2 / (2 * loose * loose) + (k > 1 ? DOUBLE : 0), to = cost[e + 1][j + k];
          if (!to || c < to.c) cost[e + 1][j + k] = { c, i, j };
        }
      }
    }
    if (!cost[R][W]) return null;
    const spans = [];
    for (let i = R, j = W; i > 0;) { const p = cost[i][j]; spans.unshift({ line: runs[p.i].line, runs: runs.slice(p.i, i), words: Array.from({ length: j - p.j }, (_, k) => p.j + k) }); i = p.i; j = p.j; }
    const gaps = spans.slice(1).flatMap((s, k) => (s.line === spans[k].line ? [s.runs[0].x0 - spans[k].runs[spans[k].runs.length - 1].x1] : []));
    const miss = spans.map((s) => Math.log(Math.max(s.runs[s.runs.length - 1].x1 - s.runs[0].x0, 0.1) / (scale * s.words.reduce((x, j) => x + want[j], 0))) ** 2);
    out = { spans, scale, miss: Math.sqrt(mean(miss)) };
    const next = gaps.length ? mean(gaps) : space;
    if (Math.abs(next - space) < 0.01) break;
    space = Math.max(0, next);
  }
  return out;
}
/* … the whole sentence, or as many of its lines as were written. Words far from the widths their letters make, or at a size
   no hand on this ruling has, are not the sentence's. The bars stand between right and wrong pages as measured
   (docs/hand-page-plan.md). */
const MISS_MAX = 0.35, SCALES = [0.5, 2];
function bestLaid(lines, asked) {
  const tries = asked.map((_, i) => layWords(lines, asked.slice(0, i + 1).join(' ').split(' '))).filter((l) => l && l.scale >= SCALES[0] && l.scale <= SCALES[1]);
  const best = tries.reduce((a, b) => (!a || b.miss <= a.miss ? b : a), null);
  return best && best.miss <= MISS_MAX ? best : null;
}
/* When the words on the page are not the sentence's: runs parted by 0.6 of an x-height or more. Good for where the lines
   stand; no word space is read off it. */
const byGap = (lines) => lines.flatMap((l, line) => l.runs.reduce((a, r) => { const last = a[a.length - 1]; if (last && r.x0 - last.runs[last.runs.length - 1].x1 < 0.6) last.runs.push(r); else a.push({ line, runs: [r], words: [] }); return a; }, []));

/* The rule nearest a height, px down the page. The ruling goes on at its own pitch past the last rule drawn: a line written
   under it was meant for the next one, not for the last. */
function onRule(baselines, y) {
  const pitch = baselines.length > 1 ? baselines[1] - baselines[0] : 0, last = baselines.length - 1;
  if (pitch && y > baselines[last]) return baselines[last] + pitch * Math.round((y - baselines[last]) / pitch);
  return baselines.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
}
/* The ink of two words comes within a pen's width. */
function inkMeets(a, b, pen) {
  const pts = (w) => w.strokes.flatMap((s) => resampleStep(s.uv, 0.05)), grid = new Set(), cell = (u, v) => `${Math.floor(u / pen)},${Math.floor(v / pen)}`, at = new Map();
  for (const p of pts(a)) { const k = cell(p[0], p[1]); grid.add(k); if (!at.has(k)) at.set(k, []); at.get(k).push(p); }
  for (const [u, v] of pts(b)) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of at.get(cell(u + i * pen, v + j * pen)) || []) if (Math.hypot(p[0] - u, p[1] - v) <= pen) return true;
  return false;
}

/* One written page → its three readings, in x-heights. page: { strokes, xh (px), baselines (the rules, px; none in the
   third stage), lines (the sentence as it was asked for), pen (px) }. Null for a page with no ink. */
export function readPage({ strokes, xh, baselines = null, lines: asked, pen = 0 }) {
  const S = prepare(strokes, xh);
  if (!S.length) return null;
  const lines = findLines(S);
  for (const l of lines) { l.low = l.strokes.flatMap(lowPoints); l.rest = l.low.length ? restingLine(l.low) : () => Math.min(...l.strokes.map((s) => s.bb.y0)); }
  const slants = lines.map((l) => slantOf({ strokes: l.strokes })).filter((x) => x != null), tan = slants.length ? Math.tan((median(slants) * Math.PI) / 180) : 0;
  for (const l of lines) l.runs = runsAlong(l, tan);
  const real = lines.filter((l) => l.runs.length), text = asked.join(' ').split(' '), laid = bestLaid(real, asked), sure = !!laid;
  const words = (sure ? laid.spans : byGap(real)).map((s) => {
    const st = s.runs.flatMap((r) => r.strokes), l = real[s.line], x0 = Math.min(...st.map((q) => q.bb.x0)), x1 = Math.max(...st.map((q) => q.bb.x1)), xc = (x0 + x1) / 2;
    const near = st.flatMap(lowPoints).map((p) => p[1] - l.rest(p[0])).filter((h) => Math.abs(h) < 1.2), h = near.length ? thickest(near, 0) : null;
    return { line: s.line, text: s.words.map((i) => text[i]).join(' '), joined: s.words.length > 1, strokes: st, x0, x1, from: s.runs[0].x0, to: s.runs[s.runs.length - 1].x1, runs: s.runs, base: h == null ? null : l.rest(xc) + h };
  });
  const rows = real.map((_, i) => words.filter((w) => w.line === i)), stand = rows.map((r) => r.filter((w) => w.base != null)), held = stand.map((r) => (r.length ? median(r.map((w) => w.base)) : null));

  /* DRIFT. With rules the intended line is the rule nearest the line; what the whole page floats above its rules is taken
     out and said (`float`), since it is the same for every line and brings none of them closer. Without rules she sets
     each line's height herself, so the intended line is a level one at the height that line was written at. */
  const ruled = Array.isArray(baselines) && baselines.length > 0;
  const rule = held.map((v) => (v == null ? null : ruled ? -onRule(baselines, -v * xh) / xh : v));
  const off = stand.flatMap((r, i) => (ruled || r.length > 1 ? r.map((w) => ({ w, d: w.base - rule[i] })) : [])), float = ruled && off.length ? median(off.map((o) => o.d)) : 0;
  for (const o of off) o.w.off = o.d - float;
  const far = off.reduce((a, o) => (!a || Math.abs(o.w.off) > Math.abs(a.off) ? o.w : a), null);

  /* PITCH. Line to line along the whole of both (`each`), and word over word, where they come closest. */
  const along = (r) => { const p = r.map((w) => [(w.x0 + w.x1) / 2, w.base]); return (x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (x - p[i - 1][0])) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; }; };
  const each = [], pairs = [];
  let met = 0;
  for (let i = 1; i < stand.length; i++) {
    const a = stand[i - 1], b = stand[i];
    if (!a.length || !b.length) continue;
    const from = Math.max(a[0].x0, b[0].x0), to = Math.min(a[a.length - 1].x1, b[b.length - 1].x1), up = along(a), low = along(b), ds = [];
    for (let x = from; x <= to; x += 0.5) ds.push(up(x) - low(x));
    each.push({ line: i, value: ds.length ? mean(ds) : held[i - 1] - held[i] });
    const over = a.flatMap((u) => b.filter((w) => Math.min(u.x1, w.x1) > Math.max(u.x0, w.x0)).map((w) => ({ line: i, value: u.base - w.base, above: u, below: w })));
    if (pen > 0) met += over.filter((p) => inkMeets(p.above, p.below, pen / xh)).length;
    if (over.length) pairs.push(over.reduce((m, p) => (p.value < m.value ? p : m)));
  }

  /* SPACE. Upright gaps between neighbours on a line; two words run into one have none. */
  const gaps = [], inside = [];
  if (sure) rows.forEach((r) => r.forEach((w, k) => {
    for (let q = 1; q < w.runs.length; q++) inside.push(w.runs[q].x0 - w.runs[q - 1].x1);
    if (w.joined) gaps.push({ line: w.line, value: 0, after: w.text.split(' ')[0] });
    if (k) gaps.push({ line: w.line, value: w.from - r[k - 1].to, after: r[k - 1].text });
  }));
  const gv = gaps.map((g) => g.value), widest = inside.length ? Math.max(...inside) : 0;
  const name = (p) => ({ line: p.line, value: p.value, above: p.above.text, below: p.below.text, x: (Math.max(p.above.x0, p.below.x0) + Math.min(p.above.x1, p.below.x1)) / 2, top: p.above.base, bottom: p.below.base });
  return {
    reading: PAGE_READING, sure, lines: real.length, words: words.map((w) => ({ line: w.line, text: w.text, x0: w.x0, x1: w.x1, base: w.base, off: w.off ?? null })), intended: rule.map((v) => (v == null ? null : v + float)),
    drift: { value: off.length ? mean(off.map((o) => Math.abs(o.w.off))) : null, n: off.length, worst: far ? { value: far.off, text: far.text, line: far.line } : null, float: ruled ? float : null },
    pitch: { each, mean: each.length ? mean(each.map((e) => e.value)) : null, spread: each.length > 1 ? sd(each.map((e) => e.value)) : null, closest: pairs.length ? name(pairs.reduce((m, p) => (p.value < m.value ? p : m))) : null },
    space: { mean: gv.length ? mean(gv) : null, spread: gv.length > 1 ? sd(gv) : null, least: gv.length ? Math.min(...gv) : null, most: gv.length ? Math.max(...gv) : null, n: gv.length, inside: widest, run: gaps.filter((g) => g.value <= widest) },
    fails: pairs.filter((p) => p.value <= EXTENT).map(name), met,
  };
}
/* A stored stage, read: what was kept with it if it was read this way, else again from its ink. */
export function readingOfStage(st) {
  if (st.read && st.read.reading === PAGE_READING) return st.read;
  return readPage({ strokes: st.strokes, xh: st.surface.xh, baselines: st.rules === 'none' ? null : st.surface.baselines, lines: st.lines, pen: st.surface.inkWidthMm * st.surface.pxPerMm });
}

/* ------------------------------------------------------- week by week */
/* What the progress page draws: raw measurements, in x-heights. `touch` is where geometry, not her record, puts the line. */
export const PAGE_MEASURES = [
  { key: 'drift', label: 'baseline drift', says: 'how far a word stands from its line, on average', of: (r) => r.drift.value, touch: ROOM / 2, touchSays: 'two words this far off, toward each other, touch' },
  { key: 'closest', label: 'line pitch, where two lines came closest', says: 'baseline to baseline; higher is better', of: (r) => r.pitch.closest && r.pitch.closest.value, touch: EXTENT, touchSays: 'at or under this, lines touch', floor: true },
  { key: 'pitch', label: 'line pitch, how much it varies', says: 'the spread from one line to the next', of: (r) => r.pitch.spread, touch: ROOM, touchSays: 'all the room there is at a pitch of four' },
  { key: 'space', label: 'word space, how much it varies', says: 'the spread of the gaps between words', of: (r) => r.space.spread },
];
export const xhText = (v, d = 2) => (v == null ? '—' : `${v.toFixed(d)} xh`);
/* stored sessions → { weeks, measures: { key: { [stage]: [{ week, mean, n }] } }, pages } */
export function pageWeeks(sessions) {
  const acc = {}, seen = new Set();
  let pages = 0;
  for (const s of sessions) for (const st of s.stages || []) {
    const r = readingOfStage(st);
    if (!r) continue;
    const w = weekOf(st.createdAt);
    seen.add(w); pages++;
    for (const m of PAGE_MEASURES) { const x = m.of(r); if (!Number.isFinite(x)) continue; const c = (((acc[m.key] ||= {})[st.stage] ||= {})[w] ||= [0, 0]); c[0] += x; c[1]++; }
  }
  const sorted = [...seen].sort(), weeks = [];
  if (sorted.length) for (let w = sorted[0]; w <= sorted[sorted.length - 1]; w = weekOf(new Date(...w.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0) + (i === 2 ? 7 : 0))).getTime())) weeks.push(w);
  const measures = Object.fromEntries(Object.entries(acc).map(([k, by]) => [k, Object.fromEntries(Object.entries(by).map(([n, wk]) => [n, Object.keys(wk).sort().map((w) => ({ week: w, mean: wk[w][0] / wk[w][1], n: wk[w][1] }))]))]));
  return { weeks, measures, pages };
}
/* One measurement: a line a stage, and the line geometry draws. */
export function pageChartSvg(series, m, { width = 560, height = 170 } = {}) {
  const by = series.measures[m.key] || {}, vals = Object.values(by).flat().map((p) => p.mean);
  const f = chartFrame({ weeks: series.weeks, width, height, from: m.floor ? Math.min(...vals, m.touch) : 0, to: Math.max(...vals, m.touch || 0), fmt: (v) => xhText(v), cls: 'hd-chart--page', label: `${m.label} by week, in x-heights`, data: `data-page="${m.key}"` });
  let out = f.open;
  if (m.touch != null) { const y = f.y(m.touch); out += `<g class="hd-chart-target" data-touch="${m.touch}"><line x1="${f.left}" x2="${f.right}" y1="${y}" y2="${y}"/><text x="${f.right - 2}" y="${m.floor ? y + 12 : y - 3}" text-anchor="end">${xhText(m.touch)}: ${m.touchSays}</text></g>`; }
  for (const st of STAGES) {
    const pts = by[st.n] || [];
    if (!pts.length) continue;
    out += `<path class="hd-page-line hd-page-line--${st.n}" data-stage="${st.n}" d="${pts.map((p, i) => `${i ? 'L' : 'M'} ${f.x(p.week)} ${f.y(p.mean)}`).join(' ')}"/>`;
    for (const p of pts) out += `<circle class="hd-page-dot hd-page-dot--${st.n}" data-stage="${st.n}" data-value="${p.mean}" cx="${f.x(p.week)}" cy="${f.y(p.mean)}" r="3"><title>${st.name} · week of ${p.week} · ${xhText(p.mean)} (${p.n} page${p.n === 1 ? '' : 's'})</title></circle>`;
  }
  return `${out}</svg>`;
}
