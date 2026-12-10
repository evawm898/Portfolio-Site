// Renders the page on a TILTED photo and checks that what it draws lands where the backend says it is,
// on the photo AS UPLOADED (README "Tilted photos: the whole photo is straightened before areas are proposed").
//
//   node tools/straighten_overlay_check.mjs [fixture] [degrees] [out-dir]     (defaults: synth_jersey 15 /tmp)
//
// It starts the backend itself (uvicorn on a free port, serving frontend/), uploads the sweep's own tilt-row
// photo, calibrates by clicking two points a known distance apart, and then reads the overlay canvas's pixels:
//   1. every proposed area's four edges are drawn along /propose-rois's `corners_px` (the area's corners in
//      the uploaded photo's pixels) -- and NOT along the unrotated rectangle (x, y, width, height), which is
//      where a page that ignored the straightening would draw them;
//   2. after analysis, the selected area's wale and course lines are drawn along the positions the response
//      carries, mapped through `straighten.to_original`;
//   3. the calibration points are where they were clicked (they are never in the straightened frame).
// Screenshots of both steps are written to out-dir. Not in CI (needs a browser); run it by hand after
// touching the frame helpers in textile-gauge-reader.js. Exit code 1 on any failed check.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const fixture = process.argv[2] || 'synth_jersey';
const degrees = Number(process.argv[3] || 15);
const outDir = process.argv[4] || '/tmp';
fs.mkdirSync(outDir, { recursive: true });

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The sweep's own tilt-row input, written to disk, with the scale a perfect user's calibration carries.
const photo = path.join(outDir, `tilt_${fixture}_${degrees}.png`);
const ppi = Number(execFileSync('python', ['-c', `
import sys, cv2
sys.path.insert(0, 'tests')
import bad_input_sweep as b
made = b.make_input(${JSON.stringify(fixture)}, b.tilt_name(${degrees}))
cv2.imwrite(${JSON.stringify(photo)}, made.img)
print(made.typed['wale'])
`], { cwd: ROOT }).toString().trim());

const port = await freePort();
const server = spawn('python', ['-m', 'uvicorn', 'backend.main:app', '--port', String(port), '--log-level', 'warning'], { cwd: ROOT, stdio: 'inherit' });
const origin = `http://127.0.0.1:${port}`;
let failures = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) failures += 1; };

