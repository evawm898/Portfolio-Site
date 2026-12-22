#!/usr/bin/env node
/* shoot-offline.mjs — what the offline work changes on screen, measured: ten pages, desktop and phone.

     NODE_PATH=$(npm root -g) node tools/pwa/shoot-offline.mjs <out-dir> --base <worktree of main>

   S1  no worker (a first visit, a deploy preview, localhost): each page is PIXEL-IDENTICAL to the same page on the base
       tree — the offline work adds nothing a visitor without a worker can see.
   S2  a worker controls the page (production after the first visit): every pixel that differs from the S1 shot of the
       same tree lies inside the page's <footer> — the "Save site for offline" control and nothing else. A page with no
       footer is identical.
   Both trees are served from their own folders on two ports; external hosts are refused (fonts fall back the same way
   on both); motion is reduced and each shot waits for two byte-identical frames. Writes <page>-<view>-{base,head,sw}.png.
   NOISE: this renderer is not deterministic between page sessions (a video's buffered-range bar, the anti-aliasing of a
   line of text), so each page is also shot twice more on THIS tree with nothing changed, and a differing pixel counts
   only where those same-tree controls agree with each other (dilated 3 px). The noise pixels are reported, never hidden. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { PNG } = require('pngjs');   // dev-only: npm i --no-save pngjs (or on NODE_PATH)
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const OUT = path.resolve(args[0] || 'shots-offline'); const BASE = args.includes('--base') ? path.resolve(args[args.indexOf('--base') + 1]) : null;
if (!BASE) { console.error('need --base <worktree>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });

const ONLY = args.includes('--only') ? new RegExp(args[args.indexOf('--only') + 1]) : null;
const PAGES = ['/', '/about', '/field-notes', '/textile-101', '/dyeing', '/cards', '/textile-gauge-reader', '/projects/thermochromic-collection', '/smart-textiles', '/weave'];
const VIEWS = [{ name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }];
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const serve = root => new Promise(res => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; else if (!path.extname(p) && fs.existsSync(path.join(root, p + '.html'))) p += '.html';
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, () => res(s)); });
const [sHead, sBase] = [await serve(REPO), await serve(BASE)];
const url = (s, p) => `http://localhost:${s.address().port}${p}`;

const decode = buf => { const p = PNG.sync.read(buf); return p; };
/* where three shots of the same page on the same tree disagree, grown by 3 px: the renderer's own noise */
function noiseMask(bufs) {
  const P = bufs.map(decode), W = P[0].width, H = Math.min(...P.map(p => p.height)), m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4;
    if (P.some(p => p.width !== W || p.data[i] !== P[0].data[i] || p.data[i + 1] !== P[0].data[i + 1] || p.data[i + 2] !== P[0].data[i + 2]))
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < H && xx >= 0 && xx < W) m[yy * W + xx] = 1; } }
  return { m, W, H };
}
function diff(a, b, noise) {              // count and bounding box of differing pixels (device px) outside the noise, or a size mismatch
  const A = decode(a), B = decode(b);
  if (A.width !== B.width || A.height !== B.height) return { size: `${A.width}x${A.height} vs ${B.width}x${B.height}`, n: Infinity };
  let n = 0, q = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < A.data.length; i += 4) if (A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2]) {
    const px = (i / 4) % A.width, py = Math.floor(i / 4 / A.width);
    if (noise && py < noise.H && noise.m[py * noise.W + px]) { q++; continue; }
    n++; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
  return { n, noise: q, box: n ? [x0, y0, x1, y1] : null };
}
async function settled(page) {
  await page.waitForTimeout(400); let prev = null;
  for (let i = 0; i < 12; i++) { const b = await page.screenshot({ fullPage: true }); if (prev && b.equals(prev)) return b; prev = b; await page.waitForTimeout(300); }
  return prev;
}

