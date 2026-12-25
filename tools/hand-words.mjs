#!/usr/bin/env node
/* What /hand#/capture says, from an exported file: the letters cut out of her
   words and how many cuts are flagged, what is still uncovered, what her own
   variance says about how many examples a cell needs, and the next words.

     node tools/hand-words.mjs <export.json> [--words=24] [--flagged] [--letters]

   Takes the full backup (em-hand) or the specimen export (em-hand-specimens).
   --flagged lists every flagged letter with its reason; --letters every letter's measured exit and entry. */
import fs from 'fs';
import { vocabulary, coverageOf, proposeWords, coverageState, adviseN, stateLine, cutLine, adviceLine, cellText } from '../hand-coverage.js';
import { WORD_TIERS } from '../hand-words.js';
import { FLAGS } from '../hand-cut.js';
import { classReport, wayText } from '../hand-context.js';
import { letterName } from '../hand-variants.js';

const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/hand-words.mjs <export.json> [--words=24] [--flagged]'); process.exit(2); }
const doc = JSON.parse(fs.readFileSync(file, 'utf8')), s = doc.settings || {};
const specimens = (doc.specimens || []).map((sp) => ({ ...sp, repsAsked: sp.repsAsked || 4 }));
const cov = coverageOf(specimens), vocab = vocabulary(WORD_TIERS, { struck: s.wordsStruck, added: s.wordsAdded, classes: cov.classes });
const st = coverageState(vocab, cov), n = Number((args.find((a) => a.startsWith('--words=')) || '=24').split('=')[1]);
console.log(`${specimens.length} specimens, ${cov.words.size} different words.\n\n${cutLine(cov.cut)}\n\n${stateLine(st)}.\n\n${adviceLine(adviseN(cov))}\n`);
const cr = classReport(cov.classes);
console.log(`Context classes. ${cr.head}`);
for (const [title, rows] of [['left at', cr.exits], ['entered at', cr.entries]]) for (const c of rows) console.log(`  ${title} ${c.text}: ${c.letters.join(' ')}${c.note ? ` (${c.note})` : ''}`);
for (const x of cr.notes) console.log(`  ${x}`);
if (args.includes('--letters')) for (const [title, rows] of [['exit', cov.classes.exit.rows], ['entry', cov.classes.entry.rows]]) for (const r of rows) console.log(`  ${title} ${r.ch} ${r.h.toFixed(2)}${r.dir == null ? '' : ` ${Math.round(r.dir)}° ${wayText(r.dir)}`} [${r.n}]${r.marks ? ` ${r.marks} with a mark left out` : ''}`);
console.log(`\nNext ${n} words: ${proposeWords(vocab, cov, n).map((x) => x.w).join(' ')}\n`);
for (const l of st.letters) console.log(`${letterName(l.ch).padEnd(12)} ${l.full} of ${l.total} covered${l.missing.length ? `; commonest missing: ${l.missing.slice(0, 3).map((c) => `${cellText(c.key, cov.classes)} (${c.have} of ${st.target})`).join(' · ')}` : ''}`);
if (args.includes('--flagged')) for (const g of cov.glyphs) if (g.rec.flagged) console.log(`flagged: ${g.rec.word}, repetition ${g.rec.rep + 1}, letter ${g.rec.i + 1} (${g.rec.ch}): ${g.rec.why.map((w) => FLAGS[w]).join('; ')}`);
