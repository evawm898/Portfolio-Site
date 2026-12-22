// narrow-webbing-band.js — the elastic-band sections of Field Notes No. 06, "Pick by Pick"
// (/narrow-webbing.html §07–§10): single against double weft on a band, where each yarn goes, the
// pick grid (density) and what tension does (relief, taper). Mounted by narrow-webbing.js.
//
// Everything here is a HYPOTHETICAL GENERIC ELASTIC BAND. The relationships come from development
// experience with narrow-woven elastic bands and are marked "typical" on the page; the numbers in
// the drawings are illustrative and say so. No sample, maker or product is named or pointed at.
//
// THE DOUBLE-WEFT MODEL DRAWN HERE (boundSlice). Single weft: whatever yarns are used, every pick
// lies in ONE plane when the band is relaxed; the warp interlaces up and down around that plane;
// one weft needle. Double weft (the bound double layer, mode 2 of section 6b): reconstructed from a
// vendor cross-section (Eva, Dec 13; the DW2 block below is the one owner). One ordinary shed opens
// each cycle and BOTH blades of the forked needle go into it together, laying one doubled pick (the
// two blades' yarns side by side). The sheds take turns, a face shed then a back shed, so both yarns
// go into both layers and face picks alternate with back picks along the band. Six ends make the
// repeat. Two planes do not mean twice the thickness; it is drawn not to scale.
// COLOUR (the page's key, DESIGN.md rule 6): warp petrol (outlined; in the double-weft slice the face
// ends solid, the back ends dashed, the binding ends dotted; elastic warp dashed 4 1.5); weft 1 = the
// upper blade's yarn, plum solid, filled dots; weft 2 = the lower blade's yarn, indigo dashed, hollow
// dots (a colour names the BLADE, not the layer); highlights ink. Every warp system is also labelled.
import { COL, f1, clamp, lerp, ease, seg, txt, makePlayer, bindPlay, registry } from './knitting-machines.js';
import { WARP, WEFT, HI, dot, smooth } from './narrow-webbing-engine.js';

const $ = (el, s) => el.querySelector(s);
const $$ = (el, s) => [...el.querySelectorAll(s)];
const setPressed = (btns, on) => btns.forEach(b => b.setAttribute('aria-pressed', String(on(b))));
const warpPath = (pts, o = {}) => `<path d="${smooth(pts)}" fill="none" stroke="${o.c || WARP}" stroke-width="${o.w || 1.7}" stroke-linecap="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.op != null ? ` stroke-opacity="${o.op}"` : ''}${o.data ? ' ' + o.data : ''}/>`;
const S = 7;   // the two legs of one hairpin, side by side in one shed
const pm = (a, m) => ((a % m) + m) % m;

// ------------------------------------------------------------------------------------------------
// DW2 — the bound double layer (mode 2 of section 6b, the double weft of section 07), reconstructed
// from a vendor cross-section (Eva, Dec 13: "the diagram is the reality"). The cross-section shows
// face and back picks alternating along the band, each in its own shed: no face pick and back pick can
// share a shed (a back end lies over one face pick and under the back picks either side). The loom
// video shows one forked needle, both blades threaded, both inserting every cycle. Both hold if each
// cycle opens ONE ordinary two-level shed with both blades in the same opening (no end between them),
// laying one doubled pick, and the sheds take turns: a face shed, then a back shed.
// Six ends make one repeat of four picks, in three pairs (each pair the same path, half a repeat apart):
//  A · face ends: weave the face picks one over, one under; always over the back picks.
//  B · back ends: always under the back picks; up over every other face pick, right through both layers.
//  C · binding ends: over two picks, under the next two: right through both layers.
// How many strands one pick holds (two hairpins, four strands, as drawn) is our reading: unconfirmed.
// ------------------------------------------------------------------------------------------------
export const DW2_PICK = k => (pm(k, 2) === 0 ? 'F' : 'B');            // cycle 0 opens a face shed
const dw2R = k => pm(k + 1, 4);                                        // the cross-section's repeat starts on a back pick
export const DW2_ENDS = [                                              // over the pick (1) or under it (0), repeat order back, face, back, face
  { id: 'A1', kind: 'A', over: [1, 1, 1, 0] }, { id: 'B1', kind: 'B', over: [0, 0, 0, 1] }, { id: 'C1', kind: 'C', over: [1, 1, 0, 0] },
  { id: 'A2', kind: 'A', over: [1, 0, 1, 1] }, { id: 'B2', kind: 'B', over: [0, 1, 0, 0] }, { id: 'C2', kind: 'C', over: [0, 0, 1, 1] },
];
export const dw2Over = (e, k) => e.over[dw2R(k)] === 1;
export const DW2_KINDS = {
  A: { name: 'face end', names: 'face ends', dash: '', w: 1.7, info: 'weaves the face picks, over one and under the next, and always lies over the back picks.' },
  B: { name: 'back end', names: 'back ends', dash: '5 2.5', w: 1.5, info: 'always lies under the back picks, and rises over every other face pick, right through both layers.' },
  C: { name: 'binding end', names: 'binding ends', dash: '1.4 2.2', w: 2.0, info: 'goes over two picks and under the next two: right through both layers, tying them into one band.' },
};
// the end at warp position i (the repeat across the width)
export const dw2EndAt = i => DW2_ENDS[pm(i, 6)];
// a doubled pick in a slice: the upper blade's hairpin (plum, two legs) over the lower blade's (indigo)
const DW2_DZ = 2.7, DW2_R = 2.5;
function dw2Slice(o) {
  const X0 = o.X0 ?? 40, X1 = o.X1 ?? 480, z0 = o.z0 ?? 100, d = o.d, g = o.gap ?? 9, n = o.n ?? Infinity, k0 = o.k0 ?? 0;   // k0: the cycle the first pick drawn belongs to
  const nIns = Math.floor((X1 - X0 - S) / d) + 1;
  const loop = o.loop || null;
  const inLoop = x => loop && x > loop.xa && x < loop.xb;
  const lift = x => (inLoop(x) ? -loop.H * Math.sin(Math.PI * (x - loop.xa) / (loop.xb - loop.xa)) : 0);
  const row = k => (DW2_PICK(k0 + k) === 'F' ? z0 - g : z0 + g);
  const xc = k => X0 + k * d + S / 2;
  const zc = k => row(k) + (DW2_PICK(k0 + k) === 'F' ? lift(xc(k)) : 0);
  let b = '', faceN = 0, backN = 0, binds = 0;
  // the six ends of one repeat, drawn together as a construction cross-section draws them: each end runs
  // on its own over-level (above the face picks) or under-level (below the back picks), stepping between
  // picks, nested so none hides another (innermost B2, outermost A1, as in the source). In a woven loop
  // the face ends stay with the lifted face picks and the back and binding ends with the base.
  const NEST = { B2: 0, A2: 1, C2: 2, C1: 3, B1: 4, A1: 5 }, step = o.endStep ?? 5.5, clr = DW2_DZ + DW2_R + 4;
  DW2_ENDS.forEach(e => {
    const K = DW2_KINDS[e.kind], jn = NEST[e.id], top = z0 - g - clr - jn * step, bot = z0 + g + clr + jn * step;
    const at = [];
    for (let k = 0; k < nIns; k++) {
      const x = xc(k); if (x > X1) break;
      const F = DW2_PICK(k0 + k) === 'F', ov = dw2Over(e, k0 + k);
      if (loop && inLoop(x)) {
        if (e.kind === 'A' && !F) continue;
        if (e.kind !== 'A' && F) continue;
        if (e.kind === 'A') at.push([x, zc(k) + (ov ? -(clr + jn * 1.5) : clr + jn * 1.5)]);
        else at.push([x, ov ? z0 + g - clr - jn * 1.5 : bot]);
        continue;
      }
      at.push([x, ov ? top : bot]);
    }
    const dx = (jn - 2.5) * 1.6, pts = [[X0 - 12, at[0][1]]];
    if (o.idLabels !== false) b += txt(X0 - 15, at[0][1] + 2.6, e.id, { size: 7, anchor: 'end', fill: COL.ink2 });
    for (let q = 0; q < at.length; q++) {
      if (q > 0 && at[q][1] !== at[q - 1][1]) { const xm = (at[q - 1][0] + at[q][0]) / 2 + dx; pts.push([xm, at[q - 1][1]], [xm, at[q][1]]); }
      pts.push(at[q]);
    }
    pts.push([X1 + 18, at[at.length - 1][1]]);
    const d2 = 'M' + pts.map(p2 => `${f1(p2[0])},${f1(p2[1])}`).join(' L');
    b += `<path d="${d2}" fill="none" stroke="${WARP}" stroke-width="${K.w}" stroke-linejoin="round" stroke-linecap="round"${K.dash ? ` stroke-dasharray="${K.dash}"` : ''} data-warp="${e.id}" data-kind="${e.kind}"/>`;
  });
  // the picks, in insertion order: each a doubled pick, two hairpins, face and back in turn
  for (let k = 0; k < nIns; k++) {
    const x = X0 + k * d; if (x + S > X1 || k >= n) continue;
    const F = DW2_PICK(k0 + k) === 'F', z = zc(k), pl = F ? 'F' : 'B';
    for (const xx of [x, x + S]) {
      b += dot(xx, z - DW2_DZ, 1, { r: DW2_R, data: `data-plane="${pl}" data-pick="${k0 + k}"` });
      b += dot(xx, z + DW2_DZ, 2, { r: DW2_R, data: `data-plane="${pl}" data-pick="${k0 + k}"` });
    }
    if (F) faceN++; else backN++;
    // a pick where a binding end crosses from one side of the cloth to the other
    if (k > 0 && DW2_ENDS.some(e => e.kind === 'C' && dw2Over(e, k0 + k) !== dw2Over(e, k0 + k - 1))) binds++;
  }
  return { svg: b, faceN, backN, binds, nIns };
}

