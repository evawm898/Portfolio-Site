#!/usr/bin/env node
// verify-page.mjs — Field Notes No. 05, "Needle by Needle" (/knitting-machines.html), in a real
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
//     the cam track and stitch length stay hidden (Eva, Dec 6);
//   * Animation 2: changing a needle's action replays the pass and the result names the new action;
//   * Animation 4: each mode changes the drawing; plating disables the carrier count;
//   * Diagrams D / D2: a station zooms the drawing (viewBox) and opens its card; "Whole path" comes back;
//   * Animation 5: the readout is "revolutions: N · courses: 4N"; Seamless zones narrows the zone's courses;
//   * Animation 6: the scrubber pauses and picks the step; the last step chip shows the fully fashioned edge;
//   * Diagram F: each pairing names its beds; Diagram E: the dial toggles;
//   * Animation 7: the needle map shows the upper beds on 4 beds and "no upper bed" (half the loops) on 2; the ghost sweater is drawn; the scrubber reaches the join;
//   * §04 notation: each action draws its chart cell, the right number of passes (automatic transfers
//     counted) and its fabric, face and back; the 8 × 6 chart: presets, clicks, keys, edge refusal;
//   * §05 bed order: jersey / reverse / rib / tube / garter passes (transfers only for garter), both faces;
//   * §12 start/finish: the yarn-in, hold-down and waste drawings; cast-on, V-bed set-up and bind-off strips,
//     marked as their players reach them; the bind-off chart runs clean; 2D fallbacks without WebGL;
//   * §13 increases and floats: tuck / split / kickback through the simulator (pass counts, which one knits
//     an empty needle, the holes ringed), the shared clock marking each strip, floats behind / in front;
//   * §14 colour: stripes / intarsia / jacquard (float and birdseye backs) / plating swatches and carrier
//     plans; "Watch … in Animation 4" sets that animation's mode and scrolls to it;
//   * §15 faults: six cards; the simulator's verdicts on the ladder / stack / short-row charts; "Show it"
//     pauses the named animation at its frame (Animation 1 with take-down off);
//   * sticky index: the hero list and the bar list all 19 sections in order; the bar sticks, marks the section
//     jumped to or scrolled into, keeps that link in view, and the section heading clears it;
//   * calculator: needles per bed = gauge x width, x beds; glossary: terms wrapped in every section 01–18,
//     hover (or tap on the phone) opens the definition from section 19, Escape closes it;
//   * colour: no drawing names a hex colour; SVG text is only ink / dim / petrol (or ground on a petrol
//     control fill) — the companions are never text.
// All of the above runs with WebGL off, so it checks the 2D drawings (the fallback). Then, with software
// WebGL, the 3D views: each shown in place of its 2D drawing and drawn, labels in the text tokens,
// passive yarn petrol and active yarn light teal, Reset views, no errors, no horizontal scroll.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright');
const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const server = http.createServer((q, r) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }).listen(0);
const url = `http://localhost:${server.address().port}/knitting-machines.html`;
// the 2D drawings: what a browser without WebGL shows, and the state the 3D views are drawn from.
// The 3D views (knitting-machines-3d.js) get their own pass at the end, with software WebGL.
const b = await chromium.launch({ executablePath: findChromium(), args: ['--disable-webgl', '--disable-3d-apis'] });
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const open = async (w, h, extra = {}) => {
  const page = await b.newPage({ viewport: { width: w, height: h }, ...extra });
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(url); await page.waitForTimeout(500);
  // the site scrolls smoothly; the page is long enough that a smooth jump outlasts the settle time
  await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });
  return { page, errs };
};
const PLAYERS = { cycle: '[data-km="cycle"]', actions: '[data-km="actions"]', hold: '.km-hold__hold', transfer: '.km-hold__xfer', carrier: '[data-km="carrier"]', pathFlat: '[data-km="path-flat"]', pathCirc: '[data-km="path-circ"]', sideTension: '[data-km="side-tension"]', circ: '[data-km="circ"]', twobed: '[data-km="twobed"]', garment: '[data-km="garment"]', weftwarp: '[data-km="weftwarp"]', caston: '[data-sf-caston]', bindoff: '[data-sf-bindoff]', increase: '[data-inc-fig]' };
const st = (page, n) => page.evaluate(n => { const p = window.__km[n]; return { t: p.t, playing: p.playing, frames: p.frames }; }, n);
const settle = page => page.waitForTimeout(700);

