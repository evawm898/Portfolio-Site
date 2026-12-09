// knitting-machines-families.js — sections 06–12 of Field Notes No. 10, "Needle by Needle"
// (/knitting-machines.html): the three machine families, side by side, examples, the spec reader
// and the glossary.
//
// ONE NEEDLE, STILL. Every needle here is knitting-machines.js's needleMarkup(): a circular
// machine's cylinder and dial needles, the two beds of a V-bed, the four beds of an X-bed, all
// place that one markup with a transform. bedSection() is the one owner of how beds are arranged
// in section; Diagram F, Diagram E, Animation 6 and the rule cards all call it.
//
// COLOUR is the Part 1 rule: interface marks (a highlighted bed, a selected stage) are petrol;
// yarns are ink / plum / indigo / mint with a dash pattern and a letter each; text is ink, dim or
// petrol only. PLAYBACK is Part 1's makePlayer: one rAF loop per drawing, on screen only, never
// on its own under prefers-reduced-motion, every frame a pure function of time.
import {
  COL, YARNS, NEEDLE, needleMarkup, makePlayer, registry, bindPlay, REDUCE, load3D, reveal3D,
  f1, clamp, lerp, ease, seg, txt, dashAttr, ring, miniLoop, WW, weftWarpAt, WARP_STEPS,
} from './knitting-machines.js';

const Y = Object.fromEntries(YARNS.map(y => [y.id, y]));
const tri = (x, y, a, c = COL.dim, sz = 4) => `<path d="M${f1(x + sz * Math.cos(a))},${f1(y + sz * Math.sin(a))} L${f1(x + sz * Math.cos(a + 2.5))},${f1(y + sz * Math.sin(a + 2.5))} L${f1(x + sz * Math.cos(a - 2.5))},${f1(y + sz * Math.sin(a - 2.5))} Z" fill="${c}"/>`;
const yarnStroke = (id, w = 2) => `stroke="${Y[id].color}" stroke-width="${w}"${dashAttr(Y[id].dash)}`;
const stepsBar = (ol, labels, onPick) => {
  if (!ol) return () => {};
  ol.innerHTML = labels.map((l, i) => `<li><button type="button" data-step="${i}">${l}</button></li>`).join('');
  const bs = [...ol.querySelectorAll('button')];
  bs.forEach(b => b.addEventListener('click', () => onPick(+b.dataset.step)));
  return cur => bs.forEach((b, i) => b.setAttribute('aria-current', String(i === cur)));
};

// ------------------------------------------------------------------------------------------------
// BEDS IN SECTION. A bed is drawn in its needle's own frame (x across the needle, y along the stem,
// the knock-over line at y = 0) inside one group rotated to the bed's angle; a back bed is the front
// bed mirrored. Lower beds lean 40 degrees from vertical (Animation 1's section); upper beds come
// down from above at 130 degrees, so their hooks reach into the same gap.
//   o = { gx, gy, s, beds: 'v' | 'x', presser, hi: { fl, bl, fu, bu, lp }, tip: { fl: y, ... },
//         label: true, dim: { ... } }
// ------------------------------------------------------------------------------------------------
const BEDS = {
  fl: { ang: 40, mirror: false, off: [-7, 0], name: 'front bed', nameX: 'front lower' },
  bl: { ang: 40, mirror: true, off: [7, 0], name: 'back bed', nameX: 'back lower' },
  fu: { ang: 132, mirror: false, off: [-9, -16], name: 'front upper', nameX: 'front upper' },
  bu: { ang: 132, mirror: true, off: [9, -16], name: 'back upper', nameX: 'back upper' },
};
export function bedWorld(key, o, x, y) {
  const B = BEDS[key], a = B.ang * Math.PI / 180, s = o.s;
  const rx = x * Math.cos(a) - y * Math.sin(a), ry = x * Math.sin(a) + y * Math.cos(a);
  return { x: o.gx + B.off[0] * s * 2 + (B.mirror ? -rx : rx), y: o.gy + B.off[1] * s * 2 + ry };
}
export function bedSection(o) {
  const s = o.s, keys = o.beds === 'x' ? ['fu', 'bu', 'fl', 'bl'] : ['fl', 'bl'];
  const hi = o.hi || {}, dimmed = o.dim || {}, tip = o.tip || {};
  let b = '';
  const L = 168 * s, Lu = 128 * s;
  for (const k of keys) {
    const B = BEDS[k], upper = k[1] === 'u', len = upper ? Lu : L;
    const tf = `translate(${f1(o.gx + B.off[0] * s * 2)},${f1(o.gy + B.off[1] * s * 2)})${B.mirror ? ' scale(-1,1)' : ''} rotate(${B.ang})`;
    const stroke = hi[k] ? COL.petrol : COL.lineStrong;
    const ty = tip[k] ?? -8 * s;
    let g = `<path d="M${f1(-15 * s)},${f1(6 * s)} H${f1(9 * s)} V${f1(len)} H${f1(-15 * s)} Z" fill="${COL.raised}" stroke="${stroke}" stroke-width="${hi[k] ? 1.8 : 1}"/>`;
    g += `<path d="M${f1(-4 * s)},${f1(14 * s)} V${f1(len)} M${f1(4 * s)},${f1(14 * s)} V${f1(len)}" stroke="${COL.line}" stroke-width="1"/>`;
    g += `<g transform="translate(0,${f1(ty)}) scale(${s})">${needleMarkup({ latch: o.latch ?? 0.2, stroke: hi[k] ? COL.petrol : dimmed[k] ? COL.faint : COL.ink2 })}</g>`;
    b += `<g transform="${tf}"${dimmed[k] ? ' opacity="0.45"' : ''}>${g}</g>`;
    if (o.label !== false) {
      const p = bedWorld(k, o, -3 * s, len + 6 * s);
      b += txt(p.x, p.y + (upper ? -8 : 16), o.beds === 'x' ? B.nameX : B.name, { anchor: 'middle', size: o.fs || 10, fill: hi[k] ? COL.petrol : COL.dim });
    }
  }
  if (o.presser) {
    const py = o.gy - 150 * s, c = hi.lp ? COL.petrol : COL.dim;
    b += `<path d="M${f1(o.gx - 44 * s)},${f1(py)} H${f1(o.gx + 44 * s)}" stroke="${c}" stroke-width="${f1(Math.max(2, 7 * s))}" stroke-linecap="round"/>`;
    b += `<path d="M${f1(o.gx + 2 * s)},${f1(py)} L${f1(o.gx + 2 * s)},${f1(o.gy - 30 * s)} q0,${f1(10 * s)} ${f1(-6 * s)},${f1(14 * s)}" stroke="${c}" stroke-width="${f1(Math.max(1, 2.4 * s))}" fill="none"/>`;
    if (o.label !== false) b += txt(o.gx, py - 9, 'loop presser', { anchor: 'middle', size: o.fs || 10, fill: hi.lp ? COL.petrol : COL.dim });
  }
  return b;
}

