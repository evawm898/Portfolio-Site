#!/usr/bin/env node
// verify-page.mjs — Field Notes No. 06, "Pick by Pick" (/narrow-webbing.html), in a real browser at
// 1280 and 390. Not in CI (no workflow names these files): run it by hand.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/narrow-webbing-proto/verify-page.mjs
// Per width:
//   * no page errors, no horizontal page scroll, every drawing rendered;
//   * nothing plays before it is scrolled to; on screen it plays; scrolled away it stops and its time
//     freezes (the players' own t and frame counters, read from window.__nw);
//   * prefers-reduced-motion: scrolling every drawing into view starts none of them, each still shows a
//     frame, and a Play press still plays;
//   * Animation 1: a stage button sets the crank angle inside that stage and pauses; the scrubber pauses;
//     the readout keeps picks = 2 x insertions; THE HAIRPIN IS PAIRED DOTS in the side slice — every pick
//     id has exactly two dots, nearer to each other than to the next pair, and the hairpin in the shed is
//     two dots too; Latch needle off: insertions go up, picks stay 0, and the page says so in words;
//   * Animation 2: mode 1 draws both wefts in the slice and both layers' ends in the front view; modes
//     2–5 draw a TODO in all three views and say so, and none of them draws a weft; back to mode 1 redraws;
//   * Diagram A: an end and a pick can be picked by pointer and by keys; a pick lights two dots in the slice;
//   * Diagram B: a station zooms (viewBox) and opens its card; Whole machine comes back;
//   * Animation 3: the sliders move the slice; double mode shows the balance slider and a mismatch is said;
//   * calculator: m/h per tape = rpm x 60 x 2 / (picks/cm x 100), doubled per space at two levels;
//   * glossary: terms wrapped in the sections, a definition opens and Escape closes it;
//   * section 04: four whole tapes, each naming its left and right edge; the three needle-loom ones carry a
//     knitted chain, the shuttle-loom one is woven at both edges and knits nothing;
//   * COLOUR (Eva, Dec 8): warp petrol; weft 1 (plum) and weft 2 (indigo) are never told apart by colour
//     alone — every indigo stroke is dashed, every weft-2 dot is hollow and dashed, every mint (binder) stroke is dotted, and every figure
//     that draws weft 2 also names it in words; no drawing names a hex colour; SVG text is only ink / ink-2 /
//     dim / petrol (or ground on a petrol fill) — the companions are never text.
import { createRequire } from 'node:module';
import { serve, REPO } from './serve.mjs';
const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright');
const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const { server, base } = serve();
const url = `${base}/narrow-webbing.html`;
const b = await chromium.launch({ executablePath: findChromium() });
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const open = async (w, h, extra = {}) => {
  const page = await b.newPage({ viewport: { width: w, height: h }, ...extra });
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(url); await page.waitForTimeout(600);
  return { page, errs };
};
const PLAYERS = { machine: '[data-nw="machine"]', cycle: '[data-nw="cycle"]', double: '[data-nw="double"]', vs: '[data-nw="vs"]', planes: '[data-nw="planes"]', relief: '[data-nw="relief"]' };
const st = (page, n) => page.evaluate(n => { const p = window.__nw[n]; return { t: p.t, playing: p.playing, frames: p.frames }; }, n);
const settle = page => page.waitForTimeout(700);
const phone = w => w < 600;
const center = (page, sel) => page.$eval(sel, e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));   // instant: a smooth scroll down this long page outlasts the settle

