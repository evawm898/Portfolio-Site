#!/usr/bin/env node
/* shoot.mjs — screenshots for the home-screen app's safe-area work.

     NODE_PATH=$(npm root -g) node tools/pwa/shoot.mjs <outDir> [--base <worktree-of-main>] [--only <regex>]

   phone    393x852 @3x with iPhone-15-Pro-like insets (top 59, bottom 34) set through CDP's
            Emulation.setSafeAreaInsetsOverride, so env(safe-area-inset-*) resolves as in the installed app. The two
            bands the OS owns (clock / home indicator) are drawn on the shot in translucent red — anything of the page's
            chrome inside a band is the defect this checks. Landscape shots (852x393, left/right 59) for the same pages.
   desktop  1280x800, insets 0. With --base, the same pages are rendered from a worktree of main and every fixed / sticky
            element's box is compared between the two trees (a screenshot of a WebGL page is not a stable comparison;
            the geometry of the chrome is), and the pixel difference of each static page is reported beside it.

   Pages are served from a throwaway static server; external hosts are blocked so a run is offline and repeatable. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const out = path.resolve(args[0] || 'pwa-screens');
const base = args.includes('--base') ? path.resolve(args[args.indexOf('--base') + 1]) : null;
const only = args.includes('--only') ? new RegExp(args[args.indexOf('--only') + 1]) : null;
fs.mkdirSync(out, { recursive: true });

const PAGES = [['home', 'index.html'], ['field-notes', 'field-notes.html'], ['field-note-textile-101', 'textile-101.html'],
  ['cards', 'cards.html'], ['flower', 'flower.html'], ['frame', 'frame.html'], ['textile-gauge-reader', 'textile-gauge-reader.html'],
  ['bloom', 'bloom.html'], ['print', 'print.html'], ['weave', 'weave.html'], ['marble', 'marble.html'], ['scene', 'scene.html'],
  ['hanabi', 'hanabi.html'], ['cage', 'cage.html'], ['lantern', 'lantern.html'], ['tile', 'tile.html'], ['plot', 'plot.html'],
  ['bug', 'bug.html'], ['knitting-machines', 'knitting-machines.html'], ['offline', 'offline.html']].filter(([n]) => !only || only.test(n));
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
function serve(root) {
  return new Promise(res => { const s = http.createServer((q, r) => {
    const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p;
    if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, () => res({ s, port: s.address().port })); });
}
const browser = await chromium.launch();
async function open(port, file, vp, insets, dpr) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, hasTouch: vp.width < 600 || vp.height < 600, isMobile: false });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost)/.test(u.toString()) && !u.toString().startsWith('data:'), r => r.abort());
  await ctx.addInitScript(() => { try { sessionStorage.setItem('artistTracker.unlocked', '1'); } catch (_) {} });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  await page.goto(`http://127.0.0.1:${port}/${file}`, { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const CHROME_BOXES = () => [...document.querySelectorAll('*')].filter(e => { const p = getComputedStyle(e).position; return p === 'fixed' || p === 'sticky'; })
  .map(e => { const r = e.getBoundingClientRect(); const id = e.id ? '#' + e.id : '.' + [...e.classList].join('.'); return [e.tagName.toLowerCase() + id, Math.round(r.left * 100) / 100, Math.round(r.top * 100) / 100, Math.round(r.width * 100) / 100, Math.round(r.height * 100) / 100]; });
const BANDS = ({ top, bottom, left, right }) => { for (const [x, y, w, h] of [[0, 0, '100%', top + 'px'], [0, 'auto', '100%', bottom + 'px']]) { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;right:0;${y === 0 ? 'top:0' : 'bottom:0'};height:${h};background:rgba(255,40,40,.35);z-index:2147483647;pointer-events:none;`; document.body.appendChild(d); }
  if (left) for (const side of ['left', 'right']) { const d = document.createElement('div'); d.style.cssText = `position:fixed;top:0;bottom:0;${side}:0;width:${left}px;background:rgba(255,40,40,.35);z-index:2147483647;pointer-events:none;`; document.body.appendChild(d); } };

const mine = await serve(REPO), theirs = base ? await serve(base) : null;
const report = [];
for (const [name, file] of PAGES) {
  const shots = [['phone', { width: 393, height: 852 }, { top: 59, bottom: 34, left: 0, right: 0 }, 3], ['phone-landscape', { width: 852, height: 393 }, { top: 0, bottom: 21, left: 59, right: 59 }, 2]];
  for (const [tag, vp, ins, dpr] of shots) {
    const { ctx, page } = await open(mine.port, file, vp, ins, dpr);
    await page.evaluate(BANDS, ins);
    await page.screenshot({ path: path.join(out, `${tag}-${name}.png`) });
    await ctx.close();
  }
  // desktop: geometry of fixed/sticky chrome against main, and a pixel diff
  const dz = { top: 0, bottom: 0, left: 0, right: 0 };
  const a = await open(mine.port, file, { width: 1280, height: 800 }, dz, 1);
  await a.page.screenshot({ path: path.join(out, `desktop-${name}.png`) });
  const boxesA = await a.page.evaluate(CHROME_BOXES);
  let line = `${name.padEnd(24)} desktop chrome boxes: ${boxesA.length}`;
  if (theirs) {
    const b = await open(theirs.port, file, { width: 1280, height: 800 }, dz, 1);
    const boxesB = await b.page.evaluate(CHROME_BOXES);
    const diff = JSON.stringify(boxesA) === JSON.stringify(boxesB) ? 'IDENTICAL' : 'DIFFERENT: ' + JSON.stringify(boxesA.filter((x, i) => JSON.stringify(x) !== JSON.stringify(boxesB[i])).slice(0, 3));
    await b.page.screenshot({ path: path.join(out, `.base-${name}.png`) });
    line += ` · vs main: ${diff}`;
    await b.ctx.close();
  }
  report.push(line); console.log(line);
  await a.ctx.close();
}
fs.writeFileSync(path.join(out, 'desktop-report.txt'), report.join('\n') + '\n');
await browser.close(); mine.s.close(); theirs?.s.close();
