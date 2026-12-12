// narrow-webbing-band.js — the elastic-band sections of Field Notes No. 11, "Pick by Pick"
// (/narrow-webbing.html §07–§10): single against double weft on a band, where each yarn goes, the
// pick grid (density) and what tension does (relief, taper). Mounted by narrow-webbing.js.
//
// Everything here is a HYPOTHETICAL GENERIC ELASTIC BAND. The relationships come from development
// experience with narrow-woven elastic bands and are marked "typical" on the page; the numbers in
// the drawings are illustrative and say so. No sample, maker or product is named or pointed at.
//
// THE DOUBLE-WEFT MODEL DRAWN HERE (boundSlice). Single weft: whatever yarns are used, every pick
// lies in ONE plane when the band is relaxed; the warp interlaces up and down around that plane;
// one weft needle. Double weft (two levels, bound): face picks and back picks lie at two heights;
// a face warp weaves the face picks, a back warp the back picks, and a binding warp crosses between
// them to lock the two layers into one band; ONE forked weft needle (two blades, joined behind the
// shed) lays a face pick and a back pick together on every insertion, through a three-level shed, so the
// face and back picks stand one over the other. Two planes do not mean twice the thickness; it is drawn
// not to scale.
//
// COLOUR (the page's key, DESIGN.md rule 6): warp petrol (outlined; the binding warp dashed 6 3,
// elastic warp dashed 4 1.5); face weft = weft 1, plum solid, filled dots; back weft = weft 2,
// indigo dashed, hollow dots; highlights ink. Every warp system is also labelled in words.
import { COL, f1, clamp, lerp, ease, seg, txt, makePlayer, bindPlay, registry } from './knitting-machines.js';
import { WARP, WEFT, HI, dot, smooth } from './narrow-webbing-engine.js';

const $ = (el, s) => el.querySelector(s);
const $$ = (el, s) => [...el.querySelectorAll(s)];
const setPressed = (btns, on) => btns.forEach(b => b.setAttribute('aria-pressed', String(on(b))));
const warpPath = (pts, o = {}) => `<path d="${smooth(pts)}" fill="none" stroke="${o.c || WARP}" stroke-width="${o.w || 1.7}" stroke-linecap="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.op != null ? ` stroke-opacity="${o.op}"` : ''}${o.data ? ' ' + o.data : ''}/>`;
const S = 7;   // the two legs of one hairpin, side by side in one shed