// ------------------------------------------------------------------------------------------------
// §6 · single jersey vs double jersey: the same needle, upright in a cylinder; a dial above
// ------------------------------------------------------------------------------------------------
const cylNeedle = (x, y, s, o = {}) => `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})">${needleMarkup({ latch: o.latch ?? 0.3, stroke: o.stroke })}</g>`;
// a dial needle lies flat, hook up; side 'r' = its stem runs left (it sits right of centre)
const dialNeedle = (x, y, s, o = {}) => `<g transform="translate(${f1(x)},${f1(y)}) ${o.side === 'l' ? 'rotate(-90)' : 'rotate(90) scale(-1,1)'} scale(${s})">${needleMarkup({ latch: o.latch ?? 0.3, stroke: o.stroke })}</g>`;
function sinker(x, y, s, dir = 1) {
  // a thin plate pushed in between the needles: a nose over the old loops, a throat below
  const p = (dx, dy) => `${f1(x + dir * dx * s)},${f1(y + dy * s)}`;
  return `<path d="M${p(0, 0)} L${p(22, 0)} L${p(22, -6)} L${p(30, -6)} L${p(30, 4)} L${p(66, 4)} L${p(66, 16)} L${p(0, 16)} Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
}
function mountJerseys(root) {
  const el = root.querySelector('[data-km="jerseys"]'); if (!el) return;
  const svg = el.querySelector('svg'); svg.setAttribute('viewBox', '0 0 660 300');
  const s = 1.1;
  let b = '';
  // single jersey
  b += `<path d="M110,90 V300 M160,90 V300" stroke="${COL.lineStrong}"/><rect x="110" y="90" width="50" height="210" fill="${COL.raised}" opacity="0.5"/>`;
  b += cylNeedle(132, 70, s);
  b += sinker(140, 96, s * 0.8, 1) + txt(176, 128, 'sinker', { size: 10 });
  b += txt(98, 210, 'cylinder', { anchor: 'end', size: 10 }) + txt(98, 224, 'needle', { anchor: 'end', size: 10 });
  b += txt(135, 30, 'SINGLE JERSEY', { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' });
  b += txt(135, 46, 'cylinder + sinkers', { anchor: 'middle', size: 9.5 });
  // double jersey
  const cx = 560;
  b += `<path d="M${cx - 25},150 V300 M${cx + 25},150 V300" stroke="${COL.lineStrong}"/><rect x="${cx - 25}" y="150" width="50" height="150" fill="${COL.raised}" opacity="0.5"/>`;
  b += cylNeedle(cx - 3, 122, s);
  // the dial: a flat plate above and inside the cylinder, its needle lying flat and pointing out
  b += `<path d="M${cx - 200},104 H${cx - 30} V118 H${cx - 200} Z" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
  b += dialNeedle(cx - 22, 104, s, { side: 'r' });
  b += txt(cx - 130, 142, 'dial needle (lying flat, pointing out)', { anchor: 'middle', size: 10 });
  b += txt(cx + 34, 230, 'cylinder', { size: 10 }) + txt(cx + 34, 244, 'needle', { size: 10 });
  b += txt(cx - 100, 30, 'DOUBLE JERSEY', { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' });
  b += txt(cx - 100, 46, 'cylinder + dial, needles at right angles', { anchor: 'middle', size: 9.5 });
  b += `<path d="M${cx - 60},76 L${cx - 18},98" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="2 2"/>`;
  b += txt(cx - 64, 74, 'the two hooks meet here', { anchor: 'end', size: 9.5, fill: COL.petrol });
  svg.innerHTML = b;
}

// ------------------------------------------------------------------------------------------------
// §6 · ANIMATION 5 — circular, from the top. 48 needles turn past four fixed feeders; the tube
// grows below in a three-quarter view, one course per feeder per revolution. "Seamless zones": for
// revolutions 3 to 6 every other needle misses (the yarn floats past it), and those courses pull in.
// Miss, not tuck: a float pulls the wales together, while tuck fabrics come out wider (section 03).
// ------------------------------------------------------------------------------------------------
const CIRC = { N: 48, REVS: 10, FEED: [-Math.PI / 4, Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4], zone: [3, 6] };
export const circState = (t, zones) => {
  const rev = t * CIRC.REVS, revs = Math.floor(rev + 1e-9), courses = Math.floor(rev * 4 + 1e-9);
  const inZone = zones && rev >= CIRC.zone[0] && rev < CIRC.zone[1];
  return { rev, revs, courses, inZone };
};
function mountCirc(root) {
  const el = root.querySelector('[data-km="circ"]'); if (!el) return;
  const svg = el.querySelector('[data-km-circ-2d] svg') || el.querySelector('svg'), out = el.querySelector('[data-km-circ-out]'), cap = el.querySelector('[data-km-circ-cap]');
  let three = null;
  const zBtn = el.querySelector('[data-km-zones]'), leg = el.querySelector('[data-km-circ-legend]');
  const VW = 660, VH = 420, C = { x: 170, y: 200 }, R = 118;
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  const state = { zones: false };
  const legend = () => { if (leg) leg.innerHTML = three
    ? three.yarns.map(y => `<li><i class="km-sw" style="background:${y.passive}"></i>Feeder ${y.id}: yarn ${y.id} (${y.name}; lighter where it runs from the feeder into the hooks)</li>`).join('')
    : YARNS.map(y => `<li><svg viewBox="0 0 34 10"><path d="M1,5 H33" stroke="${y.color}" stroke-width="2.4"${dashAttr(y.dash)}/></svg>Feeder ${y.id}: yarn ${y.id} (${y.name})</li>`).join(''); };
  legend();
  const render = t => {
    const S = circState(t, state.zones), rot = 2 * Math.PI * S.rev;
    let b = '';
    // the ring, from above
    b += `<circle cx="${C.x}" cy="${C.y}" r="${R + 10}" fill="none" stroke="${COL.line}" stroke-width="18"/>`;
    b += `<circle cx="${C.x}" cy="${C.y}" r="${R - 22}" fill="none" stroke="${COL.line}"/>`;
    b += txt(C.x, C.y - 4, 'cylinder', { anchor: 'middle', size: 10 }) + txt(C.x, C.y + 10, 'turning', { anchor: 'middle', size: 9.5 });
    b += `<path d="M${C.x + 34},${C.y + 30} A46,46 0 0 1 ${C.x - 34},${C.y + 30}" fill="none" stroke="${COL.dim}" stroke-width="1"/>` + tri(C.x - 34, C.y + 30, Math.PI * 0.82);
    // yarn laid behind each feeder, carried round by the needles that took it
    CIRC.FEED.forEach((fa, k) => {
      const y = YARNS[k], a0 = fa, a1 = fa + 0.55;
      const p0 = { x: C.x + R * Math.cos(a0), y: C.y + R * Math.sin(a0) }, p1 = { x: C.x + R * Math.cos(a1), y: C.y + R * Math.sin(a1) };
      b += `<path d="M${f1(p0.x)},${f1(p0.y)} A${R},${R} 0 0 1 ${f1(p1.x)},${f1(p1.y)}" fill="none" ${yarnStroke(y.id, 2.6)} opacity="0.85"/>`;
    });
    // needles: a head on the ring, rising (growing, with a hook mark) as it passes under a feeder
    for (let i = 0; i < CIRC.N; i++) {
      const a = 2 * Math.PI * i / CIRC.N + rot;
      let near = 0;
      for (const fa of CIRC.FEED) { let d = Math.atan2(Math.sin(a - fa), Math.cos(a - fa)); near = Math.max(near, Math.exp(-(d * d) / 0.012)); }
      const selected = S.inZone && i % 2 === 1;          // in the zone, odd needles miss: they stay down
      const rise = selected ? 0 : near;
      const r0 = R - 8, r1 = R + 3 + 10 * rise;
      const ca = Math.cos(a), sa = Math.sin(a);
      b += `<path d="M${f1(C.x + r0 * ca)},${f1(C.y + r0 * sa)} L${f1(C.x + r1 * ca)},${f1(C.y + r1 * sa)}" stroke="${selected ? COL.dim : COL.ink2}" stroke-width="2" stroke-linecap="round"/>`;
      if (rise > 0.3) b += `<circle cx="${f1(C.x + r1 * ca)}" cy="${f1(C.y + r1 * sa)}" r="2.2" fill="none" stroke="${COL.ink}" stroke-width="1"/>`;
    }
    // the fixed feeders: a box, its letter, its yarn coming in from outside
    CIRC.FEED.forEach((fa, k) => {
      const y = YARNS[k], ca = Math.cos(fa), sa = Math.sin(fa);
      const fx = C.x + (R + 34) * ca, fy = C.y + (R + 34) * sa;
      b += `<path d="M${f1(C.x + (R + 60) * ca)},${f1(C.y + (R + 60) * sa)} L${f1(fx)},${f1(fy)} L${f1(C.x + R * ca)},${f1(C.y + R * sa)}" fill="none" ${yarnStroke(y.id, 2)}/>`;
      b += `<rect x="${f1(fx - 9)}" y="${f1(fy - 9)}" width="18" height="18" rx="2" fill="${COL.raised}" stroke="${COL.ink2}"/>` + txt(fx, fy + 4, y.id, { anchor: 'middle', size: 10.5, fill: COL.ink });
    });
    b += txt(C.x, 26, 'FROM ABOVE: THE FEEDERS STAND STILL', { anchor: 'middle', size: 9.5, ls: '0.08em' });
    // the tube, three-quarter view: course 0 at the bottom (cast-on), the newest at the top
    const TX = 500, TY = 78, TR = 92, DY = 8.5, MAXC = 36;
    const narrow = c => {                               // the zone's courses pull in; a course each side eases
      if (!state.zones) return 1;
      const z0 = CIRC.zone[0] * 4, z1 = CIRC.zone[1] * 4;
      const k = clamp(Math.min(c - z0 + 1, z1 - c) / 2);
      return 1 - 0.22 * k;
    };
    b += txt(TX, 26, 'THE TUBE, GROWING DOWN', { anchor: 'middle', size: 9.5, ls: '0.08em' });
    const nc = S.courses, first = Math.max(0, nc - MAXC);
    let back = '', front = '';
    for (let c = first; c < nc; c++) {
      const yy = TY + 16 + (nc - 1 - c) * DY, rx = TR * narrow(c), ry = rx * 0.28, y = YARNS[c % 4];
      const op = c < nc - MAXC + 8 ? f1(clamp((c - (nc - MAXC)) / 8, 0.15, 1)) : 1;
      back += `<path d="M${f1(TX - rx)},${f1(yy)} A${f1(rx)},${f1(ry)} 0 0 1 ${f1(TX + rx)},${f1(yy)}" fill="none" stroke="${y.color}" stroke-width="1.2" opacity="${f1(0.3 * op)}"/>`;
      front += `<path d="M${f1(TX - rx)},${f1(yy)} A${f1(rx)},${f1(ry)} 0 0 0 ${f1(TX + rx)},${f1(yy)}" fill="none" ${yarnStroke(y.id, 2)} opacity="${op}"/>`;
    }
    b += back + front;
    b += `<ellipse cx="${TX}" cy="${TY + 8}" rx="${TR + 6}" ry="${f1((TR + 6) * 0.28)}" fill="none" stroke="${COL.lineStrong}" stroke-width="3"/>` + txt(TX + TR + 12, TY + 4, 'needles', { size: 9.5 });
    if (state.zones) {
      const z0 = CIRC.zone[0] * 4, z1 = Math.min(nc, CIRC.zone[1] * 4);
      if (nc > z0) {
        const ya = TY + 16 + (nc - 1 - z0) * DY, yb = TY + 16 + (nc - z1) * DY;
        if (ya < VH) b += `<path d="M${TX - TR - 20},${f1(Math.min(ya, VH - 6))} V${f1(yb)}" stroke="${COL.petrol}" stroke-width="1.4"/>` + txt(TX - TR - 26, f1((Math.min(ya, VH - 6) + yb) / 2 + 3), 'zone', { anchor: 'end', size: 9.5, fill: COL.petrol });
      }
    }
    if (three) three.draw(t); else svg.innerHTML = b;
    if (out) out.innerHTML = `revolutions: <b>${S.revs}</b> &middot; courses: <b>${4 * S.revs}</b>`;
    if (cap) cap.textContent = S.inZone
      ? 'Zone: every other needle stays down and misses, so the yarn floats past it. The floats pull those courses in and the tube cinches. Same needles, same machine.'
      : state.zones ? 'Seamless zones on: for revolutions 3 to 6 the selection switches every other needle to miss.'
        : 'The needles turn; the four feeders stand still. Every needle passes every feeder once a revolution: one revolution, four courses.';
  };
  const p = makePlayer('circ', el, { duration: 26, render, still: 0.48 });
  p.state = state;
  zBtn && zBtn.addEventListener('click', () => { state.zones = !state.zones; zBtn.setAttribute('aria-pressed', String(state.zones)); p.redraw(); });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountCirc3D(el, { state, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [el.querySelector('[data-km-circ-2d]')], m);
    legend(); p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §7 · ANIMATION 6 — transfer, rack, transfer back, then a fully fashioned edge.
// Left: the V-bed in section (bedSection), one needle per bed. Right: the same eight needles from
// above, the travelling loop marked. t in [0, 0.6]: the five steps once, slowly; [0.60, 1]: the same
// move four more times at the edge, quickly, while the edge of the fabric steps in.
// ------------------------------------------------------------------------------------------------
export const TWOBED_STEPS = [
  { b: 0.12, label: '1 Front rises', say: 'The front needle rises to transfer height. Its loop slides down the stem and spreads open over the transfer spring.' },
  { b: 0.24, label: '2 Back enters', say: 'The opposite back needle slides out, into the spread loop.' },
  { b: 0.36, label: '3 Front withdraws', say: 'The front needle withdraws. The loop stays behind, on the back needle.' },
  { b: 0.48, label: '4 Rack', say: 'The back bed racks one needle sideways. The loop goes with it.' },
  { b: 0.60, label: '5 Transfer back', say: 'The loop is transferred back to the front, onto the needle one over. That needle now holds two loops.' },
  { b: 1.01, label: 'Fully fashioned edge', say: 'The same move on the edge loop, row after row: each row is one needle narrower and the edge steps in. Nothing is cut away.' },
];
const stepOf = t => TWOBED_STEPS.findIndex(s => t < s.b);
// the section at local time tau in [0, 0.6]: tip positions (needle frame y) and where the loop is
function sectionAt(tau, s) {
  const rest = -8 * s, high = -100 * s, enter = -34 * s;
  let fl = rest, bl = rest, on = 'f', rack = 0;
  const k = (a, b) => ease(seg(tau, a, b));
  if (tau < 0.12) fl = lerp(rest, high, k(0.0, 0.12));
  else if (tau < 0.24) { fl = high; bl = lerp(rest, enter, k(0.12, 0.24)); }
  else if (tau < 0.36) { fl = lerp(high, rest, k(0.24, 0.31)); bl = lerp(enter, rest, k(0.31, 0.36)); on = 'b'; }
  else if (tau < 0.48) { on = 'b'; rack = k(0.36, 0.48); }
  else {
    on = 'b'; rack = 1;
    const u = seg(tau, 0.48, 0.60);
    if (u < 0.4) bl = lerp(rest, high, ease(u / 0.4));
    else if (u < 0.7) { bl = high; fl = lerp(rest, enter, ease((u - 0.4) / 0.3)); }
    else { on = 'f'; bl = lerp(high, rest, ease((u - 0.7) / 0.3)); fl = lerp(enter, rest, ease((u - 0.7) / 0.3)); }
  }
  return { fl, bl, on, rack };
}
function mountTwoBed(root) {
  const el = root.querySelector('[data-km="twobed"]'); if (!el) return;
  const svg = el.querySelector('[data-km-twobed-2d] svg') || el.querySelector('svg'), scrub = el.querySelector('[data-km-twobed-scrub]'), out = el.querySelector('[data-km-twobed-out]');
  let three = null;
  const VW = 700, VH = 360; svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  const S = 1.0, O = { gx: 190, gy: 150, s: S, beds: 'v', latch: 1 };
  let p;
  const setCur = stepsBar(el.querySelector('[data-km-twobed-steps]'), TWOBED_STEPS.map(s => s.label), i => { p.pause(); p.userPaused = true; p.seek(i === 0 ? 0.001 : TWOBED_STEPS[i - 1].b + 0.004); });
  const render = t => {
    const si = stepOf(t), phase2 = t >= 0.60;
    const nDec = phase2 ? Math.min(4, Math.floor(seg(t, 0.60, 0.98) * 4)) : 0;
    const tau = phase2 ? ((seg(t, 0.60, 0.98) * 4) % 1) * 0.6 : Math.min(t, 0.6);
    const st = sectionAt(tau, S);
    let b = '';
    // ---- left: section
    b += txt(O.gx, 22, 'IN SECTION', { anchor: 'middle', size: 9.5, ls: '0.08em' });
    b += bedSection({ ...O, tip: { fl: st.fl, bl: st.bl }, hi: { fl: st.on === 'f', bl: st.on === 'b' } });
    // the loop: on its needle's spring while spread, otherwise just under the hook
    const holder = st.on === 'f' ? 'fl' : 'bl', ty = st.on === 'f' ? st.fl : st.bl, spread = ty < -60 * S;
    // spread over the spring, the loop sits where the two needles' axes cross (22 above the gap)
    const ly = spread ? -22 * S : ty + 20 * S, lp = bedWorld(holder, O, 0, ly);
    b += `<ellipse cx="${f1(lp.x)}" cy="${f1(lp.y)}" rx="${spread ? 13 : 8}" ry="${spread ? 6 : 4}" fill="none" ${yarnStroke('B', 2.4)}/>`;
    b += txt(O.gx, VH - 40, st.rack > 0 && st.rack < 1 ? 'back bed racking 1 needle &rarr;' : st.on === 'b' ? 'loop on the back needle' : 'loop on the front needle', { anchor: 'middle', size: 9.5, fill: COL.ink });
    b += `<path d="M${O.gx + 60},${O.gy - 92} h18 m-5,-4 l5,4 l-5,4" stroke="${st.rack > 0 && st.rack < 1 ? COL.petrol : 'none'}" stroke-width="1.4" fill="none"/>`;
    // ---- right: eight needles from above, or (phase 2) the fabric edge
    const X0 = 400, P = 34;
    if (!phase2) {
      b += txt(X0 + 3.5 * P, 22, 'FROM ABOVE', { anchor: 'middle', size: 9.5, ls: '0.08em' });
      const fy = 210, by = 110;
      b += `<path d="M${X0 - 18},${fy + 14} H${X0 + 7 * P + 18}" stroke="${COL.lineStrong}"/>` + txt(X0 - 18, fy + 30, 'front bed', { size: 9.5 });
      b += `<path d="M${f1(X0 - 18 + st.rack * P)},${by - 14} H${f1(X0 + 7 * P + 18 + st.rack * P)}" stroke="${COL.lineStrong}"/>` + txt(f1(X0 - 18 + st.rack * P), by - 22, 'back bed', { size: 9.5 });
      for (let k = 0; k < 8; k++) {
        b += `<circle cx="${X0 + k * P}" cy="${fy}" r="5" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>` + txt(X0 + k * P, fy + 48, String(k + 1), { anchor: 'middle', size: 9 });
        b += `<circle cx="${f1(X0 + (k + st.rack) * P)}" cy="${by}" r="5" fill="${COL.raised}" stroke="${COL.dim}" stroke-width="1.2"/>`;
        if (k !== 3) b += ring(X0 + k * P, fy - 12, 8, COL.ink2, { w: 1.6 });
      }
      // the travelling loop (needle 4's), plum dashed
      const lx = st.on === 'f' ? X0 + (st.rack >= 1 ? 4 : 3) * P : X0 + (3 + st.rack) * P, ly2 = st.on === 'f' ? fy - 12 : by + 12;
      if (st.on === 'f' && st.rack >= 1) b += ring(X0 + 4 * P, fy - 6, 8, COL.ink2, { w: 1.6 });
      b += ring(lx, ly2, 9, Y.B.color, { w: 2.4, dash: Y.B.dash });
      b += txt(lx, ly2 - 14, 'B', { anchor: 'middle', size: 9.5, fill: COL.ink });
      b += txt(X0 + 3.5 * P, VH - 40, st.on === 'f' && st.rack >= 1 ? 'needle 5 now holds two loops' : 'the loop of needle 4', { anchor: 'middle', size: 9.5, fill: COL.ink });
    } else {
      b += txt(X0 + 3.5 * P, 22, 'THE FABRIC, EDGE STEPPING IN', { anchor: 'middle', size: 9.5, ls: '0.08em' });
      const RH = 30, base = 300;
      for (let r = 0; r < 2 + nDec + 1; r++) {
        const w = r < 2 ? 8 : 8 - (r - 1), yy = base - r * RH;
        if (r > 1 + nDec) break;
        for (let k = 0; k < w; k++) b += miniLoop(X0 + k * P, yy, P, RH * 1.7, r >= 2 ? Y.C.color : COL.ink2, { dash: r >= 2 ? Y.C.dash : '' });
        if (r >= 2) b += `<path d="M${X0 + (w - 0.5) * P + 4},${yy - 10} q8,-6 0,-16" stroke="${COL.ink2}" stroke-width="1.6" fill="none"/>`;
      }
      // the staircase edge, marked
      let d = `M${X0 + 7.5 * P},${base + 12}`;
      for (let r = 0; r <= nDec; r++) d += ` V${base - (r + 1.5) * RH} h${r < nDec ? -P : 0}`;
      b += `<path d="${d}" stroke="${COL.petrol}" stroke-width="1.4" fill="none"/>`;
      b += txt(X0 + 7.5 * P + 8, base - RH, 'edge', { size: 9.5, fill: COL.petrol });
      b += txt(X0 + 3.5 * P, VH - 18, `decreases so far: ${nDec}`, { anchor: 'middle', size: 9.5, fill: COL.ink });
    }
    if (three) three.draw(t); else svg.innerHTML = b;
    setCur(si);
    if (out) out.innerHTML = `<b>${TWOBED_STEPS[si].label.replace(/^\d /, '')}.</b> ${TWOBED_STEPS[si].say}`;
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
  };
  p = makePlayer('twobed', el, { duration: 22, render, still: 0.3 });
  scrub && scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountTwoBed3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [el.querySelector('[data-km-twobed-2d]')], m);
    p.three = three; p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §7 · what two beds unlock: five small bed diagrams. Back bed's needles in the top row, front
// bed's in the bottom row, from above; a knit loop is a small "u" on the needle.
// ------------------------------------------------------------------------------------------------
function unlockSvg(kind) {
  const X0 = 26, P = 22, BY = 30, FY = 84, n = 8;
  let b = '';
  const needles = (y, used) => Array.from({ length: n }, (_, k) => `<circle cx="${X0 + k * P}" cy="${y}" r="3.4" fill="${used(k) ? COL.raised : 'none'}" stroke="${used(k) ? COL.ink2 : COL.faint}" stroke-width="1"${used(k) ? '' : ' stroke-dasharray="1.5 1.5"'}/>`).join('');
  const loopAt = (x, y, up) => ` L${x - 4},${y} q4,${up ? -11 : 11} 8,0`;
  const yarn = (d, id) => `<path d="${d}" fill="none" ${yarnStroke(id, 1.8)} stroke-linejoin="round"/>`;
  b += txt(4, BY + 3, 'B', { size: 8.5 }) + txt(4, FY + 3, 'F', { size: 8.5 });
  if (kind === 'jersey') {
    b += needles(BY, () => false) + needles(FY, () => true);
    let d = `M${X0 - 14},${FY + 8}`; for (let k = 0; k < n; k++) d += loopAt(X0 + k * P, FY + 8, true);
    b += yarn(d + ` L${X0 + n * P},${FY + 8}`, 'A') + tri(X0 + n * P, FY + 8, 0, COL.ink);
  } else if (kind === 'rib') {
    b += needles(BY, k => k % 2 === 1) + needles(FY, k => k % 2 === 0);
    let d = `M${X0 - 14},${(BY + FY) / 2}`;
    for (let k = 0; k < n; k++) { const f = k % 2 === 0; d += loopAt(X0 + k * P, f ? FY + 8 : BY - 8, f); }
    b += yarn(d + ` L${X0 + n * P},${(BY + FY) / 2}`, 'A');
  } else if (kind === 'tube' || kind === 'half') {
    const half = kind === 'half';
    const fU = k => !half || k % 2 === 0, bU = k => !half || k % 2 === 1;
    b += needles(BY, bU) + needles(FY, fU);
    let d = `M${X0 - 6},${FY + 8}`;
    for (let k = 0; k < n; k++) if (fU(k)) d += loopAt(X0 + k * P, FY + 8, true);
    d += ` Q${X0 + n * P + 10},${(BY + FY) / 2} ${X0 + (n - 1) * P + 6},${BY - 8}`;
    for (let k = n - 1; k >= 0; k--) if (bU(k)) d += ` L${X0 + k * P + 4},${BY - 8} q-4,11 -8,0`;
    d += ` Q${X0 - 16},${(BY + FY) / 2} ${X0 - 6},${FY + 8}`;
    b += yarn(d, 'A') + tri(X0 + n * P / 2, FY + 8, 0, COL.ink) + tri(X0 + n * P / 2 - 10, BY - 8, Math.PI, COL.ink);
    if (half) b += `<path d="M${X0 + P},${FY - 6} V${BY + 6}" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="2 2"/>` + txt(X0 + P + 4, (BY + FY) / 2 + 3, 'empty partner', { size: 8.5, fill: COL.petrol });
  } else if (kind === 'spacer') {
    b += needles(BY, () => true) + needles(FY, () => true);
    let d = `M${X0 - 14},${FY + 8}`; for (let k = 0; k < n; k++) d += loopAt(X0 + k * P, FY + 8, true);
    b += yarn(d, 'A');
    let e = `M${X0 - 14},${BY - 8}`; for (let k = 0; k < n; k++) e += loopAt(X0 + k * P, BY - 8, false);
    b += yarn(e, 'C');
    let z = `M${X0},${FY - 4}`; for (let k = 1; k < n; k++) z += ` L${X0 + k * P},${k % 2 ? BY + 4 : FY - 4}`;
    b += yarn(z, 'B');
    b += txt(X0 + n * P + 2, FY + 12, 'A', { size: 8.5, fill: COL.ink }) + txt(X0 + n * P + 2, BY - 4, 'C', { size: 8.5, fill: COL.ink }) + txt(X0 + n * P + 2, (BY + FY) / 2 + 3, 'B', { size: 8.5, fill: COL.ink });
  }
  return b;
}
function mountUnlock(root) {
  root.querySelectorAll('[data-km="unlock"] figure[data-unlock]').forEach(fig => {
    const svg = fig.querySelector('svg'); svg.setAttribute('viewBox', '0 0 220 112');
    svg.innerHTML = unlockSvg(fig.dataset.unlock);
  });
}

// §7 · stacked loops on one needle: 1, 2, 3, 4
function mountStack(root) {
  const el = root.querySelector('[data-km="stack"]'); if (!el) return;
  const svg = el.querySelector('svg'); svg.setAttribute('viewBox', '0 0 330 230');
  const words = [['1', 'safe'], ['2', 'safe'], ['3', 'can work'], ['4', 'likely to fail']];
  let b = '';
  words.forEach(([n, w], i) => {
    const x = 42 + i * 80, s = 0.95;
    b += `<path d="M${x - 30},${168} H${x + 30}" stroke="${COL.lineStrong}"/>`;
    b += `<g transform="translate(${x},28) scale(${s})">${needleMarkup({ latch: 1, stroke: i === 3 ? COL.dim : COL.ink2 })}</g>`;
    for (let k = 0; k <= i; k++) b += ring(x + 2, 66 + k * 8, 9.5, k === 0 ? COL.ink : Y.B.color, { w: 2, dash: k === 0 ? '' : Y.B.dash });
    b += txt(x, 196, `${n} loop${i ? 's' : ''}`, { anchor: 'middle', size: 10, fill: COL.ink }) + txt(x, 212, w, { anchor: 'middle', size: 9.5 });
  });
  svg.innerHTML = b;
}

// ------------------------------------------------------------------------------------------------
// §8 · DIAGRAM F — the four beds in section, with the pairings and the racking groups
// ------------------------------------------------------------------------------------------------
export const XBED_MODES = {
  beds: { hi: {}, say: 'Two lower beds in a V, two upper beds above them reaching into the same gap, and a loop presser above all four. Every needle is the needle from section 02.' },
  face1: { hi: { fl: 1, bu: 1 }, dim: { bl: 1, fu: 1 }, say: '<b>Tube face 1:</b> the front lower bed works with the <b>back upper</b> bed. One knits the face loops of this layer, the other holds its back loops, so this layer can be rib on every needle.' },
  face2: { hi: { bl: 1, fu: 1 }, dim: { fl: 1, bu: 1 }, say: '<b>Tube face 2:</b> the back lower bed works with the <b>front upper</b> bed. Each layer of the tube has its own pair, which is why each layer gets full gauge (US 4,905,483).' },
  rack: { hi: { bl: 1, bu: 1, lp: 1 }, say: '<b>Racking:</b> the two back beds and the loop presser rack together as one; the two front beds rack together as one. Both sides can rack (Shima Seiki).' },
};
function mountXbed(root) {
  const el = root.querySelector('[data-km="xbed"]'); if (!el) return;
  const svg = el.querySelector('svg'), out = el.querySelector('[data-km-xbed-out]'), bs = [...el.querySelectorAll('[data-km-xbed]')];
  svg.setAttribute('viewBox', '0 0 560 400');
  const O = { gx: 280, gy: 226, s: 1.05, beds: 'x', presser: true, latch: 0.25 };
  const draw = mode => {
    const M = XBED_MODES[mode];
    let b = bedSection({ ...O, hi: M.hi, dim: M.dim, tip: { fl: -8, bl: -8, fu: -10, bu: -10 } });
    if (mode === 'face1' || mode === 'face2') {
      const a = mode === 'face1' ? ['fl', 'bu'] : ['bl', 'fu'];
      const p1 = bedWorld(a[0], O, 6, 4), p2 = bedWorld(a[1], O, 6, 4);
      b += `<path d="M${f1(p1.x)},${f1(p1.y)} Q${O.gx},${O.gy - 50} ${f1(p2.x)},${f1(p2.y)}" stroke="${COL.petrol}" stroke-width="1.4" fill="none" stroke-dasharray="3 3"/>`;
      b += txt(O.gx, 384, mode === 'face1' ? 'one layer: front lower + back upper' : 'other layer: back lower + front upper', { anchor: 'middle', size: 10.5, fill: COL.petrol });
    }
    if (mode === 'rack') {
      const bx = O.gx + 196, fx = O.gx - 196;
      b += `<path d="M${bx},70 h8 V372 h-8" stroke="${COL.petrol}" stroke-width="1.4" fill="none"/>` + txt(bx + 12, 222, 'rack', { size: 10, fill: COL.petrol }) + txt(bx + 12, 236, 'together', { size: 10, fill: COL.petrol });
      b += `<path d="M${fx},118 h-8 V372 h8" stroke="${COL.ink2}" stroke-width="1.4" fill="none"/>` + txt(fx - 12, 236, 'together', { anchor: 'end', size: 10 }) + txt(fx - 12, 222, 'rack', { anchor: 'end', size: 10 });
    }
    svg.innerHTML = b;
    if (out) out.innerHTML = M.say;
    bs.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.kmXbed === mode)));
    registry.xbed = { mode };
  };
  bs.forEach(x => x.addEventListener('click', () => draw(x.dataset.kmXbed)));
  draw('beds');
}

// ------------------------------------------------------------------------------------------------
// §8 · ANIMATION 7 — three tubes, six layers, one machine.
// Top: the beds from above, four rows (back upper, back lower, front lower, front upper), with the
// tubes as rings of loops split across the front and back lower beds. Bottom: the garment growing
// in a three-quarter view. The scrubber runs cast-on -> ribs -> body and sleeves -> join -> shoulder
// shaping -> bind-off. "2-bed" draws every other needle empty (half gauge) and no upper beds.
// ------------------------------------------------------------------------------------------------
export const GARMENT_STAGES = [
  { a: 0.00, b: 0.08, label: 'Cast-on' },
  { a: 0.08, b: 0.22, label: 'Ribs' },
  { a: 0.22, b: 0.50, label: 'Body and sleeves' },
  { a: 0.50, b: 0.66, label: 'Join' },
  { a: 0.66, b: 0.86, label: 'Shoulder shaping' },
  { a: 0.86, b: 1.01, label: 'Bind-off' },
];
export const garmentStage = t => GARMENT_STAGES.findIndex(s => t < s.b);
const TUBES = [
  { id: 'B', name: 'left sleeve', x0: 110, x1: 220 },
  { id: 'A', name: 'body', x0: 260, x1: 450 },
  { id: 'C', name: 'right sleeve', x0: 490, x1: 600 },
];
export function garmentState(t, beds) {
  const si = garmentStage(t), st = GARMENT_STAGES[si];
  // tube extents: sleeves slide in during the join, then one ring narrows at the shoulders
  const j = ease(seg(t, 0.50, 0.58)), merge = ease(seg(t, 0.58, 0.66)), shape = ease(seg(t, 0.66, 0.86));
  const tubes = TUBES.map((T, i) => {
    const dx = i === 0 ? 50 * j : i === 2 ? -50 * j : 0;
    return { ...T, x0: T.x0 + dx, x1: T.x1 + dx };
  });
  const merged = { x0: lerp(160, 270, shape), x1: lerp(550, 440, shape) };
  const castOn = seg(t, 0, 0.08), boundOff = seg(t, 0.86, 1);
  const layers = t < 0.62 ? 6 : 2;
  return { si, stage: st.label, tubes, merged, j, merge, shape, castOn, boundOff, layers, full: beds === 4 };
}
function mountGarment(root) {
  const el = root.querySelector('[data-km="garment"]'); if (!el) return;
  const top = el.querySelector('svg.km-garment__beds'), body = el.querySelector('svg.km-garment__body'), lens = el.querySelector('svg.km-garment__fabric');
  const scrub = el.querySelector('[data-km-garment-scrub]'), out = el.querySelector('[data-km-garment-out]'), lensCap = el.querySelector('[data-km-lens-cap]');
  const bedBtns = [...el.querySelectorAll('[data-km-beds]')];
  top.setAttribute('viewBox', '0 0 680 236'); body.setAttribute('viewBox', '0 0 440 320'); lens.setAttribute('viewBox', '0 0 170 170');
  const state = { beds: 4 };
  const P = 10, X0 = 100, NN = 55, ROW = { bu: 34, bl: 76, fl: 156, fu: 198 };
  let p;
  const setCur = stepsBar(el.querySelector('[data-km-garment-steps]'), GARMENT_STAGES.map(s => s.label), i => { p.pause(); p.userPaused = true; p.seek(GARMENT_STAGES[i].a + 0.01 + (i === 3 ? 0.07 : 0)); });

  const drawTop = (t, S) => {
    let b = '';
    const full = S.full;
    // the rows of needles
    const rows = full ? ['bu', 'bl', 'fl', 'fu'] : ['bl', 'fl'];
    const rowName = { bu: 'back upper', bl: 'back lower', fl: 'front lower', fu: 'front upper' };
    if (!full) rowName.bl = 'back bed', rowName.fl = 'front bed';
    for (const r of rows) {
      const upper = r[1] === 'u';
      b += `<path d="M${X0 - 8},${ROW[r] + (r[0] === 'b' ? -9 : 9)} H${X0 + (NN - 1) * P + 8}" stroke="${upper ? COL.petrol : COL.lineStrong}" stroke-width="1"${upper ? ' stroke-dasharray="4 3"' : ''}/>`;
      b += txt(X0 - 12, ROW[r] + 3, rowName[r], { anchor: 'end', size: 8.5, fill: upper ? COL.petrol : COL.dim });
    }
    // which needles are in use
    const inTube = x => {
      if (S.merge >= 1) return x >= S.merged.x0 && x <= S.merged.x1 ? 1 : 0;
      return S.tubes.some(T => x >= T.x0 && x <= T.x1) ? 1 : 0;
    };
    const used = (k, side) => !full ? (side === 'f' ? k % 2 === 0 : k % 2 === 1) : true;
    for (let k = 0; k < NN; k++) {
      const x = X0 + k * P;
      for (const r of rows) {
        const upper = r[1] === 'u', side = r[0];
        const u = upper ? false : used(k, side);
        b += `<circle cx="${x}" cy="${ROW[r]}" r="2.2" fill="${u ? COL.raised : 'none'}" stroke="${upper ? COL.petrol : u ? COL.ink2 : COL.faint}" stroke-width="0.9"${u || upper ? '' : ' stroke-dasharray="1 1.2"'} opacity="${upper ? 0.7 : 1}"/>`;
      }
    }
    // the tubes: a ring of loops, front half on the front lower bed, back half on the back lower bed
    const ringOf = (x0, x1, id, alpha, part = 1) => {
      const cy = (ROW.bl + ROW.fl) / 2, ry = (ROW.fl - ROW.bl) / 2, r = 18;
      let s = `<path d="M${f1(x0 + r)},${ROW.bl} H${f1(x1 - r)} Q${f1(x1 + 4)},${ROW.bl} ${f1(x1 + 4)},${cy} Q${f1(x1 + 4)},${ROW.fl} ${f1(x1 - r)},${ROW.fl} H${f1(x0 + r)} Q${f1(x0 - 4)},${ROW.fl} ${f1(x0 - 4)},${cy} Q${f1(x0 - 4)},${ROW.bl} ${f1(x0 + r)},${ROW.bl}" fill="none" ${yarnStroke(id, 1.6)} opacity="${f1(alpha * 0.8)}"/>`;
      // loops on the needles it covers
      for (let k = 0; k < NN; k++) {
        const x = X0 + k * P;
        if (x < x0 || x > x1) continue;
        if ((x - x0) / Math.max(1, x1 - x0) > part) continue;
        if (used(k, 'f')) s += `<path d="M${x - 3},${ROW.fl} q3,-8 6,0" fill="none" ${yarnStroke(id, 1.6)} opacity="${f1(alpha)}"/>`;
        if (used(k, 'b')) s += `<path d="M${x - 3},${ROW.bl} q3,8 6,0" fill="none" ${yarnStroke(id, 1.6)} opacity="${f1(alpha)}"/>`;
        // full gauge: rib partners held on the opposite upper bed during the ribs
        if (full && S.si === 1) {
          if (k % 2) s += `<circle cx="${x}" cy="${ROW.bu}" r="2.6" fill="none" ${yarnStroke(id, 1.2)} opacity="${f1(alpha)}"/>`;
          else s += `<circle cx="${x}" cy="${ROW.fu}" r="2.6" fill="none" ${yarnStroke(id, 1.2)} opacity="${f1(alpha)}"/>`;
        }
      }
      return s;
    };
    const fade = 1 - S.boundOff;
    if (S.merge < 1) {
      S.tubes.forEach(T => {
        b += ringOf(T.x0, T.x1, T.id, (1 - S.merge) * fade, S.si === 0 ? S.castOn : 1);
        const lx = (T.x0 + T.x1) / 2;
        if (S.merge < 0.5) b += txt(lx, (ROW.bl + ROW.fl) / 2 + 4, `${T.id} &middot; ${T.name}`, { anchor: 'middle', size: 9.5, fill: COL.ink });   // one set of names at a time: they share a line with the yoke's
      });
    }
    if (S.merge > 0) {
      const m = S.si >= 4 ? S.merged : { x0: S.tubes[0].x0, x1: S.tubes[2].x1 };
      b += ringOf(m.x0, m.x1, 'A', S.merge * fade, 1 - S.boundOff);
      if (S.merge >= 0.5) b += txt((m.x0 + m.x1) / 2, (ROW.bl + ROW.fl) / 2 + 4, S.boundOff > 0 ? 'binding off' : 'one tube: the yoke', { anchor: 'middle', size: 9.5, fill: COL.ink });
    }
    // the join: sleeve loops travel sideways through the upper beds (or, on 2 beds, the empty needles)
    if (S.j > 0 && S.j < 1) {
      for (const [i, dir] of [[0, 1], [2, -1]]) {
        const T = TUBES[i], xEdge = dir > 0 ? T.x1 : T.x0;
        for (let q = 0; q < 3; q++) {
          const x = xEdge - dir * q * 2 * P + dir * 50 * S.j, row = full ? (q % 2 ? 'bu' : 'fu') : (q % 2 ? 'bl' : 'fl');
          b += `<circle cx="${f1(x)}" cy="${ROW[row]}" r="3.4" fill="none" ${yarnStroke(T.id, 1.8)}/>`;
        }
        b += `<path d="M${f1(xEdge + dir * 4)},${(ROW.bl + ROW.fl) / 2 - 18} h${dir * 22}" stroke="${COL.petrol}" stroke-width="1.4"/>` + tri(xEdge + dir * 26, (ROW.bl + ROW.fl) / 2 - 18, dir > 0 ? 0 : Math.PI, COL.petrol);
      }
      b += txt(370, 228, full ? 'loops move sideways by way of the upper beds' : 'loops move sideways by way of the empty needles across the gap', { anchor: 'middle', size: 9.5, fill: COL.petrol });
    } else if (full) b += txt(370, 228, S.si === 1 ? 'upper beds: the rib partners of every layer' : 'upper beds: every loop’s second home', { anchor: 'middle', size: 9.5, fill: COL.petrol });
    else b += txt(370, 228, 'two beds: every other needle left empty as the partner', { anchor: 'middle', size: 9.5 });
    return b;
  };

  // ---- the garment, three-quarter view, growing upward from the cuffs and the hem
  const drawBody = (t, S) => {
    const H = 296, U = 152, SH = 98, NECK = 82;            // hem / underarm / shoulder / neck heights
    const yNow = S.si === 0 ? lerp(H, H - 6, S.castOn) : t < 0.22 ? lerp(H - 6, H - 34, seg(t, 0.08, 0.22)) : t < 0.50 ? lerp(H - 34, U, seg(t, 0.22, 0.50)) : t < 0.66 ? lerp(U, U - 16, seg(t, 0.50, 0.66)) : t < 0.86 ? lerp(U - 16, SH, seg(t, 0.66, 0.86)) : lerp(SH, NECK, seg(t, 0.86, 1));
    const cyl = (cx, hw, y0, y1, id, rib) => {
      const ry = hw * 0.26;
      let s = `<path d="M${cx - hw},${y0} V${y1} M${cx + hw},${y0} V${y1}" ${yarnStroke(id, 1.8)} fill="none"/>`;
      s += `<path d="M${cx - hw},${y0} A${hw},${f1(ry)} 0 0 0 ${cx + hw},${y0}" ${yarnStroke(id, 1.8)} fill="none"/>`;
      for (let yy = y0 - 10; yy > y1; yy -= 10) s += `<path d="M${cx - hw},${yy} A${hw},${f1(ry)} 0 0 0 ${cx + hw},${yy}" stroke="${Y[id].color}" stroke-width="0.8" fill="none" opacity="0.5"/>`;
      if (rib) for (let xx = cx - hw + 4; xx < cx + hw; xx += 6) s += `<path d="M${xx},${y0 + ry * Math.sqrt(Math.max(0, 1 - ((xx - cx) / hw) ** 2)) - 2} v-24" stroke="${Y[id].color}" stroke-width="0.7" opacity="0.6"/>`;
      return s;
    };
    let g = '';
    g += cyl(84, 26, H, U, 'B', true) + cyl(220, 74, H, U, 'A', true) + cyl(356, 26, H, U, 'C', true);
    // the yoke: from the underarm (merged across all three) to the shoulders, then the neck
    g += `<path d="M58,${U} C62,${U - 30} 138,${SH + 10} 160,${SH} L178,${NECK + 6} M382,${U} C378,${U - 30} 302,${SH + 10} 280,${SH} L262,${NECK + 6}" ${yarnStroke('A', 1.8)} fill="none"/>`;
    for (let yy = U - 10; yy > SH + 4; yy -= 10) { const k = (U - yy) / (U - SH), hw = lerp(162, 60, k); g += `<path d="M${f1(220 - hw)},${yy} A${f1(hw)},${f1(hw * 0.22)} 0 0 0 ${f1(220 + hw)},${yy}" stroke="${Y.A.color}" stroke-width="0.8" fill="none" opacity="0.5"/>`; }
    g += `<ellipse cx="220" cy="${NECK + 6}" rx="42" ry="11" ${yarnStroke('A', 1.8)} fill="none"/>`;
    let b = `<defs><clipPath id="km-gr-clip"><rect x="0" y="${f1(yNow)}" width="440" height="${f1(320 - yNow)}"/></clipPath></defs>`;
    b += `<g opacity="0.12">${g}</g>`;                       // the ghost of what is still to come
    b += `<g clip-path="url(#km-gr-clip)">${g}</g>`;
    b += `<path d="M10,${f1(yNow)} H430" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="3 3"/>` + txt(430, f1(yNow - 4), 'knitting now', { anchor: 'end', size: 9, fill: COL.petrol });
    b += txt(84, 314, 'B', { anchor: 'middle', size: 9.5, fill: COL.ink }) + txt(220, 314, 'A', { anchor: 'middle', size: 9.5, fill: COL.ink }) + txt(356, 314, 'C', { anchor: 'middle', size: 9.5, fill: COL.ink });
    if (S.si === 3) b += `<path d="M110,${U - 4} h18 M330,${U - 4} h-18" stroke="${COL.petrol}" stroke-width="1.4"/>` + txt(220, U - 26, 'join at the underarm', { anchor: 'middle', size: 9.5, fill: COL.petrol });
    return b;
  };
  const drawLens = full => {
    let b = `<defs><clipPath id="km-gr-lens"><circle cx="85" cy="85" r="78"/></clipPath></defs><g clip-path="url(#km-gr-lens)">`;
    const W = full ? 18 : 36, n = full ? 9 : 5;
    for (let r = 0; r < 6; r++) for (let k = 0; k < n; k++) b += miniLoop(8 + k * W + (full ? 0 : 9), 160 - r * 22, full ? W : 18, 38, COL.ink2, { w: 2 });
    if (!full) for (let k = 0; k < n; k++) b += `<path d="M${f1(8 + k * W + 27)},10 V170" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="2 4" opacity="0.8"/>`;
    b += `</g><circle cx="85" cy="85" r="78" fill="none" stroke="${COL.lineStrong}" stroke-width="2"/>`;
    return b;
  };
  let three = null;
  const render = t => {
    const S = garmentState(t, state.beds);
    if (three) three.draw(t, S);
    else { top.innerHTML = drawTop(t, S); body.innerHTML = drawBody(t, S); }
    setCur(S.si);
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    const say = [
      'The three tubes start at once, side by side: the cuffs and the hem.',
      S.full ? 'Each layer of each tube knits rib on every needle. The face loops sit on a lower bed, their partners on the opposite upper bed.' : 'On two beds a tube has one bed per layer, so a rib has to borrow the empty needles: every other needle is left out.',
      `Three tubes, ${S.layers} fabric layers in progress at once.`,
      'At the underarm the sleeve loops move sideways onto the body’s edges, overlapping it, and the three rings become one.',
      S.full ? 'One ring now, narrowing. Loops are parked on the upper beds while the lower needles knit, so no needle has to be left empty.' : 'One ring, narrowing, using the empty needles left by half gauge.',
      'The last loops are knit off and the garment comes off the machine finished. No sewing.',
    ][S.si];
    if (out) out.innerHTML = `<b>${S.stage}.</b> ${say} <span class="km-dim">&middot; ${S.layers} layers &middot; ${S.full ? '4-bed, full gauge' : '2-bed, half gauge'}</span>`;
  };
  const setBeds = n => {
    state.beds = n;
    bedBtns.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.kmBeds === n)));
    lens.innerHTML = drawLens(n === 4);
    if (lensCap) lensCap.textContent = n === 4 ? 'Close up, full gauge: every needle knits, a dense even fabric.' : 'Close up, half gauge: every other needle empty, so the same machine makes a looser fabric with gaps between the wales.';
    p && p.redraw();
  };
  setBeds(4);
  p = makePlayer('garment', el, { duration: 30, render, still: 0.54 });
  p.state = state;
  bedBtns.forEach(b => b.addEventListener('click', () => setBeds(+b.dataset.kmBeds)));
  scrub && scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountGarment3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [...el.querySelectorAll('[data-km-garment-2d]')], m);
    p.redraw();
  });
}

