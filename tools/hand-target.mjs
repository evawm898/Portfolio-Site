#!/usr/bin/env node
/* What /hand#/picks says, from an exported file: the context slots each letter
   has in her words and how many clean examples each holds, and the letters she
   chose that the system slant turns most, each beside itself unturned.

     node tools/hand-target.mjs <file.json> [<file.json> …] [--letters=tfrs] [--sheet=<file.html>]

   Takes any of her files, each for what it holds:
     the letter list (em-hand-letters, "export the letter list"): the slots and their counts, and how her capitals' stems lean;
     the target hand (em-hand-target): her choices, each as she wrote it, as it is stored and as it is read now;
     the full backup (em-hand): all of it. Her words are cut again by the code here, about a minute for 600 of them.
   --sheet writes the choices as a page of drawings. Nothing is changed anywhere. */
import fs from 'fs';
import { coverageOf, noClass } from '../hand-coverage.js';
import { learnModels } from '../hand-models.js';
import { withoutRepeats } from '../hand-samples.js';
import { glyphsOnScale, systemFromStore, unitOf, readPicksAgain, SPEC_FORMAT } from '../hand-choose.js';
import { slotsOf, slotsReport, sidesText, gridText, slotText } from '../hand-slots.js';
import { shearedPicks, shearText, leftAlone, leftText, stemRows, stemText, stemSays, pairSvg, SHEAR_SHOWN } from '../hand-shear.js';
import { slantTargets, targetsFromList, targetText, wouldTurn, turnSays, turnsText } from '../hand-slant.js';
import { twoSlants, twoFromList, bothTurns, testText, targetsText, sizesText, bothText } from '../hand-families.js';
import { readIndex, INDEX_FORMAT } from '../hand-index.js';
import { restoreFeet, feetOf, footText, clippedOf, clippedText } from '../hand-foot.js';

const args = process.argv.slice(2), files = args.filter((a) => !a.startsWith('--')), opt = (k, or) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : or; };
if (!files.length) { console.error('usage: node tools/hand-target.mjs <file.json> [<file.json> …] [--letters=tfrs] [--sheet=<file.html>]'); process.exit(2); }
const f1 = (x) => (x == null ? '—' : x.toFixed(1)), f2 = (x) => (x == null ? '—' : x.toFixed(2));
let picks = null, was = {}, slots = {}, held = null, targets = null, two = null, system = null;
const showSlots = (glyphs, classes) => { console.log(`${noClass([...glyphs.values()].flat(), classes)}\n`); console.log('Context slots (clean examples, the neighbours, the words):'); for (const ch of opt('letters', 'tfrs')) { const s = slotsOf(glyphs.get(ch) || [], classes); console.log([...gridText(ch, s), '', ...slotsReport(ch, s), ...sidesText(s).map((x) => `  ${x}`), ''].join('\n')); } console.log(''); };
const choices = (p, s, sys) => { was = p; const r = readPicksAgain(p, s, sys); picks = r.picks; slots = r.slots || {}; };
for (const file of files) {
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (doc.format === INDEX_FORMAT) {
    const { glyphs, classes, leanRead } = readIndex(doc);
    showSlots(glyphs, classes);
    targets = targetsFromList(glyphs, leanRead);
    two = twoFromList(glyphs);
  } else if (doc.format === SPEC_FORMAT) {
    choices(Object.fromEntries(doc.letters.map((e) => [e.letter, e])), Object.fromEntries(doc.letters.map((e) => [e.letter, Object.fromEntries((e.slots || []).filter((x) => x.form).map((x) => [`${x.before}>${x.after}`, x.form]))])), doc.system); system = doc.system;
  } else {
    const s = doc.settings || {}, calibrations = s.calibrations || {}, attempts = doc.attempts || [], specimens = (doc.specimens || []).map((sp) => withoutRepeats({ ...sp, repsAsked: sp.repsAsked || 4 }));
    const models = await learnModels(specimens), cov = coverageOf(specimens.map((sp) => ({ ...sp, glyphs: null })), models), by = new Map();
    for (const g of glyphsOnScale(cov.glyphs, calibrations)) { if (!by.has(g.rec.ch)) by.set(g.rec.ch, []); by.get(g.rec.ch).push(g); }
    showSlots(by, cov.classes);
    const sys = systemFromStore({ attempts, specimens, calibrations });
    choices(s.targetPicks || {}, s.targetSlots || {}, sys);
    held = by;
    ({ picks, slots } = restoreFeet(picks, slots, by, sys));
    targets = slantTargets(sys.natural, by, unitOf); two = twoSlants(sys.natural, by, unitOf); system = sys;
  }
}
if (targets) console.log(`${targetText(targets, system).join('\n')}\n`);
if (two) console.log(`One slant, or two:\n${[...testText(two), ...targetsText(two)].join('\n')}\n`);
if (!picks) process.exit(0);
const rows = shearedPicks(picks, slots), list = Object.values(picks);
console.log(`${list.length} letters chosen. How each is read (the height it was written at, × what it is scaled by, its stem's lean, how far it is turned):`);
for (const e of list) { const p = e.params, o = (was[e.letter] || {}).params || p, m = p.measured; console.log(`  ${e.letter} ${(e.word ? `“${e.word}”` : '').padEnd(11)} ${f2(m.top)} × ${f2(p.scaleY)}${f2(o.scaleY) === f2(p.scaleY) ? '' : ` (was ${f2(o.measured.top)} × ${f2(o.scaleY)})`}, ${p.sheared ? `${f1(m.slant)}°, turned ${f1(p.shearDeg)}°` : 'not turned'}${f1(o.shearDeg) === f1(p.shearDeg) ? '' : ` (was ${f1(o.shearDeg)}°)`}`); }
console.log(`\n${rows.length} are turned ${SHEAR_SHOWN}° or more:`);
for (const r of rows) console.log(`  ${r.ch}${r.key ? ` (${slotText(r.key)})` : ''}${r.word ? ` from “${r.word}”` : ''}: ${shearText(r)}`);
console.log(leftText(leftAlone(picks)).join('\n'));
if (targets) { const would = wouldTurn(picks, targets); console.log(['', 'Its stem, its turn today, its turn under the slant from stems:', ...would.map((r) => `  ${r.ch}: ${turnSays(r).join(' | ')}`), turnsText(would)].join('\n')); }
if (two) { const both = bothTurns(picks, two); console.log(['', 'With one slant and with two:', ...bothText(both), sizesText(both)].join('\n')); }
const stems = stemRows(picks);
console.log(['', ...stemText(stems), ...stems.map((r) => `  ${r.ch}: ${stemSays(r).join(', ')}`), '', ...clippedText(clippedOf(picks, held))].join('\n'));
const feet = feetOf(picks);
if (feet.length) console.log(`\nThe last foot, before and after:\n${feet.map((r) => `  ${footText(r)}`).join('\n')}`);
const sheet = opt('sheet');
if (sheet) {
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]), head = '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Her choices</title><style>body{background:#060707;color:#E8ECEC;font:14px/1.5 monospace;margin:24px;--pick:#2fa3a3}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}figure{margin:0;border:1px solid #333;padding:10px}svg{display:block;width:100%}</style>';
  fs.writeFileSync(sheet, `${head}<p>Left: as written. Right: turned to the system slant. Same height.</p><main>${rows.map((r) => `<figure>${pairSvg(r)}<figcaption>${esc(r.ch)}${r.word ? ` from “${esc(r.word)}”` : ''}: ${esc(shearText(r))}</figcaption></figure>`).join('')}</main>`);
  console.log(`\n${sheet} written`);
}
