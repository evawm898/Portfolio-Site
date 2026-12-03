#!/usr/bin/env node
// verify-page.mjs — Field Notes No. 10, "Needle by Needle" (/knitting-machines.html), in a real
// browser at 1280 and 390. Not in CI (no workflow names these files): run it by hand.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/knitting-machines-proto/verify-page.mjs
// Per width:
//   * no page errors, no horizontal page scroll, every drawing rendered;
//   * nothing plays before it is scrolled to; a drawing on screen plays; scrolled away it stops and
//     its time freezes (the players' own t and frame counters, read from window.__km);
//   * prefers-reduced-motion: scrolling every drawing into view starts none of them, and each one
//     still shows a frame; a Play press still plays (the visitor asked for it);
//   * Diagram A: a hover marks one course (5 loops... 6 wales) and one wale (5 courses), arrow keys move it;
//   * Animation 1: the scrubber sets the stage; Take-down off makes the cycle fail, and says so;
//     the stitch slider changes the swatch and the cam;
//   * Animation 2: changing a needle's action replays the pass and the result names the new action;
//   * Animation 4: each mode changes the drawing; plating disables the carrier count;
//   * Diagrams D / D2: a station zooms the drawing (viewBox) and opens its card; "Whole path" comes back;
//   * colour: no drawing names a hex colour; SVG text is only ink / dim / petrol (or ground on a petrol
//     control fill) — the companions are never text.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright');
const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const server = http.createServer((q, r) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }).listen(0);
const url = `http://localhost:${server.address().port}/knitting-machines.html`;
const b = await chromium.launch({ executablePath: findChromium() });
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const open = async (w, h, extra = {}) => {
  const page = await b.newPage({ viewport: { width: w, height: h }, ...extra });
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(url); await page.waitForTimeout(500);
  return { page, errs };
};
const PLAYERS = { cycle: '[data-km="cycle"]', actions: '[data-km="actions"]', hold: '.km-hold__hold', transfer: '.km-hold__xfer', carrier: '[data-km="carrier"] svg', pathFlat: '[data-km="path-flat"]', pathCirc: '[data-km="path-circ"]', sideTension: '[data-km="side-tension"]' };
const st = (page, n) => page.evaluate(n => { const p = window.__km[n]; return { t: p.t, playing: p.playing, frames: p.frames }; }, n);
const settle = page => page.waitForTimeout(700);

