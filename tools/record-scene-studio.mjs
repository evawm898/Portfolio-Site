#!/usr/bin/env node
// record-scene-studio.mjs — scene 4 as MOVING PICTURES, for judging by eye.
//
//   node tools/record-scene-studio.mjs ambient <dir> [--seconds 60] [--fps 30] [--seed 21]
//   node tools/record-scene-studio.mjs walk <dir> [--path '[[-150,225],[110,225]]'] [--cat 0] [--hz 240] [--clip x,y,w,h]
//   node tools/record-scene-studio.mjs jump <dir> [--edge floor>chairL] [--cat 0] [--hz 240] [--seed 21]
//   node tools/record-scene-studio.mjs day <dir> [--from 12:00] [--date 2026-12-31] [--fps 30] [--pxps 420]
//   node tools/record-scene-studio.mjs hours <dir> [--at 6:00,12:00,17:00,21:00] [--date 2026-12-31]
//
// A passing gate is not evidence that the scene reads well, so this makes the
// thing itself: frames of the REAL page (/scene.html?scene=4), and, where
// ffmpeg is on the path, a video of them.
//
// THE FRAMES ARE EXACT, NOT SAMPLED FROM A LIVE PAGE. The shell's own loop is
// paused; each frame advances the scene by exactly 1/fps of simulated time
// (through the scene's __pump, in its own 1/120 s slices) and is redrawn once
// (the shell's `step`) before it is photographed. So 60 s of video is 60 s of
// the cats' time, at real speed, with no frame lost to a slow screenshot —
// which a screen recording of headless Chromium cannot promise.
//
//   ambient   the cats left alone: the director, as the page runs it. With
//             --part k/n a process photographs only its share of the frames (the
//             run is the same run in each), and `--encode` joins them
//   walk      a cat staged on the floor and sent along a path, at `hz` frames a
//             second, played at 60: slow motion
//   jump      one leg, forced by the dev harness from a still room, captured at
//             `hz` frames a second (240 by default) and written as a video that
//             plays at a quarter speed, plus a strip of every 8th frame
//   day       the wheel turned through a whole day and let go, by the page's own
//             clock (studio-light.js), with the time of day written in the corner
//   hours     a still at each time of day, in Boston
//
// Every mode takes --at-hour hh:mm to hold the light at one time of day; without
// it, noon, so that a recording does not depend on when it is made.
//
// Nothing here is a gate. tools/verify-scene-studio.mjs is.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const mode = argv[0];
const OUT = path.resolve(argv[1] || 'studio-recording');
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
if (!['ambient', 'walk', 'jump', 'day', 'hours'].includes(mode)) { console.error('usage: record-scene-studio.mjs ambient|walk|jump|day|hours <dir> [...]'); process.exit(2); }
// an instant, from a time of day in Boston
const boston = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number), utc = Date.parse(`${opt('date', '2026-12-31')}T00:00:00Z`) + (h * 60 + m) * 60000;
  const there = new Date(utc).toLocaleString('sv-SE', { timeZone: 'America/New_York' }).replace(' ', 'T') + 'Z';
  return utc + (utc - Date.parse(there));
};
const PART = opt('part', '0/1').split('/').map(Number);
const SCALE = +opt('scale', 1);
if (!argv.includes('--part') && !argv.includes('--encode')) fs.rmSync(path.join(OUT, 'frames'), { recursive: true, force: true });   // this tool's own frames from an earlier run
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const root of [...(process.env.NODE_PATH || '').split(path.delimiter), '/opt/node22/lib/node_modules', '/usr/lib/node_modules']) {
    if (root && fs.existsSync(path.join(root, 'playwright', 'index.js'))) return require(path.join(root, 'playwright'));
  }
  return require('playwright');
}
function serve() {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    const f = path.join(REPO, rel);
    if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(f));
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}
const hasFfmpeg = () => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };

