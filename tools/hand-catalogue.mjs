#!/usr/bin/env node
/* hand-catalogue.mjs — the /hand catalogue on an exported file.

   node tools/hand-catalogue.mjs <em-hand export .json> [--out report.md] [--json report.json]

   Reads a full-data export (`em-hand`, version 1 or 2: attempts and capture
   specimens) or a specimen export (`em-hand-specimens`), runs the same pure
   analysis the page runs (hand-catalogue.js) and prints the same text report
   the page's "copy report" gives. Nothing is written to the export. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^--/.test(args[args.indexOf(a) - 1] || ''));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
if (!file) { console.error('usage: node tools/hand-catalogue.mjs <export.json> [--out report.md] [--json report.json]'); process.exit(2); }
const C = await import(pathToFileURL(path.join(REPO, 'hand-catalogue.js')).href);
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
let attempts = [], specimens = [];
if (doc.format === 'em-hand') {
  if (!(doc.version <= 2)) { console.error(`export version ${doc.version} is newer than this tool reads`); process.exit(2); }
  attempts = doc.attempts || []; specimens = doc.specimens || [];
} else if (doc.format === 'em-hand-specimens') {
  // a specimen export: each specimen's samples are rows of its own `fields`; x, y, t lead in every version
  specimens = (doc.specimens || []).map((sp) => ({ ...sp, surface: { ...(sp.surface || {}), calibrated: doc.calibration ? doc.calibration.calibrated : false, xHeightMm: doc.calibration ? doc.calibration.xHeightMm : null } }));
} else { console.error('not a /hand export (format field missing)'); process.exit(2); }
const rep = C.fullReport({ attempts, specimens });
const text = C.reportText(rep, { generatedAt: new Date().toISOString().slice(0, 10) });
if (opt('--out')) fs.writeFileSync(opt('--out'), text + '\n');
if (opt('--json')) {
  const slim = JSON.parse(JSON.stringify(rep, (k, v) => (['instances', 'dist', 'overlay', 'construction', 'unit', 'result', 'labels', 'dev'].includes(k) ? undefined : v)));
  fs.writeFileSync(opt('--json'), JSON.stringify(slim, null, 1));
}
console.log(text);