// ------------------------------------------------------------------------------------------------
// boundSlice: a side slice along the warp. o: { mode 'sw' | 'dw', n (insertions shown), d (the spacing
// of one insertion's pick along the band), X0, X1, z0, gap (dw: half the face/back separation),
// loop { xa, xb, H } (dw only) }. Double weft draws the six ends of the DW2 repeat together.
// Returns { svg, faceN, backN, binds }.
// ------------------------------------------------------------------------------------------------
export function boundSlice(o) {
  if (o.mode === 'dw') return dw2Slice(o);
  const X0 = o.X0 ?? 40, X1 = o.X1 ?? 480, z0 = o.z0 ?? 100, d = o.d, r = 3.4, A = r + 2.4;
  const nIns = Math.floor((X1 - X0 - S) / d) + 1;
  let b = '', faceN = 0;
  // warp ends: the cut end (solid) and the end beside it (dashed, behind)
  for (const behind of [1, 0]) {
    const pts = [[X0 - 22, z0]];
    for (let i = 0; i < nIns; i++) {
      const x = X0 + i * d + S / 2, ph = (i + behind) % 2 === 0 ? -1 : 1;
      if (x > X1) break;
      pts.push([x - d / 2 + 0.01, z0]);
      pts.push([x, z0 + ph * A]);
    }
    pts.push([X1 + 18, z0]);
    b += warpPath(pts, { w: behind ? 1.1 : 1.7, op: behind ? 0.5 : null, dash: behind ? '3 2.5' : '', data: `data-warp="S${behind ? '-behind' : ''}"` });
  }
  // the picks, as hairpin pairs, in insertion order
  for (let i = 0; i < nIns; i++) {
    const x = X0 + i * d;
    if (x + S > X1 || (o.n != null && i >= o.n)) continue;
    for (const xx of [x, x + S]) b += dot(xx, z0, 1, { r, data: 'data-plane="S"' });
    faceN++;
  }
  return { svg: b, faceN, backN: 0, binds: 0, nIns };
}