// §8 · rule cards: the X-bed in miniature
function mountRules(root) {
  root.querySelectorAll('[data-km="rules"] [data-rule]').forEach(card => {
    const svg = card.querySelector('svg'), kind = card.dataset.rule;
    const one = (gx, hi, arrow, lab) => {
      const O = { gx, gy: 118, s: 0.42, beds: 'x', presser: false, label: false, latch: 0.2 };
      let b = bedSection({ ...O, hi });
      if (arrow) {
        const a = bedWorld(arrow[0], O, 5, 0), c = bedWorld(arrow[1], O, 5, 0);
        b += `<path d="M${f1(a.x)},${f1(a.y)} Q${f1((a.x + c.x) / 2 + (arrow[2] || 0))},${f1(Math.min(a.y, c.y) - 22)} ${f1(c.x)},${f1(c.y)}" stroke="${COL.petrol}" stroke-width="1.4" fill="none"/>` + `<circle cx="${f1(c.x)}" cy="${f1(c.y)}" r="2.6" fill="${COL.petrol}"/>`;
      }
      if (lab) b += txt(gx, 186, lab, { anchor: 'middle', size: 9.5, fill: COL.ink });
      return b;
    };
    let b = '';
    if (kind === 'park') {
      svg.setAttribute('viewBox', '0 0 240 196');
      b = one(120, { fl: 1, bu: 1 }, ['fl', 'bu']) + `<circle cx="${f1(bedWorld('bu', { gx: 120, gy: 118, s: 0.42 }, 5, 0).x)}" cy="${f1(bedWorld('bu', { gx: 120, gy: 118, s: 0.42 }, 5, 0).y)}" r="5" fill="none" ${yarnStroke('B', 2)}/>` + txt(120, 186, 'parked above; the lower needle is free', { anchor: 'middle', size: 9.5, fill: COL.ink });
    } else if (kind === 'next') {
      svg.setAttribute('viewBox', '0 0 240 196');
      b = one(62, { fl: 1, bu: 1 }, ['fl', 'bu'], 'pass 1 &rarr;') + one(178, { bu: 1, bl: 1 }, ['bu', 'bl'], 'pass 2 &rarr;');
      b += txt(120, 20, 'the very next pass, same direction', { anchor: 'middle', size: 9.5, fill: COL.petrol });
    } else {
      svg.setAttribute('viewBox', '0 0 240 196');
      b = one(120, { fl: 1, bl: 1 }, ['fl', 'bl', 0]) + txt(120, 186, 'knit new loop, old loop goes across', { anchor: 'middle', size: 9.5, fill: COL.ink });
    }
    svg.innerHTML = b;
  });
}

