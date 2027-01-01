/* hand-foot.js — the last foot of a letter she chose, put back as far as the
   bottom (Eva, Jan 1, 2027). Pure: no DOM, no storage. Read
   docs/hand-stem-and-height-plan.md first.

   WHAT WAS LOST. A letter in a word is cut from the next one where the join is
   lowest (hand-read.js cutPoint), and then trimJoins takes another quarter of
   an x-height off its end, as the next letter's doing. In an a, m, i or h the
   pen comes straight down a leg and turns into the join, so the lowest point
   of the join IS the bottom of the leg, and the quarter is the leg's own foot.

   WHAT COMES BACK. Her own ink, sample by sample, from where the letter was
   left off to where the pen turns at the bottom. NOT the stroke that goes on
   to the next letter: two letters that both hold that ink overlap when they
   are set as a word. A letter left off after its turn gets nothing: a j's tail
   has turned long before, and all that was taken off it is the join.

   The choice stays the choice: the letter, its example, word, place and date,
   and every point of ink it held. `foot` on the entry says what was added and
   how it was read before, so it can be shown, and taken off again. */

import { wordReps } from './hand-cut.js';
import { glyphId, drawnTo, readAgain, measureVariant, unitFrom } from './hand-choose.js';
import { marksOf, READING } from './hand-stand.js';

export const FOOTED = 'amihjuf';     // the letters she named. j was to be looked at, and needs none. Every other is measured too (clippedOf) and said
const LEVEL = 0.34;                  // going down by less than this of its path (20 degrees), the pen is going across: it has turned
const AHEAD = 0.05;                  // x-heights it is watched over
const BOTTOM = 0.01;                 // the first point this near the lowest is the bottom; what follows is on its way
const SHORT = 0.02;                  // ending this far above the turn, the foot is said to be cut short
const SAME = 0.0015;                 // stored ink is rounded to 0.001

const r3 = (v) => Math.round(v * 1000) / 1000;
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* Where the pen, going down at uv[from], turns at the bottom: the index; `from` itself when it is not going down there. */
export function turnAt(uv, from) {
  const to = uv.length - 1;
  for (let i = from; i < to; i++) {
    let j = i, L = 0;
    while (j < to && L < AHEAD) { L += far(uv[j], uv[j + 1]); j++; }
    if (L && uv[i][1] - uv[j][1] >= LEVEL * L) continue;
    if (i === from) return from;
    const low = Math.min(...uv.slice(i, j + 1).map((p) => p[1]));
    while (uv[i][1] > low + BOTTOM) i++;
    return i;
  }
  return to;
}
/* Is the pen still going down where this ink ends, over its last AHEAD? */
export function endsFalling(uv) {
  let i = uv.length - 1, L = 0;
  while (i > 0 && L < AHEAD) { L += far(uv[i], uv[i - 1]); i--; }
  return L > 0 && uv[i][1] - uv[uv.length - 1][1] >= LEVEL * L;
}
/* Where a run of stored ink lies in a stroke: { end, k }, the index of its last point and the scale it was stored at. The
   scale it has now is tried first; a sheet measured again since then has another, which the ink itself says. */
function lies(ink, uv, scale) {
  const n = ink.length, last = ink[n - 1], fits = (end, k) => ink.every((p, i) => { const q = uv[end - n + 1 + i]; return Math.abs(p[0] - q[0] * k) < SAME && Math.abs(p[1] - q[1] * k) < SAME; });
  for (let end = uv.length - 1; end >= n - 1; end--) if (fits(end, scale)) return { end, k: scale };
  for (let end = uv.length - 1; end >= n - 1; end--) { const k = last[0] / uv[end][0]; if (k > 0.5 && k < 2 && fits(end, k)) return { end, k }; }
  return null;
}
/* The ink that belongs to a choice's last foot: { stroke, add: [[u, v] …], cut }; `add` empty when there is none, `cut` when
   the letter was cut from the next before the pen had turned, so that the foot ends there. null: her word does not hold this ink. */
