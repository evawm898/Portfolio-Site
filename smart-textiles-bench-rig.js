// smart-textiles-bench-rig.js — the virtual multimeter and its two probes, on one SVG with whatever the probes
// can touch (a target from smart-textiles-bench-targets.js). Touch first: drag a probe by its handle onto a pad,
// a trace, a fabric patch or a fingertip; keep holding it there and you press harder. Every control also has a
// DOM twin below the drawing (dial, jacks, REL, press, where each probe sits), for the keyboard and for the gate.
//
// LAYOUT. Wide (container ≥ 720 px): the bench on the left half, the meter on the right half, and the gap between
// them on the centre line, so on a book-style foldable held open the crease falls in the gap. Tall: the meter on
// top, the probes resting under it, the bench below.
//
// What the meter does is all in smart-textiles-bench-physics.js (measure()); this file draws it and moves it.

import { C, el, path, rect, circ, line, txt, clamp, f1 } from './smart-textiles-core.js';
import * as P from './smart-textiles-bench-physics.js';
import { BOX } from './smart-textiles-bench-targets.js';

const MODE_LABEL = { off: 'OFF', V: 'V⎓', ohm: 'Ω', beep: '♪', mA: 'mA', A: 'A' };
const MODE_NAME = { off: 'off', V: 'volts DC', ohm: 'ohms', beep: 'continuity (beep)', mA: 'milliamps', A: 'amps' };
const DIAL_ANG = { off: -135, V: -81, ohm: -27, beep: 27, mA: 81, A: 135 };
const JACKS = { '10A': { x: 80, y: 418 }, COM: { x: 170, y: 418 }, 'VΩmA': { x: 260, y: 418 } };
const LAYOUT = {
  wide: { vb: [1000, 500], target: { x: 0, y: 18, k: 0.8 }, meter: { x: 590, y: 10, k: 1 }, rest: { red: { x: 330, y: 445 }, black: { x: 200, y: 452 } }, dir: { red: [0.62, -0.78], black: [0.5, -0.86] } },
  tall: { vb: [600, 1000], target: { x: 0, y: 580, k: 1 }, meter: { x: 130, y: 0, k: 1 }, rest: { red: { x: 360, y: 560 }, black: { x: 220, y: 565 } }, dir: { red: [0.3, -0.95], black: [-0.2, -0.98] } },
};
const PROBE_LEN = 96, SNAP_R = 30, PRESS_RAMP_S = 0.8, HOLD_MS = 150;
export const LIGHT = P.PRESS.light;

