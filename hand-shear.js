/* hand-shear.js — what the system slant does to the letters she chose, shown
   and measured. Pure. It CHANGES NOTHING. Read docs/hand-slots-plan.md and
   docs/hand-stem-and-height-plan.md.

   A choice is put on the baseline, scaled to the system's height and turned
   until its STEM has the system's slant (hand-choose.js drawnTo). Here each is
   drawn twice at the SAME height, so the slant is the only difference between
   the two drawings. */

import { slantOf } from './hand-score.js';
import { DIAGONAL, median } from './hand-catalogue.js';
import { drawnTo } from './hand-choose.js';
import { stemOf, STEMLESS, READING } from './hand-stand.js';
import { inkBefore } from './hand-foot.js';

export const SHEAR_SHOWN = 8;             // degrees: a pick turned this far or more is shown (Eva)
const rad = (d) => (d * Math.PI) / 180;
const isCap = (ch) => ch !== ch.toLowerCase();

/* A pick's two drawings: { plain, sheared }, strokes in x-heights at the target height. null when it has none. */
export function bothWays(e) {
  const p = e && e.params;
  if (!p || !e.median) return null;
  const k = p.scaleY || 1;
  if (e.ink && p.reading === READING) return { plain: drawnTo(e.ink, e.letter, { foot: p.measured.foot, top: p.measured.top, target: p.measured.top * k, slant: null }).strokes, sheared: e.median };
  if (e.ink) return { plain: e.ink.map((st) => st.map(([u, v]) => [u, v * k])), sheared: e.median };
  // a group's average is kept only as it was turned: turned back by the same law
  const lean = p.sheared ? Math.tan(rad(p.targetSlant)) - Math.tan(rad(p.measured.slant)) / k : 0;
  return { plain: e.median.map((st) => st.map(([u, v]) => [u - v * lean, v])), sheared: e.median };
}
/* Every pick turned `least` degrees or more, the most turned first. picks: { letter: entry }; slots: settings.targetSlots. */
export function shearedPicks(picks, slots = {}, least = SHEAR_SHOWN) {
  return everyPick(picks, slots).filter(({ e }) => e.params && e.params.sheared && Math.abs(e.params.shearDeg) >= least).map(({ e, key }) => ({
    ch: e.letter, key, word: e.word || null, shear: e.params.shearDeg, slant: e.params.measured.slant, to: e.params.targetSlant, scaleY: e.params.scaleY, ...bothWays(e),
  })).filter((r) => r.plain).sort((a, b) => Math.abs(b.shear) - Math.abs(a.shear));
}
const everyPick = (picks, slots) => [...Object.values(picks || {}).map((e) => ({ e, key: null })), ...Object.values(slots || {}).flatMap((m) => Object.entries(m).filter(([, e]) => !e.main).map(([key, e]) => ({ e, key })))];
/* EVERY choice: is a stem read in it, was one before its foot came back (hand-foot.js), and is it turned
   (Eva: letters were exempt "and doing it silently"): [{ ch, word, had, has, turned, shear, why }], `had` and `has` the stem's lean or null, `why` it
   is not turned: 'round' (STEMLESS, never looked for), 'diagonal' (the list of Dec 18, kept from turning whatever is read), 'none' found. */
export function stemRows(picks) {
  return Object.values(picks || {}).filter((e) => e && e.ink && e.params).map((e) => {
    const lean = (ink) => { const s = stemOf(ink, e.letter); return s && s.lean; }, has = lean(e.ink), turned = !!e.params.sheared;
    return { ch: e.letter, word: e.word, had: lean(inkBefore(e)), has, turned, shear: e.params.shearDeg, why: turned ? null : STEMLESS.includes(e.letter) ? 'round' : DIAGONAL.includes(e.letter) ? 'diagonal' : 'none' };
  });
}
/* The letters she chose that are left at the lean she wrote, and why: { stemless, short, diagonal }, each a list of letters. */
export function leftAlone(picks) {
  const out = { stemless: [], short: [], diagonal: [] };
  for (const e of Object.values(picks || {})) if (e.params && !e.params.sheared) out[DIAGONAL.includes(e.letter) ? 'diagonal' : STEMLESS.includes(e.letter) ? 'stemless' : 'short'].push(e.letter);
  return out;
}

const spread = (xs) => (xs.length ? [Math.min(...xs), Math.max(...xs)] : null);
const group = (by) => {
  const rows = [...by].filter(([, l]) => l.length).map(([ch, l]) => ({ ch, n: l.length, slant: median(l) })).sort((a, b) => (a.ch < b.ch ? -1 : 1)), all = [...by].flatMap(([, l]) => l);
  return { rows, n: all.length, slant: median(all), range: spread(all) };
};
/* What the capitals' slant rests on, and what the stems say. natural: sys.natural (letter → instances); glyphs: letter →
   the glyphs of her words; unitOf: a glyph's unit. `used` is the target's own pool, read as the target is, whole letter by
   whole letter; `alone` the same letters read by their stems; `words` the stems of the capitals cut from her words. */