for (const [w, h] of [[1280, 900], [390, 844]]) {
  const phone = w < 600;
  const { page, errs } = await open(w, h, phone ? { hasTouch: true, isMobile: true } : {});
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px no horizontal page scroll`);
  const empty = await page.$$eval('[data-nw] svg:not(.nw3d__labels)', ss => ss.filter(s => !s.innerHTML.trim()).length);
  ok(empty === 0, `${w}px every drawing rendered (${empty} empty)`);
  for (const n of Object.keys(PLAYERS)) ok(!(await st(page, n)).playing, `${w}px ${n}: not playing before it is scrolled to`);
  for (const [n, sel] of Object.entries(PLAYERS)) {
    await center(page, sel); await settle(page);
    const a = await st(page, n); await page.waitForTimeout(500); const a2 = await st(page, n);
    ok(a2.playing && a2.frames > a.frames, `${w}px ${n}: plays on screen (${a.frames} -> ${a2.frames} frames)`);
    await page.evaluate(() => window.scrollTo(0, 0)); await settle(page);
    const s1 = await st(page, n); await page.waitForTimeout(500); const s2 = await st(page, n);
    ok(!s2.playing && s1.frames === s2.frames && s1.t === s2.t, `${w}px ${n}: scrolled away, it stops (t ${s1.t.toFixed(3)} frozen)`);
  }

  // ---- Animation 1 ----
  await center(page, '[data-nw="cycle"]'); await settle(page);
  for (const [n, a, z] of [[1, 0, 45], [5, 200, 230], [6, 230, 280], [7, 280, 360]]) {
    await page.click(`[data-nw="cycle"] [data-nw-stage="${n}"]`);
    const s = await page.evaluate(() => window.__nw.cycleState);
    ok(s.stage === n && s.th >= a && s.th < z && !(await st(page, 'cycle')).playing, `${w}px Animation 1: stage ${n} sets the crank angle to ${s.th.toFixed(0)} deg, paused`);
  }
  await page.$eval('[data-nw="cycle"] [data-nw-scrub]', e => { e.value = '500'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const sc = await page.evaluate(() => window.__nw.cycleState);
  ok(!(await st(page, 'cycle')).playing && sc.n === 2, `${w}px Animation 1: the scrubber pauses and seeks (cycle ${sc.n + 1}, ${sc.th.toFixed(0)} deg)`);
  ok(sc.picks === 2 * sc.insertions, `${w}px Animation 1: picks in fabric = 2 x insertions (${sc.insertions} -> ${sc.picks})`);
  const pairs = await page.$eval('[data-nw="cycle"] svg.nw-slice', s => {
    const by = {}; for (const c of s.querySelectorAll('circle[data-pick]')) (by[c.dataset.pick] ||= []).push(+c.getAttribute('cx'));
    return by;
  });
  const ids = Object.keys(pairs).filter(k => k !== 'new');
  const allTwo = ids.length >= 4 && ids.every(k => pairs[k].length === 2);
  const sorted = ids.map(k => pairs[k].sort((a, b2) => a - b2)).sort((a, b2) => a[0] - b2[0]);
  const inner = Math.max(...sorted.map(p => p[1] - p[0])), outer = Math.min(...sorted.slice(1).map((p, k) => p[0] - sorted[k][1]));
  ok(allTwo && inner < outer, `${w}px Animation 1: every pick in the side slice is a PAIR of dots (${ids.length} pairs; within ${inner.toFixed(1)} < between ${outer.toFixed(1)})`);
  await page.click('[data-nw="cycle"] [data-nw-stage="4"]');
  const nNew = await page.$$eval('[data-nw="cycle"] svg.nw-slice circle[data-pick="new"]', cs => cs.length);
  ok(nNew === 2, `${w}px Animation 1: the hairpin in the shed is two dots in the slice (${nNew})`);
  await page.click('[data-nw="cycle"] [data-nw-stage="3"]');
  ok(await page.$$eval('[data-nw="cycle"] svg.nw-slice [data-part="needle-end"]', cs => cs.length) === 1, `${w}px Animation 1: the weft needle shows end-on in the slice while it is in the shed`);
  await page.click('[data-nw-latch]');
  await page.$eval('[data-nw="cycle"] [data-nw-scrub]', e => { e.value = '700'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const lf = await page.evaluate(() => window.__nw.cycleState);
  const msgShown = !(await page.$eval('[data-nw-cycle-msg]', e => e.hidden)) && /No pick/.test(await page.$eval('[data-nw-cycle-msg]', e => e.textContent));
  ok(lf.insertions >= 4 && lf.picks === 0 && msgShown, `${w}px Animation 1: latch needle off -> ${lf.insertions} insertions, ${lf.picks} picks, said in words`);
  await page.click('[data-nw-latch]');
  ok(await page.$eval('[data-nw-cycle-msg]', e => e.hidden), `${w}px Animation 1: latch needle back on clears the failure`);
  // THE LATCH NEEDLE AS ON THE MACHINE (Eva, Dec 8, from her loom video): it lies along the far edge with its
  // hook toward the reed and its stem toward the cloth; it reaches forward past the weft's path while the weft
  // needle comes in, catches, and knits by drawing BACK, before the beat-up
  const ln = async d => { await page.evaluate(d => window.__nw.cycle.seek((d / 360 + 2) / 6), d); return page.$eval('[data-nw="cycle"] svg.nw-top [data-part="latch-needle"]', g => { const t = g.getAttribute('transform'), m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(t), b = g.getBBox(); return { y: +m[2], rot: /rotate/.test(t), top: b.y, bottom: b.y + b.height }; }); };
  const n0 = await ln(20), n2 = await ln(115), n3 = await ln(190), n5 = await ln(229), n7 = await ln(300);
  const weftY = await page.evaluate(() => window.__nw.cycleLayout?.Ys ?? null);
  ok(!n0.rot && n0.bottom - n0.top > 100 && n0.top < 5, `${w}px Animation 1: the latch needle's hook points toward the reed, its stem toward the cloth (stem ${(n0.bottom - n0.top).toFixed(0)} below the hook, no turn)`);
  ok(n2.y < n0.y - 30 && (weftY == null || n2.y < weftY - 10) && n3.y > n2.y && n5.y > n3.y && Math.abs(n5.y - n0.y) < 0.6 && Math.abs(n7.y - n0.y) < 0.6, `${w}px Animation 1: the latch needle reaches forward past the weft (${n0.y.toFixed(0)} -> ${n2.y.toFixed(0)}), catches (${n3.y.toFixed(0)}) and is drawn back by the end of 5 Knit (${n5.y.toFixed(0)}), before 6 Beat-up`);
  ok(await page.evaluate(() => { const b = [...document.querySelectorAll('[data-nw="cycle"] [data-nw-stage]')].map(x => x.textContent); return b.findIndex(t => /Knit/.test(t)) < b.findIndex(t => /Beat-up/.test(t)); }), `${w}px Animation 1: the stages put Knit before Beat-up`);

  // ---- Animation 2 ----
  await center(page, '[data-nw="double"]'); await settle(page);
  await page.click('[data-nw="double"] [data-nw-stage="4"]');
  const m1 = await page.evaluate(() => {
    const el = document.querySelector('[data-nw="double"]');
    const sl = el.querySelector('svg.nw-slice'), fr = el.querySelector('svg.nw-front');
    return { w1: sl.querySelectorAll('[data-weft="1"]').length, w2: sl.querySelectorAll('[data-weft="2"]').length, u: fr.querySelectorAll('[data-end="u"]').length, l: fr.querySelectorAll('[data-end="l"]').length, todo: el.querySelectorAll('[data-todo]').length };
  });
  ok(m1.w1 > 6 && m1.w2 > 6 && m1.u === 12 && m1.l === 12 && m1.todo === 0, `${w}px Animation 2 mode 1: two wefts in the slice (${m1.w1}/${m1.w2} dots), two layers of ends in front (${m1.u}/${m1.l})`);
  await page.click('[data-nw-mode="2"]');
  for (const sg of [3, 6]) {
    await page.click(`[data-nw="double"] [data-nw-stage="${sg}"]`);
    const m2 = await page.evaluate(() => {
      const el = document.querySelector('[data-nw="double"]'), sl = el.querySelector('svg.nw-slice'), fr = el.querySelector('svg.nw-front');
      const picks = {}; for (const c of sl.querySelectorAll('[data-pick]')) { const k = c.dataset.pick; (picks[k] ||= { pl: c.dataset.plane, w: [] }).w.push(c.dataset.weft); }
      const seq = Object.keys(picks).map(Number).sort((a, b) => a - b).map(k => picks[k]);
      return { todo: el.querySelectorAll('[data-todo]').length, F: sl.querySelectorAll('[data-plane="F"]').length, B: sl.querySelectorAll('[data-plane="B"]').length,
        doubled: seq.every(p => p.w.filter(x => x === '1').length === 2 && p.w.filter(x => x === '2').length === 2), alt: seq.every((p, i) => !i || p.pl !== seq[i - 1].pl), nPicks: seq.length,
        kinds: ['A', 'B', 'C'].map(k => sl.querySelectorAll(`[data-kind="${k}"]`).length), ids: new Set([...sl.querySelectorAll('[data-warp]')].map(p => p.dataset.warp)).size,
        front: ['A', 'B', 'C'].map(k => fr.querySelectorAll(`[data-end="${k}"]`).length), shed: fr.querySelector('[data-shed]')?.dataset.shed,
        between: (() => { const yb = [1, 2].map(n => { const b = fr.querySelector(`[data-part="needle-${n}"]`).getBBox(); return b.y + b.height / 2; }); const lo = Math.min(...yb), hi = Math.max(...yb); const ys = [...fr.querySelectorAll('[data-end]')].map(e => { const b = e.getBBox(); return [b.y, b.y + b.height]; }); return { n: ys.filter(([t, u]) => u > lo - 2 && t < hi + 2).length, top: ys.filter(([, u]) => u < lo).length, bot: ys.filter(([t]) => t > hi).length }; })(),
        out: el.querySelector('[data-nw-double-out]').textContent, cap: el.querySelector('[data-nw-unconfirmed]')?.textContent || '', s: window.__nw.doubleState };
    });
    ok(m2.todo === 0 && m2.F > 2 && m2.B > 2 && m2.doubled && m2.alt && m2.nPicks >= 8, `${w}px Animation 2 mode 2: the slice draws doubled picks (two plum and two indigo dots each), face and back in turn (${m2.nPicks} picks, ${m2.F}/${m2.B} dots)`);
    ok(m2.ids === 6 && m2.kinds.every(n => n === 2), `${w}px Animation 2 mode 2: the slice follows the six-end repeat (face, back and binding ends, two each)`);
    ok(m2.front.every(n => n > 0) && m2.between.n === 0 && m2.between.top > 0 && m2.between.bot > 0 && /^(face|back)$/.test(m2.shed) && /forked/.test(m2.out) && /one shed/.test(m2.out) && /vendor cross-section; strand count per pick unconfirmed/.test(m2.cap), `${w}px Animation 2 mode 2: the front view is one ${m2.shed} shed with every end top or bottom (${m2.between.top} up, ${m2.between.bot} down, ${m2.between.n} between the blades), the readout says one shed, and the caption says it is reconstructed`);
  }
  {
    const sheds = await page.evaluate(() => { const nw = window.__nw, out = []; for (let c = 0; c < 4; c++) { nw.double.seek((100 / 360 + c) / 6); out.push(document.querySelector('[data-nw="double"] svg.nw-front [data-shed]')?.dataset.shed); } return out; });
    ok(sheds.every((x, i) => /^(face|back)$/.test(x) && (!i || x !== sheds[i - 1])), `${w}px Animation 2 mode 2: the sheds take turns cycle by cycle (${sheds.join(', ')})`);
  }
  for (const n of [3, 4, 5]) {
    await page.click(`[data-nw-mode="${n}"]`);
    const m = await page.evaluate(() => { const el = document.querySelector('[data-nw="double"]'); return { todo: el.querySelectorAll('[data-todo]').length, wefts: el.querySelectorAll('.nw-dw__grid svg [data-weft]').length, out: el.querySelector('[data-nw-double-out]').textContent }; });
    ok(m.todo === 3 && m.wefts === 0 && /TODO/.test(m.out), `${w}px Animation 2 mode ${n}: a TODO in all three views, no weft drawn, said in the readout`);
  }
  await page.click('[data-nw-mode="1"]');
  ok(await page.$$eval('[data-nw="double"] [data-todo]', t => t.length) === 0, `${w}px Animation 2: back to mode 1 redraws it`);

  // ---- Diagram A ----
  await center(page, '[data-nw="anatomy"]'); await settle(page);
  await page.focus('[data-nw="anatomy"] svg.nw-top'); await page.keyboard.press('ArrowRight');
  const a1 = await page.evaluate(() => window.__nw.anatomy.sel);
  ok(a1.kind === 'end' && a1.i === 5, `${w}px Diagram A: an arrow key picks the next end (${JSON.stringify(a1)})`);
  await page.keyboard.press('ArrowDown');
  const hi = await page.$$eval('[data-nw="anatomy"] svg.nw-slice circle[data-hi="1"]', cs => cs.length);
  const out = await page.$eval('[data-nw="anatomy"] [data-nw-out]', e => e.textContent);
  ok(hi === 2 && /two picks/i.test(out), `${w}px Diagram A: a picked pick lights its two dots in the slice (${hi})`);

  // ---- Diagram B ----
  await center(page, '[data-nw="machine"]'); await settle(page);
  const vb0 = await page.$eval('svg.nw-machine__svg', s => s.getAttribute('viewBox'));
  await page.click('[data-nw="machine"] [data-nw-stations] button[data-i="3"]'); await page.waitForTimeout(700);
  const vb1 = await page.$eval('svg.nw-machine__svg', s => s.getAttribute('viewBox')), card = await page.$eval('[data-nw-card]', e => e.textContent);
  ok(vb0 !== vb1 && /W4/.test(card) && /Heald/.test(card), `${w}px Diagram B: a station zooms (${vb0} -> ${vb1}) and opens its card`);
  await page.click('[data-nw="machine"] [data-nw-stations] button[data-i="-1"]'); await page.waitForTimeout(700);
  ok(await page.$eval('svg.nw-machine__svg', s => s.getAttribute('viewBox')) === vb0, `${w}px Diagram B: Whole machine comes back`);

  // ---- Animation 3 ----
  await center(page, '[data-nw="tension"]'); await settle(page);
  const sl0 = await page.$eval('[data-nw="tension"] svg.nw-slice', s => s.innerHTML);
  await page.$eval('[data-nw-warp]', e => { e.value = '100'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(sl0 !== await page.$eval('[data-nw="tension"] svg.nw-slice', s => s.innerHTML), `${w}px Animation 3: warp tension redraws the crimp`);
  await page.click('[data-nw-tmode="double"]');
  ok(!(await page.$eval('[data-nw-balance-wrap]', e => e.hidden)), `${w}px Animation 3: double mode shows the layer balance`);
  await page.$eval('[data-nw-balance]', e => { e.value = '80'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(/narrower/.test(await page.$eval('[data-nw-tension-out]', e => e.textContent)), `${w}px Animation 3: a weft-tension mismatch between layers is said`);
  ok(!(await page.$eval('[data-nw-xsec-wrap]', e => e.hidden)), `${w}px Animation 3: double mode shows the joined cross-section`);
  ok(/cups toward the upper/.test(await page.$eval('[data-nw-tension-out]', e => e.textContent)), `${w}px Animation 3: the joined layers cup toward the tighter one`);
  const xsD = await page.$$eval('svg.nw-xsec__svg path', ps => ps.map(p => [p.getAttribute('stroke'), p.getAttribute('stroke-dasharray')]));
  ok(xsD.some(([, d]) => d) && xsD.some(([c, d]) => !d && c !== null), `${w}px Animation 3: the cross-section tells the two layers apart by dash`);
  await page.click('[data-nw-tmode="single"]');
  ok(await page.$eval('[data-nw-xsec-wrap]', e => e.hidden), `${w}px Animation 3: single mode hides the cross-section`);
  await page.$eval('[data-nw-weft]', e => { e.value = '5'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await page.$$eval('[data-nw="tension"] svg.nw-top [data-loop]', l => l.length) > 2 && /loopy/.test(await page.$eval('[data-nw-tension-out]', e => e.textContent)), `${w}px Animation 3: a slack weft draws and names loopy edges`);
  await page.$eval('[data-nw-weft]', e => { e.value = '95'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await page.$$eval('[data-nw="tension"] svg.nw-top [data-loop]', l => l.length) === 0 && /pulls the edges in/.test(await page.$eval('[data-nw-tension-out]', e => e.textContent)), `${w}px Animation 3: a tight weft names edges pulled in`);
  await page.$eval('[data-nw-weft]', e => { e.value = '50'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await page.$$eval('.nw-typ', t => t.length) >= 8 && /not taken from the sources/.test(await page.$eval('#sources', e => e.textContent)), `${w}px typical-practice claims are marked and the marker is explained`);

  // ---- §07 Animation 4: one plane or two ----
  await center(page, '[data-nw="planes"]'); await settle(page);
  const planes = async () => page.evaluate(() => {
    const el = document.querySelector('[data-nw="planes"]'), sl = el.querySelector('svg.nw-planes__slice');
    const zs = p => [...sl.querySelectorAll(`[data-plane="${p}"]`)].map(c => +c.getAttribute('cy'));
    return { S: zs('S'), F: zs('F'), B: zs('B'), bind: sl.querySelectorAll('[data-kind="C"]').length, out: el.querySelector('[data-nw-planes-out]').textContent,
      stretch: +el.querySelector('[data-gauge="stretch"]').dataset.k, crisp: +el.querySelector('[data-gauge="surface definition"]').dataset.k, fuzz: el.querySelectorAll('[data-fuzz]').length };
  });
  await page.$eval('[data-nw="planes"] [data-nw-scrub]', e => { e.value = '1000'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const sw = await planes();
  ok(sw.S.length > 6 && new Set(sw.S).size === 1 && sw.F.length === 0 && sw.bind === 0, `${w}px Animation 4 single weft: every pick in ONE plane (${sw.S.length} dots at one height), no binding warp`);
  await page.click('[data-nw-plane="dw"]');
  const dw = await planes();
  const meanF = dw.F.reduce((a, c) => a + c, 0) / dw.F.length, meanB = dw.B.reduce((a, c) => a + c, 0) / dw.B.length;
  ok(dw.F.length > 6 && dw.B.length > 6 && meanF < meanB && dw.bind === 2 && dw.F.length + dw.B.length > sw.S.length * 1.6, `${w}px Animation 4 double weft: face picks above back picks (${dw.F.length}/${dw.B.length} dots), binding ends, about twice the weft per length`);
  ok(dw.stretch < sw.stretch && dw.crisp > sw.crisp && dw.fuzz < sw.fuzz, `${w}px Animation 4: double weft reads less stretch, a crisper and less fuzzy face (${sw.stretch.toFixed(2)} -> ${dw.stretch.toFixed(2)}, ${sw.crisp.toFixed(2)} -> ${dw.crisp.toFixed(2)})`);
  await page.$eval('[data-nw-pdens]', e => { e.value = '5'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const dwHi = await planes();
  ok(dwHi.stretch < dw.stretch && dwHi.F.length > dw.F.length, `${w}px Animation 4: higher density packs more picks and stretches less`);
  await page.$eval('[data-nw-pdens]', e => { e.value = '3'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('[data-nw-loop]');
  const lp = await page.evaluate(() => { const sl = document.querySelector('.nw-planes__slice'); const f = [...sl.querySelectorAll('[data-plane="F"]')].map(c => +c.getAttribute('cy')); const b2 = [...sl.querySelectorAll('[data-plane="B"][data-weft="1"]')].map(c => +c.getAttribute('cy')); return { fMin: Math.min(...f), bSpread: Math.max(...b2) - Math.min(...b2), out: document.querySelector('[data-nw-planes-out]').textContent }; });
  ok(lp.fMin < Math.min(...dw.F) - 20 && lp.bSpread < 0.01 && /Woven loop:/.test(lp.out), `${w}px Animation 4: a woven loop lifts the face layer while the back keeps weaving flat`);
  await page.click('[data-nw-plane="sw"]');
  const lps = await planes();
  ok(/not with single weft/.test(lps.out) && new Set(lps.S).size === 1, `${w}px Animation 4: a loop asked of single weft is refused in words, and nothing lifts`);
  await page.click('[data-nw-loop]');

  // ---- §08 Diagram D: yarn systems and capacity ----
  await center(page, '[data-nw="yarns"]'); await settle(page);
  for (const k of ['ground', 'face', 'recessed', 'figure', 'border', 'weft']) {
    await page.click(`[data-nw-sys="${k}"]`);
    const y = await page.evaluate(k2 => ({ hi: [...document.querySelectorAll(`.nw-yarns__svg [data-sys-end="${k2}"]`)].filter(e => e.getAttribute('stroke') === 'var(--ink)' || +e.getAttribute('opacity') === 1).length, out: document.querySelector('[data-nw-yarns-out]').textContent }), k);
    ok(y.hi > 0 && y.out.length > 60, `${w}px Diagram D: ${k} highlights its ends and explains itself`);
  }
  const g0 = await page.evaluate(() => window.__nw.yarnsState);
  await page.click('[data-nw-addloops]');
  const g1 = await page.evaluate(() => window.__nw.yarnsState);
  ok(g1.loops && g1.ground < g0.ground && g1.total <= g1.capacity && g0.total <= g0.capacity && /needle capacity is fixed/.test(await page.$eval('[data-nw-yarns-out]', e => e.textContent)), `${w}px Diagram D: adding loops takes ${g0.ground - g1.ground} ends from the ground and stays within capacity (${g1.total}/${g1.capacity})`);
  await page.click('[data-nw-addloops]');

  // ---- §09 Diagram E: the pick grid ----
  await center(page, '[data-nw="grid"]'); await settle(page);
  const grid = async v => { await page.$eval('[data-nw-gppcm]', (e, v2) => { e.value = String(v2); e.dispatchEvent(new Event('input', { bubbles: true })); }, v); return page.evaluate(() => ({ ...window.__nw.gridState, out: document.querySelector('[data-nw-grid-out]').textContent })); };
  const lo = await grid(12), hi2 = await grid(36);
  ok(hi2.cellLen < lo.cellLen && Math.abs(hi2.cellWid - lo.cellWid) < 1e-9 && hi2.cellsN > lo.cellsN, `${w}px Diagram E: more picks/cm, shorter cells (${lo.cellLen.toFixed(2)} -> ${hi2.cellLen.toFixed(2)} mm), same width, more cells`);
  ok(/less stretch/.test(hi2.out) && /more stretch/.test(lo.out) && hi2.figure > 0, `${w}px Diagram E: the readout says denser stretches less; the pill is woven in whole cells (${hi2.figure})`);
  await page.click('[data-nw-zones]');
  const z2 = await page.evaluate(() => ({ ...window.__nw.gridState, out: document.querySelector('[data-nw-grid-out]').textContent }));
  ok(z2.zones && /Two zones/.test(z2.out), `${w}px Diagram E: two density zones are drawn and said`);
  await page.click('[data-nw-zones]');
  await page.click('[data-nw-gk="4"]');
  ok(/elastic changed with it/.test(await page.$eval('[data-nw-grid-out]', e => e.textContent)), `${w}px Diagram E: a different cell says the elastic has to change with it`);
  await page.click('[data-nw-gk="3"]');

  // ---- §10c Animation 6 and §10d Diagram F ----
  await center(page, '[data-nw="relief"]'); await settle(page);
  const rel = async (wt, dn, t) => { await page.$eval('[data-nw-rwt]', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, wt); await page.$eval('[data-nw-rdn]', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, dn); await page.$eval('[data-nw="relief"] [data-nw-scrub]', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, t); return page.evaluate(() => ({ ...window.__nw.reliefState, out: document.querySelector('[data-nw-relief-out]').textContent })); };
  const onLoom = await rel(55, 45, 0), lowT = await rel(20, 45, 1000), highT = await rel(90, 45, 1000), packed = await rel(55, 95, 1000), loose = await rel(55, 10, 1000);
  ok(onLoom.h < 1 && lowT.h > 5, `${w}px Animation 6: flat on the loom (${onLoom.h.toFixed(1)}), a pill once relaxed (${lowT.h.toFixed(1)})`);
  ok(highT.h > lowT.h && /more weft tension/.test(highT.out), `${w}px Animation 6: more weft tension, a taller pill (${lowT.h.toFixed(1)} -> ${highT.h.toFixed(1)})`);
  ok(packed.h < highT.h * 0.6 && /Packed too tight/.test(packed.out) && /patchy/.test(loose.out), `${w}px Animation 6: packed tight flattens the pill; loose reads patchy`);
  await rel(55, 45, 1000);
  await center(page, '[data-nw="taper"]'); await settle(page);
  const tp = async (tw, tl) => { await page.$eval('[data-nw-tw]', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, tw); await page.$eval('[data-nw-tl]', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, tl); return page.evaluate(() => ({ ...window.__nw.taperState, out: document.querySelector('[data-nw-taper-out]').textContent, rf: document.querySelectorAll('.nw-taper__svg [data-ruffle]').length })); };
  const t1 = await tp(2, 12), t2 = await tp(7, 12), t3 = await tp(2, 2);
  ok(!t1.ruffle && t2.ruffle && t2.rf === 1 && /edges ruffle/.test(t2.out) && /1&ndash;2 mm|1–2 mm/.test(t3.out), `${w}px Diagram F: a small taper is clean, a big one ruffles, a 2 mm one is called abrupt`);
  ok(t1.distorted === 0, `${w}px Diagram F: with the taper finished first, no pill is distorted`);
  await page.click('[data-nw-tbefore]');
  const t4 = await tp(2, 30);
  ok(t4.distorted > 0 && /pulls a pill out of shape/.test(t4.out), `${w}px Diagram F: a pill inside the taper is drawn distorted and said (${t4.distorted})`);
  await page.click('[data-nw-tbefore]');

  // ---- calculator ----
  await center(page, '[data-nw="calc"]'); await settle(page);
  const c1 = await page.evaluate(() => window.__nw.calc);
  ok(Math.abs(c1.perTape - c1.V * 60 * 2 / (c1.D * 100)) < 1e-9 && Math.abs(c1.perTape - 60) < 1e-9, `${w}px calculator: ${c1.V} rpm at ${c1.D} picks/cm = ${c1.perTape} m/h per tape`);
  await page.click('[data-nw-levels="2"]');
  const c2 = await page.evaluate(() => window.__nw.calc);
  ok(Math.abs(c2.perSpace - 2 * c2.perTape) < 1e-9, `${w}px calculator: two levels doubles the output per space (${c2.perSpace})`);

  // ---- glossary ----
  const g = await page.evaluate(() => window.__nw.glossary);
  ok(g && g.terms >= 40 && g.wrapped >= 40, `${w}px glossary: ${g && g.terms} terms, ${g && g.wrapped} mentions wrapped`);
  await center(page, '#cycle .km-term');
  if (phone) await page.tap('#cycle .km-term'); else await page.hover('#cycle .km-term');
  await page.waitForTimeout(200);
  const tipOn = await page.$eval('#km-tip', e => !e.hidden && e.textContent.length > 10);
  await page.keyboard.press('Escape');
  ok(tipOn && await page.$eval('#km-tip', e => e.hidden), `${w}px glossary: a definition opens, Escape closes it`);

  // ---- section 04: the four tapes ----
  const sys = await page.$$eval('[data-nw="systems"] svg[data-sys]', svgs => svgs.map(v => ({
    kind: v.dataset.sys, words: [...v.querySelectorAll('text')].map(t => t.textContent).join(' '),
    links: v.querySelectorAll('[data-link], [data-link-left]').length, binder: v.querySelectorAll('[stroke="var(--color-mint)"]').length,
    turnsR: v.querySelectorAll('[data-turn-right]').length, warp: v.querySelectorAll('[data-end][stroke="var(--petrol-bright)"]').length })));
  const S4 = Object.fromEntries(sys.map(x => [x.kind, x]));
  ok(sys.length === 4 && sys.every(x => /LEFT/.test(x.words) && /RIGHT/.test(x.words)), `${w}px section 04: four tapes, each names its LEFT and RIGHT edge`);
  ok(/LEFT woven RIGHT knitted/.test(S4.self?.words) && S4.self.links > 0 && /LEFT woven RIGHT knitted/.test(S4.binder?.words) && S4.binder.binder > 0 && /LEFT knitted RIGHT knitted/.test(S4.both?.words) && S4.both.links > S4.self.links, `${w}px section 04: the needle-loom tapes carry their chains (self, binder, both sides)`);
  ok(/LEFT woven RIGHT woven/.test(S4.shuttle?.words) && S4.shuttle.links === 0 && S4.shuttle.binder === 0 && S4.shuttle.turnsR > 0, `${w}px section 04: the shuttle-loom tape is woven at both edges and knits nothing`);
  ok(sys.every(x => x.warp >= 5) && /different machine/i.test(await page.$eval('.nw-sys--other', e => e.textContent)), `${w}px section 04: warp drawn petrol; the shuttle card says it is a different machine`);
  ok(await page.$$eval('[data-nw-key] li', l => l.length) === 4, `${w}px colour key under Diagram A: warp, weft 1, weft 2, binder`);

  // ---- viewing tools: speed and step, zoom, names ----
  for (const [n, sel] of Object.entries(PLAYERS)) {
    const sp = await page.evaluate(([n, sel]) => {
      const el = document.querySelector(sel), p = window.__nw[n], base = p.baseDuration;
      const btn = r => el.querySelector(`[data-nw-speed="${r}"]`);
      if (!btn(0.25) || !el.querySelector('[data-nw-step="1"]')) return { missing: true };
      btn(0.25).click(); const q = p.duration; btn(1).click(); const one = p.duration;
      p.seek(0.3); el.querySelector('[data-nw-step="1"]').click(); const t1 = p.t, playing = p.playing;
      el.querySelector('[data-nw-step="-1"]').click(); const t2 = p.t;
      return { q, one, base, dt: t1 - 0.3, back: t2, playing };
    }, [n, sel]);
    ok(!sp.missing && Math.abs(sp.q - 4 * sp.base) < 1e-9 && Math.abs(sp.one - sp.base) < 1e-9, `${w}px ${n}: speed buttons slow the animation (1/4x = ${sp.q && sp.q.toFixed(1)} s against ${sp.base} s)`);
    ok(!sp.missing && Math.abs(sp.dt - 1 / (12 * sp.base)) < 1e-9 && Math.abs(sp.back - 0.3) < 1e-9 && !sp.playing, `${w}px ${n}: step moves one twelfth of a second and back, and holds the frame`);
  }
  await center(page, '[data-nw="cycle"]'); await settle(page);
  const zvb = () => page.$eval('[data-nw="cycle"] svg.nw-top', s => s.getAttribute('viewBox'));
  const zv0 = await zvb();
  await page.click('[data-nw="cycle"] [data-nw-zoom="in"]'); await page.click('[data-nw="cycle"] [data-nw-zoom="in"]');
  const zv1 = await zvb(), zw0 = +zv0.split(' ')[2], zw1 = +zv1.split(' ')[2];
  ok(zw1 < zw0 * 0.45 && zw1 > zw0 * 0.35, `${w}px zoom: Zoom + twice crops Animation 1 to ${(zw0 / zw1).toFixed(2)}x (${zv1})`);
  await page.evaluate(() => window.__nw.cycle.redraw());
  ok(await zvb() === zv1, `${w}px zoom: the crop holds while the drawing redraws`);
  if (!phone) {
    const box = await page.$eval('[data-nw="cycle"] svg.nw-top', s => { s.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = s.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 80, box.y + 30, { steps: 5 }); await page.mouse.up();
    const zv2 = await zvb();
    ok(+zv2.split(' ')[0] < +zv1.split(' ')[0], `${w}px zoom: a drag moves the zoomed drawing (${zv1} -> ${zv2})`);
  }
  await page.click('[data-nw="cycle"] [data-nw-zoom="fit"]');
  ok(await zvb() === zv0, `${w}px zoom: Fit gives back the drawing's own viewBox exactly`);
  await center(page, '[data-nw="cycle"] svg.nw-slice');
  const zsl = await page.$eval('[data-nw="cycle"] svg.nw-slice', s => { const r = s.getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height * 0.5, vb: s.getAttribute('viewBox') }; });
  await page.mouse.dblclick(zsl.x, zsl.y);
  const zsl2 = await page.$eval('[data-nw="cycle"] svg.nw-slice', s => s.getAttribute('viewBox'));
  ok(+zsl2.split(' ')[2] < +zsl.vb.split(' ')[2] * 0.6, `${w}px zoom: double-click zooms in where it points (${zsl.vb} -> ${zsl2})`);
  await page.click('[data-nw="cycle"] [data-nw-zoom="fit"]');
  // Diagram B sets its own viewBox per station: the zoom crops on top of it, Fit returns to it
  await center(page, '[data-nw="machine"]');
  await page.click('[data-nw="machine"] .km-chip[data-i="2"]'); await page.waitForTimeout(900);
  const zmv = await page.evaluate(() => window.__nw.machineApi.viewBox);
  await page.click('[data-nw="machine"] [data-nw-zoom="in"]'); const zmv2 = await page.evaluate(() => window.__nw.machineApi.viewBox);
  await page.click('[data-nw="machine"] [data-nw-zoom="fit"]'); const zmv3 = await page.evaluate(() => window.__nw.machineApi.viewBox);
  ok(zmv2 !== zmv && zmv3 === zmv, `${w}px zoom: on Diagram B the zoom crops the station view and Fit returns to it`);
  await page.click('[data-nw="machine"] .km-chip--all');
  // names: whatever is under the pointer
  await center(page, '[data-nw="anatomy"]'); await settle(page);
  const znm = await page.evaluate(() => {
    const out = {};
    const at = el => { const r = el.getBoundingClientRect(); return window.__nw.nameAt(r.x + r.width / 2, r.y + r.height / 2); };
    const end = document.querySelector('[data-nw="anatomy"] [data-hit-end="3"]'); out.end = end && at(end);
    const dot = document.querySelector('[data-nw="anatomy"] [data-weft="1"]'); out.dot = dot && at(dot);
    // a chain link is a U: probe a point ON its path, not the middle of its box
    const svgT = document.querySelector('[data-nw="cycle"] svg.nw-top'); svgT.scrollIntoView({ block: 'center', behavior: 'instant' });
    const sr = svgT.getBoundingClientRect();
    for (const lk of document.querySelectorAll('[data-nw="cycle"] path[data-link]')) {
      const q = lk.getPointAtLength(lk.getTotalLength() * 0.3), pt = new DOMPoint(q.x, q.y).matrixTransform(lk.getScreenCTM());
      if (pt.x < sr.left + 4 || pt.x > sr.right - 4 || pt.y < sr.top + 4 || pt.y > sr.bottom - 4 || pt.y > innerHeight || pt.y < 0) continue;   // a link clipped off the drawing is not under any pointer
      out.link = window.__nw.nameAt(pt.x, pt.y); break;
    }
    return out;
  });
  ok(/^Warp end 4$/.test(znm.end) && /Weft 1 pick/.test(znm.dot) && /Knitted-edge loop|New loop/.test(znm.link), `${w}px names: a warp end, a pick end-on and a chain link name themselves (${JSON.stringify(znm)})`);
  if (!phone) {
    const ze3 = await page.$eval('[data-nw="anatomy"] [data-hit-end="3"]', el => { el.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(ze3.x, ze3.y); await page.waitForTimeout(120);
    ok(await page.$eval('.nw-tip', t => !t.hidden && /Warp end 4/.test(t.textContent)), `${w}px names: pointing shows the name in a tip`);
    await page.mouse.move(2, 2);
  }

  // ---- colour ----
  const col = await page.evaluate(() => {
    const out = { plumSolid: 0, mintSolid: 0, w2filled: 0, w1hollow: 0, hex: 0, badText: [], unnamed: [] };
    const okText = ['var(--ink)', 'var(--color-ink-2)', 'var(--ink-dim)', 'var(--petrol-bright)', 'var(--black)'];
    for (const svg of document.querySelectorAll('[data-nw] svg:not(.nw3d__labels)')) {
      if (/#[0-9a-f]{3,6}\b/i.test(svg.innerHTML)) out.hex++;
      for (const p of svg.querySelectorAll('[stroke="var(--color-indigo)"]')) if (!p.getAttribute('stroke-dasharray')) out.plumSolid++;
      for (const p of svg.querySelectorAll('[stroke="var(--color-mint)"]')) if (!p.getAttribute('stroke-dasharray')) out.mintSolid++;
      for (const c of svg.querySelectorAll('[data-weft="2"]')) if (c.getAttribute('fill') !== 'var(--black)' || !c.getAttribute('stroke-dasharray')) out.w2filled++;
      for (const c of svg.querySelectorAll('[data-weft="1"]')) if (c.getAttribute('fill') !== 'var(--color-plum)') out.w1hollow++;
      for (const t of svg.querySelectorAll('text')) if (!okText.includes(t.getAttribute('fill'))) out.badText.push(t.getAttribute('fill'));
    }
    // every figure that draws weft 2 names it in words, in the figure or its caption
    for (const fig of document.querySelectorAll('[data-nw]')) {
      const has = fig.querySelector('[data-weft="2"], [stroke="var(--color-indigo)"]');
      if (has && !/weft 2|indigo, dashed|dashed/i.test(fig.textContent)) out.unnamed.push(fig.dataset.nw);
    }
    return out;
  });
  ok(col.plumSolid === 0 && col.w2filled === 0 && col.w1hollow === 0, `${w}px colour: every indigo (weft 2) stroke is dashed, every weft-2 dot hollow and dashed (${JSON.stringify(col)})`);
  ok(col.mintSolid === 0, `${w}px colour: every mint (binder) stroke is dotted`);
  ok(col.unnamed.length === 0, `${w}px colour: every figure drawing weft 2 names it in words (${col.unnamed.join(', ') || 'all named'})`);
  ok(col.hex === 0 && col.badText.length === 0, `${w}px colour: no hex in drawings, SVG text only ink / ink-2 / dim / petrol (${[...new Set(col.badText)].join(', ')})`);
  ok(errs.length === 0, `${w}px no page errors (${errs.join(' | ')})`);
  await page.close();
}

// reduced motion
{
  const { page, errs } = await open(1280, 900, { reducedMotion: 'reduce' });
  for (const [n, sel] of Object.entries(PLAYERS)) {
    await center(page, sel); await settle(page);
    const s = await st(page, n);
    ok(!s.playing && s.frames >= 1, `reduced motion: ${n} shows a still frame and does not play`);
  }
  await center(page, '[data-nw="cycle"]');
  await page.click('[data-nw="cycle"] [data-nw-play]'); await page.waitForTimeout(400);
  ok((await st(page, 'cycle')).playing, 'reduced motion: a Play press still plays');
  ok(errs.length === 0, `reduced motion: no page errors (${errs.join(' | ')})`);
  await page.close();
}

// ---- the 3D views (software WebGL). The passes above run in this Chromium's default, where the
// figures may or may not get WebGL; here it is forced on, as a visitor's browser would have it.
{
  const b3 = await chromium.launch({ executablePath: findChromium(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const page = await b3.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(url); await page.waitForTimeout(600);
    await page.evaluate(() => window.__nw.ready3d);
    const shown = await page.$$eval('.nw3d', els => els.map(e => !e.hidden && e.getBoundingClientRect().height > 100));
    ok(await page.evaluate(() => window.__nw.has3d) && shown.length === 3 && shown.every(Boolean), `${w}px 3D: all three views load and show (${shown.join(', ')})`);
    ok(await page.$$eval('[data-nw="cycle"] svg.nw-top, [data-nw="planes"] svg.nw-planes__slice', s => s.every(x => x.innerHTML.length > 100)), `${w}px 3D: the 2D drawings stay beside it`);
    // every 3D view has its own Pause / Play on its bar, and it drives the same player as the figure's Play
    const pp = await page.evaluate(async () => {
      const out = [];
      for (const [fig, name] of [['cycle', 'cycle'], ['double', 'double'], ['planes', 'planes']]) {
        const el = document.querySelector(`[data-nw="${fig}"]`), b = el.querySelector('.nw3d__bar [data-nw-play3d]'), main = el.querySelector('.km-controls [data-nw-play], [data-nw-play]'), p = window.__nw[name];
        if (!b || !p) { out.push({ fig, ok: false }); continue; }
        const t0 = p.t, was = p.playing, up = p.userPaused;
        if (!p.playing) main.click();
        await new Promise(r => setTimeout(r, 30));
        const playing = p.playing, label1 = b.textContent;
        b.click(); await new Promise(r => setTimeout(r, 30));
        const paused = !p.playing, label2 = b.textContent;
        b.click(); await new Promise(r => setTimeout(r, 30));
        const again = p.playing; if (!was) { main.click(); p.userPaused = up; } p.seek(t0);
        out.push({ fig, ok: playing && label1 === 'Pause' && paused && label2 === 'Play' && again });
      }
      return out;
    });
    ok(pp.length === 3 && pp.every(r => r.ok), `${w}px 3D: each 3D view has its own Pause / Play on its bar, driving the same animation (${pp.map(r => `${r.fig} ${r.ok}`).join(', ')})`);
    const lit = sel => page.$eval(sel, c => { const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const g = t.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, t.width, t.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 120) n++; return n / (d.length / 16); });
    await center(page, '[data-nw="cycle"] .nw3d'); await settle(page);
    const stage = async n => { await page.click(`[data-nw="cycle"] [data-nw-stage="${n}"]`); await page.waitForTimeout(150); return page.evaluate(() => window.__nw.loom3d); };
    const s2 = await stage(2), s3 = await stage(4), s5 = await stage(5);
    ok(await lit('[data-nw3d-view="loom"] canvas') > 0.05, `${w}px 3D loom: the canvas is drawn`);
    ok(s2.needleIn && !s2.caught && s3.caught && s5.hookZ > 0 && s2.meshes > 20, `${w}px 3D loom: follows the cycle (stage 2 needle in the shed, stage 4 the latch needle has the tip)`);
    const c0 = await page.evaluate(() => window.__nw.loom3d.cam);
    await page.click('[data-nw="cycle"] [data-nw3d-stop="latch"]'); await page.waitForTimeout(200);
    const c1 = await page.evaluate(() => window.__nw.loom3d);
    ok(c1.stop === 'latch' && Math.hypot(c1.cam[0] - c0[0], c1.cam[1] - c0[1], c1.cam[2] - c0[2]) > 5, `${w}px 3D loom: a camera stop flies to its part (latch needle)`);
    if (!phone(w)) {
      await page.$eval('[data-nw3d-view="loom"] canvas', c => c.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(100);
      const box = await page.$eval('[data-nw3d-view="loom"] canvas', c => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 120, box.y + 30, { steps: 6 }); await page.mouse.up();
      const c2 = await page.evaluate(() => window.__nw.loom3d);
      ok(Math.hypot(c2.cam[0] - c1.cam[0], c2.cam[2] - c1.cam[2]) > 1, `${w}px 3D loom: a drag turns the view`);
      await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, -400); await page.waitForTimeout(200);
      const c3 = await page.evaluate(() => window.__nw.loom3d);
      ok(c3.dist < c2.dist * 0.95, `${w}px 3D loom: the wheel zooms in (${c2.dist.toFixed(1)} -> ${c3.dist.toFixed(1)})`);
    }
    await page.click('[data-nw="cycle"] [data-nw3d-reset]'); await page.waitForTimeout(200);
    ok((await page.evaluate(() => window.__nw.loom3d)).stop === 'whole', `${w}px 3D loom: Reset returns to the whole loom`);
    await center(page, '[data-nw="planes"] .nw3d'); await settle(page);
    const bsw = await page.evaluate(() => window.__nw.band3d);
    await page.click('[data-nw-plane="dw"]'); const bdw = await page.evaluate(() => window.__nw.band3d);
    await page.click('[data-nw-loop]'); const blp = await page.evaluate(() => window.__nw.band3d);
    ok(bsw.mode === 'sw' && bsw.binders === 0 && bdw.mode === 'dw' && bdw.binders === 4 && bdw.picks > bsw.picks && blp.loop && !bdw.loop, `${w}px 3D band: follows the controls (single: no binding warp; double: four binding ends, more picks; the loop)`);
    ok(await lit('[data-nw3d-view="band"] canvas') > 0.03, `${w}px 3D band: the canvas is drawn`);
    // NO YARN PASSES THROUGH ANOTHER: the smallest tube-to-tube gap (and yarn to the weft needle) over
    // a cycle every 6 degrees, latch on and off, and the band over every setting. The fine sweep is
    // tools/narrow-webbing-proto/clearance.mjs (every degree, two cycles).
    if (!phone(w)) {
      const cl = await page.evaluate(() => {
        const nw = window.__nw, r = { loom: Infinity, at: null, band: Infinity, bat: null, n: 0 };
        for (const latch of [true, false]) {
          if (!latch) document.querySelector('[data-nw-latch]').click();
          for (let deg = 0; deg < 360; deg += 6) { nw.cycle.seek((deg / 360 + 2) / 6); const c = nw.loomClearance(); r.n++; if (c.min < r.loom) { r.loom = c.min; r.at = [latch, deg, c.worst]; } }
          if (!latch) document.querySelector('[data-nw-latch]').click();
        }
        const dens = document.querySelector('[data-nw-pdens]');
        for (const mode of ['sw', 'dw']) for (const loop of [false, true]) for (let lv = 1; lv <= 5; lv++) {
          document.querySelector(`[data-nw-plane="${mode}"]`).click();
          const lb = document.querySelector('[data-nw-loop]'); if ((lb.getAttribute('aria-pressed') === 'true') !== loop) lb.click();
          dens.value = String(lv); dens.dispatchEvent(new Event('input'));
          for (const t of [0.5, 1]) { nw.planes.seek(t); const c = nw.bandClearance(); r.n++; if (c.min < r.band) { r.band = c.min; r.bat = [mode, loop, lv, t, c.worst]; } }
        }
        document.querySelector('[data-nw-plane="sw"]').click(); const lb = document.querySelector('[data-nw-loop]'); if (lb.getAttribute('aria-pressed') === 'true') lb.click();
        dens.value = '3'; dens.dispatchEvent(new Event('input'));
        return r;
      });
      // THE LOOP SITS IN THE HOOK: at rest the last loop, after the knit the new one, crosses the middle of
      // the hook's throat (within a few hundredths), and at the catch the old loop is behind the open latch
      const hk = await page.evaluate(() => { const nw = window.__nw, at = d => { nw.cycle.seek((d / 360 + 2) / 6); return nw.loomThroat(); }; return { rest: at(10), knit: at(240), end: at(330), catch: at(170) }; });
      ok(hk.rest.d < 0.06 && /link:/.test(hk.rest.id) && hk.knit.d < 0.06 && /hp:loop/.test(hk.knit.id) && hk.end.d < 0.06 && hk.catch.heldZ > hk.catch.latchEnd + 0.1,
        `${w}px 3D loom: the loop sits in the latch needle's hook (at rest ${hk.rest.d} from the throat's middle, after the knit ${hk.knit.d}) and the old loop waits behind the open latch at the catch (${hk.catch.heldZ} along the needle, latch ends at ${hk.catch.latchEnd})`);
      const on = await page.evaluate(() => { const nw = window.__nw, out = []; for (let d = 0; d < 360; d += 5) { nw.cycle.seek((d / 360 + 2) / 6); out.push({ d, ...nw.loomOnNeedle() }); } return out; });
      const far = on.reduce((m, r) => (r.gap > m.gap ? r : m), on[0]);
      ok(far.gap < 0.1, `${w}px 3D loom: a loop is on the latch needle the whole cycle, in the hook or on the stem just behind the latch (largest gap from the steel ${far.gap} at ${far.d}°, every 5°)`);
      ok(cl.loom >= 0, `${w}px 3D loom: no yarn passes through another, through the weft needle or through the latch needle (smallest gap ${cl.loom} over a cycle, latch on and off${cl.loom < 0 ? ': ' + JSON.stringify(cl.at) : ''})`);
      ok(cl.band >= 0, `${w}px 3D band: no yarn passes through another at any setting (smallest gap ${cl.band}${cl.band < 0 ? ': ' + JSON.stringify(cl.bat) : ''})`);
    }
    // ANIMATION 2 IN 3D: the double-weft loom follows its own player, mode 1 (two tapes, both needles
    // together, two chains) and mode 2 (both blades every cycle, binding warps, one chain of doubled loops)
    {
      const d = await page.evaluate(() => {
        const nw = window.__nw, el = document.querySelector('[data-nw="double"]'), out = {};
        const mode = m => el.querySelector(`[data-nw-mode="${m}"]`).click();
        mode(2);
        nw.double.seek((100 / 360 + 2) / 6); out.even = nw.double3d;
        nw.double.seek((100 / 360 + 3) / 6); out.odd = nw.double3d;
        out.parts2 = [...new Set(nw.doubleView.pickables().filter(m => m.visible).map(m => m.userData.id))];
        mode(1); nw.double.seek((100 / 360 + 2) / 6); out.one = nw.double3d;
        out.parts1 = [...new Set(nw.doubleView.pickables().filter(m => m.visible).map(m => m.userData.id))];
        mode(3); out.todo = el.querySelector('.nw3d__view').hidden && !el.querySelector('[data-nw3d-todo]').hidden;
        mode(1); out.back = !el.querySelector('.nw3d__view').hidden;
        return out;
      });
      ok(d.even.mode === 'dw2' && d.even.active.join() === 'U,L' && d.odd.active.join() === 'U,L' && d.even.binders === 8 && d.even.fork && d.even.chains === 1, `${w}px 3D double, mode 2: ONE forked needle (its bridge a solid), both blades in one shed every cycle, binding ends (${d.even.binders}), one chain (${d.even.active} / ${d.odd.active})`);
      ok(d.one.mode === 'dw1' && d.one.active.join() === 'U,L' && d.one.fork && d.parts1.includes('latch:0') && d.parts1.includes('latch:1'), `${w}px 3D double, mode 1: both needles insert together, two latch needles`);
      ok(['needle:U', 'needle:L', 'latch', 'reed', 'guide:U', 'guide:L'].every(p => d.parts2.includes(p)) && d.parts2.some(p => /^bind:|^C\d:|:C\d/.test(p)) && d.parts2.some(p => p.startsWith('U:link:')) && d.parts2.some(p => p.startsWith('L:link:')), `${w}px 3D double, mode 2: needles, binding ends, and both blades' loops in one chain are all named parts (${d.parts2.filter(p => /C\d|bind/.test(p)).slice(0, 2)})`);
      ok(d.todo && d.back, `${w}px 3D double: modes 3-5 hide the view and say so; mode 1 brings it back`);
    }
    if (!phone(w)) {
      const dc = await page.evaluate(() => {
        const nw = window.__nw, el = document.querySelector('[data-nw="double"]'), r = { min: Infinity, at: null };
        for (const m of [1, 2]) { el.querySelector(`[data-nw-mode="${m}"]`).click(); for (let deg = 0; deg < 720; deg += 8) { nw.double.seek((deg / 360 + 2) / 6); const c = nw.doubleClearance(); if (c.min < r.min) { r.min = c.min; r.at = [m, deg, c.worst]; } } }
        el.querySelector('[data-nw-mode="1"]').click();
        return r;
      });
      ok(dc.min >= 0, `${w}px 3D double: no yarn passes through another or through a needle, modes 1 and 2 over two cycles (smallest gap ${dc.min}${dc.min < 0 ? ': ' + JSON.stringify(dc.at) : ''})`);
      // mode 2's one chain: every doubled loop locks into its neighbour
      const dl = await page.evaluate(() => { const nw = window.__nw, el = document.querySelector('[data-nw="double"]'); el.querySelector('[data-nw-mode="2"]').click(); const out = []; for (let d = 0; d < 720; d += 60) { nw.double.seek((d / 360 + 2) / 6); out.push(nw.doubleLock()); } el.querySelector('[data-nw-mode="1"]').click(); return out; });
      ok(dl.every(r => r && r.next.length >= 3 && r.next.every(x => x === 2) && r.skip.every(x => x === 0)), `${w}px 3D double, mode 2: the one chain of doubled loops locks (each loop's two legs through the one before, none two apart)`);
      // the woven loop: at each foot a binding warp crosses over the face picks again
      const ft = await page.evaluate(() => {
        const nw = window.__nw;
        document.querySelector('[data-nw-plane="dw"]').click(); const lb = document.querySelector('[data-nw-loop]'); if (lb.getAttribute('aria-pressed') !== 'true') lb.click();
        nw.planes.seek(1); const B = nw.bandView.model;
        const res = B.feet.map(z => B.warps.filter(w => w.bind).some(w => w.pts.some(p => Math.abs(p.z - z) < 0.2 && p.y > B.g)));
        const solid = B.warps.filter(w => w.bind).length;
        lb.click(); document.querySelector('[data-nw-plane="sw"]').click();
        return { feet: res, solid };
      });
      ok(ft.feet.length >= 2 && ft.feet.every(Boolean) && ft.solid === 4, `${w}px 3D band: with a woven loop, a binding end crosses over the face at each foot of the loop (${ft.feet.length} feet)`);
    }
    // the transport sits right under each 3D view, above the drawings, so it can be paused while watching
    ok(await page.evaluate(() => ['cycle', 'double', 'planes'].every(k => {
      const el = document.querySelector(`[data-nw="${k}"]`), play = el.querySelector('[data-nw-play]'), v3 = el.querySelector('.nw3d'), fig = el.querySelector('figure');
      return !!v3 && !!(play.compareDocumentPosition(fig) & Node.DOCUMENT_POSITION_FOLLOWING);
    })), `${w}px 3D: Play, speed, step and scrub sit by each 3D view, above its drawings`);
    // EACH PIECE CAN BE NAMED: point at a warp end in the close view, the tip names it; click picks it
    // out (the readout says what it is); click empty space clears it
    await page.click('[data-nw="cycle"] [data-nw-stage="6"]'); await page.waitForTimeout(100);
    await page.click('[data-nw="cycle"] [data-nw3d-stop="weave"]'); await page.waitForTimeout(250);
    await center(page, '[data-nw="cycle"] .nw3d'); await page.waitForTimeout(150);
    const target = await page.evaluate(() => {
      const nw = window.__nw;
      for (let i = 0; i < 12; i++) for (const at of [0.62, 0.66, 0.7, 0.74, 0.78]) {
        const q = nw.loomPartAt(`warp:${i}`, at); if (!q || !q.on) continue;
        const u = nw.loomView.pickAt(q.x, q.y); if (u && u.id === `warp:${i}`) return { ...q, id: u.id, name: u.name };
      }
      return null;
    });
    ok(!!target, `${w}px 3D loom: a warp end can be found under the pointer in the close view (${target && target.name})`);
    if (target) {
      if (!phone(w)) { await page.mouse.move(target.x, target.y); await page.waitForTimeout(150); ok(await page.$eval('[data-nw="cycle"] .nw3d__tip', t => !t.hidden && t.textContent) === target.name, `${w}px 3D loom: pointing names it ("${target.name}")`); }
      await page.mouse.click(target.x, target.y); await page.waitForTimeout(150);
      const sel = await page.evaluate(() => ({ sel: window.__nw.loomView.sel, out: document.querySelector('[data-nw="cycle"] .nw3d__part').textContent }));
      ok(sel.sel === target.id && sel.out.includes(target.name) && /heald frame/.test(sel.out), `${w}px 3D loom: a click picks it out and the readout says what it is (${sel.out.slice(0, 80)}...)`);
      await page.click('[data-nw="cycle"] [data-nw-stage="2"]'); await page.waitForTimeout(100);
      ok(await page.evaluate(() => window.__nw.loomView.sel) === target.id, `${w}px 3D loom: the pick holds while the cycle moves`);
      // clear: a click on empty space (found by asking the view), or on the picked part again
      await page.click('[data-nw="cycle"] [data-nw3d-stop="whole"]'); await page.waitForTimeout(250);
      await center(page, '[data-nw="cycle"] .nw3d__view'); await page.waitForTimeout(100);
      const r = await page.evaluate(() => { const v = window.__nw.loomView, b = v.host.getBoundingClientRect(); for (let y = 0.05; y < 1; y += 0.1) for (let x = 0.05; x < 1; x += 0.1) { const px = b.x + x * b.width, py = b.y + y * b.height; if (py < 2 || py > innerHeight - 2) continue; if (!v.pickAt(px, py)) return { x: px, y: py }; } return null; });
      if (r) { await page.mouse.click(r.x, r.y); await page.waitForTimeout(100); }
      ok(r && await page.evaluate(() => window.__nw.loomView.sel) === null, `${w}px 3D loom: a click on empty space clears it`);
    }
    // THE LOCK: each finished chain loop passes through the loop before it with both legs (2), and
    // loops two apart do not meet (0), measured on the drawn
    // centrelines at every stage of the cycle
    const lk = await page.evaluate(() => { const nw = window.__nw, out = []; for (let d = 0; d < 360; d += 30) { nw.cycle.seek((d / 360 + 2) / 6); out.push(nw.loomLock()); } return out; });
    ok(lk.every(r => r && r.next.length >= 3 && r.next.every(x => x === 2) && r.skip.every(x => x === 0)), `${w}px 3D loom: the chain locks: each loop's two legs pass through the loop before (${[...new Set(lk.flatMap(r => r.next))].join('/')} passes), and loops two apart do not meet`);
    // SEE THROUGH: a group's toggle draws it see-through, and "How the loops lock" sets warp and steel
    await page.click('[data-nw="cycle"] [data-nw3d-ghost="warp"]'); await page.waitForTimeout(120);
    const gh = await page.evaluate(() => { const v = window.__nw.loomView, w = v.pickables().filter(m => m.visible && /^warp:/.test(m.userData.id)), f = v.pickables().filter(m => m.visible && /^pick:/.test(m.userData.id)); return { warp: w.every(m => m.material.transparent && m.material.opacity < 0.3), weft: f.every(m => !m.material.transparent), pressed: document.querySelector('[data-nw="cycle"] [data-nw3d-ghost="warp"]').getAttribute('aria-pressed') }; });
    await page.click('[data-nw="cycle"] [data-nw3d-ghost="warp"]'); await page.waitForTimeout(120);
    const gh2 = await page.evaluate(() => window.__nw.loomView.pickables().filter(m => m.visible && /^warp:/.test(m.userData.id)).every(m => !m.material.transparent));
    ok(gh.warp && gh.weft && gh.pressed === 'true' && gh2, `${w}px 3D loom: "See through: Warp" ghosts the warp and leaves the weft solid; pressed again, solid`);
    await page.click('[data-nw="cycle"] [data-nw3d-stop="lock"]'); await page.waitForTimeout(250);
    const gl = await page.evaluate(() => ({ g: [...window.__nw.loomView.ghost].sort().join(), labs: [...document.querySelectorAll('[data-nw="cycle"] .nw3d__lab')].filter(g => g.style.display !== 'none').map(g => g.textContent).join(' | ') }));
    ok(gl.g === 'steel,warp' && /over the newer loop’s two legs/.test(gl.labs) && /pulled through the one before/.test(gl.labs), `${w}px 3D loom: "How the loops lock" sees through the warp and steel and names the lock (${gl.labs.slice(0, 90)}...)`);
    await page.click('[data-nw="cycle"] [data-nw3d-reset]'); await page.waitForTimeout(150);
    ok((await page.evaluate(() => window.__nw.loomView.ghost.size)) === 0, `${w}px 3D loom: Reset clears see-through`);
    const parts = await page.evaluate(() => { const v = window.__nw.loomView; return [...new Set(v.pickables().filter(m => m.visible).map(m => m.userData.id))]; });
    ok(parts.some(p => p.startsWith('warp:')) && parts.some(p => p.startsWith('pick:')) && parts.some(p => p.startsWith('link:')) && parts.some(p => p.startsWith('turn:')) && ['needle', 'latch', 'reed', 'heald:0', 'heald:1', 'guide'].every(p => parts.includes(p)), `${w}px 3D loom: every yarn piece and every steel part carries a name (${parts.length} named parts)`);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px 3D: no horizontal page scroll`);
    ok(errs.length === 0, `${w}px 3D: no page errors (${errs.join(' | ')})`);
    await page.close();
  }
  await b3.close();
}

await b.close(); server.close();
console.log(bad ? `\n${bad} FAILED` : '\nall checks passed');
process.exit(bad ? 1 : 0);
