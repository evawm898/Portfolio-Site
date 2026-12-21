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
  const srcOf = f => fs.readFileSync(path.join(dir, f), 'utf8');
  const exIds = new Set([...srcOf('smart-textiles-bench-rig.js').matchAll(/id: '([a-z0-9-]+)'/g), ...srcOf('smart-textiles-bench-scenes.js').matchAll(/id: '([a-z0-9-]+)'/g)].map(m => m[1]));
  const mConcepts = [...srcOf('smart-textiles-bench-missions.js').matchAll(/concept: '([a-z0-9-]+)'/g)].map(m => m[1]);
  const ctrlCalls = [...CTRL.matchAll(/(?:learn|concept)\('([a-z0-9-]+)'/g), ...CTRL.matchAll(/kindConcept = \{([^}]*)\}/g)].flatMap(m => m[1].includes(':') ? [...m[1].matchAll(/'([a-z0-9-]+)'/g)].map(x => x[1]) : [m[1]]);
  const reachable = new Set([...exIds, ...concepts, ...mConcepts, ...ctrlCalls]);
  const orphan = lines.filter(id => !reachable.has(id));
  const sc = [Rig.scaleLine({ ohms: 20 }), Rig.scaleLine({ ohms: 3e5 }), Rig.scaleLine({ amps: 0.66, value: 0.66 }), Rig.scaleLine({ volts: 5.1 })];
  const scOK = /between 30 cm of stainless thread .* and the LED’s resistor/.test(sc[0]) && /between sweaty hands .* and dry hands/.test(sc[1]) && /between the mA jack’s fuse .* and a glove heater/.test(sc[2]) && /above a USB power bank/.test(sc[3]);
  ok('B9', !orphan.length && scOK, orphan.length ? `journal lines nothing can write: ${orphan.join(', ')}` : `${lines.length} journal lines, each reachable; scale: "${sc[0]}"`);
}

