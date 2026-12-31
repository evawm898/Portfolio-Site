#!/usr/bin/env node
// shot-scene-studio-poses.mjs — EVERY POSE A CAT CAN BE IN, on one sheet, for
// judging the silhouette by eye.
//
//   node tools/shot-scene-studio-poses.mjs <out.png> [--root <tree>] [--only idle,walk] [--cell 230] [--title "..."]
//
// The idles from five sides, each click action at its telling moment, the
// phases of a walk, and the key frames of an up-jump and a down-jump: the
// SHIPPED modules (of this tree, or of `--root`), stepped to that moment by the
// motion that makes it. A cat stands alone on a plain ground, seen by the room's
// own camera, so the shape is judged and nothing else. Nothing here is a gate.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : 'studio-poses.png');
const ROOT = path.resolve(opt('root', REPO)), CELL = +opt('cell', 230), COLS = +opt('cols', 8);
const ONLY = opt('only', '').split(',').filter(Boolean);
fs.mkdirSync(path.dirname(OUT), { recursive: true });

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const root of [...(process.env.NODE_PATH || '').split(path.delimiter), '/opt/node22/lib/node_modules', '/usr/lib/node_modules']) {
    if (root && fs.existsSync(path.join(root, 'playwright', 'index.js'))) return require(path.join(root, 'playwright'));
  }
  return require('playwright');
}

