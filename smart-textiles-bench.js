// smart-textiles-bench.js — the page controller for The Bench (/smart-textiles-bench.html).
//
// Two things to play in phase 1: METER PRACTICE (four targets, eleven things to try, each explained only after
// you've done it) and MISSION 1, THE HEATED GLOVE PANEL (pick a yarn, a layout, a length, insulation and a
// joint; measure it; predict it; run it; read why it passed or failed). Everything you learn goes in the bench
// journal; concepts you got wrong are scheduled to come back inside later missions (scheduleConcept).
// Progress lives in localStorage 'st-bench.v1'. Test hook: window.__bench.

import * as P from './smart-textiles-bench-physics.js';
import { TARGETS, PRACTICE } from './smart-textiles-bench-targets.js';
import { createRig } from './smart-textiles-bench-rig.js';

const KEY = 'st-bench.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let store = Object.assign({ tasks: {}, journal: [], concepts: {}, heater: { attempts: [], stars: 0, design: null }, runs: 0 }, load());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode */ } };

// ---------------------------------------------------------------------------------------------
// the journal: one short line per thing learned, written the first time it happens
// ---------------------------------------------------------------------------------------------
export const LINES = {
  leads: 'The leads read about 0.2 Ω on their own. REL subtracts them.',
  rel: 'REL zeroes the leads, so a low reading is the part alone.',
  volts: 'Voltage is measured across a part, in parallel, without breaking anything.',
  negative: 'A minus sign in V: the leads are reversed. Red goes to +.',
  open: 'OL means over the top range: no path, or too faint to measure.',
  beep: 'Continuity beeps under about 30 Ω. It finds breaks; it doesn’t measure.',
  'ohm-length': 'Thread resistance grows with length: Ω/m × metres.',
  pressure: 'On fabric, pressing harder lowers the contact resistance. The contact can be most of the reading.',
  body: 'Dry skin, hand to hand: hundreds of kΩ to MΩ, mostly at the fingertips.',
  'body-sweat': 'Sweat drops skin resistance about tenfold.',
  'powered-ohm': 'Never measure ohms on a powered circuit: its own voltage fakes the reading.',
  'current-series': 'Current is measured through: open the loop and make the meter part of it.',
  'current-parallel': 'On amps the meter is a near-short. Across a part it steals the current.',
  'current-bypass': 'If the loop is still closed beside the meter, the current skips the meter.',
  'fuse-blows': 'The mA jack is fused at 400 mA. Across a source it’s a short: the fuse blows.',
  'jack-10A': 'The 10 A jack is a 0.02 Ω path to COM whatever the dial says.',
  'jack-A': 'Amps above 400 mA go in at the 10 A jack.',
  'bank-off': 'Power banks switch off below about 80 mA: they think nothing is plugged in.',
  'bank-trip': 'Above its 2 A limit a power bank cuts its output.',
  'ohm-panel': 'Lines in parallel: R = Ω/m × length ÷ lines².',
  // heater checks (by concept)
  'joint-solder': 'Stainless and carbon won’t take ordinary solder. Crimp, snap or sew them.',
  'bank-limit': 'I = V/R: too little R and a 5 V bank trips; too much and it switches off.',
  colder: 'At a fixed voltage, longer is colder: P = V²/R.',
  parallel: 'Lines in parallel cut R as 1/N²: the way to cover a big panel at 5 V.',
  square: 'Heat goes with the square: a small drop in R is a big rise in heat.',
  outward: 'Heat flows both ways: insulate outward or the cold air takes it.',
  runtime: 'Hours = watt-hours ÷ watts. Every watt you don’t need is runtime.',
  spacing: 'Too far apart heats in stripes; too close won’t stitch or bend.',
  'sweat-bridge': 'Sweat conducts: it bridges bare turns at different voltages.',
  budget: 'Yarn is charged by the metre.',
};
const MISTAKES = new Set(['fuse-blows', 'jack-10A', 'jack-A', 'current-parallel', 'current-bypass', 'powered-ohm', 'negative', 'bank-trip']);
function learn(id, from) {
  if (!LINES[id] || store.journal.some(j => j.id === id)) return false;
  store.journal.push({ id, text: LINES[id], from, at: Date.now() }); save(); renderJournal(); return true;
}
function concept(id, correct) { store.concepts[id] = P.scheduleConcept(store.concepts[id], correct, store.runs); save(); }