// ------------------------------------------------------------------------------------------------
// boundSlice: a side slice along one warp end. o: { mode 'sw' | 'dw', n (insertions shown), d (insertion
// spacing in ONE plane), X0, X1, z0, gap (half the face/back separation), loop { a, b, H } (dw only) }
// Returns { svg, faceN, backN, binds }.
// ------------------------------------------------------------------------------------------------
export function boundSlice(o) {
  const X0 = o.X0 ?? 40, X1 = o.X1 ?? 480, z0 = o.z0 ?? 100, d = o.d, r = 3.4, A = r + 2.4;
  const dw = o.mode === 'dw', g = dw ? (o.gap ?? 9) : 0;
  const nIns = Math.floor((X1 - X0 - S) / d) + 1;
  const loop = dw && o.loop ? o.loop : null;
  const lift = x => (loop && x > loop.xa && x < loop.xb ? -loop.H * Math.sin(Math.PI * (x - loop.xa) / (loop.xb - loop.xa)) : 0);
  let b = '', faceN = 0, backN = 0, binds = 0;
  const planes = dw ? [{ k: 'F', z: z0 - g, off: 0, wid: 1 }, { k: 'B', z: z0 + g, off: 0, wid: 2 }] : [{ k: 'S', z: z0, off: 0, wid: 1 }];
  const shown = (pl, i) => (o.n == null ? true : i < o.n);   // one insertion lays a face AND a back pick
  // warp ends: per plane, the cut end (solid) and the end beside it (dashed, behind)
  for (const pl of planes) {
    const isF = pl.k !== 'B';
    for (const behind of dw ? [0] : [1, 0]) {   // double weft: the end behind is left out, it only clutters
      const pts = [[X0 - 22, pl.z]];
      for (let i = 0; i < nIns; i++) {
        const x = X0 + pl.off + i * d + S / 2, ph = (i + behind) % 2 === 0 ? -1 : 1;
        if (x > X1) break;
        const lz = isF ? lift(x) : 0;
        pts.push([x - d / 2 + 0.01, pl.z + (isF ? lift(x - d / 2) : 0)]);
        pts.push([x, pl.z + lz + ph * A]);
      }
      pts.push([X1 + 18, pl.z]);
      b += warpPath(pts, { w: behind ? 1.1 : 1.7, op: behind ? 0.5 : null, dash: behind ? '3 2.5' : '', data: `data-warp="${pl.k}${behind ? '-behind' : ''}"` });
    }
  }
  // binding warp (dw): over a face pick, down between the layers, under a back pick, back up
  if (dw) {
    const pts = [[X0 - 22, z0]];
    for (let i = 0; i < nIns; i++) {
      const xf = X0 + i * d + S / 2, xb = xf;
      if (xf > X1) break;
      const inLoop = loop && xf > loop.xa - d && xf < loop.xb + d;
      if (i % 4 === 0 && !inLoop) { pts.push([xf, z0 - g - A]); binds++; }
      else if (i % 4 === 2 && !inLoop) pts.push([xb, z0 + g + A]);
      else pts.push([xf, z0 + (inLoop ? g * 0.4 : 0)]);
    }
    pts.push([X1 + 18, z0]);
    b += warpPath(pts, { w: 2.4, dash: '6 3', data: 'data-warp="bind"' });
  }
  // the picks, as hairpin pairs, in insertion order
  for (const pl of planes) for (let i = 0; i < nIns; i++) {
    const x = X0 + pl.off + i * d;
    if (x + S > X1 || !shown(pl, i)) continue;
    const z = pl.z + (pl.k !== 'B' ? lift(x + S / 2) : 0);
    for (const xx of [x, x + S]) b += dot(xx, z, pl.wid, { r, data: `data-plane="${pl.k}"` });
    if (pl.k === 'B') backN++; else faceN++;
  }
  return { svg: b, faceN, backN, binds, nIns };
}

