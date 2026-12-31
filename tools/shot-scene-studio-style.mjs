#!/usr/bin/env node
// shot-scene-studio-style.mjs — still lifes of scene 4's cats, on every surface.
//
//   node tools/shot-scene-studio-style.mjs <out.png> [--set surfaces|eyes] [--at 2026-12-31T17:00:00Z,...]
//                                          [--root <tree>] [--cats 3] [--cell 380] [--title "..."]
//
//   surfaces  a row for each surface, a column for each cat: what "every cat on
//             every surface" looks like at one moment (or, with several, at each)
//   eyes      the two candidates side by side, without eyes and with them, on
//             the chaise and on the floor
//
// Drawn by the SHIPPED modules (of `--root`, so an older tree can be drawn
// beside this one) on a page this tool serves. A cat is put on its surface and
// stepped a second and a half from rest: a still life, not the scene.
//
// WITH EACH CELL IS HOW WELL THE CAT READS THERE: the contrast ratio between
// the cat's black and what is within four pixels of its outline, at the darkest
// twentieth of the way round and at the middle. Printed, and never a bar.
//
// Nothing here is a gate. tools/verify-scene-studio.mjs is.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const REPO = path.resolve(opt('root', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')));
const OUT = path.resolve(args[0] || 'studio-style.png');
const SET = opt('set', 'surfaces'), CATS = +opt('cats', 3), CELL = +opt('cell', 380);
const AT = opt('at', '2026-12-31T17:00:00Z').split(',').map(s => Date.parse(s));
fs.mkdirSync(path.dirname(OUT), { recursive: true });

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const root of [...(process.env.NODE_PATH || '').split(path.delimiter), '/opt/node22/lib/node_modules', '/usr/lib/node_modules']) {
    if (root && fs.existsSync(path.join(root, 'playwright', 'index.js'))) return require(path.join(root, 'playwright'));
  }
  return require('playwright');
}

const W = 1280, H = 800;
const PAGE = `<!doctype html><meta charset="utf-8"><canvas id="sheet"></canvas>
<script type="module">
import * as Room from '/scene/studio-room.js';
import { createCat, stepCat } from '/scene/studio-cat.js';
import { solveRig } from '/scene/studio-rig.js';
import * as Back from '/scene/studio-backdrop.js';
import * as Draw from '/scene/studio-draw.js';
import { drawRain } from '/scene/studio-rain.js';
const Light = await import('/scene/studio-light.js').catch(() => null);
const dpr = 2, W = ${W}, H = ${H}, view = Room.createView(W, H);
const plane = (w = W, h = H, k = dpr) => { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k, k); return x; };
const street = plane(), room = plane(), panes = plane();
Back.drawStreet(street, view); Back.drawRoom(room, view); if (Back.drawPanes) Back.drawPanes(panes, view);
const map = Light && Light.createLightMap(view);
// the room at an hour, without its cats
const rooms = new Map();
function roomAt(at) {
  if (rooms.has(at)) return rooms.get(at);
  const o = plane(), a = plane(), b = plane(), r = plane(), light = Light ? Light.lightAt(at) : null;
  if (Light) {
    let lit = null;
    if (!Light.isDay(light)) { const m = plane(map.w, map.h, 1), px = m.createImageData(map.w, map.h); Light.mixLight(map, light, px.data); m.putImageData(px, 0, 0); lit = { ...map, canvas: m.canvas }; }
    Back.lightStreet(a, view, street.canvas, light, panes.canvas);
    Back.lightRoom(b, view, room.canvas, lit, light, Room.LAMPS);
  }
  drawRain(r, view, 1021, light);
  for (const c of [Light ? a : street, r, Light ? b : room]) o.drawImage(c.canvas, 0, 0, W, H);
  const got = { canvas: o.canvas, light };
  rooms.set(at, got);
  return got;
}
const path_ = Room.NODES.sill.area.path, sillL = Room.ledgeLength(path_);
const lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
window.sheet = ({ rows, cols, cell, head, left, title }) => {
  const c = document.getElementById('sheet'), T = 44; c.width = left + cols * cell; c.height = T + rows.length * cell + rows.length * head;
  const x = c.getContext('2d'); x.fillStyle = '#f4f2ee'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#222'; x.font = '600 20px monospace'; x.fillText(title, 14, 29);
  const out = [];
  rows.forEach((R, j) => {
    const y = T + j * (cell + head);
    x.fillStyle = '#222'; x.font = '600 15px monospace'; x.fillText(R.label, 14, y + 17);
    R.cells.forEach((q, i) => {
      const S = roomAt(q.at);
      let { node, x: px, z, heading, s } = q;
      if (node === 'sill') { const l = Room.ledgeAt(path_, sillL * s); px = l.x; z = l.z; }
      const cat = createCat({ id: q.id, seed: 11 + i * 7, node, x: px, z, heading, posture: q.posture });
      for (let k = 0; k < 180; k++) stepCat(cat, 1 / 120);
      cat.blinkT = 1;
      const f = plane(), rig = solveRig(cat);
      Draw.drawActors(f, view, [cat], [null], [rig], { eyes: q.eyes !== false }, S.light);
      const at = view.p(px, Room.NODES[node].y + 14, z), w = (q.wide || 118) * at.s, sx = Math.max(0, Math.min(W - w, at.x - w / 2)), sy = Math.max(0, Math.min(H - w, at.y - w / 2));
      const X = left + i * cell, Y = y + head;
      x.imageSmoothingQuality = 'high';
      for (const p of [S.canvas, f.canvas]) x.drawImage(p, sx * dpr, sy * dpr, w * dpr, w * dpr, X, Y, cell - 6, cell - 6);
      // how it reads: what lies within a few pixels of its outline, against black
      const both = plane(); both.drawImage(S.canvas, 0, 0, W, H); both.drawImage(f.canvas, 0, 0, W, H);
      const bx = Math.floor(sx * dpr), by = Math.floor(sy * dpr), n = Math.floor(w * dpr), D = both.getImageData(bx, by, n, n).data;
      const ink = (a, b) => { const k = 4 * (b * n + a); return D[k] + D[k + 1] + D[k + 2] === 0; }, ring = [];
      for (let b = 8; b < n - 8; b += 2) for (let a = 8; a < n - 8; a += 2) if (ink(a, b)) for (const [u, v] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) if (!ink(a + u, b + v) && ink(a + u / 4, b + v / 4) === false) { const k = 4 * ((b + v) * n + a + u); ring.push((lum(D[k], D[k + 1], D[k + 2]) + 0.05) / 0.05); }
      ring.sort((a, b) => a - b);
      const read = { low: ring[Math.floor(ring.length * 0.05)] || 0, mid: ring[ring.length >> 1] || 0 };
      out.push({ row: R.label, ...q, ...read });
      x.fillStyle = '#444'; x.font = '12px monospace'; x.fillText(q.note + '  ' + read.low.toFixed(2) + ' / ' + read.mid.toFixed(1), X + 2, y + head - 5);
    });
  });
  return { url: c.toDataURL('image/png'), out };
};
window.ready = true;
</script>`;

