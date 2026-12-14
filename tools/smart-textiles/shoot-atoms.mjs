#!/usr/bin/env node
// shoot-atoms.mjs — the contact sheet for /smart-textiles-atoms.html (Smart Textiles, part 00): every figure in the
// states worth judging, captured from the real page at 1280 and at 390, laid out side by side in one PNG.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/smart-textiles/shoot-atoms.mjs <out.png> [--dir <dir for the cells>]
// Each cell freezes its scene (player.running = false) at a chosen loop position so the picture is repeatable in what
// it shows; no pixel delta is quoted anywhere, and none is owed.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const OUT = process.argv[2] || '/tmp/smart-textiles-atoms.png';
const DIR = process.argv.includes('--dir') ? process.argv[process.argv.indexOf('--dir') + 1] : fs.mkdtempSync('/tmp/sa-cells-');
fs.mkdirSync(DIR, { recursive: true });
const server = http.createServer((q, r) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }).listen(0);
const base = `http://localhost:${server.address().port}`;

// [caption, element to capture, setup (runs in the page), loop position]
const CELLS = [
  ['01 · the table, shaded by element class', '#table', () => { document.querySelector('[data-sa-filter="all"]').click(); window.__sa.select('Cu'); }],
  ['01 · textile elements only, carbon picked', '#table', () => { document.querySelector('[data-sa-filter="textile"]').click(); window.__sa.select('C'); }],
  ['01 · copper: copper metal', '#atom-panel', () => { document.querySelector('[data-sa-filter="all"]').click(); window.__sa.select('Cu'); window.__sa.pickForm(0); }, 0.3],
  ['01 · copper: copper(I) oxide', '#atom-panel', () => { window.__sa.select('Cu'); window.__sa.pickForm(1); }, 0.3],
  ['01 · carbon: graphite, carbon fibre', '#atom-panel', () => { window.__sa.select('C'); window.__sa.pickForm(0); }, 0.3],
  ['01 · carbon: diamond', '#atom-panel', () => { window.__sa.select('C'); window.__sa.pickForm(1); }, 0.3],
  ['01 · carbon: PEDOT:PSS', '#atom-panel', () => { window.__sa.select('C'); window.__sa.pickForm(5); }, 0.3],
  ['01 · chlorine: salt in water (sweat)', '#atom-panel', () => { window.__sa.select('Cl'); window.__sa.pickForm(1); }, 0.3],
  ['02 · filling the shells (sodium)', '[data-st="fill"]', null, 10.5 / 18],
  ['03 · three bonds, no voltage', '[data-st="bonds"]', () => setState('bonds', { v: false, conj: false, wet: false }), 0.4],
  ['03 · with a voltage; conjugated; dissolved', '[data-st="bonds"]', () => setState('bonds', { v: true, conj: true, wet: true }), 0.4],
  ['04 · band lab: silicon, 300 K', '#band-lab', () => setBand({ gap: 1.12, T: 300, ppmExp: 0 }, 'none', false), 0.3],
  ['04 · band lab: silicon, n-type, 1 ppm', '#band-lab', () => setBand({ gap: 1.12, T: 300, ppmExp: 0 }, 'n', false), 0.3],
  ['04 · band lab: blue LED, light given off', '#band-lab', () => setBand({ gap: 2.7, T: 300, ppmExp: 0 }, 'none', true), 0.39],
  ['04 · band lab: a metal (bands overlap)', '#band-lab', () => setBand({ gap: 0, T: 300, ppmExp: 0 }, 'none', false), 0.3],
  ['04 · resistance against temperature', '#rt', () => setState('rt', { metal: true, thermistor: true, super: true, nichrome: false, log: false }), 0.5],
  ['04 · log scale, nichrome on', '#rt', () => setState('rt', { metal: true, thermistor: true, super: true, nichrome: true, log: true }), 0.5],
  ['05 · the Meissner effect, cold', '[data-st="meissner"]', null, 0.55],
  ['06 · random motion and drift', '[data-st="drift"]', null, 0.7],
  ['06 · collisions: nichrome, 500 K', '[data-st="heat"]', () => { setState('heat', { alloy: true }); setSlider('heat', 'T', 500); }, 0.4],
  ['07 · the material map, PEDOT:PSS picked', '#material-map', () => document.querySelectorAll('.sa-mappick button')[7].click(), 0.3],
  ['07 · static, humid air', '[data-st="stat"]', () => setState('stat', { humid: true, anti: false }), 0.5],
  ['07 · a dielectric: water', '[data-st="dielectric"]', () => document.querySelector('[data-st-for="dielectric"][data-st-value="water"]').click(), 0.2],
];
const NARROW_EXTRA = [
  ['01 · 390: groups 13–18', '#table', () => { document.querySelector('[data-sa-filter="all"]').click(); document.querySelector('[data-sa-region="p"]').click(); window.__sa.select('Si'); }],
  ['01 · 390: the lanthanides and actinides', '#table', () => document.querySelector('[data-sa-region="f"]').click()],
];
const HELPERS = `
  window.setState = (n, o) => { const p = window.__sa.players.find(q => q.name === n); Object.assign(p.state, o); for (const [k, v] of Object.entries(o)) for (const b of document.querySelectorAll('[data-st-for="' + n + '"][data-st-key="' + k + '"]')) b.setAttribute('aria-pressed', String(b.dataset.stValue != null ? b.dataset.stValue === v : !!v)); const ro = document.querySelector('[data-sa-readout="' + n + '"]'); };
  window.setSlider = (n, k, v) => { const i = document.querySelector('input[data-sa-for="' + n + '"][data-sa-key="' + k + '"]'); i.value = v; i.dispatchEvent(new Event('input')); };
  window.setBand = (sl, dope, fall) => { for (const [k, v] of Object.entries(sl)) setSlider('band', k, v); setState('band', { dope, fall }); setSlider('band', 'gap', sl.gap); };
`;