const encode = (rate, name, crf = 19) => { if (hasFfmpeg()) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(rate), '-i', path.join(OUT, 'frames', 'f%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(crf), '-movflags', '+faststart', path.join(OUT, name)]); };
if (argv.includes('--encode')) { encode(+opt('fps', 30), 'ambient.mp4', +opt('crf', 21)); process.exit(0); }

const server = await serve();
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const W = 1280, H = 800;
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
const dev = '';   // the dev harness's commands work without its panel or overlay
await page.goto(`http://127.0.0.1:${server.address().port}/scene.html?scene=4&seed=${opt('seed', 21)}${dev}`);
await page.waitForFunction(() => window.__scene && window.__scene.activeId === 4 && window.__scene.frames > 5);
await page.evaluate(() => { window.__scene.pause(true); const p = document.querySelector('.scene-dev'); if (p) p.style.display = 'none'; });
// the page has already run a few live frames, a different few each time: mount
// the scene afresh with the clock stopped, so that every run is the same run
// (mounting starts the clock again, so it is stopped in the same breath)
const t0 = await page.evaluate(async () => {
  const S = window.__scene;
  for (const id of [3, 4]) { await S.activate(id); S.pause(true); }
  S.step();
  return S.sceneState().t;
});
if (t0 !== 0) throw new Error(`the scene had already run ${t0} s when it was stopped`);
await page.evaluate((at) => { window.__scene.sceneQuery('dev', { op: 'clock', at }); }, boston(opt('at-hour', '12:00')));
// A frame is the scene's own canvases laid over one another, as the page lays
// them, read back directly: a screenshot of the page takes ten times as long.
const shoot = async (n, clip = { x: 0, y: 0, width: W, height: H }, words = null) => {
  const url = await page.evaluate(([c, k, words]) => {
    const o = window.__shot || (window.__shot = document.createElement('canvas')), w = Math.round(c.width * k), h = Math.round(c.height * k);
    if (o.width !== w || o.height !== h) { o.width = w; o.height = h; }
    const x = o.getContext('2d');
    for (const s of document.querySelectorAll('#scene-stage canvas')) x.drawImage(s, c.x * k, c.y * k, w, h, 0, 0, w, h);
    if (words) { x.font = `600 ${22 * k}px monospace`; x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, h - 44 * k, w, 44 * k); x.fillStyle = '#fff'; x.fillText(words, 18 * k, h - 15 * k); }
    return o.toDataURL('image/jpeg', 0.95);
  }, [clip, SCALE, words]);
  fs.writeFileSync(frame(n), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
};
const frame = (n) => path.join(OUT, 'frames', `f${String(n).padStart(5, '0')}.jpg`);

if (mode === 'ambient') {
  const secs = +opt('seconds', 60), fps = +opt('fps', 30);
  const log = [];
  const start = Math.ceil(secs * fps * PART[0] / PART[1]);   // up to its share, run and not drawn
  await page.evaluate(([dt, m]) => { for (let i = 0; i < m; i++) window.__scene.scenePump(dt); }, [1 / fps, start]);
  for (let n = start; n < secs * fps; n++) {
    await page.evaluate((dt) => { window.__scene.scenePump(dt); window.__scene.step(); }, 1 / fps);
    if (Math.floor(n * PART[1] / (secs * fps)) === PART[0]) await shoot(n);
    else break;
    if (n % fps === 0) {
      const st = await page.evaluate(() => window.__scene.sceneState());
      log.push(`${st.t.toFixed(1)} s  ` + st.cats.map(c => `${c.id}: ${c.node} ${c.action || (c.asleep ? 'asleep' : '-')}${c.phase ? '/' + c.phase : ''}`).join('   '));
    }
  }
  fs.writeFileSync(path.join(OUT, 'timeline.txt'), log.join('\n') + '\n');
  const st = await page.evaluate(() => window.__scene.sceneState());
  fs.writeFileSync(path.join(OUT, 'director-log.json'), JSON.stringify(st.log, null, 1));
if (PART[1] === 1) encode(fps, 'ambient.mp4', +opt('crf', 21));
  console.log(`${secs * fps} frames, ${secs} s at ${fps} fps -> ${OUT}${hasFfmpeg() ? '/ambient.mp4' : ''}`);
} else if (mode === 'day') {
  // the shipped clock, stepped a frame at a time by a wheel turned at a steady rate
  const fps = +opt('fps', 30), pxps = +opt('pxps', 420), now = boston(opt('from', '12:00'));
  await page.evaluate(async (now) => { document.querySelector('.scene-nav').style.display = 'none'; const L = await import('/scene/studio-light.js'); window.__day = { L, K: L.createClock(now), now, held: true, rest: 0 }; }, now);
  let n = 0;
  for (; n < fps * 60; n++) {
    const st = await page.evaluate(([dt, px]) => {
      const { L, K, now } = window.__day, S = window.__scene;
      if (window.__day.held && K.want < 23.7) L.scrub(K, px); else window.__day.held = false;
      L.stepClock(K, now, dt);
      if (!window.__day.held && K.off === 0) window.__day.rest += dt;
      const at = L.clockTime(K);
      S.sceneQuery('dev', { op: 'clock', at }); S.scenePump(dt); S.step();
      return { at, held: window.__day.held, rest: window.__day.rest };
    }, [1 / fps, pxps / fps]);
    const time = new Date(st.at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    await shoot(n, undefined, `${time.padEnd(9)} ${st.held ? 'scrolling' : st.rest ? 'now' : 'let go: back to now'}`);
    if (st.rest > 1) break;
  }
  encode(fps, 'day-scrub.mp4', +opt('crf', 21));
  console.log(`${n} frames, ${(n / fps).toFixed(1)} s -> ${OUT}`);
} else if (mode === 'hours') {
  await page.evaluate(() => { document.querySelector('.scene-nav').style.display = 'none'; });
  for (const hhmm of opt('at', '6:00,12:00,17:00,21:00').split(',')) {
    await page.evaluate((at) => { window.__scene.sceneQuery('dev', { op: 'clock', at }); window.__scene.step(); }, boston(hhmm));
    await shoot(0);
    fs.renameSync(frame(0), path.join(OUT, `${hhmm.replace(':', '')}.jpg`));
    console.log(path.join(OUT, `${hhmm.replace(':', '')}.jpg`));
  }
} else if (mode === 'walk') {
  const hz = +opt('hz', 240), cat = +opt('cat', 0), clip = opt('clip', '0,300,1280,500').split(',').map(Number);
  await page.evaluate(([c, p]) => { const S = window.__scene; document.querySelector('.scene-nav').style.display = 'none'; S.sceneQuery('dev', { op: 'hold', on: true }); S.sceneQuery('dev', { op: 'stage', cat: c, path: p }); }, [cat, JSON.parse(opt('path', '[[-150,225],[110,225]]'))]);
  let n = 0;
  for (; n < hz * 12; n++) {
    await page.evaluate((dt) => { window.__scene.scenePump(dt, dt); window.__scene.step(); }, 1 / hz);
    await shoot(n, { x: clip[0], y: clip[1], width: clip[2], height: clip[3] });
    if (!(await page.evaluate((c) => window.__scene.sceneState().cats[c].action, cat))) break;
  }
  encode(60, `walk-${hz}hz-slow.mp4`);
  console.log(`${n} frames at ${hz} Hz (${(n / hz).toFixed(2)} s of walking) -> ${OUT}`);
} else {
  const edge = opt('edge', 'floor>chairL'), cat = +opt('cat', 0), hz = +opt('hz', 240);
  await page.evaluate(() => { document.querySelector('.scene-nav').style.display = 'none'; window.__scene.sceneQuery('dev', { op: 'hold', on: true }); });
  // the other cat sits still; the forced cat is routed to the edge's start if need be
  const r = await page.evaluate(([c, e]) => window.__scene.sceneQuery('dev', { op: 'force', cat: c, edge: e }), [cat, edge]);
  if (!/^ok/.test(r)) throw new Error(r);
  // run any leg that gets it to the edge's start, then record the edge itself
  for (let g = 0; g < 60 * 120; g++) {
    const st = await page.evaluate(() => window.__scene.sceneState());
    if (st.cats[cat].edge === edge) break;
    await page.evaluate(() => { window.__scene.scenePump(1 / 120); window.__scene.step(); });
  }
  // frame the whole leg: the cat's bounds over the leg, padded
  let box = null, n = 0;
  const seen = [], ks = [];
  for (;;) {
    const st = await page.evaluate((c) => { const s = window.__scene.sceneState(); const b = window.__scene.sceneQuery('dev', { op: 'bounds', cat: c }); return { e: s.cats[c].edge, k: s.cats[c].phase, b }; }, cat);
    seen.push(st.b); ks.push(st.k);
    if (st.e !== edge && n > 10) break;
    // (step() redraws, which is what refreshes the rig the bounds are read from)
    await page.evaluate((dt) => { window.__scene.scenePump(dt, dt); window.__scene.step(); }, 1 / hz);
    n++;
    if (n > hz * 20) break;
  }
  // the walk up to it is left out: from half a second before it gathers, or peers
  const from = Math.max(0, ks.findIndex(k => k === 'gather' || k === 'peer') - Math.round(hz / 2));
  for (const b of seen.slice(from)) box = box ? { x0: Math.min(box.x0, b.x0), y0: Math.min(box.y0, b.y0), x1: Math.max(box.x1, b.x1), y1: Math.max(box.y1, b.y1) } : { ...b };
  // second pass: replay the leg from its snapshot (the dev harness's replay is
  // exact) and photograph every step
  await page.evaluate(() => window.__scene.sceneQuery('dev', { op: 'replay' }));
  await page.evaluate(() => window.__scene.pause(true));
  const pad = 60;
  const clip = { x: Math.max(0, Math.floor(box.x0 - pad)), y: Math.max(0, Math.floor(box.y0 - pad)) };
  clip.width = Math.min(W - clip.x, Math.ceil(box.x1 - box.x0 + 2 * pad)); clip.height = Math.min(H - clip.y, Math.ceil(box.y1 - box.y0 + 2 * pad));
  clip.width -= clip.width % 2; clip.height -= clip.height % 2;
  const phases = [];
  for (let k = -from; k < n - from; k++) {
    await page.evaluate((dt) => { window.__scene.scenePump(dt, dt); window.__scene.step(); }, 1 / hz);
    if (k < 0) continue;
    await shoot(k, clip);
    const st = await page.evaluate((c) => window.__scene.sceneState().cats[c], cat);
    phases.push(`${(k / hz).toFixed(4)} s  ${st.phase || '-'}`);
  }
  fs.writeFileSync(path.join(OUT, 'phases.txt'), phases.join('\n') + '\n');
  if (hasFfmpeg()) {
    // played at 60 fps: a quarter of real speed for 240 Hz frames
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', path.join(OUT, 'frames', 'f%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(OUT, `jump-${hz}hz-quarter-speed.mp4`)]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(hz), '-i', path.join(OUT, 'frames', 'f%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-r', String(hz), path.join(OUT, `jump-${hz}hz-real-speed.mp4`)]);
  }
  console.log(`${n - from} frames of ${edge} at ${hz} Hz (${((n - from) / hz).toFixed(2)} s) -> ${OUT}`);
}
await browser.close();
server.close();