for (const [w, h] of [[1280, 900], [390, 844]]) {
  const phone = w < 600;
  const { page, errs } = await open(w, h, phone ? { hasTouch: true, isMobile: true } : {});
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px no horizontal page scroll`);
  const empty = await page.$$eval('[data-km] svg', ss => ss.filter(s => !s.innerHTML.trim()).length);
  ok(empty === 0, `${w}px every drawing rendered (${empty} empty)`);
  // nothing below the fold is playing at load
  for (const n of Object.keys(PLAYERS)) ok(!(await st(page, n)).playing, `${w}px ${n}: not playing before it is scrolled to`);
  // on screen it plays; scrolled away it stops and freezes
  for (const [n, sel] of Object.entries(PLAYERS)) {
    await page.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await settle(page);
    const a = await st(page, n); await page.waitForTimeout(500); const a2 = await st(page, n);
    ok(a2.playing && a2.frames > a.frames, `${w}px ${n}: plays on screen (${a.frames} -> ${a2.frames} frames)`);
    await page.evaluate(() => window.scrollTo(0, 0)); await settle(page);
    const s1 = await st(page, n); await page.waitForTimeout(500); const s2 = await st(page, n);
    ok(!s2.playing && s1.frames === s2.frames && s1.t === s2.t, `${w}px ${n}: scrolled away, it stops (t ${s1.t.toFixed(3)} frozen)`);
  }
  // Diagram A
  await page.$eval('[data-km="anatomy"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  // hit paths overlap (loops interlock), so the event goes to the one loop under test
  await page.$eval('.km-hit[data-c="2"][data-k="3"]', (e, phone) => e.dispatchEvent(new (phone ? MouseEvent : PointerEvent)(phone ? 'click' : 'pointerover', { bubbles: true })), phone);
  const cls = await page.$$eval('.km-loop', ps => ({ course: ps.filter(p => p.classList.contains('is-course')).length, wale: ps.filter(p => p.classList.contains('is-wale')).length, both: ps.filter(p => p.classList.contains('is-both')).length }));
  ok(cls.both === 1 && cls.course === 5 && cls.wale === 4, `${w}px Diagram A: a loop marks its course (6 loops) and its wale (5 loops) (${JSON.stringify(cls)})`);
  await page.focus('svg.km-face'); await page.keyboard.press('ArrowRight');
  const sel = await page.evaluate(() => window.__km.anatomy.selected);
  ok(sel && sel.k === 4, `${w}px Diagram A: an arrow key moves the pick (${JSON.stringify(sel)})`);
  // Animation 1
  await page.$eval('[data-km="cycle"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  await page.$eval('[data-km-scrub]', e => { e.value = '700'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const cur = await page.$$eval('[data-km-stage][aria-current="true"]', bs => bs.map(x => x.dataset.kmStage));
  ok(cur.join() === '5' && !(await st(page, 'cycle')).playing, `${w}px Animation 1: the scrubber pauses and sets stage 5 (${cur})`);
  await page.click('[data-km-takedown]');
  await page.$eval('[data-km-scrub]', e => { e.value = '600'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(!(await page.$eval('[data-km-cycle-msg]', e => e.hidden)) && /no stitch/.test(await page.$eval('svg.km-cycle__needle', s => s.textContent)), `${w}px Animation 1: take-down off -> no stitch, said in words`);
  await page.click('[data-km-takedown]');
  ok(await page.$eval('[data-km-cycle-msg]', e => e.hidden), `${w}px Animation 1: take-down back on clears the failure`);
  const sw0 = await page.$eval('svg.km-cycle__swatch', s => s.innerHTML), cam0 = await page.$eval('svg.km-cycle__cam', s => s.innerHTML);
  await page.$eval('[data-km-stitch]', e => { e.value = '16'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(sw0 !== await page.$eval('svg.km-cycle__swatch', s => s.innerHTML) && cam0 !== await page.$eval('svg.km-cycle__cam', s => s.innerHTML) && /loose/.test(await page.$eval('[data-km-stitch-out]', e => e.textContent)), `${w}px Animation 1: stitch length moves the swatch and the stitch cam`);
  // Animation 2
  await page.$eval('[data-km="actions"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  await page.selectOption('select[data-km-action] >> nth=2', 'knit');
  const t2 = (await st(page, 'actions')).t;
  ok(t2 < 0.3, `${w}px Animation 2: a new action replays the pass (t ${t2.toFixed(2)})`);
  await page.evaluate(() => { window.__km.actions.pause(); window.__km.actions.seek(1); });
  const res = await page.$$eval('[data-km-actions-out] li', ls => ls.map(l => l.textContent));
  ok(/plain stitch/.test(res[2] || ''), `${w}px Animation 2: needle 3 now reports a plain stitch`);
  // Animation 4
  await page.$eval('[data-km="carrier"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  const svgOf = () => page.$eval('[data-km="carrier"] svg', s => s.innerHTML);
  await page.evaluate(() => window.__km.carrier.pause());
  const m0 = await svgOf();
  await page.click('[data-km-mode="intarsia"]'); const m1 = await svgOf();
  await page.click('[data-km-mode="plating"]'); const m2 = await svgOf();
  ok(m0 !== m1 && m1 !== m2 && await page.$eval('[data-km-carriers]', e => e.disabled), `${w}px Animation 4: each mode redraws; plating disables the carrier count`);
  await page.click('[data-km-mode="stripes"]');
  // D / D2
  for (const key of ['path-flat', 'path-circ']) {
    const root = `[data-km="${key}"]`;
    await page.$eval(root, e => e.scrollIntoView({ block: 'center' })); await settle(page);
    const vb0 = await page.$eval(`${root} svg.km-path__svg`, s => s.getAttribute('viewBox'));
    await page.click(`${root} [data-km-stations] button[data-i="2"]`); await page.waitForTimeout(700);
    const vb1 = await page.$eval(`${root} svg.km-path__svg`, s => s.getAttribute('viewBox')), card = await page.$eval(`${root} [data-km-card]`, e => e.textContent);
    ok(vb0 !== vb1 && /^3/.test(card.trim()), `${w}px ${key}: a station zooms (${vb0} -> ${vb1}) and opens its card`);
    await page.click(`${root} [data-km-stations] button[data-i="-1"]`); await page.waitForTimeout(700);
    ok(await page.$eval(`${root} svg.km-path__svg`, s => s.getAttribute('viewBox')) === vb0, `${w}px ${key}: Whole path comes back`);
  }
  // colour
  const hex = await page.$$eval('[data-km] svg', ss => ss.filter(s => /#[0-9a-fA-F]{3,6}\b/.test(s.innerHTML.replace(/url\(#[^)]+\)|id="[^"]*"|href="#[^"]*"/g, '').replace(/fill="#fff"|fill="#000"|stroke="#000"/g, ''))).length);
  ok(hex === 0, `${w}px colour: no drawing names a hex colour (${hex})`);
  const fills = await page.$$eval('[data-km] svg text', ts => [...new Set(ts.map(t => t.getAttribute('fill')))]);
  const allowed = ['var(--ink)', 'var(--ink-dim)', 'var(--petrol-bright)', 'var(--black)'];
  ok(fills.every(f => allowed.includes(f)), `${w}px colour: SVG text only in ink / dim / petrol (${fills.join(' ')})`);
  ok(errs.length === 0, `${w}px no page errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await page.close();

  // reduced motion
  const { page: rm, errs: e2 } = await open(w, h, { reducedMotion: 'reduce', ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  for (const [n, sel] of Object.entries(PLAYERS)) {
    await rm.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await settle(rm);
    const s = await st(rm, n);
    ok(!s.playing && s.frames >= 1, `${w}px reduced motion: ${n} does not start on its own and shows a still frame`);
  }
  await rm.$eval('[data-km="cycle"]', e => e.scrollIntoView({ block: 'center' })); await settle(rm);
  await rm.click('[data-km="cycle"] [data-km-play]'); await rm.waitForTimeout(400);
  ok((await st(rm, 'cycle')).playing, `${w}px reduced motion: Play still plays when pressed`);
  ok(e2.length === 0, `${w}px reduced motion: no page errors`);
  await rm.close();
}
await b.close(); server.close();
console.log(bad ? `\n${bad} FAILED` : '\nALL PASS');
process.exit(bad ? 1 : 0);
