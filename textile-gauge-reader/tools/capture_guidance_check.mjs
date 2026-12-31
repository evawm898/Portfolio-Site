// Drives BOTH copies of the page (the public one at the repo root, and the dev copy in frontend/) at desktop and
// phone width, and checks the capture guidance: what a first-time user reads at upload, on a box they draw, and on
// an uncertain result (README "Capture guidance in the page").
//
//   node tools/capture_guidance_check.mjs [out-dir] [python]        (defaults: /tmp python)
//
// It starts the backend itself and serves the repo root beside it; the public copy's API address is pointed at that
// backend, so nothing leaves the machine. Screenshots are written to out-dir. Not in CI (needs a browser); run it by
// hand after touching the upload, areas or results step. Exit code 1 on any failed check.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(APP, '..');
const outDir = process.argv[2] || '/tmp';
const python = process.argv[3] || 'python';
fs.mkdirSync(outDir, { recursive: true });
const fixture = (f) => path.join(APP, 'tests', 'fixtures', f);

const SMALL = 'Small boxes are less reliable — try at least an inch of fabric.';
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) failures += 1; };

const [apiPort, sitePort] = [await freePort(), await freePort()];
const servers = [
  spawn(python, ['-m', 'uvicorn', 'backend.main:app', '--port', String(apiPort), '--log-level', 'error'], { cwd: APP, stdio: 'inherit' }),
  spawn('python3', ['-m', 'http.server', String(sitePort), '--bind', '127.0.0.1'], { cwd: SITE, stdio: 'ignore' }),
];
const api = `http://127.0.0.1:${apiPort}`;
const up = async (url) => { for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ } await sleep(200); } throw new Error(`${url} did not start`); };

const COPIES = [
  { name: 'public', url: `http://127.0.0.1:${sitePort}/textile-gauge-reader.html`, js: path.join(SITE, 'textile-gauge-reader.js') },
  { name: 'dev', url: `${api}/`, js: path.join(APP, 'frontend', 'textile-gauge-reader.js') },
];
const SIZES = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }];

