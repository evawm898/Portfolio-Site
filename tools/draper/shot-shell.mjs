#!/usr/bin/env node
/* shot-shell.mjs — pictures of /draper's shell at the Duo's sizes: the home screen, the six steps, a seam being walked, an
   operation opened from what it acts on, the labels. Every state is reached by taps on the page and pencil taps on the drawing.

     node tools/draper/shot-shell.mjs [dir]        default docs/img/draper-shell */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), OUT = path.resolve(process.argv[2] || path.join(REPO, 'docs/img/draper-shell'));
const SIZES = { folded: [382, 618], unfolded: [626, 890], wide: [890, 626] };
const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch { /* next */ } } if (!pw) throw new Error('playwright not found');
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', png: 'image/png' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (!path.extname(p)) p += '.html'; const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}`, br = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
fs.mkdirSync(OUT, { recursive: true });
for (const [size, [w, h]] of Object.entries(SIZES)) {
  const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.goto(`${base}/draper`); await p.waitForSelector('html[data-ready]'); const cdp = await c.newCDPSession(p);
  const frames = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const tap = async (q) => { await pen('mousePressed', ...q); await pen('mouseReleased', ...q); await frames(); };
  const drag = async (a, b) => { await pen('mousePressed', ...a); for (let i = 1; i <= 6; i++) await pen('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6); await pen('mouseReleased', ...b); await frames(); };
  const spot = (piece, at) => p.evaluate(([a, b]) => { const v = window.__draper.view, r = v.cv.getBoundingClientRect(), pl = v.place(a), pc = v.pat.pieces[a]; let q; if (typeof b === 'string') q = pc.points[b]; else { const e = pc.edges.find((x) => x.id === b.edge), A = pc.points[e.from], B = pc.points[e.to], t = b.t; q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; } const s = v.px([q[0] + pl[0], q[1] + pl[1]]); return [s[0] + r.left, s[1] + r.top]; }, [piece, at]);
  const shot = async (name) => { await frames(); await p.screenshot({ path: path.join(OUT, `${size}-${name}.png`) }); };
  const home = () => p.waitForFunction(() => document.getElementById('home').hidden);
  await shot('1-home');
  await p.click('#home-demo-a'); await home(); await shot('2-demo-a'); await p.click('#hint-ok');
  await p.click('#rail-check'); await p.click('#tab-review'); await shot('3-check-review');
  await p.click('#rail-cut'); await shot('4-cut-pdf');
  await p.click('#rail-block'); await shot('5-block');
  await p.click('#rail-fabric'); await shot('6-fabric');
  await p.click('#toHome'); await p.click('#home-bodice'); await p.waitForFunction(() => window.__draper.project.block.name === 'Basic bodice' && document.getElementById('home').hidden); await frames();
  { const a = await spot('back', 'shoulder_tip'); await drag(a, [a[0] + 9, a[1] + 1]); await shot('7-seam-broken'); await p.click('#strip'); await shot('8-seam-walked'); await p.click('#ctx-true'); await shot('9-seam-trued'); }
  { await tap(await spot('front', 'bust_point')); await shot('10-dart-selected'); await p.click('#ctx-move-dart'); await frames(); await p.evaluate(() => document.querySelector('#hint-ok')?.click()); await shot('11-dart-form'); await p.click('#rail-design'); await p.click('#tab-design'); }
  { await tap(await spot('front', { edge: 'side', t: 0.5 })); await p.evaluate(() => document.querySelector('#hint-ok')?.click()); await p.click('#help'); await shot('12-labels'); await p.click('#help-gestures'); await shot('13-gestures'); await p.click('#sheet-close'); await p.click('#help'); }
  await p.click('#toHome'); await p.waitForFunction(() => !document.getElementById('home').hidden); await shot('14-home-with-projects');
  await p.click('#home-demo-b'); await home(); await p.click('#rail-drape'); await p.click('#drapeGo').catch(() => {}); await p.waitForFunction(() => document.getElementById('drapeSay')?.dataset.state === 'rest', null, { timeout: 120000 }).catch(() => {}); await shot('15-drape');
  await c.close();
}
await br.close(); srv.close(); console.log(`wrote ${fs.readdirSync(OUT).length} pictures to ${OUT}`);
