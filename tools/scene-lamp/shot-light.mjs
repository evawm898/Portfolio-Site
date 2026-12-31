#!/usr/bin/env node
// Scene 5's sheet: the shipped page at chosen worlds, in one picture.
//
//   node tools/scene-lamp/shot-light.mjs <out.png|jpg> [--phone] [--only=3,7] [--dealt=<seed>]   (dealt: 18 worlds as a reroll deals them)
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

const N = 'night', cell = (name, note, time, sky, weather, kind, place, ground, lamp, moths = 0) => [name, note, { time, sky, weather, kind, place, ground, lamp, moths }];
const CELLS = [
  cell('Milky way', 'mountains, cobbles', N, 'stars', 'clear', null, 'ridges', 'cobble', 'single', 4),
  cell('Still snow', 'firs, black night', N, 'ink', 'snow', 'still', 'firs', 'snow', 'single'),
  cell('Steady rain', 'brick alley, deep blue', N, 'indigo', 'rain', 'steady', 'wall', 'brick', 'twin'),
  cell('Northern lights', 'lake, snow', N, 'aurora', 'clear', null, 'lake', 'snow', 'single'),
  cell('Falling blossom', 'one old tree, full moon', N, 'moon', 'petals', 'petals', 'tree', 'dry', 'twin', 4),
  cell('A downpour', 'rooftops, city cloud', N, 'city', 'rain', 'downpour', 'roofs', 'wet', 'single'),
  cell('Full moon', 'the sea, boardwalk', N, 'moon', 'clear', null, 'sea', 'boards', 'single', 4),
  cell('Slow heavy drops', 'flooded pavement, blue hour', 'dusk', 'blue', 'rain', 'fat', 'roofs', 'water', 'twin'),
  cell('Mist', 'lake, silver dawn', 'dawn', 'silver', 'mist', null, 'lake', 'cobble', 'single', 0),
  cell('Burning sunset', 'viaduct, flooded', 'dusk', 'ember', 'clear', null, 'viaduct', 'water', 'single', 4),
  cell('Woodblock rain', 'mountains', 'dusk', 'print', 'rain', 'lines', 'ridges', 'wet', 'single'),
  cell('Falling leaves', 'one old tree, rose dusk', 'dusk', 'rose', 'leaves', 'leaves', 'tree', 'cobble', 'single', 2),
  cell('Wind-driven rain', 'the sea, storm light', 'dusk', 'storm', 'rain', 'wind', 'sea', 'boards', 'twin'),
  cell('Big soft flakes', 'bare woods, blue hour', 'dusk', 'blue', 'snow', 'flakes', 'woods', 'snow', 'single'),
  cell('Clear', 'meadow, peach dawn', 'dawn', 'peach', 'clear', null, 'meadow', 'grass', 'single', 3),
  cell('Rain in curtains', 'viaduct, grey dusk', 'dusk', 'slate', 'rain', 'veils', 'viaduct', 'grass', 'twin'),
  cell('A sun shower', 'meadow, rainbow', 'day', 'shower', 'rain', 'sun', 'meadow', 'grass', 'single'),
  cell('Fair day', 'blossom, lake', 'day', 'fair', 'petals', 'petals', 'lake', 'dry', 'twin'),
  cell('Mist', 'bare woods, deep blue', N, 'indigo', 'mist', null, 'woods', 'grass', 'single', 7),
  cell('Fine drizzle', 'nothing but sky, black night', N, 'ink', 'rain', 'drizzle', 'open', 'water', 'single'),
  cell('Blowing snow', 'rooftops, snow sky', 'day', 'white', 'snow', 'blown', 'roofs', 'snow', 'twin'),
  // the woodblock family
  cell('Silk-thread rain', 'one great mountain, woodblock moon', N, 'bluemoon', 'rain', 'threads', 'peak', 'wet', 'single'),
  cell('Crossed rain', 'timber bridge, woodblock jade', 'dusk', 'jade', 'rain', 'crossed', 'bridge', 'wet', 'single'),
  cell('An evening squall', 'printed waves, vermilion', 'dusk', 'vermilion', 'rain', 'squall', 'waves', 'boards', 'twin'),
  cell('Rain in ink', 'timber bridge, ink cloud', 'day', 'paper', 'rain', 'inked', 'bridge', 'wet', 'single'),
  cell('Broken lines', 'crooked pine, plum night', N, 'plum', 'rain', 'broken', 'pine', 'wet', 'single'),
  cell('Woodblock rain', 'thatched roofs, grey night', N, 'hush', 'rain', 'lines', 'hamlet', 'wet', 'twin'),
  cell('Rain in ink', 'reeds and herons, woodblock dawn', 'dawn', 'cinnabar', 'rain', 'inked', 'reeds', 'grass', 'single'),
  cell('Woodblock snow', 'thatched roofs, plum night', N, 'plum', 'snow', 'dots', 'hamlet', 'snow', 'single'),
  cell('Woodblock snow', 'crooked pine, woodblock moon', N, 'bluemoon', 'snow', 'dots', 'pine', 'snow', 'twin'),
  cell('Clear', 'one great mountain, vermilion', 'dusk', 'vermilion', 'clear', null, 'peak', 'water', 'single', 4),
  cell('Falling blossom', 'timber bridge, woodblock dawn', 'dawn', 'cinnabar', 'petals', 'petals', 'bridge', 'dry', 'twin', 3),
  cell('Mist', 'reeds and herons, jade', 'dusk', 'jade', 'mist', null, 'reeds', 'boards', 'single', 6),
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
await new Promise(k => srv.on('listening', k));
const size = phone ? { width: 390, height: 844 } : { width: 1200, height: 750 };
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: size, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && /scene/.test(m.text()) && errs.push(m.text()));
await p.goto(`http://localhost:${srv.address().port}/scene.html?scene=5&seed=11`); await p.waitForFunction(() => window.__scene.activeId === 5);
const shots = [];
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean).map(Number);
const dealt = process.argv.find(a => a.startsWith('--dealt='));
if (dealt) {
  const { createDealer } = await import('../../scene/lamp-world.js'), { makeRandom } = await import('../../scene/rng.js'), deal = createDealer(makeRandom(+dealt.slice(8)), ['single', 'twin']);
  CELLS.length = 0; for (let w = null, i = 0; i < 18; i++) { w = deal(w); CELLS.push([[w.weather, w.kind].filter(Boolean).join(' '), `${w.sky}, ${w.place}, ${w.ground}`, w]); }
}
for (const [name, note, w] of CELLS.filter((_, i) => !only.length || only.includes(i + 1))) {
  await p.evaluate((w) => { window.__scene.pause(true); if (!window.__scene.sceneQuery('setWorld', { seed: 7, ...w })) throw new Error('refused ' + JSON.stringify(w)); window.__scene.scenePump(7); window.__scene.step(); }, w);
  shots.push([name, note, (await p.screenshot()).toString('base64')]);
}
const q = await b.newPage({ viewport: { width: 1900, height: 700 }, deviceScaleFactor: /\.jpg$/.test(out) ? 1.5 : 2 });
await q.setContent(`<style>body{margin:0;background:#060707;font:500 15px ui-monospace,monospace;color:#e2e8ee;display:grid;grid-template-columns:repeat(${phone ? 7 : 3},${phone ? 190 : 600}px);gap:22px 16px;padding:18px;width:max-content;align-content:start}figure{margin:0}img{width:100%;display:block}figcaption{padding-top:8px}span{color:#8f979d;font-weight:400}</style>${shots.map(([a, n, d], i) => `<figure><img src="data:image/png;base64,${d}"><figcaption>${i + 1}. ${a} <span>${n}</span></figcaption></figure>`).join('')}`);
await (await q.$('body')).screenshot({ path: out, ...(/\.jpg$/.test(out) ? { quality: 86 } : {}) });
await b.close(); srv.close();
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