for (const [w, h] of [[1280, 900], [390, 844]]) {
  const phone = w < 600;
  const { page, errs } = await open(w, h, phone ? { hasTouch: true, isMobile: true } : {});
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px no horizontal page scroll`);
  const empty = await page.$$eval('[data-km] svg:not(.km3-labels)', ss => ss.filter(s => !s.innerHTML.trim()).length);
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
  // the cam track and stitch length are hidden for now (Eva, Dec 6)
  ok(await page.$eval('.km-cycle__side', e => e.hidden && !e.getBoundingClientRect().height), `${w}px Animation 1: the cam track is hidden`);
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
  const svgOf = () => page.$eval('[data-km-carrier-2d] svg', s => s.innerHTML);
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
  // Animation 5
  await page.$eval('[data-km="circ"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  await page.evaluate(() => { window.__km.circ.pause(); window.__km.circ.seek(0.45); });
  const ro = await page.$eval('[data-km-circ-out]', e => e.textContent);
  const mm = ro.match(/revolutions: (\d+) · courses: (\d+)/);
  ok(mm && +mm[2] === 4 * +mm[1] && +mm[1] === 4, `${w}px Animation 5: readout "${ro}"`);
  const rxOf = () => page.$eval('[data-km-circ-2d] svg', s => { const xs = [...s.querySelectorAll('path')].map(p => p.getAttribute('d')).filter(d => / 0 0 0 /.test(d)).map(d => +d.match(/A([\d.]+),/)[1]); return Math.min(...xs); });
  const rx0 = await rxOf();
  await page.click('[data-km-zones]'); await page.evaluate(() => window.__km.circ.seek(0.55));
  const rx1 = await rxOf(), cap5 = await page.$eval('[data-km-circ-cap]', e => e.textContent);
  ok(rx1 < rx0 * 0.85 && /miss/.test(cap5) && await page.$eval('[data-km-zones]', e => e.getAttribute('aria-pressed')) === 'true', `${w}px Animation 5: seamless zones cinch the tube (narrowest course ${rx0} -> ${rx1})`);
  await page.click('[data-km-zones]');
  // Animation 6
  await page.$eval('[data-km="twobed"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  await page.$eval('[data-km-twobed-scrub]', e => { e.value = '300'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const cur6 = await page.$$eval('[data-km-twobed-steps] button[aria-current="true"]', bs => bs.map(b => b.textContent));
  ok(!(await st(page, 'twobed')).playing && cur6.join() === '3 Front withdraws', `${w}px Animation 6: the scrubber pauses and picks step 3 (${cur6})`);
  await page.click('[data-km-twobed-steps] button[data-step="5"]');
  ok((await st(page, 'twobed')).t >= 0.6 && /decreases so far/.test(await page.$eval('[data-km-twobed-2d] svg', s => s.textContent)) && /Fully fashioned/.test(await page.$eval('[data-km-twobed-out]', e => e.textContent)), `${w}px Animation 6: the last step shows the edge stepping in`);
  // Diagram F
  await page.$eval('[data-km="xbed"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  await page.click('[data-km-xbed="face1"]');
  const f1t = await page.$eval('[data-km-xbed-out]', e => e.textContent);
  await page.click('[data-km-xbed="face2"]');
  const f2t = await page.$eval('[data-km-xbed-out]', e => e.textContent);
  ok(/front lower bed knits[^]*back upper/.test(f1t) && /back lower bed with the front upper/.test(f2t), `${w}px Diagram F: each tube face names its pair of beds`);
  // Animation 7
  await page.$eval('[data-km="garment"]', e => e.scrollIntoView({ block: 'center' })); await settle(page);
  await page.evaluate(() => { window.__km.garment.pause(); window.__km.garment.seek(0.4); });
  const gs = () => page.$eval('svg.km-garment__map', s => { const t = s.textContent; const m = t.match(/front (?:lower|bed)\s*(\d+) loops/); return { front: m ? +m[1] : -1, none: (t.match(/no upper bed/g) || []).length, upper: /front upper/.test(t), ghost: /THE SWEATER SO FAR/i.test(t) && /left sleeve/.test(t) }; });
  const g4 = await gs();
  await page.click('[data-km-beds="2"]'); const g2 = await gs();
  const lens2 = await page.$eval('[data-km-lens-cap]', e => e.textContent);
  ok(g4.upper && g4.none === 0 && g4.ghost && g2.none === 2 && !g2.upper && g2.front > 0 && g2.front * 2 <= g4.front + 2 && /half gauge/.test(lens2), `${w}px Animation 7: 4-bed shows the upper beds and every needle (${g4.front} front loops); 2-bed has no upper beds and half the loops (${g2.front})`);
  await page.click('[data-km-beds="4"]');
  await page.$eval('[data-km-garment-scrub]', e => { e.value = '450'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const cur7 = await page.$$eval('[data-km-garment-steps] button[aria-current="true"]', bs => bs.map(b => b.textContent));
  const out7 = await page.$eval('[data-km-garment-out]', e => e.textContent), meta7 = await page.$eval('[data-km-garment-meta]', e => e.textContent);
  ok(cur7.join() === 'Join' && /upper bed|rack|handed back down/.test(out7) && /carrier|transfer|rack/i.test(meta7) && !(await st(page, 'garment')).playing, `${w}px Animation 7: the scrubber reaches the join, loops travel by the upper beds`);
  await page.click('[data-km-garment-steps] button[data-step="6"]');
  ok(/Bind-off/.test(await page.$eval('[data-km-garment-out]', e => e.textContent)), `${w}px Animation 7: the stage chips reach the bind-off`);
  // Diagram E
  const three0 = await page.$eval('[data-km="three"] svg', s => s.innerHTML);
  await page.$eval('[data-km="three"]', e => e.scrollIntoView({ block: 'center' }));
  await page.click('[data-km-dial]');
  ok(three0 !== await page.$eval('[data-km="three"] svg', s => s.innerHTML) && await page.evaluate(() => window.__km.three.dial === false), `${w}px Diagram E: the dial toggles`);
  // calculator
  await page.$eval('[data-km="calc"]', e => e.scrollIntoView({ block: 'center' }));
  await page.selectOption('[data-km-gauge]', '15'); await page.selectOption('[data-km="calc"] [data-km-beds]', '4');
  await page.$eval('[data-km-width]', e => { e.value = '80'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const calc = await page.evaluate(() => window.__km.calc), ctext = await page.$eval('[data-km-calc-out]', e => e.textContent);
  ok(calc.perBed === 1200 && calc.total === 4800 && /1,200/.test(ctext) && /4,800/.test(ctext), `${w}px calculator: E15 x 80 in = 1,200 a bed, 4,800 on 4 beds`);
  // §04 · one stitch, three ways: each action draws its chart cell, its passes and its fabric
  {
    const want = { K: 1, P: 2, T: 1, M: 1, X: 2, L: 3, R: 3 };
    for (const [a, n] of Object.entries(want)) {
      await page.click(`[data-km="notation"] [role="tab"][data-act="${a}"]`);
      const r = await page.evaluate(() => {
        const el = document.querySelector('[data-km="notation"]');
        return { st: window.__km.howto.notation.state, pass: el.querySelectorAll('[data-nt-passes] svg').length,
          chart: !!el.querySelector('[data-nt-chart] rect[stroke="var(--petrol-bright)"]'), hi: el.querySelectorAll('[data-nt-fab] .is-hi').length,
          say: [...el.querySelectorAll('[data-nt-say]')].filter(p => !p.hidden).map(p => p.dataset.ntSay).join(),
          sel: el.querySelector('[role="tab"][aria-selected="true"]').dataset.act };
      });
      ok(r.st.act === a && r.pass === n && r.chart && r.hi >= 1 && r.say === a && r.sel === a, `${w}px notation ${a}: ${r.pass} pass diagram(s) (want ${n}), cell outlined, ${r.hi} loop marked, its text shown`);
    }
    const before = await page.$eval('[data-nt-fab]', s => s.innerHTML);
    await page.click('[data-km="notation"] [data-nt-side="back"]');
    ok(await page.$eval('[data-nt-fab]', (s, b) => s.innerHTML !== b && s.innerHTML.includes('scale(-1,1)'), before), `${w}px notation: Back shows the fabric mirrored`);
    await page.click('[data-km="notation"] [data-nt-side="face"]');
    await page.focus('[data-km="notation"] [role="tab"][data-act="R"]');
    await page.keyboard.press('ArrowLeft');
    ok(await page.evaluate(() => window.__km.howto.notation.state.act === 'L' && document.activeElement.dataset.act === 'L'), `${w}px notation: arrow keys move between actions`);
    // the 8 × 6 chart: presets give the passes a machine needs (automatic transfers counted)
    const mc = () => page.evaluate(() => window.__km.howto.minichart.state);
    const passes = { jersey: 6, rib: 7, garter: 11, eyelet: 9, cable: 9 };
    for (const [n, want2] of Object.entries(passes)) {
      await page.selectOption('[data-mc-preset]', n);
      const s = await mc();
      ok(s.passes === want2, `${w}px chart preset ${n}: ${s.passes} carriage passes (want ${want2})`);
    }
    await page.selectOption('[data-mc-preset]', 'eyelet');
    ok((await mc()).warn === 2, `${w}px chart eyelets: two empty needles flagged`);
    await page.selectOption('[data-mc-preset]', 'jersey');
    ok((await mc()).warn === 0 && (await page.$$('[data-mc-grid] .km-mc__cell')).length === 48, `${w}px chart: 48 cells, jersey raises no warnings`);
    // click a cell with a tool; then the keyboard: arrow keys and a letter
    await page.click('[data-mc-tool="M"]');
    await page.click('[data-mc-grid] [data-r="1"][data-k="3"]');
    let s = await mc();
    ok(s.chart[1][3] === 'M' && s.floats === 1 && s.cur.r === 1 && s.cur.k === 3, `${w}px chart: a click writes the tool (a miss: one float)`);
    await page.focus('[data-mc-grid] [data-r="1"][data-k="3"]');
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('t');
    s = await mc();
    ok(s.chart[2][3] === 'T' && s.cur.r === 2 && s.tool === 'T', `${w}px chart: arrow keys move, a letter writes (T at row 3)`);
    await page.click('[data-mc-tool="L"]');
    await page.click('[data-mc-grid] [data-r="0"][data-k="0"]');
    ok(await page.$eval('[data-mc-warn]', e => /edge/.test(e.textContent)), `${w}px chart: a move off the bed's edge is refused, and says so`);
    const hiRow = await page.$eval('[data-mc-row]', e => e.textContent);
    ok(hiRow === 'Row 1' && (await page.$$('[data-mc-fab] .is-hi')).length >= 1 && (await page.$$('[data-mc-passes] svg')).length >= 1, `${w}px chart: the passes and the swatch follow the chosen cell (${hiRow})`);
    await page.click('[data-mc-side="back"]');
    ok((await mc()).back && await page.$eval('[data-mc-fab]', e => e.innerHTML.includes('scale(-1,1)')), `${w}px chart: Back mirrors the swatch`);
    await page.click('[data-mc-side="face"]');
  }
  // §05 · which bed, in what order: each structure's passes, and transfers only where the loops change bed
  {
    const bo = await page.evaluate(() => window.__km.howto.bedorder.rows);
    const want = { jersey: [1, 0], reverse: [1, 0], rib: [1, 0], tube: [2, 0], garter: [2, 1] };
    for (const [k, [p, x]] of Object.entries(want)) ok(bo[k] && bo[k].passes === p && bo[k].transfers === x * 3, `${w}px bed order ${k}: ${bo[k] && bo[k].passes} pass diagram(s), ${bo[k] && bo[k].transfers} transfer passes over 4 rows (want ${p}, ${x * 3})`);
    const fabs = await page.$$eval('[data-km="bedorder"] [data-bo-face], [data-km="bedorder"] [data-bo-back]', ss => ss.filter(s => s.querySelectorAll('path').length > 20).length);
    ok(fabs === 10, `${w}px bed order: face and back drawn for all five (${fabs}/10)`);
    ok(await page.$$eval('#bed-order a[href="#two-bed"], #bed-order a[href="#four-bed"]', a => a.length) === 2, `${w}px bed order: the tube links forward to two-bed and four-bed`);
  }
  // §12 · starting and finishing: the drawings, the pass strips that follow the players, the 2D fallbacks
  {
    const sf = await page.evaluate(() => window.__km.howto.startfinish.counts);
    ok(sf.caston === 3 && sf.zigzag === 3 && sf.bindoff === 3, `${w}px start/finish: cast-on, V-bed set-up and bind-off strips drawn (${sf.caston}, ${sf.zigzag}, ${sf.bindoff}; want 3 each)`);
    ok(sf.bindWarn === 0 && sf.bindLoops === 23, `${w}px start/finish: the bind-off chart runs clean (${sf.bindWarn} warnings, ${sf.bindLoops} loops; want 0, 23)`);
    const figs = await page.evaluate(() => ['[data-sf-yarnin="in"]', '[data-sf-yarnin="out"]', '[data-sf-hold]', '[data-sf-waste]', '[data-sf-bindoff] [data-sf-2d] svg'].map(q => document.querySelector(q).querySelectorAll('path, rect, circle').length));
    ok(figs.every(n => n > 12), `${w}px start/finish: yarn-in, hold-down, waste and bind-off drawings rendered (${figs.join(', ')} shapes)`);
    ok(await page.$$eval('#start-finish [data-sf-2d]', es => es.every(e => !e.hidden)), `${w}px start/finish: without WebGL the 2D fallbacks show`);
    const hi = await page.evaluate(() => {
      const P = window.__km.howto.startfinish.players, on = q => [...document.querySelectorAll(q + ' .km-pass')].map(f => f.classList.contains('is-on') ? 1 : 0).join('');
      P.caston.pause(); P.bindoff.pause();
      P.caston.seek(0.5); const c = on('[data-sf-caston-passes]'), cc = document.querySelector('[data-sf-cap-caston]').textContent;
      P.bindoff.seek(0.93 / 7 * 2.85); const k = on('[data-sf-bindoff-passes]'), kc = document.querySelector('[data-sf-cap-bindoff]').textContent;
      P.bindoff.seek(0.93 / 7 * 2.1); const m = on('[data-sf-bindoff-passes]');
      P.bindoff.seek(1); const d = document.querySelector('[data-sf-cap-bindoff]').textContent;
      return { c, cc, k, kc, m, d };
    });
    ok(hi.c === '010' && /^Pass 2/.test(hi.cc), `${w}px start/finish: the cast-on strip for the pass playing is marked (${hi.c}) and the caption follows`);
    ok(hi.k === '100' && /Stitch 3 of 7: needle 4 knits/.test(hi.kc) && hi.m === '010' && /tail is pulled through/.test(hi.d), `${w}px start/finish: the bind-off strips and caption follow the chain (${hi.k}, ${hi.m}: ${hi.kc})`);
    const fn = await page.evaluate(() => [...document.querySelectorAll('#start-finish .km-fn a')].map(a => a.getAttribute('href')).filter(h => !document.querySelector(h)));
    ok(fn.length === 0 && (await page.$$('#start-finish .km-fn')).length >= 16, `${w}px start/finish: every note number links to a note (${fn.length} broken)`);
    ok(await page.$eval('#start-finish .km-n', e => e.textContent) === '12' && await page.$eval('#shaping-floats .km-n', e => e.textContent) === '13' && await page.$eval('#colour .km-n', e => e.textContent) === '14' && await page.$eval('#faults .km-n', e => e.textContent) === '15' && await page.$eval('#warp .km-n', e => e.textContent) === '16' && await page.$eval('#glossary .km-n', e => e.textContent) === '19', `${w}px numbering: start/finish 12, increases 13, colour 14, faults 15, warp 16, glossary 19`);
    // §13 increases and floats
    const sh = await page.evaluate(() => window.__km.howto.shaping);
    ok(sh.counts.tuck.passes === 4 && sh.counts.split.passes === 2 && sh.counts.kick.passes === 4, `${w}px increases: tuck 4 passes, split 2, kickback 4 (${sh.counts.tuck.passes}, ${sh.counts.split.passes}, ${sh.counts.kick.passes})`);
    ok(!sh.counts.tuck.warn.length && !sh.counts.split.warn.length && sh.counts.kick.warn.join() === 'empty', `${w}px increases: only the kickback knits an empty needle (${JSON.stringify([sh.counts.tuck.warn, sh.counts.split.warn, sh.counts.kick.warn])})`);
    ok(sh.floats.back.every(x => x === 'back') && sh.floats.front.every(x => x === 'face') && sh.floats.front.length === 3 && sh.floats.back.length === 3, `${w}px floats: a back miss floats behind, a front miss in front (${JSON.stringify(sh.floats)})`);
    ok(await page.$$eval('[data-float="front"] [data-float-pass] .km-pass', f => f.length) === 2 && await page.$$eval('[data-float="back"] [data-float-pass] .km-pass', f => f.length) === 1, `${w}px floats: a front miss transfers the loops first; a back miss on front loops needs no transfer`);
    for (const sel of ['[data-inc="tuck"] [data-inc-fab] svg', '[data-inc="split"] [data-inc-fab] svg', '[data-inc="kick"] [data-inc-fab] svg', '[data-float="front"] [data-float-face]', '[data-float="back"] [data-float-back]', '[data-float="back"] [data-float-face]']) {
      const nn = await page.$eval(sel, s => s.querySelectorAll('path, ellipse').length);
      ok(nn > 12, `${w}px increases/floats: ${sel} drawn (${nn} shapes)`);
    }
    ok(await page.$$eval('[data-inc-fab] ellipse', es => es.length) === 2, `${w}px increases: the tuck and kickback holes are ringed, the split's is not`);
    const incAt = async T => page.evaluate(T => {
      const P = window.__km.howto.shaping.players.increase; P.pause(); P.seek(T);
      const on = k => [...document.querySelectorAll(`[data-inc="${k}"] [data-inc-strip] .km-pass`)].map(f => f.classList.contains('is-on') ? 1 : 0).join('');
      return { tuck: on('tuck'), split: on('split'), kick: on('kick'), done: document.querySelector('[data-inc="split"]').classList.contains('is-done'), cap: document.querySelector('[data-inc="tuck"] [data-inc-cap]').textContent, big: document.querySelector('[data-inc="kick"] [data-inc-big]').innerHTML.length };
    }, T);
    const i1 = await incAt(0.1), i3 = await incAt(0.6), i4 = await incAt(0.9);
    ok(i1.tuck === '1000' && i1.split === '10' && !i1.done && i1.big > 200, `${w}px increases: at the start, pass 1 of each is marked (${i1.tuck} ${i1.split})`);
    ok(i3.tuck === '0010' && i3.split === '01' && i3.done, `${w}px increases: by slot 3 the split is done, the tuck racks (${i3.tuck} ${i3.split} done ${i3.done})`);
    ok(i4.tuck === '0001' && i4.kick === '0001' && /tucks/.test(i4.cap), `${w}px increases: slot 4 fills the needle (${i4.tuck}, "${i4.cap.slice(0, 40)}")`);
    ok(await page.$eval('#two-bed .km-shape2', e => !!e.querySelector('a[href="#shaping-floats"]')), `${w}px increases: the two-bed widening bullet links to section 13`);
    // §14 colour
    const co = await page.evaluate(() => window.__km.howto.colour.counts);
    ok(co.stripes.floats[0] === 0 && co.intarsia.floats[0] === 0 && co.plating.floats[0] === 0 && co.jacquard.floats.every(n => n > 0) && Object.values(co).every(c => c.warn.every(n => n === 0)), `${w}px colour: floats only in jacquard, no warnings (${JSON.stringify(co)})`);
    const csh = await page.$$eval('#colour [data-col-face], #colour [data-col-back], #colour [data-col-bird]', ss => ss.map(s => s.querySelectorAll('path').length));
    ok(csh.length === 9 && csh.every(n => n > 40), `${w}px colour: nine swatches drawn (${csh.join(' ')})`);
    const pl = await page.$$eval('#colour [data-col-plan]', ss => ss.map(s => ({ ab: [...s.querySelectorAll('text')].filter(t => t.textContent === 'A+B').length, sq: s.querySelectorAll('rect').length })));
    ok(pl.length === 4 && pl[0].sq === 4 && pl[1].sq === 0 && pl[3].ab === 4 && pl[2].sq === 4, `${w}px colour: carrier plans (parked squares 4/0/4, plating A+B on every pass) (${JSON.stringify(pl)})`);
    await page.click('[data-col-watch="intarsia"]'); await settle(page);
    const wt = await page.evaluate(() => ({ on: document.querySelector('[data-km="carrier"] [data-km-mode="intarsia"]').getAttribute('aria-pressed'), top: document.querySelector('[data-km="carrier"]').getBoundingClientRect().top }));
    ok(wt.on === 'true' && wt.top > 40 && wt.top < 80, `${w}px colour: "Watch intarsia" sets Animation 4 to intarsia and scrolls it to just under the section index (${JSON.stringify(wt)})`);
    await page.click('[data-km="carrier"] [data-km-mode="stripes"]');
    // §15 what goes wrong
    const fc = await page.evaluate(() => window.__km.howto.faults.counts);
    ok(fc.ladder.join() === 'empty' && fc.stack.length >= 1 && fc.lift.length === 0, `${w}px faults: the simulator's own verdicts (ladder restarts on an empty needle, stacked tucks warned, short rows clean) (${JSON.stringify(fc)})`);
    ok(await page.$$eval('#faults [data-fault]', a => a.length) === 6 && await page.$$eval('#faults [data-fault-show]', a => a.length) === 6, `${w}px faults: six cards, each with a Show it button`);
    ok(await page.$$eval('#faults [data-fault-sw]', ss => ss.every(s => s.querySelectorAll('path').length > 40)), `${w}px faults: the three drawings render`);
    ok(/needle 3 now holds 4 loops/.test(await page.$eval('[data-fault="stack"] [data-fault-warn]', e => e.textContent)), `${w}px faults: the stacked-loop card prints the simulator's warning`);
    await page.click('[data-fault="takedown"] [data-fault-show]'); await settle(page);
    const ft = await page.evaluate(() => ({ td: document.querySelector('[data-km-takedown]').getAttribute('aria-pressed'), t: window.__km.cycle.t, playing: window.__km.cycle.playing, top: document.querySelector('[data-km="cycle"]').getBoundingClientRect().top }));
    ok(ft.td === 'true' && Math.abs(ft.t - 0.4) < 0.01 && !ft.playing && ft.top < 900, `${w}px faults: "Show it" on take-down switches it off in Animation 1, paused at the frame (${JSON.stringify(ft)})`);
    await page.click('[data-km-takedown]');
    await page.click('[data-fault="lift"] [data-fault-show]'); await settle(page);
    const fh = await page.evaluate(() => ({ t: window.__km.hold.t, playing: window.__km.hold.playing }));
    ok(Math.abs(fh.t - 0.85) < 0.01 && !fh.playing, `${w}px faults: "Show it" on short rows pauses Animation 3 at its frame (${JSON.stringify(fh)})`);
    const fn15 = await page.evaluate(() => [...document.querySelectorAll('#faults .km-fn a')].map(a => a.getAttribute('href')).filter(h => !document.querySelector(h)));
    ok(fn15.length === 0 && (await page.$$('#faults .km-fn')).length >= 12, `${w}px faults: every note number links to a note (${fn15.length} broken)`);
    const fn14 = await page.evaluate(() => [...document.querySelectorAll('#colour .km-fn a')].map(a => a.getAttribute('href')).filter(h => !document.querySelector(h)));
    ok(fn14.length === 0 && (await page.$$('#colour .km-fn')).length >= 8, `${w}px colour: every note number links to a note (${fn14.length} broken)`);
    const fn13 = await page.evaluate(() => [...document.querySelectorAll('#shaping-floats .km-fn a')].map(a => a.getAttribute('href')).filter(h => !document.querySelector(h)));
    ok(fn13.length === 0 && (await page.$$('#shaping-floats .km-fn')).length >= 8, `${w}px increases: every note number links to a note (${fn13.length} broken)`);
  }
  // sticky section index (and the hero list): every numbered section, in order, numbers matching
  const ix = await page.evaluate(() => {
    const secs = [...document.querySelectorAll('section.tx-topic')].filter(s => s.querySelector('.km-n')).map(s => [s.id, s.querySelector('.km-n').textContent]);
    const read = sel => [...document.querySelectorAll(sel)].map(a => [a.getAttribute('href').slice(1), a.querySelector('.n').textContent]);
    const same = l => JSON.stringify(l.filter(([id]) => id !== 'sources')) === JSON.stringify(secs) && l.some(([id]) => id === 'sources');
    return { n: secs.length, toc: same(read('.tx-toc__list a')), bar: same(read('.km-index__list a')) };
  });
  ok(ix.n === 19 && ix.toc && ix.bar, `${w}px index: the hero list and the sticky bar both list all ${ix.n} sections in order with their numbers, plus Sources`);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); });
  await page.waitForTimeout(300);
  const ix0 = await page.evaluate(() => document.querySelectorAll('.km-index [aria-current]').length);
  await page.evaluate(() => document.querySelector('.km-index a[href="#faults"]').click());
  await page.waitForTimeout(400);
  const ix1 = await page.evaluate(() => { const n = document.querySelector('.km-index').getBoundingClientRect(), h = document.querySelector('#faults h2').getBoundingClientRect(), l = document.querySelector('.km-index__list'), a = l.querySelector('[aria-current]'); return { top: n.top, bottom: n.bottom, h2: h.top, cur: a && a.getAttribute('href'), seen: !!a && a.offsetLeft - l.offsetLeft >= l.scrollLeft - 1 && a.offsetLeft - l.offsetLeft + a.offsetWidth <= l.scrollLeft + l.clientWidth + 1 }; });
  ok(ix0 === 0 && ix1.top === 0 && ix1.cur === '#faults' && ix1.seen && ix1.h2 >= ix1.bottom, `${w}px index: sticks to the top, marks the section jumped to, keeps its link in view, and the heading clears the bar (${JSON.stringify(ix1)})`);
  await page.evaluate(() => scrollBy(0, document.querySelector('#warp').getBoundingClientRect().top - 60));
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.querySelector('.km-index [aria-current]')?.getAttribute('href')) === '#warp', `${w}px index: scrolling on moves the mark to the next section`);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = ''; });
  // glossary
  const gl = await page.evaluate(() => ({ g: window.__km.glossary.wrapped, ids: new Set([...document.querySelectorAll('.km-term')].map(e => e.dataset.term)).size, secs: ['#vocabulary', '#needle', '#actions', '#notation', '#bed-order', '#carrier', '#yarn-path', '#circular', '#two-bed', '#four-bed', '#side-by-side', '#start-finish', '#shaping-floats', '#colour', '#faults', '#warp', '#examples', '#reading-a-spec'].filter(s => !document.querySelector(s + ' .km-term')), hero: !!document.querySelector('.project__hero .km-term') }));
  ok(gl.g >= 100 && gl.ids >= 40 && gl.secs.length === 0 && gl.hero, `${w}px glossary: ${gl.g} terms wrapped, ${gl.ids} distinct, in every section (missing: ${gl.secs.join(' ') || 'none'})`);
  const term = await page.$('#four-bed .km-term[data-term="racking"], #four-bed .km-term');
  const tid = await term.evaluate(e => e.dataset.term);
  await term.scrollIntoViewIfNeeded();
  if (phone) await term.tap(); else await term.hover();
  await page.waitForTimeout(150);
  const tipT = await page.$eval('#km-tip', e => e.hidden ? '' : e.textContent), def = await page.$eval(`dt[data-term="${tid}"] + dd`, e => e.textContent.trim());
  ok(tipT.includes(def), `${w}px glossary: ${phone ? 'a tap' : 'hover'} on "${tid}" shows its definition`);
  await page.keyboard.press('Escape');
  ok(await page.$eval('#km-tip', e => e.hidden), `${w}px glossary: Escape closes it`);
  // colour
  const hex = await page.$$eval('[data-km] svg:not(.km3-labels)', ss => ss.filter(s => /#[0-9a-fA-F]{3,6}\b/.test(s.innerHTML.replace(/url\(#[^)]+\)|id="[^"]*"|href="#[^"]*"/g, '').replace(/fill="#fff"|fill="#000"|stroke="#000"/g, ''))).length);
  ok(hex === 0, `${w}px colour: no drawing names a hex colour (${hex})`);
  const fills = await page.$$eval('[data-km] svg:not(.km3-labels) text', ts => [...new Set(ts.map(t => t.getAttribute('fill')))]);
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
  for (const n of ['circ', 'twobed', 'garment']) {
    await rm.$eval(PLAYERS[n], e => e.scrollIntoView({ block: 'center' })); await settle(rm);
    await rm.click(`${PLAYERS[n]} [data-km-play]`); await rm.waitForTimeout(400);
    ok((await st(rm, n)).playing, `${w}px reduced motion: ${n} Play still plays when pressed`);
  }
  ok(e2.length === 0, `${w}px reduced motion: no page errors`);
  await rm.close();
}
await b.close();

// ---- the 3D views, with software WebGL (SwiftShader). Per width: every 3D view is shown in place of
// its 2D drawing and has drawn something (more than a few colours on its canvas); labels are in the
// ink / dim / petrol tokens (by class, not by fill); the passive / active yarns are petrol and light
// teal; Reset views brings a dragged view home; the yarn of Animations 1 and 2 never jumps between
// frames (Eva, Dec 6: one continuous, flowing yarn); no page errors, no horizontal page scroll.
const b3 = await chromium.launch({ executablePath: findChromium(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [w, h] of [[1280, 900], [390, 844]]) {
  const page = await b3.newPage({ viewport: { width: w, height: h } });
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(url); await page.waitForTimeout(1500);
  for (const sel of Object.values(PLAYERS)) { await page.$eval(sel, e => e.closest('[data-km]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(700); }
  const R3 = await page.evaluate(() => {
    const hosts = [...document.querySelectorAll('.km-3d[data-km3d]')].map(hh => {
      const c = hh.querySelector('canvas'); let n = 0;
      if (c && c.width) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const s = new Set(); for (let i = 0; i < d.length; i += 4 * 97) s.add(d[i] >> 4 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4) << 8); n = s.size; }
      return { id: hh.dataset.km3d, hidden: hh.hidden || !hh.getBoundingClientRect().width, colours: n };
    });
    const twoD = ['[data-km-actions-2d]', '[data-km-hold-2d]', '[data-km-carrier-2d]', '[data-km-circ-2d]', '[data-km-twobed-2d]', '[data-km-garment-2d]', '[data-km-compound-2d]', '[data-sf-2d]'].map(q => [...document.querySelectorAll(q)].every(e => e.hidden)).every(Boolean) && document.querySelector('svg.km-cycle__needle').hidden;
    const labCol = [...new Set([...document.querySelectorAll('.km3-labels text')].map(t => getComputedStyle(t).fill))];
    const tok = ['--ink', '--ink-dim', '--petrol-bright'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
    const sw = [...document.querySelectorAll('[data-km3d-sw]')].map(e => e.dataset.km3dSw + '=' + getComputedStyle(e).backgroundColor);
    return { hosts, twoD, labCol, tok, sw, scroll: document.documentElement.scrollWidth <= innerWidth };
  });
  const blank = R3.hosts.filter(x => x.hidden || x.colours < 8);
  ok(R3.hosts.length >= 21 && blank.length === 0, `${w}px 3D: all ${R3.hosts.length} views shown and drawn${blank.length ? ' (not: ' + blank.map(x => x.id).join(', ') + ')' : ''}`);
  ok(R3.twoD, `${w}px 3D: the 2D drawings they replace are hidden`);
  const hex2rgb = hx => { const m = hx.replace('#', '').match(/../g); return m ? `rgb(${m.map(x => parseInt(x, 16)).join(', ')})` : hx; };
  const okCols = R3.tok.map(hex2rgb);
  ok(R3.labCol.length > 0 && R3.labCol.every(c => okCols.includes(c)), `${w}px 3D: label text only in ink / dim / petrol (${R3.labCol.join(' ')})`);
  ok(R3.sw.length > 0 && R3.sw.every(x => /^passive=rgb\(47, 163, 163\)$|^active=rgb\(95, 240, 220\)$/.test(x)), `${w}px 3D: passive yarn petrol, active yarn light teal (${[...new Set(R3.sw)].join(' ')})`);
  ok(R3.scroll, `${w}px 3D: no horizontal page scroll`);
  // drag the Animation 1 view, then Reset views brings it home (a mouse drag: desktop width only)
  if (w >= 600) {
  await page.$eval('[data-km3d="cycle-main"]', e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(600);
  const shot = () => page.$eval('[data-km3d="cycle-main"] canvas', c => c.toDataURL());
  await page.evaluate(() => { const p = window.__km.cycle; p.userPaused = true; p.pause(); p.seek(0.3); }); await page.waitForTimeout(400);
  const s0 = await shot();
  const bx = await page.$eval('[data-km3d="cycle-main"] canvas', c => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(bx.x, bx.y); await page.waitForTimeout(100); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(bx.x + 15 * i, bx.y + 3 * i); await page.waitForTimeout(30); } await page.mouse.up(); await page.waitForTimeout(800);
  const s1 = await shot();
  const hit = await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + (e.getAttribute('class') || '') : 'none'; }, bx);
  await page.click('[data-km="cycle"] [data-km3d-reset]'); await page.waitForTimeout(300);
  const s2 = await shot();
  ok(s1 !== s0 && s2 === s0, `${w}px 3D: a drag turns the Animation 1 view and Reset views brings it home (drag changed it: ${s1 !== s0}, reset matched: ${s2 === s0}, under the pointer: ${hit})`);
  }
  // the yarn flows: step Animations 1 and 2 through a pass in small steps and find the largest move
  // of any point of the smoothed yarn between one step and the next (a snap would be 3+ mm)
  if (w >= 600) {
    const J = await page.evaluate(async () => {
      const m = await import('./knitting-machines-3d.js'); const THREE = await import('three'); const P = m.P;
      const cfg = {
        'Animation 1': { xs: [...Array(9)].map((_, i) => (i - 4) * P), timing: { mode: 'sync' } },
        'Animation 2': { xs: [0, 1, 2, 3].map(i => (i - 1.5) * P), back: true, alternate: false, fabricMoves: false, actions: () => ['knit', 'tuck', 'miss', 'transfer'], timing: { mode: 'wave', t0: 0.08, delta: 0.17, dur: 0.42 } },
      };
      const out = {};
      for (const [name, c] of Object.entries(cfg)) {
        const row = m.knitRow(new THREE.Scene(), c); let worst = 0, at = 0;
        for (const pass of [0, 1]) {
          let prev = null;
          for (let t = 0; t <= 1.0001; t += 0.004) {
            const Y = row.build(row.model(pass, t)), cur = [m.yarnPath(Y.nw), m.yarnPath(Y.old)];
            if (prev) cur.forEach((B, k) => { const A = prev[k]; for (let i = 0; i < B.length; i += 2) { let mn = 1e9; for (const q of A) { const d = B[i].distanceToSquared(q); if (d < mn) mn = d; } if (mn > worst) { worst = mn; at = t; } } });
            prev = cur;
          }
        }
        out[name] = { worst: Math.sqrt(worst), at };
      }
      return out;
    });
    for (const [name, r] of Object.entries(J)) ok(r.worst < 1.8, `${w}px 3D: ${name} yarn moves smoothly, no snap between frames (largest step ${r.worst.toFixed(2)} mm at t=${r.at.toFixed(3)})`);
  }
  ok(errs.length === 0, `${w}px 3D: no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await page.close();
}
await b3.close(); server.close();
console.log(bad ? `\n${bad} FAILED` : '\nALL PASS');
process.exit(bad ? 1 : 0);
