#!/usr/bin/env node
/* What /hand#/capture says, from an exported file: the letters cut out of her
   words and how many cuts are flagged, what is still uncovered, what her own
   variance says about how many examples a cell needs, and the next words.

     node tools/hand-words.mjs <export.json> [--words=24] [--flagged]

   Takes the full backup (em-hand) or the specimen export (em-hand-specimens).
   --flagged lists every flagged letter with its reason. */
import fs from 'fs';
import { vocabulary, coverageOf, proposeWords, coverageState, adviseN, stateLine, cutLine, adviceLine, cellText } from '../hand-coverage.js';
import { WORD_TIERS } from '../hand-words.js';
import { FLAGS } from '../hand-cut.js';
import { letterName } from '../hand-variants.js';

const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/hand-words.mjs <export.json> [--words=24] [--flagged]'); process.exit(2); }
const doc = JSON.parse(fs.readFileSync(file, 'utf8')), s = doc.settings || {};
const specimens = (doc.specimens || []).map((sp) => ({ ...sp, repsAsked: sp.repsAsked || 4 }));
const cov = coverageOf(specimens), vocab = vocabulary(WORD_TIERS, { struck: s.wordsStruck, added: s.wordsAdded });
const st = coverageState(vocab, cov), n = Number((args.find((a) => a.startsWith('--words=')) || '=24').split('=')[1]);
console.log(`${specimens.length} specimens, ${cov.words.size} different words.\n\n${cutLine(cov.cut)}\n\n${stateLine(st)}.\n\n${adviceLine(adviseN(cov))}\n`);
console.log(`Next ${n} words: ${proposeWords(vocab, cov, n).map((x) => x.w).join(' ')}\n`);
for (const l of st.letters) console.log(`${letterName(l.ch).padEnd(12)} ${l.full} of ${l.total} covered${l.missing.length ? `; commonest missing: ${l.missing.slice(0, 3).map((c) => `${cellText(c.key)} (${c.have} of ${st.target})`).join(' · ')}` : ''}`);
if (args.includes('--flagged')) for (const g of cov.glyphs) if (g.rec.flagged) console.log(`flagged: ${g.rec.word}, repetition ${g.rec.rep + 1}, letter ${g.rec.i + 1} (${g.rec.ch}): ${g.rec.why.map((w) => FLAGS[w]).join('; ')}`);