// ---------------------------------------------------------------------------------------------
// meter practice
// ---------------------------------------------------------------------------------------------
const nodesOf = h => new Set([h.red?.node || h.red?.pad || h.red?.surf, h.black?.node || h.black?.pad || h.black?.surf]);
const padsOf = h => new Set([h.red?.pad || h.red?.surf || h.red?.node, h.black?.pad || h.black?.surf || h.black?.node]);
export const TASKS = [
  { id: 'tips', where: 'any', text: 'Dial on Ω. Touch the two probe tips together.', done: x => x.meter.mode === 'ohm' && x.hits.red?.node === 'TIPS' && x.hits.black?.node === 'TIPS' && x.reading.range != null && !x.meter.rel },
  { id: 'rel', where: 'any', text: 'Press REL with the tips still together.', done: x => x.meter.rel && x.hits.red?.node === 'TIPS' && x.hits.black?.node === 'TIPS' && Math.abs(x.reading.ohms ?? 9) < 0.05 },
  { id: 'volts', where: 'bank', text: 'Measure the power bank’s voltage.', done: x => x.meter.mode === 'V' && x.hits.red?.node === 'B+' && x.hits.black?.node === 'B-' && x.reading.value > 4.9 },
  { id: 'swap', where: 'bank', text: 'Now swap the two probes round.', done: x => x.meter.mode === 'V' && x.reading.value < -4.9 },
  { id: 'trace', where: 'garment', text: 'Measure the stitched trace, snap to patch.', done: x => x.meter.mode === 'ohm' && padsOf(x.hits).has('snap') && (padsOf(x.hits).has('patch') || [x.hits.red, x.hits.black].some(h => h?.surf === 'trace' && h.s > 0.9)) && x.reading.ohms > 5 && x.reading.ohms < 25 },
  { id: 'press', where: 'garment', text: 'Both probes on the patch, then press and hold.', done: x => x.explain?.id === 'pressure' },
  { id: 'body', where: 'hands', text: 'Measure yourself: one probe on each fingertip.', done: x => x.meter.mode === 'ohm' && x.ts.moist === 'dry' && nodesOf(x.hits).has('HL') && nodesOf(x.hits).has('HR') && x.reading.ohms > 1e5 },
  { id: 'sweat', where: 'hands', text: 'Go for a run, then measure again.', done: x => x.meter.mode === 'ohm' && x.ts.moist === 'sweaty' && nodesOf(x.hits).has('HL') && nodesOf(x.hits).has('HR') && x.reading.ohms != null },
  { id: 'powered', where: 'led', text: 'With the LED lit, measure the resistor in Ω.', done: x => x.meter.mode === 'ohm' && x.ts.sw && padsOf(x.hits).has('r1') && padsOf(x.hits).has('r2') && x.reading.events.includes('powered-ohm') },
  { id: 'resistor', where: 'led', text: 'Switch off and measure the resistor again.', done: x => x.meter.mode === 'ohm' && !x.ts.sw && padsOf(x.hits).has('r1') && padsOf(x.hits).has('r2') && x.reading.ohms > 60 && x.reading.ohms < 76 },
  { id: 'series', where: 'led', text: 'Measure the current the LED draws.', done: x => x.explain?.id === 'current-series' && Math.abs(x.reading.amps) > 0.005 && Math.abs(x.reading.amps) < 0.02 },
];
const HINTS = {
  bank: 'A USB power bank on a breakout board. What does it push?',
  garment: 'An electrode patch, its stitched trace and the snap it runs to.',
  hands: 'Your two hands. Probes on the fingertips.',
  led: 'A sewn LED circuit: coin cell, switch, resistor, LED.',
  heater: 'Your design, on the bench. Measure it before you power it.',
};

// ---------------------------------------------------------------------------------------------
// page state
// ---------------------------------------------------------------------------------------------
const $ = s => document.querySelector(s);
const state = { mission: 'practice', target: 'bank', ts: {}, heater: null, run: null, measuredR: false, prediction: null };
for (const id of [...PRACTICE, 'heater']) state.ts[id] = TARGETS[id].init();
if (store.heater.design) Object.assign(state.ts.heater.design, store.heater.design);

const rig = createRig($('[data-rig]'), {
  hintFor: id => HINTS[id],
  onRead: (x, evs) => onRead(x, evs),
  onAct: () => {},
  onTargetControl: (id) => { if (state.mission === 'heater' && (id === 'snap' || id === 'bankpow')) stopRun(false); },
});