const browser = await chromium.launch();
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
for (const v of VIEWS) {
  const ctxFor = async () => { const c = await browser.newContext({ ...v, reducedMotion: 'reduce', serviceWorkers: 'allow' }); await c.route(u => !/^http:\/\/localhost/.test(u.toString()), r => r.abort()); return c; };
  const cBase = await ctxFor(), cHead = await ctxFor(), cSw = await ctxFor();
  // the worker context: register /sw.js once, let it install and save core
  const boot = await cSw.newPage(); await boot.goto(url(sHead, '/'), { waitUntil: 'load' });
  await boot.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
  await boot.reload({ waitUntil: 'load' }); await boot.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }); await boot.waitForTimeout(1500); await boot.close();
  for (const p of PAGES.filter(p => !ONLY || ONLY.test(p))) {
    const tag = (p === '/' ? 'index' : p.slice(1).replace(/\//g, '_')) + '-' + v.name;
    const shot = async (ctx, s) => { const pg = await ctx.newPage(); await pg.goto(url(s, p), { waitUntil: 'load' }); const b = await settled(pg);
      const footer = await pg.evaluate(() => { const f = document.querySelector('footer'); if (!f) return null; const r = f.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY]; });
      const ctl = await pg.evaluate(() => !!document.querySelector('footer .em-off')); await pg.close(); return { b, footer, ctl }; };
    const base = await shot(cBase, sBase), head = await shot(cHead, sHead), sw = await shot(cSw, sHead);
    fs.writeFileSync(path.join(OUT, `${tag}-base.png`), base.b); fs.writeFileSync(path.join(OUT, `${tag}-head.png`), head.b); fs.writeFileSync(path.join(OUT, `${tag}-sw.png`), sw.b);
    const c1 = await shot(cHead, sHead), c2 = await shot(cHead, sHead);
    const noise = noiseMask([head.b, c1.b, c2.b]);
    const d1 = diff(base.b, head.b, noise);
    ok(d1.n === 0, `S1 ${tag}: no worker, base vs this branch: ${d1.size || d1.n + ' px differ'}${d1.noise ? ` (${d1.noise} px inside the same-tree noise)` : ''}`);
    const d2 = diff(head.b, sw.b), dpr = v.deviceScaleFactor;
    let inside = d2.n === 0;
    if (d2.box && sw.footer) { const [x0, y0, x1, y1] = d2.box.map(c => c / dpr), f = sw.footer; inside = x0 >= f[0] - 1 && y0 >= f[1] - 1 && x1 <= f[2] + 1; void y1; }
    if (d2.size && sw.footer && sw.ctl) inside = true;        // the control lengthens the page: the growth is the footer's, checked by S2b
    ok(inside, `S2 ${tag}: with a worker, ${d2.size ? 'page grows ' + d2.size : d2.n + ' px differ'}${d2.box ? ' in [' + d2.box.map(c => Math.round(c / dpr)).join(',') + ']' : ''}; footer ${sw.footer ? '[' + sw.footer.map(Math.round).join(',') + ']' : 'none'}; control ${sw.ctl ? 'shown' : 'absent'}`);
    if (d2.size) {                                           // the same check above the footer: everything before it is unchanged
      const A = decode(head.b), B = decode(sw.b), top = Math.floor(sw.footer[1] * dpr); let n = 0, q = 0;
      for (let y = 0; y < Math.min(top, A.height, B.height); y++) for (let x = 0; x < A.width; x++) { const i = (y * A.width + x) * 4; if (A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2]) { if (y < noise.H && noise.m[y * noise.W + x]) q++; else n++; } }
      ok(n === 0, `S2b ${tag}: everything above the footer is identical (${n} px differ${q ? `; ${q} inside the same-tree noise` : ''})`);
    }
  }
  await cBase.close(); await cHead.close(); await cSw.close();
}
await browser.close(); sHead.close(); sBase.close();
console.log(fails ? `\n${fails} FAILED` : '\nall checks passed'); process.exit(fails ? 1 : 0);
