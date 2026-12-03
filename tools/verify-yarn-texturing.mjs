#!/usr/bin/env node
/* ---------------------------------------------------
   verify-yarn-texturing.mjs — the gate for §06 "From Spinneret to
   Texture" on yarn-characterization.html (yarn-texturing.js, the pure
   models; yarn-texturing-ui.js, the DOM).

   Part one (Node, seconds):
     YX1  air use: q = k × (p + 1) restated here; every catalogue k
          follows the area law k ∝ d² (restated from 1.1 mm → 0.562, never
          from the module); twice the diameter is four times the air
     YX2  the nip model obeys the catalogue's rules: coarser → fewer,
          longer nips; more pressure → more, stabler nips and more air;
          density stays inside the draw-twist table's 30–75 FP/m
     YX3  drawing: diameter ∝ 1/√DR, alignment monotone from 0 at DR 1
     YX4  the arc-length solver against an independent trapezoid
     YX5  the process map: shape, cell alphabet, targets that exist
     YX6  the page text: every glossary term has an entry, every brief
          §11 term is defined, the fact-check cuts stay cut, the sources
          are there, the §3b placeholder is there
   Part two (--browser) drives the real page at 1280 and 390 px:
     YB1  no console errors or failed requests, no horizontal scroll
     YB2  every widget drew; SVGs are laid out in CSS pixels
     YB3  animations run on screen and stop off screen; Pause stops,
          from the keyboard
     YB4  each control moves its read-out or its drawing
     YB5  the crimp handle works from the keyboard and springs back
     YB6  glossary tooltips on focus and on tap; Escape closes
     YB7  reduced motion: nothing runs by itself, a static frame is drawn,
          and the controls still redraw it

   --negative-control runs part one against mutated copies of
   yarn-texturing.js (every anchor checked first); each must go red.

   Not in CI (no workflow names these files); run it by hand:
     node tools/verify-yarn-texturing.mjs [--browser] [--negative-control]
--------------------------------------------------- */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const near = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));

