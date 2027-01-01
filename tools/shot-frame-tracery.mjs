#!/usr/bin/env node
/* shot-frame-tracery.mjs <dir> [--only <regex>] [--cells <json>] [--png <file>] —
   the compass-tracery sheet (docs/frame-charter.md §20):

     A  Billings' plate beside our build of the same operation list, six designs
     B  twelve seeded windows across the arch families and depths
     C  the rectangle and the oval with Meyer's composition beside the same
        frame with the standard composition (which IS main, byte for byte, T0)

   Every picture is the page's own Relief view of the page's own build, front-on
   under the one fixed light; every caption is the Node build of the same
   params. The plates are cropped from docs/img/frame-tracery-billings.jpg.
   No pixel claim anywhere: for ruling by eye. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import * as G from '../frame-geometry.js';
import * as RL from '../frame-relief.js';
import * as FL from '../frame-filigree.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || 'frame-tracery-sheet'); fs.mkdirSync(OUT, { recursive: true });
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only') ? new RegExp(arg('--only')) : null;

const C = { tracery: 'compass' };
export const WINDOWS = [
  ['equilateral', 2, 2, 3], ['equilateral', 4, 3, 11], ['equilateral', 3, 3, 5], ['lancet', 2, 3, 8],
  ['lancet', 3, 2, 21], ['lancet', 1, 1, 2], ['drop', 3, 2, 14], ['drop', 4, 3, 6],
  ['ogee', 2, 3, 17], ['ogee', 3, 2, 4], ['four-centred', 4, 2, 9], ['four-centred', 2, 3, 12],
];
const DES = ['I', 'XI', 'XXI', 'LIV', 'LV', 'LXXXIII'];
let cells = [
  ...DES.map((d) => ({ row: 'A', label: `Billings ${d}`, plate: d, params: { ...C, skeleton: 'oval', aspect: 1, height: 200, moldingWidth: 14, tracDesign: d, tracBar: 0.5 }, cam: { dir: [0, 0, 1], radius: 385 } })),
  ...WINDOWS.map(([tracFamily, tracLights, tracDepth, tracSeed]) => ({ row: 'B', label: `${tracFamily}, ${tracLights} light${tracLights > 1 ? 's' : ''}, depth ${tracDepth}, seed ${tracSeed}`, params: { ...C, tracFamily, tracLights, tracDepth, tracSeed }, cam: { dir: [0, 0, 1], radius: 385 } })),
  ...[['rectangle, portrait', { skeleton: 'rect' }], ['rectangle, landscape', { skeleton: 'rect', width: 340, height: 220 }, 600], ['oval, portrait', { skeleton: 'oval' }], ['circle', { skeleton: 'oval', aspect: 1, height: 300 }, 420]].flatMap(([label, q, sq]) => [
    { row: 'C', label: `${label} — standard`, params: { filigree: 'scrolls', ornBottom: 'on', ...q }, square: !!sq, cam: { dir: [0, 0, 1], radius: sq || 400 } },
    { row: 'C', label: `${label} — Meyer`, params: { meyer: 'auto', filigree: 'scrolls', ornBottom: 'on', ...q }, square: !!sq, cam: { dir: [0, 0, 1], radius: sq || 400 } }]),
];
if (arg('--cells')) cells = JSON.parse(arg('--cells')).map((c) => ({ row: 'B', cam: { dir: [0, 0, 1], radius: 385 }, ...c, params: { ...C, ...c.params } }));
if (ONLY) cells = cells.filter((c) => ONLY.test(`${c.row} ${c.label}`));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const exe = ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/opt/pw-browsers/chromium'].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function open() {
  const page = await browser.newPage({ viewport: { width: 620, height: 760 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route('**cdn.jsdelivr.net/**', (route) => {
    const rel = new URL(route.request().url()).pathname.replace('/npm/three@0.161.0/', '');
    try { route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'node_modules/three', rel)) }); } catch { route.abort(); }
  });
  await page.goto(`${base}/frame.html`); await page.waitForFunction(() => !!window.__frame);
  await page.addStyleTag({ content: '.fr-panel,.fr-header,.fr-viewtoggle{display:none!important} .fr-stage{right:0!important;padding:0!important}' });
  await page.evaluate(() => window.__frame.setView('3d'));
  await page.waitForFunction(() => window.__frame.view() === '3d' && window.__frame.view3dInk() !== null, null, { timeout: 60000 });
  return page;
}
async function shoot(page, c) {
  const { params, cam } = c;
  await page.setViewportSize({ width: 620, height: c.row === 'A' ? 620 : c.square ? 620 : 860 });
  await page.evaluate((p) => window.__frame.setParams(p), params);
  await page.evaluate((v) => window.__frame.pinCamera(v), cam);
  await page.waitForTimeout(150);
  let png = null, prev = null;
  for (let i = 0; i < 8; i++) { png = await page.screenshot({ type: 'jpeg', quality: 90 }); if (prev && prev.equals(png)) break; prev = png; await page.waitForTimeout(100); }
  return png.toString('base64');
}
// a lone voxel is the check's own sampling (main has them on the landscape rectangle), not a piece
const regions = (r) => { const c = RL.connected(r); if (c.comps === 1) return 'regions 1'; const big = c.sizes.filter((n) => n >= 8).length; return `regions ${big} (and ${c.comps - big} lone voxels of the check)`; };
const say = (params) => {
  const m = FL.withOrnament(G.buildFrame({ ...G.DEFAULTS, ...params })), r = RL.buildRelief(m), a = RL.analyzeStl(RL.exportStl(r)), t = m.tracery;
  const uses = t ? t.picks.filter((q) => !/corner|middle/.test(q.at) || q.fill !== 'open').map((q) => `${q.at}: ${q.fill}`).join('; ') : '';
  return `${uses ? uses + '<br>' : ''}${t ? `thinnest bar ${t.leastBar.toFixed(2)} mm · smallest opening ${t.leastOpening.toFixed(2)} mm · ${t.webs.length} left solid<br>` : ''}${(r.indices.length / 3).toLocaleString('en-US')} triangles · boundary edges ${a.boundary} · ${regions(r)}`;
};
// two pages at once; the captions on this thread between pictures
const pages = await Promise.all([open(), open()]);
let next = 0;
await Promise.all(pages.map(async (page) => { while (next < cells.length) { const c = cells[next++]; c.img = await shoot(page, c); if (!process.argv.includes('--no-captions')) c.cap = say(c.params); fs.writeFileSync(path.join(OUT, `${c.row}-${c.label.replace(/[^a-zA-Z0-9]+/g, '-')}.jpg`), Buffer.from(c.img, 'base64')); } }));

const plates = `data:image/jpeg;base64,${fs.readFileSync(path.join(ROOT, 'docs/img/frame-tracery-billings.jpg')).toString('base64')}`;
// 3134 × 1692: six rows of 520 px cells, the plate second
const plateBox = { I: [520, 44], XI: [520, 608], XXI: [520, 1172], LIV: [2094, 44], LV: [2094, 608], LXXXIII: [2094, 1172] };
const plate = (d, w) => { const [x, y] = plateBox[d], k = w / 520; return `<div style="width:${w}px;height:${w}px;overflow:hidden;position:relative"><img src="${plates}" style="position:absolute;left:${-x * k}px;top:${-y * k}px;width:${3134 * k}px"></div>`; };
const cell = (c, w) => `<div class="cell" style="width:${w}px"><img src="data:image/jpeg;base64,${c.img}"><div class="cap"><b>${c.label}</b><br>${c.cap || ''}</div></div>`;
const by = (r) => cells.filter((c) => c.row === r);
const html = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>/frame — compass tracery</title>
<style>body{background:#060707;color:#E9ECEB;font:12px/1.5 ui-monospace,Menlo,monospace;margin:26px;width:1980px}h1{font:500 30px Georgia,serif;margin:0 0 4px}h2{font:500 20px Georgia,serif;margin:30px 0 10px}.row{display:flex;gap:14px;flex-wrap:wrap}.cell img{width:100%;display:block}.cap{color:#9aa3a1;margin-top:6px;font-size:11px}.cap b{color:#E9ECEB;font-weight:500;font-size:13px}.pair{display:flex;gap:4px}.pair .cell img{height:316px;object-fit:cover}</style>
<h1>/frame: tracery by compass, and Meyer's two kinds of frame</h1>
<div>Tracery: Compass, and Composition: By shape. Relief view, front-on, the STL's own surface. Nothing here has been printed; the 1.0 mm floor is an assumption.${errors.length ? ' PAGE ERRORS: ' + errors.join(' | ') : ''}</div>
${by('A').length ? `<h2>A. Billings' plate, and our build from its operation list (his framework; the cusps he sets inside each loop are not built)</h2><div class="row">${by('A').map((c) => `<div><div class="pair"><div>${plate(c.plate, 316)}</div>${cell(c, 316)}</div></div>`).join('')}</div>` : ''}
${by('B').length ? `<h2>B. Seeded windows</h2><div class="row">${by('B').map((c) => cell(c, 318)).join('')}</div>` : ''}
${by('C').length ? `<h2>C. Rectangle and oval: the standard composition, then Meyer's</h2><div class="row">${by('C').map((c) => cell(c, 482)).join('')}</div>` : ''}`;
fs.writeFileSync(path.join(OUT, 'index.html'), html);
if (arg('--png')) {
  const p = await browser.newPage({ viewport: { width: 2032, height: 900 }, deviceScaleFactor: 1 });
  await p.setContent(html); await p.waitForTimeout(400);
  await p.screenshot({ path: path.resolve(arg('--png')), fullPage: true, ...(/\.jpe?g$/.test(arg('--png')) ? { type: 'jpeg', quality: 84 } : {}) });
}
await browser.close(); server.close();
console.log(`${cells.length} cells → ${path.join(OUT, 'index.html')}${errors.length ? `; PAGE ERRORS ${errors.join(' | ')}` : ''}`);
process.exit(errors.length ? 1 : 0);