function onRead(x) {
  if (!x?.reading) return;
  const ex = x.explain;
  if (ex) {
    if (learn(ex.id, state.mission === 'heater' ? 'Glove panel' : 'Meter practice')) flash(`New in your journal: ${LINES[ex.id]}`);
    if (MISTAKES.has(ex.id)) { if (!state.seenMistake?.[ex.id]) { (state.seenMistake ||= {})[ex.id] = 1; concept(ex.id, false); } }
    if (ex.id === 'current-series') { if (!state.seenSeries) { state.seenSeries = 1; concept('current-parallel', true); } }
  }
  const ctx = { ...x, meter: rig.S.meter, ts: state.ts[state.target] };
  if (state.mission === 'practice') {
    let changed = false;
    for (const t of TASKS) if (!store.tasks[t.id] && (t.where === 'any' || t.where === state.target) && t.done(ctx)) { store.tasks[t.id] = Date.now(); changed = true; }
    if (changed) { save(); renderTasks(); renderMap(); }
  } else if (state.mission === 'heater') {
    const h = new Set([x.hits.red?.node, x.hits.black?.node]);
    if (rig.S.meter.mode === 'ohm' && h.has('P+') && h.has('P-') && x.reading.ohms != null && !state.ts.heater.on) { if (!state.measuredR) { state.measuredR = true; renderRunPanel(); } }
  }
}

// ---------------------------------------------------------------------------------------------
// the mission map and the practice panel
// ---------------------------------------------------------------------------------------------
export const MISSIONS = [
  { id: 'practice', n: '00', name: 'Meter practice', sub: 'Eleven things to try with the meter.' },
  { id: 'heater', n: '01', name: 'Heated glove panel', sub: 'About 40 °C from a 5 V bank, for 3 hours.' },
  { id: 'break', n: '02', name: 'Find the break', sub: 'A sensor stopped working. Continuity.', locked: true },
  { id: 'stretch', n: '03', name: 'A stretch sensor you can read', sub: 'Make the signal move enough.', locked: true },
  { id: 'ecg', n: '04', name: 'Electrodes on a sweaty arm', sub: 'A clean ECG/EMG signal, moving.', locked: true },
  { id: 'wash', n: '05', name: 'Thirty washes', sub: 'A trace that survives the machine.', locked: true },
  { id: 'led', n: '06', name: 'An LED sewn in thread', sub: 'Light it, and keep it lit.', locked: true },
  { id: 'scale', n: '··', name: 'Ohms to megohms', sub: 'Magnitude rounds, between missions.', locked: true },
];
function renderMap() {
  const done = Object.keys(store.tasks).length;
  $('[data-map]').innerHTML = MISSIONS.map(m => {
    const st = m.id === 'practice' ? `${done} of ${TASKS.length}` : m.id === 'heater' ? (store.heater.stars ? '★'.repeat(store.heater.stars) + '☆'.repeat(3 - store.heater.stars) : store.heater.attempts.length ? `${store.heater.attempts.length} tried` : 'open') : 'phase 2';
    return `<li><button type="button" class="sb-mission${state.mission === m.id ? ' is-on' : ''}" data-go="${m.id}" ${m.locked ? 'disabled' : ''} aria-pressed="${state.mission === m.id}"><span class="sb-mission__n">${m.n}</span><span class="sb-mission__name">${m.name}</span><span class="sb-mission__sub">${m.sub}</span><span class="sb-mission__state">${m.locked ? '🔒 ' : ''}${st}</span></button></li>`;
  }).join('');
  $('[data-map]').querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
}
function renderTasks() {
  const el = $('[data-tasks]');
  const mine = TASKS.filter(t => t.where === 'any' || t.where === state.target);
  const next = mine.find(t => !store.tasks[t.id]);
  el.innerHTML = `<ol class="sb-tasks">${mine.map(t => `<li class="${store.tasks[t.id] ? 'is-done' : t === next ? 'is-next' : ''}" data-task="${t.id}"><span class="sb-tick" aria-hidden="true">${store.tasks[t.id] ? '✓' : t === next ? '→' : '·'}</span>${t.text}${store.tasks[t.id] ? '<span class="sr"> (done)</span>' : ''}</li>`).join('')}</ol>`;
}
function renderTargetTabs() {
  $('[data-ttabs]').innerHTML = PRACTICE.map(id => `<button type="button" class="sb-chip" role="tab" data-target="${id}" aria-selected="${state.target === id}">${TARGETS[id].name}</button>`).join('');
  $('[data-ttabs]').querySelectorAll('[data-target]').forEach(b => b.addEventListener('click', () => { state.target = b.dataset.target; rig.setTarget(TARGETS[state.target], state.ts[state.target]); renderTargetTabs(); renderTasks(); }));
}

