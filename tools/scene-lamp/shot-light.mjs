#!/usr/bin/env node
// Scene 5's sheet: the shipped page at chosen worlds, in one picture.
//
//   node tools/scene-lamp/shot-light.mjs <out.png> [--phone]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = process.argv[2]; if (!out) throw new Error('usage: shot-light.mjs <out.png> [--phone]');
const phone = process.argv.includes('--phone');

const CELLS = [
  ['Night, clear', 'dry pavement', { time: 'night', weather: 'clear', ground: 'dry', lamp: 'single', moths: 5 }],
  ['Night, rain', 'wet pavement', { time: 'night', weather: 'rain', ground: 'wet', lamp: 'single', moths: 2 }],
  ['Night, snow', 'snow-covered', { time: 'night', weather: 'snow', ground: 'snow', lamp: 'single', moths: 0 }],
  ['Night, clear', 'wet pavement, just after rain', { time: 'night', weather: 'clear', ground: 'wet', lamp: 'twin', moths: 4 }],
  ['Night, rain', 'brick', { time: 'night', weather: 'rain', ground: 'brick', lamp: 'twin', moths: 2 }],
  ['Night, clear', 'snow-covered', { time: 'night', weather: 'clear', ground: 'snow', lamp: 'twin', moths: 0 }],
  ['Dusk, overcast', 'brick', { time: 'dusk', weather: 'overcast', ground: 'brick', lamp: 'single', moths: 8 }],
  ['Dusk, snow', 'snow-covered', { time: 'dusk', weather: 'snow', ground: 'snow', lamp: 'single', moths: 0 }],
  ['Day, rain', 'wet pavement', { time: 'day', weather: 'rain', ground: 'wet', lamp: 'twin', moths: 0 }],
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
await new Promise(k => srv.on('listening', k));
const size = phone ? { width: 390, height: 844 } : { width: 1200, height: 750 };
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: size, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && /scene/.test(m.text()) && errs.push(m.text()));
await p.goto(`http://localhost:${srv.address().port}/scene.html?scene=5&seed=11`); await p.waitForFunction(() => window.__scene.activeId === 5);
const shots = [];
for (const [name, note, w] of CELLS) {
  await p.evaluate((w) => { window.__scene.pause(true); if (!window.__scene.sceneQuery('setWorld', { ...w, seed: 7 })) throw new Error('refused'); window.__scene.scenePump(3); window.__scene.step(); }, w);
  shots.push([name, note, (await p.screenshot()).toString('base64')]);
}
const q = await b.newPage({ viewport: { width: 1900, height: 1200 }, deviceScaleFactor: 2 });
await q.setContent(`<style>body{margin:0;background:#060707;font:500 15px ui-monospace,monospace;color:#e2e8ee;display:grid;grid-template-columns:repeat(${phone ? 9 : 3},${phone ? 190 : 600}px);gap:22px 16px;padding:18px;width:max-content}figure{margin:0}img{width:100%;display:block}figcaption{padding-top:8px}span{color:#8f979d;font-weight:400}</style>${shots.map(([a, n, d], i) => `<figure><img src="data:image/png;base64,${d}"><figcaption>${i + 1}. ${a} <span>${n}</span></figcaption></figure>`).join('')}`);
await (await q.$('body')).screenshot({ path: out });
await b.close(); srv.close();
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