// ------------------------------------------------------------------------------------------------
// §9 · DIAGRAM E — the three machines in section, same needle, same scale
// ------------------------------------------------------------------------------------------------
function mountThree(root) {
  const el = root.querySelector('[data-km="three"]'); if (!el) return;
  const svg = el.querySelector('svg'), btn = el.querySelector('[data-km-dial]');
  svg.setAttribute('viewBox', '0 0 780 330');
  const s = 0.62, state = { dial: true };
  const draw = () => {
    let b = '';
    // circular: a section through the ring, broken in the middle (the diameter is not to scale)
    const cx = 140, top = 118;
    for (const x of [cx - 108, cx + 108]) {
      b += `<rect x="${x - 10}" y="${top + 14}" width="20" height="130" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
      b += cylNeedle(x - 3, top - 4, s);
    }
    b += `<path d="M${cx - 96},${top + 150} h81 l6,-8 l6,16 l6,-8 h83" stroke="${COL.lineStrong}" fill="none"/>` + txt(cx, top + 172, 'cylinder, cut through', { anchor: 'middle', size: 10 });
    b += txt(cx, top + 186, '(the diameter is not to scale)', { anchor: 'middle', size: 9 });
    if (state.dial) {
      b += `<rect x="${cx - 92}" y="${top - 30}" width="184" height="12" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
      b += dialNeedle(cx - 96, top - 30, s, { side: 'l' }) + dialNeedle(cx + 96, top - 30, s, { side: 'r' });
      b += txt(cx, top - 54, 'dial', { anchor: 'middle', size: 10 });
    }
    b += txt(cx, 30, 'CIRCULAR', { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' });
    // V-bed and X-bed
    b += bedSection({ gx: 400, gy: 150, s, beds: 'v', fs: 9.5 }) + txt(400, 30, 'V-BED (2 BEDS)', { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' });
    b += bedSection({ gx: 650, gy: 168, s, beds: 'x', presser: true, fs: 9.5 }) + txt(650, 30, 'X-BED (4 BEDS)', { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' });
    svg.innerHTML = b;
    if (btn) btn.setAttribute('aria-pressed', String(state.dial));
    registry.three = { dial: state.dial };
  };
  btn && btn.addEventListener('click', () => { state.dial = !state.dial; draw(); });
  draw();
}

// ------------------------------------------------------------------------------------------------
// §11 · example cards: original line drawings
// ------------------------------------------------------------------------------------------------
const L = (d, o = {}) => `<path d="${d}" fill="none" stroke="${o.c || COL.ink2}" stroke-width="${o.w || 1.6}" stroke-linejoin="round" stroke-linecap="round"${dashAttr(o.dash)}/>`;
const ICONS = {
  tee: () => L('M40,22 L52,16 Q60,22 68,16 L80,22 L94,36 L84,44 L80,40 L80,82 L40,82 L40,40 L36,44 L26,36 Z') + L('M14,88 H106', { c: COL.dim }) + L('M18,84 Q60,78 102,84', { c: COL.dim, w: 1 }),
  leggings: () => L('M42,12 H78 L82,84 H66 L60,34 L54,84 H38 Z') + L('M42,20 H78', { c: Y.B.color, dash: Y.B.dash, w: 2.2 }) + L('M40,62 L56,62 M64,62 L80,62', { c: Y.C.color, dash: Y.C.dash, w: 2.2 }),
  sock: () => L('M48,10 H72 V52 Q72,64 82,68 L98,72 Q106,76 102,84 H58 Q44,84 46,70 Z') + L('M48,52 Q60,58 72,52', { c: Y.B.color, dash: Y.B.dash, w: 2 }) + L('M92,70 Q98,78 92,84', { c: Y.B.color, dash: Y.B.dash, w: 2 }),
  panels: () => L('M10,24 h26 v50 h-26 Z M10,24 q13,8 26,0') + L('M44,24 h26 v50 h-26 Z M44,24 q13,14 26,0') + L('M80,30 l12,-8 l12,8 l4,46 h-32 Z') + L('M14,74 v6 M66,74 v6', { c: COL.dim, w: 1 }),
  shoe: () => L('M14,70 Q16,46 40,42 L58,26 Q70,20 80,28 L98,48 Q110,58 108,70 Z') + L('M14,74 H108', { w: 2.4 }) + L('M52,36 l10,10 M58,32 l10,10 M64,28 l10,10', { c: COL.dim, w: 1 }),
  spacer: () => L('M12,30 H108', { c: Y.A.color }) + L('M12,66 H108', { c: Y.C.color, dash: Y.C.dash }) + L('M12,30 L22,66 L32,30 L42,66 L52,30 L62,66 L72,30 L82,66 L92,30 L102,66', { c: Y.B.color, dash: Y.B.dash, w: 1.2 }) + `<circle cx="88" cy="48" r="9" fill="${COL.bg}" stroke="${COL.ink2}" stroke-width="1.6"/>`,
  scarf: () => L('M18,14 h28 v70 h-28 Z', { c: Y.A.color }) + L('M46,14 h28 v70 h-28 Z', { c: Y.B.color, dash: Y.B.dash }) + L('M74,14 h28 v70 h-28 Z', { c: Y.C.color, dash: Y.C.dash }) + txt(32, 54, 'A', { anchor: 'middle', size: 10, fill: COL.ink }) + txt(60, 54, 'B', { anchor: 'middle', size: 10, fill: COL.ink }) + txt(88, 54, 'C', { anchor: 'middle', size: 10, fill: COL.ink }),
  sweater: () => L('M40,22 Q60,30 80,22', { c: Y.A.color }) + L('M40,22 L22,30 L12,80 H26 L32,46', { c: Y.B.color, dash: Y.B.dash }) + L('M80,22 L98,30 L108,80 H94 L88,46', { c: Y.C.color, dash: Y.C.dash }) + L('M32,46 L36,84 H84 L88,46', { c: Y.A.color }) + `<circle cx="34" cy="46" r="3" fill="none" stroke="${COL.petrol}"/><circle cx="86" cy="46" r="3" fill="none" stroke="${COL.petrol}"/>`,
  seat: () => L('M40,82 L36,40 Q36,14 60,14 Q84,14 84,40 L80,82 Z') + L('M80,82 L100,82 Q106,70 96,64 L80,64') + L('M44,40 Q60,46 76,40 M46,60 Q60,66 74,60', { c: COL.dim, w: 1 }),
  preform: () => L('M20,70 Q44,54 70,40 Q92,28 108,24 Q100,38 74,52 Q48,66 24,80 Z') + L('M28,72 L104,26 M36,72 Q60,60 98,32', { c: COL.dim, w: 1 }) + L('M12,76 h10 v8 h-10 Z'),
};
function mountExamples(root) {
  root.querySelectorAll('[data-km="examples"] [data-ex]').forEach(card => {
    const svg = card.querySelector('svg'); if (!svg) return;
    svg.setAttribute('viewBox', '0 0 120 96');
    svg.innerHTML = (ICONS[card.dataset.ex] || (() => ''))();
  });
}

// ------------------------------------------------------------------------------------------------
// §12 · needles-per-bed calculator: needles per bed = gauge x width in inches (approximate)
// ------------------------------------------------------------------------------------------------
export const needleCount = (gauge, inches, beds) => { const perBed = Math.round(gauge * inches); return { perBed, total: perBed * beds }; };
function mountCalc(root) {
  const el = root.querySelector('[data-km="calc"]'); if (!el) return;
  const g = el.querySelector('[data-km-gauge]'), bd = el.querySelector('[data-km-beds]'), w = el.querySelector('[data-km-width]');
  const wOut = el.querySelector('[data-km-width-out]'), out = el.querySelector('[data-km-calc-out]'), svg = el.querySelector('svg.km-calc__svg');
  svg.setAttribute('viewBox', '0 0 640 110');
  const draw = () => {
    const G = +g.value, W = +w.value, B = +bd.value, r = needleCount(G, W, B);
    if (wOut) wOut.textContent = `${W} in (${Math.round(W * 2.54)} cm)`;
    let b = txt(10, 16, 'ONE INCH OF BED', { size: 9, ls: '0.08em' });
    b += `<rect x="10" y="26" width="200" height="26" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    for (let i = 0; i < G; i++) { const x = 10 + (i + 0.5) * 200 / G; b += `<path d="M${f1(x)},30 V48" stroke="${COL.ink2}" stroke-width="${f1(Math.max(1, 3.4 - G * 0.12))}"/>`; }
    b += txt(220, 44, `${G} needles`, { size: 10.5, fill: COL.ink });
    b += txt(10, 78, 'THE WHOLE BED, TO SCALE (100 IN = FULL WIDTH)', { size: 9, ls: '0.08em' });
    b += `<rect x="10" y="86" width="${f1(620 * W / 100)}" height="12" fill="${COL.raised}" stroke="${COL.petrol}"/>`;
    svg.innerHTML = b;
    out.innerHTML = `Needles per bed &asymp; ${G} &times; ${W} = <b>${r.perBed.toLocaleString('en-US')}</b> &middot; across all ${B} beds: <b>${r.total.toLocaleString('en-US')}</b>`;
    registry.calc = { gauge: G, width: W, beds: B, ...r };
  };
  [g, bd, w].forEach(x => x && x.addEventListener('input', draw));
  [g, bd].forEach(x => x && x.addEventListener('change', draw));
  draw();
}

// ------------------------------------------------------------------------------------------------
// §13 · GLOSSARY. The definitions live once, in the §13 list (<dt data-term data-match>). On mount
// the first mention of each term in each section is wrapped in a .km-term that shows its definition
// in one shared tooltip on hover, focus or tap. Headings, controls, links, captions inside drawings
// and the glossary itself are left alone. Exported: Field Notes No. 11 (narrow-webbing.js) mounts the
// same glossary, passing its own extra selectors to leave alone.
// ------------------------------------------------------------------------------------------------
export function mountGlossary(root, extraSkip = '') {
  const list = root.querySelector('[data-km-gloss]'); if (!list) return;
  const terms = [...list.querySelectorAll('dt[data-term]')].map(dt => ({
    id: dt.dataset.term, label: dt.textContent.trim(), def: dt.nextElementSibling ? dt.nextElementSibling.textContent.trim() : '',
    alts: dt.dataset.match.split('|'),
  }));
  const alts = terms.flatMap(t => t.alts.map(a => ({ a, t }))).sort((x, y) => y.a.length - x.a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\w-])(${alts.map(x => esc(x.a)).join('|')})(?![\\w-])`, 'gi');
  const byAlt = new Map(alts.map(x => [x.a.toLowerCase(), x.t]));
  const SKIP = 'a,button,select,label,svg,h1,h2,h3,dt,figcaption,.km-figcap,.km-term,[data-km-gloss],.tx-toc,.km-stagebar,.km-controls,.km-readout,.km-cap,script,style,.km-spec__v,thead,.km-ex__h,.km-card2__h,.km-rulecard__h,[aria-live],.km-card,.km-results' + (extraSkip ? ',' + extraSkip : '');
  const scopes = [root.querySelector('.project__hero'), ...root.querySelectorAll('main > section.tx-topic:not(#glossary):not(#sources)')].filter(Boolean);
  let count = 0;
  for (const sec of scopes) {
    const seen = new Set();
    const walker = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest(SKIP) || !n.nodeValue.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue; re.lastIndex = 0;
      let m, last = 0, frag = null;
      while ((m = re.exec(text))) {
        const t = byAlt.get(m[1].toLowerCase()); if (!t || seen.has(t.id)) continue;
        seen.add(t.id);
        frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const span = document.createElement('span');
        span.className = 'km-term'; span.tabIndex = 0; span.dataset.term = t.id; span.textContent = m[1];
        span.setAttribute('role', 'button'); span.setAttribute('aria-describedby', 'km-tip');
        frag.appendChild(span); last = m.index + m[1].length; count++;
      }
      if (frag) { frag.appendChild(document.createTextNode(text.slice(last))); node.parentNode.replaceChild(frag, node); }
    }
  }
  // the one tooltip
  const tip = document.createElement('div');
  tip.id = 'km-tip'; tip.className = 'km-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.appendChild(tip);
  const byId = Object.fromEntries(terms.map(t => [t.id, t]));
  let shown = null, shownAt = 0;
  const show = el => {
    const t = byId[el.dataset.term]; if (!t) return;
    if (shown !== el) shownAt = performance.now();
    tip.innerHTML = `<b>${t.label}</b> ${t.def}`; tip.hidden = false; shown = el;
    const r = el.getBoundingClientRect(), tw = Math.min(300, innerWidth - 24);
    tip.style.width = tw + 'px';
    const x = Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width / 2 - tw / 2));
    tip.style.left = (x + scrollX) + 'px';
    const below = r.bottom + 8, h = tip.offsetHeight;
    tip.style.top = ((below + h > innerHeight && r.top - h - 8 > 0 ? r.top - h - 8 : below) + scrollY) + 'px';
  };
  const hide = () => { tip.hidden = true; shown = null; };
  document.addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest('.km-term'); if (el && e.pointerType === 'mouse') show(el); });
  document.addEventListener('pointerout', e => { const el = e.target.closest && e.target.closest('.km-term'); if (el && e.pointerType === 'mouse' && shown === el) hide(); });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.km-term'); if (el) show(el); });
  document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('.km-term')) hide(); });
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('.km-term');
    if (el) { if (shown === el && performance.now() - shownAt > 400) hide(); else show(el); return; }
    if (!e.target.closest || !e.target.closest('.km-tip')) hide();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') hide();
    const el = e.target.closest && e.target.closest('.km-term');
    if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (shown === el) hide(); else show(el); }
  });
  addEventListener('scroll', () => { if (shown && !shown.matches(':focus') && performance.now() - shownAt > 400) hide(); }, { passive: true });
  registry.glossary = { terms: terms.length, wrapped: count, show, hide, tip };
}

