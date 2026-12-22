#!/usr/bin/env node
/* shot-ia-screens.mjs — the IA build's screenshots (docs/ia-build-plan.md, step 9).

     NODE_PATH=$(npm root -g) node tools/shot-ia-screens.mjs [outDir=docs/ia-screens]

   desktop  1280 x 800, the whole page for the five section pages, the first screen for the tool pages.
   phone    393 x 852 @2x with iPhone-like safe-area insets (top 59, bottom 34) set through CDP, so env(safe-area-*)
            resolves as on the phone; the two bands the OS owns are drawn in translucent red. First screen, plus the
            whole About page (to show it reads cleanly with no photos in assets/about/).
   Before a whole-page shot every image is made eager and scrolled into view (a full-page capture does not paint
   lazy, async-decoded images far below the first screen, though a browser shows them). External hosts are blocked; JPEG, quality 78. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(REPO, process.argv[2] || 'docs/ia-screens');
fs.mkdirSync(out, { recursive: true });
const SECTION = ['index', 'field-notes', 'workshop', 'about', 'more-links'];
const TOOLS = ['plot', 'print', 'shape-editor'];
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json' };
const server = await new Promise((res) => { const s = http.createServer((q, r) => {
  let p = path.join(REPO, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!p.startsWith(REPO) || !fs.existsSync(p)) { r.writeHead(404); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
}).listen(0, () => res(s)); });
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
async function shot(name, vp, dpr, insets, full, file) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, hasTouch: vp.width < 600 });
  await ctx.route((u) => !/^http:\/\/127\.0\.0\.1/.test(u.toString()) && !u.toString().startsWith('data:'), (r) => r.abort());
  const page = await ctx.newPage();
  if (insets) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets });
  await page.goto(`http://127.0.0.1:${port}/${name}.html`, { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(TOOLS.includes(name) ? 6000 : 800);
  if (full) { await page.evaluate(() => { for (const i of document.images) { i.loading = 'eager'; i.decoding = 'sync'; } }); await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); }); await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(500); }
  if (insets) await page.evaluate(({ top, bottom }) => { for (const [pos, h] of [['top', top], ['bottom', bottom]]) { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;right:0;${pos}:0;height:${h}px;background:rgba(255,40,40,.35);z-index:2147483647;pointer-events:none`; document.body.appendChild(d); } }, insets);
  await page.screenshot({ path: path.join(out, file), fullPage: full, type: 'jpeg', quality: 78 });
  await ctx.close(); console.log(file);
}
const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };
for (const n of SECTION) await shot(n, { width: 1280, height: 800 }, 1, null, true, `desktop-${n === 'index' ? 'home' : n}.jpg`);
for (const n of TOOLS) await shot(n, { width: 1280, height: 800 }, 1, null, false, `desktop-${n}.jpg`);
for (const n of [...SECTION, ...TOOLS]) await shot(n, { width: 393, height: 852 }, 2, INSETS, false, `phone-${n === 'index' ? 'home' : n}.jpg`);
await shot('about', { width: 393, height: 852 }, 2, INSETS, true, 'phone-about-full.jpg');
await browser.close(); server.close();
