/* hand-slant.js — the slant her letters are turned to, worked out again from
   STEMS ONLY over everything she has written, and what each choice would be
   turned by under it. Pure: no DOM, no storage. Read
   docs/hand-slant-target-plan.md first.

   IT CHANGES NOTHING. The slant in use (hand-choose.js sys.slant, sys.capSlant)
   was read from whole letters, bowls and all, while each letter's own lean is
   read from its stem. Two different measurements: a letter can lean exactly as
   she writes it and still be turned. Here both sides are the stem, read one way
   (STEM), and a letter with no stem does not vote. */

import { stemOf, STEM_DEFS, IN_USE, WHOLE } from './hand-stand.js';
import { median } from './hand-catalogue.js';

export const STEM = 'stem-2';                       // the measurement this target is made of
/* Built on diagonals: what stemOf finds in them is an arm (on test writing of a known slant, a v is read 18 degrees off,
   a w 12, an N 22, an X 22, where a stem is read within one or two). k and K are not here: theirs is a real stem. */
export const NO_STEM = 'vwxyzAMNVWXYZ';
/* On the page's older list of letters never turned (hand-catalogue.js DIAGONAL), with a downstroke that could be followed.
   Whether they turn is Eva's to say. */
export const HELD = 'kKMNyY';
export const votes = (ch) => /^[A-Za-z]$/.test(ch) && !NO_STEM.includes(ch) && !STEM_DEFS[STEM].round.includes(ch);
export const isCap = (ch) => ch !== ch.toLowerCase();
const at = (s, p) => { const x = (s.length - 1) * p, i = Math.floor(x); return s[i] + (x - i) * ((s[i + 1] ?? s[i]) - s[i]); };

/* leans: [{ ch, lean, from }] → { def, slant, n, half: [the middle half], most: [all but a tenth at each end], letters:
   [{ ch, n, slant }], byLetter: the middle of the letters' own middles, each letter counted once, from: { alone, words } } */
export function targetOf(leans, def = STEM) {
  const all = leans.map((x) => x.lean).sort((a, b) => a - b), by = new Map();
  for (const x of leans) { if (!by.has(x.ch)) by.set(x.ch, []); by.get(x.ch).push(x.lean); }
  const letters = [...by].map(([ch, l]) => ({ ch, n: l.length, slant: median(l) })).sort((a, b) => (a.ch < b.ch ? -1 : 1)), part = (f) => { const l = leans.filter((x) => x.from === f).map((x) => x.lean); return { n: l.length, slant: median(l) }; };
  return { def, slant: median(all), n: all.length, half: all.length ? [at(all, 0.25), at(all, 0.75)] : null, most: all.length ? [at(all, 0.1), at(all, 0.9)] : null, letters, byLetter: median(letters.map((r) => r.slant)), from: { alone: part('alone'), words: part('words') } };
}
/* Every stem she has written, each counted once. natural: sys.natural (letter → instances, `rec` the sheet they are on);
   glyphs: letter → the glyphs cut from her words (doubtful cuts do not count); unitOf: a glyph's unit. A sheet of words is
   read from its cut letters only. → { lower, capital, looked: how many letters that vote were looked at, none: how many of them had no stem } */
export function slantTargets(natural, glyphs, unitOf) {
  const leans = [];
  let looked = 0;
  eachVote(natural, glyphs, unitOf, (ch, unit, from) => { if (!unit) return; looked++; const s = stemOf(unit.strokes.map((st) => st.uv), ch, STEM); if (s) leans.push({ ch, lean: s.lean, from }); });
  return { lower: targetOf(leans.filter((x) => !isCap(x.ch))), capital: targetOf(leans.filter((x) => isCap(x.ch))), looked, none: looked - leans.length };
}
/* Every letter that votes, each once: add(ch, unit, 'alone' | 'words', the glyph or null). */
export function eachVote(natural, glyphs, unitOf, add) {
  const words = new Set([...glyphs.values()].flat().map((g) => g.sp.id));
  for (const [ch, l] of natural) if (votes(ch)) for (const x of l) if (!words.has(x.rec)) add(ch, x.unit, 'alone');
  for (const [ch, l] of glyphs) if (votes(ch)) for (const g of l) if (!g.rec.flagged) add(ch, unitOf(g), 'words', g);
}
/* The same from the letter list (hand-index.js): her words only, by the lean in its rows, read the way the file says. */
export function targetsFromList(glyphs, def) {
  const leans = [...glyphs].filter(([ch]) => votes(ch)).flatMap(([ch, l]) => l.filter((g) => !g.rec.flagged && g.lean != null).map((g) => ({ ch, lean: g.lean, from: 'words' })));
  return { lower: targetOf(leans.filter((x) => !isCap(x.ch)), def), capital: targetOf(leans.filter((x) => isCap(x.ch)), def) };
}