// ------------------------------------------------------------------------------------------------
// §10 · ANIMATION 8 — weft and warp side by side (Eva, Dec 9). The 2D drawing is the fallback with
// no WebGL; both draw from weftWarpAt(t). Rows: the newest on the needles at the top.
// ------------------------------------------------------------------------------------------------
function mountWeftWarp(root) {
  const el = root.querySelector('[data-km="weftwarp"]'); if (!el) return;
  const svg = el.querySelector('[data-km-ww-2d] svg'), capW = el.querySelector('[data-km-cap-weft]'), capR = el.querySelector('[data-km-cap-warp]');
  let three = null;
  const VW = 700, VH = 340, N = WW.N, PX = 46, TY = 92, RH = 34;
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  const uLoop = (x, y, a) => `C${f1(x - 13)},${f1(y - a)} ${f1(x + 13)},${f1(y - a)} ${f1(x + 15)},${f1(y)}`;
  const render = t => {
    const S = weftWarpAt(t), W = S.weft, R = S.warp;
    if (three) three.draw(t);
    else {
      let b = '';
      // ---- weft (left)
      const X0 = 60;
      b += txt(20, 22, 'WEFT', { size: 10, ls: '0.1em', fill: COL.petrol });
      for (let k = 0; k < N; k++) { const x = X0 + k * PX, up = W.rise(k) * 10; b += `<path d="M${x},${TY - 30 - up} V${TY - up}" stroke="${COL.ink2}" stroke-width="2.4" stroke-linecap="round"/>`; }
      const nRows = W.c, fedAny = [...Array(N).keys()].some(k => W.fed(k));
      for (let c = 0; c < nRows; c++) {
        const y = TY + (nRows - 1 - c) * RH + (fedAny ? RH * 0.6 : 0) + 22;
        let d = `M${X0 - 22},${f1(y)} L${X0 - 15},${f1(y)} `;
        for (let k = 0; k < N; k++) d += uLoop(X0 + k * PX, y, 34) + ` L${f1(X0 + k * PX + PX - 15)},${f1(y)} `;
        b += `<path d="${d}" fill="none" ${yarnStroke('A', 1.8)}/>`;
      }
      // (the carrier runs on past the last needle; in the drawing it stops at the edge of the weft side)
      const cx = clamp(X0 + W.p * PX, X0 - 34, X0 + (N - 1) * PX + 34);
      if (fedAny) {
        const ks = [...Array(N).keys()].filter(k => W.fed(k)).sort((a, z) => (a - z) * W.dir);
        const y = TY + 18;
        let d = `M${f1(X0 + ks[0] * PX - W.dir * 22)},${f1(y)} `;
        for (const k of ks) { const x = X0 + k * PX; d += `L${f1(x - W.dir * 15)},${f1(y)} C${f1(x - W.dir * 13)},${f1(y - 6 - 26 * W.g(k))} ${f1(x + W.dir * 13)},${f1(y - 6 - 26 * W.g(k))} ${f1(x + W.dir * 15)},${f1(y)} `; }
        d += `L${f1(cx)},${f1(TY - 52)}`;
        b += `<path d="${d}" fill="none" ${yarnStroke('B', 2)}/>`;
      }
      b += `<rect x="${f1(cx - 8)}" y="${TY - 72}" width="16" height="20" rx="2" fill="${COL.raised}" stroke="${COL.ink2}"/>` + txt(cx, TY - 78, 'carrier', { anchor: 'middle', size: 9.5 });
      // ---- warp (right)
      // (its own, narrower pitch, so the guides' full shog stays inside the drawing)
      const X1 = 410, PW = 40;
      b += txt(380, 22, 'WARP', { size: 10, ls: '0.1em', fill: COL.petrol });
      for (let k = 0; k < N; k++) { const x = X1 + k * PW, up = R.rise * 8; b += `<path d="M${x},${TY - 30 - up} V${TY - up}" stroke="${COL.ink2}" stroke-width="2.4" stroke-linecap="round"/>`; }
      const eyeY = TY - 44 + 14 * R.swing;
      // (the bar carries the guides: it sits where they are, whichever way this course shogs)
      b += `<rect x="${f1(X1 + (R.guides[0] + 0.5 - 0.8) * PW)}" y="${f1(eyeY - 22)}" width="${f1((N + 0.6) * PW)}" height="8" fill="${COL.raised}" stroke="${COL.ink2}"/>`;
      const F = R.fab, nC = F.n + (F.g != null ? 1 : 0);
      R.guides.forEach((g, gi) => {
        const j = gi - 1, gx = X1 + g * PW, tr = j === 2;
        b += `<path d="M${f1(gx)},${f1(eyeY - 14)} V${f1(eyeY)}" stroke="${COL.ink2}" stroke-width="2"/>`;
        // the yarn's loops, newest first, from its guide down
        let d = `M${f1(gx)},${f1(eyeY)} `;
        for (let c = nC - 1; c >= 0; c--) {
          const k = j + (c % 2), x = X1 + k * PW, y = TY + 18 + (nC - 1 - c) * RH, a = c === F.n && F.g != null ? 6 + 26 * F.g : 32;
          if (k < 0 || k >= N) { d += `L${f1(X1 + (j + 0.5) * PW)},${f1(y)} `; continue; }
          const s = c % 2 === 0 ? 1 : -1;
          d += `L${f1(x + s * 15)},${f1(y)} C${f1(x + s * 13)},${f1(y - a)} ${f1(x - s * 13)},${f1(y - a)} ${f1(x - s * 15)},${f1(y)} L${f1(x + s * 10)},${f1(y + 8)} `;
        }
        b += `<path d="${d}" fill="none" ${yarnStroke(tr ? 'B' : 'A', tr ? 2 : 1.4)}/>`;
      });
      b += txt(410 + 2.5 * 40, VH - 10, 'one yarn per needle, all knit at once', { anchor: 'middle', size: 9.5 });
      b += txt(X0 + 2.5 * PX, VH - 10, 'one yarn makes the whole row', { anchor: 'middle', size: 9.5 });
      svg.innerHTML = b;
    }
    if (capW) capW.textContent = W.fed(W.dir > 0 ? N - 1 : 0) ? 'Row done: the carrier turns, and the next row comes back the other way.' : 'The carrier lays its one yarn across the needles; each needle knits as it passes, one after another.';
    if (capR) capR.textContent = WARP_STEPS[R.step];
  };
  const p = makePlayer('weftwarp', el, { duration: 27, render, still: 0.62 });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountWeftWarp3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    p.three = three;
    reveal3D(el, [el.querySelector('[data-km-ww-2d]')], m);
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
export function mountFamilies(root = document) {
  mountJerseys(root);
  mountCirc(root);
  mountTwoBed(root);
  mountUnlock(root);
  mountStack(root);
  mountXbed(root);
  mountGarment(root);
  mountRules(root);
  mountThree(root);
  mountWeftWarp(root);
  mountExamples(root);
  mountCalc(root);
  mountGlossary(root);
  return registry;
}
export const _test2 = { circState, garmentState, garmentStage, needleCount, TWOBED_STEPS, sectionAt, REDUCE, NEEDLE };
