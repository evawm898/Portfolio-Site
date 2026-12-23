#!/usr/bin/env node
/* shot-bug-finish.mjs <out.png> --base <a tree from before the finishing pass (84ead79)>
   The before/after sheet of design doc §20: the default bug and four library shapes, as the SVG the page
   exports and in the 3/4 view, each tree drawing its own page. A 3/4 picture is cropped to the drawn bug. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.argv[2], bi = process.argv.indexOf('--base');
if (!OUT || bi < 0) { console.error('usage: shot-bug-finish.mjs <out.png> --base <tree>'); process.exit(2); }
const TREES = [['before', path.resolve(process.argv[bi + 1])], ['after', ROOT]], SHAPES = [0, 9, 24, 47, 58];
const pw = (() => { for (const b of [ROOT + '/', '/opt/node-tools/node_modules/']) for (const n of ['playwright', 'playwright-core']) { try { return createRequire(b)(n); } catch {} } throw new Error('playwright is not installed'); })();
const three = [path.join(ROOT, 'node_modules/three'), '/opt/node-tools/node_modules/three'].find((d) => fs.existsSync(d));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const cells = {};
await Promise.all(TREES.map(async ([name, root]) => {
  const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1.5 }); page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => { throw e; });
  await page.route('**cdn.jsdelivr.net/**', (rt) => rt.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(three, new URL(rt.request().url()).pathname.replace(/^\/npm\/three@[\d.]+\//, ''))) }));
  await page.route('**fonts.g*.com/**', (rt) => rt.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${srv.address().port}/bug.html`); await page.waitForFunction(() => window.__bug && window.__bug.getParams);
  for (const id of SHAPES) {
    const svg = await page.evaluate(async (id) => { const B = window.__bug; if (id) B.applyShape(id); B.flushBuild(); await new Promise((r) => setTimeout(r, 900)); B.setView('three'); const G = await import('/bug-geometry.js'), s = G.exportSvg(G.buildBug(B.getParams())); return typeof s === 'string' ? s : s.svg; }, id);
    const img = await page.evaluate(() => {
      window.__bug.render(); const c = document.getElementById('bug-canvas'), k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
      const d = x.getImageData(0, 0, k.width, k.height).data; let l = 1e9, t = 1e9, r = 0, b = 0; for (let j = 0, i = 0; j < k.height; j++) for (let q = 0; q < k.width; q++, i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 40) { l = Math.min(l, q); r = Math.max(r, q); t = Math.min(t, j); b = Math.max(b, j); }
      const m = 16, o = document.createElement('canvas'); o.width = r - l + 2 * m; o.height = b - t + 2 * m; o.getContext('2d').drawImage(k, l - m, t - m, o.width, o.height, 0, 0, o.width, o.height); return { url: o.toDataURL('image/png'), bg: `rgb(${d[0]},${d[1]},${d[2]})` };
    });
    cells[`${name}-${id}`] = { svg: svg.slice(svg.indexOf('<svg')).replace(/(<svg[^>]*?) width="[^"]*"/, '$1').replace(/(<svg[^>]*?) height="[^"]*"/, '$1'), ...img };
  }
  await page.close(); srv.close();
}));
const sheet = await browser.newPage({ viewport: { width: 1840, height: 900 }, deviceScaleFactor: 1.5 });
await sheet.setContent(`<style>body{margin:0;padding:24px;background:#EDEDE8;color:#1b1b1b;font:15px/1.4 sans-serif;display:grid;grid-template-columns:70px repeat(4,1fr);gap:12px;align-items:center}b{font-weight:600}.c{height:300px;display:flex;align-items:center;justify-content:center;background:#fff;overflow:hidden}.c svg,.c img{width:96%;height:96%;object-fit:contain}</style><span></span><b>SVG, before</b><b>SVG, after</b><b>3/4, before</b><b>3/4, after</b>${SHAPES.map((id) => { const B = cells[`before-${id}`], A = cells[`after-${id}`]; return `<b>${id ? '#' + id : 'Default'}</b><div class="c">${B.svg}</div><div class="c">${A.svg}</div><div class="c" style="background:${B.bg}"><img src="${B.url}"></div><div class="c" style="background:${A.bg}"><img src="${A.url}"></div>`; }).join('')}`);
await sheet.waitForTimeout(300); fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
await sheet.screenshot({ path: OUT, fullPage: true }); await browser.close(); console.log(`wrote ${OUT}`);