// ---------------------------------------------------------------------------------------------
// PART ONE, missions 02–06 (design doc §3.5–§3.10), restated
// ---------------------------------------------------------------------------------------------
const R2 = {
  st: { vs: 3.3, E: 0.3, swing: 0.3, tail: 0.06, hyst: 10, iMax: 0.005, budget: 6, ohmPerCm: { silver: 5, carbon: 3000, steel: 0.8 }, cost: { silver: 1, carbon: 1.5, steel: 1 }, knitCost: { jersey: 0, interlock: 1, rib: 0.5 },
    fit: { silver: { jersey: [2.0, 5], interlock: [0.75, 3], rib: [2.5, 6] }, carbon: { jersey: [6.7, 14], interlock: [2.0, 9], rib: [10, 16] }, steel: { jersey: [[0.3, 0.06], 8], interlock: [[0.2, 0.06], 6], rib: [[0.066, 0.06], 8] } } },
  ecg: { sig: 1e-3, zcm: 1e9, mis: 0.3, vcm: 1, rld: 30, sweat: 0.5, body: 400, hum: 50e-6, motion: 100e-6, snr: 20, budget: 10, shunt: 50e3,
    z: { silver: 1e6, steel: 2e6, gel: 100e3 }, mo: { silver: 0.4e-3, steel: 0.6e-3, gel: 0.05e-3 }, dry: { silver: 1, steel: 1, gel: 0 }, ecost: { silver: 1.5, steel: 1, gel: 0.5 },
    fz: { loose: 3, snug: 1, compression: 0.7 }, fm: { loose: 4, snug: 1, compression: 0.4 }, fcost: { loose: 0, snug: 0.5, compression: 2 }, pick: { bare: 50e-6, insulated: 30e-6, shielded: 2e-6 }, lcost: { bare: 0, insulated: 1, shielded: 2.5 }, rcost: { none: 0, ref: 1, rld: 2 } },
  wash: { L: 0.3, n: 30, grow: 3, budget: 7, ohm: { silver: 150, steel: 30, print: 25, agcu: 10 }, rate: { silver: Math.log10(19.3) / 30, steel: 0.004, print: 0.05, agcu: 0.003 }, cost: { silver: 1, steel: 1, print: 1.5, agcu: 2 },
    enc: { none: 1, tpu: 0.15, silicone: 0.25 }, ecost: { none: 0, tpu: 2, silicone: 1.5 }, stk: { straight: 1, meander: 0.8, couched: 0.7 }, slen: { straight: 1, meander: 1.3, couched: 1 }, scost: { straight: 0, meander: 0.5, couched: 1 },
    ccost: { snap: 1, crimp: 1, epoxy: 0.5, solder: 0.5 }, cfail: { epoxy: 10, solder: 15 } },
  led: { lit: 0.005, max: 0.02, hours: 8, budget: 5, rled: 10, cell: { coin: [3.0, 15, 225, 0.02, 0.5], aaa: [3.0, 0.5, 1000, 0.5, 1.5], lipo: [3.7, 0.1, 110, 0.3, 2] }, vf: { red: 1.9, yellow: 2.0, green: 2.0, blue: 3.3, white: 3.1 }, th: { steel: [30, 1], silver: [150, 0.8] } },
  brk: { seg: 0.15, thread: 30, print: 25, crack: 2e6, sensor: 100e3, snap: 0.02, loose: 0.3, closeAt: 0.7 },
};
const area = s => Math.PI * s * s / 4;
function restStretch(d) {
  const c = R2.st, f = c.fit[d.yarn][d.knit], R0 = c.ohmPerCm[d.yarn] * d.len, sat = Array.isArray(f[0]);
  const R = e => sat ? R0 * (1 - f[0][0] * (1 - Math.exp(-e / f[0][1]))) : R0 * (1 + f[0] * e);
  const V = e => c.vs * d.divider / (R(e) + d.divider), R1 = R(c.E);
  const swing = Math.abs(V(c.E) - V(0)), tail = Math.abs(V(c.E) - V(0.2)), i = c.vs / (Math.min(R0, R1) + d.divider);
  const cost = c.cost[d.yarn] * d.len / 10 + c.knitCost[d.knit] + 0.5;
  const ok = { swing: swing >= c.swing, range: tail >= c.tail, hyst: f[1] <= c.hyst, current: i <= c.iMax, budget: cost <= c.budget + 1e-9 };
  return { R0, R1, V, swing, tail, i, h: f[1], cost, ok, pass: Object.values(ok).every(Boolean) };
}
function restEcg(d, sweaty, moving) {
  const c = R2.ecg, Z = c.z[d.electrode] * c.fz[d.fit] * (sweaty && c.dry[d.electrode] ? c.sweat : 1) / area(d.size);
  const vcm = d.ref === 'none' ? Infinity : d.ref === 'rld' ? c.vcm / c.rld : c.vcm, hum = d.ref === 'none' ? Infinity : vcm * c.mis * Z / c.zcm;
  const motion = moving ? c.mo[d.electrode] * c.fm[d.fit] * (sweaty && c.dry[d.electrode] ? 0.6 : 1) * Math.sqrt(area(2) / area(d.size)) : 0;
  const atten = d.lead === 'bare' && sweaty ? c.shunt / (c.shunt + 2 * Z) : 1, sig = c.sig * atten;
  const noise = Math.sqrt(hum * hum + c.pick[d.lead] ** 2 + motion * motion), snr = Number.isFinite(noise) ? 20 * Math.log10(sig / noise) : -Infinity;
  const cost = 2 * c.ecost[d.electrode] + c.fcost[d.fit] + c.lcost[d.lead] + c.rcost[d.ref] + (d.ref !== 'none' ? c.ecost[d.electrode] : 0);
  return { Z, hum, pick: c.pick[d.lead], motion, atten, snr, cost };
}
function restEcgChecks(d) {
  const s = restEcg(d, false, false), w = restEcg(d, true, true), c = R2.ecg, worstHum = s.hum >= w.hum ? s : w;
  const ok = { ref: d.ref !== 'none', hum: d.ref !== 'none' && Math.hypot(worstHum.hum, worstHum.pick) <= c.hum, motion: w.motion <= c.motion, sweat: !(d.lead === 'bare'), snr: Math.min(s.snr, w.snr) >= c.snr, reuse: d.electrode !== 'gel', budget: w.cost <= c.budget + 1e-9 };
  return { s, w, ok, pass: Object.values(ok).every(Boolean) };
}
function restWash(d) {
  const c = R2.wash, stitched = d.trace !== 'print', sk = stitched ? d.stitch : 'straight';
  const R0 = c.ohm[d.trace] * c.L * c.slen[sk], rate = c.rate[d.trace] * c.enc[d.encap] * c.stk[sk], sealed = d.encap !== 'none';
  let open = Infinity;
  if (d.trace === 'print' && !sealed) open = 20;
  if (d.trace === 'agcu' && !(sk === 'meander' || sk === 'couched')) open = Math.min(open, 20);
  if (d.connector === 'solder' && d.trace !== 'agcu') open = 0;
  else if (c.cfail[d.connector] && !sealed) open = Math.min(open, c.cfail[d.connector]);
  const R = n => n >= open ? Infinity : R0 * Math.pow(10, rate * n), cost = c.cost[d.trace] + c.ecost[d.encap] + (stitched ? c.scost[sk] : 0) + c.ccost[d.connector];
  const g = R(c.n) / R0, jointOK = !(d.connector === 'solder' && d.trace !== 'agcu') && !(c.cfail[d.connector] && !sealed);
  const ok = { joint: jointOK, trace: Number.isFinite(g) ? g <= c.grow : (jointOK ? false : !((d.trace === 'print' && !sealed) || (d.trace === 'agcu' && sk === 'straight')) && true), budget: cost <= c.budget + 1e-9 };
  // the trace check judges the trace itself: an open joint doesn't fail the trace if the trace would have survived
  const traceOpen = (d.trace === 'print' && !sealed) || (d.trace === 'agcu' && sk === 'straight');
  ok.trace = !traceOpen && R0 * Math.pow(10, rate * c.n) / R0 <= c.grow;
  return { R0, rate, open, R, cost, ok, pass: Object.values(ok).every(Boolean) };
}
function restLed(d) {
  const c = R2.led, [V, ri, mAh, iRef, cc] = c.cell[d.cell], [opm, tc] = c.th[d.thread];
  const rT = opm * d.len, I = Math.max(0, (V - c.vf[d.colour]) / (ri + rT + d.resistor + c.rled));
  const cap = mAh / (1 + I / iRef), hours = I > 0 ? cap / 1000 / I : Infinity, cost = cc + tc * d.len + (d.resistor ? 0.2 : 0) + 0.3;
  const ok = { lit: I >= c.lit, safe: I <= c.max, runtime: I > 0 && hours >= c.hours, budget: cost <= c.budget + 1e-9 };
  return { rT, I, cap, hours, cost, ok, pass: Object.values(ok).every(Boolean) };
}
async function partOneMissions(dir, ok) {
  const P = await import(pathToFileURL(path.join(dir, 'smart-textiles-bench-physics.js')).href + '?v=' + Math.random());
  const MM = await import(pathToFileURL(path.join(dir, 'smart-textiles-bench-missions.js')).href + '?v=' + Math.random());
  const SC = await import(pathToFileURL(path.join(dir, 'smart-textiles-bench-scenes.js')).href + '?v=' + Math.random());
  const M = (mode, redJack = 'VΩmA') => ({ mode, redJack, rel: 0, fuseOK: true });
  const pr = (node, surface = 'metal', press = 0.25) => ({ node, surface, press });
  const cm = p => contact('metal', p);
  const seen = new Set();
  // B10 stretch
  {
    const bad = []; let n = 0; const passBy = {};
    for (const yarn of ['silver', 'carbon', 'steel']) for (const knit of ['jersey', 'interlock', 'rib']) for (let len = 4; len <= 20; len++) for (const divider of [100, 330, 1e3, 3.3e3, 10e3, 33e3, 100e3, 330e3]) {
      const d = { yarn, knit, len, divider }; n++;
      const w = restStretch(d), g = MM.stretchModel(d), c = MM.stretchChecks(d);
      if (!near(g.R0, w.R0) || !near(g.R1, w.R1) || !near(g.swing, w.swing) || !near(g.tail, w.tail) || !near(g.iMax, w.i) || !near(g.cost, w.cost) || g.h !== w.h) bad.push(`${JSON.stringify(d)} model`);
      for (const ch of c.checks) { if (ch.pass !== w.ok[ch.id]) bad.push(`${JSON.stringify(d)} ${ch.id} ${ch.pass} vs ${w.ok[ch.id]}`); if (!ch.pass) seen.add(ch.concept); }
      if (c.pass !== w.pass) bad.push(`${JSON.stringify(d)} pass`);
      if (c.pass) passBy[`${yarn}/${knit}`] = (passBy[`${yarn}/${knit}`] || 0) + 1;
    }
    const steelSat = restStretch({ yarn: 'steel', knit: 'jersey', len: 10, divider: 10 }).tail < R2.st.tail;
    ok('B10', !bad.length && Object.keys(passBy).length > 0 && steelSat, bad.length ? `${bad.length} of ${n}: ${bad[0]}` : `${n} builds: R = R₀(1 + GF·ε) or R₀(1 − D(1 − e^(−ε/ε₀))), V = 3.3·R_d/(R + R_d), swing, last-third, current, hysteresis, cost all match; passing: ${JSON.stringify(passBy)}; stainless saturates`);
  }
  // B11 electrodes
  {
    const bad = []; let n = 0, pass = 0, rldOnly = 0;
    for (const electrode of ['silver', 'steel', 'gel']) for (const size of [1, 2, 3, 4]) for (const fit of ['loose', 'snug', 'compression']) for (const lead of ['bare', 'insulated', 'shielded']) for (const ref of ['none', 'ref', 'rld']) {
      const d = { electrode, size, fit, lead, ref }; n++;
      const w = restEcgChecks(d), c = MM.ecgChecks(d);
      const gs = MM.ecgModel(d, { sweaty: false, moving: false }), gw = MM.ecgModel(d, { sweaty: true, moving: true });
      for (const [g, r] of [[gs, w.s], [gw, w.w]]) if (!near(g.Z, r.Z) || !near(g.hum, r.hum) || !near(g.motion, r.motion) || !near(g.atten, r.atten) || !near(g.snr, r.snr, 1e-9) || !near(g.cost, r.cost)) bad.push(`${JSON.stringify(d)} model`);
      for (const ch of c.checks) { if (ch.pass !== w.ok[ch.id]) bad.push(`${JSON.stringify(d)} ${ch.id} ${ch.pass} vs ${w.ok[ch.id]}`); if (!ch.pass) seen.add(ch.concept); }
      if (c.pass !== w.pass) bad.push(`${JSON.stringify(d)} pass`);
      if (c.pass) { pass++; if (fit !== 'compression') bad.push(`${JSON.stringify(d)} passes without compression`); }
      if (ref === 'rld' && c.pass && !MM.ecgChecks({ ...d, ref: 'ref' }).pass) rldOnly++;
    }
    ok('B11', !bad.length && pass > 0 && rldOnly > 0, bad.length ? `${bad.length}: ${bad[0]}` : `${n} builds in two conditions: Z = z·fit·sweat/area, hum = Vcm·0.3·Z/1 GΩ, motion, sweat shunt, SNR, cost all match; ${pass} pass, all with compression; ${rldOnly} pass only with a driven right leg`);
  }
  // B12 washes
  {
    const bad = []; let n = 0, pass = 0;
    for (const trace of ['silver', 'steel', 'print', 'agcu']) for (const encap of ['none', 'tpu', 'silicone']) for (const stitch of ['straight', 'meander', 'couched']) for (const connector of ['snap', 'crimp', 'epoxy', 'solder']) {
      const d = { trace, encap, stitch, connector }; n++;
      const w = restWash(d), g = MM.washModel(d), c = MM.washChecks(d);
      if (!near(g.R0, w.R0) || !near(g.rate, w.rate) || g.openAt !== w.open || !near(g.cost, w.cost)) bad.push(`${JSON.stringify(d)} model R0 ${g.R0}/${w.R0} open ${g.openAt}/${w.open}`);
      for (const k of [0, 5, 10, 20, 30]) if (!near(g.R(k), w.R(k))) bad.push(`${JSON.stringify(d)} R(${k})`);
      for (const ch of c.checks) { if (ch.pass !== w.ok[ch.id]) bad.push(`${JSON.stringify(d)} ${ch.id} ${ch.pass} vs ${w.ok[ch.id]}`); if (!ch.pass) seen.add(ch.concept); }
      if (c.pass !== w.pass) bad.push(`${JSON.stringify(d)} pass`); if (c.pass) pass++;
    }
    const silver = MM.washModel({ trace: 'silver', encap: 'none', stitch: 'straight', connector: 'snap' }).growth;
    ok('B12', !bad.length && near(silver, 19.3, 1e-9), bad.length ? `${bad.length}: ${bad[0]}` : `${n} builds: R(n) = R₀·10^(rate·n), opens (print unsealed at 20, straight-stitched wire at 20, epoxy 10, solder 15 or never takes), cost; ${pass} pass; bare silver ×${silver.toFixed(1)} after 30`);
  }
  // B13 LED
  {
    const bad = []; let n = 0, pass = 0, darkBlue = true;
    for (const cell of ['coin', 'aaa', 'lipo']) for (const colour of ['red', 'yellow', 'green', 'blue', 'white']) for (const thread of ['steel', 'silver']) for (let k = 0; k <= 28; k++) for (const resistor of [0, 22, 47, 100, 220, 470]) {
      const d = { cell, colour, thread, len: +(0.1 + 0.05 * k).toFixed(2), resistor }; n++;
      const w = restLed(d), g = MM.ledModel(d), c = MM.ledChecks(d);
      if (!near(g.I, w.I) || !near(g.rThread, w.rT) || !near(g.capEff, w.cap) || !near(g.hours, w.hours) || !near(g.cost, w.cost)) bad.push(`${JSON.stringify(d)} model`);
      for (const ch of c.checks) { if (ch.pass !== w.ok[ch.id]) bad.push(`${JSON.stringify(d)} ${ch.id} ${ch.pass} vs ${w.ok[ch.id]}`); if (!ch.pass) seen.add(ch.concept); }
      if (c.pass !== w.pass) bad.push(`${JSON.stringify(d)} pass`); if (c.pass) pass++;
      if (cell === 'coin' && (colour === 'blue' || colour === 'white') && w.I > 0) darkBlue = false;
    }
    ok('B13', !bad.length && darkBlue && pass > 0, bad.length ? `${bad.length}: ${bad[0]}` : `${n} builds: I = (V − Vf)/(R_cell + Ω/m·L + R + 10 Ω), capacity ÷ (1 + I/I_ref), hours, cost; ${pass} pass; blue and white never light on a coin cell`);
  }
  // B14 find the break: the sleeve's circuit, measured with the meter, for 60 seeded faults
  {
    const bad = []; const kinds = {};
    const S = SC.SCENES.break, ends = { a1: ['CA', 'A1'], a2: ['A1', 'A2'], a3: ['A2', 'SA'], b1: ['CB', 'B1'], b2: ['B1', 'B2'], b3: ['B2', 'SB'] };
    const meas = (st, red, black, mode = 'beep') => { const hits = { red, black }, { circ, map } = S.circuit(st, hits); return P.measure({ nodes: [...circ.nodes, 'TIPS'], parts: circ.parts }, M(mode), { red: { node: map.red, surface: red.surface, press: red.press }, black: { node: map.black, surface: black.surface, press: black.press } }); };
    const padH = (id, press = 0.25) => ({ pad: id, surface: 'metal', press });
    const segH = (seg, u, press = 0.25) => ({ surf: seg, s: u, surface: seg[0] === 'a' ? 'thread' : 'print', press });
    for (let seed = 1; seed <= 60; seed++) {
      const f = MM.newFault(seed), st = { fault: f, ctrlOn: false }; kinds[f.kind] = (kinds[f.kind] || 0) + 1;
      for (const [seg, [a, b]] of Object.entries(ends)) {
        // end to end across each stretch (snap cap to snap cap): it beeps unless the fault is in it
        const r = meas(st, padH(a), padH(b));
        const faultHere = f.site === seg || (f.kind === 'loose' && f.site === b);
        const want = seg[0] === 'a' ? R2.brk.thread : R2.brk.print;
        const healthy = want * R2.brk.seg + R_.leads + 2 * cm(0.25) + R2.brk.snap * (b === 'SA' || b === 'SB' ? 0 : 1);
        if (!faultHere && !(r.beep && near(r.ohms, healthy, 1e-6))) bad.push(`seed ${seed} ${seg} healthy reads ${r.display}, want ${healthy.toFixed(3)}`);
        if (faultHere && f.kind !== 'loose' && r.beep) bad.push(`seed ${seed} ${seg} beeps across a ${f.kind}`);
        if (faultHere && f.kind === 'crack') { const o = meas(st, padH(a), padH(b), 'ohm'); if (!(o.ohms > 1e6 && o.ohms < 3e6)) bad.push(`seed ${seed} crack reads ${o.display}`); }
        if (faultHere && f.kind === 'cut') { const o = meas(st, padH(a), padH(b), 'ohm'); if (o.display !== 'OL') bad.push(`seed ${seed} cut reads ${o.display}`); }
      }
      if (f.kind === 'loose') {
        const [s0] = Object.entries(ends).find(([, [, b]]) => b === f.site) || [];
        const up = f.site === 'CA' ? 'KA' : f.site === 'CB' ? 'KB' : ends[s0][0];
        const light = meas(st, padH(up), padH(f.site)), firm = meas(st, padH(up), padH(f.site, 1));
        if (light.beep || !firm.beep) bad.push(`seed ${seed} loose ${f.site}: light ${light.display} firm ${firm.display}`);
      }
      if (f.kind === 'cut') { // a probe ON the trace either side of the cut: OL across it, a beep on each side
        const u1 = f.s / 2, u2 = (1 + f.s) / 2, across = meas(st, segH(f.site, u1), segH(f.site, u2)), left = meas(st, padH(ends[f.site][0]), segH(f.site, u1));
        if (across.beep || !left.beep) bad.push(`seed ${seed} cut ${f.site}: across ${across.display}, left ${left.display}`);
      }
      const j = MM.judgeMark(f, { site: f.site, kind: f.kind }), w = MM.judgeMark(f, { site: f.site === 'a1' ? 'b2' : 'a1', kind: f.kind });
      if (!j.kindOK || w.siteOK) bad.push(`seed ${seed} judge`);
    }
    const pw = meas({ fault: { site: 'a2', kind: 'cut', s: 0.5 }, ctrlOn: true }, padH('CA'), padH('CB'), 'ohm');
    ok('B14', !bad.length && kinds.cut && kinds.crack && kinds.loose && pw.events.includes('powered-ohm'), bad.length ? `${bad.length}: ${bad.slice(0, 2).join(' | ')}` : `60 faults (${JSON.stringify(kinds)}): every healthy stretch beeps at Ω/m·15 cm + snap + leads + contacts; a cut reads OL, a crack 1–3 MΩ, a loose snap only beeps pressed; the controller left on raises 'powered-ohm'`);
  }
  // B15 scenes under the meter: the stretch rig in circuit and out, the electrodes, the wash, the LED in series
  {
    const bad = [];
    const run = (sc, st, red, black, mode) => { const S = SC.SCENES[sc], hits = { red, black }, { circ, map } = S.circuit(st, hits); return P.measure({ nodes: [...circ.nodes, 'TIPS'], parts: circ.parts }, M(mode), { red: { node: map.red || red.node, surface: 'metal', press: 0.25 }, black: { node: map.black || black.node, surface: 'metal', press: 0.25 } }); };
    const N = n => ({ node: n });
    const d = { yarn: 'carbon', knit: 'interlock', len: 10, divider: 33e3 }, w = restStretch(d), C2 = R_.leads + 2 * cm(0.25);
    const inC = run('stretch', { design: d, eps: 0, on: false, jumper: true }, N('S1'), N('OUT'), 'ohm');
    const par = 1 / (1 / w.R0 + 1 / (d.divider + 0.5 + 0.01));
    if (!near(inC.ohms, par + C2, 1e-6)) bad.push(`stretch in circuit ${inC.ohms} vs ${par + C2}`);
    const out = run('stretch', { design: d, eps: 0.3, on: false, jumper: false }, N('S1'), N('OUT'), 'ohm');
    if (!near(out.ohms, w.R1 + C2, 1e-6)) bad.push(`stretch alone ${out.ohms} vs ${w.R1 + C2}`);
    const v = run('stretch', { design: d, eps: 0.3, on: true, jumper: true }, N('OUT'), N('GND'), 'V');
    const rTh = 1 / (1 / d.divider + 1 / (w.R1 + 0.51)), vTh = 3.3 * d.divider / (w.R1 + 0.51 + d.divider);
    if (!near(v.volts, vTh * R_.vIn / (R_.vIn + rTh + C2 - R_.leads), 1e-9)) bad.push(`divider V ${v.volts} vs ${vTh}`);
    const ed = { electrode: 'silver', size: 3, fit: 'compression', lead: 'insulated', ref: 'ref' }, Zs = restEcg(ed, true, true).Z;
    const eo = run('ecg', { design: ed, sweaty: true }, N('E1'), N('E2'), 'ohm');
    if (!near(eo.ohms, 2 * Zs + R2.ecg.body + C2, 1e-6)) bad.push(`electrodes ${eo.ohms} vs ${2 * Zs + 400 + C2}`);
    const wd = { trace: 'silver', encap: 'none', stitch: 'straight', connector: 'snap' }, wr = restWash(wd);
    const wo = run('wash', { design: wd, n: 10 }, N('W1'), N('W2'), 'ohm');
    if (!near(wo.ohms, wr.R(10) + C2, 1e-6)) bad.push(`wash ${wo.ohms} vs ${wr.R(10) + C2}`);
    const ld = { cell: 'coin', colour: 'red', thread: 'steel', len: 0.4, resistor: 47 }, lr = restLed(ld);
    const lo = run('ledm', { design: ld, sw: false }, N('n1b'), N('n2'), 'mA');
    const wantI = (3.0 - 1.9) / (15 + lr.rT + 47 + 10 + R_.mA + C2);
    if (!near(lo.amps, wantI, 1e-9)) bad.push(`LED in series ${lo.amps} vs ${wantI}`);
    ok('B15', !bad.length, bad.length ? bad.join(' | ') : `the strip in circuit reads R ∥ (R_d + supply) + leads + contacts, out of circuit R₁; the divider through 10 MΩ; electrodes 2Z + 400 Ω; the washed trace R(10); the LED in series (V − Vf)/(R_cell + thread + R + R_led + 1.8 Ω + leads + contacts) = ${(wantI * 1000).toFixed(2)} mA`);
  }
  // B16 twists and magnitude
  {
    const bad = [];
    if (MM.twistFor('break', ['outward', 'powered-ohm'])?.id !== 'powered-ohm' || MM.twistFor('break', ['outward']) !== null || MM.twistFor('ecg', ['sweat-bridge'])?.id !== 'sweat-bridge' || MM.twistFor('wash', ['joint-solder'])?.id !== 'joint-solder') bad.push('twistFor');
    const want = { steel50: 15, silver2: 300, par4: 10, heat: 6.25, ledi: 11, gel: 100e3 / Math.PI };
    for (const q of MM.ESTIMATES) if (want[q.id] != null && !near(q.a, want[q.id], 1e-9)) bad.push(`estimate ${q.id} ${q.a}`);
    if (MM.scoreEstimate(10, 12) !== 2 || MM.scoreEstimate(10, 19) !== 1 || MM.scoreEstimate(10, 21) !== 0 || MM.scoreEstimate(10, 4) !== 0) bad.push('scoreEstimate');
    for (let seed = 1; seed < 30; seed++) {
      const items = MM.ladderRound(seed), sorted = items.slice().sort((a, b) => a[1] - b[1]).map(x => x[0]);
      if (!MM.ladderCorrect(items, sorted) || MM.ladderCorrect(items, sorted.slice().reverse())) bad.push(`ladder ${seed}`);
      for (const q of MM.convertRound(seed)) if (q.opts.length !== 4 || q.opts.filter(o => o === q.right).length !== 1) bad.push(`convert ${q.q}`);
    }
    const conv = MM.convertRound(3).find(q => q.q.startsWith('0.47 A'));
    if (conv && conv.right !== 470) bad.push(`0.47 A = ${conv.right} mA`);
    ok('B16', !bad.length, bad.length ? bad.join(' | ') : 'a mission takes the first due concept it has a twist for; estimates restated (15 Ω, 300 Ω, 10 Ω, 6.25 Ω, 11 mA, 32 kΩ); spot on ≤ 1.25×, right order ≤ 2×; ladders and conversions well formed');
  }
  return seen;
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
      const setD = async d => { for (const [k, v] of Object.entries(d)) { if (k === 'len') await page.$eval('[data-slider="len"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); else await click(`[data-key="${k}"][data-val="${v}"]`); } await page.waitForTimeout(150); };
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
      const tipNote = await page.$eval('[data-habit]', e => e.textContent);
      ok('W7', near(pr, want, 1e-6) && /measured the panel first/.test(tipNote), `${tag} Ω across the panel ${pr?.toFixed(4)} = R + leads + contacts (${want.toFixed(4)}); "${tipNote.slice(0, 40)}"`);
      const r2 = await runIt();
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('st-bench.v1')).m.heater);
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
    await partTwoMissions(b, base, ok);
  } finally { await b.close(); server.close(); }
}