async function partOne(dirUrl) {
  const M = await import(dirUrl + 'yarn-texturing.js?' + Math.random());
  const html = fs.readFileSync(path.join(ROOT, 'yarn-characterization.html'), 'utf8');
  const R = [];
  const check = (id, name, ok, detail = '') => R.push({ id, name, ok: !!ok, detail });

  // YX1
  check('YX1', 'q = k × (p + 1): 0.562 at 3 bar is 2.248 m³/h', near(M.airPerThread(0.562, 3), 2.248), M.airPerThread(0.562, 3));
  check('YX1', 'q at 0 bar overpressure is k (one atmosphere absolute)', near(M.airPerThread(1.19, 0), 1.19));
  for (const j of M.AIR_JETS) {
    const law = 0.562 * (j.d / 1.1) ** 2;
    check('YX1', `${j.d} mm: k ${j.k} follows k ∝ d² within 1%`, Math.abs(j.k / law - 1) < 0.01, (j.k / law).toFixed(4));
  }
  const k11 = M.AIR_JETS.find(j => j.d === 1.1), k22 = M.AIR_JETS.find(j => j.d === 2.2);
  check('YX1', 'the brief\'s worked pair: 1.1 mm k 0.562 and 2.2 mm k 2.250', k11 && k22 && k11.k === 0.562 && k22.k === 2.25);
  check('YX1', 'twice the diameter is about four times the air', k11 && k22 && Math.abs(k22.k / k11.k - 4) < 0.02, k22 && (k22.k / k11.k));
  const mach = M.airMachine(0.562, 3, 1792);
  check('YX1', 'a machine is threads × per thread, a year is 8,760 h', near(mach.perHour, 2.248 * 1792) && near(mach.perYear, 2.248 * 1792 * 8760));

  // YX2
  const at = (p, c) => M.nipModel(p, c);
  check('YX2', 'coarser yarn → fewer nips (6 bar, 167 vs 2,400 dtex)', at(6, 2400).fpm < at(6, 167).fpm);
  check('YX2', 'coarser yarn → longer nips', at(4, 2400).nipMm > at(4, 167).nipMm);
  check('YX2', 'more pressure → more nips', at(6, 330).fpm > at(2, 330).fpm);
  check('YX2', 'more pressure → stabler nips', at(6, 330).stability > at(2, 330).stability);
  check('YX2', 'more pressure → more air', at(6, 330).airRel > at(2, 330).airRel);
  check('YX2', 'fine yarn, full pressure ≈ 75 FP/m [HEB p.39]', Math.abs(at(6, 167).fpm - 75) < 1, at(6, 167).fpm);
  check('YX2', 'coarse yarn, full pressure in 30–40 FP/m [HEB p.39]', at(6, 2400).fpm >= 30 && at(6, 2400).fpm <= 40, at(6, 2400).fpm);
  let inRange = true;
  for (const p of [1.5, 2, 3, 4, 5, 6]) for (const c of [56, 110, 167, 330, 660, 1200, 2400]) { const f = at(p, c).fpm; if (f < 30 - 1e-9 || f > 75 + 1e-9) inRange = false; }
  check('YX2', 'density stays inside 30–75 FP/m over the whole slider range', inRange);

  // YX3
  check('YX3', 'DR 4 halves the diameter (volume kept)', near(M.drawnDiameterRatio(4), 0.5));
  check('YX3', 'DR 1 is unaligned', M.chainAlignment(1) === 0);
  let mono = true; for (let d = 1; d < 4; d += 0.1) if (M.chainAlignment(d + 0.1) <= M.chainAlignment(d)) mono = false;
  check('YX3', 'alignment rises with draw ratio', mono);

  // YX4 — an independent trapezoid with 20,000 steps
  const trap = (A, span, halves) => { const n = 20000, k = Math.PI * halves / span; let s = 0, px = 0, py = 0; for (let i = 1; i <= n; i++) { const x = span * i / n, y = A * Math.sin(k * x); s += Math.hypot(x - px, y - py); px = x; py = y; } return s; };
  for (const [L, span, h] of [[100, 60, 16], [140, 100, 1], [50, 49, 7]]) {
    const A = M.amplitudeFor(L, span, h);
    check('YX4', `amplitude for ${L} over ${span} (${h} half-waves) gives that length`, Math.abs(trap(A, span, h) - L) < 0.05, trap(A, span, h));
  }
  check('YX4', 'a filament no longer than its span is straight', M.amplitudeFor(40, 40, 5) === 0);
  check('YX4', 'crimp elongation: 60 → 100 is 66.7%', Math.abs(M.crimpElongation(100, 60) - 66.6667) < 1e-3);

  // YX5
  const P = M.MAP_PROCESSES;
  check('YX5', 'nine processes over five stages', P.length === 9 && M.MAP_STAGES.length === 5);
  check('YX5', 'every cell is y, o or n', P.every(p => /^[yon]{5}$/.test(p.cells)));
  check('YX5', 'every process jumps to a part that exists', P.every(p => html.includes(`id="${p.target}"`)), P.map(p => p.target).join());
  const cell = (id, stage) => P.find(p => p.id === id).cells[M.MAP_STAGES.indexOf(stage)];
  check('YX5', 'DTY is drawn and textured; ATY is textured; staple is not wound', cell('DTY', 'Drawing') === 'y' && cell('DTY', 'Texturing') === 'y' && cell('ATY', 'Texturing') === 'y' && cell('Staple', 'Winding') === 'n');

  // YX6
  const sec = html.slice(html.indexOf('id="texturing"'), html.indexOf('<nav class="project__nav">'));
  const used = [...sec.matchAll(/class="yx-g" data-g="([a-z]+)"/g)].map(m => m[1]);
  const defined = new Set([...sec.matchAll(/<div id="g-([a-z]+)">/g)].map(m => m[1]));
  const missing = [...new Set(used)].filter(k => !defined.has(k));
  check('YX6', 'every tooltip term has a glossary entry', used.length > 20 && !missing.length, missing.join());
  const brief = ['poy', 'fdy', 'sdy', 'idy', 'dty', 'aty', 'bcf', 'dsy', 'ac', 'kv', 'dtdw', 'finish', 'migration', 'interlace', 'nip', 'fpm', 'stability', 'overfeed', 'falsetwist', 'twister', 'setheater', 'crimp', 'crimpel', 'torque', 'sz', 'detorque', 'core', 'effect', 'wetting', 'splice', 'aspirator', 'dtex', 'dpf', 'cndtex'];
  check('YX6', 'every §11 glossary term of the brief is defined', brief.every(k => defined.has(k)), brief.filter(k => !defined.has(k)).join());
  check('YX6', 'commingling is defined as combining two different yarns', /Commingling[^<]*<em>two different<\/em>/.test(sec));
  check('YX6', 'the cut claim stays cut (NIM / SIM / HIM)', !/\b(NIM|SIM|HIM)\b/.test(sec));
  check('YX6', 'no unverified "(typical; verify)" marker on the page', !/typical; verify/i.test(sec));
  check('YX6', 'the set heater is not called bulkier', !/set heater[^.]*bulkier/i.test(sec) && /less stretch and less bulk/.test(sec));
  check('YX6', 'sources [1]–[7] are listed', [1, 2, 3, 4, 5, 6, 7].every(n => sec.includes(`[${n}]`)) && sec.includes('Product Catalogue 07.26'));
  check('YX6', 'the PDF is not hosted', !/\.pdf/i.test(sec));
  check('YX6', 'the §3b placeholder for Eva\'s images and papers is there', /class="yx-slot[ "]/.test(sec) && /Slot 3b\.3/.test(sec));
  check('YX6', 'Heberlein product names appear only in the spec-sheet part, the calculator and sources',
    (() => { const before = sec.slice(0, sec.indexOf('id="tex-spec"')); return !/\b(HP113A|PolyJet|HP090A|P331)/.test(before); })());
  return R;
}

