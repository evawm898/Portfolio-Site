#!/usr/bin/env node
/* What /hand#/capture says, from an exported file: the letters cut out of her
   words and how many cuts are flagged, what is still uncovered, what her own
   variance says about how many examples a cell needs, and the next words.

     node tools/hand-words.mjs <export.json> [<another export.json> …] [--words=24] [--cuts] [--passes] [--flagged] [--letters]

   Takes the full backup (em-hand) or the specimen export (em-hand-specimens); of several files each specimen and
   attempt counts once. Her letters are learned and the words cut again by the code here, whatever cut the file holds
   (her own corrections in it are kept). About a minute for 600 written words.
   Where the pen lifts, and between which letters, is always printed (hand-lifts.js).
   --cuts prints each letter's width cut out of words beside the same letter written alone (always asked for by a re-cut).
   --passes cuts every word after each pass of the learning too, and prints the flagged share (several minutes).
   --flagged lists every flagged letter with its reason; --letters every letter's measured exit and entry. */
import fs from 'fs';
import { vocabulary, coverageOf, nextWords, capitalsState, lettersHeld, LETTER_N, CAPITAL_WORDS, coverageState, adviseN, stateLine, cutLine, adviceLine, cellText } from '../hand-coverage.js';
import { WORD_TIERS } from '../hand-words.js';
import { FLAGS, cutReport, aloneText, cutSummary } from '../hand-cut.js';
import { learnModels, writtenWords } from '../hand-models.js';
import { cutWord } from '../hand-cut.js';
import { widthsAlone } from '../hand-alone.js';
import { calibrationOf } from '../hand-device.js';
import { classReport, wayText } from '../hand-context.js';
import { letterName } from '../hand-variants.js';
import { withoutRepeats } from '../hand-samples.js';
import { unusable } from '../hand-quarantine.js';
import { liftReport, liftText } from '../hand-lifts.js';