// PART TWO, missions 02–06, the magnitude rounds, the twists and the unlocks (1280 × 900; find the break at 390 too)
async function partTwoMissions(b, base, ok) {
  const C2 = R_.leads + 2 * contact('metal', 0.25);
  const open = async (q, w = 1280, h = 900, seed = null) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    if (seed) await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('st-bench.v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(seed));
    const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(base + q); await page.waitForTimeout(500);
    const drag = async (k, to) => {
      await page.evaluate(() => document.querySelector('.sb-rig__stage').scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(150);
      const g = await page.evaluate(k => __bench.rig.probeGrab(k), k), dest = await to();
      await page.mouse.move(g.grab.x, g.grab.y); await page.mouse.down();
      await page.mouse.move(dest.x + (g.grab.x - g.tip.x), dest.y + (g.grab.y - g.tip.y), { steps: 12 });
      await page.mouse.up(); await page.waitForTimeout(420);
    };
    const pad = id => () => page.evaluate(id => __bench.rig.padScreen(id), id);
    const surf = (id, u) => () => page.evaluate(([id, u]) => __bench.rig.surfScreen(id, u), [id, u]);
    const rd = () => page.evaluate(() => __bench.rig.reading()?.reading);
    const rest = () => page.evaluate(() => { __bench.rig.place('red', ''); __bench.rig.place('black', ''); });
    const tctl = async id => { await page.click(`[data-tctl="${id}"]`); await page.waitForTimeout(250); };
    const design = async d => { for (const [k, v] of Object.entries(d)) { const sl = await page.$(`[data-slider="${k}"]`); if (sl) await page.$eval(`[data-slider="${k}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); else await page.click(`[data-key="${k}"][data-val="${v}"]`); } await page.waitForTimeout(150); };
    const runIt = async () => { await page.click('[data-run]'); await page.waitForFunction(() => document.querySelector('[data-result] .sb-verdict'), null, { timeout: 15000 }); return page.evaluate(() => ({ v: document.querySelector('[data-result] .sb-verdict__mark').textContent, fails: [...document.querySelectorAll('[data-result] .sb-checks li.is-fail')].map(l => [l.dataset.check, l.querySelector('.sb-checks__why').textContent]), chart: !!document.querySelector('[data-result] .sb-chart'), habit: document.querySelector('[data-habit]')?.textContent || '', note: [...document.querySelectorAll('[data-result] .sb-group__note')].map(n => n.textContent).join(' ') })); };
    return { ctx, page, errs, drag, pad, surf, rd, rest, tctl, design, runIt };
  };
  // W11 find the break, by real drags, at 1280 and at 390 (touch)
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const t = await open('?m=break', w, h), { page } = t;
    await page.evaluate(() => { __bench.state.ts.break.fault = { site: 'a2', kind: 'cut', s: 0.5 }; __bench.rig.kick(true); });
    await page.click('[data-mode="beep"]');
    await t.drag('red', t.pad('CA')); await t.drag('black', t.pad('A1'));
    const r1 = await t.rd();
    await t.drag('black', t.pad('A2')); const r2 = await t.rd();
    await t.drag('red', t.pad('A1')); await t.drag('black', t.surf('a2', 0.25)); const r3 = await t.rd();
    await t.drag('black', t.surf('a2', 0.75)); const r4 = await t.rd();
    const count = await page.$eval('[data-breakcount]', e => e.textContent);
    await page.selectOption('[data-mark-site]', 'a2'); await page.selectOption('[data-mark-kind]', 'cut'); await page.click('[data-mark]'); await page.waitForTimeout(300);
    const v = await page.$eval('[data-breakresult] .sb-verdict__mark', e => e.textContent), st = await page.evaluate(() => JSON.parse(localStorage.getItem('st-bench.v1')).m.break);
    const okk = r1.beep && !r2.beep && r2.display === 'OL' && r3.beep && !r4.beep && /Readings so far: 5/.test(count) && /Found it/.test(v) && st.stars === 3;
    ok('W11', okk && !t.errs.length, `${w}px CA→A1 ${r1.display} (beep ${r1.beep}), CA→A2 ${r2.display}, A1→a2@¼ ${r3.display}, A1→a2@¾ ${r4.display}; "${count.slice(0, 22)}"; marked: "${v}", ${st.stars} stars${t.errs[0] ? ' · ' + t.errs[0] : ''}`);
    await t.ctx.close();
  }
  // W12 the stretch sensor: measure the strip out of circuit relaxed and at 30 %, then pass
  {
    const t = await open('?m=stretch'), { page } = t, d = { yarn: 'carbon', knit: 'interlock', len: 10, divider: 33000 };
    await t.design(d); await t.tctl('jumper'); await page.click('[data-mode="ohm"]');
    await t.drag('red', t.pad('S1')); await t.drag('black', t.pad('OUT'));
    const r0 = (await t.rd()).ohms;
    for (let i = 0; i < 3; i++) await t.tctl('stretch');
    await page.waitForTimeout(450); const r30 = (await t.rd()).ohms;
    const w = restStretch(d), res = await t.runIt();
    const bad = await (async () => { await t.design({ yarn: 'silver', knit: 'jersey', len: 20, divider: 330 }); return t.runIt(); })();
    ok('W12', near(r0, w.R0 + C2, 1e-6) && near(r30, w.R1 + C2, 1e-6) && /Passed/.test(res.v) && /relaxed and stretched/.test(res.habit) && /★ for measuring the sensor/.test(res.note) && res.chart && bad.fails.some(([id]) => id === 'current') && !t.errs.length,
      `strip alone ${r0?.toFixed(2)} → ${r30?.toFixed(2)} Ω = R₀, R₁ + leads + contacts (${(w.R0 + C2).toFixed(2)}, ${(w.R1 + C2).toFixed(2)}); carbon interlock 33 kΩ "${res.v}" with chart; silver 20 cm fails ${bad.fails.map(x => x[0]).join(', ')}`);
    await t.ctx.close();
  }
  // W13 electrodes: the meter across them on a sweaty arm, a floating build fails, a good one passes
  {
    const t = await open('?m=ecg'), { page } = t, d = { electrode: 'silver', size: '3', fit: 'compression', lead: 'insulated', ref: 'ref' };
    const r0 = await t.runIt();
    await t.design(d); await t.tctl('sweat'); await page.click('[data-mode="ohm"]');
    await t.drag('red', t.pad('E1')); await t.drag('black', t.pad('E2'));
    const ro = (await t.rd()).ohms, want = 2 * restEcg({ ...d, size: 3 }, true, true).Z + R2.ecg.body + C2;
    const r1 = await t.runIt();
    ok('W13', r0.fails.some(([id, why]) => id === 'ref' && /third electrode/.test(why)) && near(ro, want, 1e-6) && /Passed/.test(r1.v) && !t.errs.length, `the kit as given: fails ${r0.fails.map(x => x[0]).join(', ')}; electrodes on the sweaty arm ${ro?.toFixed(0)} Ω = 2Z + 400 + leads + contacts (${want.toFixed(0)}); silver 3 cm, compression, insulated, reference: "${r1.v}"`);
    await t.ctx.close();
  }
  // W14 washes: measure before, run 30, see the curve
  {
    const t = await open('?m=wash'), { page } = t, d = { trace: 'silver', encap: 'tpu', stitch: 'straight', connector: 'snap' };
    await t.design(d); await page.click('[data-mode="ohm"]');
    await t.drag('red', t.pad('W1')); await t.drag('black', t.pad('W2'));
    const r0 = (await t.rd()).ohms, w = restWash(d), res = await t.runIt();
    await page.waitForTimeout(420); // the display samples about 3 times a second
    const n = await page.evaluate(() => __bench.state.ts.wash.n), r30 = (await t.rd()).ohms;
    ok('W14', near(r0, w.R0 + C2, 1e-6) && /Passed/.test(res.v) && res.chart && n === 30 && near(r30, w.R(30) + C2, 1e-6) && /before washing/.test(res.habit) && !t.errs.length, `before: ${r0?.toFixed(2)} Ω (${(w.R0 + C2).toFixed(2)}); "${res.v}", chart ${res.chart}; after 30 washes the meter reads ${r30?.toFixed(2)} Ω (${(w.R(30) + C2).toFixed(2)})`);
    await t.ctx.close();
  }
  // W15 the LED: current in series through the open switch, then pass
  {
    const t = await open('?m=led'), { page } = t, d = { cell: 'coin', colour: 'red', thread: 'steel', len: 0.4, resistor: '47' };
    await t.design(d); await t.tctl('sw'); await page.click('[data-mode="mA"]');
    await t.drag('red', t.pad('s1')); await t.drag('black', t.pad('s2'));
    const ia = (await t.rd()).amps, lr = restLed({ ...d, resistor: 47 }), want = (3 - 1.9) / (15 + lr.rT + 47 + 10 + R_.mA + C2);
    const res = await t.runIt();
    const blue = await (async () => { await t.design({ colour: 'blue' }); return t.runIt(); })();
    ok('W15', near(ia, want, 1e-6) && /Passed/.test(res.v) && /in series/.test(res.habit) && blue.fails.some(([id, why]) => id === 'lit' && /3.3 V/.test(why)) && !t.errs.length, `${(ia * 1000).toFixed(2)} mA through the meter in series (${(want * 1000).toFixed(2)}); "${res.v}"; blue on a coin cell: ${blue.fails.map(x => x[0]).join(', ')}`);
    await t.ctx.close();
  }
  // W16 the magnitude rounds, played through
  {
    const t = await open('?m=scale'), { page } = t;
    await page.click('[data-round="convert"]');
    for (let i = 0; i < 6; i++) { const right = await page.evaluate(() => __bench.scale.items[__bench.scale.i].right); await page.click(`[data-conv="${right}"]`); await page.waitForTimeout(1000); }
    const conv = await page.$eval('[data-scalebody] .sb-verdict__mark', e => e.textContent);
    await page.click('[data-round="ladder"]');
    const order = await page.evaluate(() => __bench.scale.items.slice().sort((a, b) => a[1] - b[1]).map(x => x[0]));
    for (const name of order) await page.click(`[data-rung="${name.replace(/"/g, '\\"')}"]`);
    const lad = await page.$eval('[data-scalebody] .sb-verdict__mark', e => e.textContent);
    await page.click('[data-round="estimate"]');
    for (let i = 0; i < 8; i++) { await page.click('[data-estgo]'); await page.click('[data-estgo]'); }
    const est = await page.$eval('[data-scalebody] .sb-verdict__mark', e => e.textContent), stored = await page.evaluate(() => JSON.parse(localStorage.getItem('st-bench.v1')).scale);
    ok('W16', conv === '6 of 6' && lad === '1 of 1' && /^0 of 16/.test(est) && stored.played === 3 && !t.errs.length, `convert "${conv}", ladder "${lad}", estimate answered with the slider untouched "${est}" (must be 0: the track never opens near the answer); ${stored.played} rounds stored`);
    await t.ctx.close();
  }
  // W17 a missed concept comes back as a twist, in a different mission
  {
    const due = { box: 0, wrong: 1, right: 0, due: 0 };
    const t = await open('?m=break', 1280, 900, { tasks: {}, journal: [], concepts: { 'powered-ohm': due }, m: {}, runs: 0, breakSeed: 4, scale: { best: {}, played: 0 } }), { page } = t;
    const tw = await page.$eval('[data-twist]', e => e.textContent).catch(() => '');
    const ctrl = await page.$eval('[data-tctl="ctrl"]', e => e.textContent);
    await page.click('[data-mode="ohm"]'); await t.drag('red', t.pad('CA')); await t.drag('black', t.pad('CB'));
    const hint = await page.$eval('[data-hint]', e => e.textContent), c = await page.evaluate(() => JSON.parse(localStorage.getItem('st-bench.v1')).concepts['powered-ohm']);
    const t2 = await open('?m=ecg', 1280, 900, { tasks: {}, journal: [], concepts: { 'sweat-bridge': due }, m: {}, runs: 0, breakSeed: 1, scale: { best: {}, played: 0 } });
    const lead = await t2.page.$eval('[data-key="lead"][aria-pressed="true"]', e => e.dataset.val), tw2 = await t2.page.$eval('[data-twist]', e => e.textContent).catch(() => '');
    ok('W17', /still plugged in/.test(tw) && /off/.test(ctrl) && /wrong/.test(hint) && c.wrong >= 2 && lead === 'bare' && /bare stitched leads/.test(tw2) && !t.errs.length && !t2.errs.length, `powered-ohm due: "${tw}" and the controller is on ("${ctrl}"); Ω on it: "${hint.slice(0, 40)}…", missed again (${c.wrong}); sweat-bridge due: the electrodes mission starts with ${lead} leads ("${tw2}")`);
    await t.ctx.close(); await t2.ctx.close();
  }
  // W18 unlocks: a mission opens when the one before has passed, or after three tries
  {
    const fresh = await open('');
    const lock0 = await fresh.page.evaluate(() => ['heater', 'break', 'stretch', 'scale'].map(id => !document.querySelector(`[data-go="${id}"]`).disabled));
    await fresh.ctx.close();
    const tried = await open('', 1280, 900, { tasks: {}, journal: [], concepts: {}, m: { heater: { attempts: [{}, {}, {}], stars: 0 }, break: { attempts: [{}], stars: 2 } }, runs: 3, breakSeed: 1, scale: { best: {}, played: 0 } });
    const lock1 = await tried.page.evaluate(() => ['break', 'stretch', 'ecg', 'scale'].map(id => !document.querySelector(`[data-go="${id}"]`).disabled));
    await tried.ctx.close();
    ok('W18', JSON.stringify(lock0) === '[true,false,false,false]' && JSON.stringify(lock1) === '[true,true,false,true]', `fresh: heater/break/stretch/scale open ${lock0.join('/')}; after 3 heater tries and a passed break: break/stretch/ecg/scale ${lock1.join('/')}`);
  }
  // W19 every mission page: no sideways scroll at the fold sizes, tap targets
  {
    const over = [], small = [], errs = [];
    for (const m of ['break', 'stretch', 'ecg', 'wash', 'led', 'scale']) for (const [w, h] of [[890, 626], [466, 678], [390, 844]]) {
      const t = await open('?m=' + m, w, h); errs.push(...t.errs);
      const sw = await t.page.evaluate(() => document.documentElement.scrollWidth); if (sw > w + 1) over.push(`${m}@${w} ${sw}`);
      if (w === 390) small.push(...(await t.page.evaluate(() => [...document.querySelectorAll('main button:not([disabled]), main select, main summary, main input[type=range]')].filter(e => e.offsetParent).map(e => [e.textContent.trim().slice(0, 20) || e.tagName, e.getBoundingClientRect().height]).filter(([, h]) => h < 43.5))).map(x => `${m}: ${x.join(' ')}`));
      await t.ctx.close();
    }
    ok('W19', !over.length && !small.length && !errs.length, `${over.length ? 'sideways: ' + over.join(', ') : 'no sideways scroll at 890, 466, 390 on six mission pages'}; ${small.length ? 'under 44 px: ' + small.slice(0, 3).join(', ') : 'every control ≥ 44 px at 390'}${errs[0] ? '; ' + errs[0] : ''}`);
  }
}

// ---------------------------------------------------------------------------------------------
async function run(dir, quiet) {
  const fails = new Set();
  const ok = (id, c, m) => { if (!quiet) console.log((c ? 'ok   ' : 'FAIL ') + id + ' ' + m); if (!c) fails.add(id); };
  try { await partOne(dir, ok); } catch (e) { ok('B*', false, 'threw: ' + e.message); }
  try { await partOneMissions(dir, ok); } catch (e) { ok('B1x', false, 'threw: ' + e.stack.split('\n').slice(0, 2).join(' ')); }
  if (!NO_BROWSER) { try { await partTwo(dir, ok); } catch (e) { ok('W*', false, 'threw: ' + String(e.message).split('\n')[0]); } }
  return fails;
}

const MUTANTS = [
  { id: 'parallel-is-1-over-N', file: 'smart-textiles-bench-physics.js', from: 'const rHeater = rLine / N;', to: 'const rHeater = rLine;', breaks: ['B1', 'B2', 'W6', 'W7', 'W8', 'W9'] },
  { id: 'insulation-is-inert', file: 'smart-textiles-bench-physics.js', from: 'const gTot = THERMAL.gSkin + ins.gOut;', to: 'const gTot = THERMAL.gSkin + 0.03;', breaks: ['B1', 'B2'] },
  { id: 'the-leads-are-free', file: 'smart-textiles-bench-physics.js', from: 'const leads = METER.leadsOhm;', to: 'const leads = 0;', breaks: ['B3', 'B4', 'B5', 'B6', 'B7', 'B14', 'B15', 'W3', 'W7', 'W8', 'W12', 'W13', 'W14', 'W15'] },
  { id: 'the-fuse-never-blows', file: 'smart-textiles-bench-physics.js', from: 'if (Math.abs(I) > METER.mAFuseA) {', to: 'if (false) {', breaks: ['B3', 'W5'] },
  { id: 'ohms-ignore-the-circuit', file: 'smart-textiles-bench-physics.js', from: "if (Math.abs(vth) > 0.01) out.events.push('powered-ohm');", to: '', breaks: ['B5', 'B14', 'W17'] },
  { id: 'pressure-is-inert', file: 'smart-textiles-bench-physics.js', from: 'return c.k * Math.pow(Math.max(press, 0.05), -c.n);', to: 'return c.k;', breaks: ['B3', 'B4', 'B5', 'B6', 'B7', 'B14', 'B15', 'W4', 'W7', 'W8', 'W14', 'W15'] },
  { id: 'a-miss-does-not-reset', file: 'smart-textiles-bench-physics.js', from: 'const box = correct ? Math.min((rec?.box ?? 0) + (rec ? 1 : 2), BOX_GAP.length - 1) : 0;', to: 'const box = Math.min((rec?.box ?? 0) + 1, BOX_GAP.length - 1);', breaks: ['B8'] },
  { id: 'solder-takes-anything', file: 'smart-textiles-bench-physics.js', from: 'if (y.solder === \'poor\') return 2; return Infinity;', to: 'return JOINTS.solder.ohm;', breaks: ['B1', 'B2'] },
  { id: 'stainless-never-saturates', file: 'smart-textiles-bench-missions.js', from: 'const R = f.D ? (e => R0 * (1 - f.D * (1 - Math.exp(-e / f.e0)))) : (e => R0 * (1 + f.gf * e));', to: 'const R = e => R0 * (1 + (f.gf ?? -f.D / f.e0) * e);', breaks: ['B10'] },
  { id: 'divider-current-at-the-high-end', file: 'smart-textiles-bench-missions.js', from: 'const iMax = STRETCH.vs / (Math.min(R0, R1) + Rd);', to: 'const iMax = STRETCH.vs / (Math.max(R0, R1) + Rd);', breaks: ['B10'] },
  { id: 'hum-ignores-the-mismatch', file: 'smart-textiles-bench-missions.js', from: 'vcm * ECG.mismatch * Z / ECG.zcm;', to: 'vcm * Z / ECG.zcm;', breaks: ['B11', 'W13'] },
  { id: 'sweat-never-shorts-the-leads', file: 'smart-textiles-bench-missions.js', from: "const shunted = d.lead === 'bare' && sweaty;", to: 'const shunted = false;', breaks: ['B11'] },
  { id: 'encapsulation-is-inert', file: 'smart-textiles-bench-missions.js', from: 'const rate = t.rate * e.k * s.k;', to: 'const rate = t.rate * s.k;', breaks: ['B12', 'W14'] },
  { id: 'the-thread-is-not-in-the-loop', file: 'smart-textiles-bench-missions.js', from: 'rTot = c.ohm + rThread + +d.resistor + LEDM.ledOhm;', to: 'rTot = c.ohm + +d.resistor + LEDM.ledOhm;', breaks: ['B13'] },
  { id: 'a-loose-snap-never-closes', file: 'smart-textiles-bench-missions.js', from: "const pressOn = id => ['red', 'black'].some(", to: "const pressOn = id => false && ['red', 'black'].some(", breaks: ['B14'] },
  { id: 'a-crack-is-a-cut', file: 'smart-textiles-bench-missions.js', from: "if (fault.kind === 'cut') { prev", to: "if (fault.kind === 'cut' || fault.kind === 'crack') { prev", breaks: ['B14'] },
  { id: 'the-top-probe-takes-the-grab', file: 'smart-textiles-bench-rig.js', from: "const k = seg('red') <= seg('black') ? 'red' : 'black', p = S.probes[k];", to: 'const k = pg.dataset.probe, p = S.probes[k];', breaks: ['W11'] },
  { id: 'the-estimate-opens-near-the-answer', file: 'smart-textiles-bench.js', from: 'const lo = q.a / Math.pow(10, 4 * pos), hi = lo * 1e4;', to: 'const lo = q.a / Math.pow(10, 1.5 + ((scale.seed + scale.i * 7) % 10) / 10), hi = lo * 1e4;', breaks: ['W16'] },
  { id: 'the-twist-never-comes', file: 'smart-textiles-bench-missions.js', from: 'const id = (due || []).find(c => t[c]);', to: 'const id = null;', breaks: ['B16', 'W17'] },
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
