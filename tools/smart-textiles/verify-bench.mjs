#!/usr/bin/env node
// verify-bench.mjs — The Bench (/smart-textiles-bench.html), a game for Field Notes No. 09.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/smart-textiles/verify-bench.mjs [--no-browser] [--negative-control] [--mutant=a,b]
//
// PART ONE, Node. Every formula the bench uses, restated HERE from the design doc (docs/smart-textiles-bench-design.md
// §3) and compared against smart-textiles-bench-physics.js — the study page's V20 discipline: a clause that read its
// expected value out of the module under test would only measure the module's consistency.
//   B1  the heater: R = Ω/m × L / N², I = V / (R + bank + cable + 2 joints), P = I²R, T = (P + gS·Ts + gO·Ta)/(gS + gO),
//       runtime = Wh ÷ (V_port × I), spacing = area ÷ length, cost — over 5 yarns × 5 layouts × 57 lengths × 3 × 4
//   B2  the checks: pass iff every restated condition holds; copper trips the bank at every length; solder on
//       stainless / carbon is an open joint; no build without fleece outward passes; every other yarn has a passing
//       build on the slider's own grid; each failing check names the concept the design doc gives it
//   B3  the meter on circuits with a closed-form answer: tips = leads + 2 metal contacts; a resistor; a source
//       through the 10 MΩ input; current through the mA shunt; the 400 mA fuse; continuity at 30 Ω; autorange and
//       6000-count formatting; OL past 40 MΩ
//   B4  contact: the power law k·p^-n on fabric, thread and skin, and the body hand to hand (2 contacts + 1 kΩ)
//   B5  ohms on a powered circuit never reads the resistor's value and always raises 'powered-ohm'; switched off it does
//   B6  the LED circuit: series current (Vc − Vf)/(Rcell + R + Rled + shunt + leads + contacts); the meter across the
//       resistor in a closed loop draws more than the LED did; Ω across the LED reads OL (0.5 V test < Vf)
//   B7  the garment: the trace end to end is 30 Ω/m × 0.3 m + contacts + leads; pressing the patch lowers it ≥ 2×
//   B8  coming back: a miss resets a concept to box 0 and makes it due next mission; passes climb 1, 3, 7, 15
//   B9  every journal line the page can write is reachable by explain() or a heater check, and scaleLine() places
//       a reading between the right two references
// PART TWO, Chromium, real pointer drags, 1280 × 900 and 390 × 844 (and the fold sizes for layout):
//   W1  no page errors; no sideways scroll at 1280, 890, 626, 466, 390
//   W2  drag red onto bank +, black onto bank −, dial V: the LCD and the read-out say 5.100 V; the task ticks
//   W3  tips together on Ω read 0.2 Ω (leads); REL brings them to 0.00
//   W4  both probes on the electrode patch, one held: the reading falls by ≥ 1.3× and the hint explains pressure
//   W5  dial mA across the bank: the fuse blows, mA then reads 0, "Fit a new fuse" appears, the journal records it
//   W6  the glove panel: a wrong build runs, fails, and says why; the right one passes; both are stored
//   W7  Ω across the panel's pads equals the restated R + leads + contacts; the measured-first star is earned
//   W8  amps in series at the open snap through the 10 A jack: the restated current, burden included
//   W9  progress and the journal survive a reload
//   W10 tap targets: every control at least 44 px tall at 390, 32 at 1280
// --negative-control plants a defect into a copy of a module, one at a time, and requires the named check to fail.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2), NO_BROWSER = args.includes('--no-browser');