const args = process.argv.slice(2), files = args.filter((a) => !a.startsWith('--'));
if (!files.length) { console.error('usage: node tools/hand-words.mjs <export.json> [--words=24] [--flagged]'); process.exit(2); }
const docs = files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), s = docs[docs.length - 1].settings || {};
const once = (lists) => [...new Map(lists.flat().map((x) => [x.id, x])).values()];
const specimens = once(docs.map((d) => d.specimens || [])).map((sp) => withoutRepeats({ ...sp, repsAsked: sp.repsAsked || 4 })), attempts = once(docs.map((d) => d.attempts || []));
const dropped = specimens.reduce((a, sp) => a + (sp.repeats || 0), 0);
if (dropped) console.log(`${dropped} samples are the same pen event handed over twice, and are left out (hand-samples.js).`);
const aside = specimens.filter(unusable).length;
if (aside) console.log(`${aside} sheets do not hold the letter they are filed under, and are not read (hand-quarantine.js).`);
const before = cutSummary(specimens.flatMap((sp) => sp.glyphs || [])), written = writtenWords(specimens), pc = (x) => `${(100 * x).toFixed(1)}%`;
const shareWith = (letters) => cutSummary(written.flatMap((w) => cutWord(w.rep.strokes, w.text, w.k, letters, w.mine)));
const models = await learnModels(specimens, { after: args.includes('--passes') ? (p, letters) => { const c = shareWith(letters); console.log(`after pass ${p + 1}: ${pc(c.share)} of ${c.glyphs} letters flagged, ${c.failed} of ${c.reps} words not cut`); } : null });
console.log(`${liftText(liftReport(specimens, models)).join('\n')}\n`);
const cov = coverageOf(specimens.map((sp) => ({ ...sp, glyphs: null })), models), vocab = vocabulary(WORD_TIERS, { struck: s.wordsStruck, added: s.wordsAdded, classes: cov.classes });
const st = coverageState(vocab, cov), n = Number((args.find((a) => a.startsWith('--words=')) || '=24').split('=')[1]);
console.log(`${specimens.length} specimens, ${cov.words.size} different words.\n\n${cutLine(cov.cut)}\n\n${stateLine(st)}.\n\n${adviceLine(adviseN(cov))}\n`);
if (args.includes('--cuts')) {
  const alone = widthsAlone({ specimens, attempts }, models);
  console.log(`As stored in the file: ${before.glyphs} letters, ${before.flagged} flagged (${before.glyphs ? (100 * before.share).toFixed(0) : 0}%). Letters written alone to compare with: ${[...alone.values()].reduce((a, l) => a + l.n, 0)} of ${alone.size} letters.\n`);
  const f = (x, d = 2) => (x == null ? '—' : x.toFixed(d)), row = (c) => c.map((x, i) => String(x).padStart(i ? 9 : 12)).join('');
  console.log(row(['letter', 'n', 'flagged', 'width', 'mm', 'spread', 'least', 'most', 'alone', 'like it', 'spread', 'ratio']));
  for (const r of cutReport(cov.glyphs, alone, (sp) => calibrationOf(sp, s.calibrations || docs[docs.length - 1].calibration?.screens || {}).pxPerMm || sp.surface.pxPerMm)) console.log(row([letterName(r.ch), r.n, `${Math.round((100 * r.flagged) / r.n)}%`, f(r.body), f(r.mm), f(r.spread), f(r.low), f(r.high), f(r.alone), aloneText(r), f(r.aloneSpread), f(r.ratio)]));
  console.log('widths in x-heights of the ruling, upright, from cut to cut (half the joins on), measured alike in words and alone, of the letters kept; spread = standard deviation over mean, within first / inside / last letters; like it = how many of the letters written alone look like that letter in your words, the only ones compared (? = no word to tell by)\n');
}
const cr = classReport(cov.classes);
console.log(`Context classes. ${cr.head}`);
for (const [title, rows] of [['left at', cr.exits], ['climbs to', cr.entries]]) for (const c of rows) console.log(`  ${c.lifted ? '' : `${title} `}${c.text}: ${c.letters.join(' ')}${c.note ? ` (${c.note})` : ''}`);
for (const x of cr.notes) console.log(`  ${x}`);
if (args.includes('--letters')) for (const [title, rows] of [['exit', cov.classes.exit.rows], ['entry', cov.classes.entry.rows]]) for (const r of rows) console.log(`  ${title} ${r.ch} ${r.h.toFixed(2)}${r.dir == null ? '' : ` ${Math.round(r.dir)}° ${wayText(r.dir)}`} [${r.n}]${r.lifts ? ` ${r.lifts} with the pen lifted` : ''}`);
const next = nextWords(vocab, cov, { struck: s.wordsStruck || [], limit: n }), caps = capitalsState(vocab, cov);      // the page's own order
const WHY = { asked: 'asked for by name', capital: 'the capitals pass', letter: 'letters hardly written', context: 'letters in context' };
console.log(`\nNext ${n} words. ${Object.entries(WHY).map(([k, t]) => [t, next.filter((x) => x.why === k).map((x) => x.w)]).filter(([, l]) => l.length).map(([t, l]) => `${t}: ${l.join(' ')}`).join(' · ')}\nCapitals: ${caps.done} of ${caps.of} have begun ${CAPITAL_WORDS} words; ${caps.words} words to go.\n`);
console.log(`Clean examples in words: ${[...lettersHeld(cov)].sort((x, y) => x[1] - y[1]).map(([ch, k]) => `${ch} ${k}`).join(' ')}; ${LETTER_N} make a letter ready to choose.\n`);
for (const l of st.letters) console.log(`${letterName(l.ch).padEnd(12)} ${l.full} of ${l.total} covered${l.missing.length ? `; commonest missing: ${l.missing.slice(0, 3).map((c) => `${cellText(c.key, cov.classes)} (${c.have} of ${st.target})`).join(' · ')}` : ''}`);
if (args.includes('--flagged')) for (const g of cov.glyphs) if (g.rec.flagged) console.log(`flagged: ${g.rec.word}, repetition ${g.rec.rep + 1}, letter ${g.rec.i + 1} (${g.rec.ch}): ${g.rec.why.map((w) => FLAGS[w]).join('; ')}`);