// ------------------------------------------------------------------------------------------------
// §07 · ANIMATION 4 — one plane or two. Insertions appear in order; single weft fills one plane;
// double weft (the DW2 model) lays one doubled pick per insertion, face and back in turn. Density, the
// face from above, two qualitative gauges, and a woven loop (double weft only: the face layer leaves
// the strap while the back layer keeps weaving the base).
// ------------------------------------------------------------------------------------------------
const DENS = [null, 34, 29, 25, 21, 17];          // insertion spacing in one plane, by density level 1–5
export const planeTraits = (mode, lv) => {
  const dw = mode === 'dw';
  const stretch = clamp((1.05 - 0.13 * (lv - 1)) * (dw ? 0.76 : 1), 0.12, 1);
  const crisp = clamp(0.25 + 0.11 * (lv - 1) + (dw ? 0.32 : 0), 0.1, 1);
  return { stretch, crisp, fuzz: clamp(1 - crisp * 1.25) };
};
function gauge(x, y, w, k, label, lo, hi) {
  return txt(x, y - 6, label, { size: 9, fill: COL.ink2 })
    + `<rect x="${x}" y="${y}" width="${w}" height="7" rx="2" fill="none" stroke="${COL.lineStrong}"/>`
    + `<rect x="${x}" y="${y}" width="${f1(w * k)}" height="7" rx="2" fill="${COL.ink2}" data-gauge="${label}" data-k="${k.toFixed(3)}"/>`
    + txt(x, y + 18, lo, { size: 8.5 }) + txt(x + w, y + 18, hi, { size: 8.5, anchor: 'end' });
}
function mountPlanes(root) {
  const el = $(root, '[data-nw="planes"]'); if (!el) return;
  const slice = $(el, 'svg.nw-planes__slice'), face = $(el, 'svg.nw-planes__face');
  const modeBtns = $$(el, '[data-nw-plane]'), dens = $(el, '[data-nw-pdens]'), loopBtn = $(el, '[data-nw-loop]');
  const out = $(el, '[data-nw-planes-out]'), scrub = $(el, '[data-nw-scrub]');
  let mode = 'sw', loop = false;
  slice.setAttribute('viewBox', '0 0 520 200'); face.setAttribute('viewBox', '0 0 240 206');
  const render = t => {
    const lv = +dens.value, d = DENS[lv], dw = mode === 'dw';
    const X0 = dw ? 86 : 60, X1 = 500, perPlane = Math.floor((X1 - X0 - S) / d) + 1, total = perPlane;
    const n = Math.min(total, Math.floor(ease(clamp(t * 1.15)) * (total + 0.999)));
    const lp = dw && loop ? { xa: X0 + 3 * d, xb: X0 + 3 * d + 5.5 * d, H: 40 } : null;
    const r = boundSlice({ mode, n, d, X0, X1, z0: 118, gap: 16, loop: lp, idLabels: false });
    let b = r.svg;
    // weft needles seen end-on, left of the cloth
    const needles = dw ? [[118 - 5, 0], [118 + 5, 1]] : [[118, 0]];
    for (const [z, k] of needles) b += `<rect x="14" y="${f1(z - 2.4)}" width="18" height="4.8" rx="1.6" fill="${COL.ink2}" data-part="needle-${k + 1}"/>`;
    // (double weft: the two blades are one forked needle, joined behind the shed, both in one opening)
    if (dw) b += `<path d="M14,${f1(118 - 5)} H8 V${f1(118 + 5)} H14" fill="none" stroke="${COL.ink2}" stroke-width="2.4" data-part="fork"/>`;
    if (dw) ['forked needle:', 'both blades', 'in one shed'].forEach((t2, q) => { b += txt(4, needles[0][0] - 34 + q * 9.5, t2, { size: 8, fill: COL.ink2 }); });
    else b += txt(10, needles[0][0] - 10, 'weft needle', { size: 9, fill: COL.ink2 });
    // labels: the planes and the warp systems
    const lab = (x, y, s, a = 'start', f = COL.dim) => txt(x, y, s, { size: 9, anchor: a, fill: f });
    if (dw) {
      b += lab(60, 184, 'face and back picks in turn &middot; each doubled: plum upper blade, indigo lower', 'start', COL.ink2) + lab(60, 196, 'face ends solid &middot; back ends dashed &middot; binding ends dotted (all petrol)', 'start', COL.ink2);
    } else {
      b += lab(X1, 118 - 26, 'every pick in ONE plane', 'end') + lab(X0, 196, 'the warp interlaces up and down around that one plane', 'start', COL.ink2);
    }
    if (lp) b += lab((lp.xa + lp.xb) / 2, 118 - 16 - lp.H - 14, 'woven loop: the face picks and face ends leave the strap', 'middle', COL.ink2);
    b += lab(X0, 18, `&larr; first insertion`, 'start') + lab(X1, 18, `${n} of ${total} insertions`, 'end', COL.ink2);
    slice.innerHTML = b;
    // the face from above (warp along x, picks across), and the two gauges
    const tr = planeTraits(mode, lv);
    let fb = '';
    const fx0 = 14, fx1 = 226, fy0 = 14, fy1 = 104, step = (dw ? d * 0.5 : d) * 0.62;
    for (let y = fy0 + 6; y < fy1; y += 13) fb += `<rect x="${fx0}" y="${f1(y - 3.5)}" width="${fx1 - fx0}" height="7" fill="${COL.bg}" stroke="${WARP}" stroke-width="0.9"/>`;
    let pk = 0;
    for (let x = fx0 + 5; x < fx1 - 2; x += step, pk++) {
      fb += `<path d="M${f1(x)},${fy0} V${fy1}" stroke="${WEFT[1].color}" stroke-width="2.2" data-face-pick/>`;
      for (let y = fy0 + 6; y < fy1; y += 13) if ((Math.round((x - fx0) / step) + Math.round(y / 13)) % 2 === 0) fb += `<rect x="${f1(x - 3)}" y="${f1(y - 3.5)}" width="6" height="7" fill="${COL.bg}" stroke="${WARP}" stroke-width="0.9"/>`;
      // fuzz: short curls along a loosely packed pick (a seeded pattern, so it holds still)
      const nf = Math.round(tr.fuzz * 3);
      for (let j = 0; j < nf; j++) { const yy = fy0 + 8 + ((pk * 37 + j * 23) % 80), s2 = (pk + j) % 2 ? 1 : -1; fb += `<path d="M${f1(x)},${yy} q${f1(4 * s2)},-3 ${f1(6 * s2)},1" fill="none" stroke="${WEFT[1].color}" stroke-width="0.9" opacity="0.8" data-fuzz/>`; }
    }
    fb += gauge(fx0, 130, fx1 - fx0, tr.stretch, 'stretch', 'less', 'more');
    fb += gauge(fx0, 178, fx1 - fx0, tr.crisp, 'surface definition', 'fuzzy', 'crisp');
    face.innerHTML = fb;
    const dTxt = ['', 'low', 'low', 'medium', 'high', 'high'][lv];
    let s;
    if (!dw) s = `<b>Single weft, ${dTxt} density.</b> One needle, one plane of picks. The weft is less densely packed, so the surface comes out a little fuzzy and less refined, but the band stretches more than a double-weft one would.`;
    else s = `<b>Double weft, ${dTxt} density.</b> One forked needle, two blades, both in one shed: every insertion lays one doubled pick, the two blades' yarns side by side, and the sheds take turns, face then back. Two planes of doubled picks pack more weft into each centimetre: a crisper, more defined surface and somewhat less stretch. The back and binding ends, which pass right through both layers, make the two layers one band.`;
    if (loop && !dw) s += `<br><b>Woven loop: not with single weft.</b> All the picks are in one plane, so there is no second weave to keep the strap going while a loop leaves it.`;
    else if (loop) s += `<br><b>Woven loop:</b> the face picks and the face ends leave the strap and come back; the back picks, with the back and binding ends, keep weaving the base. This is why loops need double weft: the loop is its own independent weave.`;
    out.innerHTML = s + `<br><span class="km-dim">Illustrative: the drawing is not to scale and the gauges carry no numbers.</span>`;
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    registry.planesState = { mode, lv, n, total, faceN: r.faceN, backN: r.backN, binds: r.binds, loop, loopDrawn: !!lp, ...tr };
    registry.planes3d && registry.planes3d({ mode, n, d, loop });   // the 3D band draws this same state
  };
  const p = makePlayer('planes', el, { duration: 9, render, still: 1 });
  bindPlay($(el, '[data-nw-play]'), p);
  scrub && scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  modeBtns.forEach(b2 => b2.addEventListener('click', () => { mode = b2.dataset.nwPlane; setPressed(modeBtns, x => x.dataset.nwPlane === mode); p.redraw(); }));
  dens.addEventListener('input', () => p.redraw());
  loopBtn.addEventListener('click', () => { loop = !loop; loopBtn.setAttribute('aria-pressed', String(loop)); p.redraw(); });
  p.redraw();
}

