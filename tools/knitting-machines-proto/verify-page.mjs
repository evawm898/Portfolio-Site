#!/usr/bin/env node
// verify-page.mjs — Field Notes No. 05, "Needle by Needle" (/knitting-machines.html), in a real browser at 1280 and 390:
// does the page do what it says? (Whether what it draws is right is measured by its two companions: check-geometry.mjs, the
// yarn, the steel and the labels; check-logic.mjs, which loop is on which needle.) Not in CI: run it by hand.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/knitting-machines-proto/verify-page.mjs [--only=name] [--jobs=4]
// The jobs, each at both widths, a few at a time:
//   play       nothing plays before it is scrolled to; a drawing on screen plays; scrolled away it stops and its time freezes
//   figures    each animation's own controls do what they say, and its caption follows: stages, scrubbers, take-down, actions,
//              carrier modes, seamless zones, four beds or two, Speed
//   motion     prefers-reduced-motion: nothing starts by itself, everything shows a still frame, Play still plays
//   diagrams   A (a loop marks its course and its wale, arrow keys move it), D and D2 (a station zooms the drawing and opens
//              its card), E (the dial), F (each half of the tube names its two beds), the needle calculator
//   notation   §04: each action draws its chart cell, its passes and its fabric; the 8 x 6 chart: presets, clicks, keys
//   howto      §04 bed order, §10 start and finish, increases and floats, §11 colour, §12 what goes wrong
//   reading    every section opens with its drawing; a paragraph under one is at most about 80 words; at most one closed "More detail"
//              a section; 7,000 visible words or fewer without the notes, the sources and the glossary
//   index      the hero list and the sticky bar list every numbered section in order; the bar marks the one on screen
//   glossary   terms wrapped in every section, a hover (a tap) opens the definition, Escape closes it; every small note number
//              links to a note, every note is used, every link inside the page leads somewhere
//   look       no page errors, no sideways scroll, no empty drawing; the colours text and yarn may have
//   3d-webgl, 3d-paint    every 3D view is drawn, with WebGL and without it (then by knitting-machines-soft.js); a drag turns a
//              view and Reset view brings it home
import { serve, launch } from './lib/km-harness.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const m = /^--([\w-]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : ['', a]; }));
// every animation that draws in 3D, and its place on the page
const SCENES = ['cycle', 'compound', 'actions', 'hold', 'transfer', 'carrier', 'circ', 'twobed', 'garment', 'weftwarp', 'caston', 'bindoff', 'plating', 'intarsia'];
const FIG = { transfer: '[data-km="hold"] figure:nth-of-type(2)', hold: '[data-km="hold"] figure:nth-of-type(1)' };
const PLAYERS = { ...Object.fromEntries(SCENES.map(n => [n, FIG[n] || `[data-km="${n}"]`])), pathFlat: '[data-km="path-flat"]', pathCirc: '[data-km="path-circ"]', increase: '[data-inc-fig]' };
// (Animation 3's two pictures share one Play button, under both of them)
const playOf = n => `${FIG[n] ? '[data-km="hold"]' : PLAYERS[n]} [data-km-play]`;
const SECTIONS = ['vocabulary', 'needle', 'actions', 'notation', 'carrier', 'circular', 'two-bed', 'four-bed', 'side-by-side', 'start-finish', 'colour', 'faults', 'warp', 'glossary'];

const st = (page, n) => page.evaluate(n => { const p = window.__km[n]; return { t: p.t, playing: p.playing, frames: p.frames }; }, n);
const show = (page, sel) => page.$eval(sel, e => e.scrollIntoView({ block: 'center' }));
const settle = (page, ms = 700) => page.waitForTimeout(ms);