function report(title, R) {
  const bad = R.filter(r => !r.ok);
  console.log(`\n${title}: ${R.length - bad.length}/${R.length} passed`);
  for (const r of bad) console.log(`  FAIL ${r.id} ${r.name}${r.detail !== '' ? ' — ' + r.detail : ''}`);
  return bad.length;
}

/* ---------- negative control ---------- */
const MUTANTS = [
  { id: 'air-uses-gauge-pressure', from: 'return k * (pBar + 1);', to: 'return k * pBar;', breaks: ['YX1'] },
  { id: 'coarse-yarn-gets-more-nips', from: 'lerp(75, 38, c)', to: 'lerp(38, 75, c)', breaks: ['YX2'] },
  { id: 'pressure-does-not-help-stability', from: 'lerp(0.25, 0.8, f)', to: 'lerp(0.8, 0.25, f)', breaks: ['YX2'] },
  { id: 'diameter-falls-as-1-over-DR', from: 'return 1 / Math.sqrt(dr);', to: 'return 1 / dr;', breaks: ['YX3'] },
  { id: 'arc-solver-returns-the-low-bracket-halved', from: 'return (lo + hi) / 2;\n}', to: 'return lo / 2;\n}', breaks: ['YX4'] },
  { id: 'dty-skips-texturing', from: "cells: 'nyyyy'", to: "cells: 'nynyy'", breaks: ['YX5'] },
  { id: 'a-catalogue-k-is-wrong', from: '{ d: 1.6, k: 1.190,', to: '{ d: 1.6, k: 1.390,', breaks: ['YX1'] },
];
async function negativeControl() {
  const src = fs.readFileSync(path.join(ROOT, 'yarn-texturing.js'), 'utf8');
  for (const m of MUTANTS) {
    const n = src.split(m.from).length - 1;
    if (n !== 1) { console.log(`ANCHOR FAIL ${m.id}: matches ${n} times`); return 1; }
  }
  let failed = 0;
  for (const m of MUTANTS) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yx-'));
    fs.writeFileSync(path.join(dir, 'yarn-texturing.js'), src.replace(m.from, m.to));
    const R = await partOne(pathToFileURL(dir + '/').href);
    const red = new Set(R.filter(r => !r.ok).map(r => r.id));
    const ok = m.breaks.every(b => red.has(b));
    console.log(`  ${ok ? 'caught' : 'MISSED'} ${m.id} → red: ${[...red].join(', ') || 'none'}`);
    if (!ok) failed++;
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('NEGATIVE CONTROL: ' + (MUTANTS.length - failed) + '/' + MUTANTS.length + ' mutants caught');
  return failed;
}