// ------------------------------------------------------------------------------------------------
// §08 · DIAGRAM E — where each yarn goes: a cut ACROSS the band, looking down the warp. Each warp
// system is a shape and a label; the weft (plum) threads across. A fixed needle capacity: adding a
// loop system takes its ends from the ground.
// ------------------------------------------------------------------------------------------------
export const YARN_SYSTEMS = {
  ground: { name: 'Ground warp', ends: 240, txt: 'The base weave every other system is tied into. When a new feature needs ends, they usually come out of the ground.' },
  face: { name: 'Face (raised) warp', ends: 140, txt: 'Floats on the face to make the raised cells of a basket or the ribs of a twill. It has a minimum count: a finer yarn frays against the reed in production (<span class="nw-typ">typical</span>).' },
  recessed: { name: 'Recessed warp (covered elastic)', ends: 120, txt: 'An elastic core wrapped in nylon, sitting low in the recessed cells. It is woven stretched and pulls the band short when it comes off the loom. How much elastic sits under a cell decides how big the cell can be: change the cell and the elastic has to change too (<span class="nw-typ">typical</span>).' },
  figure: { name: 'Figure yarn (raised pills)', ends: 60, txt: 'A heavier yarn the jacquard lifts over a pill shape. A heavier figure yarn stands the pill up higher, but it thickens the whole band too. A thicker yarn makes the band thicker; it does not make a basket cell deeper (<span class="nw-typ">typical</span>).' },
  border: { name: 'Border elastic', ends: 24, txt: 'Covered elastic at both edges, locking them. A ragged edge is usually straightened with more border ends and machine calibration (<span class="nw-typ">typical</span>).' },
  weft: { name: 'Weft', ends: 0, txt: 'One yarn, crossing between every set of warp: its density and its tension are the programmer&rsquo;s two main settings (sections 09 and 10). More filaments in any yarn make a softer hand, but more fuzz and less abrasion resistance (<span class="nw-typ">typical</span>).' },
};
export const YARN_CAPACITY = 600, LOOP_ENDS = 90;
export const allocate = loops => {
  const a = Object.fromEntries(Object.entries(YARN_SYSTEMS).filter(([k]) => k !== 'weft').map(([k, v]) => [k, v.ends]));
  if (loops) { a.loop = LOOP_ENDS; const over = Object.values(a).reduce((s, v) => s + v, 0) - (YARN_CAPACITY - 16); if (over > 0) a.ground -= over; }
  return a;
};
function mountYarns(root) {
  const el = $(root, '[data-nw="yarns"]'); if (!el) return;
  const svg = $(el, 'svg.nw-yarns__svg'), cap = $(el, 'svg.nw-yarns__cap'), out = $(el, '[data-nw-yarns-out]');
  const btns = $$(el, '[data-nw-sys]'), loopBtn = $(el, '[data-nw-addloops]');
  svg.setAttribute('viewBox', '0 0 560 190'); cap.setAttribute('viewBox', '0 0 560 64');
  let sel = 'ground', loops = false;
  const draw = () => {
    const al = allocate(loops), on = k => sel === k, opK = k => (on(k) ? 1 : 0.32);
    const sw = k => (on(k) ? 2 : 1.1), stroke = k => (on(k) ? HI : WARP);
    let b = '';
    const zc = 104, X0 = 70, X1 = 490;
    // cells across the body: raised (face warp up) and recessed (covered elastic down)
    const cells = [];
    for (let x = X0; x < X1; x += 60) cells.push({ x, raised: ((x - X0) / 60) % 2 === 0 });
    const pill = { a: 250, b: 370 };
    // ground warp: two rows, alternating, across the body (fewer when loops take their ends)
    const gStep = loops ? 14 : 9;
    for (let x = X0 + 4, k = 0; x < X1; x += gStep, k++) b += `<circle cx="${f1(x)}" cy="${zc + (k % 2 ? 5 : -5)}" r="2.6" fill="${COL.bg}" stroke="${stroke('ground')}" stroke-width="${sw('ground')}" opacity="${opK('ground')}" data-sys-end="ground"/>`;
    for (const c of cells) {
      for (let x = c.x + 10; x < c.x + 56; x += 12) {
        if (c.raised) b += `<circle cx="${x}" cy="${zc - 17}" r="3.6" fill="${COL.bg}" stroke="${stroke('face')}" stroke-width="${sw('face')}" opacity="${opK('face')}" data-sys-end="face"/>`;
        else b += `<circle cx="${x}" cy="${zc + 15}" r="4.2" fill="${COL.bg}" stroke="${stroke('recessed')}" stroke-width="${sw('recessed')}" stroke-dasharray="4 1.5" opacity="${opK('recessed')}" data-sys-end="recessed"/><circle cx="${x}" cy="${zc + 15}" r="1.6" fill="${on('recessed') ? HI : WARP}" opacity="${opK('recessed')}"/>`;
      }
    }
    // figure yarn: lifted over the pill
    for (let x = pill.a + 8; x < pill.b; x += 16) b += `<circle cx="${x}" cy="${zc - 40}" r="5.4" fill="${COL.bg}" stroke="${stroke('figure')}" stroke-width="${on('figure') ? 2.4 : 1.6}" opacity="${opK('figure')}" data-sys-end="figure"/>`;
    b += `<path d="M${pill.a},${zc - 26} Q${(pill.a + pill.b) / 2},${zc - 70} ${pill.b},${zc - 26}" fill="none" stroke="${COL.line}" stroke-dasharray="2 3"/>`;
    // border elastic at both edges
    for (const x0 of [24, X1 + 6]) for (let k = 0; k < 4; k++) { const x = x0 + 8 + k * 11; b += `<circle cx="${x}" cy="${zc}" r="4.2" fill="${COL.bg}" stroke="${stroke('border')}" stroke-width="${sw('border')}" stroke-dasharray="4 1.5" opacity="${opK('border')}" data-sys-end="border"/><circle cx="${x}" cy="${zc}" r="1.6" fill="${on('border') ? HI : WARP}" opacity="${opK('border')}"/>`; }
    // loop system: its own ends, standing proud of the face in a zone
    if (loops) for (let x = 100; x < 220; x += 12) b += `<rect x="${x - 3.5}" y="${zc - 46}" width="7" height="7" fill="${COL.bg}" stroke="${on('loop') ? HI : WARP}" stroke-width="1.3" stroke-dasharray="2 1.5" data-sys-end="loop"/>`;
    // the weft, threading across: over the recessed cells, under the raised, under the figure yarn
    const wpts = [[16, zc]];
    for (const c of cells) wpts.push([c.x + 30, zc + (c.raised ? -8 : 6)]);
    wpts.push([544, zc]);
    b += `<path d="${smooth(wpts)}" fill="none" stroke="${WEFT[1].color}" stroke-width="${on('weft') ? 3.2 : 2.2}" opacity="${on('weft') ? 1 : 0.55}" data-sys-end="weft"/>`;
    // labels
    const lab = (x, y, s, a = 'middle') => txt(x, y, s, { size: 9, anchor: a });
    b += lab(52, zc + 30, 'border', 'middle') + lab(X1 + 30, zc + 30, 'border', 'middle');
    b += lab((pill.a + pill.b) / 2, zc - 74, 'figure yarn over a pill') + lab(X0 + 30, zc - 30, 'face warp (raised cell)');
    b += lab(X0 + 90, zc + 40, 'covered elastic (recessed cell)') + lab(X1 - 40, zc + 52, 'ground warp: two rows');
    if (loops) b += lab(160, zc - 54, 'loop ends');
    b += txt(8, 14, 'cut across the band, looking down the warp &middot; illustrative', { size: 9, fill: COL.ink2 });
    svg.innerHTML = b;
    // the capacity bar
    const total = Object.values(al).reduce((s, v) => s + v, 0);
    let cb = '', x = 20; const W = 520, k = W / YARN_CAPACITY;
    for (const [key, v] of Object.entries(al)) {
      const w = v * k;
      cb += `<rect x="${f1(x)}" y="12" width="${f1(w - 1)}" height="16" fill="${key === sel ? COL.ink2 : COL.raised}" stroke="${COL.lineStrong}" data-cap="${key}"/>`;
      if (w > 34) cb += txt(x + w / 2, 24, `${key === 'loop' ? 'loop' : key} ${v}`, { size: 8.5, anchor: 'middle', fill: key === sel ? COL.bg : COL.dim });
      x += w;
    }
    cb += `<path d="M${20 + W},6 V34" stroke="${COL.ink}" stroke-width="1.4"/>` + txt(20 + W, 48, `needle capacity ${YARN_CAPACITY}`, { size: 9, anchor: 'end', fill: COL.ink2 }) + txt(20, 48, `${total} ends in use`, { size: 9 });
    cap.innerHTML = cb;
    const sys = sel === 'loop' ? { name: 'Loop system', txt: 'A woven loop needs its own ends (and, as section 07 shows, double weft).' } : YARN_SYSTEMS[sel];
    let s = `<b>${sys.name}.</b> ${sys.txt}`;
    if (loops) s += `<br><b>Adding a ${LOOP_ENDS}-end loop system:</b> the machine&rsquo;s needle capacity is fixed, so the ground drops from ${YARN_SYSTEMS.ground.ends} to ${al.ground} ends. A thinner ground changes stretch, recovery and hand, so the band has to be retested (<span class="nw-typ">typical</span>).`;
    out.innerHTML = s;
    registry.yarnsState = { sel, loops, ground: al.ground, total, capacity: YARN_CAPACITY };
  };
  btns.forEach(b2 => b2.addEventListener('click', () => { sel = b2.dataset.nwSys; setPressed(btns, x => x.dataset.nwSys === sel); draw(); }));
  loopBtn.addEventListener('click', () => { loops = !loops; loopBtn.setAttribute('aria-pressed', String(loops)); if (!loops && sel === 'loop') sel = 'ground'; setPressed(btns, x => x.dataset.nwSys === sel); draw(); });
  draw();
}