export function footOf(e, g) {
  const marks = marksOf(e.ink, e.letter), stroke = marks.lastIndexOf(false), ink = e.ink[stroke], rep = wordReps(g.sp)[g.rec.rep];
  for (const pc of (rep && g.rec.pieces) || []) {
    const st = rep.strokes.find((s) => s.index === pc.stroke), at = st && lies(ink, st.uv, g.k || 1);
    if (!at) continue;
    const uv = st.uv.map(([u, v]) => [u * at.k, v * at.k]), to = Math.max(at.end, Math.min(uv.length - 1, Math.floor(pc.to))), turn = turnAt(uv, at.end);
    const stop = Math.min(turn, to);
    return { stroke, add: uv.slice(at.end + 1, stop + 1).map((p) => p.map(r3)), cut: turn > to && uv[to][1] - uv[turn][1] > SHORT };
  }
  return null;
}
/* The entry with its foot. The same entry comes back when it is not one of these letters, holds no ink, has been looked at
   already, or its word is not here. */
export function withFoot(e, g, sys) {
  if (!e || e.main || !e.ink || e.foot || !FOOTED.includes(e.letter) || !e.params || e.params.reading !== READING || !g || !sys || sys.xh == null) return e;
  const f = footOf(e, g);
  if (!f) return e;
  const { measured: m, scaleY, shearDeg, sheared } = e.params, was = e.ink[f.stroke], end = was[was.length - 1];
  const foot = { stroke: f.stroke, added: f.add.length, down: f.add.length ? r3(end[1] - f.add[f.add.length - 1][1]) : 0, ...(f.cut ? { cut: true } : {}), before: { foot: m.foot, top: m.top, slant: m.slant, scaleY, shearDeg, sheared } };
  if (!f.add.length) return { ...e, foot };
  const ink = e.ink.map((st, i) => (i === f.stroke ? [...st, ...f.add] : st)), x = measureVariant(e.letter, [unitFrom(ink)], sys);
  return readAgain({ ...e, ink, foot, params: { ...e.params, reading: null, exit: { dir: r3(x.exitDir), height: r3(x.exitHeight) } } }, sys);
}
/* All of her choices: { picks, slots, n, missing }, n how many changed, `missing` those whose word is not here; the same
   objects when none did. glyphs: Map letter → the glyphs of her words. */
export function restoreFeet(picks, slots, glyphs, sys) {
  const missing = [];
  let n = 0;
  const one = (e) => {
    if (!e || e.main || !e.ink || e.foot || !FOOTED.includes(e.letter)) return e;
    const x = withFoot(e, (glyphs.get(e.letter) || []).find((g) => glyphId(g) === e.glyph), sys);
    if (x === e) missing.push(e.letter); else n++;
    return x;
  }, each = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, e]) => [k, one(e)]));
  const p = each(picks), s = Object.fromEntries(Object.entries(slots || {}).map(([ch, m]) => [ch, each(m)]));
  return n ? { picks: p, slots: s, n, missing } : { picks, slots, n, missing };
}

/* ------------------------------------------ every letter that ends going down */

/* EVERY choice whose ink, as it was first taken, ends with the pen still going down (Eva: "stop handling these one at a
   time"): [{ ch, word, foot, more, how }]. `foot`: its foot is back, in x-heights. Else `how` the letter ends in its word, and
   `more` how far down the pen went on from there to its turn: 'baseline' into a join along the line; 'top' into one that
   dips across the top, which is the join's own dip and no foot; 'lift' the pen left the paper, so nothing was taken; null
   its word is not here. */
export function clippedOf(picks, glyphs) {
  return Object.values(picks || {}).filter((e) => e && e.ink).map((e) => {
    const old = { ...e, ink: inkBefore(e) }, end = old.ink[marksOf(old.ink, e.letter).lastIndexOf(false)], row = { ch: e.letter, word: e.word, foot: null, more: null, how: null };
    if (!endsFalling(end)) return null;
    if (e.foot && e.foot.added) return { ...row, foot: e.foot.down };
    if (e.word && e.at === e.word.length - 1) return { ...row, how: 'lift', more: 0 };      // the last of its word: trimJoins takes nothing
    const g = ((glyphs && glyphs.get(e.letter)) || []).find((x) => glyphId(x) === e.glyph);
    if (!g) return row;
    const f = footOf(old, g), last = end[end.length - 1], off = !g.rec.exit || g.rec.exit.kind === 'lift';
    return { ...row, how: off ? 'lift' : g.rec.exit.kind, more: f && f.add.length ? r3(last[1] - f.add[f.add.length - 1][1]) : 0 };
  }).filter(Boolean);
}
export function clippedText(rows) {
  const say = (r) => `  ${r.ch}${r.word ? ` from “${r.word}”` : ''}: ${r.foot != null ? `${r.foot.toFixed(2)} of its foot is put back.` : r.how === 'lift' ? 'the pen left the paper there. This is the letter’s own end, and nothing was taken off it.' : r.how === 'top' ? `it dips ${r.more.toFixed(2)} further into the join across the top. That is the join, not a foot, so it is left.` : r.how ? `the pen goes ${r.more.toFixed(2)} further down before it turns. Not put back.` : 'its word is not in this browser, or is still being cut.'}`;
  return rows.length ? [`${rows.length} of the letters you chose were stored ending with the pen still going down:`, ...rows.map(say)] : ['None of the letters you chose was stored ending with the pen still going down.'];
}