const PAGE = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#efe9dc;font:12px/1.3 "IBM Plex Mono",ui-monospace,monospace;color:#2b2622;width:${COLS * CELL + 40}px}
h1{font-size:19px;margin:14px 20px 0}h2{font-size:14px;margin:14px 20px 4px}
.g{display:flex;flex-wrap:wrap;margin:0 20px}figure{margin:0;width:${CELL}px}canvas{display:block}figcaption{padding:2px 4px 8px}
</style><h1>${opt('title', 'Scene 4: every cat pose')}</h1><div id="o"></div>
<script type="module">
import { createView, EDGES } from '/scene/studio-room.js';
import { createCat, stepCat, startAction, startLeg, TIMING } from '/scene/studio-cat.js';
import { solveRig } from '/scene/studio-rig.js';
import { drawCat } from '/scene/studio-draw.js';
import { rehearse } from '/scene/studio-cats.js';
void TIMING; void rehearse;
const ONLY = ${JSON.stringify(ONLY)}, CELL = ${CELL}, dpr = 2;
const DT = 1 / 240, LEFT = Math.PI, TOWARD = -Math.PI / 2;
const run = (c, s) => { for (let k = 0; k < Math.round(s / DT); k++) stepCat(c, DT); return c; };
const make = (posture, h, more = {}) => run(createCat({ id: 'a', seed: 11, node: 'floor', x: 0, z: 230, heading: h, posture, ...more }), 0.6);
const until = (c, phase, frac, d) => {           // into a program's phase, that share of the way
  let g = 0; while (c.prog && g++ < 9000 && (c.prog.plan.phases[c.prog.i] || {}).k !== phase) stepCat(c, DT);
  const ph = c.prog && c.prog.plan.phases[c.prog.i], T = (ph && ph.d) || d || 0.3;
  let k = Math.round(frac * T / DT); while (k-- > 0) { const now = c.prog && c.prog.plan.phases[c.prog.i]; if (!now || now.k !== phase) break; stepCat(c, DT); }
  return c;
};
const act = (name, from, h, phase, frac, extra) => { const c = make(from, h); startAction(c, name, extra || {}); return until(c, phase || name, frac); };
const SECTIONS = {};
const VIEWS = [['profile', LEFT], ['three-quarter', LEFT + 0.8], ['front', TOWARD], ['away', LEFT - 0.85], ['rear', Math.PI / 2]];
SECTIONS.idle = ['The idles, from five sides', ['stand', 'sit', 'loaf', 'curl'].flatMap(p => VIEWS.map(([n, h]) => [p + ', ' + n, () => make(p, h)]))];
SECTIONS.action = ['The click actions', [
  ['stretch', () => act('stretch', 'sit', LEFT, 'stretch', 0.45)], ['stretch, three-quarter', () => act('stretch', 'sit', LEFT + 0.8, 'stretch', 0.45)],
  ['groom', () => act('groom', 'sit', LEFT, 'groom', 0.4)], ['groom, three-quarter', () => act('groom', 'sit', LEFT + 0.8, 'groom', 0.55)],
  ['look at the viewer', () => act('look', 'sit', LEFT, 'look', 0.6)], ['look, from a loaf', () => act('look', 'loaf', LEFT, 'look', 0.6)],
  ['sitting down', () => act('pose', 'stand', LEFT, 'pose', 0.5, { posture: 'sit' })], ['settling to a loaf', () => act('settleDown', 'sit', LEFT, 'pose', 0.5)],
  ['curling up', () => act('settleDown', 'loaf', LEFT, 'pose', 0.5)], ['waking', () => act('wake', 'curl', LEFT, 'wake', 0.3)],
  ...[0.3, 0.55, 0.8, 1.1].map(t => ['turning round, ' + t + ' s', () => { const c = make('stand', LEFT); startAction(c, 'reposition', { target: { x: 0, z: 230, heading: 0 }, posture: 'sit' }); return run(c, t); }]),
  ['ear flick', () => { const c = make('sit', LEFT + 0.4); c.ch.earL = c.ch.earR = 1; return c; }],
]];
const walking = (h, phase) => {
  const c = make('stand', h), L = 260, f = [Math.cos(h), Math.sin(h)];
  c.pos[0] -= f[0] * 130; c.pos[2] -= f[1] * 130; for (const q of c.feet) { q.p[0] -= f[0] * 130; q.p[2] -= f[1] * 130; }
  startAction(c, 'reposition', { target: { x: c.pos[0] + f[0] * L, z: c.pos[2] + f[1] * L, heading: h }, posture: 'sit' });
  let g = 0; while (g++ < 4000 && c.gait < 4 + phase) stepCat(c, DT);
  return c;
};
SECTIONS.walk = ['A walk: one stride in eight', [
  ...Array.from({ length: 8 }, (_, i) => ['stride ' + i + '/8', () => walking(LEFT, i / 8)]),
  ...[0, 2, 4, 6].map(i => ['three-quarter ' + i + '/8', () => walking(LEFT + 0.6, i / 8)]),
  ...[0, 4].map(i => ['away ' + i + '/8', () => walking(LEFT - 0.9, i / 8)]), ...[0, 4].map(i => ['toward ' + i + '/8', () => walking(TOWARD + 0.25, i / 8)]),
]];
const leg = (id, phase, frac, d) => () => {
  const e = EDGES.find(x => x.id === id), f = [Math.cos(e.heading), Math.sin(e.heading)];
  const c = createCat({ id: 'r', seed: 3, node: e.from, x: e.launch[0] - f[0] * 8, z: e.launch[1] - f[1] * 8, heading: e.heading, posture: 'stand' });
  run(c, 0.3); startLeg(c, id); return until(c, phase, frac, d);
};
const UP = 'floor>chaise', DOWN = 'chaise>floor';
SECTIONS.up = ['An up-jump, ' + UP, [['gather', leg(UP, 'gather', 0.9)], ['launch', leg(UP, 'launch', 0.5)], ['leaving', leg(UP, 'launch', 1)], ['flight 1/3', leg(UP, 'flight', 0.33)], ['flight 2/3', leg(UP, 'flight', 0.66)], ['touch', leg(UP, 'touch', 0.4)], ['compress', leg(UP, 'compress', 0.8)], ['recover', leg(UP, 'recover', 0.8)]]];
SECTIONS.down = ['A down-jump, ' + DOWN, [['peer', leg(DOWN, 'peer', 0.9)], ['reach', leg(DOWN, 'reach', 0.8)], ['pour', leg(DOWN, 'pour', 0.5)], ['pouring off', leg(DOWN, 'pour', 1)], ['fall', leg(DOWN, 'fall', 0.5, 0.2)], ['touch', leg(DOWN, 'touch', 0.5)], ['compress', leg(DOWN, 'compress', 0.8)], ['recover', leg(DOWN, 'recover', 0.8)]]];
const out = document.getElementById('o');
for (const [key, [title, cells]] of Object.entries(SECTIONS)) {
  if (ONLY.length && !ONLY.includes(key)) continue;
  const h2 = document.createElement('h2'); h2.textContent = title; out.append(h2);
  const g = document.createElement('div'); g.className = 'g'; out.append(g);
  for (const [name, f] of cells) {
    const cat = f(), rig = solveRig(cat);
    const fig = document.createElement('figure'), cv = document.createElement('canvas'), cap = document.createElement('figcaption');
    cv.width = cv.height = CELL * dpr; cv.style.width = cv.style.height = CELL + 'px'; cap.textContent = name; fig.append(cv, cap); g.append(fig);
    const x = cv.getContext('2d'); x.scale(dpr, dpr);
    // the room's camera, brought close: a cat 72 cm across fills the cell at any depth
    const mid = rig.spine[3].p, base = createView(1280, 800), k = CELL / (74 * base.scaleAt(mid[2])), v = createView(1280 * k, 800 * k), c0 = v.p(mid[0], Math.max(mid[1] - 2, 0), mid[2]);
    x.translate(CELL / 2 - c0.x, CELL * 0.54 - c0.y);
    drawCat(x, v, rig);
  }
}
window.ready = true;
</script>`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
  if (rel === '__poses.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: COLS * CELL + 40, height: 900 }, deviceScaleFactor: +opt('scale', 1) });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/__poses.html`);
await page.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(() => {});
await page.screenshot({ path: OUT, fullPage: true });
console.log(errs.length ? `errors: ${errs.join('; ')}` : 'no errors', OUT);
await browser.close();
server.close();