// ------------------------------------------------------------------------------------------------
// §09 · DIAGRAM F — the pick grid, from above. A basket cell is ends-per-cell wide and
// picks-per-cell long; the pick density turns picks into millimetres. A pill drawn over the band
// can only be woven in whole cells, so its edge steps on that grid. Two zones can be programmed
// at two densities.
// ------------------------------------------------------------------------------------------------
export const ENDS_PER_MM = 3.0;                    // face ends per mm across the band: illustrative
export const cellSize = (ppcm, k) => ({ len: 10 * k / ppcm, wid: k / ENDS_PER_MM });   // mm along, mm across
export const densityWords = ppcm => ppcm >= 30 ? { stretch: 'less stretch', thick: 'thinner (more compressed)', face: 'crisper' }
  : ppcm >= 18 ? { stretch: 'moderate stretch', thick: 'medium', face: 'even' } : { stretch: 'more stretch', thick: 'fuller', face: 'looser, can look patchy' };
function mountGrid(root) {
  const el = $(root, '[data-nw="grid"]'); if (!el) return;
  const svg = $(el, 'svg.nw-grid__svg'), out = $(el, '[data-nw-grid-out]');
  const pp = $(el, '[data-nw-gppcm]'), ang = $(el, '[data-nw-gangle]'), kBtns = $$(el, '[data-nw-gk]'), zBtn = $(el, '[data-nw-zones]');
  const ppOut = $(el, '[data-nw-gppcm-out]'), angOut = $(el, '[data-nw-gangle-out]');
  svg.setAttribute('viewBox', '0 0 540 250');
  let k = 3, zones = false;
  const PX = 10, X0 = 30, X1 = 510, Y0 = 34, BW = 16;   // 10 px per mm; the band 16 mm wide
  const draw = () => {
    const ppcm = +pp.value, a = +ang.value * Math.PI / 180;
    ppOut.textContent = `${ppcm} picks/cm`; angOut.textContent = `${ang.value}°`;
    const zs = zones ? [{ x0: X0, x1: (X0 + X1) / 2, ppcm }, { x0: (X0 + X1) / 2, x1: X1, ppcm: Math.max(8, Math.round(ppcm * 0.6)) }] : [{ x0: X0, x1: X1, ppcm }];
    // the pill: a stadium 18 x 6 mm centred on the band, at the chosen angle
    const cx = (X0 + X1) / 2, cy = Y0 + BW * PX / 2, hl = 9 * PX, hw = 3 * PX, ca = Math.cos(a), sa = Math.sin(a);
    const inPill = (x, y) => { const dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca; const uu = Math.max(0, Math.abs(u) - (hl - hw)); return uu * uu + v * v <= hw * hw; };
    let b = '', figure = 0, cellsN = 0;
    const cw = cellSize(1, k).wid * PX;
    for (const z of zs) {
      const cl = cellSize(z.ppcm, k).len * PX;
      for (let x = z.x0, i = 0; x < z.x1 - 0.5; x += cl, i++) for (let y = Y0, j = 0; y < Y0 + BW * PX - 0.5; y += cw, j++) {
        const w = Math.min(cl, z.x1 - x), h = Math.min(cw, Y0 + BW * PX - y), raised = (i + j) % 2 === 0;
        const fig = inPill(x + w / 2, y + h / 2);
        cellsN++; if (fig) figure++;
        b += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${fig ? COL.ink2 : raised ? COL.bg : COL.deep}" stroke="${WARP}" stroke-width="0.6" stroke-opacity="${raised ? 0.9 : 0.4}"${fig ? ' data-figure-cell' : ''}/>`;
      }
      if (zones) b += txt((z.x0 + z.x1) / 2, Y0 - 10, `${z.ppcm} picks/cm`, { size: 9, anchor: 'middle', fill: COL.ink2 });
    }
    if (zones) b += `<path d="M${(X0 + X1) / 2},${Y0 - 4} V${Y0 + BW * PX + 4}" stroke="${COL.ink}" stroke-width="1.4" stroke-dasharray="4 3"/>`;
    // the drawn pill, over the woven one
    const pts = []; for (let t = 0; t <= 64; t++) { const th = t / 64 * 2 * Math.PI; const ux = Math.cos(th) >= 0 ? hl - hw : -(hl - hw); const u = ux + hw * Math.cos(th), v = hw * Math.sin(th); pts.push([cx + u * ca - v * sa, cy + u * sa + v * ca]); }
    b += `<path d="M${pts.map(q => f1(q[0]) + ',' + f1(q[1])).join(' L')}Z" fill="none" stroke="${COL.ink}" stroke-width="1.4" stroke-dasharray="3 2.5" data-drawn-pill/>`;
    b += `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${BW * PX}" fill="none" stroke="${WARP}" stroke-width="1.4"/>`;
    b += txt(X0, Y0 + BW * PX + 18, 'warp &rarr; (along the band)', { size: 9 }) + txt(X1, Y0 + BW * PX + 18, 'dashed: the pill as drawn &middot; solid cells: as woven', { size: 9, anchor: 'end', fill: COL.ink2 });
    b += txt(X0, 16, `basket ${k} &times; ${k}: ${k} ends wide, ${k} picks long &middot; illustrative scale, 10 px = 1 mm`, { size: 9, fill: COL.ink2 });
    svg.innerHTML = b;
    const c0 = cellSize(ppcm, k), w0 = densityWords(ppcm);
    let s = `<b>One cell: ${c0.len.toFixed(2)} mm along &times; ${c0.wid.toFixed(2)} mm across.</b> The ends set the width, the pick density sets the length: more picks per cm, shorter cells, and more cells (repeats) in the same length. `;
    s += `The pill can only be woven in whole cells, so its edge steps every ${c0.len.toFixed(2)} mm along and ${c0.wid.toFixed(2)} mm across; ${+ang.value > 0 && +ang.value < 90 ? 'at an angle those steps show as a staircase on the edge and corners' : 'square to the band the steps line up with its sides'}.`;
    s += `<br><b>At ${ppcm} picks/cm:</b> ${w0.stretch}, ${w0.thick}, surface ${w0.face} (<span class="nw-typ">typical</span>).`;
    if (zones) { const w1 = densityWords(zs[1].ppcm), c1 = cellSize(zs[1].ppcm, k); s += `<br><b>Two zones:</b> the right half is programmed at ${zs[1].ppcm} picks/cm: cells ${c1.len.toFixed(2)} mm long, ${w1.stretch}. Density can be set zone by zone in the program, so one band can stretch more in one place than another.`; }
    if (k !== 3) s += `<br><b>Why not just change the cell?</b> The cell size is tied to how much elastic sits under it; a ${k} &times; ${k} cell needs the elastic changed with it (<span class="nw-typ">typical</span>).`;
    s += `<br><span class="km-dim">Weighing a measured length of one zone (g/m) is a good check on how compact it is; it is not a reading of tension.</span>`;
    out.innerHTML = s;
    registry.gridState = { ppcm, k, zones, cellLen: c0.len, cellWid: c0.wid, figure, cellsN, angle: +ang.value };
  };
  pp.addEventListener('input', draw); ang.addEventListener('input', draw);
  kBtns.forEach(b2 => b2.addEventListener('click', () => { k = +b2.dataset.nwGk; setPressed(kBtns, x => +x.dataset.nwGk === k); draw(); }));
  zBtn.addEventListener('click', () => { zones = !zones; zBtn.setAttribute('aria-pressed', String(zones)); draw(); });
  draw();
}