/* ---------- part two: the page ---------- */
async function browser() {
  const require = createRequire(import.meta.url);
  let chromium;
  try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
  const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0);
  const url = 'http://localhost:' + srv.address().port + '/yarn-characterization.html';
  const b = await chromium.launch();
  const R = [];
  const check = (id, name, ok, detail = '') => R.push({ id, name, ok: !!ok, detail });
  // (the torque loop that was Animation 4 is a state of the twist tool's loop now,
  // gated by tools/verify-yarn-characterization.mjs YW4)
  const NAMES = ['map', 'jet', 'draw', 'interlace', 'tri', 'falsetwist', 'crimp', 'aty', 'cover', 'dsy'];
  const ANIMATED = ['jet', 'draw', 'interlace', 'falsetwist', 'aty', 'cover', 'dsy'];

  async function open(width, reduced) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('requestfailed', rq => { if (!/fonts\./.test(rq.url())) errs.push('request failed ' + rq.url()); });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await page.goto(url);
    await page.waitForFunction(() => window.__yx && Object.keys(window.__yx.widgets).length >= 11);
    // the trade-off triangle and the air calculator sit in closed "go deeper" folds:
    // open them the way a reader would, by their summaries
    for (const sum of await page.$$('details.yc-deeper:has([data-yx]) > summary')) { await sum.scrollIntoViewIfNeeded(); await sum.click(); }
    await page.waitForTimeout(200);
    return { ctx, page, errs };
  }
  const frames = (page, n) => page.evaluate(n => window.__yx.widgets[n].frames, n);
  const running = (page, n) => page.evaluate(n => window.__yx.widgets[n].running, n);
  const into = (page, n) => page.evaluate(n => document.querySelector(`[data-yx="${n}"]`).scrollIntoView({ block: 'center', behavior: 'instant' }), n);
  const out = (page, n, k) => page.$eval(`[data-yx="${n}"] [data-yx-o="${k}"]`, e => e.textContent);
  const setRange = (page, n, k, v) => page.$eval(`[data-yx="${n}"] [data-yx-in="${k}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  for (const width of [1280, 390]) {
    const w = ' @' + width;
    const { ctx, page, errs } = await open(width, false);

    // YB2
    for (const n of NAMES) {
      const d = await page.evaluate(n => {
        const svg = document.querySelector(`[data-yx="${n}"] [data-yx-svg]`);
        const vb = svg.viewBox.baseVal;
        return { kids: svg.querySelectorAll('path,circle,rect,line,ellipse,text').length, vbw: vb.width, cw: svg.getBoundingClientRect().width };
      }, n);
      check('YB2', `${n} drew` + w, d.kids > 3, d.kids);
      check('YB2', `${n} is laid out in CSS pixels (no shrunken labels)` + w, Math.abs(d.vbw - Math.max(280, Math.min(820, d.cw))) < 8, JSON.stringify(d));
    }
    const minFont = await page.evaluate(() => Math.min(...[...document.querySelectorAll('[data-yx] svg text')].filter(t => t.getBoundingClientRect().height > 0).map(t => t.getBoundingClientRect().height)));
    check('YB2', 'every SVG label renders at least 10 px tall' + w, minFont >= 10, minFont.toFixed(1));

    // YB3 — runs on screen, stops off screen, Pause from the keyboard
    for (const n of ANIMATED) {
      await into(page, n);
      await page.waitForTimeout(400);
      const f0 = await frames(page, n);
      await page.waitForTimeout(400);
      const f1 = await frames(page, n);
      check('YB3', `${n} animates on screen` + w, f1 > f0 && await running(page, n), `${f0} → ${f1}`);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(300);
    const off0 = await frames(page, 'interlace');
    await page.waitForTimeout(500);
    check('YB3', 'the interlacing animation stops off screen' + w, (await frames(page, 'interlace')) === off0 && !(await running(page, 'interlace')));
    await into(page, 'interlace');
    await page.focus('[data-yx="interlace"] [data-yx-play]');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    const p0 = await frames(page, 'interlace');
    await page.waitForTimeout(400);
    check('YB3', 'Pause (Enter on the button) stops it' + w, (await frames(page, 'interlace')) === p0 && (await page.$eval('[data-yx="interlace"] [data-yx-play]', e => e.textContent)) === 'Play');
    await page.keyboard.press('Enter');

    // YB4 — controls
    await setRange(page, 'interlace', 'p', 6);
    await setRange(page, 'interlace', 'count', 2);
    const hi = await out(page, 'interlace', 'fpm');
    await setRange(page, 'interlace', 'count', 6);
    const lo = await out(page, 'interlace', 'fpm');
    check('YB4', 'interlace: a coarser yarn reads fewer nips' + w, /75/.test(hi) && /38/.test(lo), `${hi} / ${lo}`);
    await page.click('[data-yx="interlace"] [data-yx-toggle="pull"]');
    await page.waitForTimeout(300);
    check('YB4', 'interlace: the pull test reports how many nips held' + w, /nips in view held/.test(await out(page, 'interlace', 'note')));
    await into(page, 'falsetwist');
    const n0 = await out(page, 'falsetwist', 'note');
    await page.click('[data-yx="falsetwist"] [data-yx-toggle="heater"]');
    const n1 = await out(page, 'falsetwist', 'note');
    check('YB4', 'false twist: heater off says the filaments come out straight' + w, n0 !== n1 && /straight/.test(n1));
    await setRange(page, 'draw', 'dr', 4);
    check('YB4', 'drawing: DR 4 reads 50% of the diameter' + w, (await out(page, 'draw', 'dia')) === '50% of before');
    await setRange(page, 'aty', 'of', 100);
    check('YB4', 'ATY: 100% overfeed feeds at 1,000 m/min, 2 m in per metre out' + w, (await out(page, 'aty', 'vin')) === '1,000 m/min' && (await out(page, 'aty', 'ratio')) === '2.00 m');
    await page.selectOption('[data-yx="calc"] select', { index: 1 });
    await setRange(page, 'calc', 'p', 3);
    check('YB4', 'calculator: 1.1 mm at 3 bar is 2.25 m³/h a thread' + w, (await out(page, 'calc', 'thread')) === '2.25 m³/h', await out(page, 'calc', 'thread'));
    await page.selectOption('[data-yx="calc"] select', { index: 6 });
    check('YB4', 'calculator: 2.2 mm is about 4× the 1.1 mm air' + w, /4\.0× the air/.test(await out(page, 'calc', 'note')));
    const tri0 = await page.$eval('[data-yx="tri"] .yx-handle', e => e.getAttribute('aria-valuetext'));
    await page.focus('[data-yx="tri"] .yx-handle');
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
    const tri1 = await page.$eval('[data-yx="tri"] .yx-handle', e => e.getAttribute('aria-valuetext'));
    check('YB4', 'triangle: the arrow keys move the dot toward "many nips"' + w, tri0 !== tri1 && +tri1.match(/Many nips (\d+)/)[1] > +tri0.match(/Many nips (\d+)/)[1], tri1);
    const href = await page.$eval('[data-yx="map"] [data-yx-picks] a:nth-child(6)', a => a.getAttribute('href'));
    await page.click('[data-yx="map"] [data-yx-picks] a:nth-child(6)');
    await page.waitForTimeout(2500);
    const top = await page.evaluate(h => document.querySelector(h).getBoundingClientRect().top, href);
    check('YB4', 'map: the DTY chip jumps to part 4' + w, href === '#tex-dty' && Math.abs(top) < 200, `${href} at ${top}`);

    // YB5 — crimp handle
    await into(page, 'crimp');
    await page.focus('[data-yx="crimp"] .yx-handle');
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
    const ce = +(await page.$eval('[data-yx="crimp"] .yx-handle', e => e.getAttribute('aria-valuenow')));
    check('YB5', 'crimp: ten arrow presses stretch it to about half its crimp' + w, ce > 25 && ce < 40, ce);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1600);
    const back = +(await page.$eval('[data-yx="crimp"] .yx-handle', e => e.getAttribute('aria-valuenow')));
    check('YB5', 'crimp: Enter lets go and it springs back' + w, back === 0, back);

    // YB6 — tooltips
    await page.focus('#texturing .yx-g[data-g="poy"]');
    const tip = await page.evaluate(() => { const t = document.getElementById('yx-tip'); return { hidden: t.hidden, text: t.textContent }; });
    check('YB6', 'focus on a term opens its definition' + w, !tip.hidden && /Partially oriented yarn/.test(tip.text), tip.text.slice(0, 60));
    await page.keyboard.press('Escape');
    check('YB6', 'Escape closes it' + w, await page.evaluate(() => document.getElementById('yx-tip').hidden));
    await page.click('#texturing .yx-g[data-g="nip"]');
    const tap = await page.evaluate(() => { const t = document.getElementById('yx-tip'); const r = t.getBoundingClientRect(); return { hidden: t.hidden, text: t.textContent, l: r.left, r: r.right }; });
    check('YB6', 'a tap pins a definition, inside the viewport' + w, !tap.hidden && /tangled knot/.test(tap.text) && tap.l >= 0 && tap.r <= width, JSON.stringify(tap).slice(0, 90));

    // YB1
    const hs = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check('YB1', 'no horizontal scroll' + w, hs <= 0, hs);
    check('YB1', 'no console errors or failed requests' + w, !errs.length, errs.join(' | '));
    await ctx.close();
  }

  // YB7 — reduced motion
  for (const width of [1280, 390]) {
    const w = ' @' + width + ' reduced';
    const { ctx, page, errs } = await open(width, true);
    let still = true;
    for (const n of ANIMATED) {
      await into(page, n);
      await page.waitForTimeout(250);
      if (await running(page, n) || await frames(page, n) !== 0) still = false;
    }
    check('YB7', 'nothing animates by itself' + w, still);
    const kids = await page.evaluate(() => [...document.querySelectorAll('#texturing [data-yx-svg]')].every(s => s.querySelectorAll('path,circle,rect,line,text').length > 3));
    check('YB7', 'every widget shows a static frame' + w, kids);
    const svgOf = n => page.evaluate(n => document.querySelector(`[data-yx="${n}"] svg`).innerHTML, n);
    const helix = await svgOf('falsetwist');
    await page.click('[data-yx="falsetwist"] [data-yx-toggle="heater"]');
    const helix2 = await svgOf('falsetwist');
    check('YB7', 'a control still redraws the static frame (heater off straightens the yarn)' + w, helix !== helix2);
    const nipsBefore = await svgOf('interlace');
    await setRange(page, 'interlace', 'p', 1.5);
    check('YB7', 'the nip density redraws without motion' + w, (await svgOf('interlace')) !== nipsBefore);
    await page.click('[data-yx="dsy"] [data-yx-toggle="heat"]');
    check('YB7', 'heat finish jumps straight to the finished state' + w, (await page.evaluate(() => window.__yx.widgets.dsy.st.h)) === 1);
    await page.click('[data-yx="interlace"] [data-yx-play]');
    await page.waitForTimeout(400);
    check('YB7', 'Play still starts it when asked' + w, await running(page, 'interlace'));
    check('YB7', 'no console errors' + w, !errs.length, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  srv.close();
  return R;
}

let failures = report('PART ONE (Node)', await partOne(pathToFileURL(ROOT + '/').href));
if (flag('--negative-control')) failures += await negativeControl();
if (flag('--browser')) failures += report('PART TWO (browser)', await browser());
console.log(failures ? `\nFAILED (${failures})` : '\nPASS');
process.exit(failures ? 1 : 0);