async function run(browser, copy, size) {
  const tag = `${copy.name} ${size.width}px`;
  const shot = (page, step, opts = {}) => page.screenshot({ path: path.join(outDir, `${copy.name}-${size.name}-${step}.png`), ...opts });
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, `${tag}: page error: ${e.message}`));
  await page.route('**/textile-gauge-reader.js', (route) => route.fulfill({
    body: fs.readFileSync(copy.js, 'utf8').replace(/API_BASE_URL: "[^"]*",/, `API_BASE_URL: "${api}",`), contentType: 'application/javascript',
  }));
  // The site scrolls smoothly; a position read mid-scroll is wrong a moment later.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.scrollBehavior = 'auto'; }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const sideways = () => page.evaluate(() => { window.scrollTo(9999, window.scrollY); const x = window.scrollX; window.scrollTo(0, window.scrollY); return x; });

  // --- upload -------------------------------------------------------------------------------------------------
  await page.goto(copy.url);
  const u = await page.evaluate(() => {
    const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
    const sc = document.getElementById('panelScroll');
    return { shoot: box('.tgr-shoot'), drop: box('#dropzone'), title: box('.tgr-intro__title'), items: [...document.querySelectorAll('.tgr-shoot__list li')].map((e) => e.innerText),
      inDetails: !!document.querySelector('.tgr-shoot').closest('details'), cut: sc.scrollHeight - sc.clientHeight, W: document.documentElement.clientWidth };
  });
  check(u.items.length === 4 && u.shoot.h > 80 && !u.inDetails, `${tag}: "Before you shoot" is open on the upload step, ${u.items.length} lines`);
  check(u.shoot.b <= u.drop.t && u.cut <= 1, `${tag}: it sits above the file picker and nothing in the panel is cut off (${u.cut} px)`);
  if (size.name === 'phone') check([u.shoot, u.drop, u.title].every((r) => r.l === 16 && r.r <= u.W - 16), `${tag}: 16 px gutters (left ${u.shoot.l}, right ${u.W - u.shoot.r})`);
  check(await sideways() === 0, `${tag}: upload does not scroll sideways`);
  await shot(page, 'upload', { fullPage: true });

  // --- areas: boxes the user draws ------------------------------------------------------------------------------
  const PPI = 166.25; // the jersey's own rule
  const load = async (file) => {
    await page.setInputFiles('#fileInput', file);
    await page.waitForSelector('[data-panel="calibrate"]:not([hidden])');
    await page.waitForLoadState('networkidle');
  };
  const at = async (x, y) => {
    await page.locator('#overlay').scrollIntoViewIfNeeded();
    return page.evaluate(([px, py]) => { const c = document.getElementById('overlay').getBoundingClientRect(); const s = c.width / document.getElementById('sourceImage').naturalWidth; return [c.left + px * s, c.top + py * s]; }, [x, y]);
  };
  const draw = async (x, y, w, h) => {
    if (!(await page.evaluate(() => document.getElementById('roiAddMode').classList.contains('is-active')))) await page.click('#roiAddMode');
    const [ax, ay] = await at(x, y); const [bx, by] = await at(x + w, y + h);
    await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move((ax + bx) / 2, (ay + by) / 2); await page.mouse.move(bx, by);
    const during = await page.isVisible('#roiNote');
    await page.mouse.up();
    return { during, note: (await page.isVisible('#roiNote')) ? await page.innerText('#roiNote') : '' };
  };
  // The calibration popup is placed when the overlay redraws, not when the page scrolls, so a ruler low in the photo
  // leaves it below the window. Scroll to the photo and make the overlay redraw, then confirm.
  const confirmScale = async () => {
    await page.evaluate(() => { document.getElementById('viewer').scrollIntoView({ block: 'center' }); window.dispatchEvent(new Event('resize')); });
    const low = await page.evaluate(() => Math.max(0, document.getElementById('calPopup').getBoundingClientRect().bottom - innerHeight + 8));
    if (low) await page.evaluate((d) => { window.scrollBy(0, d); window.dispatchEvent(new Event('resize')); }, low);
    await page.click('#calConfirm');
    await page.waitForSelector('#roiConfirm:not([disabled])');
  };
  await load(fixture('real_jersey_sample.jpg'));
  const auto = await page.isVisible('#calPopup');
  const marks = await page.evaluate(() => document.getElementById('knownDistance').value);
  check(auto && marks !== '', `${tag}: the jersey's ruler is detected (the page knows where the marks are)`);
  await confirmScale();
  check(!(await page.isVisible('#roiNote')), `${tag}: proposed areas get no note`);
  const tiny = await draw(300, 150, 0.4 * PPI, 0.4 * PPI);
  check(tiny.note === SMALL && !tiny.during, `${tag}: a 0.4 in box says: ${tiny.note}`);
  check(await page.isEnabled('#roiConfirm'), `${tag}: the tiny box is not blocked`);
  const inView = await page.evaluate(() => { const r = document.getElementById('roiNote').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
  check(inView, `${tag}: the note is on screen where the box was drawn`);
  await shot(page, 'tiny-box');
  const inch = await draw(300, 60, 1.2 * PPI, 1.2 * PPI);
  check(inch.note === '', `${tag}: a 1.2 in box on fabric gets no note${inch.note ? ` (${inch.note})` : ''}`);
  const over = await draw(60, 280, 1.3 * PPI, 1.1 * PPI);
  check(over.note === 'This box overlaps the ruler. Move it onto plain fabric.', `${tag}: a box over the ruler says: ${over.note}`);
  await shot(page, 'ruler-box');
  await page.click('#roiDeleteSelected');
  check(await sideways() === 0, `${tag}: the areas step does not scroll sideways`);
  // The user's own marks: the page cannot know they are on a ruler, and says only what it knows.
  await page.reload(); await load(fixture('real_jersey_sample.jpg'));
  await page.click('#calRedo');
  for (const p of [[60, 384], [60 + 2 * PPI, 384]]) { const [x, y] = await at(...p); await page.mouse.click(x, y); }
  await page.fill('#knownDistance', '2'); await page.selectOption('#unitSelect', 'in');
  await confirmScale();
  const own = await draw(60, 280, 1.3 * PPI, 1.1 * PPI);
  check(own.note.startsWith('This box overlaps the two marks you set the scale with.'), `${tag}: after marking by hand it says: ${own.note}`);

  // --- result cards -----------------------------------------------------------------------------------------------
  await page.click('#roiDeleteSelected');
  await page.click('#roiConfirm');
  await page.check('input[name="orientation"][value="vertical"]'); await page.click('#orientationConfirm');
  const answer = page.waitForResponse((r) => r.url().endsWith('/analyze-multi') && r.request().method() === 'POST').then((r) => r.json());
  await page.click('#analyzeBtn'); await page.waitForSelector('[data-panel="results"]:not([hidden])');
  const res = async () => page.evaluate(() => ({ word: document.querySelector('.tgr-confidence-word').textContent, next: (document.querySelector('.tgr-confidence-card__next') || {}).textContent || '' }));
  const r = await res();
  check(r.word === 'Uncertain' && r.next.startsWith('Next step: '), `${tag}: the jersey is ${r.word}, and the card says: ${r.next}`);
  check(await sideways() === 0, `${tag}: results do not scroll sideways`);
  await page.locator('.tgr-confidence-card').scrollIntoViewIfNeeded();
  await shot(page, 'uncertain');
  // A Confident card (the same answer with both statuses set confident) carries no such line.
  await page.route('**/analyze-multi', async (route) => { const j = await answer; j.wale.status = 'confident'; j.course.status = 'confident'; await route.fulfill({ json: j, headers: { 'access-control-allow-origin': '*' } }); });
  await page.evaluate(() => document.getElementById('analyzeBtn').click());
  await page.waitForFunction(() => document.querySelector('.tgr-confidence-word').textContent === 'Confident').catch(async (e) => { throw new Error(`no Confident card: ${await page.evaluate(() => document.getElementById('analyzeError').textContent + document.getElementById('analyzeStatus').textContent)} ${e.message}`); });
  check((await res()).next === '', `${tag}: a Confident card has no next step line`);
  await page.close();
}

try {
  await Promise.all([up(`${api}/health`), up(COPIES[0].url)]);
  const browser = await chromium.launch();
  await Promise.all(COPIES.flatMap((c) => SIZES.map((s) => run(browser, c, s).catch((e) => check(false, `${c.name} ${s.width}px: ${e.message.split('\n').slice(0, 3).join(' ')}`)))));
  await browser.close();
} finally {
  for (const s of servers) s.kill();
}
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