// ------------------------------------------------------------------------------------------------
// §10 · ANIMATION 6 — tension makes the relief. A side slice through one pill: the elastic warp is
// woven stretched; off the loom it pulls the band shorter, and the figure yarn, which does not
// shorten, has to stand up. Weft tension and pick density decide how far.
// ------------------------------------------------------------------------------------------------
export function reliefModel(wt, dn) {
  const c = 0.12 + 0.22 * wt;                                 // how much the elastic shortens the band
  const room = 1 - 0.85 * clamp((dn - 0.62) / 0.38);         // packed picks leave the pill no room
  return { c, room, stretch: clamp(1 - 0.75 * dn), patchy: dn < 0.3 };
}
function mountRelief(root) {
  const el = $(root, '[data-nw="relief"]'); if (!el) return;
  const svg = $(el, 'svg.nw-relief__svg'), out = $(el, '[data-nw-relief-out]');
  const wt = $(el, '[data-nw-rwt]'), dn = $(el, '[data-nw-rdn]'), scrub = $(el, '[data-nw-scrub]');
  svg.setAttribute('viewBox', '0 0 540 210');
  const render = t => {
    const m = reliefModel(+wt.value / 100, +dn.value / 100);
    const k = ease(seg(t, 0.15, 0.75));                        // 0 on the loom, 1 relaxed
    const cx = 270, sc = 1 - m.c * k, X = x => cx + (x - cx) * sc, zb = 156;
    const Lf = 200, sp = Lf * sc, h = Math.min(62, 0.48 * Math.sqrt(Math.max(0, Lf * Lf - sp * sp)) * m.room);
    let b = '';
    // ground picks and ground warp along the base (picks closer as the band shortens)
    const gap = lerp(30, 12, +dn.value / 100), xs = [];
    for (let x = 30; x <= 510; x += gap) xs.push(X(x));
    const gp = [[X(18), zb]];
    xs.forEach((x, i) => gp.push([x, zb + (i % 2 ? 5 : -5)]));
    gp.push([X(522), zb]);
    b += `<path d="${smooth(gp)}" fill="none" stroke="${WARP}" stroke-width="1.6" data-warp="ground"/>`;
    xs.forEach((x, i) => { if (m.patchy && i % 3 === 2) return; b += dot(x, zb, 1, { r: 3.2 }); });
    // elastic warp: dashed, under everything, straight; shortens with the band
    b += `<path d="M${f1(X(18))},${zb + 12} H${f1(X(522))}" stroke="${WARP}" stroke-width="2" stroke-dasharray="4 1.5" data-warp="elastic"/>`;
    // the figure yarn over the pill: same length, so it arches as its ends come closer
    const xa = cx - sp / 2, xb = cx + sp / 2, fp = [];
    for (let i = 0; i <= 24; i++) { const u = i / 24; fp.push([lerp(xa, xb, u), zb - 10 - h * Math.sin(Math.PI * u)]); }
    b += `<path d="${smooth(fp)}" fill="none" stroke="${WARP}" stroke-width="3.6" data-warp="figure"/><path d="${smooth(fp)}" fill="none" stroke="${COL.bg}" stroke-width="1.4"/>`;
    // the band's length, on the loom and now
    b += `<path d="M${f1(X(30))},${zb + 30} H${f1(X(510))}" stroke="${COL.ink2}" stroke-width="1"/><path d="M${f1(X(30))},${zb + 25} v10 M${f1(X(510))},${zb + 25} v10" stroke="${COL.ink2}"/>`;
    b += txt(cx, zb + 46, k < 0.05 ? 'on the loom: elastic held stretched' : `off the loom: ${Math.round(m.c * k * 100)}% shorter`, { size: 9, anchor: 'middle', fill: COL.ink2 });
    b += txt(xa - 6, zb - 18, 'figure yarn', { size: 9, anchor: 'end' }) + txt(X(30), zb + 22, 'elastic warp (dashed)', { size: 9 });
    b += `<path d="M${cx + 70},${zb - 10} V${f1(zb - 10 - h)}" stroke="${COL.ink}" stroke-width="1" data-pill-h="${h.toFixed(1)}"/>` + txt(cx + 76, zb - 10 - h / 2 + 3, `pill height ${h < 4 ? 'flat' : ''}`, { size: 9, fill: COL.ink2 });
    svg.innerHTML = b;
    let s;
    if (m.room < 0.5) s = `<b>Packed too tight.</b> With this many picks per cm the band has lost most of its stretch, and the figure yarn has no room to stand up: the pill stays low.`;
    else if (m.patchy) s = `<b>Loose.</b> Plenty of stretch, but with this few picks per cm the basket comes out loose and patchy, and the cells lose their shape.`;
    else s = `<b>The relief comes from tension.</b> The elastic is woven stretched; off the loom it pulls the band shorter, and the figure yarn, which does not shorten, has to stand up into a pill. Same weave program, more weft tension: the band pulls shorter and the pill stands taller.`;
    s += ` <span class="km-dim">Weft tension ${wt.value}, pick density ${dn.value} (slider units). Illustrative, drawn to show the direction, not the amount (<span class="nw-typ">typical</span>).</span>`;
    out.innerHTML = s;
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    registry.reliefState = { k, h, c: m.c, room: m.room, patchy: m.patchy };
  };
  const p = makePlayer('relief', el, { duration: 6, render, still: 1 });
  bindPlay($(el, '[data-nw-play]'), p);
  scrub && scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  wt.addEventListener('input', () => p.redraw()); dn.addEventListener('input', () => p.redraw());
  p.redraw();
}

