/* hand-lifts.js — where the pen leaves the paper inside her words. Pure: no
   DOM, no storage. Read docs/hand-samples-and-sheets-plan.md first.

   HOW MANY. A written word's lifts are its strokes less one, dots and crossbars
   left out (hand-read.js says which strokes those are): a word is JOINED when
   there are none. Beside it, every time the pen leaves the paper, dots and
   crossbars counted.

   BETWEEN WHICH LETTERS. From the cuts (hand-cut.js): a lift between two letters
   is a cut whose kind is 'lift'. A word that could not be cut has lifts but no
   pairs, and a lift inside a letter is counted with that letter. The copies of a
   word on one sheet are written one after another and tend to be built alike, so
   a pair says how many DIFFERENT words it was lifted in and written in. */

import { writtenWords } from './hand-models.js';
import { glyphRecords, isWordSpecimen } from './hand-cut.js';

const tally = (l) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return new Map([...m].sort((a, b) => a[0] - b[0])); };
/* specimens → { words, joined, lifts, perWord: Map lifts → words, everyTime: Map → words, between, inside, uncut, bounds,
     pairs: [{ pair, n, lifted, doubtful, inWords, ofWords }], letters: [{ ch, n, lifts, doubtful }],
     sheets: [{ word, n, lifted }] }. `doubtful`: a cut beside it is flagged, so the place is less sure. */
export function liftReport(specimens, models = null) {
  const written = writtenWords(specimens).filter((w) => !w.out), liftsOf = (w) => w.ink.splits[0].main.length - 1, lifts = written.map(liftsOf);
  const pairs = new Map(), letters = new Map(), out = { between: 0, inside: 0, uncut: 0, uncutWords: 0, bounds: 0 };
  for (const sp of specimens.filter(isWordSpecimen)) {
    const reps = new Map();
    for (const g of glyphRecords(sp, models)) { if (!reps.has(g.rep)) reps.set(g.rep, []); reps.get(g.rep).push(g); }
    for (const w of written.filter((x) => x.sp === sp)) {
      const gs = reps.get(w.k);
      if (!gs || gs.some((g) => !g.pieces.length)) { out.uncut += liftsOf(w); out.uncutWords++; continue; }
      gs.forEach((g, i) => {
        const l = letters.get(g.ch) || { ch: g.ch, n: 0, lifts: 0, doubtful: 0 }, own = new Set(g.pieces.slice(0, g.pieces.length - (g.marks || 0)).map((p) => p.stroke)).size - 1;
        l.n++; l.lifts += own; out.inside += own; if (g.flagged) l.doubtful += own;
        letters.set(g.ch, l);
        const next = gs[i + 1];
        if (!next) return;
        const p = pairs.get(g.ch + next.ch) || { pair: g.ch + next.ch, n: 0, lifted: 0, doubtful: 0, in: new Set(), of: new Set() };
        p.n++; p.of.add(sp.text); out.bounds++;
        if (g.exit.kind === 'lift') { p.lifted++; p.in.add(sp.text); out.between++; if (g.flagged || next.flagged) p.doubtful++; }
        pairs.set(p.pair, p);
      });
    }
  }
  const sheets = new Map();
  written.forEach((w, i) => { const s = sheets.get(w.sp.id) || { word: w.text, n: 0, lifted: 0 }; s.n++; if (lifts[i]) s.lifted++; sheets.set(w.sp.id, s); });
  return { words: written.length, joined: lifts.filter((n) => !n).length, lifts: lifts.reduce((a, b) => a + b, 0), perWord: tally(lifts), everyTime: tally(written.map((w) => w.rep.strokes.length - 1)), ...out,
    pairs: [...pairs.values()].map(({ in: i, of, ...p }) => ({ ...p, inWords: [...i], ofWords: of.size })).sort((a, b) => b.lifted - a.lifted || b.lifted / b.n - a.lifted / a.n || (a.pair < b.pair ? -1 : 1)),
    letters: [...letters.values()].filter((l) => l.lifts).sort((a, b) => b.lifts - a.lifts || (a.ch < b.ch ? -1 : 1)), sheets: [...sheets.values()] };
}
const pc = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
export function liftText(r) {
  if (!r.words) return ['No written words.'];
  const dist = (m) => [...m].map(([k, n]) => `${k}: ${n} (${pc(n, r.words)})`).join(' · '), at = r.pairs.filter((p) => p.lifted), some = r.sheets.filter((s) => s.lifted), every = some.filter((s) => s.lifted === s.n);
  const rest = r.lifts - r.between - r.inside - r.uncut;
  return [
    `WHERE THE PEN LIFTS. ${r.words} written words, ${r.joined} of them (${pc(r.joined, r.words)}) in one stroke, dots and crossbars aside.`,
    `  lifts in a word, dots and crossbars aside — ${dist(r.perWord)}`,
    `  every time the pen leaves the paper — ${dist(r.everyTime)}`,
    `  ${r.lifts} lifts: ${r.between} between two letters (of ${r.bounds} places where one letter meets the next, ${pc(r.between, r.bounds)}), ${r.inside} inside a letter, ${r.uncut} in ${r.uncutWords} words that could not be cut.${rest > 0 ? ` The other ${rest} turned out to be a dot or a crossbar once the letters were known.` : ''}`,
    `  sheets: ${r.sheets.length - some.length} of ${r.sheets.length} have no lift at all; ${every.length} have one in every copy (${every.map((s) => s.word).join(', ') || 'none'}).`,
    `  pairs lifted between: ${at.length} of the ${r.pairs.length} seen.`,
    ...at.map((p) => `    ${p.pair}  ${p.lifted} of ${p.n} (${pc(p.lifted, p.n)}), in ${p.inWords.join(', ')}; written in ${p.ofWords} word${p.ofWords === 1 ? '' : 's'}${p.doubtful ? `; ${p.doubtful} beside a doubtful cut` : ''}`),
    ...(r.letters.length ? [`  inside a letter: ${r.letters.map((l) => `${l.ch} ${l.lifts} of ${l.n}${l.doubtful ? ` (${l.doubtful} doubtful)` : ''}`).join(' · ')}`] : []),
  ];
}
