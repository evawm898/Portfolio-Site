#!/usr/bin/env node
/* What /hand#/picks says, from an exported file: the context slots each letter
   has in her words and how many clean examples each holds, and the letters she
   chose that the system slant turns most, each beside itself unturned.

     node tools/hand-target.mjs <export.json> [--letters=TFRS] [--sheet=<file.html>]

   Takes the full backup (em-hand): the letters she chose are in its settings. Her words are cut again by the code here.
   --sheet writes the slant pairs as a page of drawings. Nothing is changed anywhere. About a minute for 600 written words. */
import fs from 'fs';
import { coverageOf } from '../hand-coverage.js';
import { learnModels } from '../hand-models.js';
import { withoutRepeats } from '../hand-samples.js';
import { glyphsOnScale, systemFromStore, unitOf } from '../hand-choose.js';
import { slotsOf, slotsReport, slotText } from '../hand-slots.js';
import { shearedPicks, shearText, pairSvg, capSlantBasis, basisText, SHEAR_SHOWN } from '../hand-shear.js';

const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--')), opt = (k, or) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : or; };
if (!file) { console.error('usage: node tools/hand-target.mjs <export.json> [--letters=TFRS] [--sheet=<file.html>]'); process.exit(2); }
const doc = JSON.parse(fs.readFileSync(file, 'utf8')), s = doc.settings || {}, calibrations = s.calibrations || {};
const specimens = (doc.specimens || []).map((sp) => withoutRepeats({ ...sp, repsAsked: sp.repsAsked || 4 })), attempts = doc.attempts || [];
const models = await learnModels(specimens), cov = coverageOf(specimens.map((sp) => ({ ...sp, glyphs: null })), models), by = new Map();
for (const g of glyphsOnScale(cov.glyphs, calibrations)) { if (!by.has(g.rec.ch)) by.set(g.rec.ch, []); by.get(g.rec.ch).push(g); }
console.log('Context slots (clean examples, the neighbours, the words):');
for (const ch of opt('letters', 'TFRS')) console.log(slotsReport(ch, slotsOf(by.get(ch) || [], cov.classes)).join('\n'));
const sys = systemFromStore({ attempts, specimens, calibrations }), rows = shearedPicks(s.targetPicks, s.targetSlots), basis = basisText(capSlantBasis(sys.natural, by, unitOf));
console.log(`\n${Object.keys(s.targetPicks || {}).length} letters chosen; ${rows.length} of them turned ${SHEAR_SHOWN}° or more:`);
for (const r of rows) console.log(`  ${r.ch}${r.key ? ` (${slotText(r.key)})` : ''}${r.word ? ` from “${r.word}”` : ''}: ${shearText(r)}`);
console.log(`\n${basis.join('\n')}`);
const sheet = opt('sheet');
if (sheet) {
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  fs.writeFileSync(sheet, `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Sheared picks</title><style>body{background:#060707;color:#E8ECEC;font:14px/1.5 monospace;margin:24px;--pick:#2fa3a3}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}figure{margin:0;border:1px solid #333;padding:10px}svg{display:block;width:100%}</style><p>Left: as written. Right: turned to the system slant. Same height.</p><main>${rows.map((r) => `<figure>${pairSvg(r)}<figcaption>${esc(r.ch)}${r.word ? ` from “${esc(r.word)}”` : ''}: ${esc(shearText(r))}</figcaption></figure>`).join('')}</main>${basis.map((t) => `<p>${esc(t)}</p>`).join('')}`);
  console.log(`\n${sheet} written`);
}
