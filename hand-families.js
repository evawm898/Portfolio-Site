/* hand-families.js — are the letters she builds on a straight stem and those
   she builds with an arch or a bowl written at two slants, or only read at two?
   Pure: no DOM, no storage. Read docs/hand-two-slants-plan.md first.

   IT CHANGES NOTHING. Eva, Jan 1: i f r h l j t k lean about 31, m p a d n b q u
   about 24, and one target of 27.7 would turn both groups the wrong way. Either
   that is how she writes, or the reader takes the shoulder of an arch for part
   of its stem. Four comparisons, each read both ways (the whole stem, as the
   slant is worked out now, and its middle half, which leaves the shoulder and
   the foot out):
     l t i against m n            construction nobody would argue about
     the same inside one word, written once    so no day, sheet or word can make the difference
     h k l t against b d          all tall, all pulled straight down with no shoulder: the reader's fault cannot reach them
     an h against itself          its stem against its own arch, a tenth of a second apart
   What is left by the middle half is in the writing. */

import { stemOf, downsOf } from './hand-stand.js';
import { median } from './hand-catalogue.js';
import { targetOf, eachVote, wouldTurn, votes, isCap, STEM } from './hand-slant.js';

export const MID = 'stem-3';                               // the middle half of the stem (hand-stand.js)
export const STRAIGHT = 'ifrhljtk', CURVED = 'mpadnbqu';   // Eva's two groups
/* A y goes down twice like a u. It has no vote and is not turned; this is only what it would be turned by. */
export const familyOf = (ch) => (STRAIGHT.includes(ch) ? 'straight' : CURVED.includes(ch) || ch === 'y' ? 'curved' : null);
const ARCH_LEAST = 0.35;                                   // x-heights an arch's own way down has to be to be read

/* Every stem that votes, read both ways: [{ ch, from, copy: one writing of one word | null, whole, mid, arch: an h's own arch { whole, mid } | null }] */
export function stemsOf(natural, glyphs, unitOf) {
  const out = [];
  eachVote(natural, glyphs, unitOf, (ch, unit, from, g) => {
    const ink = unit && unit.strokes.map((s) => s.uv), s = ink && stemOf(ink, ch, STEM);
    if (!s) return;
    const downs = ch === 'h' ? downsOf(ink) : [], k = downs.findIndex((r) => Math.abs(r.len - s.stems[0].len) < 1e-9), arch = k >= 0 ? downs.slice(k + 1).filter((r) => r.len >= ARCH_LEAST).pop() : null;
    out.push({ ch, from, copy: g ? `${g.sp.id}/${g.rec.rep}` : null, whole: s.lean, mid: stemOf(ink, ch, MID).lean, arch: arch ? { whole: arch.lean, mid: arch.mid } : null });
  });
  return out;
}
/* One set of letters against another: { a, b: { whole, mid, n }, whole, mid: a less b } */
function against(stems, one, other) {
  const part = (set) => { const l = stems.filter((x) => set.includes(x.ch)); return { n: l.length, whole: median(l.map((x) => x.whole)), mid: median(l.map((x) => x.mid)) }; };
  const a = part(one), b = part(other), less = (k) => (a.n && b.n ? a[k] - b[k] : null);
  return { one, other, a, b, whole: less('whole'), mid: less('mid') };
}
const CLEAR = 1;                                           // degrees: less is no lean to speak of
const mean = (l) => l.reduce((a, x) => a + x, 0) / l.length;
const middle = (diffs) => ({ n: diffs.length, whole: median(diffs.map((d) => d.whole)), mid: median(diffs.map((d) => d.mid)), more: diffs.filter((d) => d.mid > CLEAR).length });
/* The same inside each writing of a word that holds both: the middle of the differences, and in how many the first lean more. */
function withinWords(stems, one, other) {
  const by = new Map();
  for (const x of stems) if (x.copy) by.set(x.copy, [...(by.get(x.copy) || []), x]);
  return { one, other, ...middle([...by.values()].map((l) => [l.filter((x) => one.includes(x.ch)), l.filter((x) => other.includes(x.ch))]).filter(([a, b]) => a.length && b.length)
    .map(([a, b]) => ({ whole: mean(a.map((x) => x.whole)) - mean(b.map((x) => x.whole)), mid: mean(a.map((x) => x.mid)) - mean(b.map((x) => x.mid)) }))) };
}
/* → { letters: [{ ch, family, n, whole, mid }] by lean, tests: { plain, word, groupsInWords, tall, h, groups },
       one, two: for each way of reading (STEM, MID), what wouldTurn takes: { lower | straight, curved, capital, of(ch) } } */