// ---------------------------------------------------------------------------------------------
// the physics, restated (design doc §3). Numbers are the doc's table, typed again on purpose.
// ---------------------------------------------------------------------------------------------
const R_ = {
  V: 5.1, rBank: 0.15, rCable: 0.47, iTrip: 2.0, iAutoOff: 0.08, Wh: 5 * 3.7 * 0.85,
  gS: 0.25, Ts: 30, Ta: 0, C: 18, gOut: { bare: 0.12, tpu: 0.10, fleece: 0.03 },
  ohmPerM: { copper: 0.3, agcu: 10, steel: 30, carbon: 100, silver: 150 }, costPerM: { copper: 0.5, agcu: 2.5, steel: 1, carbon: 1.5, silver: 0.8 },
  insCost: { bare: 0, tpu: 2, fleece: 3 }, jointCost: { solder: 0.5, crimp: 1, snap: 1, pogo: 3 }, jointOhm: { solder: 0.01, crimp: 0.02, snap: 0.05, pogo: 0.1 },
  solder: { copper: 'yes', agcu: 'yes', steel: 'no', carbon: 'no', silver: 'poor' }, enamel: { copper: 1, agcu: 1 },
  area: 0.09 * 0.09, tLo: 38, tHi: 42, hours: 3, budget: 8, sMin: 4, sMax: 15, bus: 1,
  leads: 0.2, beep: 30, vIn: 10e6, mA: 1.8, mAFuse: 0.4, A10: 0.02, fs: 0.5,
  contact: { metal: [0.005, 0.5], thread: [0.8, 1], fabric: [1.5, 1], dry: [600e3, 1], sweaty: [40e3, 1] }, body: 1000,
  led: { V: 3, rc: 12, R: 68, vf: 1.9, rl: 10 },
};
const contact = (kind, p) => R_.contact[kind][0] * Math.pow(p, -R_.contact[kind][1]);
function restatedHeater(d) {
  const rho = R_.ohmPerM[d.yarn], N = d.lines, L = d.len;
  const rH = rho * L / (N * N);
  const jo = d.joint === 'solder' ? (R_.solder[d.yarn] === 'yes' ? 0.01 : R_.solder[d.yarn] === 'poor' ? 2 : Infinity) : R_.jointOhm[d.joint];
  const rT = rH + R_.rBank + R_.rCable + 2 * jo;
  const I = Number.isFinite(rT) ? R_.V / rT : 0;
  const live = Number.isFinite(jo) && I <= R_.iTrip ? I : 0;
  const P = live * live * rH, gO = R_.gOut[d.insulation];
  const T = (P + R_.gS * R_.Ts + gO * R_.Ta) / (R_.gS + gO);
  const port = (R_.V - live * R_.rBank) * live, hours = port > 0 ? R_.Wh / port : Infinity;
  const sp = R_.area / L * 1000, cost = R_.costPerM[d.yarn] * L + (N > 1 ? R_.bus : 0) + R_.insCost[d.insulation] + R_.jointCost[d.joint];
  const sealed = d.insulation !== 'bare';
  const ok = { joint: Number.isFinite(jo) && jo < 1, bank: Number.isFinite(jo) && I <= R_.iTrip && I >= R_.iAutoOff, temp: T >= R_.tLo && T <= R_.tHi, runtime: live > 0 && hours >= R_.hours, spacing: sp >= R_.sMin && sp <= R_.sMax,
    sweat: sealed || (!!R_.enamel[d.yarn]) || (N > 1 && d.yarn !== 'silver'), budget: cost <= R_.budget + 1e-9 };
  return { rH, I, P, T, hours, sp, cost, ok, pass: Object.values(ok).every(Boolean) };
}
const near = (a, b, tol = 1e-9) => (!Number.isFinite(a) && !Number.isFinite(b)) || Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---------------------------------------------------------------------------------------------
// PART ONE
// ---------------------------------------------------------------------------------------------
async function partOne(dir, ok) {
  const P = await import(pathToFileURL(path.join(dir, 'smart-textiles-bench-physics.js')).href + '?v=' + Math.random());
  const Tg = await import(pathToFileURL(path.join(dir, 'smart-textiles-bench-targets.js')).href + '?v=' + Math.random());
  const Rig = await import(pathToFileURL(path.join(dir, 'smart-textiles-bench-rig.js')).href + '?v=' + Math.random());
  const CTRL = fs.readFileSync(path.join(dir, 'smart-textiles-bench.js'), 'utf8');
  // B1, B2
  const bad1 = [], bad2 = [], passBy = {}, concepts = new Set();
  let nonFleecePass = 0, copperPass = 0, n = 0;
  for (const yarn of Object.keys(R_.ohmPerM)) for (const lines of [1, 2, 3, 4, 6]) for (let k = 0; k <= 56; k++) for (const insulation of ['bare', 'tpu', 'fleece']) for (const joint of ['solder', 'crimp', 'snap', 'pogo']) {
    const d = { yarn, lines, len: +(0.2 + 0.05 * k).toFixed(2), insulation, joint }; n++;
    const want = restatedHeater(d), got = P.heaterRun(d), chk = P.heaterChecks(d);
    if (!near(got.rHeater, want.rH) || !near(got.pHeater, want.P) || !near(got.tSS, want.T) || !near(got.runtimeH, want.hours) || !near(got.spacingMM, want.sp) || !near(got.cost, want.cost) || (!got.open && !near(got.I, want.I))) bad1.push(`${JSON.stringify(d)} R ${got.rHeater}/${want.rH} P ${got.pHeater}/${want.P} T ${got.tSS}/${want.T}`);
    for (const c of chk.checks) { if (c.pass !== want.ok[c.id]) bad2.push(`${JSON.stringify(d)} ${c.id} ${c.pass} vs ${want.ok[c.id]}`); if (!c.pass) concepts.add(c.concept); if (!c.why || c.why.length > 320) bad2.push(`${c.id} why missing or long`); }
    if (chk.pass !== want.pass) bad2.push(`${JSON.stringify(d)} pass ${chk.pass} vs ${want.pass}`);
    if (chk.pass) { (passBy[yarn] ||= 0); passBy[yarn]++; if (insulation !== 'fleece') nonFleecePass++; if (yarn === 'copper') copperPass++; }
    if ((yarn === 'steel' || yarn === 'carbon') && joint === 'solder' && chk.checks.find(c => c.id === 'joint').value !== 'open (OL)') bad2.push(`${yarn} solder not open`);
  }
  const copperTrips = [0.2, 1, 3].every(len => P.heaterChecks({ yarn: 'copper', lines: 1, len, insulation: 'fleece', joint: 'crimp' }).checks.find(c => c.id === 'bank').pass === false);
  ok('B1', !bad1.length, bad1.length ? `${bad1.length} of ${n} differ: ${bad1[0]}` : `${n} builds: R = Ω/m·L/N², I = V/(R+bank+cable+2 joints), P = I²R, T = (P+gS·Ts+gO·Ta)/(gS+gO), Wh ÷ W, spacing, cost all match`);
  const reach = ['agcu', 'steel', 'carbon', 'silver'].every(y => passBy[y] > 0);
  ok('B2', !bad2.length && copperTrips && nonFleecePass === 0 && copperPass === 0 && reach, bad2.length ? bad2[0] : `checks agree on ${n}; copper trips at every length; no unfleeced pass; passing builds per yarn ${JSON.stringify(passBy)}; concepts named: ${[...concepts].join(', ')}`);

  // B3 meter, closed forms
  const M = (mode, redJack = 'VΩmA', extra = {}) => ({ mode, redJack, rel: 0, fuseOK: true, ...extra });
  const pr = (node, surface = 'metal', press = 0.25) => ({ node, surface, press });
  const bad3 = [];
  const tips = P.measure({ nodes: ['TIPS'], parts: [] }, M('ohm'), { red: pr('TIPS'), black: pr('TIPS') });
  if (!near(tips.ohms, R_.leads + 2 * contact('metal', 0.25), 1e-6)) bad3.push(`tips ${tips.ohms}`);
  for (const Rv of [1, 47, 560, 3300, 1e5, 2.2e6, 3.9e7]) {
    const r = P.measure({ nodes: ['a', 'b'], parts: [{ kind: 'R', a: 'a', b: 'b', ohm: Rv }] }, M('ohm'), { red: pr('a'), black: pr('b') });
    const want = Rv + R_.leads + 2 * contact('metal', 0.25);
    if (!near(r.ohms, want, 1e-6)) bad3.push(`R ${Rv} read ${r.ohms}`);
    const rng = [600, 6e3, 60e3, 600e3, 6e6, 40e6].find(x => want < x);
    if (r.range !== rng) bad3.push(`R ${Rv} range ${r.range} vs ${rng}`);
    const dec = (rng / (rng >= 1e6 ? 1e6 : rng >= 1e3 ? 1e3 : 1)) >= 100 ? 1 : (rng / (rng >= 1e6 ? 1e6 : rng >= 1e3 ? 1e3 : 1)) >= 10 ? 2 : 3;
    const txt = (want / (rng >= 1e6 ? 1e6 : rng >= 1e3 ? 1e3 : 1)).toFixed(dec);
    if (r.display !== txt) bad3.push(`R ${Rv} display ${r.display} vs ${txt}`);
  }
  const big = P.measure({ nodes: ['a', 'b'], parts: [{ kind: 'R', a: 'a', b: 'b', ohm: 5e7 }] }, M('ohm'), { red: pr('a'), black: pr('b') });
  if (big.display !== 'OL') bad3.push(`50 MΩ reads ${big.display}, not OL`);
  const src = (V, rs) => ({ nodes: ['p', 'n'], parts: [{ kind: 'V', p: 'p', n: 'n', volts: V, ohm: rs }] });
  for (const [V, rs] of [[5.1, 0.15], [3, 12], [1.5, 1e5]]) {
    const r = P.measure(src(V, rs), M('V'), { red: pr('p'), black: pr('n') }), c2 = 2 * contact('metal', 0.25);
    const want = V * R_.vIn / (R_.vIn + rs + c2);
    if (!near(r.volts, want, 1e-9)) bad3.push(`V ${V}/${rs} read ${r.volts} vs ${want}`);
  }
  for (const [V, Rl] of [[3, 100], [5.1, 47], [1.2, 1000]]) {
    const c = { nodes: ['p', 'n', 'x'], parts: [{ kind: 'V', p: 'p', n: 'n', volts: V, ohm: 0.1 }, { kind: 'R', a: 'x', b: 'n', ohm: Rl }] };
    const r = P.measure(c, M('mA'), { red: pr('p'), black: pr('x') });
    const want = V / (0.1 + Rl + R_.mA + R_.leads + 2 * contact('metal', 0.25));
    if (!near(r.amps, want, 1e-9) || r.events.includes('fuse-blows')) bad3.push(`mA ${V}/${Rl} read ${r.amps} vs ${want}`);
  }
  const blow = P.measure(src(5.1, 0.15), M('mA'), { red: pr('p'), black: pr('n') });
  if (!blow.events.includes('fuse-blows') || blow.fuseOK !== false) bad3.push('mA across 5.1 V did not blow the fuse');
  const keep = P.measure({ nodes: ['p', 'n', 'x'], parts: [{ kind: 'V', p: 'p', n: 'n', volts: 3, ohm: 0.1 }, { kind: 'R', a: 'x', b: 'n', ohm: 10 }] }, M('mA'), { red: pr('p'), black: pr('x') });
  if (keep.events.includes('fuse-blows')) bad3.push('the fuse blew at 3 V / 11.3 Ω = 0.26 A');
  for (const [Rv, beep] of [[20, true], [29, true], [35, false], [200, false]]) {
    const r = P.measure({ nodes: ['a', 'b'], parts: [{ kind: 'R', a: 'a', b: 'b', ohm: Rv }] }, M('beep'), { red: pr('a'), black: pr('b') });
    if (r.beep !== (Rv + R_.leads + 2 * contact('metal', 0.25) < R_.beep)) bad3.push(`beep at ${Rv}: ${r.beep}`);
  }
  ok('B3', !bad3.length, bad3.length ? bad3.slice(0, 3).join(' | ') : 'tips 0.21 Ω; R + leads + contacts on every range, autoranged and written to 6000 counts; OL past 40 MΩ; V through 10 MΩ; I = V/(R + shunt + leads); the fuse at 0.4 A; beep under 30 Ω');

  // B4 contact and body
  const bad4 = [];
  for (const [kind, s] of [['fabric', 'fabric'], ['thread', 'thread'], ['metal', 'metal']]) for (const p of [0.25, 0.5, 1]) if (!near(P.contactOhm(s, p), contact(kind, p), 1e-12)) bad4.push(`${kind} ${p}`);
  for (const moist of ['dry', 'sweaty']) for (const p of [0.25, 1]) {
    const r = P.measure({ nodes: ['HL', 'HR'], parts: [{ kind: 'R', a: 'HL', b: 'HR', ohm: R_.body }] }, M('ohm'), { red: pr('HL', 'skin', p), black: pr('HR', 'skin', p) }, { moist });
    const want = 2 * contact(moist, p) + R_.body + R_.leads;
    if (!near(r.ohms, want, 1e-6)) bad4.push(`${moist} ${p} ${r.ohms} vs ${want}`);
  }
  const dry = 2 * contact('dry', 0.25) + 1000, wet = 2 * contact('sweaty', 0.25) + 1000;
  ok('B4', !bad4.length && dry > 1e6 && dry < 1e7 && wet > 1e5 && wet < 1e6, bad4.length ? bad4[0] : `contact k·p^-n on fabric, thread, metal; hands dry ${(dry / 1e6).toFixed(2)} MΩ, sweaty ${(wet / 1e3).toFixed(0)} kΩ, each 2 contacts + ${R_.body} Ω`);

  // B5, B6 LED circuit
  const led = Tg.TARGETS.led, padN = id => led.pads(led.init()).find(q => q.id === id).node;
  const on = led.circuit({ sw: true }).circ, off = led.circuit({ sw: false }).circ;
  const rOn = P.measure(on, M('ohm'), { red: pr(padN('r1')), black: pr(padN('r2')) });
  const rOnRev = P.measure(on, M('ohm'), { red: pr(padN('r2')), black: pr(padN('r1')) });
  const rOff = P.measure(off, M('ohm'), { red: pr(padN('r1')), black: pr(padN('r2')) });
  const wantR = R_.led.R + R_.leads + 2 * contact('metal', 0.25);
  const wrong = r => r.ohms == null || Math.abs(r.ohms - wantR) > 0.5 * wantR;
  ok('B5', wrong(rOn) && wrong(rOnRev) && rOn.events.includes('powered-ohm') && near(rOff.ohms, wantR, 1e-6) && !rOff.events.includes('powered-ohm'),
    `powered: reads ${rOn.display} / ${rOnRev.display} (not ${wantR.toFixed(1)}), 'powered-ohm' raised; switched off: ${rOff.display} Ω`);
  const ser = P.measure(off, M('mA'), { red: pr(padN('s1')), black: pr(padN('s2')) });
  const wantI = (R_.led.V - R_.led.vf) / (R_.led.rc + R_.led.R + R_.led.rl + R_.mA + R_.leads + 2 * contact('metal', 0.25));
  const par = P.measure(on, M('mA'), { red: pr(padN('r1')), black: pr(padN('r2')) });
  const ledOnI = (R_.led.V - R_.led.vf) / (R_.led.rc + 0.05 + R_.led.R + R_.led.rl);
  const dio = P.measure(off, M('ohm'), { red: pr(padN('la')), black: pr(padN('lk')) });
  ok('B6', near(ser.amps, wantI, 1e-9) && par.amps > ledOnI && dio.display === 'OL', `series ${(ser.amps * 1000).toFixed(2)} mA = ${(wantI * 1000).toFixed(2)}; across the resistor in a closed loop ${(par.amps * 1000).toFixed(1)} mA > the LED's ${(ledOnI * 1000).toFixed(1)}; Ω across the LED ${dio.display}`);

  // B7 garment
  const g = Tg.TARGETS.garment;
  const mk = (hits) => { const { circ, map } = g.circuit({}, hits); return P.measure({ nodes: [...circ.nodes, 'TIPS'], parts: circ.parts }, M('ohm'), { red: hits.red && { node: map.red || hits.red.node, surface: hits.red.surface, press: hits.red.press }, black: hits.black && { node: map.black || hits.black.node, surface: hits.black.surface, press: hits.black.press } }); };
  const e2e = mk({ red: { pad: 'snap', node: 'SN', surface: 'metal', press: 0.25 }, black: { surf: 'trace', surface: 'thread', s: 1, press: 0.25 } });
  const wantT = 30 * 0.3 + contact('metal', 0.25) + contact('thread', 0.25) + R_.leads;
  const light = mk({ red: { surf: 'patch', surface: 'fabric', x: 100, y: 100, press: 0.25 }, black: { surf: 'patch', surface: 'fabric', x: 250, y: 250, press: 0.25 } });
  const firm = mk({ red: { surf: 'patch', surface: 'fabric', x: 100, y: 100, press: 1 }, black: { surf: 'patch', surface: 'fabric', x: 250, y: 250, press: 1 } });
  ok('B7', near(e2e.ohms, wantT, 1e-6) && light.ohms / firm.ohms >= 2, `trace end to end ${e2e.ohms.toFixed(3)} = 30 Ω/m × 0.3 m + contacts + leads (${wantT.toFixed(3)}); patch light ${light.ohms.toFixed(2)} → firm ${firm.ohms.toFixed(2)} Ω`);

  // B8 scheduling
  let rec = P.scheduleConcept(undefined, false, 4); const s1 = rec.box === 0 && rec.due === 5 && rec.wrong === 1;
  const gaps = []; for (let i = 0; i < 4; i++) { rec = P.scheduleConcept(rec, true, 10); gaps.push(rec.due - 11); }
  const back = P.scheduleConcept(rec, false, 20);
  const due = P.dueConcepts({ a: { due: 3, wrong: 2 }, b: { due: 9, wrong: 5 }, c: { due: 2, wrong: 1 }, d: { due: 1, wrong: 0 } }, 3);
  ok('B8', s1 && JSON.stringify(gaps) === '[1,3,7,15]' && back.box === 0 && back.due === 21 && JSON.stringify(due) === '["a","c"]', `a miss → box 0, due next mission; passes climb ${gaps.join(', ')} missions; a later miss resets; due now: ${due.join(', ')}`);

  // B9 journal reachability and scale
  const block = CTRL.slice(CTRL.indexOf('export const LINES = {'), CTRL.indexOf('};', CTRL.indexOf('export const LINES = {')));
  const lines = [...block.matchAll(/^\s+'?([a-z0-9-]+)'?: '/gm)].map(m => m[1]);
  const exIds = new Set([...fs.readFileSync(path.join(dir, 'smart-textiles-bench-rig.js'), 'utf8').matchAll(/id: '([a-z0-9-]+)'/g)].map(m => m[1]));
  const reachable = new Set([...exIds, ...concepts]);
  const orphan = lines.filter(id => !reachable.has(id));
  const sc = [Rig.scaleLine({ ohms: 20 }), Rig.scaleLine({ ohms: 3e5 }), Rig.scaleLine({ amps: 0.66, value: 0.66 }), Rig.scaleLine({ volts: 5.1 })];
  const scOK = /between 30 cm of stainless thread .* and the LED’s resistor/.test(sc[0]) && /between sweaty hands .* and dry hands/.test(sc[1]) && /between the mA jack’s fuse .* and a glove heater/.test(sc[2]) && /above a USB power bank/.test(sc[3]);
  ok('B9', !orphan.length && scOK, orphan.length ? `journal lines nothing can write: ${orphan.join(', ')}` : `${lines.length} journal lines, each reachable; scale: "${sc[0]}"`);
}

// ---------------------------------------------------------------------------------------------
// PART TWO
// ---------------------------------------------------------------------------------------------
function serve(dir) {
  return http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, ''); let p = path.join(dir, rel);
    if (!fs.existsSync(p)) p = path.join(REPO, rel);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.mjs': 'text/javascript' }[path.extname(p)] || 'application/octet-stream' });
    r.end(fs.readFileSync(p));
  }).listen(0);
}
async function partTwo(dir, ok) {
  const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
  const server = serve(dir), base = `http://localhost:${server.address().port}/smart-textiles-bench.html`;
  const b = await chromium.launch();
  const P = await import(pathToFileURL(path.join(REPO, 'smart-textiles-bench-physics.js')).href);
  try {
    // W1 sizes
    const over = [], errs = [];
    for (const [w, h] of [[1280, 900], [890, 626], [626, 890], [466, 678], [390, 844]]) for (const m of ['', '?m=heater']) {
      const page = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
      page.on('pageerror', e => errs.push(`${w} ${e.message}`)); await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await page.goto(base + m); await page.waitForTimeout(500);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      if (sw > w + 1) over.push(`${w}${m} ${sw}`);
      await page.context().close();
    }
    ok('W1', !over.length && !errs.length, `${errs[0] || ''}${over.length ? ' sideways scroll: ' + over.join(', ') : 'no sideways scroll at 1280, 890, 626, 466, 390; no page errors'}`);

    for (const [w, h] of [[1280, 900], [390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
      const page = await ctx.newPage(); const perr = []; page.on('pageerror', e => perr.push(e.message)); page.on('dialog', d => d.accept());
      await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await page.goto(base); await page.waitForTimeout(500);
      const tag = `${w}px`;
      // drag a probe tip onto a screen point (the probe keeps its grip offset)
      const drag = async (k, to, hold = 0) => {
        await page.evaluate(() => document.querySelector('.sb-rig__stage').scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(150);
        const g = await page.evaluate(k => __bench.rig.probeGrab(k), k), dest = typeof to === 'function' ? await to() : to;
        await page.mouse.move(g.grab.x, g.grab.y); await page.mouse.down();
        const tx = dest.x + (g.grab.x - g.tip.x), ty = dest.y + (g.grab.y - g.tip.y);
        await page.mouse.move(tx, ty, { steps: 12 });
        if (hold) await page.waitForTimeout(hold);
        await page.mouse.up(); await page.waitForTimeout(420);
      };
      const pad = id => () => page.evaluate(id => __bench.rig.padScreen(id), id);
      const surf = (id, u) => () => page.evaluate(([id, u]) => __bench.rig.surfScreen(id, u), [id, u]);
      const lcd = () => page.$eval('[data-read]', e => e.textContent.trim());
      const click = sel => page.click(sel);
      // W2 bank volts
      await click('[data-mode="V"]');
      await drag('red', pad('B+')); await drag('black', pad('B-'));
      const v = await lcd(), task = await page.$eval('[data-task="volts"]', e => e.className);
      ok('W2', v === '5.100 V' && /is-done/.test(task), `${tag} V across the bank reads "${v}"; task ${task}`);
      // W3 tips and REL
      await click('[data-mode="ohm"]');
      const blackTip = async () => (await page.evaluate(() => __bench.rig.probeGrab('black'))).tip;
      await page.evaluate(() => { __bench.rig.place('black', ''); __bench.rig.place('red', ''); }); await page.waitForTimeout(200);
      await drag('red', blackTip);
      const t0 = await lcd(); await click('[data-rel]'); await page.waitForTimeout(450); const t1 = await lcd();
      ok('W3', t0 === '0.2 Ω' && t1 === '0.0 Ω', `${tag} tips together "${t0}", after REL "${t1}"`);
      await click('[data-rel]');
      // W4 pressure on the patch
      await click('[data-target="garment"]'); await page.waitForTimeout(200);
      await drag('red', surf('patch', 0.25)); await page.waitForTimeout(400);
      const lightR = await page.evaluate(() => __bench.rig.reading()?.reading?.ohms ?? null);
      await drag('black', surf('patch', 0.75));
      const rest = await page.evaluate(() => __bench.rig.reading()?.reading?.ohms);
      // now press: grab the black probe again and hold it still on the patch
      const g2 = await page.evaluate(() => __bench.rig.probeGrab('black'));
      await page.mouse.move(g2.grab.x, g2.grab.y); await page.mouse.down(); await page.waitForTimeout(1500);
      const st = await page.evaluate(() => ({ ohms: __bench.rig.reading()?.reading?.ohms, hint: document.querySelector('[data-hint]').textContent }));
      await page.mouse.up(); await page.waitForTimeout(300);
      ok('W4', rest / st.ohms >= 1.3 && /harder/.test(st.hint), `${tag} patch held ${st.ohms?.toFixed(2)} Ω, at rest ${rest?.toFixed(2)} Ω; hint "${st.hint.slice(0, 60)}…"`);
      // W5 the fuse
      await click('[data-target="bank"]'); await page.waitForTimeout(200);
      await click('[data-mode="mA"]');
      await drag('red', pad('B+')); await drag('black', pad('B-'));
      const f = await page.evaluate(() => ({ read: document.querySelector('[data-read]').textContent.trim(), fuse: !document.querySelector('[data-fuse]').hidden, j: [...document.querySelectorAll('.sb-journal li')].map(l => l.textContent).join(' | ') }));
      ok('W5', /^0\.00 mA/.test(f.read) && f.fuse && /fused at 400 mA/.test(f.j), `${tag} mA across the bank: "${f.read}", new-fuse button ${f.fuse}, journal has the fuse: ${/fused at 400 mA/.test(f.j)}`);
      if (await page.isVisible('[data-fuse]')) { await page.evaluate(() => { __bench.rig.place('red', ''); __bench.rig.place('black', ''); }); await click('[data-fuse]'); }
      // W6..W8 the glove panel
      await click('[data-go="heater"]'); await page.waitForTimeout(300);
      const setD = async d => { for (const [k, v] of Object.entries(d)) { if (k === 'len') await page.$eval('[data-len]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); else await click(`[data-key="${k}"][data-val="${v}"]`); } await page.waitForTimeout(150); };
      const runIt = async () => { await click('[data-run]'); await page.waitForFunction(() => document.querySelector('.sb-verdict'), null, { timeout: 15000 }); return page.evaluate(() => ({ v: document.querySelector('.sb-verdict__mark').textContent, fails: [...document.querySelectorAll('.sb-checks li.is-fail')].map(l => [l.dataset.check, l.querySelector('.sb-checks__why').textContent]) })); };
      const wrongD = { yarn: 'steel', lines: '1', len: 1.5, insulation: 'tpu', joint: 'snap' };
      await setD(wrongD);
      const r1 = await runIt();
      const goodD = { yarn: 'steel', lines: '2', len: 0.75, insulation: 'fleece', joint: 'snap' };
      await setD(goodD);
      await click('[data-mode="ohm"]');
      await page.evaluate(() => { __bench.rig.place('red', ''); __bench.rig.place('black', ''); });
      await drag('red', pad('P+')); await drag('black', pad('P-'));
      const pr = await page.evaluate(() => __bench.rig.reading()?.reading?.ohms);
      const want = restatedHeater({ ...goodD, lines: 2 }).rH + R_.leads + 2 * contact('metal', 0.25);   // the joints are outside the pads
      const tipNote = await page.$eval('[data-runpanel] .sb-group__note', e => e.textContent);
      ok('W7', near(pr, want, 1e-6) && /measured the panel first/.test(tipNote), `${tag} Ω across the panel ${pr?.toFixed(4)} = R + leads + contacts (${want.toFixed(4)}); "${tipNote.slice(0, 40)}"`);
      const r2 = await runIt();
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('st-bench.v1')).heater);
      ok('W6', /Not yet/.test(r1.v) && r1.fails.some(([id, why]) => id === 'temp' && /flows both ways/.test(why)) && /Passed/.test(r2.v) && stored.attempts.length >= 2 && stored.stars >= 2, `${tag} wrong build: "${r1.v}" failing ${r1.fails.map(x => x[0]).join(', ')}; right build: "${r2.v}"; stored ${stored.attempts.length} runs, best ${stored.stars} stars`);
      // W8 amps in series at the open snap, 10 A jack
      await page.evaluate(() => { const ts = __bench.state.ts.heater; ts.snapped = false; ts.on = true; __bench.rig.refreshControls(); __bench.rig.kick(true); });
      await click('[data-jack="10A"]'); await click('[data-mode="A"]');
      await page.evaluate(() => { __bench.rig.place('red', ''); __bench.rig.place('black', ''); });
      await drag('red', pad('S1')); await drag('black', pad('S2'));
      const ia = await page.evaluate(() => __bench.rig.reading()?.reading?.amps);
      const rt = restatedHeater({ ...goodD, lines: 2 }).rH + R_.rBank + R_.rCable + 2 * R_.jointOhm.snap + R_.A10 + R_.leads + 2 * contact('metal', 0.25);
      ok('W8', near(ia, R_.V / rt, 1e-6), `${tag} 10 A jack across the open snap: ${ia?.toFixed(4)} A = 5.1 V ÷ (R + bank + cable + joints + 0.02 shunt + leads + contacts) = ${(R_.V / rt).toFixed(4)}`);
      await click('[data-jack="VΩmA"]');
      // W9 reload
      await page.reload(); await page.waitForTimeout(500);
      const after = await page.evaluate(() => ({ tasks: Object.keys(JSON.parse(localStorage.getItem('st-bench.v1')).tasks).length, j: document.querySelectorAll('.sb-journal li').length, map: document.querySelector('[data-go="heater"] .sb-mission__state').textContent }));
      ok('W9', after.tasks >= 2 && after.j >= 4 && /★/.test(after.map), `${tag} after reload: ${after.tasks} tasks, ${after.j} journal lines, glove panel "${after.map}"`);
      // W10 tap targets
      await page.click('[data-go="heater"]'); await page.waitForTimeout(200);
      const min = w < 500 ? 44 : 32;
      const small = await page.evaluate(min => [...document.querySelectorAll('main button:not([disabled]), main select, main summary, main input[type=range]')].filter(e => e.offsetParent).map(e => [e.textContent.trim().slice(0, 24) || e.tagName, e.getBoundingClientRect().height]).filter(([, h]) => h < min - 0.5), min);
      ok('W10', !small.length, `${tag} ${small.length ? 'under ' + min + ' px: ' + small.slice(0, 4).map(x => x.join(' ')).join(', ') : 'every control ≥ ' + min + ' px tall'}`);
      if (perr.length) ok('W1', false, `${tag} page error: ${perr[0]}`);
      await ctx.close();
    }
  } finally { await b.close(); server.close(); }
}

// ---------------------------------------------------------------------------------------------
async function run(dir, quiet) {
  const fails = new Set();
  const ok = (id, c, m) => { if (!quiet) console.log((c ? 'ok   ' : 'FAIL ') + id + ' ' + m); if (!c) fails.add(id); };
  try { await partOne(dir, ok); } catch (e) { ok('B*', false, 'threw: ' + e.message); }
  if (!NO_BROWSER) { try { await partTwo(dir, ok); } catch (e) { ok('W*', false, 'threw: ' + String(e.message).split('\n')[0]); } }
  return fails;
}

const MUTANTS = [
  { id: 'parallel-is-1-over-N', file: 'smart-textiles-bench-physics.js', from: 'const rHeater = rLine / N;', to: 'const rHeater = rLine;', breaks: ['B1', 'B2', 'W6', 'W7', 'W8', 'W9'] },
  { id: 'insulation-is-inert', file: 'smart-textiles-bench-physics.js', from: 'const gTot = THERMAL.gSkin + ins.gOut;', to: 'const gTot = THERMAL.gSkin + 0.03;', breaks: ['B1', 'B2'] },
  { id: 'the-leads-are-free', file: 'smart-textiles-bench-physics.js', from: 'const leads = METER.leadsOhm;', to: 'const leads = 0;', breaks: ['B3', 'B4', 'B5', 'B6', 'B7', 'W3', 'W7', 'W8'] },
  { id: 'the-fuse-never-blows', file: 'smart-textiles-bench-physics.js', from: 'if (Math.abs(I) > METER.mAFuseA) {', to: 'if (false) {', breaks: ['B3', 'W5'] },
  { id: 'ohms-ignore-the-circuit', file: 'smart-textiles-bench-physics.js', from: "if (Math.abs(vth) > 0.01) out.events.push('powered-ohm');", to: '', breaks: ['B5'] },
  { id: 'pressure-is-inert', file: 'smart-textiles-bench-physics.js', from: 'return c.k * Math.pow(Math.max(press, 0.05), -c.n);', to: 'return c.k;', breaks: ['B3', 'B4', 'B5', 'B6', 'B7', 'W4', 'W7', 'W8'] },
  { id: 'a-miss-does-not-reset', file: 'smart-textiles-bench-physics.js', from: 'const box = correct ? Math.min((rec?.box ?? 0) + (rec ? 1 : 2), BOX_GAP.length - 1) : 0;', to: 'const box = Math.min((rec?.box ?? 0) + 1, BOX_GAP.length - 1);', breaks: ['B8'] },
  { id: 'solder-takes-anything', file: 'smart-textiles-bench-physics.js', from: 'if (y.solder === \'poor\') return 2; return Infinity;', to: 'return JOINTS.solder.ohm;', breaks: ['B1', 'B2'] },
];
async function negative() {
  const only = (args.find(a => a.startsWith('--mutant=')) || '').slice(9).split(',').filter(Boolean);
  const list = MUTANTS.filter(m => !only.length || only.includes(m.id));
  for (const m of MUTANTS) { const s = fs.readFileSync(path.join(REPO, m.file), 'utf8'); const n = s.split(m.from).length - 1; if (n !== 1) { console.log(`ANCHOR ${m.id}: matches ${n} times`); process.exit(1); } }
  let bad = 0;
  for (const m of list) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-mut-'));
    for (const f of fs.readdirSync(REPO).filter(f => /^smart-textiles(-bench.*|-core)\.(js|css|html)$/.test(f))) fs.copyFileSync(path.join(REPO, f), path.join(dir, f));
    fs.writeFileSync(path.join(dir, m.file), fs.readFileSync(path.join(REPO, m.file), 'utf8').replace(m.from, m.to));
    const fails = await run(dir, true);
    const missed = m.breaks.filter(b => !fails.has(b)), extra = [...fails].filter(f => !m.breaks.includes(f));
    console.log(`${missed.length || extra.length ? 'BAD ' : 'ok  '} ${m.id}: fired ${[...fails].join(', ') || 'nothing'}${missed.length ? ' MISSED ' + missed.join(', ') : ''}${extra.length ? ' UNCLAIMED ' + extra.join(', ') : ''}`);
    if (missed.length || extra.length) bad++;
  }
  console.log(bad ? `NEGATIVE CONTROL: ${bad} mutant(s) misbehaved` : `NEGATIVE CONTROL: all ${list.length} mutants caught by the checks they name`);
  process.exit(bad ? 1 : 0);
}

if (args.includes('--negative-control')) await negative();
else { const fails = await run(REPO, false); console.log(fails.size ? `VERDICT: FAIL (${[...fails].join(', ')})` : 'VERDICT: PASS'); process.exit(fails.size ? 1 : 0); }
