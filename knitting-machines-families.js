// knitting-machines-families.js — sections 06–12 of Field Notes No. 05, "Needle by Needle"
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
  COL, YARNS, NEEDLE, needleMarkup, registry, REDUCE, cite, f1, txt, dashAttr, ring, fit, inside,
} from './knitting-machines.js';
import { stitchPath, FOOT } from './knitting-machines-howto.js';

const Y = Object.fromEntries(YARNS.map(y => [y.id, y]));
const tri = (x, y, a, c = COL.dim, sz = 4) => `<path d="M${f1(x + sz * Math.cos(a))},${f1(y + sz * Math.sin(a))} L${f1(x + sz * Math.cos(a + 2.5))},${f1(y + sz * Math.sin(a + 2.5))} L${f1(x + sz * Math.cos(a - 2.5))},${f1(y + sz * Math.sin(a - 2.5))} Z" fill="${c}"/>`;
const yarnStroke = (id, w = 2) => `stroke="${Y[id].color}" stroke-width="${w}"${dashAttr(Y[id].dash)}`;

// ------------------------------------------------------------------------------------------------
// BEDS IN SECTION, as the 3D views have them (knitting-machines-yarn.js, BEDS). The lower beds meet at 90 degrees, each 45 from
// level (US 4,905,483; a US customs ruling on V-bed machines). The upper beds (Eva, Dec 10: "I feel like the top beds aren't
// really angled up that way") follow Shima Seiki's four-bed patent, US 4,905,483, FIG. 1: a flattened inverted V, each 5 to 10
// degrees below level (drawn at 8), lying on top of the lower beds, their heads just above the gap. Not an X: crossing them was
// the older German design the patent improves on. Every hook opens upward, away from the gap, and at rest its head is level
// with the bed's edge (Spencer; Stoll's training manual).
//   o = { gx, gy: the middle of the gap, at the lower beds' edges; s; beds: 'v' | 'x'; presser; hi: { fl, bl, fu, bu, lp };
//         out: { fl: how far a needle has come out, ... }; dim: { ... }; label: true; fs }
// ------------------------------------------------------------------------------------------------
const BEDS = { fl: { ang: 45, at: [-10, 0], name: 'front bed', nameX: 'front lower' }, bl: { ang: 45, back: true, at: [10, 0], name: 'back bed', nameX: 'back lower' }, fu: { ang: 8, at: [-15, -13], name: 'front upper', nameX: 'front upper' }, bu: { ang: 8, back: true, at: [15, -13], name: 'back upper', nameX: 'back upper' } }, BED_LEN = 168;
// a bed's own directions: u the way its needles point, n the way their hooks open
const bedAxes = k => { const B = BEDS[k], a = B.ang * Math.PI / 180, q = B.back ? -1 : 1; return { u: [q * Math.cos(a), -Math.sin(a)], n: [-q * Math.sin(a), -Math.cos(a)] }; };
// where a point of a needle is: x on the hook's side of its stem, y down from its head
export function bedWorld(k, o, x, y) { const { u, n } = bedAxes(k), B = BEDS[k], s = o.s; return { x: o.gx + (B.at[0] - y * u[0] + x * n[0]) * s, y: o.gy + (B.at[1] - y * u[1] + x * n[1]) * s }; }
export function bedSection(o) {
  const s = o.s, keys = o.beds === 'x' ? ['fl', 'bl', 'fu', 'bu'] : ['fl', 'bl'], hi = o.hi || {}, dimmed = o.dim || {}, out = o.out || {}, fs = o.fs || 10; let b = '';
  for (const k of keys) {
    const { u, n } = bedAxes(k), upper = k[1] === 'u', stroke = hi[k] ? COL.petrol : COL.lineStrong, p = (x, y) => { const q = bedWorld(k, o, x, y); return `${f1(q.x)},${f1(q.y)}`; }, T = upper ? 13 : 22, off = out[k] || 0;
    // the bed: the needles lie on its top; at the gap it is cut off upright, so the gap stays clear
    let g = `<path d="M${p(3, 0)} L${p(3, BED_LEN)} L${p(-T, BED_LEN)} L${p(-T, upper ? 0 : T)} Z" fill="${COL.raised}" stroke="${stroke}" stroke-width="${hi[k] ? 1.8 : 1}" stroke-linejoin="round"/>`;
    g += `<g transform="matrix(${[n[0] * s, n[1] * s, -u[0] * s, -u[1] * s].map(v => v.toFixed(3)).join(',')},${p(0, -off)})">${needleMarkup({ latch: o.latch ?? 0.92, stroke: hi[k] ? COL.petrol : dimmed[k] ? COL.faint : COL.ink2 })}</g>`;
    b += `<g${dimmed[k] ? ' opacity="0.45"' : ''}>${g}</g>`;
    if (o.label !== false) { const q = bedWorld(k, o, upper ? 14 : -T, upper ? BED_LEN - 34 : BED_LEN - 8); b += txt(q.x, q.y + (upper ? -6 : 14), o.beds === 'x' ? BEDS[k].nameX : BEDS[k].name, { anchor: 'middle', size: fs, fill: hi[k] ? COL.petrol : COL.dim }); }
  }
  if (o.presser) {
    // above the back upper bed (MACH2X specification), its wire reaching down into the gap
    const y = o.gy - 62 * s, x0 = o.gx + 34 * s, x1 = o.gx + 118 * s, c = hi.lp ? COL.petrol : COL.dim;
    b += `<path d="M${f1(x0)},${f1(y)} L${f1(x1)},${f1(y + 12 * s)}" stroke="${c}" stroke-width="${f1(Math.max(2, 7 * s))}" stroke-linecap="round"/><path d="M${f1(x0)},${f1(y)} L${f1(o.gx + 5 * s)},${f1(o.gy - 24 * s)}" stroke="${c}" stroke-width="${f1(Math.max(1, 2.4 * s))}" fill="none"/>`;
    if (o.label !== false) b += txt((x0 + x1) / 2 + 8 * s, y - 9, 'loop presser', { anchor: 'middle', size: fs, fill: hi.lp ? COL.petrol : COL.dim });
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
  const el = root.querySelector('[data-km="jerseys"]'); if (!el) return; const s = 1.1;
  const head = (x, y, a, b) => txt(x, y, a, { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' }) + txt(x, y + 16, b, { anchor: 'middle', size: 10 });
  const wall = (x, y0, y1) => `<rect x="${f1(x - 25)}" y="${y0}" width="50" height="${y1 - y0}" fill="${COL.raised}" opacity="0.5"/><path d="M${f1(x - 25)},${y0} V${y1} M${f1(x + 25)},${y0} V${y1}" stroke="${COL.lineStrong}"/>`;
  const single = (x, y) => head(x, y + 14, 'SINGLE JERSEY', 'cylinder + sinkers') + wall(x, y + 74, y + 270) + cylNeedle(x - 3, y + 54, s) + sinker(x + 5, y + 80, s * 0.8, 1) + txt(x + 42, y + 112, 'sinker', { size: 10 }) + txt(x - 34, y + 190, 'cylinder', { anchor: 'end', size: 10 }) + txt(x - 34, y + 203, 'needle', { anchor: 'end', size: 10 });
  // (the dial: a flat plate above and inside the cylinder, its needle lying flat and pointing out)
  const double = (x, y) => { const c = x + 72; return head(x, y + 14, 'DOUBLE JERSEY', 'cylinder + dial') + wall(c, y + 134, y + 270) + cylNeedle(c - 3, y + 106, s) + `<path d="M${f1(c - 206)},${y + 88} H${f1(c - 30)} V${y + 102} H${f1(c - 206)} Z" fill="${COL.raised}" stroke="${COL.lineStrong}"/>` + dialNeedle(c - 22, y + 88, s, { side: 'r' }) + txt(c - 118, y + 126, 'dial needle, pointing out', { anchor: 'middle', size: 10 }) + txt(c - 34, y + 214, 'cylinder', { size: 10, anchor: 'end' }) + txt(c - 34, y + 227, 'needle', { size: 10, anchor: 'end' }); };
  fit(el.querySelector('svg'), W => W > 560 ? { h: 270, b: single(W * 0.2, 0) + double(W * 0.68, 0) } : { h: 566, b: single(W / 2, 0) + double(W / 2 + 14, 296) });
}

// ------------------------------------------------------------------------------------------------
// §7 · what two beds unlock: five small bed diagrams. Back bed's needles in the top row, front
// bed's in the bottom row, from above; a knit loop is drawn closed round the needle's dot (§04).
// ------------------------------------------------------------------------------------------------
function unlockSvg(kind) {
  const round = kind === 'tube' || kind === 'half', X0 = round ? 40 : 28, P = kind === 'spacer' ? 20 : 22, BY = 30, FY = 84, n = 8, Z = { size: 9.5 };
  let b = '';
  const needles = (y, used) => Array.from({ length: n }, (_, k) => `<circle cx="${X0 + k * P}" cy="${y}" r="3.4" fill="${used(k) ? COL.raised : 'none'}" stroke="${used(k) ? COL.ink2 : COL.faint}" stroke-width="1"${used(k) ? '' : ' stroke-dasharray="1.5 1.5"'}/>`).join('');
  // the needle notation of §04: a knit closes a loop round the needle's dot
  const loopAt = (x, y, up, from) => stitchPath('knit', x, 1, up ? 'F' : 'B', from), low = FY + 8, high = BY - 8;
  const yarn = (d, id) => `<path d="${d}" fill="none" ${yarnStroke(id, 1.8)} stroke-linejoin="round"/>`;
  b += txt(3, BY + 3, 'B', Z) + txt(3, FY + 3, 'F', Z);
  if (kind === 'jersey') {
    b += needles(BY, () => false) + needles(FY, () => true);
    let d = `M${X0 - 14},${FY + 8}`; for (let k = 0; k < n; k++) d += loopAt(X0 + k * P, FY + 8, true);
    b += yarn(d + ` L${X0 + n * P},${FY + 8}`, 'A') + tri(X0 + n * P, FY + 8, 0, COL.ink);
  } else if (kind === 'rib') {
    b += needles(BY, k => k % 2 === 1) + needles(FY, k => k % 2 === 0);
    let d = `M${X0 - 14},${(BY + FY) / 2}`;
    for (let k = 0, from = [X0 - 14, (BY + FY) / 2]; k < n; k++) { const f = k % 2 === 0; d += loopAt(X0 + k * P, 0, f, from); from = [X0 + k * P + FOOT, f ? low : high]; }
    b += yarn(d + ` C${X0 + (n - 1) * P + 16},${high} ${X0 + n * P - 4},${high + 10} ${X0 + n * P},${(BY + FY) / 2}`, 'A');
  } else if (round) {
    const half = kind === 'half';
    const fU = k => !half || k % 2 === 0, bU = k => !half || k % 2 === 1;
    b += needles(BY, bU) + needles(FY, fU);
    let d = `M${X0 - FOOT},${FY + 8}`;
    for (let k = 0; k < n; k++) if (fU(k)) d += loopAt(X0 + k * P, FY + 8, true);
    { const a = X0 + (half ? n - 2 : n - 1) * P + FOOT, z = X0 + (n - 1) * P + FOOT; d += ` L${a},${low} C${z + 26},${low} ${z + 26},${high} ${z},${high}`; }
    for (let k = n - 1; k >= 0; k--) if (bU(k)) d += stitchPath('knit', X0 + k * P, -1, 'B');
    { const a = X0 + (half ? P : 0) - FOOT; d += ` L${a},${high} C${X0 - 31},${high} ${X0 - 31},${low} ${X0 - FOOT},${low}`; }
    b += yarn(d, 'A') + tri(X0 + n * P / 2, FY + 8, 0, COL.ink) + tri(X0 + n * P / 2 - 10, BY - 8, Math.PI, COL.ink);
    if (half) b += `<path d="M${X0 + P},${FY - 6} V${BY + 6}" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="2 2"/>` + txt(X0 + P + 4, (BY + FY) / 2 + 3, 'empty partner', { ...Z, fill: COL.petrol });
  } else if (kind === 'spacer') {
    b += needles(BY, () => true) + needles(FY, () => true);
    let d = `M${X0 - 14},${FY + 8}`; for (let k = 0; k < n; k++) d += loopAt(X0 + k * P, FY + 8, true);
    b += yarn(d, 'A');
    let e = `M${X0 - 14},${BY - 8}`; for (let k = 0; k < n; k++) e += loopAt(X0 + k * P, BY - 8, false);
    b += yarn(e, 'C');
    // the yarn in between tucks on both beds in turn: an open arc round the outside of the needle
    let z = `M${X0 - 9},${FY - 12} C${X0 - 8},${FY + 2} ${X0 - 5},${FY + 5} ${X0},${FY + 5}`; for (let k = 1; k < n; k++) { const x = X0 + k * P, y = k % 2 ? BY - 5 : FY + 5; z += ` C${x - P + 8},${k % 2 ? FY + 5 : BY - 5} ${x - 8},${y} ${x},${y}`; }
    b += yarn(z, 'B');
    for (const [y, t] of [[BY - 4, 'C'], [(BY + FY) / 2 + 3, 'B'], [FY + 11, 'A']]) b += txt(X0 + n * P - 5, y, `yarn ${t}`, { ...Z, fill: COL.ink });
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
  // needles and loops as in the loop maps: each loop taken over lies on the stem below the needle's own
  fit(el.querySelector('svg'), W => {
    let b = ''; const p = W / 4;
    [['1 loop', 'safe'], ['2 loops', 'safe'], ['3 loops', 'can work'], ['4 loops', 'may fail']].forEach(([n, w], i) => {
      const x = (i + 0.5) * p; b += `<path d="M${f1(x)},112 V18 q0,-7 5.5,-7 t5.5,6" fill="none" stroke="#8f9b9e" stroke-width="3.4"/>`;
      for (let k = 0; k <= i; k++) b += `<ellipse cx="${f1(x)}" cy="${38 + k * 16.5}" rx="11" ry="6.4" fill="none" stroke="${k ? '#A98CC8' : '#2fa3a3'}" stroke-width="3"/>`;
      b += txt(x, 134, n, { anchor: 'middle', size: 10.5, fill: COL.ink }) + txt(x, 150, w, { anchor: 'middle', size: 10.5 });
    });
    return { h: 158, b };
  });
}

// ------------------------------------------------------------------------------------------------
// §8 · DIAGRAM F — the four beds in section, with the pairings and the racking groups
// ------------------------------------------------------------------------------------------------
const YARN = '#5ff0dc';                       // yarn on its way to the needles, as in the animations
export const XBED_MODES = {
  beds: { hi: {}, say: 'Drawn as in Shima Seiki&rsquo;s four-bed patent. The lower beds meet at 90&deg;. The two upper beds lie almost flat on top of them, only 5&ndash;10&deg; below horizontal, with their needle heads just above the gap (US 4,905,483, FIG. 1). The yarn carrier hangs from its rail into the gap, and the fabric leaves downward between the lower beds (US 11,713,525; Stoll).' },
  face1: { hi: { fl: 1, bu: 1 }, dim: { bl: 1, fu: 1 }, pair: ['fl', 'bu'], note: ['front layer:', 'front lower + back upper'], say: '<b>One layer of the tube:</b> the front lower bed knits its face loops. The <b>back upper</b> bed, facing it across the gap, takes its back stitches and any loop that has to move. So this layer can be rib on every needle (US 4,905,483).' },
  face2: { hi: { bl: 1, fu: 1 }, dim: { fl: 1, bu: 1 }, pair: ['bl', 'fu'], note: ['back layer:', 'back lower + front upper'], say: '<b>The other layer:</b> the back lower bed with the <b>front upper</b> bed. Each layer of the tube has a pair of its own, which is why each layer gets full gauge (US 4,905,483).' },
  rack: { hi: { bl: 1, bu: 1, lp: 1 }, note: ['the back beds shift sideways together;', 'the front beds stay put'], say: '<b>Racking:</b> the two back beds and the loop presser rack together as one (MACH2X specification). The front beds stay put, except on one model where the two front beds also rack together. In the patent&rsquo;s own design only the lower beds rack (US 4,905,483).' },
};
function mountXbed(root) {
  const el = root.querySelector('[data-km="xbed"]'); if (!el) return;
  const svg = el.querySelector('svg'), out = el.querySelector('[data-km-xbed-out]'), bs = [...el.querySelectorAll('[data-km-xbed]')]; let mode = 'beds';
  const redraw = fit(svg, W => {
    const M = XBED_MODES[mode], small = W < 520, s = small ? 0.82 : 1.4, gx = W / 2, gy = small ? 150 : 176, O = { gx, gy, s, beds: 'x', presser: true, fs: 10 }, rail = gy - (small ? 122 : 146), end = gy + (small ? 176 : 238); let b = '';
    // the carriers' rails above the gap, one carrier down into it; the fabric leaves below
    for (const dx of [-26, 0, 26]) b += `<path d="M${gx + dx - 7},${rail - 6} h14 M${gx + dx},${rail - 6} v12 M${gx + dx - 7},${rail + 6} h14" stroke="${COL.lineStrong}" stroke-width="2"/>`;
    b += `<path d="M${gx - 3},${rail + 6} V${gy - 36} l3,10 l3,-10 V${rail + 6} Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/><path d="M${gx},${rail - 16} V${gy - 24}" stroke="${YARN}" stroke-width="1.6" fill="none"/>`;
    b += txt(gx - 40, rail + 4, 'yarn carrier', { anchor: 'end', size: 10 }) + txt(gx - 40, rail + 17, 'on its rail', { anchor: 'end', size: 10 });
    b += `<rect x="${gx - 3}" y="${gy + 8}" width="6" height="${end - gy - 8}" fill="#1c6464"/>` + [-11, 11].map(d => `<circle cx="${gx + d}" cy="${end + 4}" r="8" fill="${COL.raised}" stroke="${COL.ink2}"/>`).join('') + txt(gx + 28, end - 4, 'fabric, pulled down', { size: 10 }) + txt(gx + 28, end + 9, 'by the rollers', { size: 10 });
    b += bedSection({ ...O, hi: M.hi, dim: M.dim });
    if (M.pair) { const [p, q] = M.pair.map(k => bedWorld(k, O, 6, 4)); b += `<path d="M${f1(p.x)},${f1(p.y)} L${f1(q.x)},${f1(q.y)}" stroke="${COL.petrol}" stroke-width="1.6" stroke-dasharray="3 3"/>`; }
    if (M.note) M.note.forEach((t, i) => { b += txt(W / 2, end + 34 + i * 14, t, { anchor: 'middle', size: 10.5, fill: COL.petrol }); });
    return { h: end + 56, b };
  });
  const draw = m => { mode = m; redraw(); if (out) out.innerHTML = cite(XBED_MODES[m].say); bs.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.kmXbed === m))); registry.xbed = { mode: m }; };
  bs.forEach(x => x.addEventListener('click', () => draw(x.dataset.kmXbed))); draw('beds');
}

// §8 · rule cards, drawn like the loop maps: the upper bed's needles above, the lower bed's below, a ring for every loop
function mountRules(root) {
  const loop = (x, y, tag, c) => tag ? `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="8" ry="7" fill="${c}"/>` + txt(x, y + 3.6, tag, { anchor: 'middle', size: 10.5, weight: 600, fill: 'var(--black)' }) : `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="7" ry="4.6" fill="none" stroke="${c}" stroke-width="2.4"/>`;
  // n needles a bed, the upper one shifted by `rack`; what[k]: the loops on lower needle k; up[k]: on upper needle k
  const beds = (x0, y0, w, n, { rack = 0, low = {}, up = {}, go, tag }) => {
    const p = w / n, X = k => x0 + (k + 0.5) * p, yU = y0 + 26, yL = y0 + 76; let b = `<rect x="${f1(x0 + rack * p)}" y="${y0}" width="${f1(w)}" height="26" fill="#3e4648" opacity="0.42"/><rect x="${f1(x0)}" y="${yL}" width="${f1(w)}" height="26" fill="#3e4648" opacity="0.42"/>`;
    for (let k = 0; k < n; k++) b += `<path d="M${f1(X(k + rack))},${y0 + 2} V${yU + 4} q0,4 3,4 t3,-3" fill="none" stroke="#8f9b9e" stroke-width="2"/><path d="M${f1(X(k))},${yL + 24} V${yL - 4} q0,-4 3,-4 t3,3" fill="none" stroke="#8f9b9e" stroke-width="2"/>`;
    if (go) { const [f, a, t, c] = go, down = f === 'up', ya = down ? yU + 17 : yL - 16, yb = down ? yL - 18 : yU + 20; b += `<path d="M${f1(X(a))},${ya} L${f1(X(t))},${yb}" stroke="${c}" stroke-width="1.8"/>` + tri(X(t), yb + (down ? 1 : -1), down ? Math.PI / 2 : -Math.PI / 2, c, 5); }
    for (const k in low) low[k].forEach(([g, c], i) => { b += loop(X(+k), yL + 6 + i * 15, g, c); }); for (const k in up) up[k].forEach(([g, c]) => { b += loop(X(+k + rack), yU + 6, g, c); });
    return b + (tag ? txt(x0 + w / 2 + rack * p / 2, yL + 42, tag, { anchor: 'middle', size: 10.5, fill: COL.ink }) : '');
  };
  const own = ['', '#2fa3a3'], A = ['A', '#A98CC8'], B = ['B', '#5ff0dc'], C = ['C', '#2fa3a3'];
  const CARD = {
    park: W => ({ h: 126, b: beds(6, 4, W - 12, 5, { low: { 0: [own], 1: [own], 3: [own], 4: [own] }, up: { 2: [A] }, go: ['low', 2, 2, '#A98CC8'], tag: 'A waits above; the needle below is free' }) }),
    next: W => { const w = (W - 12 - 16) / (2 + 1 / 3), g = 16; return { h: 126, b: beds(6, 4, w, 3, { low: { 0: [], 1: [own], 2: [own] }, up: { 0: [A] }, go: ['low', 0, 0, '#A98CC8'], tag: 'one pass: up' }) + beds(6 + w + g, 4, w, 3, { rack: 1, low: { 1: [A, own], 2: [own] }, go: ['up', 1, 1, '#A98CC8'], tag: 'the next: down' }) }; },
    split: W => ({ h: 126, b: beds(6, 4, W - 12, 5, { low: { 0: [own], 1: [own], 2: [B], 3: [own], 4: [own] }, up: { 2: [A] }, go: ['low', 2, 2, '#A98CC8'], tag: 'new loop B stays, old loop A goes up' }) }),
  };
  root.querySelectorAll('[data-km="rules"] [data-rule]').forEach(card => fit(card.querySelector('svg'), CARD[card.dataset.rule]));
}

// ------------------------------------------------------------------------------------------------
// §9 · DIAGRAM E — the three machines in section, same needle, same scale
// ------------------------------------------------------------------------------------------------
function mountThree(root) {
  const el = root.querySelector('[data-km="three"]'); if (!el) return;
  const btn = el.querySelector('[data-km-dial]'), s = 0.7, state = { dial: true }, head = (x, y, t) => txt(x, y, t, { anchor: 'middle', size: 10.5, fill: COL.ink, ls: '0.1em' });
  // circular: a section through the ring, broken in the middle
  const circ = (cx, y) => {
    const top = y + 92, w = 104; let b = head(cx, y + 14, 'CIRCULAR');
    for (const x of [cx - w, cx + w]) b += `<rect x="${f1(x - 10)}" y="${top + 14}" width="20" height="122" fill="${COL.raised}" stroke="${COL.lineStrong}"/>` + (x < cx ? `<g transform="translate(${f1(2 * x)},0) scale(-1,1)">${cylNeedle(x - 3, top - 2, s)}</g>` : cylNeedle(x - 3, top - 2, s));
    b += `<path d="M${f1(cx - w + 12)},${top + 142} H${f1(cx - 14)} l6,-8 l8,16 l6,-8 H${f1(cx + w - 12)}" stroke="${COL.lineStrong}" fill="none"/>` + txt(cx, top + 164, 'cylinder, cut through', { anchor: 'middle', size: 10 }) + txt(cx, top + 177, '(its diameter not to scale)', { anchor: 'middle', size: 10 });
    if (state.dial) b += `<rect x="${f1(cx - w + 16)}" y="${top - 22}" width="${2 * w - 32}" height="12" fill="${COL.raised}" stroke="${COL.lineStrong}"/>` + dialNeedle(cx - w + 12, top - 22, s * 0.6, { side: 'l' }) + dialNeedle(cx + w - 12, top - 22, s * 0.6, { side: 'r' }) + txt(cx, top + 6, 'dial', { anchor: 'middle', size: 10 });
    return b;
  };
  const v = (x, y, d = 92) => head(x, y + 14, 'V-BED (2 BEDS)') + bedSection({ gx: x, gy: y + d, s, beds: 'v' }), four = (x, y) => head(x, y + 14, 'X-BED (4 BEDS)') + bedSection({ gx: x, gy: y + 100, s, beds: 'x', presser: true });
  const redraw = fit(el.querySelector('svg'), W => W > 700 ? { h: 284, b: circ(W * 0.155, 0) + v(W * 0.47, 0) + four(W * 0.815, 0) } : { h: 716, b: circ(W / 2, 0) + v(W / 2, 290, 56) + four(W / 2, 486) });
  const draw = () => { redraw(); if (btn) btn.setAttribute('aria-pressed', String(state.dial)); registry.three = { dial: state.dial }; };
  btn && btn.addEventListener('click', () => { state.dial = !state.dial; draw(); }); draw();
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
    svg.setAttribute('viewBox', '0 0 120 96'); svg.setAttribute('data-mark', '');     // (outlines of things, no yarn)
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
  let G = 12, W = 60;
  const redraw = fit(svg, w => {
    const inch = Math.min(200, w - 110); let b = txt(0, 12, 'ONE INCH OF BED', { size: 10, ls: '0.08em' }) + `<rect x="0.5" y="20" width="${inch}" height="26" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    for (let i = 0; i < G; i++) b += `<path d="M${f1((i + 0.5) * inch / G)},24 V42" stroke="${COL.ink2}" stroke-width="${f1(Math.max(1, 3.4 - G * 0.12))}"/>`;
    b += txt(inch + 10, 37, `${G} needles`, { size: 11, fill: COL.ink }) + txt(0, 70, w > 420 ? 'THE WHOLE BED, TO SCALE (100 IN = FULL WIDTH)' : 'THE WHOLE BED (100 IN = FULL WIDTH)', { size: 10, ls: w > 420 ? '0.08em' : '' });
    return { h: 92, b: b + `<rect x="0.5" y="78" width="${f1((w - 1) * W / 100)}" height="12" fill="${COL.raised}" stroke="${COL.petrol}"/>` };
  });
  const draw = () => {
    G = +g.value; W = +w.value; const B = +bd.value, r = needleCount(G, W, B); redraw();
    if (wOut) wOut.textContent = `${W} in (${Math.round(W * 2.54)} cm)`;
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
// and the glossary itself are left alone. Exported: Field Notes No. 06 (narrow-webbing.js) mounts the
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
  const SKIP = 'a,button,select,label,svg,h1,h2,h3,dt,figcaption,.km-figcap,.km-3d__vt,.km-garment__meta,.km-garment__keys,.km-term,[data-km-gloss],.tx-toc,.km-stagebar,.km-controls,.km-readout,.km-cap,script,style,.km-spec__v,thead,.km-ex__h,.km-card2__h,.km-rulecard__h,[aria-live],.km-card,.km-results' + (extraSkip ? ',' + extraSkip : '');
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
export function mountFamilies(root = document) {
  mountJerseys(root);
  mountUnlock(root);
  mountStack(root);
  mountXbed(root);
  mountRules(root);
  mountThree(root);
  mountExamples(root);
  mountCalc(root);
  mountGlossary(root);
  return registry;
}
export const _test2 = { needleCount, REDUCE, NEEDLE };