// ---------------------------------------------------------------------------------------------
// mission 1: the heated glove panel
// ---------------------------------------------------------------------------------------------
const D = () => state.ts.heater.design;
const fmt = (v, d = 2) => Number.isFinite(v) ? (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(d)) : '∞';
function renderDesign() {
  const d = D(), r = P.heaterRun(d);
  const chips = (key, entries, render) => entries.map(([v, label, sub]) => `<button type="button" class="sb-opt" data-key="${key}" data-val="${v}" aria-pressed="${String(d[key]) === String(v)}"><span class="sb-opt__name">${label}</span>${sub ? `<span class="sb-opt__sub">${sub}</span>` : ''}</button>`).join('');
  $('[data-design]').innerHTML = `
    <fieldset class="sb-group"><legend>Yarn</legend><div class="sb-opts">${chips('yarn', Object.entries(P.YARNS).map(([k, y]) => [k, y.name, `${y.ohmPerM} Ω/m · ${y.cost}/m`]))}</div><p class="sb-group__note" data-yarnnote>${P.YARNS[d.yarn].note}</p></fieldset>
    <fieldset class="sb-group"><legend>Layout</legend><div class="sb-opts">${chips('lines', Object.entries(P.LAYOUTS).map(([k, v]) => [k, v, +k > 1 ? `bus bars +${P.BUS_COST}` : '']))}</div></fieldset>
    <fieldset class="sb-group"><legend>Yarn length, all lines together</legend>
      <div class="sb-slider"><input type="range" min="${P.BRIEF.lenMin}" max="${P.BRIEF.lenMax}" step="${P.BRIEF.lenStep}" value="${d.len}" data-len aria-label="Yarn length in metres"><output data-lenout>${fmt(d.len)} m</output></div>
      <p class="sb-group__note" data-lennote>${fmt(d.len / d.lines)} m per line · runs ${fmt(r.spacingMM, 1)} mm apart</p></fieldset>
    <fieldset class="sb-group"><legend>Insulation</legend><div class="sb-opts">${chips('insulation', Object.entries(P.INSULATION).map(([k, v]) => [k, v.name, v.cost ? `+${v.cost}` : 'free']))}</div></fieldset>
    <fieldset class="sb-group"><legend>Joint, yarn to cable</legend><div class="sb-opts">${chips('joint', Object.entries(P.JOINTS).map(([k, v]) => [k, v.name, `+${v.cost}`]))}</div></fieldset>
    <p class="sb-cost" data-cost>Cost so far: ${fmt(r.cost, 1)} of ${P.BRIEF.budget} credits</p>`;
  $('[data-design]').querySelectorAll('[data-key]').forEach(b => b.addEventListener('click', () => setDesign(b.dataset.key, b.dataset.key === 'lines' ? +b.dataset.val : b.dataset.val)));
  const len = $('[data-len]');
  len.addEventListener('input', () => setDesign('len', +len.value, true));
}
function setDesign(key, val, soft) {
  D()[key] = val; store.heater.design = { ...D() }; save();
  stopRun(true); state.measuredR = false; state.prediction = null;
  if (soft) { const r = P.heaterRun(D()); $('[data-lenout]').textContent = `${fmt(D().len)} m`; $('[data-lennote]').textContent = `${fmt(D().len / D().lines)} m per line · runs ${fmt(r.spacingMM, 1)} mm apart`; $('[data-cost]').textContent = `Cost so far: ${fmt(r.cost, 1)} of ${P.BRIEF.budget} credits`; }
  else renderDesign();
  renderRunPanel(); rig.kick(true);
}
// prediction: a log slider from 0.1 W to 30 W
const predW = v => Math.pow(10, -1 + 2.477 * v);
function renderRunPanel() {
  const el = $('[data-runpanel]'), d = D();
  const pv = state.prediction == null ? 0.5 : Math.log10(state.prediction / 0.1) / 2.477;
  el.innerHTML = `
    <div class="sb-predict"><label for="sb-pred">Before you run it: about how many watts will the panel make?</label>
      <div class="sb-slider"><input id="sb-pred" type="range" min="0" max="1" step="0.005" value="${pv.toFixed(3)}" data-pred><output data-predout>${state.prediction == null ? 'not yet' : fmt(state.prediction) + ' W'}</output></div>
      <p class="sb-group__note">${state.measuredR ? '✓ You measured the panel first.' : 'Tip: put the meter across the panel’s two pads on Ω first. P = V²/R.'}</p></div>
    <div class="sb-row"><button type="button" class="sb-btn sb-btn--go" data-run>Run the bench test</button><span class="sb-row__note" data-runnote></span></div>
    <div class="sb-result" data-result aria-live="polite"></div>
    <div class="sb-attempts" data-attempts></div>`;
  const pred = el.querySelector('[data-pred]');
  pred.addEventListener('input', () => { state.prediction = predW(+pred.value); el.querySelector('[data-predout]').textContent = `${fmt(state.prediction)} W`; });
  el.querySelector('[data-run]').addEventListener('click', startRun);
  renderAttempts();
}
function renderAttempts() {
  const a = store.heater.attempts.slice(-6).reverse();
  $('[data-attempts]').innerHTML = a.length ? `<h4>Your runs</h4><ol class="sb-log">${a.map(x => `<li class="${x.pass ? 'is-pass' : ''}"><span>${x.pass ? '✓' : '✕'}</span> ${P.YARNS[x.d.yarn].name.split(',')[0]}, ${x.d.lines === 1 ? 'one zig-zag' : x.d.lines + ' lines'}, ${fmt(x.d.len)} m, ${P.INSULATION[x.d.insulation].name.toLowerCase()} → ${fmt(x.T, 1)} °C, ${fmt(x.P)} W${x.fail ? ` · ${x.fail}` : ''}</li>`).join('')}</ol>` : '';
}

