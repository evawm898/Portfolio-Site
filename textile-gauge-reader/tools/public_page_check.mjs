// Drives BOTH copies of the page (the public one at the repo root, and the dev copy in frontend/) at desktop and
// phone width, and checks two things (README "The public page catches up with the dev copy"):
//   1. the scale popup, which holds the only Confirm button, is always fully inside the window, on a photo whose
//      ruler is near the bottom, wherever the page is scrolled and wherever the two marks are;
//   2. a photo lying on its side goes from upload to a result with the wale direction pre-selected, in plain words.
//
//   node tools/public_page_check.mjs [out-dir] [python]        (defaults: /tmp python)
//
// It starts the backend itself and serves the repo root beside it; each copy's API address is pointed at that
// backend, so nothing leaves the machine. Screenshots are written to out-dir. Not in CI (needs a browser); run it by
// hand after touching the scale or orientation step. Exit code 1 on any failed check.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(APP, '..');
const outDir = path.resolve(process.argv[2] || '/tmp');
const python = process.argv[3] || 'python';
fs.mkdirSync(outDir, { recursive: true });
const JERSEY = path.join(APP, 'tests', 'fixtures', 'real_jersey_sample.jpg'); // 724 x 484, its ruler at y = 384
const SIDEWAYS = path.join(outDir, 'jersey-rotated-90.png');                  // 484 x 724, the ruler at x = 100
execFileSync(python, ['-c', 'import cv2,sys; cv2.imwrite(sys.argv[2], cv2.rotate(cv2.imread(sys.argv[1]), cv2.ROTATE_90_CLOCKWISE))', JERSEY, SIDEWAYS]);
const PPI = 166.25; // the jersey's own rule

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
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, `${tag}: page error: ${e.message}`));
  await page.route('**/textile-gauge-reader.js', (route) => route.fulfill({
    body: fs.readFileSync(copy.js, 'utf8').replace(/API_BASE_URL: "[^"]*",/, `API_BASE_URL: "${api}",`), contentType: 'application/javascript',
  }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  // The site scrolls smoothly; a position read mid-scroll is wrong a moment later.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.scrollBehavior = 'auto'; }));
  const shot = (step) => page.screenshot({ path: path.join(outDir, `${copy.name}-${size.name}-${step}.png`) });
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const scrollTo = async (y) => { await page.evaluate((v) => window.scrollTo(0, v), y); await frame(); };
  const load = async (file) => {
    await page.goto(copy.url);
    await page.setInputFiles('#fileInput', file);
    await page.waitForSelector('[data-panel="calibrate"]:not([hidden])');
    await page.waitForLoadState('networkidle');
    await frame();
  };
  const at = (x, y) => page.evaluate(([px, py]) => { const c = document.getElementById('overlay').getBoundingClientRect(); const s = c.width / document.getElementById('sourceImage').naturalWidth; return [c.left + px * s, c.top + py * s]; }, [x, y]);
  const mark = async (...points) => {
    await page.click('#calRedo');
    for (const p of points) { const [, y0] = await at(...p); await page.evaluate((d) => window.scrollBy(0, d), y0 - size.height / 2); const [x, y] = await at(...p); await page.mouse.click(x, y); }
    await frame();
  };
  // Where the popup is, and whether a press at the middle of Confirm would land on Confirm.
  const popup = () => page.evaluate(() => {
    const r = document.getElementById('calPopup').getBoundingClientRect(); const b = document.getElementById('calConfirm').getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { in: r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= document.documentElement.clientWidth && r.bottom <= innerHeight, hit: !!hit && hit.id === 'calConfirm',
      box: [r.left, r.top, r.right, r.bottom].map(Math.round).join(' '), c: [b.left + b.width / 2, b.top + b.height / 2] };
  });
  const inside = async (what) => { const p = await popup(); check(p.in && p.hit, `${tag}: ${what}: the popup is inside the window and Confirm can be pressed (${p.box})`); return p; };

  // --- 1. the scale popup -----------------------------------------------------------------------------------------
  await load(JERSEY);
  check(await page.inputValue('#knownDistance') !== '', `${tag}: the ruler near the bottom of the photo is found`);
  await inside('as it opens, nothing scrolled');
  await shot('popup-as-it-opens');
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (const y of [end / 3, (2 * end) / 3, end]) { await scrollTo(y); await inside(`page scrolled ${Math.round(y)} px`); }
  await scrollTo(0);
  await page.setViewportSize({ width: size.width, height: 480 }); await frame(); await inside('a window 480 px high');
  await page.setViewportSize({ width: size.width, height: size.height }); await frame();
  // Marks along the photo's bottom edge, then in each bottom corner; the corner spans are short, so the hint shows too.
  // (The zoom buttons cover the photo's very corner on the right.)
  for (const [what, a, b] of [['marks on the bottom edge', [60, 476], [600, 476]], ['marks in the right corner', [690, 440], [718, 440]], ['marks in the left corner', [6, 476], [34, 476]]]) {
    await mark(a, b); await page.fill('#knownDistance', '1'); await frame();
    await inside(what);
    await scrollTo(0); await inside(`${what}, page back at the top`);
  }
  // Clear of the marks, so they can still be dragged: checked on two marks whose place is known.
  await mark([60, 384], [60 + 2 * PPI, 384]); await page.fill('#knownDistance', '2'); await frame();
  const own = await inside('two marks set on the ruler by hand');
  const [, markY] = await at(60, 384); const [, top, , bottom] = own.box.split(' ').map(Number);
  check(markY < top || markY > bottom, `${tag}: it does not cover the two marks (marks at ${Math.round(markY)}, popup ${top} to ${bottom})`);
  await load(JERSEY);
  await page.locator('#overlay').scrollIntoViewIfNeeded(); await frame();
  const p = await inside('photo in view');
  await shot('low-ruler-popup');
  await page.mouse.click(...p.c);
  await page.waitForSelector('[data-panel="roi"]:not([hidden])');
  check(!(await page.isVisible('#calPopup')), `${tag}: one press on Confirm, no resizing, and the page moves on`);

  // --- 2. a photo on its side, upload to result -------------------------------------------------------------------
  const choice = () => page.evaluate(() => ({ picked: (document.querySelector('input[name="orientation"]:checked') || {}).value || null, note: document.getElementById('orientationDetectedNote') ? document.getElementById('orientationDetectedNote').innerText : '(no note)', go: !document.getElementById('orientationConfirm').disabled }));
  const toOrientation = async (file, marks) => {
    await load(file); await mark(...marks);
    await page.fill('#knownDistance', '2'); await page.selectOption('#unitSelect', 'in');
    await page.mouse.click(...(await popup()).c);
    await page.waitForSelector('#roiConfirm:not([disabled])'); await page.click('#roiConfirm');
    await page.waitForSelector('[data-panel="orientation"]:not([hidden])');
  };
  const across = [[100, 60], [100, 60 + 2 * PPI]]; const upright = [[60, 384], [60 + 2 * PPI, 384]];
  await toOrientation(SIDEWAYS, across);
  const side = await choice();
  check(side.picked === 'horizontal' && side.go, `${tag}: on the sideways photo "horizontally" is already picked`);
  check(/^Wales look like they run across/.test(side.note) && /change it if that is not right\.$/.test(side.note), `${tag}: and it says: ${side.note}`);
  await page.evaluate(() => window.scrollBy(0, document.querySelector('[data-panel="orientation"]').getBoundingClientRect().top - 16)); await frame();
  await shot('sideways-orientation');
  await page.click('#orientationConfirm');
  const sent = page.waitForRequest((r) => r.url().endsWith('/analyze-multi') && r.method() === 'POST');
  const answer = page.waitForResponse((r) => r.url().endsWith('/analyze-multi') && r.request().method() === 'POST');
  await page.click('#analyzeBtn');
  const body = (await sent).postDataBuffer().toString('latin1');
  check(/name="orientation"\r\n\r\nhorizontal\r\n/.test(body), `${tag}: the analysis is asked for with wales across`);
  const j = await (await answer).json();
  await page.waitForSelector('[data-panel="results"]:not([hidden])');
  // The jersey is 4.69 wales by 6.85 courses to the inch. Read with the axes swapped the first is the larger.
  check(j.wale.per_inch < j.course.per_inch, `${tag}: and the result has its axes the right way round (${j.wale.per_inch.toFixed(2)} wales, ${j.course.per_inch.toFixed(2)} courses an inch)`);

  const proposal = page.waitForResponse((r) => r.url().endsWith('/propose-rois') && r.request().method() === 'POST').then((r) => r.json());
  await toOrientation(JERSEY, upright);
  const proposed = await proposal;
  const upr = await choice();
  check(upr.picked === 'vertical' && upr.go && /up and down/.test(upr.note), `${tag}: the upright photo picks "vertically": ${upr.note}`);
  // Unsure: the same answer with no direction in it. Nothing is picked and Continue waits.
  await page.route('**/propose-rois', (route) => route.fulfill({ json: { ...proposed, orientation_detected: null, orientation_message: '' }, headers: { 'access-control-allow-origin': '*' } }));
  await toOrientation(JERSEY, upright);
  const un = await choice();
  check(un.picked === null && !un.go && /please choose/.test(un.note), `${tag}: unsure picks nothing and Continue waits: ${un.note}`);
  await page.check('input[name="orientation"][value="horizontal"]');
  check((await choice()).go, `${tag}: choosing one lets the user go on`);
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
