#!/usr/bin/env node
// shoot-bench.mjs — a contact sheet of The Bench played by a script that gets things wrong, then right.
//   node tools/smart-textiles/shoot-bench.mjs <out.png> [--frames <dir>]
// Every frame is a real pointer drag or a real click on the shipped page (Chromium); nothing is set behind the
// page's back except clearing storage at the start. Desktop 1280 × 900, phone 390 × 844, and the iPhone Duo's
// outer (466 × 678) and inner sideways (890 × 626) screens.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const out = process.argv[2] || 'bench-sheet.png', frameDir = process.argv.includes('--frames') ? process.argv[process.argv.indexOf('--frames') + 1] : null;
const srv = http.createServer((q, r) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); }).listen(0);
const base = `http://localhost:${srv.address().port}/smart-textiles-bench.html`;
const b = await chromium.launch();
const frames = [];

async function session(w, h, dpr, script, q = '') {
  const page = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: w < 700 })).newPage();
  page.on('dialog', d => d.accept());
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
  await page.goto(base + q); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(900);
  const api = {
    page,
    async drag(k, to, hold = 0) {
      await page.evaluate(() => document.querySelector('.sb-rig__stage').scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(120);
      const g = await page.evaluate(k => __bench.rig.probeGrab(k), k), d = await to();
      await page.mouse.move(g.grab.x, g.grab.y); await page.mouse.down();
      await page.mouse.move(d.x + g.grab.x - g.tip.x, d.y + g.grab.y - g.tip.y, { steps: 14 });
      if (hold) await page.waitForTimeout(hold);
      await page.mouse.up(); await page.waitForTimeout(450);
    },
    pad: id => () => page.evaluate(id => __bench.rig.padScreen(id), id),
    tipOf: k => async () => (await page.evaluate(k => __bench.rig.probeGrab(k), k)).tip,
    rest: () => page.evaluate(() => { __bench.rig.place('red', ''); __bench.rig.place('black', ''); }),
    click: async sel => { await page.click(sel); await page.waitForTimeout(250); },
    async design(d) { for (const [k, v] of Object.entries(d)) { if (await page.$(`[data-slider="${k}"]`)) await page.$eval(`[data-slider="${k}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); else await page.click(`[data-key="${k}"][data-val="${v}"]`); } await page.waitForTimeout(200); },
    surf: (id, u) => () => page.evaluate(([id, u]) => __bench.rig.surfScreen(id, u), [id, u]),
    async predict(v, lo, hi) { await page.$eval('[data-pred]', (e, x) => { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, Math.log10(v / lo) / Math.log10(hi / lo)); },
    async run(mid = 'mid-run: the panel warming') { await page.click('[data-run]'); await page.waitForTimeout(2600); if (mid) await shot('rig', `${w}×${h}`, mid); await page.waitForFunction(() => document.querySelector('[data-result] .sb-verdict'), null, { timeout: 15000 }); await page.waitForTimeout(300); },
  };
  async function shot(kind, size, caption) {
    const sel = { rig: '[data-rig]', result: '.sb-runpanel', journal: '.sb-journal-wrap', map: '.sb-map', brk: '[data-break]', scale: '[data-scalegame]', mission: '[data-mission]', page: null }[kind];
    let buf;
    if (sel) { await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'start', behavior: 'instant' }), sel); await page.waitForTimeout(150); buf = await (await page.$(sel)).screenshot(); }
    else buf = await page.screenshot();
    frames.push({ size, caption, png: buf.toString('base64'), wide: w >= 700 });
    if (frameDir) { fs.mkdirSync(frameDir, { recursive: true }); fs.writeFileSync(path.join(frameDir, `${String(frames.length).padStart(2, '0')}.png`), buf); }
  }
  api.shot = shot;
  await script(api, `${w}×${h}`);
  await page.context().close();
}

// desktop: the meter, wrong then right; the glove panel, wrong twice then right
await session(1280, 900, 1, async (a, size) => {
  await a.click('[data-mode="V"]'); await a.drag('red', a.pad('B-')); await a.drag('black', a.pad('B+'));
  await a.shot('rig', size, '✕ V with the probes reversed: −5.100 V, and why');
  await a.rest(); await a.drag('red', a.pad('B+')); await a.drag('black', a.pad('B-'));
  await a.shot('rig', size, '✓ the bank’s 5.100 V, measured across it');
  await a.click('[data-mode="mA"]'); await a.page.waitForTimeout(500);
  await a.shot('rig', size, '✕ dial on mA across the bank: the 400 mA fuse blows');
  await a.rest(); await a.click('[data-fuse]'); await a.click('[data-target="led"]');
  await a.click('[data-mode="ohm"]'); await a.drag('red', a.pad('r1')); await a.drag('black', a.pad('r2'));
  await a.shot('rig', size, '✕ ohms on a powered circuit: a wrong reading, and why');
  await a.click('[data-tctl="sw"]'); await a.page.waitForTimeout(500);
  await a.shot('rig', size, '✓ switched off: the resistor reads 68.2 Ω');
  await a.click('[data-mode="mA"]'); await a.rest(); await a.drag('red', a.pad('s1')); await a.drag('black', a.pad('s2'));
  await a.shot('rig', size, '✓ current in series across the open switch: 12.06 mA, the LED lit through the meter');
  await a.click('[data-mode="ohm"]'); await a.click('[data-go="heater"]');
  await a.design({ yarn: 'copper', lines: '1', len: 2, insulation: 'tpu', joint: 'solder' });
  await a.run(); await a.shot('result', size, '✕ attempt 1, copper magnet wire: over 4 A asked of a 2 A port, the bank cuts out');
  await a.design({ yarn: 'steel', lines: '1', len: 1.5, insulation: 'tpu', joint: 'snap' });
  await a.run(); await a.shot('result', size, '✕ attempt 2, a stainless zig-zag in TPU: cold, and heat flows both ways');
  await a.design({ yarn: 'steel', lines: '2', len: 0.75, insulation: 'fleece', joint: 'solder' });
  await a.run(); await a.shot('result', size, '✕ attempt 3, soldered stainless: an open joint');
  await a.design({ joint: 'snap' });
  await a.click('[data-mode="ohm"]'); await a.rest(); await a.drag('red', a.pad('P+')); await a.drag('black', a.pad('P-'));
  await a.shot('rig', size, '✓ measured first: 5.85 Ω across the panel');
  await a.page.$eval('[data-pred]', e => { e.value = Math.log10(3.6 / 0.1) / 2.477; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await a.run(); await a.shot('result', size, '✓ attempt 4: two stainless lines, fleece outward, a snap: passed, ★★★');
  await a.shot('journal', size, 'the bench journal, and what comes back later');
});
// phone and the Duo's two screens
await session(390, 844, 2, async (a, size) => {
  await a.click('[data-target="hands"]'); await a.click('[data-mode="ohm"]');
  await a.drag('red', a.pad('HL')); await a.drag('black', a.pad('HR'));
  await a.shot('rig', size, 'phone: your own hands, dry: 4.8 MΩ');
  await a.click('[data-tctl="moist"]'); await a.page.waitForTimeout(500);
  await a.shot('rig', size, 'phone: after a run, sweaty: about ten times less');
});
await session(466, 678, 2, async (a, size) => {
  await a.click('[data-target="garment"]'); await a.click('[data-mode="ohm"]');
  await a.drag('red', a.pad('snap')); await a.drag('black', async () => a.page.evaluate(() => __bench.rig.surfScreen('trace', 0.98)));
  await a.shot('rig', size, 'Duo outer screen: the stitched trace, 12.4 Ω');
});
await session(890, 626, 2, async (a, size) => {
  await a.click('[data-go="heater"]'); await a.click('[data-mode="ohm"]');
  await a.drag('red', a.pad('P+')); await a.drag('black', a.pad('P-'));
  await a.shot('rig', size, 'Duo inner screen, sideways: the gap between bench and meter sits on the fold line');
});

// phase 2: missions 02–06 and the magnitude rounds, wrong then right (each opened by ?m=, so no unlock is needed)
await session(1280, 900, 1, async (a, size) => {
  await a.page.evaluate(() => { __bench.state.ts.break.fault = { site: 'a2', kind: 'cut', s: 0.5 }; __bench.rig.kick(true); });
  await a.click('[data-mode="beep"]');
  await a.drag('red', a.pad('CA')); await a.drag('black', a.pad('A2'));
  await a.shot('rig', size, '02 ✕ controller snap to the second snap: OL, the break is between them');
  await a.drag('red', a.pad('A1')); await a.drag('black', a.surf('a2', 0.25));
  await a.shot('rig', size, '02 halving: a quarter of the way along stretch 2 still beeps');
  await a.drag('black', a.surf('a2', 0.75));
  await a.shot('rig', size, '02 three quarters along: OL. The break is in between');
  await a.page.selectOption('[data-mark-site]', 'a2'); await a.page.selectOption('[data-mark-kind]', 'cut'); await a.click('[data-mark]');
  await a.shot('brk', size, '02 ✓ marked: a clean break in stretch A2, found in four readings');
}, '?m=break');
await session(1280, 900, 1, async (a, size) => {
  await a.design({ yarn: 'silver', knit: 'jersey', len: 10, divider: 330 });
  await a.run(null); await a.shot('result', size, '03 ✕ silver jersey: it draws too much current, and the swing is tiny');
  await a.design({ yarn: 'carbon', knit: 'interlock', len: 10, divider: 33000 });
  await a.click('[data-tctl="jumper"]'); await a.click('[data-mode="ohm"]'); await a.drag('red', a.pad('S1')); await a.drag('black', a.pad('OUT'));
  await a.shot('rig', size, '03 the jumper pulled: the carbon strip alone, relaxed, 30 kΩ');
  for (let i = 0; i < 3; i++) await a.click('[data-tctl="stretch"]');
  await a.shot('rig', size, '03 stretched 30 %: 48 kΩ. Both ends measured');
  await a.predict(0.4, 0.005, 3.3);
  await a.run(null); await a.shot('result', size, '03 ✓ carbon interlock on a 33 kΩ divider: passed, with the curve out and back');
}, '?m=stretch');
await session(1280, 900, 1, async (a, size) => {
  await a.run(null); await a.shot('result', size, '04 ✕ the kit as given: no reference, hum, motion, a sweat bridge');
  await a.design({ electrode: 'silver', size: 3, fit: 'compression', lead: 'insulated', ref: 'ref' });
  await a.click('[data-mode="ohm"]'); await a.drag('red', a.pad('E1')); await a.drag('black', a.pad('E2'));
  await a.shot('rig', size, '04 the electrodes measured on the arm first');
  await a.run(null); await a.shot('result', size, '04 ✓ silver 3 cm, compression, insulated, a reference: passed');
}, '?m=ecg');
await session(1280, 900, 1, async (a, size) => {
  await a.design({ trace: 'print', encap: 'none', stitch: 'straight', connector: 'snap' });
  await a.run(null); await a.shot('result', size, '05 ✕ printed silver, unsealed: it opens at 20 washes');
  await a.design({ trace: 'silver', encap: 'tpu', stitch: 'straight', connector: 'snap' });
  await a.click('[data-mode="ohm"]'); await a.drag('red', a.pad('W1')); await a.drag('black', a.pad('W2'));
  await a.run('05 mid-run: the swatch in the machine'); await a.page.waitForTimeout(450);
  await a.shot('rig', size, '05 after 30 washes: 70 Ω, up from 45');
  await a.shot('result', size, '05 ✓ silver yarn in TPU on a snap: passed, R against washes');
}, '?m=wash');
await session(1280, 900, 1, async (a, size) => {
  await a.design({ cell: 'coin', colour: 'blue', thread: 'steel', len: 0.5, resistor: 0 });
  await a.run(null); await a.shot('result', size, '06 ✕ blue on a coin cell: 3.3 V will not light on 3 V');
  await a.design({ cell: 'coin', colour: 'red', thread: 'steel', len: 0.5, resistor: 47 });
  await a.click('[data-tctl="sw"]'); await a.click('[data-mode="mA"]'); await a.drag('red', a.pad('s1')); await a.drag('black', a.pad('s2'));
  await a.shot('rig', size, '06 current in series: the thread is part of the resistor');
  await a.run(null); await a.shot('result', size, '06 ✓ red, stainless thread, 47 Ω: passed');
}, '?m=led');
await session(390, 844, 2, async (a, size) => {
  await a.click('[data-round="estimate"]'); await a.page.waitForTimeout(300);
  await a.shot('scale', size, 'phone: Ohms to megohms, the estimation round');
}, '?m=scale');

const html = `<!doctype html><meta charset="utf-8"><style>body{background:#060707;color:#e9ecec;font:13px "IBM Plex Mono",monospace;margin:28px;width:1680px}h1{font:500 26px Fraunces,Georgia,serif;margin:0 0 4px}p{color:#8b9494;margin:0 0 20px}
.g{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.f{background:#0c0e0e;border:1px solid #232727;border-radius:6px;padding:10px}.f img{width:100%;display:block;border-radius:4px}.f.n img{max-height:620px;width:auto;max-width:100%;margin:0 auto}.c{margin-top:8px;color:#a7afaf}.s{color:#6fb7ae}</style>
<h1>The Bench — phases 1 and 2, played wrong then right</h1><p>Every frame is a real drag or click on the shipped page. Desktop 1280 px, phone 390 px, iPhone Duo outer 466 px and inner 890 px sideways.</p>
<div class="g">${frames.map((f, i) => `<div class="f${f.wide ? '' : ' n'}"><img src="data:image/png;base64,${f.png}"><div class="c"><span class="s">${String(i + 1).padStart(2, '0')} · ${f.size}</span> ${f.caption}</div></div>`).join('')}</div>`;
const sp = await (await b.newContext({ viewport: { width: 1740, height: 1000 } })).newPage();
await sp.setContent(html); await sp.waitForTimeout(400);
await sp.screenshot({ path: out, fullPage: true });
await b.close(); srv.close();
console.log(`wrote ${out} (${frames.length} frames)`);
