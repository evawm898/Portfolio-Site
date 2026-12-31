#!/usr/bin/env node
/* shot-bloom-ux.mjs <png> — the usability prototype's options on a phone (390 x 844), lotus v12 loaded; a sheet for
   docs/bloom-ux-discovery.md. Also the page's own check: every option must dress the panel without an error. */
import * as H from './bloom-harness.mjs';
const out = process.argv[2]; if (!out) { console.error('usage: shot-bloom-ux.mjs <png>'); process.exit(2); }
const CELLS = [
  ['Today', 'now', 'now', 'now'], ['Controls A: Simple / All', 'simple', 'now', 'sheet'], ['Controls B: Search + edited', 'search', 'now', 'sheet'], ['Controls C: one part', 'parts', 'now', 'sheet'],
  ['Read-outs A: one line', 'simple', 'chip', 'sheet'], ['Read-outs B: short notes', 'simple', 'notes', 'sheet'], ['Phone B: flower / panel', 'simple', 'chip', 'toggle'], ['Phone C: one control', 'simple', 'chip', 'dock'],
];
const { server, port } = await H.serveRepo();
const { browser, page } = await H.launchPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${port}/bloom-ux-lab.html`); await page.waitForFunction(() => window.__uxLab, null, { timeout: 60000 });
await page.click('#labLotus'); await page.waitForTimeout(2500);
const f = page.frames()[1], shots = [];
for (const [name, a, b, c] of CELLS) {
  await page.selectOption('#labControls', a); await page.selectOption('#labRead', b); await page.selectOption('#labPhone', c); await page.waitForTimeout(700);
  if (a === 'search') await f.fill('.ux-search input', 'curl');
  await f.evaluate((read) => { const p = document.querySelector('.bl-panel'); p.scrollTop = read ? document.querySelector(`.ux-${read}`).offsetTop - 120 : 0; }, /^Read/.test(name) ? b : '');
  await page.waitForTimeout(250);
  shots.push([name, (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
}
const sheet = await browser.newPage({ viewport: { width: 8 * 280 + 20, height: 660 }, deviceScaleFactor: 1 });
await sheet.setContent(`<body style="margin:0;padding:14px 10px;background:#060707;color:#d8d5cc;font:13px monospace;display:flex;gap:10px">${shots.map(([t, b]) => `<figure style="margin:0;width:270px"><figcaption style="height:26px">${t}</figcaption><img style="width:270px;border:1px solid #444" src="data:image/jpeg;base64,${b}"></figure>`).join('')}</body>`);
await sheet.screenshot({ path: out }); await browser.close(); server.close();
console.log(errors.length ? `FAIL: ${errors.join(' | ')}` : `PASS: ${CELLS.length} options drawn, no page error -> ${out}`);
process.exit(errors.length ? 1 : 0);
