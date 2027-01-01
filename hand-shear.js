/* hand-shear.js — what the system slant does to the letters she chose, shown
   and measured. Pure. It CHANGES NOTHING: no pick, no slant (Eva, Jan 1: "do
   not alter the shear until I have looked"). Read docs/hand-slots-plan.md.

   A pick is scaled to the system's height and then sheared to its slant
   (hand-choose.js regularise). Here each is drawn twice at the SAME height, so
   the slant is the only difference between the two drawings. */

import { slantOf } from './hand-score.js';
import { DIAGONAL, median } from './hand-catalogue.js';

export const SHEAR_SHOWN = 8;             // degrees: a pick turned this far or more is shown (Eva)
/* Capitals with no straight stem: a slant is still read from them, off the steep parts of their curves. */
export const CURVED = 'CGOQSU';
const rad = (d) => (d * Math.PI) / 180;
const isCap = (ch) => ch !== ch.toLowerCase();

/* A pick's two drawings: { plain, sheared }, strokes in x-heights at the target height. null when it has none. */
export function bothWays(e) {
  const p = e && e.params;
  if (!p || !e.median) return null;
  const k = p.scaleY || 1;
  if (e.ink) return { plain: e.ink.map((st) => st.map(([u, v]) => [u, v * k])), sheared: e.median };
  // a group's average is kept only as it was turned: turned back by the same law
  const lean = p.sheared ? Math.tan(rad(p.targetSlant)) - Math.tan(rad(p.measured.slant)) / k : 0;
  return { plain: e.median.map((st) => st.map(([u, v]) => [u - v * lean, v])), sheared: e.median };
}
/* Every pick turned `least` degrees or more, the most turned first. picks: { letter: entry }; slots: settings.targetPlaces. */
export function shearedPicks(picks, slots = {}, least = SHEAR_SHOWN) {
  const all = [...Object.values(picks || {}).map((e) => ({ e, key: null })), ...Object.values(slots || {}).flatMap((m) => Object.entries(m).filter(([, e]) => !e.main).map(([key, e]) => ({ e, key })))];
  return all.filter(({ e }) => e.params && e.params.sheared && Math.abs(e.params.shearDeg) >= least).map(({ e, key }) => ({
    ch: e.letter, key, word: e.word || null, shear: e.params.shearDeg, slant: e.params.measured.slant, to: e.params.targetSlant, scaleY: e.params.scaleY, curved: CURVED.includes(e.letter), ...bothWays(e),
  })).filter((r) => r.plain).sort((a, b) => Math.abs(b.shear) - Math.abs(a.shear));
}

const spread = (xs) => (xs.length ? [Math.min(...xs), Math.max(...xs)] : null);
const group = (by) => {
  const rows = [...by].filter(([, l]) => l.length).map(([ch, l]) => ({ ch, n: l.length, slant: median(l) })).sort((a, b) => (a.ch < b.ch ? -1 : 1));
  const all = [...by].flatMap(([, l]) => l), stems = [...by].filter(([ch]) => !CURVED.includes(ch)).flatMap(([, l]) => l);
  return { rows, n: all.length, slant: median(all), range: spread(all), stems: { n: stems.length, slant: median(stems) } };
};
/* What the capitals' slant rests on, and what her words say. natural: sys.natural (letter → instances); glyphs: letter →
   the glyphs of her words; unitOf: a glyph's unit. `used` is the system's own pool, `words` the capitals cut from words. */
export function capSlantBasis(natural, glyphs, unitOf) {
  const take = (from, unit, keep = () => true) => new Map([...from].filter(([ch]) => /^[A-Z]$/.test(ch) && isCap(ch) && !DIAGONAL.includes(ch))
    .map(([ch, l]) => [ch, l.filter(keep).map((x) => slantOf(unit(x))).filter((x) => x != null)]));
  return { used: group(take(natural || new Map(), (x) => x.unit)), words: group(take(glyphs || new Map(), unitOf, (g) => !g.rec.flagged)) };
}

/* ---------------------------------------------------------------- in words */
const d1 = (x) => (x == null ? '—' : x.toFixed(1)), sg = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;
export const shearText = (r) => `leaned ${d1(r.slant)}°, turned ${sg(r.shear)}° to ${d1(r.to)}°${r.curved ? '; no straight stem, so its lean was read off its curves' : ''}`;
const rowsText = (g) => g.rows.map((r) => `${r.ch} ${d1(r.slant)}° (${r.n})`).join(', ');
export function basisText(b) {
  const part = (g, what) => (g.n ? `${what}: ${d1(g.slant)}°, the middle of ${g.n} letters that run from ${d1(g.range[0])}° to ${d1(g.range[1])}°. Without ${[...CURVED].join(' ')}, which have no straight stem: ${g.stems.n ? `${d1(g.stems.slant)}° over ${g.stems.n}` : 'nothing left'}. Letter by letter: ${rowsText(g)}.` : `${what}: none yet.`);
  return [part(b.used, 'The slant every capital is turned to, from capitals written alone'), part(b.words, 'The capitals in your words, where your picks come from')];
}
/* The two drawings as one SVG, at one scale on one baseline. Colours are the page's (currentColor and --pick). */
export function pairSvg(r, w = 320, h = 180) {
  const box = (S) => { const u = S.flat().map((p) => p[0]), v = S.flat().map((p) => p[1]); return [Math.min(...u), Math.max(...u), Math.min(0, ...v), Math.max(...v)]; };
  const A = box(r.plain), B = box(r.sheared), lo = Math.min(A[2], B[2]), hi = Math.max(A[3], B[3]), k = Math.min((h - 24) / (hi - lo || 1), (w / 2 - 20) / Math.max(A[1] - A[0], B[1] - B[0], 0.1)), y = (v) => (h + (hi + lo) * k) / 2 - v * k;
  const line = (S, x0, u0) => S.map((st) => `M${st.map(([u, v]) => `${(x0 + (u - u0) * k).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`).join('');
  const left = w / 4 - ((A[1] - A[0]) * k) / 2, right = (3 * w) / 4 - ((B[1] - B[0]) * k) / 2;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${r.ch}: as you wrote it, and turned to the system slant"><path d="M0 ${y(0).toFixed(1)}H${w}" stroke="currentColor" stroke-opacity=".25" fill="none"/><g fill="none" stroke-width="${Math.max(2, 0.1 * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"><path data-way="plain" d="${line(r.plain, left, A[0])}" stroke="currentColor"/><path data-way="sheared" d="${line(r.sheared, right, B[0])}" stroke="var(--pick)"/></g></svg>`;
}
