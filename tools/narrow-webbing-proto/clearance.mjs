#!/usr/bin/env node
// clearance.mjs — the 3D views' yarn clearance over every state: Animation 1 every 2° of crank angle over
// two cycles (latch on and off), Animation 2's double-weft loom (modes 1 and 2, two cycles each), and the band at every density, single / double weft, with and without
// the loop. Prints the smallest gap (tube surface to tube surface, or tube to the weft needle) and where.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/narrow-webbing-proto/clearance.mjs [--step 2]
import { createRequire } from 'node:module';
import { serve, REPO } from './serve.mjs';
const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright');
const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const { server, base } = serve();
const step = +(process.argv[process.argv.indexOf('--step') + 1] || 2) || 2;
const b = await chromium.launch({ executablePath: findChromium(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
await page.goto(`${base}/narrow-webbing.html`); await page.waitForTimeout(500);
await page.evaluate(() => window.__nw.ready3d);
const res = await page.evaluate(async step => {
  const nw = window.__nw, out = { loom: [], band: [] };
  const p = nw.cycle, CYC = 6;
  for (const latch of [true, false]) {
    if (!latch) document.querySelector('[data-nw-latch]').click();
    for (let deg = 0; deg < 720; deg += step) { p.seek((deg / 360 + 1) / CYC); const c = nw.loomClearance(); out.loom.push({ latch, deg, min: c.min, w: c.worst }); }
    if (!latch) document.querySelector('[data-nw-latch]').click();
  }
  // Animation 2 in 3D: mode 1 (two tapes) and mode 2 (bound double layer), two cycles each (face and back)
  out.dbl = [];
  for (const m of [1, 2]) {
    document.querySelector(`[data-nw-mode="${m}"]`).click();
    for (let deg = 0; deg < 720; deg += step) { nw.double.seek((deg / 360 + 2) / CYC); const c = nw.doubleClearance(); out.dbl.push({ m, deg, min: c.min, w: c.worst }); }
  }
  document.querySelector('[data-nw-mode="1"]').click();
  const dens = document.querySelector('[data-nw-pdens]');
  for (const mode of ['sw', 'dw']) for (const loop of [false, true]) for (let lv = 1; lv <= 5; lv++) {
    document.querySelector(`[data-nw-plane="${mode}"]`).click();
    const lb = document.querySelector('[data-nw-loop]'); if ((lb.getAttribute('aria-pressed') === 'true') !== loop) lb.click();
    dens.value = String(lv); dens.dispatchEvent(new Event('input'));
    for (const t of [0.35, 0.7, 1]) { nw.planes.seek(t); const c = nw.bandClearance(); out.band.push({ mode, loop, lv, t, min: c.min, w: c.worst }); }
  }
  return out;
}, step);
const worst = a => a.reduce((m, r) => r.min < m.min ? r : m, { min: Infinity });
const wl = worst(res.loom), wb = worst(res.band);
console.log(`loom: ${res.loom.length} states, smallest gap ${wl.min} at ${wl.latch ? 'latch on' : 'latch off'} ${wl.deg}° (${JSON.stringify(wl.w)})`);
const neg = res.loom.filter(r => r.min < 0);
console.log(`loom: ${neg.length} states with overlap`); for (const r of neg.slice(0, 40)) console.log('  ', r.latch ? 'on ' : 'off', r.deg, r.min, JSON.stringify(r.w));
const wd = worst(res.dbl);
console.log(`double: ${res.dbl.length} states, smallest gap ${wd.min} at mode ${wd.m} ${wd.deg}° (${JSON.stringify(wd.w)})`);
for (const r of res.dbl.filter(r => r.min < 0).slice(0, 40)) console.log('  ', 'mode', r.m, r.deg, r.min, JSON.stringify(r.w));
console.log(`band: ${res.band.length} states, smallest gap ${wb.min} (${JSON.stringify(wb)})`);
for (const r of res.band.filter(r => r.min < 0)) console.log('  ', r.mode, r.loop ? 'loop' : '', r.lv, r.min, JSON.stringify(r.w));
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await b.close(); server.close();
process.exit(wl.min < 0 || wb.min < 0 || wd.min < 0 || errs.length ? 1 : 0);