// ------------------------------------------------------------------------------------------------
// §07 · ANIMATION 4 — one plane or two. Insertions appear in order; single weft fills one plane,
// double weft lays a face pick and a back pick together, one over the other. Density, the face from above, two qualitative gauges, and a
// woven loop (double weft only: one weft makes the loop, the other keeps weaving the strap).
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
    const X0 = 60, X1 = 500, perPlane = Math.floor((X1 - X0 - S) / d) + 1, total = perPlane;
    const n = Math.min(total, Math.floor(ease(clamp(t * 1.15)) * (total + 0.999)));
    const lp = dw && loop ? { xa: X0 + 3 * d, xb: X0 + 3 * d + 5.5 * d, H: 40 } : null;
    const r = boundSlice({ mode, n, d, X0, X1, z0: 118, gap: 16, loop: lp });
    let b = r.svg;
    // weft needles seen end-on, left of the cloth; the active one is ink
    const needles = dw ? [[118 - 16, 0], [118 + 16, 1]] : [[118, 0]];
    for (const [z, k] of needles) b += `<rect x="14" y="${f1(z - 2.4)}" width="18" height="4.8" rx="1.6" fill="${COL.ink2}" data-part="needle-${k + 1}"/>`;
    // (double weft: the two blades are one forked needle, joined behind the shed)
    if (dw) b += `<path d="M14,${f1(118 - 16)} H8 V${f1(118 + 16)} H14" fill="none" stroke="${COL.ink2}" stroke-width="2.4" data-part="fork"/>`;
    b += txt(10, needles[0][0] - 10, dw ? 'one forked needle, two blades' : 'weft needle', { size: 9, fill: COL.ink2 });
    // labels: the planes and the warp systems
    const lab = (x, y, s, a = 'start', f = COL.dim) => txt(x, y, s, { size: 9, anchor: a, fill: f });
    if (dw) {
      b += lab(X1, 118 - 16 - 16, 'face picks (weft 1) &middot; face warp', 'end') + lab(X1, 118 + 16 + 24, 'back picks (weft 2) &middot; back warp', 'end');
      b += lab(X0, 196, 'binding warp (dashed) crosses between the layers and locks them', 'start', COL.ink2);
    } else {
      b += lab(X1, 118 - 26, 'every pick in ONE plane', 'end') + lab(X0, 196, 'the warp interlaces up and down around that one plane', 'start', COL.ink2);
    }
    if (lp) b += lab((lp.xa + lp.xb) / 2, 118 - 16 - lp.H - 14, 'woven loop: face weft + face warp leave the strap', 'middle', COL.ink2);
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
    else s = `<b>Double weft, ${dTxt} density.</b> One forked needle, two blades: every insertion lays a face pick and a back pick together, one over the other. Two planes of picks pack more weft into each centimetre: a crisper, more defined surface and somewhat less stretch. The binding warp is what makes the two layers one band.`;
    if (loop && !dw) s += `<br><b>Woven loop: not with single weft.</b> All the picks are in one plane, so there is no second weave to keep the strap going while a loop leaves it.`;
    else if (loop) s += `<br><b>Woven loop:</b> one weft and the face warp leave the strap and come back; the other weft keeps weaving the base. This is why loops need double weft: the loop is its own independent weave.`;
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
// §06 · Animation 2, mode 2 — bound double layer, front view: face ends (○) between top and middle,
// back ends (□) between middle and bottom, binding ends (◇) crossing top ↔ bottom; the two blades of
// the one forked needle insert together, every cycle: a three-level shed.
// ------------------------------------------------------------------------------------------------
export function boundFront(st, L, o = {}) {
  const Z0 = o.Z0 ?? 70, H = o.H ?? 30, X = i => L.x0 + i * L.P;
  let b = '';
  for (const [z, s2] of [[Z0 - H, 'top'], [Z0, 'middle'], [Z0 + H, 'bottom']]) b += `<path d="M${L.x0 - 24},${z} H${L.xLast + 14}" stroke="${COL.line}" stroke-dasharray="2 4"/>` + txt(L.xLast + 18, z + 3, s2, { size: 9 });
  // the two blades of ONE forked needle: both go in every cycle, one in each half of the three-level shed
  const xe = st.caught ? L.xR : Math.min(st.tip.x, L.xR);
  for (const lev of [0, 1]) {
    const zc = Z0 + (lev === 0 ? -H / 2 : H / 2), w = WEFT[lev === 0 ? 1 : 2];
    if (st.hairpin && st.legs2 < L.F - 1 && xe > L.xl) b += `<path d="M${L.xl},${f1(zc + 2)} H${f1(xe)}" stroke="${w.color}" stroke-width="2.6"${w.dash ? ` stroke-dasharray="${w.dash}"` : ''} data-weft-line="${w.id}"/>`;
    b += `<path d="M2,${f1(zc - 2)} H${f1(st.xt)}" stroke="${COL.ink2}" stroke-width="3.4" stroke-linecap="round" data-part="needle-${lev + 1}"/>`;
    b += txt(4, zc - 7, lev === 0 ? 'upper blade · face' : 'lower blade · back', { size: 9, fill: COL.ink2 });
  }
  // the bridge that joins the two blades, behind the shed
  b += `<path d="M2,${f1(Z0 - H / 2 - 2)} V${f1(Z0 + H / 2 - 2)}" stroke="${COL.ink2}" stroke-width="3" data-part="fork"/>`;
  const bz = (((st.n % 4) + 4) % 4);   // the binding warp: over the face pick, middle, under the back pick, middle
  for (let i = 0; i < L.N; i++) {
    const bind = i % 4 === 1, up = st.up(i, st.g) ? -1 : 1;
    if (bind) {
      const z = Z0 + (bz === 0 ? -H : bz === 2 ? H : 0) * st.o * 0.95;
      b += `<path d="M${X(i)},${f1(z - 4.4)} l4.4,4.4 l-4.4,4.4 l-4.4,-4.4Z" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.3" stroke-dasharray="2 1.2" data-end="b"/>`;
    } else {
      // face ends: top or middle; back ends: middle or bottom (both open every cycle)
      const zf = Z0 - H / 2 + up * (H / 2) * st.o, zb = Z0 + H / 2 + up * (H / 2) * st.o;
      b += `<circle cx="${X(i)}" cy="${f1(zf)}" r="3.6" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.3" data-end="u"/>`;
      b += `<rect x="${X(i) - 3.3}" y="${f1(zb - 3.3)}" width="6.6" height="6.6" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.3" data-end="l"/>`;
    }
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