const b = await chromium.launch();
const shots = { 1280: [], 390: [] };
for (const [w, h, dsf] of [[1280, 900, 1], [390, 844, 2]]) {
  const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, ...(w < 600 ? { isMobile: true, hasTouch: true } : {}) });
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(`${base}/smart-textiles-atoms.html`); await page.waitForTimeout(600);
  await page.evaluate(HELPERS);
  const list = w < 600 ? [...CELLS.slice(0, 1), ...NARROW_EXTRA, ...CELLS.slice(2)] : CELLS;
  let i = 0;
  for (const [cap, sel, setup, t] of list) {
    if (setup) await page.evaluate(setup);
    const host = await page.$(sel); await host.scrollIntoViewIfNeeded();
    await page.evaluate(([sel, t]) => {
      for (const p of window.__sa.players) { p.running = false; }
      const hosts = [...document.querySelector(sel).querySelectorAll('[data-st]')]; const own = document.querySelector(sel).closest('[data-st]') || document.querySelector(sel);
      for (const p of window.__sa.players) if (p.host === own || hosts.includes(p.host)) p.draw(t ?? 0.55);
      for (const n of ['band', 'rt', 'heat', 'dielectric']) { const p = window.__sa.players.find(q => q.name === n); const ro = document.querySelector('[data-sa-readout="' + n + '"]'); if (ro && window.__sa.READOUT[n]) ro.innerHTML = window.__sa.READOUT[n](p.state).map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join(''); }
    }, [sel, t]);
    await page.waitForTimeout(250);
    const file = path.join(DIR, `${w}-${String(++i).padStart(2, '0')}.png`);
    await host.screenshot({ path: file });
    shots[w].push([cap, file]);
    await page.evaluate(() => { for (const p of window.__sa.players) p.running = true; });
  }
  await page.close();
}
// the sheet: 1280 on the left, 390 on the right, one row per state
const rows = [];
const n = Math.max(shots[1280].length, shots[390].length);
const by390 = Object.fromEntries(shots[390].map(([c, f]) => [c, f]));
for (const [cap, f] of shots[1280]) rows.push([cap, f, by390[cap]]);
for (const [cap, f] of shots[390]) if (!shots[1280].some(([c]) => c === cap)) rows.splice(2, 0, [cap, null, f]);
const img = f => f ? `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">` : '<div class="none">—</div>';
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{margin:0;background:#060707;color:#e9ecec;font:13px 'IBM Plex Mono',monospace}
h1{font:500 22px Georgia,serif;margin:18px 20px 4px} p.s{color:#8b9494;margin:0 20px 14px}
.r{display:grid;grid-template-columns:760px 390px;gap:18px;padding:12px 20px;border-top:1px solid #232727;align-items:start}
.c{grid-column:1/-1;color:#6fb7ae;font-size:12px;letter-spacing:.06em}
img{display:block;max-width:100%;border:1px solid #232727} .none{color:#565f5f;padding:20px}
.hd{display:grid;grid-template-columns:760px 390px;gap:18px;padding:0 20px 6px;color:#8b9494}
</style></head><body><h1>Smart Textiles, part 00: Why Things Conduct — contact sheet</h1>
<p class="s">Captured from the real page at 1280 (left, scaled to 760) and 390 (right, at 390, device scale 2). Each scene frozen at a chosen loop position.</p>
<div class="hd"><div>1280</div><div>390</div></div>
${rows.map(([c, a, z]) => `<div class="r"><div class="c">${c}</div>${img(a)}${img(z)}</div>`).join('')}
</body></html>`;
fs.writeFileSync(path.join(DIR, 'sheet.html'), html);
const sp = await b.newPage({ viewport: { width: 1210, height: 900 }, deviceScaleFactor: 1 });
await sp.goto('file://' + path.join(DIR, 'sheet.html')); await sp.waitForTimeout(500);
await sp.screenshot({ path: OUT, fullPage: true });
console.log(OUT, rows.length, 'rows; cells in', DIR);
await b.close(); server.close();