// ------------------------------------------------------------------------------------------------
// §10 · DIAGRAM G — a taper, from above: the band narrows by moving the needles in and changing the
// weft tension. Abrupt (1–2 mm) or spread out; a big narrowing deforms the texture and ruffles the
// edges; a taper under a pill pulls the pill out of shape, so the taper finishes first.
// ------------------------------------------------------------------------------------------------
export const RUFFLE_SHARE = 1 / 7;                 // past about a seventh of the width (typical)
function mountTaper(root) {
  const el = $(root, '[data-nw="taper"]'); if (!el) return;
  const svg = $(el, 'svg.nw-taper__svg'), out = $(el, '[data-nw-taper-out]');
  const tw = $(el, '[data-nw-tw]'), tl = $(el, '[data-nw-tl]'), bBtn = $(el, '[data-nw-tbefore]');
  const twOut = $(el, '[data-nw-tw-out]'), tlOut = $(el, '[data-nw-tl-out]');
  svg.setAttribute('viewBox', '0 0 540 190');
  let before = true;
  const PX = 7, W0 = 16, X0 = 20, X1 = 520, yc = 92;
  const draw = () => {
    const red = +tw.value / 2, len = +tl.value;          // mm narrower in total; mm the narrowing takes
    twOut.textContent = `${red.toFixed(1)} mm`; tlOut.textContent = `${len} mm`;
    const xs = 150, xe = Math.min(X1 - 10, xs + len * PX);
    const wAt = x => W0 - red * ease(seg(x, xs, xe));
    const ruffle = red / W0 > RUFFLE_SHARE + 1e-9, amp = ruffle ? 2 + 10 * (red / W0 - RUFFLE_SHARE) / 0.15 : 0;
    const edge = sgn => { const p = []; for (let x = X0; x <= X1; x += 3) { const w = wAt(x) * PX / 2; const rf = x > xe ? amp * Math.sin(x / 7) : x > xs ? amp * seg(x, xs, xe) * Math.sin(x / 7) : 0; p.push([x, yc + sgn * (w + rf)]); } return p; };
    const top = edge(-1), bot = edge(1);
    let b = `<path d="M${top.map(q => f1(q[0]) + ',' + f1(q[1])).join(' L')} L${bot.slice().reverse().map(q => f1(q[0]) + ',' + f1(q[1])).join(' L')}Z" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.5" data-band${ruffle ? ' data-ruffle' : ''}/>`;
    // the taper zone
    b += `<rect x="${xs}" y="16" width="${f1(xe - xs)}" height="152" fill="${COL.raised}" opacity="0.5"/>` + txt((xs + xe) / 2, 14, 'taper', { size: 9, anchor: 'middle', fill: COL.ink2 });
    // pills: placed after the taper if it finishes first, otherwise at a fixed pitch
    const pitch = 70, starts = before ? xe + 18 : 60;
    let distorted = 0, nP = 0;
    for (let x = starts; x + 40 < X1; x += pitch) {
      nP++;
      const inT = x + 40 > xs && x < xe, w = wAt(x + 20) / W0, slope = (wAt(x + 30) - wAt(x + 10)) / 20;
      const skew = inT ? clamp(-slope * 60, -30, 30) : 0, sy = inT ? w * (1 - 0.25 * (1 - w) * 4) : w;
      if (inT) distorted++;
      b += `<g transform="translate(${f1(x + 20)},${yc}) skewX(${f1(skew)}) scale(1,${f1(sy)})"><rect x="-20" y="-11" width="40" height="22" rx="11" fill="${COL.ink2}" opacity="${inT ? 0.55 : 0.9}"${inT ? ' data-pill-distorted' : ' data-pill'}/></g>`;
    }
    b += txt(X0, 178, `start ${W0} mm wide &rarr; ${(W0 - red).toFixed(1)} mm &middot; illustrative`, { size: 9, fill: COL.ink2 });
    svg.innerHTML = b;
    let s = `<b>Narrower by ${red.toFixed(1)} mm over ${len} mm.</b> The machine narrows the band by moving the needles in (a range of about 0&ndash;2 mm) and changing the weft tension (<span class="nw-typ">typical</span>). `;
    s += len <= 2 ? 'That is about as abrupt as a taper gets: the closest thing to a step is 1&ndash;2 mm long. ' : len >= 40 ? 'Spread this far, a taper can be extremely gradual; it can run the whole length of the band. ' : '';
    if (ruffle) s += `<br><b>Too much.</b> Past about a seventh of the width the texture deforms and the edges ruffle (<span class="nw-typ">typical</span>).`;
    if (distorted) s += `<br><b>${distorted} pill${distorted > 1 ? 's' : ''} in the taper.</b> The tension change that makes the taper pulls a pill out of shape, so the taper is finished before the first pill. (A program could in principle pre-distort the pill to compensate; that has to be proven on the band.)`;
    else s += `<br>The taper finishes before the first pill, so the pills keep their shape.`;
    out.innerHTML = s;
    registry.taperState = { red, len, ruffle, distorted, pills: nP, before };
  };
  tw.addEventListener('input', draw); tl.addEventListener('input', draw);
  bBtn.addEventListener('click', () => { before = !before; bBtn.setAttribute('aria-pressed', String(before)); draw(); });
  draw();
}

