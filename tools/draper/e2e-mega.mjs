#!/usr/bin/env node
/* e2e-mega.mjs — the page, driven in Chromium at the Duo's sizes, for what tools/draper/MEGA-PLAN.md built.

     node tools/draper/e2e-mega.mjs                          every file in tools/draper/e2e/
     node tools/draper/e2e-mega.mjs --only=make --shots=dir  one of them, keeping its pictures

   An e2e file exports default async (t). t has: open(w, h) -> { c, p, cdp, pen, tap, drag, touch, frames, shot }, ok, near, SIZES, tmp.
   pen/tap/drag send pointer events of type "pen"; touch sends touches. What this cannot test is Safari and a real Pencil. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { enter, toTab } from './e2e/nav.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), args = process.argv.slice(2);
const flag = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || null, ONLY = flag('only'), SHOTS = flag('shots');
export const SIZES = { folded: [382, 618], foldedWide: [466, 678], unfolded: [626, 890], unfoldedWide: [890, 626] };
const results = [];
const ok = (cond, name, more = '') => { results.push({ name, ok: !!cond }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${more !== '' && !cond ? `  [${more}]` : ''}`); return !!cond; };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch { /* next */ } } if (!pw) throw new Error('playwright not found');
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/draper' || p === '/draper-next') p += '.html'; const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); return r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/draper`, br = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), errors = [], off = [];
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'draper-e2e-'));
async function open(w, h, { route = null, ...o } = {}) {                 // route: another page of the site, e.g. 'draper-next'
  const c = o.context || await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true, ...o }), p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (q) => { if (!q.url().startsWith(url.slice(0, -7)) && !/^(blob|data):/.test(q.url())) off.push(q.url()); });
  await p.goto(route ? `${url.slice(0, -6)}${route}` : url); await p.waitForSelector('html[data-ready]', { timeout: 15000 }); await enter(p); const cdp = await c.newCDPSession(p);
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const frames = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const tap = async (q) => { await pen('mousePressed', ...q); await pen('mouseReleased', ...q); await frames(); };
  const drag = async (a, b, n = 6) => { await pen('mousePressed', ...a); for (let i = 1; i <= n; i++) await pen('mouseMoved', a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); await pen('mouseReleased', ...b); await frames(); };
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const shot = async (name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
  const steps = async (text) => { await toTab(p, 'project'); await p.fill('#moreSteps', text); await p.click('#doSteps'); await frames(); };
  const flat = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  return { c, p, cdp, pen, tap, drag, touch, frames, shot, steps, flat };
}
const files = fs.readdirSync(path.join(HERE, 'e2e')).filter((f) => f.endsWith('.mjs') && (!ONLY || ONLY.split(',').includes(f.replace(/\.mjs$/, '')))).sort();
for (const f of files) { const m = await import(pathToFileURL(path.join(HERE, 'e2e', f)).href); try { await m.default({ open, ok, near, SIZES, tmp, REPO, url, browser: br }); } catch (e) { ok(false, `${f} ran to its end`, e.stack || String(e)); } }
ok(errors.length === 0, 'Z1 no script errors', errors.join(' | ')); ok(off.length === 0, 'Z2 nothing is asked of any other server', off.join());
await br.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`); process.exit(bad.length ? 1 : 0);