export const twoSlants = (natural, glyphs, unitOf) => compare(stemsOf(natural, glyphs, unitOf));
/* The same from the letter list (hand-index.js): her words only. null from a list that does not hold the middle half. The list does not hold an h's arch read whole, so that comparison is left out. */
export function twoFromList(glyphs) {
  const l = [...glyphs].filter(([ch]) => votes(ch)).flatMap(([ch, rows]) => rows.filter((g) => !g.rec.flagged && g.lean != null && g.mid != null)
    .map((g) => ({ ch, from: 'words', copy: `${g.sp.id}/${g.rec.rep}`, whole: g.lean, mid: g.mid, arch: null })));
  return l.length ? compare(l) : null;
}
function compare(all) {
  const stems = all.filter((x) => !isCap(x.ch)), caps = all.filter((x) => isCap(x.ch));
  const t = (l, def) => targetOf(l.map((x) => ({ ch: x.ch, from: x.from, lean: def === MID ? x.mid : x.whole })), def), group = (f) => stems.filter((x) => familyOf(x.ch) === f);
  const made = (def) => {
    const lower = t(stems, def), capital = t(caps, def), straight = t(group('straight'), def), curved = t(group('curved'), def), cap = (ch, low) => (isCap(ch) ? capital : low);
    return { one: { lower, capital, of: (ch) => cap(ch, lower) }, two: { straight, curved, capital, of: (ch) => cap(ch, familyOf(ch) === 'straight' ? straight : familyOf(ch) === 'curved' ? curved : lower) } };
  };
  const whole = made(STEM), mid = made(MID);
  return {
    n: stems.length,
    letters: [...new Set(stems.map((x) => x.ch))].map((ch) => { const l = stems.filter((x) => x.ch === ch); return { ch, family: familyOf(ch), n: l.length, whole: median(l.map((x) => x.whole)), mid: median(l.map((x) => x.mid)) }; }).sort((a, b) => b.mid - a.mid),
    tests: { plain: against(stems, 'lti', 'mn'), word: withinWords(stems, 'lti', 'mn'), groupsInWords: withinWords(stems, STRAIGHT, CURVED), tall: against(stems, 'hklt', 'bd'),
      h: middle(stems.filter((x) => x.arch).map((x) => ({ whole: x.whole - x.arch.whole, mid: x.mid - x.arch.mid }))), groups: against(stems, STRAIGHT, CURVED) },
    one: { [STEM]: whole.one, [MID]: mid.one }, two: { [STEM]: whole.two, [MID]: mid.two },
  };
}
/* Every choice under both: [{ ch, family, state, word, now, whole, mid: its stem read each way, one, two: { [STEM], [MID] } its turn }] */
export function bothTurns(picks, t) {
  const rows = (x, def) => new Map(wouldTurn(picks, x[def]).map((r) => [r.ch, r])), a = rows(t.one, STEM), b = rows(t.one, MID), c = rows(t.two, STEM), d = rows(t.two, MID);
  return [...a.values()].map((r) => ({ ch: r.ch, family: isCap(r.ch) ? 'capital' : familyOf(r.ch), state: r.state, word: r.word, now: r.now, whole: r.lean, mid: b.get(r.ch).lean,
    one: { [STEM]: r.would, [MID]: b.get(r.ch).would }, two: { [STEM]: c.get(r.ch).would, [MID]: d.get(r.ch).would } }));
}