function serve() {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (rel === '__style.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
    const f = path.join(REPO, rel);
    if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(f));
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

// heading: forward in plan is [cos h, sin h] over (x, z); the camera is at -z
const TOWARD = -Math.PI / 2, IDS = ['ink', 'soot', 'jet'];
const SURFACES = [
  { label: 'floor', at: { node: 'floor', x: -40, z: 220 }, wide: 150, poses: [['sit', Math.PI + 0.35], ['stand', 0.1], ['loaf', TOWARD + 0.9]] },
  { label: 'chair, left', at: { node: 'chairL', x: -56, z: 408 }, poses: [['sit', 0.3], ['loaf', TOWARD + 0.6], ['curl', 0.4]] },
  { label: 'chair, right', at: { node: 'chairR', x: 56, z: 408 }, poses: [['loaf', TOWARD - 0.7], ['sit', Math.PI - 0.3], ['sit', TOWARD - 0.3]] },
  { label: 'table', at: { node: 'table', x: 0, z: 418 }, poses: [['curl', 2.6], ['sit', TOWARD + 0.4], ['loaf', Math.PI]] },
  { label: 'windowsill', at: { node: 'sill', s: 0.36 }, poses: [['sit', Math.PI - 0.4], ['loaf', 0], ['stand', Math.PI]] },
  { label: 'chaise', at: { node: 'chaise', x: 163, z: 292 }, poses: [['loaf', TOWARD - 0.5], ['sit', Math.PI], ['curl', 2.2]] },
];
const hour = (ms) => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false });
const rows = SET === 'eyes'
  ? ['chaise', 'floor'].flatMap(k => { const S = SURFACES.find(s => s.label === k); return [['sit', Math.PI + 0.5], ['sit', TOWARD + 0.25]].map(([posture, heading], i) => ({ label: `${k}, ${i ? 'facing you' : 'three-quarter'}`,
      cells: AT.flatMap(at => [false, true].map(eyes => ({ ...S.at, id: 'ink', posture, heading, at, eyes, wide: k === 'floor' ? 110 : 96, note: `${eyes ? 'simple eyes' : 'eyeless'}, ${hour(at)}` }))) })); })
  : SURFACES.map(S => ({ label: S.label, cells: AT.flatMap(at => IDS.slice(0, CATS).map((id, i) => ({ ...S.at, wide: S.wide, id, posture: S.poses[i][0], heading: S.poses[i][1], at, note: `${id}, ${hour(at)}` }))) }));

const server = await serve();
const browser = await loadPlaywright().chromium.launch();
const page = await browser.newPage();
page.on('pageerror', e => { console.error(e.message); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${server.address().port}/__style.html`);
await page.waitForFunction(() => window.ready);
const { url, out } = await page.evaluate(q => window.sheet(q), { rows, cols: rows[0].cells.length, cell: CELL, head: 38, left: 8, title: opt('title', 'Scene 4: ' + (SET === 'eyes' ? 'without eyes, and with' : 'every cat on every surface')) });
fs.writeFileSync(OUT, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
for (const o of out) console.log(`${o.row.padEnd(28)} ${o.note.padEnd(22)} contrast at the darkest 1/20 of its outline ${o.low.toFixed(2)}, middle ${o.mid.toFixed(2)}`);
console.log(OUT);
await browser.close();
server.close();
