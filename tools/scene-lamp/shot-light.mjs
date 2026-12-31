#!/usr/bin/env node
// The street lamp's light mockup, as one picture. Static; nothing here is wired.
//
//   node tools/scene-lamp/shot-light.mjs <out.png> [--only=<n>]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }

const out = process.argv[2]; if (!out) throw new Error('usage: shot-light.mjs <out.png>');
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
const src = readFileSync(fileURLToPath(new URL('./light.js', import.meta.url)), 'utf8').replace(/^export /gm, '') ;

const CELLS = [
  { name: 'Night, clear', note: 'dry pavement', w: { time: 'night', weather: 'clear', ground: 'dry', moths: 4 } },
  { name: 'Night, rain', note: 'wet pavement', w: { time: 'night', weather: 'rain', ground: 'wet', moths: 0 } },
  { name: 'Night, snow', note: 'snow-covered, no moths', w: { time: 'night', weather: 'snow', ground: 'snow' } },
  { name: 'Dusk, overcast', note: 'brick', w: { time: 'dusk', weather: 'overcast', ground: 'brick', moths: 7 } },
  { name: 'Day, overcast', note: 'dry pavement, lamp off', w: { time: 'day', weather: 'overcast', ground: 'dry' } },
  { name: 'Night, rain, monochrome', note: 'same file, accent set to the ink', w: { time: 'night', weather: 'rain', ground: 'wet', mono: true } },
].map((c, i) => ({ ...c, i })).filter(c => only === undefined || String(c.i) === only);

const W = 1200, H = 750, s = 2;
const html = `<!doctype html><style>
body{margin:0;background:#060707;color:#b9bfc4;font:500 30px ui-monospace,monospace;display:grid;grid-template-columns:repeat(${only === undefined ? 2 : 1},${W}px);gap:44px 28px;padding:28px;width:max-content}
figure{margin:0}canvas{display:block;width:${W}px;height:${H}px}figcaption{padding-top:16px;color:#e2e8ee}figcaption span{color:#8f979d;font-weight:400}</style>
${CELLS.map(c => `<figure><canvas id=c${c.i} width=${W * s} height=${H * s}></canvas><figcaption>${c.i + 1}. ${c.name} <span>${c.note}</span></figcaption></figure>`).join('')}
<script>${src}
const lamp = { lights: [{ x: 0.62, y: 0.33 }], foot: 0.865, ground: 0.80, bars: [0.5, 2.64, 3.64, 5.78] };
for (const { i, w } of ${JSON.stringify(CELLS)}) { const g = document.getElementById('c' + i).getContext('2d'); g.scale(${s}, ${s}); drawWorld(g, ${W}, ${H}, ${s}, { ...w, lamp, accent: w.mono ? INK : LAMPLIGHT }); }
</script>`;
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 2500, height: 2600 }, deviceScaleFactor: 1 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.setContent(html, { waitUntil: 'load' });
if (errs.length) { console.error(errs); process.exitCode = 1; }
await p.screenshot({ path: out, fullPage: false, clip: await p.evaluate(() => { const r = document.body.getBoundingClientRect(); return { x: 0, y: 0, width: r.width, height: r.height }; }) });
await b.close();