// ---------------------------------------------------------------------------------------------
// what to say about a reading: the explanation arrives after you've acted. Pure, exported for the gate.
// ---------------------------------------------------------------------------------------------
const fmtA = a => Math.abs(a) < 1 ? `${(a * 1000).toFixed(Math.abs(a) < 0.1 ? 1 : 0)} mA` : `${a.toFixed(2)} A`;
const fmtR = r => r >= 1e6 ? `${(r / 1e6).toFixed(2)} MΩ` : r >= 1e3 ? `${(r / 1e3).toFixed(r >= 1e5 ? 0 : 1)} kΩ` : `${r.toFixed(r < 10 ? 2 : 1)} Ω`;
export function explain(x) {
  const { reading: rd, meter, hits, target, ts, flowBefore, events = [], pressDelta } = x;
  const ev = new Set([...(rd?.events || []), ...events]);
  const both = hits.red && hits.black;
  if (ev.has('fuse-blows')) return { id: 'fuse-blows', text: `Pop. The mA jack sends current through a 1.8 Ω shunt and a fuse rated for about 400 mA. Across a source that’s nearly a short (about ${fmtA(Math.abs(rd.amps || 0))} tried to flow), so the fuse blew. More than 400 mA goes in at the 10 A jack.` };
  if (ev.has('bank-trip')) return { id: 'bank-trip', text: 'The power bank cut its output: something drew more than its 2 A limit. The 10 A jack is a 0.02 Ω path to COM, so across a source it is a short.' };
  if (ev.has('bank-off')) return { id: 'bank-off', text: 'The bank switched itself off: nothing was drawing enough current, so it decided nothing was plugged in (most banks do this below about 80 mA).' };
  if (ev.has('fuse-out') && both) return { id: 'fuse-out', text: 'Nothing reads on mA because the fuse is blown. Fit a new one.' };
  if (!both) return null;
  if (ev.has('jack-mismatch')) return meter.redJack === '10A'
    ? { id: 'jack-10A', text: 'The red lead is in the 10 A jack. That jack is a 0.02 Ω path to COM whatever the dial says: volts and ohms go in at VΩmA.' }
    : { id: 'jack-A', text: 'A reads nothing: amps go in at the 10 A jack, and the red lead is in VΩmA. Move the red plug.' };
  if ((meter.mode === 'mA' || meter.mode === 'A') && rd.amps != null) {
    if (flowBefore > 1e-4) return Math.abs(rd.th?.vth || 0) < 0.05
      ? { id: 'current-bypass', text: 'The loop is already closed beside the meter, so the current takes that path and barely any goes through the meter. Open the loop and bridge the gap with the probes.' }
      : { id: 'current-parallel', text: 'On current the meter is a near-short (under 2 Ω). Across a part in a loop that’s already closed it steals the current and the part goes out. Current is measured IN the loop: open it and bridge the gap.' };
    if (Math.abs(rd.amps) > 1e-4) return { id: 'current-series', text: `${fmtA(Math.abs(rd.amps))} through the meter: it is part of the loop now, in series, so every electron that goes round passes through it. Current is measured through, voltage across.` };
    return { id: 'current-none', text: 'No current: nothing is pushing round a loop through the meter.' };
  }
  if (ev.has('powered-ohm')) return { id: 'powered-ohm', text: `That number is wrong. The circuit’s own ${Math.abs(rd.th.vth).toFixed(2)} V adds to the meter’s tiny test current, and the meter can’t tell its own push from the circuit’s. Switch it off before measuring ohms.` };
  if (x.targetObj?.explain) { const own = x.targetObj.explain(x); if (own) return own; }
  if (meter.mode === 'V') {
    if (ev.has('negative')) return { id: 'negative', text: `Minus ${Math.abs(rd.value).toFixed(2)} V: the leads are the wrong way round. The meter shows red minus black, so red goes to +.` };
    if (Math.abs(rd.value) > 0.05) return { id: 'volts', text: `${rd.value.toFixed(2)} V across the two points: the push between them. Voltage is measured across a part, in parallel, without breaking anything.` };
    return { id: 'volts-zero', text: 'No voltage between those two points: nothing is pushing, or they are joined.' };
  }
  if (meter.mode === 'ohm' || meter.mode === 'beep') {
    if (rd.range == null) return { id: 'open', text: 'OL: over the top of the top range. There is no path between the tips, or one too faint to measure.' };
    if (hits.red.node === 'TIPS' && hits.black.node === 'TIPS') return meter.rel ? { id: 'rel', text: 'REL subtracts what the leads read, so the display starts from zero. Low readings (a bus bar, a snap) are now the part alone.' }
      : { id: 'leads', text: `${rd.display} Ω with nothing between the tips but metal: that is the leads themselves. Press REL to subtract them.` };
    if (meter.mode === 'beep') return rd.beep ? { id: 'beep', text: `Beep: under ${P.METER.beepOhm} Ω, so the meter calls it connected. Continuity finds breaks; it doesn’t measure.` } : { id: 'no-beep', text: `No beep: ${rd.display} ${rd.unit} is over the ${P.METER.beepOhm} Ω threshold.` };
    if (hits.red.surface === 'skin') return ts?.moist === 'sweaty'
      ? { id: 'body-sweat', text: `${fmtR(rd.value)} now. Sweat is salty water: it soaks the skin’s dry outer layer and the reading drops about tenfold.` }
      : { id: 'body', text: `${fmtR(rd.value)} through your two hands. Dry skin is a poor conductor: hundreds of kΩ to MΩ. Most of it is the skin at each fingertip, not the inside of you.` };
    if (pressDelta != null && pressDelta > 1.3 && (hits.red.surface === 'fabric' || hits.black.surface === 'fabric' || hits.red.surface === 'thread' || hits.black.surface === 'thread'))
      return { id: 'pressure', text: `Pressing harder took it from ${fmtR(x.lightOhm)} to ${fmtR(rd.value)}: more fibres touch the tip. On fabric the contact can be most of what you measure.` };
    if (target === 'heater' && new Set([hits.red.node, hits.black.node]).has('P+') && new Set([hits.red.node, hits.black.node]).has('P-'))
      return { id: 'ohm-panel', text: `${fmtR(rd.value)} across the panel: Ω/m × length ÷ lines² (lines in parallel share the current), plus the leads. P = V²/R runs on this number.` };
    if (hits.red.surface === 'thread' || hits.black.surface === 'thread') return { id: 'ohm-length', text: `${fmtR(rd.value)}: about 30 Ω for every metre of stainless thread between the tips, plus the contact. Slide a probe along and it changes with length.` };
    return { id: 'ohms', text: `${fmtR(rd.value)} between the tips, the leads’ ${P.METER.leadsOhm} Ω included.` };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// every number with a sense of scale: where a reading sits among things you know. Pure, exported for the gate.
// ---------------------------------------------------------------------------------------------
export const SCALE = {
  ohms: [[0.002, '10 cm of copper wire'], [0.2, 'the meter’s leads'], [9, '30 cm of stainless thread'], [68, 'the LED’s resistor'], [1e5, 'sweaty hands'], [2e6, 'dry hands'], [1e13, 'a polyester thread']],
  amps: [[1e-6, 'a capacitive sensor’s charge pulses'], [0.012, 'a small LED'], [0.4, 'the mA jack’s fuse'], [0.7, 'a glove heater'], [2, 'a USB bank’s limit']],
  volts: [[0.001, 'an ECG signal at the skin'], [1.9, 'an LED’s drop'], [3, 'a coin cell'], [5.1, 'a USB power bank']],
};
const fmtSI = (v, u) => { const a = Math.abs(v); const [k, p] = a >= 1e6 ? [1e-6, 'M'] : a >= 1e3 ? [1e-3, 'k'] : a >= 1 || a === 0 ? [1, ''] : a >= 1e-3 ? [1e3, 'm'] : [1e6, 'µ']; const x = a * k; return `${x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)} ${p}${u}`; };
export function scaleLine(rd) {
  const [list, v, u] = rd.ohms != null ? [SCALE.ohms, rd.ohms, 'Ω'] : rd.amps != null && rd.value != null && rd.value !== 0 ? [SCALE.amps, Math.abs(rd.amps), 'A'] : rd.volts != null && Math.abs(rd.volts) > 1e-4 ? [SCALE.volts, Math.abs(rd.volts), 'V'] : [null];
  if (!list || !(v > 0)) return rd.display === 'OL' && rd.unit.includes('Ω') ? 'OL: more than 40 MΩ, the top range. Dry polyester is about a million times past that.' : '';
  const lo = [...list].reverse().find(([x]) => x <= v), hi = list.find(([x]) => x > v);
  const ratio = r => r >= 10 ? `${Math.round(Math.log10(r))} power${Math.round(Math.log10(r)) === 1 ? '' : 's'} of ten` : `${r.toFixed(1)}×`;
  if (lo && hi) return `On the scale: between ${lo[1]} (${fmtSI(lo[0], u)}) and ${hi[1]} (${fmtSI(hi[0], u)}).`;
  if (hi) return `On the scale: ${ratio(hi[0] / v)} below ${hi[1]} (${fmtSI(hi[0], u)}).`;
  return `On the scale: ${ratio(v / lo[0])} above ${lo[1]} (${fmtSI(lo[0], u)}).`;
}

// ---------------------------------------------------------------------------------------------
// the rig
// ---------------------------------------------------------------------------------------------
export function createRig(host, opts = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  host.classList.add('sb-rig');
  host.innerHTML = `
    <div class="sb-rig__stage"><svg class="sb-rig__svg" role="img" aria-label="A multimeter with two probes, and the bench they can touch"><g data-l="target"></g><g data-l="leads"></g><g data-l="meter"></g><g data-l="probes"></g></svg></div>
    <div class="sb-rig__read" aria-live="polite"><span class="sb-rig__lcd" data-read>—</span><span class="sb-rig__mode" data-modename></span></div>
    <p class="sb-rig__scale" data-scale></p>
    <p class="sb-rig__hint" data-hint aria-live="polite">Drag a probe by its handle. Keep holding it on something to press harder.</p>
    <div class="sb-rig__controls">
      <div class="sb-row" role="radiogroup" aria-label="Dial"><span class="sb-row__label">Dial</span>${P.MODES.map(m => `<button type="button" class="sb-chip" role="radio" data-mode="${m}" aria-checked="false" aria-label="${MODE_NAME[m]}">${MODE_LABEL[m]}</button>`).join('')}</div>
      <div class="sb-row" role="radiogroup" aria-label="Red lead in"><span class="sb-row__label">Red lead in</span><button type="button" class="sb-chip" role="radio" data-jack="VΩmA" aria-checked="true">VΩmA jack</button><button type="button" class="sb-chip" role="radio" data-jack="10A" aria-checked="false">10 A jack</button><span class="sb-row__note">black stays in COM</span></div>
      <div class="sb-row"><button type="button" class="sb-btn" data-rel aria-pressed="false">REL (zero the leads)</button><button type="button" class="sb-btn" data-press>Hold to press harder</button><button type="button" class="sb-btn" data-fuse hidden>Fit a new fuse</button><button type="button" class="sb-btn" data-sound aria-pressed="true">Sound on</button></div>
      <div class="sb-row sb-row--targets" data-tcontrols></div>
      <details class="sb-place"><summary>Place the probes from a list</summary><div class="sb-row"><label>Red probe <select data-place="red"></select></label><label>Black probe <select data-place="black"></select></label></div></details>
    </div>`;
  const svg = host.querySelector('svg'), L = k => svg.querySelector(`[data-l="${k}"]`);
  const ui = { read: host.querySelector('[data-read]'), modename: host.querySelector('[data-modename]'), hint: host.querySelector('[data-hint]'), scale: host.querySelector('[data-scale]'), tctl: host.querySelector('[data-tcontrols]'), fuse: host.querySelector('[data-fuse]'), rel: host.querySelector('[data-rel]'), sound: host.querySelector('[data-sound]') };

  const S = {
    meter: { mode: opts.mode || 'ohm', redJack: 'VΩmA', rel: 0, fuseOK: true },
    probes: { red: { x: 0, y: 0, hit: null, press: LIGHT, drag: null }, black: { x: 0, y: 0, hit: null, press: LIGHT, drag: null } },
    target: null, ts: null, t: 0, layout: 'wide', pressAll: false, last: null, shown: '', lastSample: 0, lightOhm: null, sound: true, prevExplain: null,
  };
  let raf = 0, lastNow = 0, visible = true, onRead = opts.onRead || (() => {}), beeper = null;

  // ---------- geometry ----------
  const lay = () => LAYOUT[S.layout];
  const toRoot = (frame, x, y) => ({ x: frame.x + x * frame.k, y: frame.y + y * frame.k });
  const toLocal = (frame, x, y) => ({ x: (x - frame.x) / frame.k, y: (y - frame.y) / frame.k });
  function clientToRoot(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM(); return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  function setLayout() {
    const w = host.clientWidth || 800, next = w >= 720 ? 'wide' : 'tall';
    if (next !== S.layout || !svg.getAttribute('viewBox')) {
      S.layout = next; const [W, H] = lay().vb; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); host.dataset.layout = next;
      for (const k of ['red', 'black']) { const p = S.probes[k]; if (p.hit) { const r = toRoot(lay().target, p.hit.x, p.hit.y); if (p.hit.node === 'TIPS') { p.hit = null; } else { p.x = r.x; p.y = r.y; continue; } } Object.assign(p, lay().rest[k]); }
    }
  }

  // ---------- where can a tip land? ----------
  function candidates() {
    if (!S.target) return [];
    const out = [];
    for (const pd of S.target.pads(S.ts)) out.push({ kind: 'pad', ...pd });
    return out;
  }
  function locate(k, root) {
    const fr = lay().target, loc = toLocal(fr, root.x, root.y);
    let best = null;
    for (const c of candidates()) { const d = Math.hypot(loc.x - c.x, loc.y - c.y) * fr.k; if (d < SNAP_R && (!best || d < best.d)) best = { d, hit: { pad: c.id, node: c.node, surface: c.surface, x: c.x, y: c.y, label: c.label } }; }
    for (const s of S.target.surfaces(S.ts)) { const r = s.locate(loc.x, loc.y), d = r.d * fr.k; if (d < SNAP_R * 0.8 && (!best || d < best.d)) best = { d, hit: { surf: s.id, surface: s.surface, x: r.x, y: r.y, s: r.s, label: s.label } }; }
    // the other probe's free tip: touch the tips together
    const o = S.probes[k === 'red' ? 'black' : 'red'];
    if (!o.hit || o.hit.node === 'TIPS') { const d = Math.hypot(root.x - o.x, root.y - o.y); if (d < SNAP_R * 0.7 && (!best || d < best.d)) best = { d, hit: { node: 'TIPS', surface: 'metal', tips: true, label: 'the other tip' } }; }
    return best?.hit || null;
  }

  // ---------- the measurement ----------
  function compute() {
    const withPress = k => S.probes[k].hit && { ...S.probes[k].hit, press: S.probes[k].press };
    const hits = { red: withPress('red'), black: withPress('black') };
    const { circ, map } = S.target.circuit(S.ts, hits);
    const c = { nodes: [...circ.nodes, 'TIPS'], parts: circ.parts };
    const probe = k => hits[k] ? { node: map[k] || hits[k].node, surface: hits[k].surface, press: S.probes[k].press } : null;
    const reading = P.measure(c, S.meter, { red: probe('red'), black: probe('black') }, { moist: S.ts?.moist || 'dry' });
    const sol = P.solve(reading.circ2);
    const before = P.solve(c);
    const flowBefore = c.parts.reduce((m, p, k) => p.kind === 'V' ? Math.max(m, Math.abs(P.partCurrent(c, before, k))) : m, 0);
    return { hits, reading, sol, circ2: reading.circ2, flowBefore };
  }

  // ---------- drawing ----------
  function drawMeter(rd) {
    const m = S.meter;
    let s = rect(0, 0, 340, 480, { rx: 26, fill: 'var(--black-raised, #0c0e0e)', stroke: 'var(--line-strong, #34393a)', 'stroke-width': 2 });
    s += rect(22, 22, 296, 108, { rx: 8, fill: 'var(--black, #060707)', stroke: 'var(--line, #232727)', 'stroke-width': 1.5 });
    const on = m.mode !== 'off';
    if (on) {
      s += txt(34, 44, 'AUTO', { size: 15, fill: C.dim, ls: 1 }) + (m.rel ? txt(84, 44, 'REL Δ', { size: 15, fill: C.ink2, ls: 1 }) : '') + (m.mode === 'beep' ? txt(150, 44, '♪', { size: 15, fill: rd?.beep ? C.ink : C.dim }) : '') + (!m.fuseOK && m.mode === 'mA' ? txt(180, 44, 'FUSE?', { size: 15, fill: C.dim, ls: 1 }) : '');
      s += txt(300, 44, MODE_LABEL[m.mode], { size: 15, fill: C.dim, anchor: 'end' });
      s += txt(258, 106, S.shown || '', { size: 48, fill: C.ink, anchor: 'end', weight: 500 }) + txt(306, 106, rd?.unit || '', { size: 18, fill: C.ink2, anchor: 'end' });
    }
    // dial
    const cx = 170, cy = 250;
    for (const mo of P.MODES) {
      const a = DIAL_ANG[mo] * Math.PI / 180, lx = cx + 100 * Math.sin(a), ly = cy - 100 * Math.cos(a);
      s += el('g', { 'data-dial': mo, style: 'cursor:pointer' }, circ(lx, ly, 22, { fill: 'transparent' }) + txt(lx, ly + 6, MODE_LABEL[mo], { size: 17, anchor: 'middle', fill: m.mode === mo ? C.ink : C.dim, weight: m.mode === mo ? 600 : null }));
    }
    s += circ(cx, cy, 64, { fill: 'var(--black, #060707)', stroke: 'var(--line-strong, #34393a)', 'stroke-width': 3 }) + circ(cx, cy, 50, { fill: 'var(--black-raised, #0c0e0e)', stroke: 'var(--line, #232727)' });
    const a = DIAL_ANG[m.mode] * Math.PI / 180;
    s += line(cx + 18 * Math.sin(a), cy - 18 * Math.cos(a), cx + 58 * Math.sin(a), cy - 58 * Math.cos(a), { stroke: C.ink, 'stroke-width': 6, 'stroke-linecap': 'round' });
    // jacks
    for (const [name, j] of Object.entries(JACKS)) {
      s += el('g', name === 'COM' ? {} : { 'data-jack': name, style: 'cursor:pointer' }, circ(j.x, j.y, 26, { fill: 'transparent' }) + circ(j.x, j.y, 15, { fill: 'var(--black, #060707)', stroke: 'var(--line-strong, #34393a)', 'stroke-width': 2.5 }) + txt(j.x, j.y + 38, name, { size: 15, anchor: 'middle', fill: C.dim }));
      const plug = name === 'COM' ? 'black' : name === m.redJack ? 'red' : null;
      if (plug) s += circ(j.x, j.y, 10, { fill: `var(--sb-probe-${plug})`, stroke: C.ink2, 'stroke-width': 1.5 });
    }
    return s;
  }
  function jackRoot(jack) { const f = lay().meter, j = JACKS[jack]; return toRoot(f, j.x, j.y); }
  const dirOf = k => lay().dir[k];
  const tailOf = k => { const p = S.probes[k], [dx, dy] = dirOf(k); return { x: p.x + dx * PROBE_LEN, y: p.y + dy * PROBE_LEN }; };
  function drawLeads() {
    let s = '';
    for (const [k, jack] of [['red', S.meter.redJack], ['black', 'COM']]) {
      const j = jackRoot(jack), t = tailOf(k), [dx, dy] = dirOf(k);
      const sag = S.layout === 'wide' ? 70 : 60;
      s += path(`M${f1(j.x)},${f1(j.y)} C${f1(j.x)},${f1(j.y + sag)} ${f1(t.x + dx * 80)},${f1(t.y + dy * 80 + sag * 0.6)} ${f1(t.x)},${f1(t.y)}`, { stroke: `var(--sb-probe-${k})`, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-opacity': 0.9 });
    }
    return s;
  }
  // probes: persistent elements (they hold the pointer capture), moved by attribute
  const probeEls = {};
  function buildProbes() {
    const g = L('probes');
    for (const k of ['black', 'red']) {
      const pg = document.createElementNS(NS, 'g');
      pg.setAttribute('data-probe', k); pg.setAttribute('class', 'sb-probe'); pg.setAttribute('tabindex', '-1');
      pg.innerHTML = `<line class="sb-probe__needle" stroke="var(--st-silver)" stroke-width="3" stroke-linecap="round"/><line class="sb-probe__body" stroke="var(--sb-probe-${k})" stroke-width="16" stroke-linecap="round"/><line class="sb-probe__guard" stroke="var(--sb-probe-${k})" stroke-width="5" stroke-linecap="round"/><circle class="sb-probe__ring" fill="none" stroke="var(--color-ink-2, #a7afaf)" stroke-width="2" r="12"/><text class="sb-probe__label" font-family="var(--mono, monospace)" font-size="15" fill="#e9ecec" text-anchor="middle">${k === 'red' ? '+' : 'COM'}</text><line class="sb-probe__hit" stroke="transparent" stroke-width="44" stroke-linecap="round"/>`;
      g.appendChild(pg); probeEls[k] = pg;
      pg.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    }
  }
  function placeProbeEls() {
    for (const k of ['red', 'black']) {
      const p = S.probes[k], pg = probeEls[k], [dx, dy] = dirOf(k), t = tailOf(k);
      const n0 = { x: p.x, y: p.y }, n1 = { x: p.x + dx * 18, y: p.y + dy * 18 }, g0 = { x: p.x + dx * 24, y: p.y + dy * 24 };
      const set = (sel, a) => { const e = pg.querySelector(sel); for (const [kk, v] of Object.entries(a)) e.setAttribute(kk, typeof v === 'number' ? f1(v) : v); };
      set('.sb-probe__needle', { x1: n0.x, y1: n0.y, x2: n1.x, y2: n1.y });
      set('.sb-probe__guard', { x1: g0.x - dy * 10, y1: g0.y + dx * 10, x2: g0.x + dy * 10, y2: g0.y - dx * 10 });
      set('.sb-probe__body', { x1: g0.x + dx * 6, y1: g0.y + dy * 6, x2: t.x, y2: t.y });
      set('.sb-probe__hit', { x1: n0.x, y1: n0.y, x2: t.x, y2: t.y });
      const lp = { x: p.x + dx * 62, y: p.y + dy * 62 };
      set('.sb-probe__label', { x: lp.x, y: lp.y + 4 });
      // the pressure ring: grows and brightens as you press
      set('.sb-probe__ring', { cx: p.x, cy: p.y, r: 6 + 14 * (p.press - LIGHT) / (1 - LIGHT), 'stroke-opacity': p.hit ? (0.35 + 0.65 * (p.press - LIGHT) / (1 - LIGHT)).toFixed(2) : 0 });
      pg.classList.toggle('is-touching', !!p.hit);
    }
  }
  function render(live) {
    L('target').setAttribute('transform', `translate(${lay().target.x} ${lay().target.y}) scale(${lay().target.k})`);
    L('target').innerHTML = S.target ? S.target.draw(S.ts, { ...live, t: S.t }) : '';
    L('meter').setAttribute('transform', `translate(${lay().meter.x} ${lay().meter.y}) scale(${lay().meter.k})`);
    L('meter').innerHTML = drawMeter(live?.reading);
    L('leads').innerHTML = drawLeads();
    placeProbeEls();
  }

  // ---------- the DOM twins ----------
  function syncUI(live) {
    const m = S.meter;
    host.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === m.mode)));
    host.querySelectorAll('[data-jack]').forEach(b => { if (b.tagName === 'BUTTON') b.setAttribute('aria-checked', String(b.dataset.jack === m.redJack)); });
    ui.read.textContent = m.mode === 'off' ? '—' : `${S.shown} ${live?.reading?.unit || ''}`.trim();
    ui.modename.textContent = MODE_NAME[m.mode] + (m.rel ? ' · REL' : '') + (m.fuseOK ? '' : ' · mA fuse blown');
    ui.scale.textContent = live?.reading ? scaleLine(live.reading) : '';
    ui.fuse.hidden = m.fuseOK; ui.rel.setAttribute('aria-pressed', String(!!m.rel));
  }
  function buildTargetControls() {
    ui.tctl.innerHTML = '';
    if (!S.target) return;
    for (const c of (S.target?.controls || [])) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sb-btn'; b.dataset.tctl = c.id; b.textContent = c.label(S.ts);
      b.addEventListener('click', () => { c.press(S.ts); b.textContent = c.label(S.ts); kick(true); opts.onTargetControl?.(c.id, S.ts); });
      ui.tctl.appendChild(b);
    }
    // the place-from-a-list selects
    for (const k of ['red', 'black']) {
      const sel = host.querySelector(`[data-place="${k}"]`), opts2 = [['', 'resting'], ['TIPS', 'touching the other tip']];
      for (const pd of S.target.pads(S.ts)) opts2.push(['pad:' + pd.id, pd.label]);
      for (const sf of S.target.surfaces(S.ts)) for (const [u, name] of sf.kind === 'poly' ? [[0.05, 'near the snap'], [0.5, 'halfway'], [0.95, 'far end']] : [[0.25, 'one corner'], [0.75, 'the opposite corner']]) opts2.push([`surf:${sf.id}:${u}`, `${sf.label}, ${name}`]);
      sel.innerHTML = opts2.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    }
  }
  function placeFromValue(k, v) {
    const p = S.probes[k];
    if (!v) { p.hit = null; Object.assign(p, lay().rest[k]); }
    else if (v === 'TIPS') { const o = S.probes[k === 'red' ? 'black' : 'red']; if (o.hit && o.hit.node !== 'TIPS') { o.hit = null; Object.assign(o, lay().rest[k === 'red' ? 'black' : 'red']); } p.x = o.x + 2; p.y = o.y + 2; p.hit = { node: 'TIPS', surface: 'metal', tips: true, label: 'the other tip' }; o.hit = { ...p.hit }; }
    else if (v.startsWith('pad:')) { const pd = S.target.pads(S.ts).find(q => q.id === v.slice(4)); p.hit = { pad: pd.id, node: pd.node, surface: pd.surface, x: pd.x, y: pd.y, label: pd.label }; const r = toRoot(lay().target, pd.x, pd.y); p.x = r.x; p.y = r.y; }
    else { const [, id, u] = v.split(':'), sf = S.target.surfaces(S.ts).find(q => q.id === id); const pt = sf.kind === 'poly' ? sf.at(+u) : sf.at(+u); const r2 = sf.locate(pt.x, pt.y); p.hit = { surf: id, surface: sf.surface, x: r2.x, y: r2.y, s: r2.s, label: sf.label }; const r = toRoot(lay().target, r2.x, r2.y); p.x = r.x; p.y = r.y; }
    p.press = LIGHT; S.lightOhm = null; kick(true);
  }

  // ---------- input ----------
  svg.addEventListener('pointerdown', e => {
    ensureAudio();
    const pg = e.target.closest('[data-probe]');
    if (pg) {
      // the probe drawn on top is not always the one meant: with the tips close, one body can cover the other's
      // handle. Take the probe whose body (tip to tail) passes nearest the pointer.
      const r = clientToRoot(e), seg = q => { const p = S.probes[q], t = tailOf(q), dx = t.x - p.x, dy = t.y - p.y, u = clamp(((r.x - p.x) * dx + (r.y - p.y) * dy) / (dx * dx + dy * dy)); return Math.hypot(r.x - p.x - dx * u, r.y - p.y - dy * u); };
      const k = seg('red') <= seg('black') ? 'red' : 'black', p = S.probes[k];
      p.drag = { id: e.pointerId, ox: p.x - r.x, oy: p.y - r.y, still: performance.now(), sx: r.x, sy: r.y };
      try { pg.setPointerCapture(e.pointerId); } catch { /* old Safari */ }
      if (p.hit?.node === 'TIPS') { const o = S.probes[k === 'red' ? 'black' : 'red']; if (o.hit?.node === 'TIPS') o.hit = null; }
      e.preventDefault(); kick(true); return;
    }
    const d = e.target.closest('[data-dial]'); if (d) { setMode(d.dataset.dial); e.preventDefault(); return; }
    const j = e.target.closest('[data-jack]'); if (j && j.tagName !== 'BUTTON') { setJack(j.dataset.jack); e.preventDefault(); }
  });
  svg.addEventListener('pointermove', e => {
    for (const k of ['red', 'black']) {
      const p = S.probes[k]; if (!p.drag || p.drag.id !== e.pointerId) continue;
      const r = clientToRoot(e), want = { x: r.x + p.drag.ox, y: r.y + p.drag.oy };
      const [W, H] = lay().vb; want.x = clamp(want.x, 6, W - 6); want.y = clamp(want.y, 6, H - 6);
      if (Math.hypot(r.x - p.drag.sx, r.y - p.drag.sy) > 6) { p.drag.still = performance.now(); p.drag.sx = r.x; p.drag.sy = r.y; if (p.press > LIGHT) { p.press = LIGHT; } }
      const hit = locate(k, want);
      if (hit) { if (hit.node === 'TIPS') { const o = S.probes[k === 'red' ? 'black' : 'red']; p.x = o.x + 2; p.y = o.y + 2; o.hit = { ...hit }; } else { const rr = toRoot(lay().target, hit.x, hit.y); p.x = rr.x; p.y = rr.y; } }
      else { p.x = want.x; p.y = want.y; const o = S.probes[k === 'red' ? 'black' : 'red']; if (p.hit?.node === 'TIPS' && o.hit?.node === 'TIPS') o.hit = null; }
      const changed = JSON.stringify(hit && { ...hit, x: 0, y: 0 }) !== JSON.stringify(p.hit && { ...p.hit, x: 0, y: 0 });
      p.hit = hit; if (changed) S.lightOhm = null;
      kick(true);
    }
  });
  const endDrag = e => { for (const k of ['red', 'black']) { const p = S.probes[k]; if (p.drag && p.drag.id === e.pointerId) { p.drag = null; if (!S.pressAll) p.press = LIGHT; kick(true); opts.onProbe?.(k, p.hit); } } };
  svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
  host.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  host.querySelectorAll('button[data-jack]').forEach(b => b.addEventListener('click', () => setJack(b.dataset.jack)));
  ui.rel.addEventListener('click', () => { S.meter.rel = S.meter.rel ? 0 : (S.last?.reading?.ohms != null && S.meter.mode === 'ohm' && S.last.reading.ohms < 10 ? S.last.reading.ohms : P.METER.leadsOhm); kick(true); });
  ui.fuse.addEventListener('click', () => { S.meter.fuseOK = true; kick(true); opts.onAct?.('fuse-new'); });
  ui.sound.addEventListener('click', () => { S.sound = !S.sound; ui.sound.setAttribute('aria-pressed', String(S.sound)); ui.sound.textContent = S.sound ? 'Sound on' : 'Sound off'; });
  const pressBtn = host.querySelector('[data-press]');
  const pressOn = e => { e.preventDefault(); S.pressAll = true; kick(true); }, pressOff = () => { S.pressAll = false; kick(true); };
  pressBtn.addEventListener('pointerdown', pressOn); pressBtn.addEventListener('pointerup', pressOff); pressBtn.addEventListener('pointerleave', pressOff); pressBtn.addEventListener('pointercancel', pressOff);
  pressBtn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') pressOn(e); }); pressBtn.addEventListener('keyup', pressOff);
  host.querySelectorAll('[data-place]').forEach(sel => sel.addEventListener('change', () => placeFromValue(sel.dataset.place, sel.value)));
  function setMode(m) { S.meter.mode = m; S.meter.rel = 0; S.lightOhm = null; kick(true); opts.onAct?.('mode', m); }
  function setJack(j) { S.meter.redJack = j; kick(true); opts.onAct?.('jack', j); }

  // ---------- sound: a continuity beeper (WebAudio, started from a gesture so iOS allows it) ----------
  function ensureAudio() {
    if (beeper || typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return;
    try { const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 2400; g.gain.value = 0; o.connect(g).connect(ac.destination); o.start(); beeper = { ac, g }; } catch { beeper = null; }
  }
  const setBeep = on => { if (beeper) { if (beeper.ac.state === 'suspended') beeper.ac.resume(); beeper.g.gain.setTargetAtTime(on && S.sound ? 0.05 : 0, beeper.ac.currentTime, 0.01); } host.classList.toggle('is-beeping', !!on); };

  // ---------- the loop ----------
  let dirty = true;
  function kick(now) { dirty = true; if (now) S.lastSample = 0; if (!raf && visible) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0; lastNow = now;
    S.t += dt;
    let moving = false;
    for (const k of ['red', 'black']) {
      const p = S.probes[k];
      const pressing = p.hit && ((p.drag && now - p.drag.still > HOLD_MS) || S.pressAll);
      const target = pressing ? 1 : LIGHT;
      if (p.press !== target) { p.press = pressing ? Math.min(1, p.press + dt * (1 - LIGHT) / PRESS_RAMP_S) : LIGHT; moving = true; }
      if (p.drag) moving = true;
    }
    if (S.target) {
      const live = compute();
      if (!live.reading.fuseOK && S.meter.fuseOK) S.meter.fuseOK = false;
      const evs = S.target.react(S.ts, live, dt) || [];
      if (evs.length) { buildTargetControls(); }
      // the display samples like a real meter: about 3 times a second (and at once after you act)
      if (now - S.lastSample > 330) {
        S.lastSample = now; S.shown = live.reading.display;
        const both = live.hits.red && live.hits.black;
        if (both && live.reading.ohms != null && S.probes.red.press <= LIGHT + 0.01 && S.probes.black.press <= LIGHT + 0.01) S.lightOhm = live.reading.ohms;
        const pressDelta = S.lightOhm && live.reading.ohms ? S.lightOhm / live.reading.ohms : null;
        const ex = explain({ reading: live.reading, meter: S.meter, hits: live.hits, target: S.target.id, targetObj: S.target, ts: S.ts, flowBefore: live.flowBefore, events: evs, pressDelta, lightOhm: S.lightOhm });
        if (ex) ui.hint.textContent = ex.text;
        setBeep(S.meter.mode === 'beep' && live.reading.beep);
        S.last = { ...live, explain: ex, pressDelta };
        onRead(S.last, evs);
      } else if (evs.length) onRead({ ...S.last, ...live, explain: explain({ reading: live.reading, meter: S.meter, hits: live.hits, target: S.target.id, targetObj: S.target, ts: S.ts, flowBefore: live.flowBefore, events: evs }) }, evs);
      render(live); syncUI(live);
    }
    // keep running while something moves, a target is animating, or the bank's idle timer is counting
    if (moving || dirty || S.target?.animating?.(S.ts) || S.target?.id === 'bank') { dirty = false; if (visible) raf = requestAnimationFrame(frame); }
  }

  const io = new IntersectionObserver(es => { visible = es.some(x => x.isIntersecting); if (visible) kick(); }, { threshold: 0.01 });
  io.observe(host);
  const ro = new ResizeObserver(() => { setLayout(); kick(true); });
  ro.observe(host);
  buildProbes(); setLayout();

  return {
    S,
    setTarget(target, ts) { S.target = target; S.ts = ts; for (const k of ['red', 'black']) { S.probes[k].hit = null; S.probes[k].press = LIGHT; Object.assign(S.probes[k], lay().rest[k]); } S.lightOhm = null; buildTargetControls(); ui.hint.textContent = opts.hintFor?.(target.id) || 'Drag a probe by its handle onto something.'; kick(true); },
    refreshControls: buildTargetControls,
    kick,
    place: placeFromValue,
    setMode, setJack,
    reading: () => S.last,
    // test chrome, read by tools/smart-textiles/verify-bench.mjs: where things are on the screen
    screenOf(x, y) { const m = svg.getScreenCTM(), pt = svg.createSVGPoint(); pt.x = x; pt.y = y; const q = pt.matrixTransform(m); return { x: q.x, y: q.y }; },
    probeGrab(k) { const p = S.probes[k], [dx, dy] = dirOf(k); return { tip: this.screenOf(p.x, p.y), grab: this.screenOf(p.x + dx * 60, p.y + dy * 60) }; },
    padScreen(id) { const pd = S.target.pads(S.ts).find(q => q.id === id), r = toRoot(lay().target, pd.x, pd.y); return this.screenOf(r.x, r.y); },
    surfScreen(id, u) { const sf = S.target.surfaces(S.ts).find(q => q.id === id), pt = sf.at(u), r = toRoot(lay().target, pt.x, pt.y); return this.screenOf(r.x, r.y); },
    hint: t => { ui.hint.textContent = t; },
  };
}