/* ---------------------------------------------------------------- in words */
const d1 = (x) => (x == null ? '—' : x.toFixed(1)), sg = (x) => (x == null ? '—' : `${x >= 0 ? '+' : ''}${x.toFixed(1)}°`), sp = (s) => [...s].join(' ');
const more = (x) => (x == null ? '—' : `${d1(Math.abs(x))}° ${x < 0 ? 'less' : 'more'}`), OFF = 0.5, OFF_H = 2;
const pair = (name, r) => (r.whole == null ? `${name}: not enough written yet.` : `${name}: ${d1(r.a.whole)}° and ${d1(r.b.whole)}° read whole, ${d1(r.whole)}° apart; by the middle half ${d1(r.a.mid)}° and ${d1(r.b.mid)}°, ${d1(r.mid)}° apart (${r.a.n} and ${r.b.n} stems).`);
const same = (name, r, unit) => (r.n ? `${name}: ${more(r.whole)} read whole, ${more(r.mid)} by the middle half; the first leans more, by over a degree, in ${r.more} of ${r.n} ${unit} (${Math.round((100 * r.more) / r.n)}%).` : `${name}: none to compare yet.`);
export function testText({ tests: q }) {
  const g = q.groups, kept = g.whole >= 4 * OFF ? Math.round((100 * g.mid) / g.whole) : null;
  return [
    'Each stem is read twice. Whole: the way the slant above is worked out, from where the pen turns down to where it turns up or along. By its middle half: the same stroke without its first and last quarter, so without the shoulder of an arch or the curve of a foot. What is left by the middle half is in your writing, not in the reading.',
    `How exact that is: on test words, joined and made at one slant, the two groups came out within ${OFF}° of each other by the middle half, and the stem of an h up to ${OFF_H}° more leaning than its arch. A gap well over that is yours.`,
    pair(`Straight against arch: ${sp('lti')} and ${sp('mn')}`, q.plain),
    same(`The same inside one word, written once: ${sp('lti')} against ${sp('mn')}`, q.word, 'words'),
    pair(`Tall stems only, none with a shoulder: ${sp('hklt')} and ${sp('bd')}`, q.tall),
    same('Inside one letter: the stem of your h against its own arch', q.h, 'h’s'),
    pair('The two groups whole', g),
    same('The two groups inside one word, written once', q.groupsInWords, 'words'),
    ...(kept == null ? ['The two groups are written at one slant, or near enough: there is no gap between them to explain.'] : [`So of the ${d1(g.whole)}° between the groups, ${d1(g.whole - g.mid)}° is the reading and ${d1(g.mid)}° (${kept}%) is the writing.`]),
  ];
}
const slantOfTarget = (t) => (t.n ? `${d1(t.slant)}° (${t.n} stems, half of them between ${d1(t.half[0])}° and ${d1(t.half[1])}°)` : 'nothing to read yet');
export function targetsText(t) {
  const say = (def, how) => `${how}. One slant: ${slantOfTarget(t.one[def].lower)}. Two: ${sp(STRAIGHT)} ${slantOfTarget(t.two[def].straight)}; ${sp(CURVED)} ${slantOfTarget(t.two[def].curved)}. Capitals, either way: ${slantOfTarget(t.one[def].capital)}.`;
  return [say(MID, 'By the middle half'), say(STEM, 'Read whole'), `Letter by letter, most leaning first, by the middle half (read whole): ${t.letters.map((r) => `${r.ch} ${d1(r.mid)}° (${d1(r.whole)}°)`).join(', ')}.`];
}
const turning = (r) => r.state === 'turn' && r.one[MID] != null && r.two[MID] != null;
export function sizesText(rows) {
  const l = rows.filter((r) => turning(r) && r.family !== 'capital'), size = (k) => median(l.map((r) => Math.abs(r[k][MID])));
  return l.length ? `Of ${l.length} small letters, ${l.filter((r) => Math.abs(r.two[MID]) < Math.abs(r.one[MID])).length} would be turned less with two slants than with one. The middle turn is ${d1(size('one'))}° with one and ${d1(size('two'))}° with two.` : 'No small letter you have chosen has a stem to turn.';
}
const WHY = { round: 'no stem; left as you wrote it', diagonal: 'built on diagonals; left as you wrote it', none: 'no stem in the one you chose; left as you wrote it' };
/* A row: [its group, its stem, turned today, with one slant, with two]. */
export const bothSays = (r, def = MID) => [r.family || '', r.mid == null ? 'none' : `${d1(def === MID ? r.mid : r.whole)}°`, r.now == null ? 'not turned' : sg(r.now), ...(WHY[r.state] ? [WHY[r.state], ''] : [`${sg(r.one[def])}${r.state === 'held' ? ' if you say so' : ''}`, `${sg(r.two[def])}${r.state === 'held' ? ' if you say so' : ''}`])];
export const bothText = (rows) => rows.map((r) => (WHY[r.state] ? `  ${r.ch}: ${WHY[r.state]}` : `  ${r.ch} (${r.family}${r.state === 'held' ? ', held' : ''}): stem ${d1(r.mid)}°, read whole ${d1(r.whole)}° | today ${r.now == null ? 'not turned' : sg(r.now)} | one slant ${sg(r.one[MID])}, read whole ${sg(r.one[STEM])} | two slants ${sg(r.two[MID])}, read whole ${sg(r.two[STEM])}`));