let clock = 0;
const SIM_SECONDS = 300, REAL_SECONDS = 5;
function startRun() {
  const ts = state.ts.heater;
  stopRun(true);
  ts.snapped = true; ts.on = true; ts.tripped = false; ts.simT = 0; ts.running = true;
  rig.refreshControls();
  const res = P.heaterChecks(D());
  state.run = { res, t0: performance.now(), predicted: state.prediction, measured: state.measuredR };
  $('[data-result]').innerHTML = `<p class="sb-running">Running: 5 minutes on the bench…</p>`;
  const tick = now => {
    const k = Math.min(1, (now - state.run.t0) / 1000 / REAL_SECONDS);
    ts.simT = k * SIM_SECONDS;
    const live = !ts.tripped && ts.on && ts.snapped && !res.run.open && !res.run.tripped;
    ts.temp = live ? P.tempAt(res.run, ts.simT) : res.run.t0;
    $('[data-runnote]').textContent = `t = ${Math.round(ts.simT)} s · ${ts.temp.toFixed(1)} °C`;
    rig.kick();
    if (k < 1) clock = requestAnimationFrame(tick); else finishRun();
  };
  clock = requestAnimationFrame(tick);
}
function stopRun(reset) {
  cancelAnimationFrame(clock); clock = 0;
  const ts = state.ts.heater; ts.running = false;
  if (reset) { ts.temp = null; ts.on = false; ts.snapped = false; ts.tripped = false; rig.refreshControls?.(); }
}
export function stars({ pass, measured, predicted, power }) {
  if (!pass) return 0;
  let s = 1; if (measured) s++; if (predicted != null && power > 0 && Math.abs(predicted - power) / power <= 0.25) s++;
  return s;
}
function finishRun() {
  const { res, predicted, measured } = state.run, r = res.run, ts = state.ts.heater;
  ts.running = false; clock = 0;
  store.runs += 1;
  for (const c of res.checks) { if (!c.pass) { concept(c.concept, false); learn(c.concept, 'Glove panel'); } else if (store.concepts[c.concept]?.wrong) concept(c.concept, true); }
  const st = stars({ pass: res.pass, measured, predicted, power: r.pHeater });
  const firstFail = res.checks.find(c => !c.pass);
  store.heater.attempts.push({ d: { ...D() }, pass: res.pass, T: r.tSS, P: r.pHeater, I: r.I, stars: st, fail: firstFail ? firstFail.id : null, at: Date.now() });
  if (st > store.heater.stars) store.heater.stars = st;
  save(); renderMap(); renderAttempts();
  const predLine = predicted == null ? 'No prediction this time.' : `You predicted ${fmt(predicted)} W; it made ${fmt(r.pHeater)} W${Math.abs(predicted - r.pHeater) / Math.max(r.pHeater, 1e-9) <= 0.25 ? ' (within 25 %: ★)' : ''}.`;
  $('[data-result]').innerHTML = `
    <div class="sb-verdict ${res.pass ? 'is-pass' : 'is-fail'}"><span class="sb-verdict__mark">${res.pass ? '✓ Passed' : '✕ Not yet'}</span>
      <span class="sb-verdict__nums">${fmt(r.rHeater)} Ω · ${fmt(r.I)} A · ${fmt(r.pHeater)} W · ${fmt(r.tSS, 1)} °C · ${fmt(r.runtimeH, 1)} h</span></div>
    <ul class="sb-checks">${res.checks.map(c => `<li class="${c.pass ? 'is-pass' : 'is-fail'}" data-check="${c.id}"><span class="sb-checks__mark">${c.pass ? '✓' : '✕'}</span><span class="sb-checks__name">${({ joint: 'Joint', bank: 'Power bank', temp: 'Temperature', runtime: 'Runtime', spacing: 'Even heat', sweat: 'Sweat', budget: 'Budget' })[c.id]}</span><span class="sb-checks__val">${c.value}</span><span class="sb-checks__why">${c.why}${c.link ? ` <a href="${c.link}">More →</a>` : ''}</span></li>`).join('')}</ul>
    <p class="sb-group__note">${predLine} ${res.pass ? `${'★'.repeat(st)}${'☆'.repeat(3 - st)}: ★ for passing${measured ? ', ★ for measuring it first' : ', another for measuring R before powering'}${predicted != null && st === 3 ? ', ★ for the prediction' : ', another for predicting the watts within 25 %'}.` : 'Change one thing and run it again. Nothing is lost by failing.'}</p>`;
}

