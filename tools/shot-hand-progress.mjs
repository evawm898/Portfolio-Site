// shot-hand-progress.mjs <dir> — /hand's progress page and home page with eight seeded weeks (two lessons, a
// v1 -> v2 rescore seam), at iPad and phone widths, deviceScaleFactor 2. Eva's ruling 6: a chart is not done until seen.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = process.argv[2];
if (!OUT) { console.error('usage: node tools/shot-hand-progress.mjs <dir>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
await new Promise((r) => srv.on('listening', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const DAY = 86400000, now = Date.now();
const attempts = [];
let id = 0;
const ms = ['slant', 'xheight', 'baseline', 'shape', 'spacing', 'construction'];
for (let w = 7; w >= 0; w--) for (const [lk, dk, off] of [['L1', 't', 0], ['L1', 'l', 5], ['L2', 'n', -8]]) for (let k = 0; k < 2; k++) {
  const t = now - w * 7 * DAY - k * 2 * DAY - 3600000;
  const g = 7 - w;
  const metrics = {};
  ms.forEach((m, i) => { metrics[m] = { score: Math.max(20, Math.min(98, Math.round(48 + g * 5 + off + 6 * Math.sin(i * 1.7 + g + k) - i * 2))), value: 0.1 }; });
  if (lk === 'L1' && dk === 'l') metrics.spacing = { score: null, value: null };
  const headline = Math.round(ms.reduce((a, m) => a + (metrics[m].score ?? 0), 0) / ms.filter((m) => metrics[m].score != null).length);
  const a = { id: `seed-${id++}`, drillKey: `${lk}/${dk}`, lessonId: lk, drillId: dk, text: dk, kind: 'letter', createdAt: t, scoringVersion: 2,
    surface: { xh: 30, baselines: [80] }, strokes: [], scores: { headline, units: 8, metrics } };
  if (w >= 4) a.rescored = [{ from: 1, at: now - 1000, scores: { headline: headline - 4, units: 8, metrics: {} } }];
  attempts.push(a);
}
const browser = await chromium.launch();
for (const [name, vp] of [['ipad', { width: 1180, height: 820 }], ['phone', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  await ctx.addInitScript(`try{ if(!localStorage.getItem('hand.settings.v1')) localStorage.setItem('hand.settings.v1', JSON.stringify({pxPerMm:5.2, calibrated:true, keySeen:true}))}catch{}`);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERR', e));
  await page.goto(`${base}/hand.html`); await page.waitForFunction(() => window.__hand);
  await page.evaluate((list) => new Promise((res) => { const r = indexedDB.open('em-hand'); r.onsuccess = () => { const t = r.result.transaction('attempts', 'readwrite'); for (const a of list) t.objectStore('attempts').put(a); t.oncomplete = res; }; }), attempts);
  await page.evaluate(() => localStorage.removeItem('hand.progress.v1'));
  await page.goto(`${base}/hand.html#/progress`); await page.reload(); await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}-progress.png`, fullPage: true });
  await page.goto(`${base}/hand.html#/progress/L2`); await page.reload(); await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}-progress-L2.png`, fullPage: true });
  await page.goto(`${base}/hand.html`); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}-home.png`, fullPage: true });
  await ctx.close();
}
await browser.close(); srv.close();
console.log('ok', attempts.length);