try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${origin}/health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  // The dev copy is served same-origin with an empty API base (and so never calls the API); give it its origin.
  await page.route('**/textile-gauge-reader.js', async (route) => {
    const body = fs.readFileSync(path.join(ROOT, 'frontend', 'textile-gauge-reader.js'), 'utf8').replace('API_BASE_URL: ""', 'API_BASE_URL: location.origin');
    await route.fulfill({ body, contentType: 'application/javascript' });
  });
  const jsonOf = (suffix) => page.waitForResponse((r) => r.url().endsWith(suffix), { timeout: 180000 }).then((r) => r.json());
  page.on('pageerror', (e) => check(false, `page error: ${e.message}`));
  await page.goto(origin + '/');
  await page.setInputFiles('#fileInput', photo);
  await page.waitForSelector('[data-panel="calibrate"]:not([hidden])');
  await page.waitForLoadState('networkidle');
  if (await page.isVisible('#calRedo')) await page.click('#calRedo').catch(() => {});

  const geom = async () => page.evaluate(() => {
    const img = document.getElementById('sourceImage'); const c = document.getElementById('overlay').getBoundingClientRect();
    return { scale: img.clientWidth / img.naturalWidth, left: c.left, top: c.top, w: img.naturalWidth, h: img.naturalHeight };
  });
  let g = await geom();
  // Two calibration points one inch apart ALONG THE TILTED FABRIC is not needed: any two points a known distance apart.
  const cal = [{ x: g.w * 0.30, y: g.h * 0.20 }, { x: g.w * 0.30 + ppi * 2, y: g.h * 0.20 }];
  for (const p of cal) await page.mouse.click(g.left + p.x * g.scale, g.top + p.y * g.scale);
  await page.fill('#knownDistance', '2');
  await page.selectOption('#unitSelect', 'in');
  const proposed = jsonOf('/propose-rois');
  await page.click('#calConfirm');
  const pr = await proposed;
  await page.waitForFunction(() => /measurement area/.test(document.getElementById('roiStatus').textContent) && !/Proposing/.test(document.getElementById('roiStatus').textContent), null, { timeout: 60000 });

  const overlay = async () => page.evaluate(() => {
    const c = document.getElementById('overlay'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d.data[i * 4 + 3] > 150 ? 1 : 0;
    return { w: c.width, h: c.height, a: Array.from(a) };
  });
  // (alpha > 150: strokes only -- the areas' translucent fills are not evidence of where an edge is.)
  // Share of sample points along a natural-pixel segment that have drawn overlay within `tol` canvas px.
  const drawnShare = (ov, scale, p, q, tol = 2) => {
    let hit = 0; const n = 60;
    for (let i = 3; i < n - 3; i++) {
      const x = Math.round((p[0] + (q[0] - p[0]) * i / n) * scale), y = Math.round((p[1] + (q[1] - p[1]) * i / n) * scale);
      let any = false;
      for (let dy = -tol; dy <= tol && !any; dy++) for (let dx = -tol; dx <= tol && !any; dx++) {
        const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < ov.w && yy < ov.h && ov.a[yy * ov.w + xx]) any = true;
      }
      if (any) hit += 1;
    }
    return hit / (n - 6);
  };

  check(!!pr && !!pr.straighten, `/propose-rois straightened the photo (tilt estimate ${pr && pr.photo_tilt_deg}, injected ${-degrees})`);
  check(await page.isVisible('#roiStraightenHint'), 'the page says the photo is measured straightened');
  g = await geom();
  let ov = await overlay();
  for (const r of pr.rois) {
    const c = r.corners_px; let mapped = 1, plain = 0;
    const naive = [[r.x, r.y], [r.x + r.width, r.y], [r.x + r.width, r.y + r.height], [r.x, r.y + r.height]];
    for (let i = 0; i < 4; i++) {
      mapped = Math.min(mapped, drawnShare(ov, g.scale, c[i], c[(i + 1) % 4]));
      plain = Math.max(plain, drawnShare(ov, g.scale, naive[i], naive[(i + 1) % 4]));
    }
    check(mapped > 0.9, `area ${r.label}: all four edges drawn along corners_px in the uploaded photo (worst edge ${(mapped * 100).toFixed(0)}% covered)`);
    check(plain < 0.6, `area ${r.label}: NOT drawn as the unrotated rectangle (best edge ${(plain * 100).toFixed(0)}% covered)`);
  }
  await page.screenshot({ path: path.join(outDir, `straighten_${fixture}_${degrees}_areas.png`) });

  await page.click('#roiConfirm');
  await page.waitForSelector('[data-panel="orientation"]:not([hidden])');
  await page.check('input[name="orientation"][value="vertical"]');
  await page.click('#orientationConfirm');
  const analysed = jsonOf('/analyze-multi');
  await page.click('#analyzeBtn');
  const am = await analysed;
  await page.waitForSelector('[data-panel="results"]:not([hidden])', { timeout: 120000 });
  await sleep(300);
  check(!!am && am.success && !!am.straighten && am.straighten.deg === pr.straighten.deg, '/analyze-multi worked in the same straightened frame');
  const [[a, b, c0], [d, e, f0]] = am.straighten.to_original;
  const toOrig = (x, y) => [a * x + b * y + c0, d * x + e * y + f0];
  const sel = am.multi_roi.per_roi.find((m) => m.label === am.multi_roi.primary_label) || am.multi_roi.per_roi[0];
  g = await geom();
  ov = await overlay();
  let worst = 1, count = 0;
  for (const x of sel.wale.positions_px) { worst = Math.min(worst, drawnShare(ov, g.scale, toOrig(x, sel.y), toOrig(x, sel.y + sel.height))); count += 1; }
  for (const y of sel.course.positions_px) { worst = Math.min(worst, drawnShare(ov, g.scale, toOrig(sel.x, y), toOrig(sel.x + sel.width, y))); count += 1; }
  check(count > 0 && worst > 0.9, `${count} wale/course lines of area ${sel.label} drawn where to_original puts them (worst line ${(worst * 100).toFixed(0)}% covered)`);
  await page.screenshot({ path: path.join(outDir, `straighten_${fixture}_${degrees}_results.png`) });

  // Calibration points: back on the calibrate step they are drawn where they were clicked.
  await page.evaluate(() => document.querySelector('.tgr-step[data-step="calibrate"]').click());
  if (await page.isVisible('[data-panel="calibrate"]:not([hidden])')) {
    ov = await overlay(); g = await geom();
    const near = (p) => { const x = Math.round(p.x * g.scale), y = Math.round(p.y * g.scale); return ov.a[y * ov.w + x] === 1; };
    check(cal.every(near), 'calibration points are drawn where they were clicked (uploaded-photo pixels)');
  } else {
    console.log('note  the step chips are not clickable: calibration points not re-checked');
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(failures ? `${failures} check(s) FAILED` : 'all overlay checks passed');
process.exit(failures ? 1 : 0);
