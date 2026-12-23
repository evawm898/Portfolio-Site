#!/usr/bin/env node
/* hand-catalogue.mjs — the /hand catalogue on an exported file.

   node tools/hand-catalogue.mjs <em-hand export .json> [--tz <IANA zone>] [--out report.md] [--json report.json]

   Reads a full-data export (`em-hand`, version 1 or 2: attempts and capture
   specimens) or a specimen export (`em-hand-specimens`), runs the same pure
   analysis the page runs (hand-catalogue.js) and prints the same text report
   the page's "copy report" gives. Nothing is written to the export.

   DAYS ARE LOCAL DAYS, so the zone matters: an evening that crosses midnight
   UTC is one day where it was written and two on a UTC machine. The zone is
   --tz if given, else the export's own `timeZone` (written since Dec 16), else
   this machine's, and the tool says which it used. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^--/.test(args[args.indexOf(a) - 1] || ''));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
if (!file) { console.error('usage: node tools/hand-catalogue.mjs <export.json> [--tz <IANA zone>] [--out report.md] [--json report.json]'); process.exit(2); }
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
// the zone is set before any date is read: Node re-reads TZ when it changes
const tz = opt('--tz') || (typeof doc.timeZone === 'string' && doc.timeZone) || null;
if (tz) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { console.error(`unknown time zone: ${tz}`); process.exit(2); }
  process.env.TZ = tz;
}
const zoneSaid = tz ? `days counted in ${tz} (${opt('--tz') ? '--tz' : "the export's own zone"})`
  : `days counted in this machine's zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}): the export names none — pass --tz <zone> if it was written elsewhere`;
console.error(zoneSaid);
const C = await import(pathToFileURL(path.join(REPO, 'hand-catalogue.js')).href);
let attempts = [], specimens = [];
if (doc.format === 'em-hand') {
  if (!(doc.version <= 2)) { console.error(`export version ${doc.version} is newer than this tool reads`); process.exit(2); }
  attempts = doc.attempts || []; specimens = doc.specimens || [];
} else if (doc.format === 'em-hand-specimens') {
  // a specimen export: each specimen's samples are rows of its own `fields`; x, y, t lead in every version
  specimens = (doc.specimens || []).map((sp) => ({ ...sp, surface: { ...(sp.surface || {}), calibrated: doc.calibration ? doc.calibration.calibrated : false, xHeightMm: doc.calibration ? doc.calibration.xHeightMm : null } }));
} else { console.error('not a /hand export (format field missing)'); process.exit(2); }
const rep = C.fullReport({ attempts, specimens, calibrations: (doc.settings && doc.settings.calibrations) || (doc.calibration && doc.calibration.screens) || {} });
const text = C.reportText(rep, { generatedAt: new Date().toISOString().slice(0, 10) });
if (opt('--out')) fs.writeFileSync(opt('--out'), text + '\n');
if (opt('--json')) {
  const slim = JSON.parse(JSON.stringify(rep, (k, v) => (['instances', 'dist', 'overlay', 'construction', 'unit', 'result', 'labels', 'dev'].includes(k) ? undefined : v)));
  fs.writeFileSync(opt('--json'), JSON.stringify(slim, null, 1));
}
console.log(text);