/* What a letter would be turned by: null unless it and the target were measured the same way. */
export const turnTo = (target, lean, def) => (target && target.slant != null && lean != null && target.def === def ? target.slant - lean : null);
/* Every choice: [{ ch, word, now: the turn it has (null: none), lean: its stem (null: none), would: its turn under the new
   target, its stem read the way the target was, state: 'turn' | 'held' | 'round' | 'diagonal' | 'none' }]. A held letter's `would` is what it would be, if she says so. */
export function wouldTurn(picks, targets) {
  return Object.values(picks || {}).filter((e) => e && e.ink && e.params).map((e) => {
    const ch = e.letter, t = targets.of ? targets.of(ch) : isCap(ch) ? targets.capital : targets.lower, def = t.def in STEM_DEFS ? t.def : STEM, s = NO_STEM.includes(ch) && !HELD.includes(ch) ? null : stemOf(e.ink, ch, def), held = HELD.includes(ch);
    const state = held && s ? 'held' : STEM_DEFS[STEM].round.includes(ch) ? 'round' : NO_STEM.includes(ch) ? 'diagonal' : s ? 'turn' : 'none';
    const reads = state === 'turn' || state === 'held';
    return { ch, word: e.word || null, now: e.params.sheared ? e.params.shearDeg : null, lean: reads ? s.lean : null, would: reads ? turnTo(t, s.lean, def) : null, state };
  });
}

/* ---------------------------------------------------------------- in words */
const d1 = (x) => (x == null ? '—' : x.toFixed(1)), sg = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}°`;
const READ = { [WHOLE]: 'from whole letters, curves and all', 'stem-1': 'by the stem', 'stem-2': 'by the stem', 'stem-3': 'by the middle half of the stem' };
const SAYS = { round: 'no stem; left as you wrote it', diagonal: 'built on diagonals; left as you wrote it', none: 'no stem in the one you chose; left as you wrote it' };
export const turnSays = (r) => [r.lean == null ? 'none' : `${d1(r.lean)}°`, r.now == null ? 'not turned' : sg(r.now), r.state === 'turn' ? (r.would == null ? '—' : sg(r.would)) : r.state === 'held' ? `${r.would == null ? '—' : sg(r.would)} if you say so; not turned until then` : SAYS[r.state]];
function oneText(what, t, was) {
  if (!t.n) return `${what}: no stem read yet.`;
  const f = t.from;
  return `${what}: ${d1(t.slant)}°, the middle of ${t.n} stems${f.alone.n && f.words.n ? ` (${f.words.n} in words, middle ${d1(f.words.slant)}°; ${f.alone.n} written alone, middle ${d1(f.alone.slant)}°)` : ''}. Half of them lie between ${d1(t.half[0])}° and ${d1(t.half[1])}°, and eight in ten between ${d1(t.most[0])}° and ${d1(t.most[1])}°. Counting each letter once: ${d1(t.byLetter)}°, from ${t.letters.length} letters.${was == null ? '' : ` In use today: ${d1(was)}°.`} Letter by letter: ${t.letters.map((r) => `${r.ch} ${d1(r.slant)}° (${r.n})`).join(', ')}.`;
}
export function targetText(t, sys) {
  return [`Your slant worked out again from stems only. Letters with no stem do not count: ${[...STEM_DEFS[STEM].round].join(' ')}, and ${[...NO_STEM].join(' ')}, built on diagonals. Nothing below has been applied.`,
    oneText('Lowercase', t.lower, sys && sys.slant), oneText('Capitals', t.capital, sys && sys.capSlant),
    ...(t.looked ? [`${t.looked} letters that can have a stem were looked at; ${t.none} had none to read.`] : []),
    `Measured as “${t.lower.def}”. The slant in use was measured as “${IN_USE.target}” (${READ[IN_USE.target]}), and your letters as “${IN_USE.letters}” (${READ[IN_USE.letters]}).${IN_USE.target === IN_USE.letters ? '' : ' Those two are not the same measurement, which is the fault.'}`];
}
export function turnsText(rows) {
  const both = rows.filter((r) => r.state === 'turn' && r.now != null && r.would != null), mid = (k) => median(both.map((r) => Math.abs(r[k])));
  return both.length ? `Of ${both.length} letters turned today, ${both.filter((r) => Math.abs(r.would) < Math.abs(r.now)).length} would be turned less and ${both.filter((r) => Math.abs(r.would) > Math.abs(r.now)).length} more. The middle turn goes from ${d1(mid('now'))}° to ${d1(mid('would'))}°.` : 'None of your choices is turned today.';
}