/* ---------------------------------------------------------------- shown */

/* The ink as it was before its foot came back, to the point. */
export const inkBefore = (e) => (e.foot && e.foot.added ? e.ink.map((st, i) => (i === e.foot.stroke ? st.slice(0, -e.foot.added) : st)) : e.ink);
/* Her choices of these letters, before and after: [{ ch, word, foot, now, plain, whole, added }]. `plain`, `whole`: the letter as
   it was drawn and as it is, on one baseline; `added`: the part that came back. One not looked at yet has foot null. */
export function feetOf(picks) {
  return [...FOOTED].map((ch) => picks && picks[ch]).filter((e) => e && e.ink).map((e) => {
    const b = e.foot && e.foot.before, m = e.params.measured;
    if (!b) return { ch: e.letter, word: e.word, foot: null };
    const plain = drawnTo(inkBefore(e), e.letter, { foot: b.foot, top: b.top, target: b.top * b.scaleY, slant: b.sheared ? b.slant : null, to: e.params.targetSlant }).strokes, st = e.median[e.foot.stroke];
    return { ch: e.letter, word: e.word, foot: e.foot, now: { foot: m.foot, top: m.top, slant: m.slant, scaleY: e.params.scaleY, shearDeg: e.params.shearDeg, sheared: e.params.sheared }, plain, whole: e.median, added: e.foot.added ? st.slice(-e.foot.added - 1) : [] };
  });
}
const f2 = (x) => x.toFixed(2), turn = (x) => (x.sheared ? `turned ${x.shearDeg >= 0 ? '+' : ''}${x.shearDeg.toFixed(1)}°` : 'not turned');
export function footText(r) {
  const at = `${r.ch}${r.word ? ` from “${r.word}”` : ''}: `;
  if (!r.foot) return `${at}not looked at yet. The word it came from is not in this browser, or is still being cut.`;
  if (!r.foot.added) return `${at}nothing to put back. Its ink already goes past the turn, so all that was taken off it was the join.`;
  const b = r.foot.before, n = r.now;
  return `${at}${f2(r.foot.down)} x-heights of its last foot put back, ${r.foot.cut ? 'as far as the cut, where the pen was still coming down' : 'to where the pen turns'}. Height as written ${f2(b.top)}, now ${f2(n.top)}; drawn × ${f2(b.scaleY)}, now × ${f2(n.scaleY)}; ${turn(b)}, now ${turn(n)}.`;
}
/* Before and after as one SVG, one scale, one baseline; what came back is in the page's colour for a choice. */
export function footSvg(r, w = 320, h = 180) {
  const all = [...r.plain, ...r.whole].flat(), lo = Math.min(0, ...all.map((p) => p[1])), hi = Math.max(...all.map((p) => p[1])), side = (S) => { const u = S.flat().map((p) => p[0]); return [Math.min(...u), Math.max(...u)]; };
  const A = side(r.plain), B = side(r.whole), k = Math.min((h - 24) / (hi - lo || 1), (w / 2 - 20) / Math.max(A[1] - A[0], B[1] - B[0], 0.1)), y = (v) => (h + (hi + lo) * k) / 2 - v * k;
  const line = (S, mid, [a, b]) => S.map((st) => `M${st.map(([u, v]) => `${(mid + (u - (a + b) / 2) * k).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${r.ch}: without its last foot, and with it"><path d="M0 ${y(0).toFixed(1)}H${w}" stroke="currentColor" stroke-opacity=".25" fill="none"/><g fill="none" stroke="currentColor" stroke-width="${Math.max(2, 0.1 * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"><path data-foot="before" d="${line(r.plain, w / 4, A)}"/><path data-foot="after" d="${line(r.whole, (3 * w) / 4, B)}"/>${r.added.length ? `<path data-foot="added" d="${line([r.added], (3 * w) / 4, B)}" stroke="var(--pick)"/>` : ''}</g></svg>`;
}