const JOBS = {
  async play({ page, ok, half }) {
    const names = Object.keys(PLAYERS).filter((_, i) => i % 2 === half);
    if (!half) { const there = await page.evaluate(() => Object.keys(window.__km).filter(k => window.__km[k] && window.__km[k].seek).sort()); ok(there.join() === Object.keys(PLAYERS).sort().join(), `the page has these ${there.length} players and no others (${there.join(' ')})`); }
    for (const n of names) ok(!(await st(page, n)).playing, `${n}: not playing before it is scrolled to`);
    for (const n of names) {
      await show(page, PLAYERS[n]); await settle(page); const a = await st(page, n); await settle(page, 600); const b = await st(page, n);
      ok(b.playing && b.frames > a.frames && b.t !== a.t, `${n}: plays on screen (${a.frames} -> ${b.frames} frames)`);
      await page.evaluate(() => window.scrollTo(0, 0)); await settle(page); const c = await st(page, n); await settle(page, 400); const d = await st(page, n);
      ok(!d.playing && c.frames === d.frames && c.t === d.t, `${n}: scrolled away, it stops (t ${c.t.toFixed(3)} frozen)`);
    }
  },
  async figures({ page, ok }) {
    const text = sel => page.$eval(sel, e => e.textContent.trim().replace(/\s+/g, ' ')), set = (sel, v) => page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, String(v)), seek = (n, t) => page.evaluate(({ n, t }) => { const p = window.__km[n]; p.userPaused = true; p.pause(); p.seek(t); }, { n, t }), on = sel => page.$$eval(sel + '[aria-current="true"]', b => b.map(x => x.textContent.trim()).join());
    // 1: the scrubber and the stages; the take-down switched off
    await show(page, PLAYERS.cycle); await settle(page, 300); await set('[data-km-scrub]', 700); const say = await text('[data-km-cycle-cap]');
    const on1 = await page.$$eval('[data-km-stage][aria-current="true"]', b => b.map(x => x.textContent.trim().replace(/^\d\s*/, ''))); ok(on1.length === 1 && say.startsWith(on1[0]) && !(await st(page, 'cycle')).playing, `Animation 1: the scrubber stops the clock and marks the stage the caption is about (${on1}: ${say.slice(0, 60)})`);
    for (const k of [1, 2, 3, 4, 5, 6]) { await page.click(`[data-km-stage="${k}"]`); const c = await text('[data-km-cycle-cap]'); ok(c.length > 40 && !(await st(page, 'cycle')).playing && await page.$eval(`[data-km-stage="${k}"]`, e => e.getAttribute('aria-current')) === 'true', `Animation 1: stage ${k} has its button marked and a caption (${c.slice(0, 50)})`); }
    await page.click('[data-km-takedown]'); await set('[data-km-scrub]', 600); ok(!(await page.$eval('[data-km-cycle-msg]', e => e.hidden)), 'Animation 1: take-down off, no stitch, said in words'); await page.click('[data-km-takedown]'); ok(await page.$eval('[data-km-cycle-msg]', e => e.hidden), 'Animation 1: take-down back on clears it');
    // C
    const cs = []; for (const k of [0, 1, 2]) { await page.click(`[data-km-cstep="${k}"]`); cs.push(await page.$eval(`[data-km-cstep="${k}"]`, e => e.getAttribute('aria-current') || e.getAttribute('aria-pressed'))); } ok(cs.every(x => x === 'true'), `Diagram C: each of its three steps can be picked (${cs})`);
    // 2: another action on needle 3 changes what it reports
    await show(page, PLAYERS.actions); await settle(page, 300); await seek('actions', 1); const a0 = await text('[data-km-actions-out]'); await page.selectOption('select[data-km-action] >> nth=2', 'knit'); ok((await st(page, 'actions')).t < 0.3, 'Animation 2: a new action starts the pass again'); await seek('actions', 1); ok(await text('[data-km-actions-out]') !== a0 && /plain stitch/.test(await text('[data-km-actions-out] li:nth-child(3)')), 'Animation 2: needle 3 now reports a plain stitch');
    // 3: what is held and what is moved, said as it happens
    const h = []; for (const t of [0.15, 0.5, 0.85]) { await seek('hold', t); await seek('transfer', t); h.push(await text('[data-km-cap-hold]') + '|' + await text('[data-km-cap-xfer]')); } ok(new Set(h).size === 3 && h.every(x => x.length > 60), 'Animation 3: both captions follow their pictures');
    // 4: the three modes
    await show(page, PLAYERS.carrier); const m = []; for (const k of ['stripes', 'intarsia', 'plating']) { await page.click(`[data-km="carrier"] [data-km-mode="${k}"]`); await seek('carrier', 0.3); m.push(await page.$eval(PLAYERS.carrier, e => e.textContent)); } ok(new Set(m).size === 3 && await page.$eval('[data-km-carriers]', e => e.disabled), 'Animation 4: each mode has words of its own; plating switches the number of carriers off'); await page.click('[data-km="carrier"] [data-km-mode="stripes"]');
    // 5
    await show(page, PLAYERS.circ); await seek('circ', 0.45); const ro = await text('[data-km-circ-out]'), mm = ro.match(/revolutions: (\d+) · courses: (\d+)/), c0 = await text('[data-km-circ-cap]'); ok(mm && +mm[1] === 4 && +mm[2] === 16, `Animation 5: four courses a revolution ("${ro}")`);
    await page.click('[data-km-zones]'); await seek('circ', 0.55); ok(await text('[data-km-circ-cap]') !== c0 && await page.$eval('[data-km-zones]', e => e.getAttribute('aria-pressed')) === 'true', 'Animation 5: the seamless zones have a caption of their own'); await page.click('[data-km-zones]');
    // 6
    await show(page, PLAYERS.twobed); await set('[data-km-twobed-scrub]', 300); const s6 = await on('[data-km-twobed-steps] button'), n6 = await page.$$eval('[data-km-twobed-steps] button', b => b.length); ok(!(await st(page, 'twobed')).playing && s6.length > 3, `Animation 6: the scrubber stops the clock and marks a step (${s6})`); const o6 = new Set(); for (let k = 0; k < n6; k++) { await page.click(`[data-km-twobed-steps] button[data-step="${k}"]`); o6.add(await text('[data-km-twobed-out]')); } ok(o6.size === n6, `Animation 6: ${n6} steps, each with its own words`);
    // 7: four beds and two
    await show(page, PLAYERS.garment); const gs = async t => { await seek('garment', t); return page.$eval('svg.km-garment__map', s => { const t = s.textContent, m = t.match(/front (?:lower|bed)\s*(\d+) loops/); return { front: m ? +m[1] : -1, none: (t.match(/no upper bed/g) || []).length }; }); };
    const g4 = await gs(0.22); await page.click('[data-km-beds="2"]'); const g2 = await gs(0.22), lens = await text('[data-km-lens-cap]'); ok(g4.front === 32 && g4.none === 0 && g2.front === 16 && g2.none === 2 && /half gauge/.test(lens), `Animation 7: every needle on four beds, every other on two (${JSON.stringify([g4, g2])})`); await page.click('[data-km-beds="4"]');
    const o7 = new Set(), n7 = await page.$$eval('[data-km-garment-steps] button', b => b.length); for (let k = 0; k < n7; k++) { await page.click(`[data-km-garment-steps] button[data-step="${k}"]`); o7.add(await text('[data-km-garment-out]')); } ok(o7.size === n7 && n7 === 7, `Animation 7: ${n7} stages, each with its own words`); await set('[data-km-garment-scrub]', 450); ok(await on('[data-km-garment-steps] button') === 'Join' && !(await st(page, 'garment')).playing, 'Animation 7: the scrubber reaches the join');
    // Speed
    const sp = await page.evaluate(async () => { const p = window.__km.cycle, i = document.querySelector('[data-km="cycle"] [data-km-speed]'); if (!i) return null; const run = async v => { i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); p.seek(0.2); p.play(); const a = p.t, t0 = performance.now(); await new Promise(r => setTimeout(r, 700)); p.pause(); return (p.t - a) / (performance.now() - t0) * 1000; }; const slow = await run(0.25), fast = await run(2); i.value = '1'; i.dispatchEvent(new Event('input', { bubbles: true })); return { slow, fast }; });
    ok(sp && sp.fast > 4 * sp.slow && sp.slow > 0, `Speed sets the clock (${sp && sp.slow.toFixed(4)} at 0.25x, ${sp && sp.fast.toFixed(4)} at 2x, of the film a second)`);
  },
  async motion({ page, ok, half }) {
    for (const n of Object.keys(PLAYERS).filter((_, i) => i % 2 === half)) {
      await show(page, PLAYERS[n]); await settle(page, 500); const s = await st(page, n); ok(!s.playing && s.frames >= 1, `reduced motion: ${n} does not start on its own and shows a still frame`);
      await page.click(playOf(n)); await settle(page, 150); await show(page, PLAYERS[n]); await settle(page, 350); ok((await st(page, n)).playing, `reduced motion: ${n} plays when Play is pressed`); await page.click(playOf(n));
    }
  },
  async diagrams({ page, ok, phone }) {
    await show(page, '[data-km="anatomy"]'); await settle(page, 300);
    // (the hit paths overlap, as loops interlock, so the event goes to the one loop under test)
    await page.$eval('.km-hit[data-c="2"][data-k="3"]', (e, phone) => e.dispatchEvent(new (phone ? MouseEvent : PointerEvent)(phone ? 'click' : 'pointerover', { bubbles: true })), phone);
    const cls = await page.$$eval('.km-loop', ps => Object.fromEntries(['course', 'wale', 'both'].map(c => [c, ps.filter(p => p.classList.contains('is-' + c)).length]))); ok(cls.both === 1 && cls.course === 5 && cls.wale === 4, `Diagram A: a loop marks its course (6 loops) and its wale (5 loops) (${JSON.stringify(cls)})`);
    await page.focus('svg.km-face'); await page.keyboard.press('ArrowRight'); const pick = await page.evaluate(() => window.__km.anatomy.selected); ok(pick && pick.k === 4, `Diagram A: an arrow key moves the pick (${JSON.stringify(pick)})`);
    for (const key of ['path-flat', 'path-circ']) {
      const root = `[data-km="${key}"]`, vb = () => page.$eval(`${root} svg.km-path__svg`, s => s.getAttribute('viewBox')); await show(page, root); await settle(page, 300); const v0 = await vb();
      await page.click(`${root} [data-km-stations] button[data-i="2"]`); await settle(page); const v1 = await vb(), card = await page.$eval(`${root} [data-km-card]`, e => e.textContent); ok(v0 !== v1 && /^3/.test(card.trim()), `${key}: a station zooms the drawing (${v0} -> ${v1}) and opens its card`);
      await page.click(`${root} [data-km-stations] button[data-i="-1"]`); await settle(page); ok(await vb() === v0, `${key}: Whole path comes back`);
    }
    await show(page, '[data-km="xbed"]'); await page.click('[data-km-xbed="face1"]'); const f1 = await page.$eval('[data-km-xbed-out]', e => e.textContent); await page.click('[data-km-xbed="face2"]'); const f2 = await page.$eval('[data-km-xbed-out]', e => e.textContent);
    ok(/front lower bed knits[^]*back upper/.test(f1) && /back lower bed with the front upper/.test(f2), 'Diagram F: each half of the tube names its pair of beds');
    const three = () => page.$eval('[data-km="three"] svg', s => s.innerHTML); await show(page, '[data-km="three"]'); const t0 = await three(); await page.click('[data-km-dial]'); ok(t0 !== await three() && await page.evaluate(() => window.__km.three.dial === false), 'Diagram E: the dial toggles');
    await show(page, '[data-km="calc"]'); await page.selectOption('[data-km-gauge]', '15'); await page.selectOption('[data-km="calc"] [data-km-beds]', '4'); await page.$eval('[data-km-width]', e => { e.value = '80'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const calc = await page.evaluate(() => window.__km.calc), text = await page.$eval('[data-km-calc-out]', e => e.textContent); ok(calc.perBed === 1200 && calc.total === 4800 && /1,200/.test(text) && /4,800/.test(text), 'calculator: E15 x 80 in = 1,200 needles a bed, 4,800 on 4 beds');
  },
  async notation({ page, ok }) {
    const want = { K: 1, P: 2, T: 1, M: 1, X: 2, L: 3, R: 3 };
    for (const [a, n] of Object.entries(want)) {
      await page.click(`[data-km="notation"] [role="tab"][data-act="${a}"]`);
      const r = await page.evaluate(() => { const el = document.querySelector('[data-km="notation"]'); return { st: window.__km.howto.notation.state, pass: el.querySelectorAll('[data-nt-passes] svg').length, chart: !!el.querySelector('[data-nt-chart] rect[stroke="var(--petrol-bright)"]'), hi: el.querySelectorAll('[data-nt-fab] .is-hi').length, say: [...el.querySelectorAll('[data-nt-say]')].filter(p => !p.hidden).map(p => p.dataset.ntSay).join(), sel: el.querySelector('[role="tab"][aria-selected="true"]').dataset.act }; });
      ok(r.st.act === a && r.pass === n && r.chart && r.hi >= 1 && r.say === a && r.sel === a, `notation ${a}: ${r.pass} pass diagram(s) (want ${n}), cell outlined, ${r.hi} loop marked, its text shown`);
    }
    const face = await page.$eval('[data-nt-fab]', s => s.innerHTML); await page.click('[data-km="notation"] [data-nt-side="back"]'); ok(await page.$eval('[data-nt-fab]', (s, b) => s.innerHTML !== b && s.innerHTML.includes('scale(-1,1)'), face), 'notation: Back shows the fabric mirrored'); await page.click('[data-km="notation"] [data-nt-side="face"]');
    await page.focus('[data-km="notation"] [role="tab"][data-act="R"]'); await page.keyboard.press('ArrowLeft'); ok(await page.evaluate(() => window.__km.howto.notation.state.act === 'L' && document.activeElement.dataset.act === 'L'), 'notation: arrow keys move between actions');
    // the 8 × 6 chart: presets give the passes a machine needs (automatic transfers counted)
    const mc = () => page.evaluate(() => window.__km.howto.minichart.state);
    for (const [n, w] of Object.entries({ jersey: 6, rib: 7, garter: 11, eyelet: 9, cable: 9 })) { await page.selectOption('[data-mc-preset]', n); const s = await mc(); ok(s.passes === w, `chart preset ${n}: ${s.passes} carriage passes (want ${w})`); }
    await page.selectOption('[data-mc-preset]', 'eyelet'); ok((await mc()).warn === 2, 'chart eyelets: two empty needles flagged');
    await page.selectOption('[data-mc-preset]', 'jersey'); ok((await mc()).warn === 0 && (await page.$$('[data-mc-grid] .km-mc__cell')).length === 48, 'chart: 48 cells, jersey raises no warnings');
    await page.click('[data-mc-tool="M"]'); await page.click('[data-mc-grid] [data-r="1"][data-k="3"]'); let s = await mc(); ok(s.chart[1][3] === 'M' && s.floats === 1 && s.cur.r === 1 && s.cur.k === 3, 'chart: a click writes the tool (a miss: one float)');
    await page.focus('[data-mc-grid] [data-r="1"][data-k="3"]'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('t'); s = await mc(); ok(s.chart[2][3] === 'T' && s.cur.r === 2 && s.tool === 'T', 'chart: arrow keys move, a letter writes (T at row 3)');
    await page.click('[data-mc-tool="L"]'); await page.click('[data-mc-grid] [data-r="0"][data-k="0"]'); ok(await page.$eval('[data-mc-warn]', e => /edge/.test(e.textContent)), "chart: a move off the bed's edge is refused, and says so");
    const row = await page.$eval('[data-mc-row]', e => e.textContent); ok(row === 'Row 1' && (await page.$$('[data-mc-fab] .is-hi')).length >= 1 && (await page.$$('[data-mc-passes] svg')).length >= 1, `chart: the passes and the swatch follow the chosen cell (${row})`);
    await page.click('[data-mc-side="back"]'); ok((await mc()).back && await page.$eval('[data-mc-fab]', e => e.innerHTML.includes('scale(-1,1)')), 'chart: Back mirrors the swatch');
  },
  async howto({ page, ok }) {
    const H = f => page.evaluate(f);
    // §04
    const bo = await H(() => window.__km.howto.bedorder.rows), want = { jersey: [1, 0], reverse: [1, 0], rib: [1, 0], tube: [2, 0], garter: [2, 1] };
    for (const [k, [p, x]] of Object.entries(want)) ok(bo[k] && bo[k].passes === p && bo[k].transfers === x * 3, `bed order ${k}: ${bo[k] && bo[k].passes} pass diagram(s), ${bo[k] && bo[k].transfers} transfer passes over 4 rows (want ${p}, ${x * 3})`);
    const fabs = await page.$$eval('[data-km="bedorder"] [data-bo-face], [data-km="bedorder"] [data-bo-back]', ss => ss.filter(s => s.querySelectorAll('path').length > 20).length); ok(fabs === 10, `bed order: face and back drawn for all five (${fabs}/10)`);
    // §10
    const sf = await H(() => window.__km.howto.startfinish.counts); ok(sf.caston === 3 && sf.zigzag === 3 && sf.bindoff === 3, `start/finish: cast-on, V-bed set-up and bind-off strips drawn (${sf.caston}, ${sf.zigzag}, ${sf.bindoff}; want 3 each)`); ok(sf.bindWarn === 0 && sf.bindLoops === 23, `start/finish: the bind-off chart runs clean (${sf.bindWarn} warnings, ${sf.bindLoops} loops; want 0, 23)`);
    const figs = await H(() => ['[data-sf-yarnin="in"]', '[data-sf-yarnin="out"]', '[data-sf-hold]', '[data-sf-waste]', '[data-sf-bound]'].map(q => document.querySelector(q).querySelectorAll('path, rect, circle').length)); ok(figs.every(n => n > 12), `start/finish: yarn-in, yarn-out, hold-down, waste and the bound edge drawn (${figs.join(', ')} shapes)`);
    const marks = (p, sel, ts) => page.evaluate(({ p, sel, ts }) => ts.map(t => { const q = window.__km[p]; q.userPaused = true; q.pause(); q.seek(t); return [...document.querySelectorAll(sel + ' .km-pass')].map(f => f.classList.contains('is-on') ? 1 : 0).join(''); }), { p, sel, ts });
    const c = await marks('caston', '[data-sf-caston-passes]', [0.1, 0.5, 0.9]); ok(c.join() === '100,010,001', `start/finish: the cast-on's pass in the strip is marked as it plays (${c})`);
    const k = await marks('bindoff', '[data-sf-bindoff-passes]', [0.02, 0.075, 0.12, 0.99]); ok(k.join() === '100,010,001,000', `start/finish: the bind-off's pass in the strip is marked as it plays (${k})`);
    // §10
    const sh = await H(() => { const { counts, floats } = window.__km.howto.shaping; return { counts, floats }; }), { tuck, split, kick } = sh.counts;
    ok(tuck.passes === 4 && split.passes === 2 && kick.passes === 4, `increases: tuck 4 passes, split 2, kickback 4 (${tuck.passes}, ${split.passes}, ${kick.passes})`); ok(!tuck.warn.length && !split.warn.length && kick.warn.join() === 'empty', `increases: only the kickback knits an empty needle (${JSON.stringify([tuck.warn, split.warn, kick.warn])})`);
    ok(sh.floats.back.join() === 'back,back,back' && sh.floats.front.join() === 'face,face,face', `floats: a back miss floats behind, a front miss in front (${JSON.stringify(sh.floats)})`);
    ok(await page.$$eval('[data-float="front"] [data-float-pass] .km-pass', f => f.length) === 2 && await page.$$eval('[data-float="back"] [data-float-pass] .km-pass', f => f.length) === 1, 'floats: a front miss transfers the loops first; a back miss on front loops needs no transfer');
    for (const sel of ['[data-inc="tuck"] [data-inc-fab] svg', '[data-inc="split"] [data-inc-fab] svg', '[data-inc="kick"] [data-inc-fab] svg', '[data-float="front"] [data-float-face]', '[data-float="back"] [data-float-back]', '[data-float="back"] [data-float-face]']) { const n = await page.$eval(sel, s => s.querySelectorAll('path, ellipse').length); ok(n > 12, `increases/floats: ${sel} drawn (${n} shapes)`); }
    ok(await page.$$eval('[data-inc-fab] ellipse', es => es.length) === 2, "increases: the tuck and kickback holes are ringed, the split's is not");
    const inc = T => page.evaluate(T => { const P = window.__km.howto.shaping.players.increase; P.userPaused = true; P.pause(); P.seek(T); const on = k => [...document.querySelectorAll(`[data-inc="${k}"] [data-inc-strip] .km-pass`)].map(f => f.classList.contains('is-on') ? 1 : 0).join(''); return { tuck: on('tuck'), split: on('split'), kick: on('kick'), done: document.querySelector('[data-inc="split"]').classList.contains('is-done'), cap: document.querySelector('[data-inc="tuck"] [data-inc-cap]').textContent, big: document.querySelector('[data-inc="kick"] [data-inc-big]').innerHTML.length }; }, T);
    const i1 = await inc(0.1), i3 = await inc(0.6), i4 = await inc(0.9);
    ok(i1.tuck === '1000' && i1.split === '10' && !i1.done && i1.big > 200, `increases: at the start, pass 1 of each is marked (${i1.tuck} ${i1.split})`); ok(i3.tuck === '0010' && i3.split === '01' && i3.done, `increases: by slot 3 the split is done, the tuck racks (${i3.tuck} ${i3.split})`); ok(i4.tuck === '0001' && i4.kick === '0001' && /tucks/.test(i4.cap), `increases: slot 4 fills the needle (${i4.tuck}, "${i4.cap.slice(0, 40)}")`);
    // §11
    const co = await H(() => window.__km.howto.colour.counts); ok(co.stripes.floats[0] === 0 && co.intarsia.floats[0] === 0 && co.plating.floats[0] === 0 && co.jacquard.floats.every(n => n > 0) && Object.values(co).every(c => c.warn.every(n => n === 0)), `colour: floats only in jacquard, no warnings (${JSON.stringify(co)})`);
    const sw = await page.$$eval('#colour [data-col-face], #colour [data-col-back], #colour [data-col-bird]', ss => ss.map(s => s.querySelectorAll('path').length)); ok(sw.length === 9 && sw.every(n => n > 40), `colour: nine swatches drawn (${sw.join(' ')})`);
    const pl = await page.$$eval('#colour [data-col-plan]', ss => ss.map(s => ({ ab: [...s.querySelectorAll('text')].filter(t => t.textContent === 'A+B').length, sq: s.querySelectorAll('rect').length }))); ok(pl.length === 4 && pl[0].sq === 4 && pl[1].sq === 0 && pl[3].ab === 4 && pl[2].sq === 4, `colour: carrier plans (parked squares 4/0/4, plating A+B on every pass) (${JSON.stringify(pl)})`);
    for (const m of await page.$$eval('[data-col-watch]', b => b.map(x => x.dataset.colWatch))) { await page.click(`[data-col-watch="${m}"]`); await settle(page, 400); const top = await page.$eval('[data-km="carrier"]', e => e.getBoundingClientRect().top); ok(top > 40 && top < 80, `colour: "Watch ${m}" scrolls Animation 4 to just under the section index (${top.toFixed(0)} px)`); }
    // §12
    const fc = await H(() => window.__km.howto.faults.counts); ok(fc.ladder.join() === 'empty' && fc.stack.length >= 1 && fc.lift.length === 0, `faults: the simulator's own verdicts (ladder restarts on an empty needle, stacked tucks warned, short rows clean) (${JSON.stringify(fc)})`);
    const cards = await page.$$eval('#faults [data-fault]', a => a.map(c => [c.dataset.fault, !!c.querySelector('[data-fault-show]')])); ok(cards.length === 6 && cards.every(c => c[1]), 'faults: six cards, each with a Show it button');
    ok(await page.$$eval('#faults [data-fault-sw]', ss => ss.every(s => s.querySelectorAll('path').length > 40)), 'faults: the three drawings render'); ok(/needle 3 now holds 4 loops/.test(await page.$eval('[data-fault="stack"] [data-fault-warn]', e => e.textContent)), "faults: the stacked-loop card prints the simulator's warning");
    // (a card's button stops one of the drawings and brings it on screen: which one, and which of its steps)
    for (const [f, sel, p, at] of [['ladder', '[data-km="cycle"]', 'cycle', 0.68], ['stack', '[data-km="stack"]'], ['lift', '[data-km="hold"]', 'hold', 0.85], ['takedown', '[data-km="cycle"]', 'cycle', 0.4], ['carrier', '[data-km="carrier"]', 'carrier', 0.3], ['knot', '[data-km="path-flat"]', 'pathFlat']]) {
      await page.click(`[data-fault="${f}"] [data-fault-show]`); await settle(page, 400); const r = await page.evaluate(({ sel, p }) => { const e = document.querySelector(sel), b = e.getBoundingClientRect(), P = p && window.__km[p]; return { on: b.bottom > 100 && b.top < innerHeight - 100, still: !P || !P.playing, t: P ? P.t : null, off: document.querySelector('[data-km-takedown]').getAttribute('aria-pressed') }; }, { sel, p }); ok(r.on && r.still && (at === undefined || Math.abs(r.t - at) < 0.01) && (f !== 'takedown' || r.off === 'true'), `faults: "Show it" on ${f} brings ${p || 'the drawing'} on screen, stopped${at === undefined ? '' : ` at ${at}`} (${JSON.stringify(r)})`);
    }
  },
  async reading({ page, ok }) {
    const r = await page.evaluate(() => {
      const words = e => (e.innerText.match(/[\w\u2019'\u2013-]+/g) || []).length, skip = ['glossary', 'sources'], out = { total: 0, per: {}, opens: [], long: [], more: [] };
      const head = document.querySelector('.tx-hero, header.tx-hero') || document.querySelector('.km-summary'); out.total += words(head);
      for (const s of document.querySelectorAll('section.tx-topic')) { if (skip.includes(s.id)) continue;
        const n = words(s); out.per[s.id] = n; out.total += n;
        const first = s.querySelector('.km-prose, .km-fig, .km-3d, figure, [data-km]'); if (!first || first.matches('.km-prose')) out.opens.push(s.id);
        for (const d of s.querySelectorAll('.km-prose')) if (words(d) > 90) out.long.push(s.id + ' ' + words(d));
        const m = [...s.querySelectorAll('details')]; if (m.length > 1 || m.some(d => d.open)) out.more.push(s.id); }
      return out; });
    ok(!r.opens.length, `reading: every section opens with its drawing (not: ${r.opens.join(' ') || 'none'})`); ok(!r.long.length, `reading: prose under a drawing is at most about 80 words (longer: ${r.long.join(', ') || 'none'})`);
    const wide = await page.evaluate(() => { const D = [...document.querySelectorAll('section.tx-topic details')]; for (const d of D) d.open = true; const o = document.documentElement.scrollWidth - document.documentElement.clientWidth; for (const d of D) d.open = false; return [D.length, o]; });
    ok(wide[0] > 5 && wide[1] <= 0, `reading: with every "More detail" open (${wide[0]}) the page does not scroll sideways (${wide[1]} px over)`);
    ok(!r.more.length, `reading: at most one "More detail" a section, closed (not: ${r.more.join(' ') || 'none'})`); ok(r.total <= 7000, `reading: ${r.total} visible words, 7,000 or fewer (${Object.entries(r.per).map(([k, v]) => k + ' ' + v).join(', ')})`);
  },
  async index({ page, ok }) {
    const ix = await page.evaluate(() => { const secs = [...document.querySelectorAll('section.tx-topic')].filter(s => s.querySelector('.km-n')).map(s => [s.id, s.querySelector('.km-n').textContent]), read = sel => [...document.querySelectorAll(sel)].map(a => [a.getAttribute('href').slice(1), a.querySelector('.n').textContent]), same = l => JSON.stringify(l.filter(([id]) => id !== 'sources')) === JSON.stringify(secs) && l.some(([id]) => id === 'sources'); return { secs, toc: same(read('.tx-toc__list a')), bar: same(read('.km-index__list a')) }; });
    ok(ix.secs.map(s => s[0]).join() === SECTIONS.join() && ix.secs.every((s, i) => +s[1] === i + 1), `index: ${ix.secs.length} sections, numbered 01 to ${ix.secs.length}, in the order this check expects`); ok(ix.toc && ix.bar, 'index: the hero list and the sticky bar both list them all in order with their numbers, plus Sources');
    await page.evaluate(() => scrollTo(0, 0)); await settle(page, 300); const none = await page.evaluate(() => document.querySelectorAll('.km-index [aria-current]').length); await page.evaluate(() => document.querySelector('.km-index a[href="#faults"]').click()); await settle(page, 400);
    const at = await page.evaluate(() => { const n = document.querySelector('.km-index').getBoundingClientRect(), h = document.querySelector('#faults h2').getBoundingClientRect(), l = document.querySelector('.km-index__list'), a = l.querySelector('[aria-current]'); return { top: n.top, bottom: n.bottom, h2: h.top, cur: a && a.getAttribute('href'), seen: !!a && a.offsetLeft - l.offsetLeft >= l.scrollLeft - 1 && a.offsetLeft - l.offsetLeft + a.offsetWidth <= l.scrollLeft + l.clientWidth + 1 }; });
    ok(none === 0 && at.top === 0 && at.cur === '#faults' && at.seen && at.h2 >= at.bottom, `index: sticks to the top, marks the section jumped to, keeps its link in view, and the heading clears the bar (${JSON.stringify(at)})`);
    await page.evaluate(() => scrollBy(0, document.querySelector('#warp').getBoundingClientRect().top - 60)); await settle(page, 400); ok(await page.evaluate(() => document.querySelector('.km-index [aria-current]')?.getAttribute('href')) === '#warp', 'index: scrolling on moves the mark to the next section');
  },
  async glossary({ page, ok, phone }) {
    const gl = await page.evaluate(secs => ({ g: window.__km.glossary.wrapped, ids: new Set([...document.querySelectorAll('.km-term')].map(e => e.dataset.term)).size, secs: secs.filter(s => s !== 'glossary' && !document.querySelector(`#${s} .km-term`)), unknown: [...document.querySelectorAll('.km-term')].filter(e => !document.querySelector(`dt[data-term="${e.dataset.term}"]`)).length }), SECTIONS);
    ok(gl.g >= 60 && gl.ids >= 40 && !gl.secs.length && !gl.unknown, `glossary: ${gl.g} terms wrapped, ${gl.ids} distinct, in every section (missing: ${gl.secs.join(' ') || 'none'})`);
    const term = await page.$('#four-bed .km-term'), id = await term.evaluate(e => e.dataset.term); await term.scrollIntoViewIfNeeded(); if (phone) await term.tap(); else await term.hover(); await settle(page, 150);
    const tip = await page.$eval('#km-tip', e => e.hidden ? '' : e.textContent), def = await page.$eval(`dt[data-term="${id}"] + dd`, e => e.textContent.trim()); ok(tip.includes(def), `glossary: ${phone ? 'a tap' : 'hover'} on "${id}" shows its definition`); await page.keyboard.press('Escape'); ok(await page.$eval('#km-tip', e => e.hidden), 'glossary: Escape closes it');
    // (the station cards and Diagram F's card are written when they are opened, their note numbers with them: open each one)
    const links = await page.evaluate(() => { const used = new Set(), broken = []; for (const b of document.querySelectorAll('[data-km-stations] button, [data-km-xbed]')) { b.click(); for (const a of b.closest('[data-km]').querySelectorAll('.km-fn a')) used.add(a.getAttribute('href').slice(1)); } for (const a of document.querySelectorAll('a[href^="#"]')) { const h = a.getAttribute('href'); if (h.length > 1 && !document.getElementById(decodeURIComponent(h.slice(1)))) broken.push(h); if (a.closest('.km-fn')) { used.add(h.slice(1)); if (a.textContent.trim() !== h.replace('#n-', '')) broken.push(`${a.textContent} -> ${h}`); } } const notes = [...document.querySelectorAll('.km-notes > li')].map(l => l.id); return { broken, notes: notes.length, order: notes.every((id, i) => id === 'n-' + (i + 1)), idle: notes.filter(id => !used.has(id)) }; });
    ok(!links.broken.length, `links: every link inside the page, every small number included, leads to what it names${links.broken.length ? ' (broken: ' + links.broken.slice(0, 8).join(', ') + ')' : ''}`); ok(links.order && !links.idle.length, `notes: ${links.notes} notes, numbered in order, each one cited somewhere${links.idle.length ? ' (never cited: ' + links.idle.join(' ') + ')' : ''}`);
  },
  async look({ page, ok }) {
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways page scroll'); const empty = await page.$$eval('[data-km] svg:not(.km3-labels)', ss => ss.filter(s => !s.innerHTML.trim()).length); ok(empty === 0, `every drawing has something in it (${empty} empty)`);
    // text in the drawings: ink, dim, petrol, or the ground's colour on a filled mark; the yarns' own colours are never text
    const tok = await page.evaluate(() => { const probe = document.createElement('i'); document.body.append(probe); const out = Object.fromEntries(['--ink', '--ink-dim', '--petrol-bright', '--black'].map(v => { probe.style.color = `var(${v})`; return [getComputedStyle(probe).color, v]; })); probe.remove(); return out; });
    const text = await page.$$eval('[data-km] svg text', ts => { const o = {}; for (const t of ts) { if (!t.textContent.trim() || !t.getClientRects().length) continue; const f = getComputedStyle(t).fill; (o[f] ||= []).push(t.textContent.trim().slice(0, 18)); } return o; }), odd = Object.keys(text).filter(f => !tok[f]);
    // (one more: a followed loop's letter that stands beside its open ring has the ring's colour)
    const beside = await page.$$eval('.km-map__loop.is-open text', ts => ts.map(t => getComputedStyle(t).fill)); ok(odd.every(f => beside.includes(f)), `the words in the drawings are ink, dim, petrol or ground (${Object.entries(text).map(([f, l]) => `${tok[f] || f}: ${l.length}`).join(', ')})`);
    // every colour a drawing uses is a token or one of the artwork's own: the yarns' and the steel's
    const hexes = await page.$$eval('[data-km] svg:not(.km3-labels)', ss => [...new Set(ss.flatMap(s => s.outerHTML.replace(/url\(#[^)]+\)|id="[^"]*"|href="#[^"]*"/g, '').match(/#[0-9a-fA-F]{3,6}\b/g) || []))].map(x => x.toLowerCase())), pal = await page.evaluate(async () => { const { PAL } = await import('/knitting-machines-3d.js'); return [PAL.passive, PAL.active, ...Object.values(PAL)].filter(x => typeof x === 'string').map(x => x.toLowerCase()); }), steel = ['#a98cc8' /* plum: the loop being followed, A */, '#cfd5d6', '#8f9b9e', '#3e4648', '#b9c0c1', '#0c0e0f', '#1c6464', '#14403d', '#6f7a7d', '#e9ece9', '#1c4a4a', '#fff', '#ffffff', '#000'];
    ok(hexes.every(x => pal.includes(x) || steel.includes(x)), `the drawings' own colours are the yarns' and the steel's (${hexes.join(' ')})`); ok(pal.slice(0, 2).join() === '#2fa3a3,#5ff0dc', `knitted yarn petrol, yarn being laid light teal (${pal.slice(0, 2)})`);
  },
  async '3d-webgl'(a) { await views(a, 'webgl'); },
  async '3d-paint'(a) { await views(a, 'soft'); },
};
async function views({ page, ok, phone }, how) {
  await page.waitForFunction(() => { const h = [...document.querySelectorAll('.km-3d[data-km3d]')]; return h.length && h.every(e => !e.hidden); }, null, { timeout: 60000 }); await settle(page, 300);
  const by = await page.evaluate(async () => (await import('/knitting-machines-3d.js')).ready()); ok(by === how, `the 3D views are drawn ${how === 'webgl' ? 'with WebGL' : 'without WebGL, by the page itself'} (${by})`);
  let n = 0; const bad = [];
  for (const [p, press] of [...SCENES.map(p => [p]), ['carrier', '[data-km="carrier"] [data-km-mode="intarsia"]'], ['carrier', '[data-km="carrier"] [data-km-mode="plating"]'], ['circ', '[data-km-zones]'], ['garment', '[data-km-beds="2"]']]) {
    if (press) await page.click(press);
    const r = await page.evaluate(({ p, sel }) => { const q = window.__km[p]; q.userPaused = true; q.pause(); q.seek(0.4); return [...document.querySelector(sel).querySelectorAll('.km-3d[data-km3d]')].map(h => { const c = h.querySelector('canvas'), s = new Set(); if (c && c.width) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4 * 97) s.add(d[i] >> 4 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4) << 8); } return { id: h.dataset.km3d, on: h.getBoundingClientRect().width > 60, colours: s.size }; }); }, { p, sel: PLAYERS[p] });
    n += r.length; bad.push(...r.filter(x => !x.on || x.colours < 8).map(x => `${x.id} (${x.colours} colours)`));
  }
  const hosts = await page.$$eval('.km-3d[data-km3d]', h => h.length); ok(!bad.length && n >= hosts && hosts >= 16, `${n} views of ${hosts} panels drawn${bad.length ? ', not: ' + bad.join(', ') : ''}`);
  const fills = await page.evaluate(() => { const q = v => { const i = document.createElement('i'); i.style.color = `var(${v})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; }, tok = ['--ink', '--ink-dim', '--petrol-bright'].map(q); return { all: [...new Set([...document.querySelectorAll('.km3-labels text')].filter(t => t.textContent.trim() && t.getClientRects().length).map(t => getComputedStyle(t).fill))], tok }; }); ok(fills.all.length > 0 && fills.all.every(c => fills.tok.includes(c)), `labels in ink, dim or petrol (${fills.all.join(' ')})`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways page scroll');
  if (phone) return;
  // a drag turns a view; the button that then appears brings it back
  await show(page, '[data-km3d="cycle-main"]'); await settle(page, 400); await page.evaluate(() => { const p = window.__km.cycle; p.userPaused = true; p.pause(); p.seek(0.4); }); await settle(page, 200);
  const shot = () => page.$eval('[data-km3d="cycle-main"] canvas', c => c.toDataURL()), s0 = await shot(), box = await page.$eval('[data-km3d="cycle-main"] canvas', c => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down(); for (let i = 1; i <= 10; i++) { await page.mouse.move(box.x + 15 * i, box.y + 3 * i); await page.waitForTimeout(25); } await page.mouse.up(); await settle(page, 500); const s1 = await shot(); await page.click('[data-km="cycle"] [data-km3d-reset]'); await settle(page, 300); const s2 = await shot();
  ok(s1 !== s0 && s2 === s0, `a drag turns Animation 1 and Reset brings it home (turned: ${s1 !== s0}; home again: ${s2 === s0})`);
}

// ------------------------------------------------------------------------------------------------
const S = await serve(), browsers = {}, browser = gl => (browsers[gl] ||= launch(gl)), queue = []; let bad = 0, all = 0;
for (const [w, h] of [[1280, 900], [390, 844]]) for (const name of Object.keys(JOBS)) for (const half of ['play', 'motion'].includes(name) ? [0, 1] : [0]) queue.push({ w, h, name, half });
const wanted = queue.filter(j => !arg.only || String(arg.only).split(';').some(o => j.name.includes(o)));
await Promise.all(Array.from({ length: +arg.jobs || 4 }, async () => {
  while (wanted.length) {
    const { w, h, name, half } = wanted.shift(), phone = w < 600, b = await browser(name === '3d-webgl' ? 'soft' : 'off'), lines = [], t0 = Date.now(), ok = (c, m) => { all++; if (!c) bad++; lines.push((c ? '  ok    ' : '  FAIL  ') + m); };
    const cx = await b.newContext({ viewport: { width: w, height: h }, ...(phone ? { hasTouch: true, isMobile: true } : {}), ...(name === 'motion' ? { reducedMotion: 'reduce' } : {}) }), page = await cx.newPage(), errs = [];
    let down; const broken = new Promise((_, no) => { down = no; }); broken.catch(() => {});
    page.on('pageerror', e => { errs.push(String(e)); down(e); }); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); }); await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    try {
      // (the site scrolls smoothly; the page is long enough that a smooth jump outlasts the time given to settle)
      await page.goto(S.url); await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' }); await Promise.race([page.waitForFunction(() => window.__km && window.__km.weftwarp && window.__km.howto, null, { timeout: 60000 }), broken]); await settle(page, 400); await JOBS[name]({ page, ok, phone, half });
    } catch (e) { ok(false, `${name}: stopped by ${String(e.message || e).split('\n')[0]}`); }
    ok(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`); await cx.close(); console.log(`\n${name}${['play', 'motion'].includes(name) ? ` (${half + 1}/2)` : ''} at ${w} px, ${((Date.now() - t0) / 1000).toFixed(0)} s\n${lines.join('\n')}`);
  }
}));
for (const b of Object.values(browsers)) await (await b).close(); S.close();
console.log(bad ? `\n${bad} of ${all} FAILED` : `\nALL ${all} PASS`); process.exit(bad ? 1 : 0);