// ---------------------------------------------------------------------------------------------
// the journal
// ---------------------------------------------------------------------------------------------
function renderJournal() {
  const el = $('[data-journal]'); if (!el) return;
  const due = Object.entries(store.concepts).filter(([, r]) => r.wrong > 0).sort((a, b) => a[1].due - b[1].due);
  el.innerHTML = `${store.journal.length ? `<ol class="sb-journal">${store.journal.map(j => `<li><span class="sb-journal__from">${j.from}</span>${j.text}</li>`).join('')}</ol>` : '<p class="sb-group__note">Empty so far. It fills as you find things out on the bench.</p>'}
    ${due.length ? `<h4>Coming back in later missions</h4><ul class="sb-due">${due.map(([id, r]) => `<li>${LINES[id] || id} <span class="sb-due__when">${r.due <= store.runs ? 'next mission' : `in ${r.due - store.runs} mission${r.due - store.runs === 1 ? '' : 's'}`}</span></li>`).join('')}</ul>` : ''}`;
}
let flashT = 0;
function flash(text) { const el = $('[data-flash]'); el.textContent = text; el.hidden = false; clearTimeout(flashT); flashT = setTimeout(() => { el.hidden = true; }, 4200); }

// ---------------------------------------------------------------------------------------------
// switching missions
// ---------------------------------------------------------------------------------------------
function go(id) {
  stopRun(true);
  state.mission = id;
  const heater = id === 'heater';
  $('[data-practice]').hidden = heater; $('[data-mission1]').hidden = !heater; $('[data-mission1-run]').hidden = !heater;
  $('[data-title]').textContent = MISSIONS.find(m => m.id === id).name;
  if (heater) { state.target = 'heater'; rig.setTarget(TARGETS.heater, state.ts.heater); renderDesign(); renderRunPanel(); }
  else { if (state.target === 'heater') state.target = 'bank'; rig.setTarget(TARGETS[state.target], state.ts[state.target]); renderTargetTabs(); renderTasks(); }
  renderMap();
}
$('[data-reset]').addEventListener('click', () => { if (!confirm('Clear your bench progress and journal?')) return; store = { tasks: {}, journal: [], concepts: {}, heater: { attempts: [], stars: 0, design: null }, runs: 0 }; save(); renderJournal(); go(state.mission); });

go(new URLSearchParams(location.search).get('m') === 'heater' ? 'heater' : 'practice');
renderJournal();

window.__bench = { rig, state, store: () => store, P, TARGETS, go, startRun, stars, heaterChecks: P.heaterChecks };