export function capSlantBasis(natural, glyphs, unitOf) {
  const take = (from, lean, keep = () => true) => new Map([...from].filter(([ch]) => /^[A-Z]$/.test(ch) && isCap(ch) && !DIAGONAL.includes(ch)).map(([ch, l]) => [ch, l.filter(keep).map((x) => lean(x, ch)).filter((x) => x != null)]));
  const stem = (unit, ch) => { const s = unit && stemOf(unit.strokes.map((st) => st.uv), ch); return s && s.lean; };
  return { used: group(take(natural || new Map(), (x) => slantOf(x.unit))), alone: group(take(natural || new Map(), (x, ch) => stem(x.unit, ch))), words: group(take(glyphs || new Map(), (x, ch) => stem(unitOf(x), ch), (g) => !g.rec.flagged)) };
}

/* ---------------------------------------------------------------- in words */
const d1 = (x) => (x == null ? '—' : x.toFixed(1)), sg = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;
export const shearText = (r) => `its stem leaned ${d1(r.slant)}°, turned ${sg(r.shear)}° to ${d1(r.to)}°`;
export function leftText(l) {
  return [[l.stemless, 'no stem to read, so left at the lean you wrote'], [l.short, 'no stem long enough to read in the one you chose, so left too'], [l.diagonal, 'on the list of letters built on diagonals, so never turned, whatever stem is read in them']].filter(([x]) => x.length).map(([x, t]) => `${x.join(' ')}: ${t}.`);
}
const WHY = { round: 'round, no stem looked for', diagonal: 'on the diagonals list, never turned', none: 'no stem found, not turned' };
export const stemSays = (r) => [r.has == null ? 'none' : `${d1(r.has)}°`, r.turned ? `turned ${sg(r.shear)}°` : WHY[r.why]];
export function stemText(rows) {
  const of = (f) => rows.filter(f), names = (l, lean) => l.map((r) => (lean ? `${r.ch} ${d1(r.has)}°` : r.ch)).join(lean ? ', ' : ' '), part = (l, t, lean) => (l.length ? [`${t}: ${names(l, lean)}.`] : []);
  const moved = of((r) => (r.had == null) !== (r.has == null));
  return [`A stem is read in ${of((r) => r.has != null).length} of ${rows.length} letters, and ${of((r) => r.turned).length} are turned to your slant.`,
    ...part(of((r) => r.has != null && !r.turned), 'A stem is read, but the letter is on the list of those built on diagonals, so it is not turned', true),
    ...part(of((r) => r.why === 'none'), 'No stem found, so not turned'), ...part(of((r) => r.why === 'round'), 'Round, so none is looked for'),
    moved.length ? `Changed by their foot coming back: ${moved.map((r) => `${r.ch}, ${r.has == null ? 'no stem now' : `a stem now, at ${d1(r.has)}°`}`).join('; ')}.` : 'None changed when its foot came back.'];
}
const rowsText = (g) => g.rows.map((r) => `${r.ch} ${d1(r.slant)}° (${r.n})`).join(', ');
export function basisText(b) {
  const part = (g, what) => (g.n ? `${what}: ${d1(g.slant)}°, the middle of ${g.n} letters that run from ${d1(g.range[0])}° to ${d1(g.range[1])}°. Letter by letter: ${rowsText(g)}.` : `${what}: none yet.`);
  return [part(b.used, 'The slant every capital is turned to, from capitals written alone, each read whole, curves and all'), part(b.alone, 'The same capitals by their stems only'), part(b.words, 'The stems of the capitals in your words, where your choices come from'),
    'The first of these is the best number available, not a precise one: it rests on few letters, and they spread widely.'];
}
/* The two drawings as one SVG, at one scale on one baseline. Colours are the page's (currentColor and --pick). */
export function pairSvg(r, w = 320, h = 180) {
  const box = (S) => { const u = S.flat().map((p) => p[0]), v = S.flat().map((p) => p[1]); return [Math.min(...u), Math.max(...u), Math.min(0, ...v), Math.max(...v)]; };
  const A = box(r.plain), B = box(r.sheared), lo = Math.min(A[2], B[2]), hi = Math.max(A[3], B[3]), k = Math.min((h - 24) / (hi - lo || 1), (w / 2 - 20) / Math.max(A[1] - A[0], B[1] - B[0], 0.1)), y = (v) => (h + (hi + lo) * k) / 2 - v * k;
  const line = (S, x0, u0) => S.map((st) => `M${st.map(([u, v]) => `${(x0 + (u - u0) * k).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`).join('');
  const left = w / 4 - ((A[1] - A[0]) * k) / 2, right = (3 * w) / 4 - ((B[1] - B[0]) * k) / 2;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${r.ch}: as you wrote it, and turned to the system slant"><path d="M0 ${y(0).toFixed(1)}H${w}" stroke="currentColor" stroke-opacity=".25" fill="none"/><g fill="none" stroke-width="${Math.max(2, 0.1 * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"><path data-way="plain" d="${line(r.plain, left, A[0])}" stroke="currentColor"/><path data-way="sheared" d="${line(r.sheared, right, B[0])}" stroke="var(--pick)"/></g></svg>`;
}