// ------------------------------------------------------------------------------------------------
// §06 · Animation 2, mode 2 — bound double layer, front view: face ends (○), back ends (□) and
// binding ends (◇), each at the top or the bottom of ONE two-level shed; the two blades of the one
// forked needle go into that one opening together, every cycle.
// ------------------------------------------------------------------------------------------------
export function boundFront(st, L, o = {}) {
  // reading (b): ONE ordinary two-level shed per cycle, both blades of the forked needle in the same
  // opening, no end between them; the shed is a face shed or a back shed, in turn (the DW2 block)
  const Z0 = o.Z0 ?? 70, H = o.H ?? 30, X = i => L.x0 + i * L.P, gB = 6;
  const kind = DW2_PICK(st.g) === 'F' ? 'face' : 'back';
  let b = '';
  for (const [z, s2] of [[Z0 - H, 'top'], [Z0 + H, 'bottom']]) b += `<path d="M${L.x0 - 24},${z} H${L.xLast + 14}" stroke="${COL.line}" stroke-dasharray="2 4"/>` + txt(L.xLast + 18, z + 3, s2, { size: 9 });
  b += txt(4, Z0 - H - 14, `this cycle: a ${kind} shed, both blades in one opening`, { size: 9, fill: COL.ink2 }) + `<g data-shed="${kind}"></g>`;
  // the two blades of ONE forked needle, both in the one opening, every cycle
  const xe = st.caught ? L.xR : Math.min(st.tip.x, L.xR);
  for (const lev of [0, 1]) {
    const zc = Z0 + (lev === 0 ? -gB : gB), w = WEFT[lev === 0 ? 1 : 2];
    if (st.hairpin && st.legs2 < L.F - 1 && xe > L.xl) b += `<path d="M${L.xl},${f1(zc + 2)} H${f1(xe)}" stroke="${w.color}" stroke-width="2.6"${w.dash ? ` stroke-dasharray="${w.dash}"` : ''} data-weft-line="${w.id}"/>`;
    b += `<path d="M2,${f1(zc - 2)} H${f1(st.xt)}" stroke="${COL.ink2}" stroke-width="3.4" stroke-linecap="round" data-part="needle-${lev + 1}"/>`;
    b += txt(4, zc + (lev === 0 ? -7 : 13), lev === 0 ? 'upper blade · weft 1' : 'lower blade · weft 2', { size: 9, fill: COL.ink2 });
  }
  // the bridge that joins the two blades, behind the shed
  b += `<path d="M2,${f1(Z0 - gB - 2)} V${f1(Z0 + gB - 2)}" stroke="${COL.ink2}" stroke-width="3" data-part="fork"/>`;
  for (let i = 0; i < L.N; i++) {
    const e = dw2EndAt(i), z = Z0 + (dw2Over(e, st.g) ? -H : H) * st.o, x = X(i);
    const dsh = e.kind === 'C' ? ' stroke-dasharray="2 1.2"' : '', a = ` fill="${COL.bg}" stroke="${WARP}" stroke-width="1.3"${dsh} data-end="${e.kind}" data-end-id="${e.id}"`;
    if (e.kind === 'A') b += `<circle cx="${x}" cy="${f1(z)}" r="3.6"${a}/>`;
    else if (e.kind === 'B') b += `<rect x="${x - 3.3}" y="${f1(z - 3.3)}" width="6.6" height="6.6"${a}/>`;
    else b += `<path d="M${x},${f1(z - 4.4)} l4.4,4.4 l-4.4,4.4 l-4.4,-4.4Z"${a}/>`;
  }
  return b;
}

export function mountBand(root) {
  mountPlanes(root);
  mountYarns(root);
  mountGrid(root);
  mountRelief(root);
  mountTaper(root);
}
