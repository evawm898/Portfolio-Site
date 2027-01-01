// knitting-machines-3d.js — the 3D drawings of Field Notes No. 05, "Needle by Needle".
// Loaded on demand by knitting-machines-animations.js (dynamic import), so the page's text and its 2D
// drawings never wait for three.js; if WebGL is not available knitting-machines-soft.js draws the same scenes.
//
// These drawings were tuned by hand with Eva from Dec 6 to 13. Fix them in place; do not replace them.
//
// ONE RENDERER. Every 3D view on the page draws through ONE shared WebGLRenderer on an offscreen
// canvas and copies its pixels into the view's own 2D canvas, so the page holds a single WebGL
// context however many views it has. A view only renders when its player draws it, and a player
// only draws while its figure is on screen (makePlayer, knitting-machines.js).
//
// ONE NEEDLE. needleParts() builds the latch needle once, as a flat stamped part: one side
// profile (shank, neck, an open J hook, the butt) extruded to the needle's thickness, a latch
// blade with its spoon on a rivet, and the transfer spring. Every needle on every bed is that one
// geometry, placed by its bed's frame.
//
// ONE MODEL. waleAt() says, for one needle and one action (knit / tuck / miss / transfer) at a
// moment of its cycle, how far the needle is out of its trick, where its old loop sits and what
// angle the latch is at. The latch is never animated on its own: its angle comes from the loop
// pushing it (contact), so it opens and shuts because the yarn moves it, as on the machine.
//
// COLOUR (Eva, Dec 5). Passive yarn, everything already knit, is petrol. The active yarn, the
// one the carrier is laying now, is a lighter, vibrant teal. They also differ in lightness and
// every view names them with labels, so colour is never the only cue. Needles are light steel
// on the page's dark ground, as in the reference drawings Eva chose.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, lerp, ease, seg } from './knitting-machines.js';
import { STAGES, WW, weftWarpAt, bindOffAt, stripeYarn } from './knitting-machines-animations.js';
import { NN, LEAD, RUN, TUBES, JOIN, follows, yokeSpan } from './knitting-machines-sweater.js';

export const PAL = {
  passive: '#2fa3a3',        // petrol: yarn already knit
  active: '#5ff0dc',         // vibrant light teal: the yarn being laid now
  steel: '#cfd5d6', latch: '#8f9b9e', bed: '#3e4648', bedTop: '#566062', carrier: '#b9c0c1',
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const S45 = Math.SQRT1_2;
const D2R = Math.PI / 180;

// ------------------------------------------------------------------------------------------------
// DIMENSIONS (mm). 5 gauge: a needle every 5.08 mm. The needle's own frame: a along it (the hook
// end at a = 0, the hook's centre), b across it (b = 0 its top edge, flush with the trick walls;
// the hook rises above). The bed frame: u along the trick (u = 0 the knock-over edge, the verge),
// n out of the bed face. A needle pushed out by e has its hook centre at u = UV + e.
// ------------------------------------------------------------------------------------------------
export const P = 5.08;
export const RY = 0.5;                        // yarn radius
const N = {
  T: 1.0, H: 2.0,                             // thickness across the bed; depth of the shank
  RI: 1.0, RO: 1.5, HB: 1.0, TH: 0.66,        // hook: inner and outer radius, centre height, thickness
  TIP: 140 * D2R,                             // where the hook's point ends
  PIV: { a: -7.2, b: -0.5 },                  // the latch rivet
  SPOON: { a: -1.15, b: 1.2 },                // the spoon's centre, latch shut on the hook's point
  SPRING: -19.5,                              // the transfer spring (spread), along the needle
  BUTT: [-44, -40], BUTT_H: 3.2, TAIL: -56,
};
N.LATCH_L = Math.hypot(N.SPOON.a - N.PIV.a, N.SPOON.b - N.PIV.b);
N.A_CLOSED = Math.atan2(N.SPOON.b - N.PIV.b, N.SPOON.a - N.PIV.a);
N.A_OPEN = Math.PI - 0.17;                    // lying back along the stem, spoon raised
const UV = 0.6;                               // where the take-down holds a loop, just past the verge
const HOOKY = 0.55;                           // a yarn's centre resting in the hook (interior bottom b = 0)
const TIP = { u: UV + Math.cos(N.TIP) * 1.3, n: N.HB + Math.sin(N.TIP) * 1.3 };
const PIV = { u: UV + N.PIV.a, n: N.PIV.b };
const HOOK_FRONT = N.RO;
const SPOON_END = PIV.u + N.LATCH_L * Math.cos(N.A_OPEN) - 0.5;
export const E = {
  CLEAR: UV - SPOON_END + 0.9,                // the old loop ends 0.9 mm below the open spoon
  TUCK: UV - PIV.u + 2.6,                     // the old loop stays under the latch
  LATCH: UV - PIV.u,                          // the old loop at the rivet
  KNOCK: -(HOOK_FRONT + RY + 0.2),            // the hook's front just below the held loop
  XFER: 17 + 4.53 - UV,                       // transfer height: the spring has carried the loop up the gap
  BACK_XFER: 5.64,                            // the receiving back needle's reach into the spread loop
  BACK_IDLE: -2.4,                            // a back needle with nothing to do: its hook below the verge, out of the gap
};
const SPRING_FRONT = -17;                     // the spring's front end: a rising loop stops here and rides it
const XFER_U = 4.53;                          // where the spread loop waits, along the front trick
const LAID_BACK = 6.5;                        // the carrier lays yarn this far behind a raised hook: a needle takes it on its way down (F4)
const EYE_U = UV + E.CLEAR - LAID_BACK + 0.4, CARRIER_N = 6;   // where the carrier's eyelet hangs, in the front bed's frame: over the middle of the gap (F3)
const W0 = 1.0;                               // the fabric's plane, just inside the gap
// the back bed sits a little to the side of the front one, so a needle raised on either bed passes beside
// the other bed's needles rather than through them (the beds meet at a right angle: a raised needle crosses
// the far verge just where the other bed's hooks rest), and a receiving hook enters a spread loop beside the
// delivering needle's stem and spring, not through them (Eva, Dec 7: "the needles clip into each other from
// the front and back beds")
export const BACK_DX = 1.4;
// a loop spread on the transfer spring opens toward the receiving hook's side (dx: from the delivering
// needle to the receiving one), wide enough that the hook enters inside it, clear of the delivering stem
const xferSpread = (x, dx, spread) => [x + dx * 0.45 * spread, lerp(0.5, 0.9 + Math.abs(dx) * 0.32, spread)];
// a loop just taken by the receiving hook still goes round the delivering needle until that needle has
// withdrawn below it, and closes onto the hook only once the receiving needle has drawn it down past the
// delivering needle's hook (t: the transfer's τ)
const xferWide = t => 1 - ease(seg(t, 0.84, 0.94));
const toward = (pts, xd, f) => {
  if (f <= 0) return pts;
  const lo = Math.min(...pts.map(p => p.x)), hi = Math.max(...pts.map(p => p.x)), w = Math.max(1e-6, hi - lo);
  if (xd < (lo + hi) / 2) { const L = lerp(lo, Math.min(lo, xd - 1.0), f); return pts.map(p => { const q = p.clone(); q.x = L + (p.x - lo) * (hi - L) / w; return q; }); }
  const H = lerp(hi, Math.max(hi, xd + 1.0), f); return pts.map(p => { const q = p.clone(); q.x = lo + (p.x - lo) * (H - lo) / w; return q; });
};
export const GAP = 5;                         // verge to verge, across the gap: about one pitch, as on a gauge-5 machine (F1)
const LEN = 58;                               // bed length drawn, from the verge back

// the front bed's frame; the fabric plane (d down the gap, w toward the back bed)
export const NF = (x, u, n) => V(x, (u + n) * S45, (n - u) * S45);
export const FP = (x, d, w) => V(x, -d, -(W0 + w));
// the fabric as it really runs: down the gap below dB, and above it wrapped forward over the knock-over
// edge on an arc of radius BEND_R, toward the needles. The jersey lattice is laid along this path, so its
// back stays the back all the way up (on the verge, the back of the fabric is its upper side) and the
// take-down is the lattice sliding along the path.
const BEND_D = 1.0, BEND_R = 2.0, BEND_MAX = Math.PI / 2;
// (with nothing pulling it down, the fabric goes up with the hooks that hold it: from RIDE_D it then leans back over the gap, along the
// needles' own way out and under their stems, instead of lying forward over the edge)
const RIDE_D = 6.1, RIDE_R = 7;
// (ride: 1 hanging from hooks at rest or raised; 0 drawn forward over the edge again, under hooks pulled back below it)
let ride = 0;
const riding = (r, f) => { ride = r; try { return f(); } finally { ride = 0; } };
export const FB = (x, d, w) => {
  if (ride > 0 && d < RIDE_D) {
    const r1 = ride; ride = 0; const p0 = r1 < 1 ? FB(x, d, w) : null; ride = r1;
    const run = RIDE_D - d, f = Math.min(run / RIDE_R, Math.PI / 4), extra = run - f * RIDE_R, sf = Math.sin(f), cf = Math.cos(f), r = RIDE_R - w;
    const p = V(x, -RIDE_D + r * sf + extra * cf, -W0 - RIDE_R + r * cf - extra * sf);
    return p0 ? p.lerp(p0, 1 - r1) : p;
  }
  if (d >= BEND_D) return FP(x, d, w);
  const run = BEND_D - d, f = Math.min(run / BEND_R, BEND_MAX), extra = run - f * BEND_R;
  const sf = Math.sin(f), cf = Math.cos(f), r = BEND_R + w;
  return V(x, -BEND_D + r * sf + extra * cf, -W0 + BEND_R - r * cf + extra * sf);
};
// the back bed: the front mirrored across the gap
export const NB = (x, u, n) => V(x, (u + n) * S45, -GAP - (n - u) * S45);
const BASIS_F = new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, S45, -S45), V(0, S45, S45));
const BASIS_B = new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, S45, S45), V(0, S45, -S45));
const PERMUTE = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1); // (a,b,x) -> (x,a,b)

// ------------------------------------------------------------------------------------------------
// ONE SHARED RENDERER, many views
// ------------------------------------------------------------------------------------------------
// (the checks: tools/knitting-machines-proto/check-geometry.mjs and check-logic.mjs set PROBE.view to be
// handed every view as it is about to be drawn, with the very meshes that would be drawn; returning false
// skips the drawing, so a check can step an animation without paying for the pixels)
export const PROBE = { view: null, raw: false };   // (raw: the yarn as the model lays it, before relaxYarns, for looking at a path by itself)
let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(1);
  r.localClippingEnabled = true;
  SHARED = { r, w: 0, h: 0 };
  return SHARED;
}
export function webglOK() {
  // ask the browser first, so a machine without WebGL gets the 2D drawings and no console errors
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    shared(); return true;
  } catch (e) { return false; }
}
// ask for this once before the first view: it settles which renderer draws
let SOFT = null;
export async function ready() { if (!webglOK() && !SOFT) SOFT = await import('./knitting-machines-soft.js'); return SOFT ? 'soft' : 'webgl'; }
export function groundColour() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--color-ground').trim();
  return v || '#060707';
}

// host: an element holding a <canvas> and an <svg> (labels). cam: a camera. o.ortho: { half, cx, cy }
// for an orthographic camera (its frame, in scene units, by the view's height).
// every mounted drawing registers its redraw; a resize anywhere redraws them on the next frame
const REDRAW = new Set();
let redrawQueued = false;
function redrawSoon() {
  if (redrawQueued) return; redrawQueued = true;
  requestAnimationFrame(() => { redrawQueued = false; REDRAW.forEach(f => { try { f(); } catch (e) { /* a drawing that fails stays as it was */ } }); });
}
function onRedraw(hooks) { if (hooks && hooks.redraw) REDRAW.add(hooks.redraw); }
export function makeView(host, cam, o = {}) {
  const canvas = host.querySelector('canvas'), svg = host.querySelector('svg');
  const ctx = canvas.getContext('2d');
  const v = { host, canvas, svg, cam, clip: o.clip || [], w: 0, h: 0, cw: 0, ch: 0, labels: true, onResize: null, before: o.before, after: o.after };
  v.resize = () => {
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    v.cw = r.width; v.ch = r.height;
    v.w = Math.round(r.width * dpr); v.h = Math.round(r.height * dpr);
    if (canvas.width !== v.w || canvas.height !== v.h) { canvas.width = v.w; canvas.height = v.h; }
    if (cam.isPerspectiveCamera) cam.aspect = r.width / r.height;
    else if (o.ortho) {
      const a = r.width / r.height, hf = o.ortho.fitW ? Math.max(o.ortho.half, o.ortho.fitW / a) : o.ortho.half;
      cam.left = -hf * a; cam.right = hf * a; cam.top = hf; cam.bottom = -hf;
    }
    cam.updateProjectionMatrix();
    svg && svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    v.onResize && v.onResize();
  };
  // ortho views: keep a frame of at least half-height h and half-width w in view
  v.fit = (h, w = 0) => { if (!o.ortho || (o.ortho.half === h && o.ortho.fitW === w)) return; o.ortho.half = h; o.ortho.fitW = w; v.w = 0; };
  v.render = scene => {
    if (!v.w) v.resize();
    if (!v.w) return;
    if (PROBE.view && PROBE.view(v, scene, cam) === false) return;
    if (SOFT) { cam.updateMatrixWorld(); v.before && v.before(); SOFT.render(ctx, v, scene, cam); v.after && v.after(); return; }
    const S = shared();
    if (S.w < v.w || S.h < v.h) { S.w = Math.max(S.w, v.w); S.h = Math.max(S.h, v.h); S.r.setSize(S.w, S.h, false); }
    S.r.setViewport(0, 0, v.w, v.h); S.r.setScissor(0, 0, v.w, v.h); S.r.setScissorTest(true);
    S.r.clippingPlanes = v.clip;
    v.before && v.before();
    S.r.render(scene, cam);
    v.after && v.after();
    ctx.clearRect(0, 0, v.w, v.h);
    ctx.drawImage(S.r.domElement, 0, S.h - v.h, v.w, v.h, 0, 0, v.w, v.h);
  };
  // labels: a dot on the thing, a leader, and the name. Positions are recomputed every frame.
  const LAB = {};
  const NSV = 'http://www.w3.org/2000/svg';
  v.lab = (id, text, p, dx, dy, show = true, cls = '') => {
    let L = LAB[id];
    if (!L) {
      const g = document.createElementNS(NSV, 'g'); g.setAttribute('class', 'km3-lab ' + cls);
      g.innerHTML = '<line/><circle r="2.6"/><text></text>'; svg.appendChild(g);
      L = LAB[id] = { g, line: g.querySelector('line'), dot: g.querySelector('circle'), txt: g.querySelector('text'), text: null };
    }
    if (L.text !== text) { L.txt.textContent = text; L.text = text; }
    // (a view drawn only once, as with reduced motion, sets its labels before its first rendering: it needs its size and its camera now)
    if (!v.w) v.resize();
    cam.updateMatrixWorld();
    const q = p.clone().project(cam);
    const sx = (q.x + 1) / 2 * v.cw, sy = (1 - q.y) / 2 * v.ch;
    const on = show && v.labels && q.z < 1 && Math.abs(q.x) < 1.02 && Math.abs(q.y) < 1.02;
    L.g.style.display = on ? '' : 'none';
    L.on = on;
    if (!on) return;
    L.seq = ++labSeq;
    if (!settleQ) { settleQ = true; queueMicrotask(settle); }
    const sc = clamp(v.cw / 560, 0.55, 1);
    let tx = sx + dx * sc, ty = sy + dy * sc;
    tx = clamp(tx, 6, v.cw - 6); ty = clamp(ty, 14, v.ch - 6);
    L.dot.setAttribute('cx', sx); L.dot.setAttribute('cy', sy);
    L.line.setAttribute('x1', sx); L.line.setAttribute('y1', sy); L.line.setAttribute('x2', tx); L.line.setAttribute('y2', ty + (dy < 0 ? 4 : -12));
    L.txt.setAttribute('x', tx); L.txt.setAttribute('y', ty);
    const anchor = dx < 0 ? 'end' : dx > 0 ? 'start' : 'middle';
    L.txt.setAttribute('text-anchor', anchor);
    // keep the words inside the panel
    const w = L.txt.getComputedTextLength ? L.txt.getComputedTextLength() : 0;
    if (anchor === 'end' && tx - w < 4) L.txt.setAttribute('x', 4 + w);
    if (anchor === 'start' && tx + w > v.cw - 4) L.txt.setAttribute('x', v.cw - 4 - w);
    if (anchor === 'middle') L.txt.setAttribute('x', clamp(tx, Math.min(4 + w / 2, v.cw / 2), Math.max(v.cw - 4 - w / 2, v.cw / 2)));
    L.ty = ty; L.dy = dy;
  };
  // no two labels on top of each other, and none over the view's corner caption (Eva, Dec 9: "messy
  // text that overlaps"). After a frame's labels are set, they are placed in the order they were
  // set: a label that would overlap one already placed, or the caption, slides up or down to the
  // nearest clear row (first away from its dot), and its leader follows. Every frame starts again
  // from each label's own position, so nothing drifts.
  let labSeq = 0, settleQ = false;
  const vt = host.querySelector('.km-3d__vt');
  function settle() {
    settleQ = false;
    const live = Object.values(LAB).filter(L => L.on && L.g.style.display !== 'none').sort((a, b) => a.seq - b.seq);
    if (live.length === 0) return;
    const placed = [];
    if (vt && vt.offsetParent) {
      const a = vt.getBoundingClientRect(), h = svg.getBoundingClientRect();
      placed.push({ l: a.left - h.left - 3, r: a.right - h.left + 3, t: a.top - h.top - 3, b: a.bottom - h.top + 3 });
    }
    const hit = (A, B) => A.l < B.r && B.l < A.r && A.t < B.b && B.t < A.b;
    for (const L of live) {
      L.txt.setAttribute('y', L.ty);
      const bb = L.txt.getBBox();
      const box = { l: bb.x - 3, r: bb.x + bb.width + 3, t: bb.y - 2, b: bb.y + bb.height + 2 };
      const step = (bb.height + 3) / 3, dir = L.dy < 0 ? -1 : 1;
      let shift = 0;
      if (placed.some(P => hit(box, P))) {
        for (let k = 1; k <= 24 && !shift; k++) for (const sg of [dir, -dir]) {
          const d = sg * k * step, B = { l: box.l, r: box.r, t: box.t + d, b: box.b + d };
          if (B.t < 2 || B.b > v.ch - 2) continue;
          if (!placed.some(P => hit(B, P))) { shift = d; break; }
        }
      }
      if (shift) { L.txt.setAttribute('y', L.ty + shift); L.line.setAttribute('y2', L.ty + shift + (L.dy < 0 ? 4 : -12)); }
      placed.push({ l: box.l, r: box.r, t: box.t + shift, b: box.b + shift });
    }
  }
  v.hideLabels = () => Object.values(LAB).forEach(L => { L.g.style.display = 'none'; });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => {
    const w0 = v.w, h0 = v.h; v.resize();
    if (v.w !== w0 || v.h !== h0) redrawSoon();          // a resized canvas is blank until drawn again
  }).observe(host);
  return v;
}

// ------------------------------------------------------------------------------------------------
// PARTS
// ------------------------------------------------------------------------------------------------
function mergeGeo(list) {
  // a minimal merge of indexed or non-indexed BufferGeometries with position + normal
  const gs = list.map(g => (g.index ? g.toNonIndexed() : g));
  const n = gs.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return m;
}
// every part carries its name, so a check (and a reader of the scene) can say what touched what
const named = (name, m) => { m.name = name; return m; };
let PARTS = null;
export function parts() {
  if (PARTS) return PARTS;
  const steel = new THREE.MeshStandardMaterial({ color: PAL.steel, metalness: 0.4, roughness: 0.36 });
  const latchMat = new THREE.MeshStandardMaterial({ color: PAL.latch, metalness: 0.35, roughness: 0.32, emissive: '#1a2022' });
  // the needle's side profile: shank and neck along the bottom edge, the open J hook at the front,
  // back along the top edge with the butt standing up from it
  const s = new THREE.Shape();
  s.moveTo(N.TAIL, -N.H);
  s.lineTo(-10, -N.H);
  s.lineTo(-4.2, -(N.RO - N.HB) - 0.02);
  s.lineTo(0.02, -(N.RO - N.HB));
  s.lineTo(0.02, 0);
  s.lineTo(N.BUTT[1], 0); s.lineTo(N.BUTT[1], N.BUTT_H); s.lineTo(N.BUTT[0], N.BUTT_H); s.lineTo(N.BUTT[0], 0);
  s.lineTo(N.TAIL, 0);
  s.closePath();
  const ext = (shape, depth) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 1, curveSegments: 26 });
    g.translate(0, 0, -depth / 2); g.applyMatrix4(PERMUTE); return g;
  };
  // the hook: a narrower J band, open at the back where the latch's spoon meets its point
  const h = new THREE.Shape();
  h.moveTo(0, N.HB - N.RO);
  h.absarc(0, N.HB, N.RO, -Math.PI / 2, N.TIP, false);
  h.absarc(0, N.HB, N.RI, N.TIP, -Math.PI / 2, true);
  h.closePath();
  const body = mergeGeo([ext(s, N.T - 0.12), ext(h, N.TH)]);
  const L = N.LATCH_L;
  const blade = new THREE.BoxGeometry(0.42, L - 0.2, 0.3); blade.translate(0, (L - 0.2) / 2, 0);
  const spoon = new THREE.SphereGeometry(0.5, 18, 10); spoon.scale(1.0, 1.35, 0.5); spoon.translate(0, L - 0.05, 0.02);
  const rivet = new THREE.CylinderGeometry(0.27, 0.27, N.T + 0.16, 14); rivet.rotateZ(Math.PI / 2);
  // the transfer spring: one leaf beside the stem, bowed out in the middle, on the side where the other bed's needle comes up; and the
  // shoulder, a step on the stem just behind where the raised loop stops
  const spring = new THREE.SphereGeometry(1, 18, 8); spring.scale(0.22, 3.4, 0.5);
  const shoulder = new THREE.BoxGeometry(N.T + 0.24, 0.8, 0.9); shoulder.translate(0, SPRING_FRONT - 1.1, -0.95);
  PARTS = { steel, latchMat, body, blade, spoon, rivet, spring, shoulder };
  return PARTS;
}
// one needle: a group in the needle's frame; place(x, e, alpha) moves it along its trick
export function makeNeedle(scene, bed = 'front') {
  const K = parts();
  const g = new THREE.Group(); g.matrixAutoUpdate = false; g.name = bed + ' needle';
  g.add(named('stem and hook', new THREE.Mesh(K.body, K.steel)));
  const r = named('rivet', new THREE.Mesh(K.rivet, K.steel)); r.position.set(0, N.PIV.a, N.PIV.b); g.add(r);
  { const sp = named('transfer spring', new THREE.Mesh(K.spring, K.steel)); sp.position.set(N.T / 2 - 0.02, N.SPRING, -0.95); g.add(sp); }
  g.add(named('shoulder', new THREE.Mesh(K.shoulder, K.steel)));
  const latch = new THREE.Group(); latch.position.set(0, N.PIV.a, N.PIV.b);
  latch.add(named('latch blade', new THREE.Mesh(K.blade, K.latchMat)), named('latch spoon', new THREE.Mesh(K.spoon, K.latchMat))); g.add(latch);
  scene.add(g);
  const basis = bed === 'front' ? BASIS_F : BASIS_B, to = bed === 'front' ? NF : NB;
  return {
    g, latch, x: 0,
    place(x, e, alpha) { this.x = x; g.matrix.copy(basis).setPosition(to(x, UV + e, 0)); latch.rotation.x = alpha; g.matrixWorldNeedsUpdate = true; },
    // a needle with nothing to do here, drawn faint so it does not hide the yarn behind it
    ghost(on) {
      if (this.ghosted === on) return; this.ghosted = on;
      g.traverse(m => { if (!m.isMesh) return; m.userData.mat ??= m.material; m.material = on ? GHOST() : m.userData.mat; });
    },
  };
}
let GHOST_MAT = null;
const GHOST = () => (GHOST_MAT ??= new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.2, roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false }));
// a needle bed: trick walls between the needle positions xs, ending at the verge, cut square at the gap;
// a floor under the tricks. Returns { group, cap } (cap: the cut face for a section view at x = cutX).
// YARN NEVER IN THE BED (Eva, Dec 8: "areas where yarn still clips through the bed"): every bed made
// registers here, and every tube a pool draws in a scene with beds is pushed out of their solid (trick
// walls, floor) to BED_C from it: just over the drawn yarn's radius, so it can lie against the steel.
const BEDS = [];
const BED_C = 0.46;
let bedWorst = 0;                             // how deep the deepest point was, the last time a bed pushed yarn out
// signed distance, in a bed's own (u, n), to the wedge n <= k, u <= n (a trick wall's section, k 0, or the floor's)
const hyp = (a, b) => Math.sqrt(a * a + b * b), hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);   // (Math.hypot is several times slower)
const sdWedge = (u, n, k) => {
  u -= k; n -= k;
  const top = u <= 0 ? Math.abs(n) : hyp(u, n);
  const t = Math.max(0, -(u + n) / 2), face = hyp(u + t, n + t);
  const d = Math.min(top, face);
  return n <= 0 && u <= n ? -d : d;
};
const sdBox = (d2, dx) => hyp(Math.max(d2, 0), Math.max(dx, 0)) + Math.min(Math.max(d2, dx), 0);
const sdBed = (c, x, u, n) => {
  let d = sdBox(sdWedge(u, n, c.fk), Math.max(c.lo - x, x - c.hi));
  const dw = sdWedge(u, n, 0);
  if (dw < BED_C) for (const [a, b] of c.walls) if (a - x < BED_C + 0.01 && x - b < BED_C + 0.01) d = Math.min(d, sdBox(dw, Math.max(a - x, x - b)));
  return d;
};
const _bm = new THREE.Matrix4(), _bw = new THREE.Matrix4(), _bp = new THREE.Vector3();
export function bedClearance(root) {
  const beds = BEDS.filter(g => { let r = g; while (r.parent) r = r.parent; return r === root; });
  if (!beds.length) return null;
  return pts => {
    bedWorst = 0;
    for (const g of beds) {
      // (a bed hidden from view, as Animation 1's back bed until it is shown, holds no yarn off)
      let vis = true; for (let o = g; o; o = o.parent) if (!o.visible) { vis = false; break; }
      if (!vis) continue;
      // (the bed's own matrix is fixed; its parent may move, as the racking back bed does)
      if (g.parent) g.parent.updateWorldMatrix(true, false);
      const c = g.userData.bedClear, M = _bw.copy(g.matrix); if (g.parent) M.premultiply(g.parent.matrixWorld);
      const Mi = _bm.copy(M).invert();
      for (const p of pts) {
        const q = _bp.copy(p).applyMatrix4(Mi);
        if (Math.min(sdWedge(q.y, q.z, 0), sdWedge(q.y, q.z, c.fk)) >= BED_C) continue;
        for (let it = 0; it < 3; it++) {
          const d = sdBed(c, q.x, q.y, q.z); if (d >= BED_C) break; if (BED_C - d > bedWorst) bedWorst = BED_C - d;
          const h = 1e-3, gx = sdBed(c, q.x + h, q.y, q.z) - sdBed(c, q.x - h, q.y, q.z), gy = sdBed(c, q.x, q.y + h, q.z) - sdBed(c, q.x, q.y - h, q.z), gz = sdBed(c, q.x, q.y, q.z + h) - sdBed(c, q.x, q.y, q.z - h);
          const gl = Math.hypot(gx, gy, gz); if (gl < 1e-9) break;
          const k = (BED_C - d) / gl; q.x += gx * k; q.y += gy * k; q.z += gz * k;
        }
        p.copy(q.applyMatrix4(M));
      }
    }
    return pts;
  };
}
export function makeBed(scene, xs, o = {}) {
  const front = o.bed !== 'back';
  const mat = o.mat || new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.62, transparent: true, opacity: 1 });
  const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.name = front ? 'front bed' : 'back bed';
  const B = front ? BASIS_F : new THREE.Matrix4().makeTranslation(0, 0, -GAP).multiply(new THREE.Matrix4().makeScale(1, 1, -1)).multiply(BASIS_F);
  grp.matrix.copy(B);
  const prism = (pts, x0, w) => {
    const sh = new THREE.Shape(pts.map(([u, n]) => new THREE.Vector2(u, n)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    g.applyMatrix4(PERMUTE); g.translate(x0, 0, 0); return g;
  };
  const slot = N.T + 0.3, ext = o.ext ?? P;
  const lo = xs[0] - ext, hi = xs[xs.length - 1] + ext;
  const edges = [lo, ...xs.map(x => x), hi];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i] + (i === 0 ? 0 : slot / 2), b = edges[i + 1] - (i === edges.length - 2 ? 0 : slot / 2);
    if (b > a) grp.add(named('trick wall', new THREE.Mesh(prism([[0, 0], [-LEN, 0], [-LEN, -6], [-6, -6]], a, b - a), mat)));
  }
  const floor = [[-N.H - 0.25, -N.H - 0.25], [-LEN, -N.H - 0.25], [-LEN, -6], [-6, -6]];
  grp.add(named('trick floor', new THREE.Mesh(prism(floor, lo, hi - lo), mat)));
  scene.add(grp);
  // what the yarn keeps clear of (see bedClearance): the trick walls' x spans and the floor's
  grp.userData.bedClear = { walls: edges.slice(0, -1).map((e, i) => [i === 0 ? e : e + slot / 2, i === edges.length - 2 ? edges[i + 1] : edges[i + 1] - slot / 2]).filter(([a, b]) => b > a), lo, hi, fk: -N.H - 0.25 };
  BEDS.push(grp);
  const capMat = new THREE.MeshBasicMaterial({ color: '#262c2d', side: THREE.DoubleSide });
  const caps = [].concat(o.cutX ?? []).map(cx => {
    const capGeo = new THREE.ShapeGeometry(new THREE.Shape(floor.map(([u, n]) => new THREE.Vector2(u, n))));
    capGeo.applyMatrix4(PERMUTE); capGeo.translate(cx, 0, 0);
    const cap = named('cut face', new THREE.Mesh(capGeo, capMat)); cap.userData.chrome = true; cap.visible = false; grp.add(cap); return cap;
  });
  return { group: grp, mat, cap: caps[0] || null, caps };
}
// the carrier: two rods meeting at a tip, the yarn running down between them (as in the
// reference drawings), hanging from the rail above the gap
// (o.er: the ring's radius. A carrier that waits right beside another, as in intarsia, has a small one)
export function makeCarrier(scene, o = {}) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.5, roughness: 0.38 });
  // The yarn comes straight down from above and turns toward the needles at the group's origin. So the
  // eyelet is a level ring a little above that turn, wide enough for the yarn to pass down its middle,
  // and the two rods form a V that ends either side of the ring, clear of the yarn all the way up. (Before,
  // the ring stood on edge across the yarn and the rods met over it, and the yarn ran through both;
  // Eva, Dec 8: "comb through the whole page for any clipping")
  const EY = 0.8, ER = o.er ?? 1.45, ET = 0.22;
  for (const sx of [-1, 1]) {
    const rod = named('carrier rod', new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 26, 10), m));
    rod.position.set(sx * (Math.max(ER, 1.3) + 13 * Math.sin(0.15)), EY + 13 * Math.cos(0.15), 0); rod.rotation.z = -sx * 0.15; g.add(rod);
  }
  const tip = named('carrier eyelet', new THREE.Mesh(new THREE.TorusGeometry(ER, ET, 8, 22), m)); tip.rotation.x = Math.PI / 2; tip.position.set(0, EY, 0); g.add(tip);
  scene.add(g);
  return g;
}
export function yarnMat(c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0, emissive: c, emissiveIntensity: 0.12 }); }
// ONE CONTINUOUS YARN (Eva, Dec 6: "make it flow"). A model gives a yarn as a list of control
// points, some close together, some doubling back where a leg passes through a loop. yarnPath()
// turns that into one even strand: near-duplicates dropped, a centripetal Catmull-Rom curve through
// the rest, resampled at an even spacing, then Taubin-smoothed (alternate shrink and inflate steps)
// so no kink, knot or bead survives while the loops keep their size. The tube is swept along that
// dense polyline, so its width and shading run without a break from end to end.
const YARN_DS = 0.2;
const YR = RY * 0.8;                           // the drawn yarn: a little finer than the model's, so loops show air
const SC = 0.47;                               // a drawn yarn's centre stays this far from any steel (relaxYarns)
export function yarnPath(pts, o = {}) {
  const closed = !!o.closed, ds = o.ds || YARN_DS;
  const q = [], near = ds < 0.2 ? ds * ds / 4 : 0.04;
  for (const p of pts) if (!q.length || p.distanceToSquared(q[q.length - 1]) > near) q.push(p);
  if (!closed && q.length > 1) q[q.length - 1] = pts[pts.length - 1];   // (it ends where it ends)
  if (closed && q.length > 2 && q[0].distanceToSquared(q[q.length - 1]) < 0.04) q.pop();
  if (q.length < 2) return q;
  // sample the curve finely, then walk its length and place points at an even spacing
  const c = new THREE.CatmullRomCurve3(q, closed, 'centripetal');
  const M = q.length * 6, S = new Array(M + 1), acc = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) { S[i] = c.getPoint(i / M); if (i) acc[i] = acc[i - 1] + S[i].distanceTo(S[i - 1]); }
  const L = acc[M], n = Math.max(8, Math.min(o.max ?? 1400, Math.ceil(L / ds)));
  const d = [];
  for (let k = 0, j = 1; k <= n; k++) {
    if (closed && k === n) break;
    const want = L * k / n;
    while (j < M && acc[j] < want) j++;
    const f = (want - acc[j - 1]) / Math.max(1e-9, acc[j] - acc[j - 1]);
    d.push(S[j - 1].clone().lerp(S[j], Math.min(1, Math.max(0, f))));
  }
  const m = d.length, tmp = d.map(v => v.clone());
  const iter = o.smooth ?? 5;
  for (let it = 0; it < iter * 2; it++) {
    const k = it % 2 ? -0.53 : 0.5;
    for (let i = 0; i < m; i++) {
      if (!closed && (i === 0 || i === m - 1)) { tmp[i].copy(d[i]); continue; }
      const a = d[(i - 1 + m) % m], b = d[(i + 1) % m];
      tmp[i].set(d[i].x + k * ((a.x + b.x) / 2 - d[i].x), d[i].y + k * ((a.y + b.y) / 2 - d[i].y), d[i].z + k * ((a.z + b.z) / 2 - d[i].z));
    }
    for (let i = 0; i < m; i++) d[i].copy(tmp[i]);
  }
  return d;
}
// a curve through an evenly spaced polyline: point and tangent by index, no arc-length search
class PolyCurve extends THREE.Curve {
  constructor(pts, closed) { super(); this.p = pts; this.closed = closed; }
  getPoint(t, out = new THREE.Vector3()) {
    const p = this.p, n = this.closed ? p.length : p.length - 1;
    const f = Math.min(Math.max(t, 0), 1) * n, i = Math.min(Math.floor(f), n - 1);
    return out.copy(p[i % p.length]).lerp(p[(i + 1) % p.length], f - i);
  }
  getPointAt(u, out) { return this.getPoint(u, out); }
  getTangent(t, out = new THREE.Vector3()) {
    const p = this.p, m = p.length, n = this.closed ? m : m - 1;
    const i = Math.round(Math.min(Math.max(t, 0), 1) * n);
    const a = this.closed ? p[(i - 1 + m) % m] : p[Math.max(0, i - 1)], b = this.closed ? p[(i + 1) % m] : p[Math.min(m - 1, i + 1)];
    return out.subVectors(b, a).normalize();
  }
  getTangentAt(u, out) { return this.getTangent(u, out); }
}
export function yarnGeo(pts, r = RY, o = {}) {
  // (raw: the points are already an even, smoothed, cleared yarn — relaxYarns — and are swept as they are)
  const d = o.raw ? pts.map(p => p.clone()) : yarnPath(pts, o);
  if (d.length < 2) return null;
  if (o.clear) o.clear(d);
  o.out = d;
  const closed = !!o.closed;
  return new THREE.TubeGeometry(new PolyCurve(d, closed), closed ? d.length : d.length - 1, r, o.radial || 10, closed);
}
// uncurl(pts): a yarn cannot tie a little curl in itself, tighter than its own width. Where the path comes
// back to within 0.5 of where it was after running more than three times that far (stems pushing points
// out of their way can leave one), the loop between is cut out, and smoothing closes the gap. A loop round
// a hook or a needle (chord no shorter than ~0.6 of its run) is left alone.
export function uncurl(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]);
    let arc = 0, cut = -1;
    for (let j = i + 1; j < Math.min(pts.length, i + 24); j++) {
      arc += pts[j].distanceTo(pts[j - 1]);
      if (arc > 4) break;
      const ch = pts[j].distanceTo(pts[i]);
      if (arc > 0.9 && ch < 0.5 && ch < 0.3 * arc) cut = j;
    }
    if (cut > 0) i = cut - 1;
  }
  return out;
}
// yarn tubes, rebuilt each frame from a list of control points (see yarnPath)
export function tubePool(scene) {
  const tubes = {};
  let clear = null, nb = -1, nr = null;
  return {
    set(name, pts, mat, r = YR, o) {
      let m = tubes[name];
      if (!m) { m = tubes[name] = named(name, new THREE.Mesh(undefined, mat)); scene.add(m); }
      m.material = mat; m.visible = pts && pts.length > 1;
      if (!m.visible) return m;
      // a yarn that has not moved since the last frame keeps its tube
      let key = r + ':';
      for (const p of pts) key += ((p.x * 100) | 0) + ',' + ((p.y * 100) | 0) + ',' + ((p.z * 100) | 0) + ';';
      if (m.userData.key === key && m.geometry) return m;
      m.userData.key = key;
      let root = scene; while (root.parent) root = root.parent;
      if (nb !== BEDS.length || nr !== root) { nb = BEDS.length; nr = root; clear = bedClearance(root); }
      const oo = { ...(o || {}), clear: o && o.asIs ? null : clear };   // (asIs: already clear of the bed)
      const g = yarnGeo(pts, r, oo);
      if (!g) { m.visible = false; return m; }
      m.userData.path = oo.out;
      if (m.geometry) m.geometry.dispose();
      m.geometry = g;
      return m;
    },
    hide(name) { if (tubes[name]) tubes[name].visible = false; },
    all: tubes,
  };
}
export function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x203030, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(30, 60, 40); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.65); rim.position.set(-40, 20, -50); scene.add(rim);
}

// ------------------------------------------------------------------------------------------------
// THE MODEL: one needle, one action, one moment τ (0..1) of its cycle (the page's stage timing)
// ------------------------------------------------------------------------------------------------
export function needleE(action, t, low = -3.4) {
  if (action === 'miss') return 0;
  if (action === 'transfer') {
    if (t < 0.10) return 0;
    if (t < 0.35) return lerp(0, E.XFER, ease(seg(t, 0.10, 0.35)));
    if (t < 0.50) return E.XFER;
    if (t < 0.72) return lerp(E.XFER, 0, ease(seg(t, 0.50, 0.72)));
    return 0;
  }
  const top = action === 'tuck' ? E.TUCK : E.CLEAR;
  if (t < 0.08) return 0;
  if (t < (action === 'tuck' ? 0.32 : 0.26)) return lerp(0, top, action === 'tuck' ? ease(seg(t, 0.10, 0.32)) : ease(seg(t, 0.08, 0.26)));
  if (t < (action === 'tuck' ? 0.48 : 0.28)) return top;
  if (action === 'tuck') {
    // (it waits there till the yarn is in its hook)
    if (t < 0.54) return top;
    if (t < 0.74) return lerp(top, E.KNOCK, seg(t, 0.54, 0.74));
  } else {
    if (t < 0.52) return lerp(top, E.LATCH, seg(t, 0.28, 0.52));
    // (eased into the knock-over position, so the old loop goes over slowly, not in a frame or two)
    if (t < 0.74) return lerp(E.LATCH, E.KNOCK, ease(seg(t, 0.52, 0.74)));
  }
  if (t < 0.86) return lerp(E.KNOCK, low, ease(seg(t, 0.74, 0.86)));
  return lerp(low, 0, ease(seg(t, 0.86, 1)));
}
// the receiving back needle during a transfer
export function backE(t) {
  if (t < 0.36) return 0;
  if (t < 0.48) return lerp(0, E.BACK_XFER, ease(seg(t, 0.36, 0.48)));
  if (t < 0.72) return E.BACK_XFER;
  if (t < 0.92) return lerp(E.BACK_XFER, 0, ease(seg(t, 0.72, 0.92)));
  return 0;
}
// where the held (old) loop sits, and the latch angle its contact sets.
// ul: the loop's position along the trick (bed u). mode: 'hook' (in the hook), 'in' (on the stem,
// under the latch), 'out' (riding over the shut latch and the hook), 'off' (knocked over).
// the knock-over (Eva, Dec 7: "still some clipping from the back"): the old loop swings out round the
// knock-over edge (KO_R, and no nearer its centre than KO_FLOOR while the new legs are still at the
// verge), opens wide around the new legs (KO_HW), and the new yarn between needles rides higher (KO_VN)
const KO_R = 1.0, KO_FLOOR = 3.3, KO_HW = 1.45, KO_VN = 0.6;
const KO_AT = 0.86;                          // τ of a knitting needle's lowest point, the knock-over (needleE)
const KO_DRAW = 0.6;                         // with no take-down, how far the new loop draws the knocked-over head down the gap
// (per head point, ends to crest: which stay pinned while the head swings)
const KO_PIN = [1, 0.5, 0, 0.5, 1];
const HW_OVER = 0.9;                          // a held loop's half-width once stretched over the hook
// THE LATCH RESTS ON THE YARN (Eva, Dec 8: "still some clipping"): a loop on the stem swings the latch
// by pressing on it, so the latch is set where its blade (or spoon) just touches the drawn yarn, at the
// loop's real place on the needle (ulN − UV along it from the rivet). side +1: the latch stays on the
// hook side of the yarn (rising: the loop lifts it open from inside, then rides over its back as it falls
// open; a tuck, either way); side −1: on the far side (coming down: the loop catches under the open spoon
// and lifts it). Where the open latch can fall no further the loop is lifted over it instead (lift).
const LATCH_K = 0.15 + SC + 0.06, SPOON_K = 0.29 + SC + 0.06;   // (SC: the yarn's clearance from steel, relaxYarns)
function latchBy(ulN, side, n = RY, by = 1.1, pad = 0) {
  const d = ulN - PIV.u - UV, c = n - PIV.n, rho = Math.hypot(d, c), phi = Math.atan2(c, d);
  const k = lerp(LATCH_K, SPOON_K, smoothstep(N.LATCH_L - 1.6, N.LATCH_L - 0.8, rho));
  const as = Math.asin(Math.min(1, (k + pad) / rho)), want = phi + side * as;
  // (past the spoon's end the yarn no longer touches the latch)
  const free = smoothstep(N.LATCH_L + 0.5, N.LATCH_L + by, rho), rest = d > 0 ? N.A_CLOSED : N.A_OPEN;
  let lift = 0;
  if (side > 0 && want > N.A_OPEN) lift = Math.max(0, (k - Math.sin(N.A_OPEN) * d) / -Math.cos(N.A_OPEN) - c);
  return { alpha: lerp(clamp(want, N.A_CLOSED, N.A_OPEN), rest, free), lift: lift * (1 - free) };
}
function inside(ul) {
  // the loop on the stem, under the latch (rising, or a tuck): it holds the latch up
  let alpha = N.A_CLOSED, crest = HOOKY, mode = 'hook';
  const L = latchBy(ul, 1);
  if (ul <= TIP.u) { mode = 'in'; alpha = L.alpha; crest = RY + L.lift; }
  else alpha = Math.max(N.A_CLOSED, L.alpha);   // (just behind the hook it is already under the spoon)
  return { alpha, crest, mode };
}
// the crest of a knocked-over loop the moment it leaves the hook (where its legs stay pinned, KO_PIN)
const KO_CREST = PIV.n + (UV + HOOK_FRONT + 0.25 - PIV.u) * Math.tan(N.A_CLOSED) + 0.3 + RY;
export function heldLoop(action, t, e, o = {}) {
  const Cu = UV + e;                          // the hook's centre along the trick
  if (action === 'miss' || (action === 'knit' && o.takedown === false)) {
    // nothing moves it (miss), or nothing holds the fabric down: it rides up in the hook
    return { mode: 'hook', alpha: N.A_CLOSED, crest: HOOKY, ul: action === 'miss' ? UV : Cu };
  }
  if (action === 'tuck') {
    const ul = Math.min(UV, Cu);              // a loop in the hook goes where the hook goes
    // (its place on the needle decides the latch: at tuck height it is on the stem under the open latch,
    // so the hook's throat is open for the new yarn; Eva, Dec 7: "clips through a needle")
    return { ...inside(ul - e + UV), ul, ulN: ul - e + UV };
  }
  // (hk: 1 in the hook, 0 on the stem; between the hook's point and HK_RUN behind it the head changes shape from one to the other,
  // not from one frame to the next)
  let ul = UV;
  if (action === 'transfer') ul = t <= 0.50 ? Math.max(UV, Cu + SPRING_FRONT) : XFER_U;
  if (t < 0.10) return { mode: 'hook', alpha: N.A_CLOSED, crest: HOOKY, ul };
  const rising = t <= (action === 'transfer' ? 0.50 : action === 'tuck' ? 0.48 : 0.28);
  if (action === 'knit' && t >= 0.86) return { mode: 'off', alpha: N.A_CLOSED, crest: KO_CREST, ul, kp: 1, hw: HW_OVER };
  if (action === 'transfer' && t >= 0.72) return { mode: 'gone', alpha: N.A_CLOSED, crest: 0.3, ul };
  const ulN = ul - e + UV;                    // the loop's place on the needle, in rest coordinates
  if (rising) return { ...inside(ulN), ul, ulN };
  // coming back down: under the open latch it lifts it; past the rivet the latch flips shut and the
  // loop rides over its back, then over the hook
  if (ulN < PIV.u) return { mode: 'in', alpha: latchBy(ulN, -1).alpha, crest: RY, ul, ulN };
  const alpha = lerp(Math.PI / 2, N.A_CLOSED, clamp((ulN - PIV.u) / 0.6));
  const latchTop = PIV.n + (ulN - PIV.u) * Math.tan(N.A_CLOSED) + 0.3;
  const dh = ulN - UV;
  const hookTop = Math.abs(dh) < HOOK_FRONT ? N.HB + Math.sqrt(HOOK_FRONT ** 2 - dh * dh) : -9;
  const crest = Math.max(latchTop, hookTop) + RY;
  if (ulN > UV + HOOK_FRONT + 0.25) {
    // off the hook: it settles onto the verge over the next unit of travel (kp), not in one frame
    const kp = ease(clamp((ulN - UV - HOOK_FRONT - 0.25) / 2.0));
    return { mode: 'off', alpha, crest: KO_CREST, ul, ulN, kp, hw: HW_OVER };   // (the hook goes on down from under it: it stays at the height it left the hook)
  }
  // riding over the hook it is stretched wide, so the new yarn in the hook passes through it cleanly
  return { mode: 'out', alpha, crest, ul, ulN, hw: lerp(0.5, HW_OVER, ease(clamp((ulN - UV + 2.5) / 2.0))) };
}

// ---- loop shapes (bed and fabric frames) --------------------------------------------------------
// a loop head draped over a needle's stem at u, its crest at n
const headOnNeedle = (x, u, crest, to = NF, hw = 0.5) => [
  to(x - hw - RY * 0.95, u, crest - 1.35 + 0.2 * clamp((hw - 0.5) / 0.9)), to(x - hw - RY * HO, u, crest - RY * (1 - HO)), to(x, u, crest),
  to(x + hw + RY * HO, u, crest - RY * (1 - HO)), to(x + hw + RY * 0.95, u, crest - 1.35 + 0.2 * clamp((hw - 0.5) / 0.9))];
// (the shoulders wrap the stem's top corners a yarn radius out, rather than cutting across them)
const HO = 0.62;
// a loop head lying through a hook: along x, just wider than the hook
const headInHook = (x, u, n, to = NF) => [
  to(x - 1.15, u - 0.3, n - 0.6), to(x - 0.6, u, n - 0.05), to(x, u, n + 0.02),
  to(x + 0.6, u, n - 0.05), to(x + 1.15, u - 0.3, n - 0.6)];
// the same, rounded (Eva, Dec 8: "the yarn is sort of bending at a lot of 90-degree angles"): across the
// hook and on round down either side, as a loop under tension lies, rather than square off its ends
// (the knit row's loops; the transfer rig keeps its own)
const headRound = (x, u, n, to = NF) => [
  to(x - 1.05, u - 0.35, n - 0.95), to(x - 0.76, u - 0.12, n - 0.28), to(x, u, n + 0.02),
  to(x + 0.76, u - 0.12, n - 0.28), to(x + 1.05, u - 0.35, n - 0.95)];
const thruOnVerge = x => ({ L: NF(x - 0.43, 0.15, -0.05), R: NF(x + 0.43, 0.15, -0.05) });
const HK_RUN = 2.2, hkOf = h => (h.ulN == null ? (h.mode === 'hook' ? 1 : 0) : smoothstep(TIP.u - HK_RUN, TIP.u, h.ulN) * (h.mode === 'hook' || h.mode === 'in' ? 1 : 0));
const lerpPts = (A, B, k) => A.map((a, i) => a.clone().lerp(B[i], k));
const lerpThru = (A, B, k) => ({ L: A.L.clone().lerp(B.L, k), R: A.R.clone().lerp(B.R, k) });
// a float: the yarn passing a needle that took none, on the gap side of its hook
const FLOAT = x => [FP(x - 1.5, -0.7, 1.05), FP(x + 1.5, -0.7, 1.05)];
// (with a back bed, its hooks reach into the gap too: the float crosses at mid-gap, under both beds' hooks)
// (over a needle raised to transfer: above its stem, under the carrier, clear of the hook's top, N.HB + N.RO)
const XO_U = 11.3, XO_N = 3.2;
const FLOAT_MID = x => [FP(x - 1.5, 2.0, GAP / 2 - W0), FP(x + 1.5, 2.0, GAP / 2 - W0)];
// THE FABRIC (Eva, Dec 6: "the yarns clip into each other"). Every course in the fabric is one
// parametric jersey course: x = x0 + P/2π (s + JA sin 2s), down the gap d = D − JB cos s, through the
// fabric w = JC cos 2s, one stitch per 2π of s (s = 0 the head, ±π/2 the legs, ±π the sinker loops).
// Legs lie on the needle side, heads and sinker loops on the far side, so each course's legs pass in
// front of the head below and its sinker loops behind the legs below: the courses interlock, and
// with these numbers no two yarn centre-lines in the fabric come closer than about 0.95 mm, more
// than the drawn yarn's 0.8 mm (checked numerically; the page gate measures it in Animations 1 and 2).
// the "over" direction of the fabric at p (its w): back in the gap, up over the knock-over edge, then
// square off the front bed. The way a new sinker loop must lie from the old legs it crosses.
const overDir = p => {
  const f = clamp(Math.atan2(p.y + BEND_D, -(p.z + W0 - BEND_R)), 0, 0.75 * Math.PI);
  return V(0, Math.sin(f), -Math.cos(f));
};
// polar blend about the knock-over bend's centre: radius and angle lerp, plus an outward lift R
const swing = (a, b, k, R, floor = 0, env = 0) => {
  const cy = -BEND_D, cz = BEND_R - W0;
  const ra = Math.hypot(a.y - cy, a.z - cz), rb = Math.hypot(b.y - cy, b.z - cz);
  const fa = Math.atan2(a.y - cy, -(a.z - cz)), fb = Math.atan2(b.y - cy, -(b.z - cz));
  const r0 = lerp(ra, rb, k) + R, r = r0 + env * Math.max(0, floor - r0), f = lerp(fa, fb, k);
  return V(lerp(a.x, b.x, k), cy + r * Math.sin(f), cz - r * Math.cos(f));
};
// KEEP THE NEW YARN OFF THE OLD (Eva, Dec 7: "still some clipping from the back"). The knock-over path
// (swing, KO_*) keeps the two yarns on their own sides; this last pass relaxes them apart wherever they
// still come closer than CLEAR (two tube radii and a little air).
const CLEAR = 0.87;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// how far a knocked-over loop's pinned legs have let go, as the new loop is drawn down (q)
const koLet = q => smoothstep(0.3, 1, q);
const letOf = w => (w.slow ? smoothstep(0.3, 0.95, w.q) : koLet(w.q));
// where the fabric stays put (Animation 2) a knocked-over loop waits for the next needle before the new
// loop is drawn down through it: while it waits its legs bow further out (KO_OUT, by how far it is held
// back), and as the new loop is drawn down its sinker loops lean out over the gap (KO_VU), so the new
// yarn passes in front of the old legs rather than through them
const XG = 2.8, TG = 1.3, TR = 0.4, TKX = 0.85, TOX = 1.25, WZ = -2.2, TKN = 1.45, XHI = 0.6, SHX = 3.2, TUCK_PAST = 0.9, GH = 0.5, KO_GIVE = 2.5, GIVE_W = 1.7, KO_OUT = 0.6, KO_VU = 1.2;
// a raised needle's hook (front bed): the new yarn drapes over its ring, a yarn radius and a little out,
// rather than passing through it; inside the bore it is left alone (Eva, Dec 7: "clips through a needle")
function clearHooks(A, hooks) {
  const RIN = N.RI - 0.45, ROUT = N.RO + 0.45, MID = (N.RI + N.RO) / 2, TIPD = N.TIP * 180 / Math.PI;
  for (const p of A) for (const h of hooks) {
    const wx = 1 - smoothstep(N.T / 2 + 0.3, N.T / 2 + 0.5, Math.abs(p.x - h.x)); if (wx <= 0) continue;
    const a = (p.y - p.z) * S45 - h.hu, b = (p.y + p.z) * S45 - N.HB, r = Math.hypot(a, b);
    if (r <= RIN || r >= ROUT || r < 1e-6) continue;
    // (the ring runs from the stem, straight below the centre, round the front to the hook's point)
    const deg = Math.atan2(b, a) * 180 / Math.PI;
    const k = wx * (deg >= -90 ? 1 - smoothstep(TIPD, TIPD + 25, deg) : 1 - smoothstep(0, 25, -90 - deg)); if (k <= 0) continue;
    // (a yarn this needle has not yet caught cannot be in its hook: it goes over)
    const to = h.free || r >= MID ? ROUT : RIN, s = lerp(r, to, k) / r;
    const u = h.hu + a * s, n = N.HB + b * s;
    p.y = (u + n) * S45; p.z = (n - u) * S45;
  }
  return A;
}
const JOIN2 = 1.5 ** 2;                        // within this (squared) of where two yarns meet end to end they are one yarn
function keepClear(newPts, oldPts, hooks = [], join = null) {
  // Relax the two yarns apart where they come closer than CLEAR, each moving half the overlap along the
  // line between them, so whichever side a yarn is on it stays on, and the push grows from nothing as
  // they near (no jumps). The pushes are smoothed along each yarn so the tubes stay round and even.
  const A = clearHooks(yarnPath(newPts), hooks), B = yarnPath(oldPts);
  const dA = A.map(() => new THREE.Vector3()), dB = B.map(() => new THREE.Vector3()), v = new THREE.Vector3();
  const smooth = d => { for (let k = 0; k < 3; k++) { const c = d.map(x => x.clone()); for (let i = 1; i < d.length - 1; i++) d[i].copy(c[i]).multiplyScalar(0.5).addScaledVector(c[i - 1], 0.25).addScaledVector(c[i + 1], 0.25); } };
  for (let it = 0; it < 12; it++) {
    dA.forEach(x => x.set(0, 0, 0)); dB.forEach(x => x.set(0, 0, 0));
    let any = false;
    // (B's points binned in cubes of side CLEAR, so each point of A looks only at its 27 neighbours)
    const key = (x, y, z) => `${x},${y},${z}`, cell = c => Math.floor(c / CLEAR), grid = new Map();
    B.forEach((q, j) => { const k = key(cell(q.x), cell(q.y), cell(q.z)); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(j); });
    A.forEach((p, i) => {
      const cx = cell(p.x), cy = cell(p.y), cz = cell(p.z);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
        const l = grid.get(key(cx + ox, cy + oy, cz + oz)); if (!l) continue;
        for (const j of l) {
          v.subVectors(p, B[j]); const l2 = v.lengthSq(); if (l2 >= CLEAR * CLEAR) continue;
          if (join && p.distanceToSquared(join) < JOIN2 && B[j].distanceToSquared(join) < JOIN2) continue;   // (one yarn, where they meet)
          const d = Math.sqrt(l2); if (d < 1e-4) v.copy(overDir(p)).negate(); else v.multiplyScalar(1 / d);
          const s = 0.5 * (CLEAR - d); any = true;
          dA[i].addScaledVector(v, s); dB[j].addScaledVector(v, -s);
        }
      }
    });
    if (!any) break;
    smooth(dA); smooth(dB);
    const cap = v => (v.lengthSq() > 0.09 ? v.setLength(0.3) : v);
    A.forEach((p, i) => p.add(cap(dA[i]))); B.forEach((q, j) => q.add(cap(dB[j])));
  }
  return { nw: clearHooks(A, hooks), old: B };
}
// ---- the yarn, relaxed round the steel (Eva, Dec 8: "still some clipping ... the yarn is bending at a
// lot of 90-degree angles ... a smoother spline") -------------------------------------------------
// The loop shapes above are built from a few corner points, so a head wrapping a stem or a leg turning
// into the gap bends square. This last pass on a row's yarn rounds those bends and keeps it clear: a few
// rounds of smoothing, each held near the shape the model gave (TETHER, so the choreography stays as
// built), then pushed back out of every needle's steel (stem, hook, latch, rivet: SC from its surface),
// out of the bed, and a yarn's width from every other yarn (YC, the fabric included). The steel is
// described exactly (signed distances in each needle's own frame), so a yarn can lie against a stem or in
// a hook but never inside it.
const YC = 0.86, TETHER = 0.65, RELAX_DS = 0.45, RELAX_IT = 4, RELAX_SM = 8;
// signed distance to a polygon in 2D (negative inside)
const sdPoly = (px, py, Q) => {
  let d = Infinity, s = 1;
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
    const ex = Q[j][0] - Q[i][0], ey = Q[j][1] - Q[i][1], wx = px - Q[i][0], wy = py - Q[i][1];
    const h = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), bx = wx - ex * h, by = wy - ey * h;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= Q[i][1], c2 = py < Q[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
};
// the needle's solid, in its own frame (x across, a along it from the hook's centre, b out of the bed)
const STEM_POLY = [[N.TAIL, -N.H], [-10, -N.H], [-4.2, -(N.RO - N.HB) - 0.02], [0.02, -(N.RO - N.HB)], [0.02, 0], [N.TAIL, 0]];
const sdNeedle = (x, a, b, alpha) => {
  const ax = Math.abs(x);
  // stem and neck (the extrusion's bevel adds a little all round)
  let d = sdBox(sdPoly(a, b, STEM_POLY) - 0.045, ax - (N.T - 0.12) / 2 - 0.06);
  // the hook: a band of the ring from straight below its centre round the front to its point
  const hb = b - N.HB, r = hyp(a, hb); let th = Math.atan2(hb, a);
  let dh;
  if (th >= -Math.PI / 2 && th <= N.TIP) dh = Math.abs(r - (N.RI + N.RO) / 2) - (N.RO - N.RI) / 2;
  else {
    const ca = Math.cos(N.TIP), sa = Math.sin(N.TIP);
    const t = clamp(a * ca + hb * sa, N.RI, N.RO), e1 = hyp(a - ca * t, hb - sa * t);
    const t2 = clamp(-hb, N.RI, N.RO), e2 = hyp(a, hb + t2);
    dh = Math.min(e1, e2);
  }
  d = Math.min(d, sdBox(dh - 0.045, ax - N.TH / 2 - 0.06));
  // the rivet, and the latch on it: blade and spoon
  const da = a - N.PIV.a, db = b - N.PIV.b;
  d = Math.min(d, sdBox(hyp(da, db) - 0.27, ax - (N.T + 0.16) / 2));
  const c = Math.cos(alpha), s = Math.sin(alpha), sl = c * da + s * db, tl = -s * da + c * db, L = N.LATCH_L;
  d = Math.min(d, sdBox(Math.max(Math.abs(sl - (L - 0.2) / 2) - (L - 0.2) / 2, Math.abs(tl) - 0.15), ax - 0.21));
  d = Math.min(d, sdEll(x, sl - (L - 0.05), tl - 0.02, 0.5, 0.675, 0.25));
  // the transfer spring, a blade on each face
  if (Math.abs(a - N.SPRING) < 4.5) d = Math.min(d, sdEll(ax - (N.T / 2 - 0.02), a - N.SPRING, b + 0.95, 0.22, 3.4, 0.5));
  return d;
};
// (an ellipsoid's signed distance, near enough: exact on its axes, a little under elsewhere)
const sdEll = (x, y, z, rx, ry, rz) => {
  const k0 = hyp3(x / rx, y / ry, z / rz), k1 = hyp3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
};
const lengthOf = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; };
// resample a polyline at an even spacing
const resample = (pts, ds) => {
  const n = pts.length; if (n < 2) return pts.map(p => p.clone());
  const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const L = acc[n - 1], m = Math.max(2, Math.ceil(L / ds)), out = [];
  for (let k = 0, j = 1; k <= m; k++) {
    const want = L * k / m; while (j < n - 1 && acc[j] < want) j++;
    const f = (want - acc[j - 1]) / Math.max(1e-9, acc[j] - acc[j - 1]);
    out.push(pts[j - 1].clone().lerp(pts[j], clamp(f)));
  }
  return out;
};
// THE CLOSING ROUNDS of relaxYarns, at the drawn yarn's own spacing. Every rule the drawn yarn keeps is one small push here, and
// they take turns until none is left: two yarns a yarn apart (YD), no bend tighter than the yarn's own radius (two points of one
// yarn a little way along it stay as far from each other as on a circle of radius BR), its points evenly spaced, and every point SC
// from the steel and BED_C from the beds. A push is shared between the two points it is for and averaged over a point's neighbours.
const YD = 0.845, BR = 0.6, SET_DS = 0.25, SET_IT = 120, PAIRS = 8, PAD = 0.35;
function settle(Pt, pinned, fixed, NS, bed, o = {}) {
  const h0 = o.ds && o.ds > SET_DS ? Math.min(o.ds, 0.32) : SET_DS, Y = Pt.length, off = [0], pin = [];
  // lay every yarn out evenly between its pinned points
  Pt.forEach((p, pi) => {
    const pn = pinned[pi], out = [], op = [];
    for (let i0 = 0; i0 < p.length - 1;) {
      let i1 = i0 + 1; while (i1 < p.length - 1 && !pn[i1]) i1++;
      const q = p.slice(i0, i1 + 1), r = q.length > 2 ? resample(q, h0) : (q[0].distanceTo(q[1]) > 1.5 * h0 ? resample(q, h0) : q.map(v => v.clone())), tight = q.length <= 2;
      r.forEach((v, k) => { if (k === 0 && out.length) return; if (k && k < r.length - 1 && out.length && v.distanceTo(out[out.length - 1]) < 0.05) return; out.push(v); op.push(k === 0 || k === r.length - 1 || tight ? 1 : 0); });
      i0 = i1;
    }
    Pt[pi] = out; pin.push(op); off.push(off[pi] + out.length);
  });
  const n = off[Y], X = new Float64Array(n * 3), D = new Float64Array(n * 3), C = new Float64Array(n), W = new Float64Array(n), own = new Int32Array(n);
  Pt.forEach((p, pi) => p.forEach((v, i) => { const k = off[pi] + i; X[k * 3] = v.x; X[k * 3 + 1] = v.y; X[k * 3 + 2] = v.z; W[k] = pin[pi][i] ? 0 : 1; own[k] = pi; }));
  // (two yarns that meet end to end are one yarn: near the join they are not held apart. jn: how many points from the join, and which join)
  const J = [], near0 = (u, v) => u.distanceToSquared(v) < 1e-6;
  for (let a = 0; a < Y; a++) for (let b = a + 1; b < Y; b++) for (const ea of [0, 1]) for (const eb of [0, 1]) if (near0(Pt[a][ea ? Pt[a].length - 1 : 0], Pt[b][eb ? Pt[b].length - 1 : 0])) J.push([a, ea, b, eb]);
  const meets = (k, j) => { for (const [a, ea, b, eb] of J) { let p = -1; if (own[k] === a && own[j] === b) p = (ea ? off[a + 1] - 1 - k : k - off[a]) + (eb ? off[b + 1] - 1 - j : j - off[b]); else if (own[k] === b && own[j] === a) p = (ea ? off[a + 1] - 1 - j : j - off[a]) + (eb ? off[b + 1] - 1 - k : k - off[b]); if (p >= 0 && p < SELF + 2) return true; } return false; };
  const F = []; for (const f of fixed) for (const v of f) F.push(v.x, v.y, v.z); const nf = F.length / 3;
  // (which points are near which: looked up in cubes every PAIRS rounds, with room (PAD) for what moves in between)
  const HS = 8192, G = YD + PAD, G2 = G * G, hk = (a, b, c) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & (HS - 1), fl = v => Math.floor(v / G);
  const fh = new Int32Array(HS).fill(-1), fn = new Int32Array(nf); for (let k = 0; k < nf; k++) { const q = hk(fl(F[k * 3]), fl(F[k * 3 + 1]), fl(F[k * 3 + 2])); fn[k] = fh[q]; fh[q] = k; }
  const head = new Int32Array(HS), next = new Int32Array(n), SELF = Math.ceil(1.5 / h0), chord = Array.from({ length: SELF + 1 }, (_, k) => 2 * BR * Math.sin(Math.min(Math.PI / 2, k * h0 / (2 * BR))));
  let mv = [], fx = [], worst = 0;
  const lists = () => {
    mv.length = 0; fx.length = 0;
    head.fill(-1); for (let k = 0; k < n; k++) { const q = hk(fl(X[k * 3]), fl(X[k * 3 + 1]), fl(X[k * 3 + 2])); next[k] = head[q]; head[q] = k; }
    for (let k = 0; k < n; k++) {
      const x = X[k * 3], y = X[k * 3 + 1], z = X[k * 3 + 2], cx = fl(x), cy = fl(y), cz = fl(z), seen = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const q = hk(cx + a, cy + b, cz + c); if (seen.includes(q)) continue; seen.push(q);
        for (let j = head[q]; j >= 0; j = next[j]) if (j > k && (W[k] || W[j]) && !(own[j] === own[k] && j - k < SELF)) { const dx = x - X[j * 3], dy = y - X[j * 3 + 1], dz = z - X[j * 3 + 2]; if (dx * dx + dy * dy + dz * dz < G2 && !(J.length && own[j] !== own[k] && meets(k, j))) mv.push(k, j); }
        if (W[k]) for (let j = fh[q]; j >= 0; j = fn[j]) { const dx = x - F[j * 3], dy = y - F[j * 3 + 1], dz = z - F[j * 3 + 2]; if (dx * dx + dy * dy + dz * dz < G2) fx.push(k, j); }
      }
    }
  };
  const pair = (a, b, want, full) => {
    const dx = X[a * 3] - X[b * 3], dy = X[a * 3 + 1] - X[b * 3 + 1], dz = X[a * 3 + 2] - X[b * 3 + 2], l2 = dx * dx + dy * dy + dz * dz; if ((!full && l2 >= want * want) || l2 < 1e-12) return;
    const w = W[a] + W[b]; if (!w) return; const d = Math.sqrt(l2), s = (want - d) / d / w, fa = W[a] * s, fb = W[b] * s; if (!full && want - d > worst) worst = want - d;
    D[a * 3] += dx * fa; D[a * 3 + 1] += dy * fa; D[a * 3 + 2] += dz * fa; D[b * 3] -= dx * fb; D[b * 3 + 1] -= dy * fb; D[b * 3 + 2] -= dz * fb; if (W[a]) C[a]++; if (W[b]) C[b]++;
  };
  const apply = r => { for (let k = 0; k < n; k++) { if (C[k]) { let f = r / C[k]; const x = D[k * 3] * f, y = D[k * 3 + 1] * f, z = D[k * 3 + 2] * f, l = hyp3(x, y, z), g = l > 0.12 ? 0.12 / l : 1; X[k * 3] += x * g; X[k * 3 + 1] += y * g; X[k * 3 + 2] += z * g; } } D.fill(0); C.fill(0); };
  // (which needles each point could touch: found once, with room to move)
  const near = new Map(); for (const q of NS) for (let k = Math.floor(q.x - 1.7); k <= Math.floor(q.x + 1.7); k++) { let l = near.get(k); if (!l) near.set(k, l = []); l.push(q); }
  const skip = new Uint8Array(n), IT = o.set || SET_IT, tmp = [], ix = [], pool = Array.from({ length: n }, () => new THREE.Vector3()), v3 = new THREE.Vector3();
  const steel = () => {
    for (let k = 0; k < n; k++) {
      if (!W[k]) continue; if (skip[k]) { skip[k]--; continue; } const l = near.get(Math.floor(X[k * 3])); if (!l) { skip[k] = 3; continue; }
      let clear = 9;
      for (const q of l) {
        v3.set(X[k * 3], X[k * 3 + 1], X[k * 3 + 2]).applyMatrix4(q.Mi); if (v3.y > 2.3 || v3.y < N.TAIL || v3.z > 6.5 || v3.z < -N.H - 0.8 || Math.abs(v3.x) > 1.2) continue;
        const d = sdNeedle(v3.x, v3.y, v3.z, q.alpha); clear = Math.min(clear, d); if (d >= SC) continue; if (SC - d > worst) worst = SC - d;
        for (let it = 0, e = d; it < 3 && e < SC; it++) {
          const h = 1e-3, b0 = e, gx = sdNeedle(v3.x + h, v3.y, v3.z, q.alpha) - b0, gy = sdNeedle(v3.x, v3.y + h, v3.z, q.alpha) - b0, gz = sdNeedle(v3.x, v3.y, v3.z + h, q.alpha) - b0, gl = hyp3(gx, gy, gz); if (gl < 1e-9) break;
          const f = (SC - e) / gl; v3.x += gx * f; v3.y += gy * f; v3.z += gz * f; e = sdNeedle(v3.x, v3.y, v3.z, q.alpha);
        }
        v3.applyMatrix4(q.M); X[k * 3] = v3.x; X[k * 3 + 1] = v3.y; X[k * 3 + 2] = v3.z;
      }
      skip[k] = clear > SC + 0.45 ? 2 : 0;
    }
    if (bed) { tmp.length = 0; ix.length = 0; for (let k = 0; k < n; k++) if (W[k]) { tmp.push(pool[k].set(X[k * 3], X[k * 3 + 1], X[k * 3 + 2])); ix.push(k); } bed(tmp); worst = Math.max(worst, bedWorst); ix.forEach((k, i) => { X[k * 3] = tmp[i].x; X[k * 3 + 1] = tmp[i].y; X[k * 3 + 2] = tmp[i].z; }); }
  };
  // (a zigzag from one point to the next is no shape of the yarn's: the fourth difference takes that out and leaves every real bend)
  const iron = () => {
    for (let pi = 0; pi < Y; pi++) for (let k = off[pi] + 2; k < off[pi + 1] - 2; k++) if (W[k]) for (let a = 0; a < 3; a++) { const i = k * 3 + a; D[i] = -(X[i - 6] - 4 * X[i - 3] + 6 * X[i] - 4 * X[i + 3] + X[i + 6]) / 16; }
    for (let i = 0; i < n * 3; i++) X[i] += D[i]; D.fill(0);
  };
  for (let it = 0; it < IT; it++) {
    if (it % 3 === 0) iron();
    if (it % PAIRS === 0) lists();
    worst = 0;
    // bends and spacing
    for (let pi = 0; pi < Y; pi++) {
      const a0 = off[pi], a1 = off[pi + 1]; let L = 0, m = 0; for (let k = a0; k < a1 - 1; k++) if (W[k] || W[k + 1]) { L += hyp3(X[k * 3 + 3] - X[k * 3], X[k * 3 + 4] - X[k * 3 + 1], X[k * 3 + 5] - X[k * 3 + 2]); m++; }
      let h = m ? L / m : h0; const R0 = o.rest && o.rest[pi]; if (R0) { h *= clamp(R0 / L, 0.9, 1.02); worst = Math.max(worst, 0.2 * (L / R0 - 1.03)); }
      for (let k = a0; k < a1 - 1; k++) if (W[k] || W[k + 1]) pair(k, k + 1, h, true);
    }
    apply(1);
    for (let pi = 0; pi < Y; pi++) { const a0 = off[pi], a1 = off[pi + 1]; for (let j = 2; j < SELF; j++) for (let k = a0; k + j < a1; k++) pair(k, k + j, chord[j], false); }
    apply(1);
    // yarn from yarn
    for (let q = 0; q < mv.length; q += 2) pair(mv[q], mv[q + 1], YD, false);
    for (let q = 0; q < fx.length; q += 2) { const k = fx[q], j = fx[q + 1], dx = X[k * 3] - F[j * 3], dy = X[k * 3 + 1] - F[j * 3 + 1], dz = X[k * 3 + 2] - F[j * 3 + 2], l2 = dx * dx + dy * dy + dz * dz; if (l2 >= YD * YD || l2 < 1e-12) continue; const d = Math.sqrt(l2), s = (YD - d) / d; if (YD - d > worst) worst = YD - d; D[k * 3] += dx * s; D[k * 3 + 1] += dy * s; D[k * 3 + 2] += dz * s; C[k]++; }
    apply(1.3);
    if (it % 2 || it > IT - 5) steel();
    if (it > 12 && it % 2 && worst < 0.012) break;
  }
  Pt.forEach((p, pi) => p.forEach((v, i) => { const k = (off[pi] + i) * 3; v.set(X[k], X[k + 1], X[k + 2]); }));
}
const _ni = new THREE.Matrix4(), _nv = new THREE.Vector3();
// paths: the yarns to relax (each an array of points, replaced in place); fixed: yarns that stay put
// but must be kept clear of; needles: [{ g, x, alpha }]; bed: a bedClearance function or null;
// pin(p): true for a point that must not move (the carrier's eyelet)
// o: { it, ds } — fewer rounds and a coarser last pass for a far-off view (the carrier's)
//    { rest } — each yarn's own length: drawn longer than that, it is drawn in again (a loop swinging off its hook has no more yarn
//    than it had on the hook)
export function relaxYarns(paths, fixed, needles, bed, pin, o = {}) {
  if (PROBE.raw) return paths;
  const P0 = paths.map(p => resample(p, RELAX_DS));
  const Pt = P0.map(p => p.map(v => v.clone()));
  // (o.ends: how much of a yarn's end is held in its place and direction, where it is joined to another's end)
  const hold = o.ends ? Math.round(o.ends / RELAX_DS) : 0;
  const pinned = Pt.map((p, k) => p.map((v, i) => i <= hold || i >= p.length - 1 - hold || (pin ? pin(v, k) : false)));
  const NS = needles.map(n => {
    if (n.g.parent) n.g.parent.updateWorldMatrix(true, false);
    const M = n.g.matrix.clone(); if (n.g.parent) M.premultiply(n.g.parent.matrixWorld);
    return { x: n.x, M, Mi: M.clone().invert(), alpha: n.alpha };
  });
  const FX = fixed;
  const tmp = [];
  // (nothing of a needle reaches further across than its rivet, 0.58 from its middle: each needle is
  // listed in the unit-wide strips across x that it reaches, so a point looks only at its own strip's)
  const NX = 0.6 + SC, strips = new Map();
  for (const n of NS) for (let k = Math.floor(n.x - NX); k <= Math.floor(n.x + NX); k++) { let l = strips.get(k); if (!l) strips.set(k, l = []); l.push(n); }
  const steel = (p) => {
    const l = strips.get(Math.floor(p.x)); if (!l) return;
    for (const n of l) {
      if (Math.abs(p.x - n.x) > NX) continue;
      const q = _nv.copy(p).applyMatrix4(n.Mi);
      if (q.y > 2.0 || q.y < N.TAIL || q.z > 3.0 || q.z < -N.H - 1.5) continue;
      for (let it = 0; it < 8; it++) {
        const d = sdNeedle(q.x, q.y, q.z, n.alpha); if (d >= SC) break;
        const h = 1e-3;
        const gx = sdNeedle(q.x + h, q.y, q.z, n.alpha) - sdNeedle(q.x - h, q.y, q.z, n.alpha);
        const gy = sdNeedle(q.x, q.y + h, q.z, n.alpha) - sdNeedle(q.x, q.y - h, q.z, n.alpha);
        const gz = sdNeedle(q.x, q.y, q.z + h, n.alpha) - sdNeedle(q.x, q.y, q.z - h, n.alpha);
        const gl = Math.hypot(gx, gy, gz); if (gl < 1e-9) break;
        const k = (SC - d) / gl; q.x += gx * k; q.y += gy * k; q.z += gz * k;
      }
      p.copy(q.applyMatrix4(n.M));
    }
  };
  // every yarn point hashed in cubes of side YC (typed arrays, a bucket per cube; the fixed yarn hashed
  // once); pairs closer than YC are pushed apart along the line between them
  const HS = 4096, hk = (x, y, z) => ((Math.floor(x / YC) * 73856093) ^ (Math.floor(y / YC) * 19349663) ^ (Math.floor(z / YC) * 83492791)) & (HS - 1);
  const fpts = [].concat(...FX), fhead = new Int32Array(HS).fill(-1), fnext = new Int32Array(fpts.length);
  fpts.forEach((v, k) => { const h = hk(v.x, v.y, v.z); fnext[k] = fhead[h]; fhead[h] = k; });
  const head = new Int32Array(HS);
  const joins = []; Pt.forEach((p, a) => Pt.forEach((q, b) => { if (b > a) for (const u of [p[0], p[p.length - 1]]) for (const v of [q[0], q[q.length - 1]]) if (u.distanceToSquared(v) < 1e-6) joins.push(u.clone()); }));
  const apart = (ds = RELAX_DS) => {
    const SELF = Math.ceil(2.6 / ds), pts = [], who = [], at = [], mov = [];
    Pt.forEach((p, pi) => p.forEach((v, i) => { pts.push(v); who.push(pi); at.push(i); mov.push(!pinned[pi][i]); }));
    const n = pts.length, next = new Int32Array(n), D = new Float32Array(n * 3), cnt = new Uint8Array(n);
    head.fill(-1);
    for (let k = 0; k < n; k++) { const v = pts[k], h = hk(v.x, v.y, v.z); next[k] = head[h]; head[h] = k; }
    const Y2 = YC * YC;
    for (let ka = 0; ka < n; ka++) {
      const p = pts[ka], cx = Math.floor(p.x / YC), cy = Math.floor(p.y / YC), cz = Math.floor(p.z / YC);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
        const h = (((cx + ox) * 73856093) ^ ((cy + oy) * 19349663) ^ ((cz + oz) * 83492791)) & (HS - 1);
        // other moving yarn (each pair once)
        for (let kb = head[h]; kb >= 0; kb = next[kb]) {
          if (kb <= ka || (!mov[ka] && !mov[kb])) continue;
          if (who[kb] === who[ka] && Math.abs(at[kb] - at[ka]) < SELF) continue;
          const q = pts[kb], dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, l2 = dx * dx + dy * dy + dz * dz;
          if (l2 >= Y2 || l2 < 1e-12) continue;
          if (joins.length && who[ka] !== who[kb] && joins.some(j => p.distanceToSquared(j) < JOIN2 && q.distanceToSquared(j) < JOIN2)) continue;
          cnt[ka]++; cnt[kb]++;
          const d = Math.sqrt(l2), s = (YC - d) / d, fa = mov[kb] ? (mov[ka] ? 0.5 : 1) : 0, fb = mov[ka] ? (mov[kb] ? 0.5 : 1) : 0;
          D[ka * 3] += dx * s * (mov[ka] ? fb : 0) ; D[ka * 3 + 1] += dy * s * (mov[ka] ? fb : 0); D[ka * 3 + 2] += dz * s * (mov[ka] ? fb : 0);
          D[kb * 3] -= dx * s * (mov[kb] ? fa : 0); D[kb * 3 + 1] -= dy * s * (mov[kb] ? fa : 0); D[kb * 3 + 2] -= dz * s * (mov[kb] ? fa : 0);
        }
        // the fixed yarn
        if (!mov[ka]) continue;
        for (let kb = fhead[h]; kb >= 0; kb = fnext[kb]) {
          const q = fpts[kb], dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, l2 = dx * dx + dy * dy + dz * dz;
          if (l2 >= Y2 || l2 < 1e-12) continue;
          cnt[ka]++;
          const d = Math.sqrt(l2), s = (YC - d) / d;
          D[ka * 3] += dx * s; D[ka * 3 + 1] += dy * s; D[ka * 3 + 2] += dz * s;
        }
      }
    }
    // (the mean of its pushes, not their sum: a point with eight neighbours too near was thrown eight times too far, and the
    // yarn tangled; Dec 31)
    for (let k = 0; k < n; k++) if (mov[k] && cnt[k]) { const f = Math.min(1, 1.6 / cnt[k]); pts[k].x += D[k * 3] * f; pts[k].y += D[k * 3 + 1] * f; pts[k].z += D[k * 3 + 2] * f; }
  };
  // (a yarn pushed out onto two faces of a corner leaves a long chord across it between them: each round
  // the yarn is laid out again at an even spacing along itself, so the next push carries the new points
  // round the corner too; the pinned ones go back to their places)
  const even = () => {
    // (each run of free points between two pinned ones, or the ends, is laid out along itself)
    Pt.forEach((p, pi) => {
      const pn = pinned[pi], m = p.length;
      for (let i0 = 0; i0 < m - 1;) {
        let i1 = i0 + 1; while (i1 < m - 1 && !pn[i1]) i1++;
        if (i1 - i0 > 1) {
          const q = p.slice(i0, i1 + 1).map(v => v.clone()), n = q.length, acc = new Float64Array(n);
          for (let i = 1; i < n; i++) acc[i] = acc[i - 1] + q[i].distanceTo(q[i - 1]);
          for (let k = 1, j = 1; k < n - 1; k++) {
            const want = acc[n - 1] * k / (n - 1); while (j < n - 1 && acc[j] < want) j++;
            p[i0 + k].copy(q[j - 1]).lerp(q[j], clamp((want - acc[j - 1]) / Math.max(1e-9, acc[j] - acc[j - 1])));
          }
        }
        i0 = i1;
      }
    });
  };
  const push = () => { Pt.forEach((p, pi) => p.forEach((v, i) => { if (!pinned[pi][i]) steel(v); })); if (bed) Pt.forEach(p => bed(p)); };
  // round the bends: Taubin steps (a Laplacian step in, a slightly larger one out), so a loop held by its
  // legs keeps its size and its arch instead of being drawn toward the chord between them; each point
  // held within teth of the model
  const lap = (steps, ref, teth) => { for (let sm = 0; sm < steps; sm++) { const kk = sm % 2 ? -0.53 : 0.5; Pt.forEach((p, pi) => {
    const m = p.length, pn = pinned[pi], o0 = ref[pi];
    let ax = p[0].x, ay = p[0].y, az = p[0].z;          // (the point before, as it was)
    // (each point is held near the nearest model point, looked for a little either side of the last one
    // found: once a push has stretched one stretch of yarn and even() spread the points again, a point's
    // index no longer names the same place on the model, and holding it to that would ripple the yarn)
    let j = 0;
    for (let i = 1; i < m - 1; i++) {
      const c = p[i], bx = c.x, by = c.y, bz = c.z;
      if (!pn[i]) c.set(bx + kk * ((ax + p[i + 1].x) / 2 - bx), by + kk * ((ay + p[i + 1].y) / 2 - by), bz + kk * ((az + p[i + 1].z) / 2 - bz));
      // (the search runs over the pinned points too, so it keeps pace along a long pinned stretch)
      let best = Infinity;
      for (let k = Math.max(0, j - 3), ke = Math.min(o0.length - 1, j + 8); k <= ke; k++) { const d2 = c.distanceToSquared(o0[k]); if (d2 < best) { best = d2; j = k; } }
      if (!pn[i]) { const o = o0[j], dl = Math.sqrt(best); if (dl > teth) c.sub(o).multiplyScalar(teth / dl).add(o); }
      ax = bx; ay = by; az = bz;
    }
  }); } };
  for (let it = 0; it < (o.it ?? RELAX_IT); it++) {
    lap(RELAX_SM, P0, TETHER);
    // then apart from each other, out of the steel and the bed, and laid out evenly again
    apart();
    push();
    even();
  }
  settle(Pt, pinned, FX, NS, bed, o);
  paths.forEach((p, pi) => { p.length = 0; p.push(...Pt[pi]); });
  return paths;
}
const JA = 0.21, JB = 3.41, JC = 0.7;
const jx = (x0, s) => x0 + P / (2 * Math.PI) * s + JA * P * Math.sin(2 * s);
const jp = (x0, D, s, more = 0) => FB(jx(x0, s), D - (JB + more) * Math.cos(s), JC * Math.cos(2 * s));   // (more: a loop drawn out longer, mm)
const JS = Math.PI / 6;                       // sampling step along s
// the head of a loop in the fabric (s across −3π/8 .. 3π/8) and where its legs are (s = ±π/2)
const jHead = (x0, D) => [-3, -1.6, 0, 1.6, 3].map(k => jp(x0, D, k * Math.PI / 8));
const jThru = (x0, D) => ({ L: jp(x0, D, -Math.PI / 2), R: jp(x0, D, Math.PI / 2) });
// the stretch from wale a's right leg to wale b's left leg (its sinker loop), the depth easing
// from Da to Db; the ends' legs are not included
const jGap = (xa, Da, Db) => { const out = []; for (let s = Math.PI / 2 + JS; s < 1.5 * Math.PI - 1e-6; s += JS) { const f = (s - Math.PI / 2) / Math.PI; out.push(jp(xa, Da + (Db - Da) * f * f * (3 - 2 * f), s)); } return out; };
// half a sinker loop at a course's edge (s from −π to the left leg, or from the right leg to π)
const jEdge = (x0, D, side) => { const out = []; for (let k = 1; k <= 2; k++) out.push(jp(x0, D, side * (Math.PI / 2 + k * JS * 1.5))); return side < 0 ? out.reverse() : out; };
// a flat stand-in for a gap while the yarn still lies on the verge (same count as jGap)
const vergeGap = (xa, xb, ea = 0.35, eb = 0.35) => { const out = []; for (let s = Math.PI / 2 + JS; s < 1.5 * Math.PI - 1e-6; s += JS) { const f = (s - Math.PI / 2) / Math.PI; out.push(NF(lerp(xa + ea, xb - eb, f), 1.3 - 0.85 * Math.sin(f * Math.PI), RY + 0.1)); } return out; };
const sagGap = (A, B) => { const out = []; for (let s = Math.PI / 2 + JS; s < 1.5 * Math.PI - 1e-6; s += JS) { const f = (s - Math.PI / 2) / Math.PI; const p = A.clone().lerp(B, f); p.y -= 0.6 * Math.sin(f * Math.PI); out.push(p); } return out; };
// left leg (through the loop below) -> head -> right leg
const U_DIR = V(0, S45, -S45), N_DIR = V(0, S45, S45);
// (the yarn at a fabric's edge, from the end a of one course round the outside to the end b of the next)
const edgeLoop = (a, b, sd, w = 1) => [0, 30, 60, 90, 120, 150].map(d => { const f = d * D2R, p = a.clone().lerp(b, (1 - Math.cos(f)) / 2); p.x += sd * 1.7 * w * Math.sin(f); return p; });
function legsAndHead(pts, head, thru, spread = 0, sink = 0, out = 0, gap = 0, via = null) {
  // each leg runs in one sweep from the loop below up to the head: no point doubles back
  // (spread: a loop stretched over the hook; its legs bow outward and come straight down in front of
  // the verge before turning back into the gap, clear of the new yarn passing through and over them)
  // (out: how much further out the legs bow, for a knocked-over loop waiting on the new loop's draw-down)
  const drop = (p, s) => { const d = p.clone().addScaledVector(U_DIR, -0.9 * spread).addScaledVector(N_DIR, 0.15 * spread); d.x += s * out; return d; };
  // (sink: how far a loop stacked on another's needle keeps its legs behind that loop's legs)
  // (gap: how far the legs' middles stand out into the gap, past a loop held under this one)
  // (via: { L, R, k } a point each leg passes on its way, k of the way from its usual middle)
  if (thru) { const m = head[0].clone().lerp(thru.L, 0.5).addScaledVector(N_DIR, -sink).addScaledVector(U_DIR, gap); m.x -= spread * 0.3 + out; if (via) m.lerp(via.L, via.k); pts.push(thru.L, m); if (spread > 0) pts.push(drop(head[0], -1)); }
  pts.push(...head);
  if (thru) { const m = head[4].clone().lerp(thru.R, 0.5).addScaledVector(N_DIR, -sink).addScaledVector(U_DIR, gap); m.x += spread * 0.3 + out; if (via) m.lerp(via.R, via.k); if (spread > 0) pts.push(drop(head[4], 1)); pts.push(m, thru.R); }
}

// (the top of a needle's latch, at angle al, at a along the needle)
const latchTop = (a, al) => { const c = Math.cos(al), s = (a - N.PIV.a) / (Math.abs(c) < 1e-3 ? 1e-3 : c); return s < -0.4 || s > N.LATCH_L + 1.2 ? -9 : N.PIV.b + s * Math.sin(al) + 0.45; };
// (over an open latch and, past the spoon's end, down to the stem again a little at a time: a loop does not drop off it at once)
const offLatch = a => { const s = (a - N.PIV.a) / Math.cos(N.A_OPEN), e = N.LATCH_L + 1.1; return s <= e ? latchTop(a, N.A_OPEN) : latchTop(N.PIV.a + e * Math.cos(N.A_OPEN), N.A_OPEN) - 0.4 * (s - e); };
// THE CATCH (Eva, Dec 8: "showing which yarns are being transferred ... from which hook to which other
// hook"). A hook's front is closed, so a receiving hook cannot push into the loop. As on a machine, the
// delivering needle carries the spread loop XU higher than its resting transfer height; the receiving
// needle rises RB past it, under the yarn; the delivering needle drops back XU, laying the yarn down
// behind the receiving hook's tip (τx .50–.56); the receiving needle draws back RB and its hook takes the
// yarn into its throat (.56–.64); then the delivering needle withdraws, out from inside the loop.
// (BX: how far the receiving needle reaches while it holds the loop: far enough that the loop lies a
// yarn's width above the delivering needle's hook as that needle withdraws through it)
const XU = 1.35, RB = 1.6, BX = E.BACK_XFER + 0.5;
const giveE = (F, tx) => {
  // (a back needle that gives its loop away goes on down to its idle place, BACK_IDLE, clear of the front hooks)
  const end = F === NB ? E.BACK_IDLE : 0, top = E.XFER + XU;
  if (tx < 0.10) return 0;
  if (tx < 0.35) return lerp(0, top, ease(seg(tx, 0.10, 0.35)));
  if (tx < 0.50) return top;
  if (tx < 0.56) return lerp(top, E.XFER, ease(seg(tx, 0.50, 0.56)));
  if (tx < 0.64) return E.XFER;
  return lerp(E.XFER, end, ease(seg(tx, 0.64, 0.80)));
};
const takeE = tx => {
  const top = BX + RB;
  if (tx < 0.36) return 0;
  if (tx < 0.48) return lerp(0, top, ease(seg(tx, 0.36, 0.48)));
  if (tx < 0.56) return top;
  if (tx < 0.64) return lerp(top, BX, ease(seg(tx, 0.56, 0.64)));
  if (tx < 0.82) return BX;
  return lerp(BX, 0, ease(seg(tx, 0.82, 0.96)));
};
// a loop moving from a delivering needle (frame F) to a receiving one (frame R), at its transfer time tx
// (lift: how far above a loop already in the receiving hook it lands; xr: where the receiving needle is)
export const moving = (x, F, R, tx, lift = 0, xr = x, wide = xferWide) => {
  const ed = giveE(F, tx), er = takeE(tx), h0 = heldLoop('transfer', tx, ed);
  // (the loop rides the spring as the needle carries it, up and back down to XFER_U, where the other hook holds it)
  const ulS = UV + ed + SPRING_FRONT, h = h0.mode === 'hook' ? h0 : { ...h0, ul: tx <= 0.50 ? Math.max(UV, ulS) : Math.max(XFER_U, ulS) };
  const hk = hkOf(h0), inF = hk > 0 ? headInHook(x, h.ul, HOOKY, F) : null;
  if (hk >= 1) return { head: inF, ed, er, h };
  // the loop goes over to the receiving hook as the delivering needle lays it down (rel); handed to the
  // front it stops wrapping the back needle as that one withdraws, handed to the back it stays wrapped
  // round the front stem a while longer (xferWide)
  const rel = ease(seg(tx, 0.50, 0.56));
  // (where it goes in the receiving hook: behind the tip while that hook is out past it, then in its throat)
  const inR = l => toward(headInHook(xr, UV + Math.min(er, BX) + l, HOOKY, R), x, F === NB ? 1 - ease(seg(tx, 0.745, 0.90)) : wide(tx));
  // (the loop held on the other hook stands well above the stem: its yarn meets the latch out there, and lays it shut as the needle
  // draws back, the latch always on the hook side of it)
  const shut = head => {
    // (as wide as the spoon: the head comes down to its legs either side of the middle)
    const al = [-0.5, 0, 0.5].map(d => { let k = 1; while (k < head.length - 1 && head[k].x < x + d) k++; const a = head[k - 1], b = head[k], q = a.clone().lerp(b, clamp((x + d - a.x) / Math.max(1e-6, b.x - a.x))), z = F === NF ? -q.z : q.z + GAP; return latchBy((q.y + z) * S45 - ed, -1, (q.y - z) * S45, 3.2, 0.15 + 0.27 * smoothstep(-1.5, 0.5, Math.hypot((q.y + z) * S45 - ed - UV - PIV.u, (q.y - z) * S45 - PIV.n) - N.LATCH_L)).alpha; });
    return { ...h, alpha: Math.min(...al) };
  };   // (the loop's two sides, close along the stem, reach the latch before its head does: it is up already as the head comes to it)
  if (h.mode === 'gone') { const head = inR(lift); return { head, ed, er, h: tx < 0.80 ? shut(head) : h }; }
  const spread = clamp((h.ul - UV) / (XFER_U - UV));
  const [cx, hw] = xferSpread(x, xr - x, spread);
  // (riding down the stem it goes over the open latch, and then the hook, a yarn radius clear of them)
  const ride = tx <= 0.5 ? -9 : Math.min(h.crest, N.HB + N.RO + RY);
  // (carried out past the other hook it lies close to the stem; it stands up to that hook's height as it is laid behind it)
  const crest = Math.max(lerp(h.crest, 2.6 - 1.5 * clamp((h.ul - XFER_U) / XU), spread), ride, F === NB ? offLatch(h.ul - UV - ed) + RY : -9);
  const onD = headOnNeedle(cx, h.ul, crest, F, hw);
  if (tx <= 0.50) return { head: inF ? lerpPts(onD, inF, hk) : onD, ed, er, h };
  const head = lerpPts(onD, inR(lift * rel), rel);
  return { head, ed, er, h: shut(head) };
};
// ------------------------------------------------------------------------------------------------
// A ROW OF NEEDLES ON THE FRONT BED, KNITTING ONE COURSE PER PASS
// opts.xs: needle positions; opts.actions(pass) -> action per needle; opts.timing:
//   { mode: 'sync' } every needle on the same τ; the carrier sweeps across during t .27–.53
//   { mode: 'wave', delta, dur, t0 } needle k (in carrier order) starts at t0 + k·delta
// ------------------------------------------------------------------------------------------------
// (round a raised hook, not through it: near the hook the yarn swings from the straight run to its
// place in an arc about the hook's centre, over the hook and down behind its point into the throat;
// Eva, Dec 7: "the active yarn ... clips through a needle when it is being laid down")
const easeHook = (L, T, k, e) => {
  const lin = L.clone().lerp(T, k), hu = UV + e;
  const loc = p => { const a = (p.y - p.z) * S45 - hu, b = (p.y + p.z) * S45 - N.HB; return [Math.hypot(a, b), Math.atan2(b, a)]; };
  const [rL, fL] = loc(L), [rT, fT0] = loc(T);
  const wgt = (1 - smoothstep(2.6, 3.6, Math.max(rL, rT))) * smoothstep(0, 0.15, Math.min(k, 1 - k) * 4);
  if (wgt <= 0) return lin;
  let fT = fT0; while (fT < fL) fT += 2 * Math.PI; if (fT - fL > 1.6 * Math.PI) return lin;
  const f = lerp(fL, fT, k), deg = ((f * 180 / Math.PI) % 360 + 360) % 360;
  const floor = 2.05 * (deg < 150 ? 1 : 1 - smoothstep(150, 205, deg));
  const r = Math.max(lerp(rL, rT, k), floor);
  const a = r * Math.cos(f), b = r * Math.sin(f) + N.HB;
  return lin.lerp(NF(lerp(L.x, T.x, k), hu + a, b), wgt);
};
// A CAST-ON'S COURSE: one yarn laid in two passes, over every other needle and back over the rest (order). Each loop's two feet lie at the
// same depth (at(i).y, less FOOT); the first pass runs on the bed's side of the gap and the second outside it, over the first, so the
// stretch past a needle that is skipped goes behind that needle's loop or in front of it, never through it
const GV = -0.1, FOOT = [3.7, 4.9];
// (in: how far that yarn has gone into the fabric: the first pass then lies back against the bed, and the next row hangs in front of both)
const footAt = (x, y, way, k = 0) => (way > 0 ? V(x, y - FOOT[0] - 0.2 * k, lerp(-1.0, -0.5, k)) : V(x, y - FOOT[1] - 0.2 * k, lerp(-2.3, -1.65, k)));
const laidFeet = (x, y, way, k = 0) => ({ L: footAt(x - 1.25, y, way, k), R: footAt(x + 1.25, y, way, k) });
// (one piece for each loop: the stretch up to it, then the loop; from the yarn's start)
const laidPieces = (order, xs, at) => order.map((i, n) => {
  const half = order.length / 2, way = n < half ? 1 : -1, a = at(i), loop = []; a.legs(loop); if (way < 0) loop.reverse();
  const f0 = footAt(xs[i], a.y, 1, a.k), f1 = footAt(xs[i], a.y, -1, a.k);
  const gap = n === half ? (loop.shift(), [f0, f0.clone().lerp(f1, 0.5).setX(xs[i] + 1.9)]) : n > 0 ? [footAt((xs[i] + xs[order[n - 1]]) / 2, a.y, way, a.k)] : [];
  return [...gap, ...loop];
});
const laidCourse = (order, xs, at, start, end) => [...start.map(p => p.clone()), ...laidPieces(order, xs, at).flat(), footAt(xs[0], at(0).y, -1, at(0).k), end.clone()];
export function knitRow(scene, opts) {
  const xs = opts.xs, NW = xs.length;
  const needles = xs.map(() => makeNeedle(scene, 'front'));
  const backNeedles = opts.back ? xs.map(() => makeNeedle(scene, 'back')) : null;
  const carrier = makeCarrier(scene);
  const tubes = tubePool(scene);
  const mats = { active: yarnMat(PAL.active), passive: yarnMat(PAL.passive), fab: [0, 1, 2, 3, 4, 5, 6, 7].map(k => yarnMat(new THREE.Color(PAL.passive).multiplyScalar(1 - Math.min(k, 4) * 0.11))) };
  const TIPU = EYE_U - 0.4, tipAt = cx => NF(cx, EYE_U, CARRIER_N);
  const row = { needles, backNeedles, carrier, tubes, mats, xs, col: { active: PAL.active, passive: PAL.passive } };

  row.model = (pass, t, st = {}) => {
    const dir = opts.alternate === false ? 1 : (pass % 2 === 0 ? 1 : -1);
    const order = i => dir > 0 ? i : NW - 1 - i;
    const tm = st.timing || opts.timing || { mode: 'sync' };
    const acts = opts.actions ? opts.actions(pass) : xs.map(() => 'knit');
    const wave = st.wave ?? (tm.mode === 'wave');
    const delta = wave ? (tm.delta ?? 0.04) : 0, t0 = wave ? (tm.t0 ?? 0) : 0;
    const dur = wave ? (tm.dur ?? (1 - (NW - 1) * delta)) : 1;
    const tau = xs.map((_, i) => clamp((t - t0 - order(i) * delta) / dur));
    // the carrier crosses needle i at feedT[i]
    // (how far past each end it goes, in needle pitches: beside a held row (opts.meet) it kicks back, once the yarn is in
    // the last hook, to the gap between the two rows)
    const past = sd => (opts.meet === sd ? (sd === dir ? 1.2 : 0.5) : opts.overrun ?? 3), pL = past(-1), pR = past(1);
    const feedT = xs.map((_, i) => wave ? t0 + order(i) * delta + 0.40 * dur : 0.26 + 0.16 * (order(i) + (dir > 0 ? pL : pR)) / (NW - 1 + pL + pR));
    const xAt = tt => {
      if (wave) {
        // (it parks as far past the row as it does when every needle works at once, and the next pass starts from there)
        const ov = opts.overrun ?? 3, k0 = (t0 + 0.40 * dur) / delta, t1 = t0 + 0.40 * dur - delta;
        // (on a short row it would be on its way already as the pass starts: it comes up to the first needle from where it was parked)
        const t2 = (NW + k0) * delta, k = k0 < ov && tt < t1 ? lerp(-ov, -1, tt / t1) : 1 / delta - k0 < NW - 1 + ov && tt > t2 ? lerp(NW, NW - 1 + ov, seg(tt, t2, 1)) : clamp(tt / delta - k0, -ov, NW - 1 + ov);
        const x0 = xs[order(0)];
        return x0 + dir * k * (xs[1] - xs[0]);
      }
      const a = xs[0] - pL * P, b = xs[NW - 1] + pR * P;
      const kick = opts.meet === dir ? -dir * 0.7 * P * ease(seg(tt, 0.44, 0.55)) : 0;
      return (dir > 0 ? lerp(a, b, seg(tt, 0.26, 0.42)) : lerp(b, a, seg(tt, 0.26, 0.42))) + kick;
    };
    const low = st.low ?? -3.4;
    // (a knitting needle waits at the bottom of its stroke while its old loop, knocked over, is let down off
    // it (tm.release, after the carrier reaches the next needle), and only then comes back up to rest: rising
    // sooner, its hook, with the new loop in it, came back up through the old loop still on its way off;
    // Eva, Dec 10)
    const holdTau = i => {
      if (!wave || tm.release == null || acts[i] !== 'knit') return null;
      const j = i + dir;
      if (j < 0 || j >= NW) return null;
      return (feedT[j] + tm.release * dur - t0 - order(i) * delta) / dur;
    };
    const tauOf = (i, ta) => {
      const th = holdTau(i);
      if (th == null || th <= KO_AT || ta < KO_AT) return ta;
      const raw = (t - t0 - order(i) * delta) / dur;
      return raw < th ? KO_AT : Math.min(1, KO_AT + (raw - th));
    };
    const W = xs.map((x, i) => {
      const a = acts[i], ta = tauOf(i, tau[i]);
      const mv = a === 'transfer' ? moving(x, NF, NB, ta, 0, x + BACK_DX) : null;   // (THE CATCH)
      const e = mv ? mv.ed : needleE(a, ta, low);
      const held = mv ? mv.h : heldLoop(a, ta, e, st);
      const knits = a === 'knit' && st.takedown !== false && opts.fabricMoves !== false;
      const k = knits ? ease(seg(ta, 0.86, 1)) : 0;   // take-down for this wale
      const eb = mv ? mv.er + E.BACK_IDLE * (1 - ease(seg(ta, 0.2, 0.36))) : E.BACK_IDLE;
      const Cu = UV + e;
      const takes = (a === 'knit' || a === 'tuck') && !(a === 'knit' && st.takedown === false);
      // (a needle raised to transfer: the yarn comes against the spread loop's side as the carrier reaches that side of it, before the
      // carrier is over the needle: fkA, for the end the carrier comes from)
      const early = wave && a === 'transfer' ? delta * (dir > 0 ? 1.5 : 1.5 + BACK_DX + XHI) / P : 0;
      const fed = t >= feedT[i] - early;
      // (a tuck's hook, half way up, takes the yarn from the side: only once the carrier is clear past it, or the yarn would have to go through its nose)
      const past = wave && a === 'tuck' ? delta * TUCK_PAST / P : 0;
      const fk = fed ? ease(clamp((t - feedT[i] - past) / (wave ? 0.07 * dur : 0.035))) : 0;   // how far the yarn has settled into this hook
      // (fr: how far the needle before it may let its new loop down; tm.release, in units of dur, slows
      // that where the old loop, waiting half swung over, would otherwise drop off in a snap; Eva, Dec 10)
      const fkA = early ? ease(clamp((t - feedT[i] + early) / (0.07 * dur))) : fk;
      const fr = fed ? ease(clamp((t - feedT[i] - past) / (wave ? (tm.release ?? 0.07) * dur : 0.035))) : 0;
      const laidU = a === 'tuck' ? UV + E.TUCK - 1.0 : TIPU;
      const inHook = takes && Cu <= laidU;
      const ih = takes ? ease(clamp((laidU - Cu) / 0.6)) : 0;   // how far the hook has drawn the yarn in
      // q: how far this wale's new yarn has gone into its place in the fabric (with the knock-over), so the
      // take-down that follows only slides the whole fabric along its path
      // (draws: the new loop is pulled down through the old one, even where the fabric itself stays put)
      const draws = a === 'knit' && st.takedown !== false;
      const q = held.mode === 'off' && draws ? ease(clamp((held.kp - 0.5) / 0.5)) : 0;   // once the old head has dropped clear
      return { x, i, a, tau: ta, e, low, gv: wave ? 0.35 : opts.meet ? 1.04 : 1.15, eb, held, mv, k, q, knits, draws, Cu, fed, fk, fkA, fr, slow: holdTau(i) != null, takes, laidU, newU: Math.min(Cu, laidU), newN: lerp(RY + 0.05, HOOKY, ih), inHook, ih, knocked: held.mode === 'off' };
    });
    // one after another (a wave), a loop goes into the fabric only as the carrier feeds the next needle:
    // until then the yarn runs on from it to the carrier, and must stay up on the verge, clear of the
    // next needle's old loop
    // (while it is held up, the old head waits on its swing where it would be at this q: half way, at
    // most, until the new loop can be drawn down through it; kpe, the knock-over the head is drawn at)
    W.forEach((w, i) => {
      const n = W[i + dir], q0 = w.q; w.kpe = w.held.kp ?? 0;
      if (n) w.q = Math.min(w.q, n.fr);
      if (q0 > 0 && w.q < q0) w.kpe = 0.5 + (w.kpe - 0.5) * (w.q / q0);
      w.wait = q0 - w.q;
    });
    // the take-down rollers pull the whole fabric at once: in a wave every knitting wale shares one
    // take-down (their mean, most of it left until the last needles have cast off: pulled down under a loop still on its hook, the
    // fabric tore that loop's head round), so neighbouring wales never shear against each other
    // (opts.drop, the long row under a carriage: later still, as there are many more needles behind the last two)
    // (st.takeUp: a row that never ends, round a cylinder, where each wale is drawn down by how far past the feeder it is)
    if (st.takeUp) W.forEach(w => { w.k = st.takeUp(w); });
    else if (wave) { const kn = W.filter(w => w.knits); if (kn.length) { const km = (kn.reduce((a, w) => a + w.k, 0) / kn.length) ** (opts.drop ? 16 : 4); kn.forEach(w => { w.k = km; }); } }
    return { pass, t, dir, W, cx: xAt(t), tau, acts };
  };

  // (how far the fabric rises in each wale: w.give)
  row.gives = (W, off) => {
    const give0 = W.map(w => { const h = w.held;
      if (w.mv) return XG * clamp((h.ul - UV) / (XFER_U - UV)) * (1 - 0.5 * ease(seg(w.tau, 0.70, 0.92)));   // (a loop spread on the spring, and held out on the other hook)
      if (off && w.a === 'knit') return w.e > 0 ? w.e : -0.97 * w.low * smoothstep(0, -w.low, -w.e); if (w.a === 'tuck') return TG * smoothstep(0, 3.4, -w.e); return w.a === 'knit' ? KO_GIVE * (h.mode === 'off' ? lerp(w.gv, 1, h.kp ?? 1) : h.mode === 'out' ? w.gv * smoothstep(-3.0, 1.2, h.ulN - UV) : 0) * (h.mode === 'off' && !w.draws ? 0 : 1 - smoothstep(0, 1, w.q)) : 0; });
    // (one wale cannot rise alone: it takes its neighbours up with it, less and less the further off they are)
    W.forEach((w, i) => { const g1 = Math.max(...give0.map((g, j) => g * Math.exp(-(((i - j) / GIVE_W) ** 2)))); const g2 = Math.min(g1, lerp(9, 1.4, smoothstep(1, 5, w.e))); const done = w.a === 'tuck' ? smoothstep(0.86, 0.95, w.tau) : smoothstep(0, 0.5, w.q); w.give = off ? g1 : lerp(g2, Math.min(g2, w.a === 'tuck' ? TR : GH), smoothstep(-3, -0.8, w.e) * done); });   // (not up into the stem of a needle that stands out over it, nor into the hook of one that has knitted and is up again)
    // (a held needle's fabric goes on down with the take-down, and its loop is pulled out longer: row.sag, mm in each wale)
    if (row.sag) W.forEach((w, i) => { w.give -= row.sag[i]; });
  };
  // how deep this row's course of an age is at an end (for a row beside it: opts.meet)
  row.depth = (M, side, age) => { row.gives(M.W, false); const w = side < 0 ? M.W[0] : M.W[NW - 1]; return (age - 1 + w.k) * 3.9 + JB - 0.5 - w.give; };
  row.build = (M, st = {}) => riding(st.takedown === false ? 1 - smoothstep(0, 1.8, -Math.min(...M.W.map(w => w.e))) : 0, () => row.shape(M, st));
  row.shape = (M, st = {}) => {
    const { W, dir } = M;
    const HC = st.hc ?? 3.9;
    // the centre depth of a course of this age in the fabric, with its wale's take-down k
    // (the fabric gives: a loop stretched over its hook has no more yarn than it had, so it draws the fabric below it up the gap,
    // KO_GIVE at most, and lets it down again as the new loop comes through)
    const Dc = (age, k, w = null) => (age - 1 + k) * HC + JB - 0.5 - (w ? w.give : 0);
    // (st.fall: how much further down than that a course of the fabric is, mm)
    const Da = (age, w) => Dc(age, w.k, w) + (st.fall ? st.fall(age, w) : 0);
    const off = st.takedown === false;
    row.gives(W, off);
    // THE EDGES: the carrier turns, so every course goes on from the end of the one before it. selvedge(age) is that short length of
    // yarn at the course's first edge: from the older course's end, out round the edge, to its own (age 0: the course being knitted)
    // (opts.meet: at that side this row's courses go on into another row's, over the needles next to these: short rows beside held
    // loops. row.meets(age): how deep that row's course is there, or null where this course has none to go on into)
    const meet = side => (opts.meet === side && row.meets ? age => row.meets(age) : () => null);
    const across = (age, side) => { const d = meet(side)(age); if (d == null) return null; const w = side < 0 ? W[0] : W[NW - 1], D = Dc(age, w.k, w), g = side < 0 ? jGap(w.x - P, d, D) : jGap(w.x, D, d); return side < 0 ? g.slice(g.length >> 1) : g.slice(0, (g.length >> 1) + 1); };
    const SELV = opts.alternate !== false && !opts.edgeIn && opts.fromOut == null;
    const startSide = age => ((age % 2 ? -dir : dir) > 0 ? -1 : 1);
    const edgeEnd = (age, side) => { const w = side < 0 ? W[0] : W[NW - 1], q = jEdge(w.x, Dc(age, w.k, w), side); return side < 0 ? q[0] : q[q.length - 1]; };
    const sw = side => (opts.meet === side ? 0.45 : 1);
    const selvedge = age => { const sd = startSide(age); return edgeLoop(edgeEnd(age + 1, sd), edgeEnd(age, sd), sd, sw(sd)); };
    const joined = (pts, age) => { if (!SELV || meet(startSide(age))(age) != null) return pts; const q = selvedge(age); return startSide(age) < 0 ? [...q, ...pts] : [...pts, ...q.reverse()]; };
    const fabricCourse = age => {
      const pts = [];
      // (edgeIn: an intarsia block's courses end short of the seam, where the next block's courses end too)
      const ein = opts.edgeIn || 0, inward = (q, side) => q.map((v, k) => v.clone().setX(v.x - side * ein * (side < 0 ? 2 - k : k + 1) / 2));
      pts.push(...(across(age, -1) || inward(jEdge(W[0].x, Dc(age, W[0].k, W[0]), -1), -1)));
      W.forEach((w, i) => {
        const D = Da(age, w);
        // (st.longer: how much longer its head and its sinker loop are drawn where the courses lie further apart: [up, down], mm)
        const [up, dn] = st.longer ? st.longer(age, w) : [0, 0];
        if (i > 0) { const v = W[i - 1], l0 = st.longer ? st.longer(age, v)[1] : 0, Dv = Da(age, v); if (!st.longer) pts.push(...jGap(v.x, Dv, D)); else for (let s = Math.PI / 2 + JS; s < 1.5 * Math.PI - 1e-6; s += JS) { const f = (s - Math.PI / 2) / Math.PI, g = f * f * (3 - 2 * f); pts.push(jp(v.x, lerp(Dv, D, g), s, lerp(l0, dn, g))); } }
        for (let s = -Math.PI / 2; s <= Math.PI / 2 + 1e-6; s += JS) pts.push(jp(w.x, D, s, up));
      });
      pts.push(...(across(age, 1) || inward(jEdge(W[NW - 1].x, Dc(age, W[NW - 1].k, W[NW - 1]), 1), 1)));
      return joined(pts, age);
    };
    // the held course: on the needles, then knocked over, then taken down into the fabric
    // (how far a tuck's hook, with both loops in it, has drawn back behind the verge: 0 at rest, 1 well behind)
    const tuckBack = h => smoothstep(UV, UV - 1.2, h.ul);
    // (where the fabric is not taken down, Animation 2, a knocked-over head would stay wrapped over the
    // knock-over edge, right where the resting needle's hook is, and the yarn relaxed out of that steel
    // bunched into a spike over the hook; Eva, Dec 10. The new loop, drawn down through it, draws it down
    // KO_DRAW into the gap, and the new loop's legs cross it that much lower too)
    const dropOf = w => (w.a === 'knit' && w.draws ? KO_DRAW * w.q * (w.knits ? (opts.drop ? 1 - w.k : 0) : 1) : 0);   // (opts.drop: a long row, one needle after another, is taken down only when all of it is knitted)
    const Dn = w => Dc(0, w.k, w) + dropOf(w);
    // (koE: over the hook, and off it until the new loop is drawn down, the old loop's legs lie low over the knock-over edge, under the
    // new yarn's, which cross over them there: EN high, against the old legs' OE)
    const koE = x => (x.knocked ? 1 - smoothstep(0.3, 0.9, x.q) : x.a === 'knit' && x.held.mode === 'out' ? smoothstep(-1.5, 1.2, x.held.ulN - UV) : x.a === 'tuck' ? smoothstep(UV + 5, UV + 1, x.Cu) : 0);
    const EN = 1.4, OE = 0.5, UU = -0.45, UN = 1.5;
    // (only where the needles work one after another: all at once, the loops go over so quickly that they need no such way round)
    const TURN = W.some(w => w.slow) ? 1 : 0, undE = w => (w.a === 'knit' ? TURN * koE(w) : 0);
    const under = (w, pts) => { const k = undE(w); if (k > 0) for (const i of [0, 4]) { const p = pts[i], u = (p.y - p.z) * S45, n = (p.y + p.z) * S45; pts[i] = NF(p.x, lerp(u, UU, k), lerp(n, UN, k)); } return pts; };
    const oldHead = w => {
      const h = w.held;
      if (w.a === 'transfer') return xferHead(w);
      // a tuck: the new yarn comes to lie in the hook beside it, so it makes room toward the stem
      if (w.a === 'tuck') {
        const hk = hkOf(h), stem = headOnNeedle(w.x, h.ul - 0.42 * w.ih, h.crest); if (hk <= 0) return stem;
        // (drawn back behind the verge with the tuck loop, the hook is down in its trick: the loop's ends
        // stay up on the bed's top, over the trick walls, not down beside the stem, where there is no
        // room for a yarn; Eva, Dec 8: the tuck needle clipping)
        const hd = headInHook(w.x, h.ul - 0.42 * w.ih, HOOKY), v = tuckBack(h);
        if (v > 0) for (const i of [0, 4]) { const p = hd[i]; hd[i] = NF(p.x, (p.y - p.z) * S45, lerp((p.y + p.z) * S45, HOOKY + 0.05, v)); }
        return hk < 1 ? lerpPts(stem, hd, hk) : hd;
      }
      const hk = hkOf(h);
      if (hk >= 1) { const hd = headRound(w.x, h.ul, HOOKY), v = off ? tuckBack(h) : 0; if (v > 0) for (const i of [0, 4]) { const p = hd[i]; hd[i] = NF(p.x, (p.y - p.z) * S45, lerp((p.y + p.z) * S45, HOOKY + 0.05, v)); } return hd; }
      if (hk > 0) return lerpPts(headOnNeedle(w.x, UV, h.crest, NF, h.hw ?? 0.5), headRound(w.x, h.ul, HOOKY), hk);
      // knocked over: it drops off the hook into the gap, where it lies as the top course of the fabric
      // (it swings out round the knock-over edge on the way, rather than cutting through the new yarn)
      // (it lands narrow, round the new legs, and opens out to its full width as they settle into the fabric)
      if (h.mode === 'off') {
        const g = lerp(0.6, 1, w.q);
        const fin = jHead(w.x, Dc(1, w.k, w) + dropOf(w)).map(p => { p.x = w.x + (p.x - w.x) * g; return p; });
        // swung round the knock-over edge (about the bend's centre), outward of the new yarn, not
        // straight through it
        const kp = w.kpe ?? h.kp;
        const R = KO_R * Math.sin(Math.PI * kp);
        const FL = KO_FLOOR - w.q;
        const env = smoothstep(0, 0.4, kp) * (1 - smoothstep(0.5, 1, w.q));
        const hwk = lerp(h.hw, KO_HW, smoothstep(0, 0.4, kp) * (1 - smoothstep(0.8, 1, w.q)));
        // (its two ends stay pinned where they left the hook, on the bed side of the new yarn, until the
        // new loop is drawn down: swung with the head, they passed under it and back; Eva, Dec 7)
        // (let down slowly, w.slow, its ends let go as it swings, not after: held at the needle while the
        // crest swung out, the head folded into a box with a hairpin at each end; Eva, Dec 10)
        // (and they spread as they wait: the new loop's own legs are coming down between them)
        const on = under(w, headOnNeedle(w.x, UV, KO_CREST, NF, lerp(HW_OVER, 1.2, smoothstep(0, 0.4, kp)))), pin = w.draws ? 1 - letOf(w) : 0;
        return headOnNeedle(w.x, UV, h.crest, NF, hwk).map((a, i) => {
          // (its ends go down from there over the knock-over edge into the fabric, still behind the new yarn: only the head swings out over it)
          if (TURN && w.draws && i % 4 === 0) { const c = NF((on[i].x + fin[i].x) / 2, 0.6, 0.15); return on[i].clone().lerp(c, 1 - pin).lerp(c.lerp(fin[i], 1 - pin), 1 - pin); }
          return swing(a, fin[i], kp, R, FL, env).lerp(on[i], (TURN && i % 2 ? 0.7 : KO_PIN[i]) * pin);
        });
      }
      return under(w, headOnNeedle(w.x, UV, h.crest, NF, h.hw ?? 0.5));
    };
    // a transferring loop: down the stem, spread on the spring and carried up the gap, over to the back hook and down with it
    const xferHead = w => w.mv.head;
    // (opts.laid: a held course that was laid in two passes, every other needle and back again, as at a cast-on: see laidCourse)
    const laidOld = () => {
      const way = i => (opts.laid.order.indexOf(i) < NW / 2 ? 1 : -1);
      // (these loops hang from their hooks with only their own feet below them, which give less than a fabric does)
      const y = i => JB - Dc(1, W[i].k, W[i]) + GV * W[i].give;
      return laidCourse(opts.laid.order, xs, i => ({ y: y(i), k: W[i].q, legs: pts => { const h = W[i].held, wide = clamp(((h.hw ?? 0.5) - 0.5) / (HW_OVER - 0.5)); legsAndHead(pts, oldHead(W[i]), laidFeet(xs[i], y(i), way(i), W[i].q), wide * (1 - (h.kp ?? 0))); } }), opts.laid.start, edgeEnd(1, -1));
    };
    const oldCourse = () => {
      if (opts.laid) return laidOld();
      const pts = [];
      pts.push(...(across(1, -1) || jEdge(W[0].x, Dc(1, W[0].k, W[0]), -1)));
      W.forEach((w, i) => {
        // the held loop's legs come up from the fabric (through the course below it) to its head
        if (i > 0) pts.push(...jGap(W[i - 1].x, Dc(1, W[i - 1].k, W[i - 1]), Dc(1, w.k, w)));
        const h = w.held, wide = w.a === 'transfer' ? 0 : clamp(((h.hw ?? 0.5) - 0.5) / (HW_OVER - 0.5));
        // knocked over, its legs keep their way down in front of the verge (on the bed side of the new
        // yarn) while the head swings out into the gap, and let go only as the new loop is drawn down
        const ko = h.mode === 'off' && w.draws;
        const sp = wide * (ko ? (1 - letOf(w)) * (1 - 0.7 * smoothstep(0, 0.7, w.kpe ?? 1)) : 1 - (h.kp ?? 0));   // (off the hook, a leg need not bow back round it)
        // (a tuck's loop, its hook drawn back behind the verge: its legs come up over the knock-over edge to it)
        const tb = (w.a === 'tuck' || off) && h.mode === 'hook' ? tuckBack(h) : 0, kl = undE(w);
        const via = tb > 0 ? { L: NF(w.x - TOX, 0.3, 0.45), R: NF(w.x + TOX, 0.3, 0.45), k: tb } : kl > 0 ? { L: NF(w.x - 1.35, 0.35, OE), R: NF(w.x + 1.35, 0.35, OE), k: kl } : null;
        legsAndHead(pts, oldHead(w), jThru(w.x, Dc(1, w.k, w)), sp * (1 - kl), 0, ko ? KO_OUT * Math.max(w.wait ?? 0, 0.6 * smoothstep(0, 0.4, w.kpe ?? 1) * (1 - letOf(w))) : 0, 0, via);
      });
      pts.push(...(across(1, 1) || jEdge(W[NW - 1].x, Dc(1, W[NW - 1].k, W[NW - 1]), 1)));
      return joined(pts, 1);
    };
    // the new course: only the needles the carrier has passed, then up to the carrier
    const newHead = w => {
      if (w.a === 'tuck') {   // (inside the hook's bore, clear of its steel; drawn back behind the verge, its ends come up over the old loop's)
        const hd = headInHook(w.x, w.newU + 0.38 * w.ih, lerp(w.newN, HOOKY + 0.45, w.ih)), v = smoothstep(UV, UV - 1.2, w.newU);
        if (v > 0) for (const i of [0, 4]) { const p = hd[i]; hd[i] = NF(p.x, (p.y - p.z) * S45, lerp((p.y + p.z) * S45, TKN, v)); }
        return hd;
      }
      // pulled down below the verge, the loop's legs leave the hook upward, toward the verge, inside
      // the old loop that is riding over the hook
      const h = headRound(w.x, w.newU, w.newN), q = ease(clamp((UV - w.newU) / 0.8));
      if (q > 0) { h[0].lerp(NF(w.x - 0.95, w.newU + 0.25, w.newN - 0.1), q); h[4].lerp(NF(w.x + 0.95, w.newU + 0.25, w.newN - 0.1), q); }
      return h;
    };
    const knitProgress = w => w.takes ? ease(clamp((UV + 3.0 - w.Cu) / 3.0)) : 0;
    const sag = (A, B) => {
      const mid = A.clone().lerp(B, 0.5); mid.y -= 0.6;
      return [A.clone().lerp(mid, 0.5), mid, mid.clone().lerp(B, 0.5)];
    };
    const overHook = w => [NF(w.x - 1.2, w.Cu - 0.2, N.HB + N.RO + RY * 0.7), NF(w.x + 1.2, w.Cu - 0.2, N.HB + N.RO + RY * 0.7)];
    // (past a transferring needle the float drops low in the gap, under the loop crossing to the back hook;
    // its far end follows the loop over to that hook, BACK_DX to the side, so it stays outside the loop's leg)
    // (a needle raised to transfer stands across the gap under the carrier: the yarn the carrier lays past
    // it goes OVER its stem, clear of its hook, and drops low into the gap only once the needle is nearly
    // home; laid under it, the yarn from the carrier had to cross the raised stem; Eva, Dec 8: the transfer snap)
    // (its end on the receiving needle's side lies beyond that needle, BACK_DX + 1.5 over: at 1.5 it ran
    // along the back needle's stem as the needle rose and withdrew, and the yarn pressed out of it seemed to
    // pass through it; and low, it lies in the middle of the gap, like any float, not by the back bed where
    // that needle withdraws; Eva, Dec 10)
    const xferFloat = w => {
      const xe = w.x + 1.5 + BACK_DX;
      const Z = [-2.6, -2.2], yl = -0.4 + 0.6 * w.give, low = [V(w.x - 1.5, yl, Z[0]), V(xe, yl, Z[1])];   // (and up with the fabric under it)   // (slantwise between the two hooks: behind the front one's nose, in front of the back one's)
      // (it stays up while the front hook is out, comes in over the gap as that hook draws in, and goes down into the gap, in front of
      // the loop now on the back hook, only when the back needle is home with it as well)
      const hi = [NF(w.x - 1.5, XO_U, XO_N), NF(xe + XHI, XO_U, XO_N)], way = [V(w.x - 1.5, 6.3, Z[0]), V(xe + XHI, 6.3, WZ)];   // (way: over the middle of the gap, above both beds' hooks)
      const up = w.tau < 0.5 ? 1 : smoothstep(1.2, 6.5, w.e), under = w.tau < 0.5 ? 0 : smoothstep(0.90, 0.975, w.tau);
      return low.map((p, i) => way[i].lerp(hi[i], up).lerp(p, under));
    };
    const missed = w => (w.a === 'knit' && st.takedown === false ? overHook(w) : w.a === 'transfer' ? xferFloat(w) : opts.back ? FLOAT_MID(w.x).map(p => p.add(V(0, 0.4 + 0.9 * w.give, 0))) : FLOAT(w.x));   // (over the last course's heads, and up with them as the fabric gives)
    const ends = w => {
      if (!w.takes || !w.fed) { const f = missed(w); return [f[0], f[1]]; }
      const h = newHead(w); return [h[0], h[4]];
    };
    const fedW = W.filter(w => w.fed);
    // each fed needle's loop, and the stretch of yarn between it and the fed needle before it (in
    // ascending x); the edge of the previous course and the carrier close the chain
    // once the old loop is knocked over, the new loop's legs are drawn down through it (kp: how far)
    // (its hook drawn back behind the verge, a new loop's legs lie over the knock-over edge: it is from there that they go down into the gap)
    // (a tuck's lie there on top of the old loop's own)
    const edgeBack = w => (w.takes ? smoothstep(UV, UV - 1.2, w.newU) : 0), onEdge = w => { const n = w.a === 'tuck' ? 1.4 : lerp(0.5, EN, undE(w)); const k = w.a === 'tuck' ? 0 : undE(w), u = lerp(0.35, 0.7, k); const xo = w.a === 'tuck' ? TKX : 1.05; return { L: NF(w.x - xo, u, n), R: NF(w.x + xo, u, n) }; };
    const thruNew = (w, h) => lerpThru(lerpThru({ L: h[0], R: h[4] }, onEdge(w), edgeBack(w)), jThru(w.x, Dn(w)), w.q);
    const loops = fedW.map(w => { const c = []; if (w.takes) { const h = newHead(w); const k = edgeBack(w); legsAndHead(c, h, w.knocked || k > 0 ? thruNew(w, h) : null, 0, 0, 0, 0, k > 0 ? { ...onEdge(w), k } : null); } else c.push(...missed(w)); return c; });
    const lifted = (g, k) => { if (k > 0) g.forEach(p => p.addScaledVector(N_DIR, KO_VN * k * 1.3).addScaledVector(U_DIR, KO_VN * k * 0.9)); return g; };
    const gaps = fedW.map((w, j) => {
      if (j === 0) return [];
      const a = fedW[j - 1], xm = (a.x + w.x) / 2;
      const A = ends(a)[1], B = ends(w)[0];
      const wc = Math.max(Math.min(knitProgress(a), knitProgress(w)), Math.max(knitProgress(a), knitProgress(w)) * 0.6);
      const kk = (a.k + w.k) / 2;
      // a needle that misses: the yarn leaves the verge well short of it, clear of its loop, to float past
      // taken down, it follows the course below it (one course height above it, at each end's own pace)
      // (and on the side of the receiving needle shorter still, where the float beside it ends)
      const vg = vergeGap(a.x, w.x, a.takes ? 0.35 : a.a === 'transfer' ? SHX : 1.6, w.takes ? 0.35 : 1.6), jg = jGap(a.x, Dn(a), Dn(w));
      // (the half on a knocked-over side lies fully in the fabric, behind that side's old loop; only the far
      // half rises to the verge, from the bottom of the sinker loop)
      const lo = a.q > w.q, G = vg.map((_, i) => { const f = (i + 1) / (vg.length + 1), g = lo ? clamp((f - 0.5) / 0.5) : clamp(f / 0.5); return g * g * (3 - 2 * g); });
      // (up over the old loop's legs from the moment that loop is over the hook, not only once it is off it)
      lifted(vg, Math.max(koE(a), koE(w)));
      const verge = vg.map((p, i) => p.clone().lerp(jg[i], lerp(a.q, w.q, G[i])));
      // (where the fabric stays put, the half being drawn down leans out over the gap on its way, in
      // front of the old loop's legs: KO_VU)
      const lean = x => (x.knocked && !x.knits ? 4 * x.q * (1 - x.q) : 0);
      verge.forEach((p, i) => p.addScaledVector(U_DIR, KO_VU * Math.max(lean(a) * (1 - G[i]), lean(w) * G[i])));
      // (and that half stays there while the next needle is still drawing its yarn down: the straight
      // run toward that hook only bends the far half)
      const sg = sagGap(A, B);
      return verge.map((p, i) => sg[i].clone().lerp(p, Math.max(wc, lo ? a.q * (1 - G[i]) : w.q * G[i])));
    });
    const onLine = (p, A, B) => { const ab = B.clone().sub(A), k = clamp(p.clone().sub(A).dot(ab) / Math.max(1e-6, ab.lengthSq())); return A.clone().addScaledVector(ab, k); };
    const tip = tipAt(M.cx);
    // (straight up from the eyelet: points close above it, so the curve does not bulge past it on the way)
    const up = [1.2, 3, 8, opts.upTo ?? 26].map(h => tip.clone().add(V(0, h, 0)));
    // (opts.fromOut: how far past the end needle the yarn's tail starts; short rows beside held needles
    // keep it in the gap next to their own end, not out among the held needles)
    // (at a row's real edge it comes up from the end of the course before; as this course joins the fabric it settles into the edge)
    const fo = (opts.fromOut ?? 1.1) * P, from = NF(dir > 0 ? xs[0] - fo : xs[NW - 1] + fo, 0.5, RY + 0.3), tail = [];
    if (opts.laid) from.set(xs[0] - fo, 0.6, -2.4);   // (on the gap side of the yarn that runs to the gripper)
    if (SELV) {
      const [a, a1, , m] = selvedge(0), l = a.clone().lerp(tip, 0.4);
      // (with no loop drawn through, it goes up from the edge to the end needle's hook in one sweep)
      if (off) { const w = dir > 0 ? W[0] : W[NW - 1], h = overHook(w)[dir > 0 ? 0 : 1]; a1.copy(a).lerp(h, 0.2).x -= dir * 0.8; m.copy(a).lerp(h, 0.45).x -= dir * 1.2; }
      from.lerp(l, 1 - ease(seg(M.t, 0, 0.2))).lerp(m, ease(seg(M.t, 0.86, 0.985))); tail.push(a, a1.lerp(a.clone().lerp(from, 0.3), 1 - ease(seg(M.t, 0.02, 0.2))));
    }
    // (beside a held row the end of the yarn stands in the gap between the two rows, clear of the held needle and its loop)
    const keep = a => { if (!opts.meet) return; const sd = opts.meet, x0 = (sd < 0 ? xs[0] : xs[NW - 1]) + sd * P / 2; a.forEach(p => { if ((p.x - x0) * sd > 0) p.x = lerp(x0, p.x, ease(seg(M.t, 0.86, 0.985))); }); };
    keep(tail); keep([from]);
    // beyond the end needles, the yarn to the carrier (or from the cone) first lies over the verge
    // like a gap, so it clears the edge loop's legs; while the needle is still feeding it runs straight
    if (fedW.length) {
      const edge = (w, side, anchor) => {
        const kk = w.k, g = side < 0 ? lerpPts(lifted(vergeGap(w.x - P, w.x), undE(w)), jGap(w.x - P, Dc(0, kk), Dn(w)), w.q).slice(2)
          : lerpPts(lifted(vergeGap(w.x, w.x + P), undE(w)), jGap(w.x, Dn(w), Dc(0, kk)), w.q).slice(0, 3);
        const e = side < 0 ? loops_[0] : loops_[1];
        return g.map(p => onLine(p, anchor, e).lerp(p, knitProgress(w)));
      };
      const f0 = fedW[0], f1 = fedW[fedW.length - 1];
      const loops_ = [loops[0][0] ?? NF(f0.x, 0.5, RY), loops[loops.length - 1][loops[loops.length - 1].length - 1] ?? NF(f1.x, 0.5, RY)];
      // (only at the row's real ends: elsewhere the carrier is still on its way)
      if (f0 === W[0] && f0.takes && loops[0].length) gaps[0] = edge(f0, -1, dir > 0 ? from : tip);
      if (f1 === W[NW - 1] && f1.takes && loops[loops.length - 1].length) loops[loops.length - 1].push(...edge(f1, 1, dir > 0 ? tip : from));
    }
    // a needle the carrier has only just passed: its loop, and the stretch reaching it, ease from the
    // straight run (from the yarn before it to the carrier) down into its hook, so nothing snaps
    const ease_ = (arr, A, k, w) => arr.map(p => (w && w.a === 'tuck' ? easeHook(onLine(p, A, tip), p, k, w.e) : onLine(p, A, tip).lerp(p, k)));
    const order_ = fedW.map((_, j) => j);
    if (dir < 0) order_.reverse();
    for (const j of order_) {
      const w = fedW[j];
      if (w.fk >= 1) continue;
      const near = dir > 0 ? 0 : 1, easeEnds = (arr, A) => (w.fkA === w.fk ? ease_(arr, A, w.fk, w) : arr.map((p, i) => ease_([p], A, i === near ? w.fkA : w.fk, w)[0]));
      if (dir > 0) {
        const A = j > 0 && loops[j - 1].length ? loops[j - 1][loops[j - 1].length - 1] : from;
        gaps[j] = ease_(gaps[j], A, w.fkA, w); loops[j] = easeEnds(loops[j], A);
      } else {
        const A = j < fedW.length - 1 && loops[j + 1].length ? loops[j + 1][0] : from;
        loops[j] = easeEnds(loops[j], A); if (j + 1 < gaps.length) gaps[j + 1] = ease_(gaps[j + 1], A, w.fkA, w);
        if (j === 0 && gaps[0].length) gaps[0] = ease_(gaps[0], A, w.fk, w);
      }
    }
    const parts = fedW.map((_, j) => [...gaps[j], ...loops[j]]);
    // (how much longer than a stitch each new loop is laid: that much is drawn out of it again, as the cam draws every loop the same)
    const spare = LW => parts.reduce((a, p, j) => a + (fedW[j].takes && p.length > 1 ? Math.max(0, lengthOf(p) - LW) : 0), 0);
    const newPts = parts.flat();
    // (the straight run to the carrier is laid as a row of points on its line, so the smoothed yarn stays
    // on that line: a lone long span bows, and would snap straight the moment the next needle takes the yarn)
    const run = (A, B) => { const n = Math.floor(A.distanceTo(B)); return Array.from({ length: Math.max(0, n - 1) }, (_, i) => A.clone().lerp(B, (i + 1) / n)); };
    // (nothing taken yet by the end needle: the yarn to it is laid as a straight run too)
    if (newPts.length && !(dir > 0 ? fedW[0] : fedW[fedW.length - 1]).takes) { if (dir > 0) newPts.unshift(...run(from, newPts[0])); else newPts.push(...run(newPts[newPts.length - 1], from)); }
    keep(newPts);
    if (dir > 0) newPts.unshift(...tail, from), newPts.push(...run(newPts[newPts.length - 1], tip), tip, ...up);
    else newPts.unshift(...up.slice().reverse(), tip, ...run(tip, newPts[0] || from)), newPts.push(from, ...tail.reverse());
    const oldPts = oldCourse(), KC = keepClear(newPts, oldPts, M.W.filter(w => w.e > 2).map(w => ({ x: w.x, hu: UV + w.e, free: !(w.fed && w.fk >= 1) })), SELV ? edgeEnd(1, startSide(0)) : null);
    if (SELV) { const ends = [[KC.nw, newPts], [KC.old, oldPts]]; ends.forEach(([d, p]) => { d[0].copy(p[0]); d[d.length - 1].copy(p[p.length - 1]); }); }
    return {
      spare, joined: SELV, fabric: [2, 3, 4, 5, 6, 7, 8, 9].slice(0, row.courses ?? opts.courses ?? 5).map(fabricCourse), old: KC.old, nw: KC.nw,
      oldHead: W.map(oldHead), newHead: W.map(w => (w.fed && w.takes ? newHead(w) : null)), tip,
    };
  };

  row.draw = (M, st = {}) => {
    M.W.forEach((w, i) => needles[i].place(w.x, w.e, w.held.alpha));
    if (backNeedles) M.W.forEach((w, i) => backNeedles[i].place(w.x + BACK_DX, w.eb, N.A_OPEN));
    const tip = tipAt(M.cx);
    carrier.position.copy(tip);
    const Y = row.build(M, st);
    // (st.noOld: the needles are empty, as at a cast-on, so there is no held course to draw or to clear)
    if (st.noOld) Y.old = [];
    const hand = st.handover === false ? 0 : ease(seg(M.t, 0.975, 1));
    mats.active.color.set(row.col.active).lerp(new THREE.Color(row.col.passive), hand);
    mats.active.emissive.copy(mats.active.color);
    // (close up, the new and old yarn are relaxed round the steel and each other: relaxYarns)
    const relax = opts.relax ?? !opts.yarn;
    // (the fabric is drawn along its smoothed path, so that is what the relaxed yarn keeps clear of)
    if (relax) Y.fabric = Y.fabric.map(p => yarnPath(p));
    // (the held course has the length of a course in the fabric)
    const OL = relax && Y.fabric.length ? lengthOf(Y.fabric[opts.meet ? 1 : 0]) * (opts.meet ? 0.985 : 1) : null;   // (beside a held row the two edges differ, and every other course is alike)
    if (relax) {
      let root = scene; while (root.parent) root = root.parent;
      // (row.neighbours: another row's needles beside this one, which this row's yarn must also clear)
      const ns = [...needles, ...(backNeedles || []), ...(row.neighbours || [])].map(n => ({ g: n.g, x: n.x, alpha: n.latch.rotation.x }));
      relaxYarns(st.noOld ? [Y.nw] : [Y.nw, Y.old], [...Y.fabric.slice(0, 2), ...(row.neighbourYarns || [])], ns, bedClearance(root), (p, k) => k === 0 && (p.distanceToSquared(tip) < 0.05 || (p.y > tip.y + 0.4 && Math.hypot(p.x - tip.x, p.z - tip.z) < 0.3)), { ...opts.relaxOpts, rest: [OL ? lengthOf(Y.nw) - Y.spare(OL / M.W.length) : null, OL ?? opts.laid?.rest], ends: Y.joined ? 0.9 : 0 });
    }
    if (st.paths) return Y;                                   // (another view draws them: round a cylinder, mountCirc3D)
    const yo = relax ? { ...opts.yarn, raw: true } : opts.yarn;
    // (row.blocks: { at: [x …], gap, on, tips: [V …], mats: [{ active, passive }, …] }, a course in several yarns, as in intarsia. Each block's
    // yarn turns up into its next course at the block's own edge, half way between two needles: `gap` is how far either side of the middle.
    // on: the block being knitted; the others' yarns go up from their last stitch to their carriers' tips.
    // row.plate: { active, passive }, a second yarn in the same stitches, lying behind the first)
    const B = row.blocks, PL = row.plate, yo2 = { ...yo, raw: true };
    const cutBlocks = (q0, k) => {
      const q = relax ? q0 : yarnPath(q0), r = q[0].x < q[q.length - 1].x ? q : q.slice().reverse(), out = [];
      // (where the course passes the middle between two blocks, and from there back along the yarn: its x alone is no measure, a loop's legs
      // lean over it. L: the length up to each point)
      const L = [0]; for (let i = 1; i < r.length; i++) L.push(L[i - 1] + r[i].distanceTo(r[i - 1]));
      const all = L[L.length - 1], pt = l => { const f = L.findIndex(v => v > l), i = f < 0 ? r.length - 1 : Math.max(1, f); return r[i - 1].clone().lerp(r[i], (l - L[i - 1]) / ((L[i] - L[i - 1]) || 1)); };
      const cut = B.at.map(x => { const i = r.findIndex((p, m) => m > 0 && p.x > x); return i < 0 ? null : L[i - 1] + (L[i] - L[i - 1]) * clamp((x - r[i - 1].x) / ((r[i].x - r[i - 1].x) || 1)); });
      for (let j = 0; j <= B.at.length; j++) {
        // (the yarn being laid runs on to its own carrier)
        const free = q => k === 0 && j === B.on && M.dir * q > 0, c0 = j ? cut[j - 1] : 0, c1 = j < B.at.length ? cut[j] : null;
        const lo = !j || free(-1) ? 0 : c0 == null ? all : c0 + B.gap, hi = c1 == null || free(1) ? all : c1 - B.gap;
        if (hi - lo < 1) { out.push([]); continue; }
        out.push([pt(lo), ...r.filter((p, i) => L[i] > lo + 0.02 && L[i] < hi - 0.02).map(p => p.clone()), pt(hi)]);
      }
      return out;
    };
    const courses = B && [Y.nw, Y.old, ...Y.fabric].map((q, k) => cutBlocks(q, k));
    if (B) {
      const ends = courses.map(c => c.map(o => [o[0], o[o.length - 1]])), inner = (j, s) => (s ? j < B.at.length : j > 0), side = q => (M.dir * q > 0 ? 1 : 0);
      // (below the last course drawn the fabric goes on as it began: where the next one down would end, two courses under the one before)
      if (ends.length > 3) ends.push(ends[ends.length - 2].map(e => e.map(p => p && p.clone().add(V(0, -2 * 3.9, 0)))));
      // (q goes on from the end of o, in one curve with its last few millimetres)
      const add = (o, s, q) => {
        if (!s) o.reverse();
        let i = o.length - 1, a = 0; while (i > 1 && a < 3) { a += o[i].distanceTo(o[i - 1]); i--; }
        const e = yarnPath([...o.slice(i), ...q], { ds: 0.3, smooth: 3 }); o.length = i; o.push(...e);
        if (!s) o.reverse();
      };
      courses.forEach((c, k) => c.forEach((o, j) => {
        if (o.length < 2) return;
        const s = side(k % 2 ? 1 : -1), d = ends[k + 1]?.[j]?.[s];           // (where this course starts: at the end of the one before it)
        // (until this block's first needle has taken it, its yarn hangs from the carrier, where it waited: it has nothing to do with the
        // last hook of the block before)
        let hang = 0;
        if (k === 0 && j === B.on && inner(j, s)) {
          const sm = B.at[s ? j : j - 1], into = s ? -1 : 1, nx = sm + into * P / 2, w = M.W.reduce((a, v) => (Math.abs(v.x - nx) < Math.abs(a.x - nx) ? v : a)), g = hang = 1 - w.fk;
          if (g > 0) o.forEach(p => { if (p.y > Y.tip.y) return; const c = g * smoothstep(0.9, 1.6, (nx - p.x) * into); p.x = lerp(p.x, sm + into * (B.gap - 0.32), c); p.z = lerp(p.z, Y.tip.z, c); });
        }
        const rise = (k === 0 && j !== B.on ? 1 - s : k === 1 && !ends[0][j][0] ? 1 - s : null);
        // (the block's edge: from the end of the last course the yarn goes on down and out, turns up in the space between the two blocks,
        // and comes round into this one)
        const up = (p, sd, H, q) => q.map(([x, y]) => V(p.x + sd * (x > 1.01 || y < 2 ? x : x - lerp(0.6, 0.7, hang) * smoothstep(5, 8, H)), p.y + (y > 1.3 ? y - 3.9 + H : y), p.z));
        if (d && inner(j, s)) { const e = o[s ? o.length - 1 : 0]; add(o, s, [...up(d, s ? 1 : -1, e.y - d.y, [[0, 0], [0.38, -0.16], [0.75, 0.05], [0.92, 0.5], [0.92, 1.2], [1, 2.7], [0.85, 3.6]]).map((p, m) => { p.z = lerp(d.z, e.z, (m / 7) ** (6 - 5 * hang)); return p; })].reverse()); }
        if (rise != null) {
          const l = o.length - 1, e = o[rise ? l : 0], t = B.tips[j], sd = rise ? 1 : -1, w = e.clone().sub(o[rise ? l - 2 : 2]).normalize(), hi = smoothstep(0, 4, e.y), up2 = smoothstep(3, 6, e.y), p1 = e.clone().addScaledVector(w, 0.45 - 0.27 * hi + 0.4 * up2), p2 = p1.clone().add(V(sd * (0.36 * (1 - hi) + 0.3 * up2), 0.28 + 0.1 * up2, -0.2)), p3 = p2.clone().add(V(sd * (0.12 * (1 - hi) + 0.3 * up2), 0.7 + 0.6 * up2, 0));
          const go = [p1, p2, p3, ...[0.2, 0.4, 0.6, 0.8].map(f => p3.clone().lerp(t, f).add(V(sd * 0.1 * (1 - f), 0, 0)))];
          // (hy: how high that needle's hook is; lower down the yarn lies along the hook a little further before it turns up)
          // (while its last needle is still up, a block's yarn runs straight from that hook to its own carrier, as it did when the carrier
          // stopped there; it comes to turn up at the block's edge as the needle goes down)
          if (up2 > 0) {
            if (!rise) o.reverse();
            const nx = B.at[rise ? j : j - 1] - sd * P / 2, hw = M.W.reduce((a, v) => (Math.abs(v.x - nx) < Math.abs(a.x - nx) ? v : a)), hy = NF(0, hw.newU, hw.newN).y; let n = o.length - 1; while (n > 1 && (o[n].x - nx) * sd > 0) n--;
            while (n < o.length - 1 && (o[n].x - nx) * sd <= lerp(0.95, 0.62, smoothstep(5.7, 6.7, hy))) n++; if (n < o.length - 1) n--;
            go.unshift(...o.splice(n + 1)); const A = o[n], Lg = [0]; [...go, t].forEach((p, i, q) => Lg.push(Lg[i] + p.distanceTo(i ? q[i - 1] : A)));
            go.forEach((p, i) => { const f = Lg[i + 1] / Lg[Lg.length - 1]; p.lerp(A.clone().lerp(t, f).add(V(sd * 0.13 * Math.sin(Math.PI * f ** 0.4), 0, 0)), up2); });   // (bowed a little, clear of the hook's side)
            if (!rise) o.reverse();
          }
          add(o, rise, [...go, ...[0, 1.2, 3, 8, opts.upTo ?? 26].map(h => t.clone().add(V(0, h, 0)))]);
        }
      }));
    }
    const gone = M.W.reduce((a, w) => a + w.k, 0) / M.W.length, nF = Y.fabric.length;
    // (the last course drawn fades out: in a block's colour that takes a yarn material of its own)
    const fading = q => { const m = (q.last ??= q.passive.clone()); m.color.copy(q.passive.color); m.emissive.copy(q.passive.emissive); m.transparent = gone > 0; m.opacity = 1 - gone; return m; };
    const put = (name, pts, mat, shade, k) => (B ? courses[k] : [pts]).forEach((q, j) => {
      const nm = name + (B ? '.' + 'abcdefgh'[j] : ''), m = !B ? mat : shade === 'last' ? fading(B.mats[j]) : B.mats[j][shade === 'active' ? 'active' : 'passive'];
      if (q.length < 2) { tubes.hide(nm); return; }
      if (PL) { const base = (relax ? q : yarnPath(q)).map(p => p.clone()); bedClearance(rootOf(scene))(base); const [a, b] = platePair(base); const yp = { ...yo2, asIs: true }; tubes.set(nm, a, m, PLATE_R, yp); tubes.set(nm + '.z', b, shade === 'active' ? PL.active : shade === 'last' ? fading(PL) : PL.passive, PLATE_R, yp); }
      else { tubes.set(nm, q, m, B ? YR * 0.82 : undefined, B ? yo2 : yo); tubes.hide(nm + '.z'); }
    });
    for (const id in tubes.all) { const b = /\.([a-h])$/.exec(id); if (!!b !== !!B || (b && b[1].charCodeAt(0) - 97 > B.at.length)) tubes.hide(id); }
    put('new', Y.nw, mats.active, 'active', 0);
    put(row.oldName || (B ? 'held' : 'old'), Y.old, mats.passive, 'passive', 1);
    for (const id of ['old', 'held']) if (id !== (row.oldName || (B ? 'held' : 'old'))) for (const q of ['', '.z']) tubes.hide(id + q);
    // (row.knitted: how many courses this row has knitted since it began, so that each course keeps its own name as it goes down)
    const b0 = row.knitted ?? 0;
    Y.fabric.forEach((pts, k) => put('fab' + (k - b0), pts, mats.fab[k], k === nF - 1 && opts.meet == null ? 'last' : 'fab', k + 2));
    for (const id in tubes.all) { const m = /fab(-?\d+)/.exec(id); if (m && (+m[1] < -b0 || +m[1] >= Y.fabric.length - b0)) tubes.hide(id); }
    // (the fabric moves down one course a pass: the last one drawn fades out as it goes, instead of going out at once)
    const last = mats.fab[Y.fabric.length - 1];
    if (last && opts.meet == null) { last.transparent = gone > 0; last.opacity = 1 - gone; if (gone >= 1) for (const id in tubes.all) if (id.split('.')[0] === 'fab' + (nF - 1 - b0)) tubes.hide(id); }
    return Y;
  };
  return row;
}

// latch words for a label
export function latchWord(alpha, tau, action = 'knit') {
  if (alpha < N.A_CLOSED + 0.08) return 'latch: shut';
  if (alpha > N.A_OPEN - 0.08) return 'latch: open';
  const opening = tau < (action === 'transfer' ? 0.5 : action === 'tuck' ? 0.48 : 0.28);
  return opening ? 'latch: opening' : 'latch: closing';
}
export const GEOM = { N, UV, HOOKY, PIV, TIP, E, LEN, LAID_BACK };

// ------------------------------------------------------------------------------------------------
// §2b · ANIMATION 1 IN 3D — the knit cycle on a row of needles, and the same moment cut open
// el: the [data-km="cycle"] figure. hooks.state: { stitch, takedown }. Returns { draw(t) }.
// ------------------------------------------------------------------------------------------------
export function mountCycle3D(el, hooks) {
  onRedraw(hooks);
  const mainHost = el.querySelector('[data-km3d="cycle-main"]'), cutHost = el.querySelector('[data-km3d="cycle-cut"]');
  if (!mainHost) return null;
  const NW = 9, MID = 4;
  const xs = Array.from({ length: NW }, (_, i) => (i - MID) * P);
  const scene = new THREE.Scene();
  const ground = groundColour();
  scene.background = new THREE.Color(ground);
  scene.fog = new THREE.Fog(ground, 70, 130);
  lights(scene);
  const bed = makeBed(scene, xs, { cutX: 0.62 });
  const ghostMat = new THREE.MeshStandardMaterial({ color: PAL.bed, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const back = makeBed(scene, xs, { bed: 'back', mat: ghostMat });
  back.group.visible = false;
  const row = knitRow(scene, { xs, timing: { mode: 'sync' } });

  // the 3/4 view, as in the reference drawings: down onto the row from the front, the gap behind
  const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 400);
  // side: the same row seen end-on, cut open through the middle needle (everything nearer removed),
  // so the one 3D view also gives the textbook side profile (Eva, Dec 6: the separate cut panel went)
  const VIEWS = { three: { pos: V(25, 37.2, 43.2), tgt: V(0, 1.6, -3) }, wide: { pos: V(42, 46, 66), tgt: V(0, 1, -3) }, side: { pos: V(62, 2.5, -4.5), tgt: V(0, 0.5, -4.5) } };
  const CUT = new THREE.Plane(V(-1, 0, 0), 0.62);
  let side = false;
  const main = makeView(mainHost, cam, {
    before: () => { bed.mat.opacity = 1; bed.cap.visible = side; },
    after: () => { bed.cap.visible = false; },
  });
  const controls = new OrbitControls(cam, mainHost.querySelector('canvas'));
  controls.enableDamping = false; controls.minDistance = 10; controls.maxDistance = 140; controls.enablePan = false;
  const setView = name => { const v = VIEWS[name]; cam.position.copy(v.pos); controls.target.copy(v.tgt); controls.update(); side = name === 'side'; main.clip = side ? [CUT] : []; };
  setView('three');
  // the cut: looking along the row from the right, everything right of the middle needle removed
  const cam2 = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  cam2.position.set(80, 0.5, -4.5); cam2.lookAt(0, 0.5, -4.5);
  const cut = cutHost && makeView(cutHost, cam2, {
    ortho: { half: 14.5 }, clip: [new THREE.Plane(V(-1, 0, 0), 0.62)],
    before: () => { bed.mat.opacity = 1; bed.cap.visible = true; },
    after: () => { bed.cap.visible = false; },
  });
  let pass = 0, lastT = null, lastDraw = 0;
  const st = hooks.state || {};
  const api = { pass: () => pass, view: setView, back: on => { back.group.visible = on; }, wave: on => { st.wave = on; },
    look: (p, q) => { cam.position.set(...p); controls.target.set(...q); controls.update(); } };   // (for screenshots and the gate)
  controls.addEventListener('change', () => { if (hooks.redraw && performance.now() - lastDraw > 30) hooks.redraw(); });

  api.draw = t => {
    lastDraw = performance.now();
    if (lastT != null) { if (t < lastT - 0.5) pass++; else if (t > lastT + 0.5) pass = Math.max(0, pass - 1); }
    lastT = t;
    const stitch = st.stitch ?? 11;
    const deep = 2.2 + 0.21 * stitch, low = st.takedown !== false ? -deep : -0.75 * deep;   // (with nothing holding the fabric down no loop is drawn out of the old one: the hooks go down less)
    // (how far the stitch cam pulls the hook below the verge: that depth is the loop length, F9)
    const hc = 3.9 * Math.pow(deep / 4.51, 0.22);
    const opts = { takedown: st.takedown !== false, low, hc, wave: !!st.wave && st.takedown !== false };   // (with no take-down all the needles work at once: one after another shows the loops coming off, and none do)
    const M = row.model(pass, t, opts);
    const Y = row.draw(M, opts);
    const w = M.W[MID], h = w.held;
    const failed = !opts.takedown;
    // labels, main view (end-on, the cut's own set)
    const L = main.lab;
    const oldC = Y.oldHead[MID][2], newC = Y.newHead[MID] ? Y.newHead[MID][2] : null;
    const ln = NF(w.x, PIV.u + w.e, PIV.n);
    const lm = ln.clone().add(NF(0, Math.cos(h.alpha) * N.LATCH_L * 0.62, Math.sin(h.alpha) * N.LATCH_L * 0.62)).sub(NF(0, 0, 0));
    if (side) {
      ['hook', 'carrier', 'bed', 'verge', 'old', 'new', 'latch'].forEach(id => L(id, '', V(0, 0, 0), 0, 0, false));
      L('sbed', 'needle bed, cut open', NF(0, -8, -4.5), -10, 54, true);
      L('sverge', 'knock-over edge', NF(0, -0.15, -0.15), 46, 78, true);
      L('sgap', 'fabric, down the gap', FP(0, 2.7 * opts.hc, RY), 34, 18, true);
      L('sold', failed ? 'old loop: riding up' : 'old loop', oldC, 38, -24, true, 'is-passive');
      L('snew', 'new yarn', newC || Y.tip, -90, -32, w.fed && !failed, 'is-active');
      L('slatch', latchWord(h.alpha, w.tau), lm, -64, 40, w.tau > 0.12 && w.tau < 0.8);
      main.render(scene);
      return { M, w, failed };
    }
    ['sbed', 'sverge', 'sgap', 'sold', 'snew', 'slatch'].forEach(id => L(id, '', V(0, 0, 0), 0, 0, false));
    L('old', failed ? 'old loop: riding up' : 'old loop (passive yarn)', oldC, -84, 58, true, 'is-passive');
    L('new', 'new yarn (active)', newC || Y.tip.clone().add(V(0, 7, 0)), -92, -50, w.fed || Math.abs(M.cx) < 4 * P, 'is-active');
    L('latch', latchWord(h.alpha, w.tau), lm, 70, -44, true);
    L('hook', 'hook', NF(w.x, UV + w.e + 0.4, N.HB + N.RO), 70, -70, true);
    L('verge', 'knock-over edge', NF(w.x + P / 2 + 1.6, 0, 0), 84, 72, true);
    L('carrier', 'carrier', Y.tip.clone().add(V(0, 12, 0)), 26, -10, Math.abs(M.cx - w.x) < 4.2 * P);
    L('bed', 'needle bed', NF(xs[NW - 1] + 1, -26, 0), 30, 40, true);
    main.render(scene);
    if (!cut) return { M, w, failed };
    // labels, the cut
    const C = cut.lab;
    C('bed', 'needle bed, cut open', NF(0, -8, -4.5), -10, 54, true);
    C('needle', 'needle', NF(0, Math.max(UV + w.e - 24, -14), -0.9), 10, -64, true);
    C('verge', 'knock-over edge', NF(0, -0.15, -0.15), 46, 78, true);
    C('gap', 'fabric, down the gap', FP(0, 2.7 * opts.hc, RY), 34, 18, true);
    C('old', failed ? 'old loop: riding up' : 'old loop', oldC, 38, -24, true, 'is-passive');
    C('new', 'new yarn', newC || Y.tip, -90, -32, w.fed && !failed, 'is-active');
    C('latch', latchWord(h.alpha, w.tau), lm, -64, 40, w.tau > 0.12 && w.tau < 0.8);
    cut.render(scene);
    return { M, w, failed };
  };
  api.stageT = si => { const s = STAGES[si]; return (s.a + s.b) / 2; };
  return api;
}

// ------------------------------------------------------------------------------------------------
// §3 · ANIMATION 2 IN 3D — four needles, one carrier pass, four outcomes
// hooks.acts(): the four actions chosen. Timing as the 2D animation: the carrier reaches needle i
// at T = 0.248 + 0.17 i.
// ------------------------------------------------------------------------------------------------
const OUTCOME = { knit: 'pulled through the old loop', tuck: 'beside the old loop, not through it', miss: 'floats behind, through nothing', transfer: 'to the back bed, to go sideways' };
const RESULT = { knit: 'stitch: new loop in the hook', tuck: 'tuck: two loops in the hook', miss: 'float behind the needle', transfer: 'loop moved to the back bed' };
export function mountActions3D(el, hooks) {
  onRedraw(hooks);
  const host = el.querySelector('[data-km3d="actions"]');
  if (!host) return null;
  const xs = [-1.5, -0.5, 0.5, 1.5].map(k => k * P);
  // seen from the back, across the gap (the fabric hangs there, hidden from the front by the front bed),
  // so +x is on the left: needle 1 is the right-most in x, and the carrier runs toward -x (left to
  // right on screen). W index i holds needle NW - i.
  const NW = xs.length, ix = j => NW - 1 - j;
  const scene = new THREE.Scene();
  const ground = groundColour();
  scene.background = new THREE.Color(ground);
  scene.fog = new THREE.Fog(ground, 70, 130);
  lights(scene);
  const bed = makeBed(scene, xs, { ext: 1.6 * P, cutX: xs.map(x => x + 0.62) });
  makeBed(scene, xs.map(x => x + BACK_DX), { bed: 'back', ext: 1.6 * P, mat: new THREE.MeshStandardMaterial({ color: PAL.bed, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }) });
  const row = knitRow(scene, { xs, back: true, fabricMoves: false, actions: () => hooks.acts().slice().reverse(), timing: { mode: 'wave', t0: 0.08, delta: 0.17, dur: 0.42, release: 0.13 } });
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  const view = makeView(host, cam);
  const controls = new OrbitControls(cam, host.querySelector('canvas'));
  controls.enablePan = false; controls.minDistance = 10; controls.maxDistance = 140;
  const home = () => { cam.position.set(26.1, 33.3, -41.9); controls.target.set(-2, 2.5, -3); controls.update(); };
  home();
  controls.addEventListener('change', () => hooks.redraw && hooks.redraw());
  // one cut per needle: the same moment, each needle seen from the side in its own slice of the bed
  const cutHosts = [...el.querySelectorAll('.km-3d-cuts:not([data-km3d-off]) [data-km3d-cut]')];
  const cuts = cutHosts.map((h, i) => {
    const c = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
    c.position.set(80, 0.5, -5.2); c.lookAt(0, 0.5, -5.2);
    return makeView(h, c, {
      ortho: { half: 10.5 },
      clip: [new THREE.Plane(V(-1, 0, 0), xs[ix(i)] + 0.62), new THREE.Plane(V(1, 0, 0), 2.4 - xs[ix(i)])],
      before: () => { bed.caps[ix(i)].visible = true; }, after: () => { bed.caps[ix(i)].visible = false; },
    });
  });
  const api = { home, look: (p, q) => { cam.position.set(...p); controls.target.set(...q); controls.update(); } };
  api.draw = T => {
    const M = row.model(1, T, {});
    // only a transferring needle's partner on the back bed works: the others are drawn faint
    M.W.forEach((w, i) => row.backNeedles[i].ghost(w.a !== 'transfer'));
    const Y = row.draw(M, { handover: false });
    const L = view.lab;
    M.W.forEach((w, i) => {
      // once it has happened, what the new yarn did at this needle: through the old loop, or not
      const h = w.held, nh = Y.newHead[i];
      const done = w.a === 'knit' ? !!nh && h.mode === 'off' : w.a === 'tuck' ? !!nh && w.tau > 0.62 : w.a === 'miss' ? w.fed : h.mode === 'gone';
      // (the words run right, in rows that step down from needle 1, so no leader crosses them)
      L('n' + i, `${NW - i} · ${w.a}` + (done ? ': ' + OUTCOME[w.a] : ''), NF(w.x, UV + 0.4, N.HB + N.RO + 0.6), 4, -40 - 64 * i, true);
    });
    L('carrier', 'carrier', Y.tip.clone().add(V(0, 12, 0)), 26, -10, M.cx > xs[0] - 2 * P && M.cx < xs[3] + 2 * P);
    L('fab', 'the fabric, hanging in the gap', FP(xs[0] - 0.3 * P, 3.2 * 3.9, 1), 40, 30, true);
    L('bedB', 'back bed, nearest you', NB(xs[0] + 0.3 * P, -7, 0), 24, 40, true);
    L('bedF', 'front bed: needles 1–4', NF(xs[3] + 1.1 * P, -5, 0), -4, 46, true);
    view.render(scene);
    // the four cuts (cut j: needle j + 1)
    cuts.forEach((cut, j) => {
      const i = ix(j), w = M.W[i];
      const C = cut.lab, h = w.held, old = Y.oldHead[i][2], nw = Y.newHead[i] ? Y.newHead[i][2] : null;
      const t = cutHosts[j].querySelector('[data-km3d-cut-title]');
      if (t) t.textContent = `${j + 1} · ${w.a}`;
      const latch = NF(w.x, PIV.u + w.e, PIV.n).add(NF(0, Math.cos(h.alpha) * N.LATCH_L * 0.62, Math.sin(h.alpha) * N.LATCH_L * 0.62)).sub(NF(0, 0, 0));
      if (w.a === 'knit') {
        C('o', w.knocked ? 'old loop: knocked over' : 'old loop', old, 30, 40, true, 'is-passive');
        C('n', 'new yarn', nw || old, -40, -40, !!nw, 'is-active');
      } else if (w.a === 'tuck') {
        C('o', 'old loop: stays', old, 30, 40, true, 'is-passive');
        C('n', w.tau > 0.7 ? 'tuck loop, in the hook too' : 'new yarn', nw || old, -40, -44, !!nw, 'is-active');
      } else if (w.a === 'miss') {
        C('o', 'old loop: stays', old, 30, 40, true, 'is-passive');
        C('n', 'float', FP(w.x, -0.25, 1.05), -30, -44, w.fed, 'is-active');
      } else {
        C('o', h.mode === 'gone' ? 'loop: now on the back needle' : h.ul > UV + 0.5 ? 'loop on the spring' : 'old loop', old, h.mode === 'gone' ? -30 : 30, 40, true, 'is-passive');
        C('n', 'back-bed needle', NB(w.x, UV + w.eb - 6, -0.6), -24, 40, w.tau > 0.3);
      }
      C('l', latchWord(h.alpha, w.tau, w.a), latch, -40, -30, w.a !== 'miss' && w.tau > 0.12 && w.tau < 0.8);
      cut.render(scene);
    });
    return M;
  };
  return api;
}

// ------------------------------------------------------------------------------------------------
// A FLAT PIECE OF FABRIC, seen face on (its own scene): jersey courses on wales xs, with short
// rows (a course over part of the wales) and decreases (a wale's loop moved onto its neighbour).
// spec: [{ lo, hi, merge: { from, to } | null, active }], bottom course first. Wale indices.
// ------------------------------------------------------------------------------------------------
const SEGS = 6, rootOf = s => { while (s.parent) s = s.parent; return s; };
// PLATING: two finer yarns in the place of one, side by side all the way and together no thicker than it: the first on the face, the second
// behind it. pts: the path of the pair, already clear of the steel and of the next stitch. The second lies to the back, except where the
// yarn bends sharply that way: there it lies beside the first instead, so that neither has to take the inside of the bend
const PLATE_R = 0.18, PLATE_D = 0.195;
function platePair(path, back = V(0, -0.35, -0.94)) {
  const ds = 0.18, pts = yarnPath(path, { ds, smooth: 0, max: 6000 }), N1 = pts.length, out = [[], []], t = V(0, 0, 0), k = V(0, 0, 0), w = V(0, 0, 0), side = V(0, 0, 0);
  const n = back.clone().normalize(), flat = v => v.addScaledVector(t, -t.dot(v));
  for (let i = 0; i < N1; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 2)], b = pts[Math.min(N1 - 1, i + 2)];
    t.subVectors(b, a).normalize(); flat(n).normalize();
    // (which way it would lie: to the back, less what of that is along the bend)
    flat(w.copy(back)); k.copy(a).add(b).addScaledVector(p, -2).divideScalar(4 * ds * ds); flat(k); const kl = k.length();
    if (kl > 0.2 && i > 9 && i < N1 - 10) w.addScaledVector(k, -Math.min(1, kl) * w.dot(k) / (kl * kl));
    // (and it turns that way no faster than it can)
    if (w.lengthSq() > 0.02) { side.crossVectors(t, n); const g = Math.atan2(w.dot(side), w.dot(n)), q = clamp(g, -0.16, 0.16); n.multiplyScalar(Math.cos(q)).addScaledVector(side, Math.sin(q)); }
    out.forEach((o, m) => o.push(p.clone().addScaledVector(i === 0 || i === N1 - 1 ? back.clone().normalize() : n, m ? PLATE_D : -PLATE_D)));
  }
  return out.map(q => yarnPath(q, { ds, smooth: 2, max: 6000 }));
}
const PLATE_OFF = V(0, 0, -1.0);               // a plating yarn lies against the ground yarn, just behind it in every loop
export function fabricPanel(tubes, name, xs, spec, o = {}) {
  const HC = o.hc ?? 3.9, Pw = xs.length > 1 ? xs[1] - xs[0] : P;
  const top = spec.length;
  // the same clash-free jersey path as the knitting rows (see THE FABRIC), in the panel's own plane
  const Fp = (x, d, w) => V(x, -d, -w);
  const qx = (x0, s) => x0 + Pw / (2 * Math.PI) * s + JA * Pw * Math.sin(2 * s);
  const qp = (x0, D, s, dw = 0) => Fp(qx(x0, s), D - JB * Math.cos(s), JC * Math.cos(2 * s) + dw);
  // (lean: a moved loop keeps its legs in its own wale, through the loop below it, and leans its head
  // over onto the loop it joined, in front of it)
  const loopPts = p => { const out = []; for (let sv = -Math.PI / 2; sv <= Math.PI / 2 + 1e-6; sv += JS) { const c = Math.cos(sv), q = qp(p.x, p.d, sv, p.dw - (p.lean ? 1.7 * Math.sqrt(Math.max(0, c)) : 0)); q.x += (p.lean || 0) * c; out.push(q); } return out; };
  // (in front by √c, not c: the leaning legs are already a yarn's width forward where they cross the neighbour's)
  // the stretch between two loops of a course (one pitch, or several past an emptied wale)
  const gapPts = (a, b) => {
    const out = [], k = (b.x - a.x - Pw / 2) / (Pw / 2);
    for (let sv = Math.PI / 2 + JS; sv < 1.5 * Math.PI - 1e-6; sv += JS) {
      const f = (sv - Math.PI / 2) / Math.PI, sm = f * f * (3 - 2 * f);
      const q = qp(a.x, lerp(a.d, b.d, sm), sv, lerp(a.dw, b.dw, f));
      q.x = a.x + Pw / 4 + (q.x - a.x - Pw / 4) * k; out.push(q);
    }
    return out;
  };
  const edgePts = (p, side) => { const out = []; for (let k = 1; k <= 2; k++) out.push(qp(p.x, p.d, side * (Math.PI / 2 + k * JS * 1.5), p.dw)); return side < 0 ? out.reverse() : out; };
  const placeOf = (c, k) => {
    const m = spec[c].merge, d = (top - c) * HC;
    if (m && k === m.from) return { x: xs[k], d, dw: 0, lean: xs[m.to] - xs[m.from] };
    return { x: xs[k], d, dw: 0 };
  };
  const skips = (c, k) => !!(spec[c].skip && spec[c].skip.includes(k));
  const mats = o.mats;
  spec.forEach((row, c) => {
    let pts = [];
    const segs = [], all = [];                               // [points, active? or a material]
    let cur = null, prev = null;
    for (let k = row.lo; k <= row.hi; k++) {
      if (skips(c, k)) continue;
      const p = placeOf(c, k);
      // a row with its own yarn per block (intarsia): a new tube where the yarn changes
      if (row.matOf) { const mk = row.matOf(k); if (cur && mk !== cur && pts.length) { segs.push([pts, cur]); all.push(...pts); pts = [pts[pts.length - 1].clone()]; } cur = mk; }
      // an active row lights only its moved loop: cut the tube around it
      const lit = row.active && row.merge && k === row.merge.from;
      if (prev) pts.push(...gapPts(prev, p)); else pts.push(...edgePts(p, -1));
      if (lit && pts.length) { segs.push([pts, false]); pts = [pts[pts.length - 1].clone()]; }
      pts.push(...loopPts(p));
      if (lit) { segs.push([pts, true]); all.push(...pts); pts = [pts[pts.length - 1].clone()]; }
      prev = p;
    }
    if (prev) pts.push(...edgePts(prev, 1));
    if (pts.length > 1) { segs.push([pts, row.matOf ? cur : false]); all.push(...pts); }
    if (!row.matOf && (!row.merge || !row.active)) segs.forEach(sg => { sg[1] = !!row.active && !row.merge; });
    const matOf = v => (v === true ? mats.active : v === false ? mats.passive : v);
    for (let j = 0; j < SEGS; j++) {
      const nm = name + c + (j ? '.' + j : '');
      if (segs[j]) tubes.set(nm, segs[j][0], row.mat && !row.matOf ? row.mat : matOf(segs[j][1])); else tubes.hide(nm);
    }
    // plating: a second yarn through the same loops, lying against the first just behind it
    if (row.plate) tubes.set(name + c + '.p', all.map(q => q.clone().add(PLATE_OFF)), row.plate); else tubes.hide(name + c + '.p');
  });
  for (let c = spec.length; c < (o.maxRows ?? 12); c++) { for (let j = 0; j < SEGS; j++) tubes.hide(name + c + (j ? '.' + j : '')); tubes.hide(name + c + '.p'); }
  return { height: top * HC, width: xs[xs.length - 1] - xs[0] };
}

// ------------------------------------------------------------------------------------------------
// THE SAME FABRIC, KNITTED AS YOU WATCH (Eva, Dec 9: the face-on fabric was "choppy and doesn't
// reflect what is happening"). The needle line is fixed at the top, as on the machine: every wale's
// newest loop has its head on its needle there, and the fabric hangs from it. Nothing appears whole:
// - a course being knitted (g, 0..1, per wale) starts as yarn laid behind the fabric, and each needle
//   pulls a loop of it up through its old loop (the knock-over, below), while every course below it in
//   that wale is pulled down one course;
// - a wale that is not knitted (held, or an emptied needle) keeps its loop on its needle, and that
//   loop stretches as the wales beside it are pulled down (the short-row drawing in the MIT notes);
// - a moved loop (transfer, rack, transfer back) lifts off toward the back bed, leans across to the
//   next needle as the back bed racks, and comes down onto it just above that needle's own loop.
// st.courses: [{ lo, hi, skip: [k], g: 0..1 or (k) => 0..1, active }], bottom course first, wale indices.
// st.moves: [{ c, from, to, up, rack, down, lit? }] (each 0..1): course c's loop of wale `from`, drawn
// in the active colour while it moves (and after, while st.lit), unless lit says otherwise.
// ------------------------------------------------------------------------------------------------
// THE KNOCK-OVER (Eva, Dec 9: "having things visually represent what is happening on the machine is the
// most vital part"). Built as warpFabric builds it, wale by wale, as each needle reaches it: the carrier
// lays the new yarn behind the fabric, across the inside of the old loop on each needle; the needle has
// reached down through its old loop, and as it draws back its hook pulls a loop of the new yarn forward
// through the old loop and up onto itself. Until then the old loop stays on its needle (stretched, like a
// held loop, as the wales beside it are taken down); as the new loop comes up, the old one goes down.
// Then the new loop settles into its finished shape. Nothing is ever drawn over an old loop, so the new
// yarn never has to cut through one (see warpFabric for why that could not be tuned away).
// A course's g per wale (0..1): the first part is the needle reaching down (RG), the rest the draw.
// st.reach (k) => 0..1, optional: how far a needle has reached down before its yarn is laid (the weft
// panel takes it from its bed's cam). Returns tips: how deep each needle's tip is, for the rods.
const RG = 0.15, FARX = 0.25, NEARX = 0.7, FARY = 0.8, BH = 0.5, BH1 = 0, HANG = 0.7, SAG = 0.75;
export function liveFabric(tubes, name, xs, st, o = {}) {
  const HC = o.hc ?? 3.9, Pw = xs.length > 1 ? xs[1] - xs[0] : P, N = xs.length, C = st.courses, nC = C.length;
  const Fp = (x, d, w) => V(x, -d, -w);
  const qx = (x0, s) => x0 + Pw / (2 * Math.PI) * s + JA * Pw * Math.sin(2 * s);
  // (a loop: its head A above its legs at depth D; a sinker loop between two loops dips Ad below them)
  const qp = (x0, D, A, Ad, s, dw = 0) => {
    const d = D - (Math.cos(s) >= 0 ? A : Ad) * Math.cos(s);
    return Fp(qx(x0, s), d, JC * Math.cos(2 * s) + dw);
  };
  // (st.base: how many courses came before the first one given here, so each keeps its own name while the oldest go out of view)
  const B0 = st.base || 0;
  const has = (c, k) => k >= C[c].lo && k <= C[c].hi && !(C[c].skip && C[c].skip.includes(k));
  const gOf = (c, k) => { const g = C[c].g; return g === undefined ? 1 : typeof g === 'function' ? g(k) : g; };
  const mv = new Map((st.moves || []).map(m => [m.c + ':' + m.from, m]));
  const reachX = k => (typeof st.reach === 'function' ? st.reach(k) : st.reach ?? 0);
  // each wale's top course, and whether it is being knitted: gd, how far its needle has drawn it
  const top = Array(N).fill(-1), dep = C.map(() => Array(N).fill(0));
  for (let k = 0; k < N; k++) for (let c = nC - 1; c >= 0; c--) if (has(c, k)) { top[k] = c; break; }
  const forming = k => top[k] >= 0 && gOf(top[k], k) < 1 && !mv.get(top[k] + ':' + k);
  const gdOf = k => (forming(k) ? seg(gOf(top[k], k), RG, 1) : 1);
  // (the old loops go down as the new loop comes up through them: tk)
  const tkOf = k => smoothstep(0, 0.65, gdOf(k));
  // depth of each course in each wale: one course deeper for every course above it there, as far as
  // that one has been drawn through
  for (let k = 0; k < N; k++) {
    let acc = 0;
    for (let c = nC - 1; c >= 0; c--) {
      dep[c][k] = JB + acc;
      if (!has(c, k)) continue;
      acc += HC * (c === top[k] ? tkOf(k) : 1);
    }
  }
  // a moved loop that has come down onto its new needle is pulled down with that needle's wale
  for (const m of mv.values()) if (m.down >= 1) for (let c = m.c - 1; c >= 0; c--) dep[c][m.from] = Math.max(dep[c][m.from], dep[c][m.to]);
  // the take-down rollers pull the whole width at once: every course hangs level, as deep as its
  // deepest wale, and a wale left behind (held, an emptied needle, or one not yet knitted) takes it up in
  // the loop it still has on its needle, which stretches (the short-row drawing in the MIT notes)
  const D = dep.map((row, c) => { let m = 0; for (let j = 0; j < N; j++) if (has(c, j)) m = Math.max(m, row[j]); return row.map(d => (st.level === false ? d : m)); });   // (st.level false: one needle after another, each wale goes down as it is knitted)
  // the loop under each wale's top course: on its needle until that needle draws the new loop through
  const under = Array(N).fill(-1);
  for (let k = 0; k < N; k++) for (let c = top[k] - 1; c >= 0; c--) if (has(c, k)) { under[k] = c; break; }
  const place = (c, k) => {
    const m = mv.get(c + ':' + k);
    // (a loop moved onto another needle is on top there until that needle knits through it)
    const onTop = m && m.down >= 1 ? !C.slice(c + 1).some((r, j) => has(c + 1 + j, m.to)) : c === top[k];
    let d = D[c][k], A = JB, Ad = JB, lean = 0, lift = 0, dwH = 0, fwd = 0;
    if (onTop) A = d;
    else if (!m && c === under[k]) A = lerp(d, JB, tkOf(k));
    if (m) {
      const up = m.up, r = m.rack, dn = m.down;
      lean = (xs[m.to] - xs[m.from]) * ease(r);
      // lifted toward the back needle's hook, behind the fabric; then forward and down onto the
      // receiving needle, its head behind that needle's tip (the needle goes through it) and just
      // above that needle's own loop: two loops on one needle
      const land = smoothstep(0.55, 1, dn);
      lift = 1.3 * up * (1 - land) + 0.95 * land;
      dwH = lerp(1.5 * up, 0, smoothstep(0.15, 0.7, dn));
      // (its sides, where it leans across the receiving loop's, cross behind them: in front they would
      // meet the legs of the loop then knitted through both)
      fwd = smoothstep(0.2, 0.8, dn);
      // (landed, it lies on the receiving needle's own loop and goes down with it. In a bind-off chain, where each moved loop is a
      // course of one, its foot stays where it was knitted, in its own wale: only its head goes down, and it lies along the edge)
      if (dn >= 1) { const own = has(c, m.to); if (own) d = Math.max(d, D[c][m.to]); A = onTop ? d : top[m.to] > c && forming(m.to) ? (own ? lerp(d, JB, tkOf(m.to)) : d - (D[under[m.to]][m.to] - JB) * tkOf(m.to)) : own ? JB : d - HC; }
    }
    // (wide: its far side stands off until the next loop has come up through it)
    const wide = m && onTop ? 1 : m && forming(m.to) ? 1 - smoothstep(0.2, 0.75, gdOf(m.to)) : 0;
    const P0 = { x: xs[k], d, A, Ad, lean, lift, dwH, fwd, hang: m && st.chain ? { by: HANG + (has(c, m.to) || m.down < 1 ? 0 : SAG * HC * (top[m.to] > c ? tkOf(m.to) : 0)), in: m.down >= 1 && top[m.to] > c ? smoothstep(0.3, 1, gdOf(m.to)) : 0 } : null, wide, e: 1, moving: !!m && m.up > 0 && (m.lit ?? (m.down < 1 || !!st.lit)) };
    // the new loop, as the hook holds it (the same construction as warpFabric's bight)
    if (onTop && !m && forming(k)) {
      // (the yarn is laid where the old loop is widest: a little under half way down it, however far it
      // is stretched)
      const dO = under[k] < 0 ? JB : C[c].chain ? JB + HC * tkOf(k) : D[under[k]][k], AO = under[k] >= 0 ? lerp(dO, JB, tkOf(k)) : JB, Ld = dO - (1 - WP.LD / JB) * AO;
      const gd = gdOf(k), p = smoothstep(0.08, 0.7, gd), phi = smoothstep(0, 0.12, gd);
      const reach = Math.max(reachX(k), smoothstep(0, RG, gOf(c, k)));
      // (until the hook draws it, the yarn only drapes round the hook as far as the needle has reached)
      // (dip: how far under the needle's tip the yarn passes as it comes forward; less where a second loop on the needle hangs just below)
      Object.assign(P0, { e: smoothstep(0.6, 1, gd), dip: C[c].flat ? 1.95 : st.chain ? 2.05 : [...mv.values()].some(q => q.to === k && q.c === under[k]) ? 2.4 : WP.DIP, Ld, phi, tau: gd > 0 ? (1 - p) * Ld : Ld, tip: gd > 0 ? (1 - p) * Ld : reach * Ld, ht: C[c].flat ? smoothstep(0, 0.12, gd) : gd > 0 ? 1 : reach, wf: lerp(WP.Wl, WP.Wf, phi) });
    }
    return P0;
  };
  // the new yarn as the hook holds it, at s along the loop (|s| <= pi/2: the loop; beyond: the yarn laid
  // across to the next needle, behind the fabric)
  const bight = (p, s) => {
    const a = Math.abs(s), sg = Math.sign(s) || 1, r = WP.r, PI = Math.PI;
    if (a < PI / 4) { const th = 2 * s, c = Math.cos(th); return Fp(p.x + r * Math.sin(th), p.tau - WP.HT * p.ht * c + p.dip * c * Math.sin(PI * p.phi), p.wf); }
    if (a <= PI / 2) return Fp(p.x + sg * r, lerp(p.tau, p.Ld, (a - PI / 4) / (PI / 4)), p.wf);
    const tw = lerp(WP.Wl, lerp(WP.Wl, WP.Wf, WP.T4), p.phi);
    if (a <= 7 * PI / 12) return Fp(p.x + sg * r, p.Ld, lerp(p.wf, tw, (a - PI / 2) / (PI / 12)));
    if (a <= 8 * PI / 12) { const f = (a - 7 * PI / 12) / (PI / 12); return Fp(p.x + sg * (r + WP.L4 * f), p.Ld, lerp(tw, WP.Wl, f)); }
    return Fp(p.x + sg * (r + WP.L4 + (a - 8 * PI / 12) / (4 * PI / 12) * (Pw / 2 - r - WP.L4)), p.Ld, WP.Wl);
  };
  // (while it settles, the new head goes round behind its needle, passing under the tip)
  const hw = s => (Math.abs(s) <= Math.PI / 2 ? Math.cos(s) ** 2 : 0);
  const mix = (b, q, e, s) => { if (e >= 1) return q; const v = b.lerp(q, e); if (s != null) v.y -= WP.DIPE * hw(s) * Math.sin(Math.PI * e); return v; };
  const loopPts = p => {
    const out = [];
    const at = []; for (let i = -6; i <= 6; i++) at.push(i * JS / 2);
    if (p.hang) at.splice(12, 0, Math.PI / 2 * 0.91, Math.PI / 2 * 0.96);   // (the start of its lower side, drawn finer)
    for (const sv of at) {
      const c = Math.cos(sv), q = qp(p.x, p.d, p.A + p.lift * c, p.Ad, sv, p.dwH * Math.sqrt(Math.max(0, c)) + 0.9 * p.fwd * Math.sin(2 * Math.abs(sv)));
      // (landed on another needle, the loop has a whole head round that needle, as wide as the head of the loop already there, so the
      // next stitch comes up through both; only below that do its legs lead back to its own wale, the far one behind both)
      const a = (Math.PI / 2 - Math.abs(sv)) / (Math.PI / 2), far = sv * p.lean > 0;
      q.x += p.lean * lerp(c, smoothstep(0, far ? FARX : NEARX, a), p.fwd);
      // (in a bind-off the lower side hangs under the stitch the needle then knits, behind the receiving loop's sides, and goes down as
      // that stitch is drawn through: the new yarn comes up above it, and never has to cut through)
      if (p.hang && far) { const u = smoothstep(0, FARX, a), w = p.fwd * smoothstep(0, 0.3, u) * (1 - smoothstep(0.45, 0.8, a)); q.z = lerp(q.z, lerp(-BH, -BH1, p.hang.in), w); q.y -= p.hang.by * p.fwd * Math.sin(Math.PI * Math.min(1, a / 0.6)) ** 0.7; }
      if (far) q.y -= FARY * p.fwd * Math.sin(2 * Math.abs(sv));
      out.push(p.e < 1 ? mix(bight(p, sv), q, p.e, sv) : q);
    }
    return out;
  };
  const gapPts = (a, b) => {
    // (across an emptied needle the gap is wider: the sinker loop stretches, the curls at its ends keep
    // their shape)
    const out = [], wide = b.x - a.x - Pw;
    for (let sv = Math.PI / 2 + JS / 2; sv < 1.5 * Math.PI - 1e-6; sv += JS / 2) {
      const f = (sv - Math.PI / 2) / Math.PI, sm = f * f * (3 - 2 * f);
      const q = qp(a.x, lerp(a.d, b.d, sm), JB, lerp(a.Ad, b.Ad, sm), sv);
      q.x += wide * sm;
      if (a.e < 1 || b.e < 1) {
        // (half the gap belongs to each needle's new loop; the laid yarn between them is shared)
        const w = smoothstep(2 / 12, 10 / 12, f);
        const ba = a.e < 1 ? bight(a, sv) : q.clone(), bb = b.e < 1 ? bight(b, sv - 2 * Math.PI) : q.clone();
        out.push(mix(ba.lerp(bb, w), q, lerp(a.e, b.e, w)));
      } else out.push(q);
      // (across an emptied needle it lies a little forward, clear of the loop that was moved off it)
      if (wide > 0.1) out[out.length - 1].z += 0.5 * Math.sin(Math.PI * f) ** 0.5;
    }
    return out;
  };
  // (a course's loose end curls under its end loop)
  const edgePts = (p, side) => {
    const out = [];
    for (let i = 1; i <= 6; i++) { const sv = side * (Math.PI / 2 + i * JS / 2); const q = qp(p.x, p.d, p.A, p.Ad, sv); out.push(p.e < 1 ? mix(bight(p, sv), q, p.e) : q); }
    return side < 0 ? out.reverse() : out;
  };
  // (how far any loop has gone over to another needle: the course edges give way behind it as it goes, not at once)
  const mvOn = Math.max(0, ...[...mv.values()].map(m => (m.down > 0 ? 1 : smoothstep(0, 0.5, m.up))));
  const mats = o.mats, ends = [], GM = 5;   // (GM: the middle of a gap)
  let deepest = 0;
  const drawn = [];
  C.forEach((row, c) => {
    const segs = []; let pts = [], prev = null; const marks = [];
    for (let k = row.lo; k <= row.hi; k++) {
      if (!has(c, k)) continue;
      const p = place(c, k);
      deepest = Math.max(deepest, p.d + p.Ad);
      // (a course's loose end curls under its first loop: not when that loop is lifted away to move, unless row.chain: the bind-off's chain, where each course is one
      // loop, and its yarn runs on from the loop before it)
      // (row.matsOf: another yarn from this wale on, as in intarsia: the course changes colour half way along the stretch before it)
      if (prev) { const q = gapPts(prev, p); if (row.matsOf && row.matsOf(k) !== row.matsOf(k - 1)) marks.push([q[q.length >> 1], row.matsOf(k - 1)]); pts.push(...q); } else if (row.chain && C[c - 1].chain) pts.push(...gapPts(place(c - 1, k - 1), p).slice(GM)); else if (row.join || row.chain || !(mv.get(c + ':' + k) && mv.get(c + ':' + k).down < 1)) pts.push(...edgePts(p, -1));
      // a moving loop is lit: its own tube
      if (p.moving && pts.length) { segs.push([pts, !!row.active]); pts = [pts[pts.length - 1].clone()]; }
      pts.push(...loopPts(p));
      if (p.moving) { segs.push([pts, true]); pts = [pts[pts.length - 1].clone()]; }
      prev = p;
    }
    // (row.lead: the yarn does not end here but runs on, behind the fabric, up to the carrier: the bind-off's
    // newest loop, before the next needle knits; fresh eyes, Dec 13: "a cut yarn end sticks out")
    // (row.lead 0..1: how far it has come out of the loose end's curl, so it comes and goes with the carrier and not at once)
    const onward = () => {
      const e = edgePts(prev, 1); if (!(row.chain && C[c + 1] && C[c + 1].chain)) return e;
      return gapPts(prev, place(c + 1, row.hi + 1)).slice(0, GM + 1).map((q, i) => q.lerp(e[i], row.lead || 0));   // (the curl opens into the gap as the carrier goes on)
    };
    if (prev && row.lead) {
      // (it follows the way to the next loop as far as the middle between the two needles, then climbs behind the fabric)
      const e = onward(), m = e[e.length - 1], y1 = -(prev.d - prev.A - 9);
      pts.push(...e, ...[0.03, 0.07, 0.14, 0.25, 0.4, 0.6, 0.8, 1].map(f => { const g = f * row.lead; return V(m.x + 0.8 * smoothstep(0, 0.1, g), lerp(m.y, y1, g), lerp(m.z, -3.2, smoothstep(0, 0.28, g))); }));
    } else if (prev) pts.push(...onward());
    // (row.join: this course's yarn is the last one's, come round the edge at that side: -1 left, 1 right)
    let jl = 0;
    if (row.join && pts.length > 1 && (ends[c - 1] || !c)) {
      // (the lowest course drawn goes on into one that is no longer drawn, a course height below it)
      const sd = row.join, to = sd < 0 && segs.length ? segs[0][0] : pts, b = to[sd < 0 ? 0 : to.length - 1], a = c ? ends[c - 1][sd < 0 ? 0 : 1] : b.clone().add(V(0, -HC, 0)), w = row.joinOut ?? 1.4;
      const q = [a.clone(), ...[0.13, 0.27, 0.42, 0.58, 0.73, 0.87].map(f => { const v = a.clone().lerp(b, (1 - Math.cos(Math.PI * f)) / 2); v.x += sd * w * Math.sin(Math.PI * f); v.z -= 0.7 * mvOn * Math.sin(Math.PI * f); return v; })];
      jl = a.distanceTo(b); if (sd < 0) to.unshift(...q); else to.push(...q.reverse());
    }
    // (row.laid = [x, dir]: the yarn lies only as far as the carrier has come, moving dir: round the edge first, then across)
    if (row.laid && pts.length > 1) {
      const [x, dr, up = 1] = row.laid, nj = jl ? 7 : 0; if (dr < 0) pts.reverse();
      const x0 = pts[nj].x, cut = (l, k, f, m = 0.12) => (k > 1 && l[k - 1].distanceTo(l[k]) * f < m ? l.slice(0, k) : [...l.slice(0, k), l[k - 1].clone().lerp(l[k], f)]);
      if ((x - x0) * dr <= 0 || up < 1) { const f = Math.min(up, clamp(1 - (x0 - x) * dr / 4)) * nj, k = Math.min(nj, Math.floor(f) + 1); pts = f > (row.first ?? (row.joinOut < 1 ? 0.45 : 0.5)) ? cut(pts, k, f - k + 1, 0.26) : []; }
      else { const k = pts.findIndex((p, m) => m > nj && (p.x - x) * dr > 0); if (k > 0) pts = cut(pts, k, (x - pts[k - 1].x) / (pts[k].x - pts[k - 1].x)); }
      if (dr < 0) pts.reverse();
    }
    if (row.matsOf && pts.length > 1) {
      let i0 = 0, m1 = row.matsOf(row.hi);
      for (const [q, m] of marks) {
        const i = pts.indexOf(q);
        if (i < 0) { if (row.laid && row.laid[1] > 0) { m1 = m; break; } continue; }        // (the yarn has not come this far yet)
        if (i > i0 && (i0 || lengthOf(pts.slice(0, i + 1)) > 0.3)) segs.push([pts.slice(i0, i + 1), !!row.active, false, m]); i0 = i;
      }
      if (i0 < pts.length - 1 && lengthOf(pts.slice(i0)) > 0.3) segs.push([pts.slice(i0), !!row.active, false, m1]);   // (not a colour that is only a speck so far)
    } else if (pts.length > 1) segs.push(pts.length === 2 ? [pts, !!row.active, true] : [pts, !!row.active]);
    ends[c] = segs.length ? [segs[0][0][0], segs[segs.length - 1][0][segs[segs.length - 1][0].length - 1]] : null;
    // (named for what the yarn is doing: being fed, held on a needle while the fabric goes down, or neither)
    const wales = xs.map((_, k) => k).filter(k => has(c, k)), kind = row.active || wales.some(k => mv.get(c + ':' + k)) ? 'new' : wales.some(k => (top[k] === c || (under[k] === c && forming(k))) && D[c][k] > dep[c][k] + 0.01) ? 'held' : name;
    drawn[c] = { segs, kind };
  });
  // (a bind-off's chain is one yarn, whatever needle each of its loops was made on)
  for (let c = nC - 1; c > 0; c--) if (C[c].chain && C[c - 1].chain && drawn[c].segs.length) {
    const A = drawn[c - 1].segs, B = drawn[c].segs, u = A[A.length - 1];
    if (u && u[1] === B[0][1]) u[0] = [...u[0], ...B.shift()[0].slice(1)];
    A.push(...B.splice(0));
  }
  // (a loop moved onto another needle lies against the loop already there, and the next one is drawn through both: those courses are
  // relaxed clear of each other, each as one yarn, and cut again into its colours)
  if (mv.size) {
    const c0 = Math.max(0, Math.min(...[...mv.values()].map(m => m.c)) - 1), on = drawn.slice(c0).filter(d => d.segs.length > 1 || (d.segs.length && lengthOf(d.segs[0][0]) > 7));   // (not a yarn that is only just coming in)
    const one = on.map(d => yarnPath(d.segs.flatMap(([p], j) => (j ? p.slice(1) : p)), { ds: 0.25, smooth: 1 }));
    relaxYarns(one, drawn.slice(0, c0).filter(d => d.segs.length).map(d => yarnPath(d.segs[0][0], { ds: 0.25, smooth: 1 })), [], null, null, { ends: 0.9 });
    on.forEach((d, q) => {
      let i0 = 0; const Q = one[q];
      d.segs.forEach((sg, j) => { let i1 = Q.length - 1; if (j < d.segs.length - 1) { const at = sg[0][sg[0].length - 1]; let bd = Infinity; for (let i = i0; i < Q.length; i++) { const v = Q[i].distanceToSquared(at); if (v < bd) { bd = v; i1 = i; } } } sg[0] = Q.slice(i0, i1 + 1); sg[2] = true; i0 = i1; });
    });
  }
  // (one yarn in several colours is named .a, .b …: its pieces)
  drawn.forEach(({ segs, kind }, c) => {
    for (let j = 0; j < SEGS; j++) for (const nk of ['new', 'held', name]) {
      const nm = nk + (c + B0) + (j ? '.' + 'abcdefgh'[j] : ''), M = segs[j] && (segs[j][3] || C[c].mats || mats);
      if (nk !== kind || !segs[j]) { tubes.hide(nm); tubes.hide(nm + '.z'); continue; }
      const yo = segs[j][2] ? { raw: true, ...o.yarn } : { ds: 0.25, smooth: 1, ...o.yarn };
      // (C[c].plate: a second yarn in the same stitches, lying behind the first: platePair)
      if (C[c].plate) { const [pa, pb] = platePair(yarnPath(segs[j][0], yo), V(0, 0, -1)); tubes.set(nm, pa, segs[j][1] ? M.active : M.passive, PLATE_R, { ...yo, raw: true }); tubes.set(nm + '.z', pb, segs[j][1] ? C[c].plate.active : C[c].plate.passive, PLATE_R, { ...yo, raw: true }); }
      else { tubes.set(nm, segs[j][0], segs[j][1] ? M.active : M.passive, o.yarn && o.yarn.r, yo); tubes.hide(nm + '.z'); }
    }
  });
  for (const id in tubes.all) { const m = /^\D+?(\d+)(?:\.[a-h])?(?:\.z)?$/.exec(id); if (m && (+m[1] < B0 || +m[1] >= B0 + nC)) tubes.hide(id); }
  // the needles' tips: through the loop on top, reaching down to the laid yarn, then drawing back
  const tips = xs.map((_, k) => { if (top[k] < 0) return 0; const p = place(top[k], k); return p.tip ?? reachX(k) * WP.LD; });
  return { height: deepest, width: xs[xs.length - 1] - xs[0], ends, tips };
}

// ------------------------------------------------------------------------------------------------
// WARP KNITTING, FACE ON (Eva, Dec 9: "how warp knitting works in comparison to weft knitting").
// The same face-on frame as liveFabric (needle line at the top, fabric hanging from it), but every
// needle has its own yarn, fed from a guide above it, and every needle knits at once. Tricot lapping
// (1-0/1-2): yarn j laps needle j on even courses and needle j+1 on odd ones, so each yarn zigzags
// down two wales and ties them together. A finished loop's path: in from the underlap on its near
// side, up the near leg, over its head on the needle, down the far leg, then under its own base (the
// closed lap's crossing, behind) and out on the near side again into the next underlap, which runs
// behind the fabric to the loop it makes in the next course.
//
// THE KNOCK-OVER, BUILT THE WAY A STITCH IS MADE (Eva, Dec 9: "examine why the issues happen ... re-examine
// possible solutions"). Squeezing the finished loop and letting it grow could never be right: the old
// loops keep their shape, and a new loop drawn down over them from above has to cut through the side of
// the old loop on its needle at some moment, however it is nudged. So the new yarn is never drawn over
// the old loop. It is laid behind the fabric, across the inside of the old loop on each needle; the needle
// reaches through that old loop, its hook takes the yarn, and as it draws back it pulls a loop of the new
// yarn forward through the old loop and up onto itself (the same move as a hand-knit stitch). Passing
// through the inside of the old loop, the new yarn meets nothing; its two strands pass in front of the old
// loop's head and the rest stays behind it, which is exactly how the finished fabric lies. Then the
// take-down pulls the fabric down one course and the new loop settles into its finished shape.
// st: { n: complete courses; lap: how much of the new course's yarn the guides have laid (0..1), or
//   null when no course is being made; g: how far the needles have drawn it through (0..1); tip: how far
//   the needles reach down while not drawing; under: the underlap after the last course (0..1);
//   guides: x of each guide eye (yarns -1 .. N-1), eyeY, eyeW: eye height and depth; trace: the yarn
//   drawn in the active colour }. Returns the depth of the needles' tips as tau.
// Measured over 1,200 frames of Animation 8: no two yarns closer than 0.81 between centres (they touch at
// 0.8), and no yarn within 0.69 of a needle's axis (0.68 touches).
// ------------------------------------------------------------------------------------------------
// the first fraction f (by length) of the polyline pts
function alongPath(pts, f) {
  const len = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); len.push(l); tot += l; }
  let left = clamp(f) * tot; const out = [pts[0].clone()];
  for (let i = 1; i < pts.length; i++) {
    if (left >= len[i - 1]) { out.push(pts[i].clone()); left -= len[i - 1]; continue; }
    if (left > 1e-3) out.push(pts[i - 1].clone().lerp(pts[i], left / len[i - 1]));
    break;
  }
  return out;
}
// LD: how far below the old loop's head the new yarn is laid (inside that loop); r: half the width of
// the loop the hook draws up; Wl, Wf, Wh, Wu: depths behind the fabric (+) or in front (−) of the laid
// yarn, of the drawn-up loop, of a head on its needle, and of the underlaps; BACK: how far behind the
// fabric the yarn runs up to its guide; DIP: how far under the needle's tip the drawn-up loop passes
// as it comes forward round the hook (and DIPE, as the new head goes round behind the needle at the end); HT: how high the drawn-up
// loop rounds over above the tip
const WP = { LD: 1.6, HT: 0.9, r: 0.9, Wl: 1.5, Wf: -1.2, Wh: 0.7, Wu: 1.8, BACK: 1.6, DIP: 2.4, DIPE: 1.8, T4: 0.8, L4: 0.25 };
export const WARP_LD = WP.LD;
const WARP_R = 0.92 * YR;                      // (warp yarns are finer: there is one for every needle)
export function warpFabric(tubes, name, xs, st, o = {}) {
  const HC = o.hc ?? 3.9, Pw = xs[1] - xs[0], N = xs.length;
  const forming = st.lap != null, nC = st.n + (forming ? 1 : 0), g = forming ? (st.g ?? 0) : 1;
  const Fp = (x, d, w) => V(x, -d, -w);
  // yarn j lives in the gap to the right of needle j and laps needle j (even courses) and j + 1 (odd);
  // the panel is cut from a wider fabric: the wales just outside it are drawn, and the camera crops them
  const kOf = (j, c) => j + (c % 2), xOf = k => xs[0] + k * Pw;
  // depth: each course one course deeper for every course above it, the old ones as far as the
  // take-down has pulled them while the new course is drawn through
  const tk = smoothstep(0, 0.65, g);
  const D = []; let acc = 0;
  for (let c = nC - 1; c >= 0; c--) { D[c] = JB + acc; acc += HC * (forming && c === st.n ? tk : 1); }
  // the old loop on each needle: its head at hd; the new yarn laid at Ld, inside it
  const hd = forming && st.n > 0 ? D[st.n - 1] - JB : 0, Ld = hd + WP.LD;
  // pull: the hook draws the new loop up to the needle line (p); first the yarn comes forward round
  // the hook (phi); last the loop settles into its finished shape (e)
  const U4 = [0.7, 2, 0.7, 2.6], G4 = [0.2, 0.7, 0.12, 0.3, 0.14], p = smoothstep(G4[0], G4[1], g), phi = smoothstep(G4[2], G4[3], g), e = smoothstep(0.6, 1, g);
  const tau = forming && g > 0 ? (1 - p) * Ld : (st.tip ?? (forming ? WP.LD : 0));
  // a finished loop (on the top course, its head on the needle)
  const fin = (c, k, sp, top) => {
    const x = xOf(k), d = D[c], A = top ? d : JB, Ad = JB;
    const qp = s => Fp(x + Pw / (2 * Math.PI) * s + JA * Pw * Math.sin(2 * s), d - (Math.cos(s) >= 0 ? A : Ad) * Math.cos(s), JC * Math.cos(2 * s));
    // from the gap, up the near leg (its lower part tucked in under the loop above, as in jersey),
    // over the head on the needle, down the far leg and a little on into the old loop's opening
    const PI = Math.PI, body = [];
    for (let i = 1; i <= 6; i++) body.push(qp(sp * (PI - i * PI / 12)));
    for (let i = 1; i <= 12; i++) body.push(qp(sp * (PI / 2 - i * PI / 12)));
    const far = []; for (let i = 1; i <= 3; i++) far.push(qp(-sp * (PI / 2 + i * PI / 12)));
    return { inPt: qp(sp * PI), body, far, under: Fp(x + sp * 0.08 * Pw, d + Ad * 0.95, WP.Wu), outPt: Fp(x + sp * 0.5 * Pw, d + Ad * 1.12, WP.Wu), bottom: d + Ad * 1.12 };
  };
  // the same yarn as the hook holds it, point for point: laid behind the fabric at Ld from the gap to
  // the needle, then (as it is drawn) forward round the hook and up through the old loop
  const APEX = 11, fall = smoothstep(0, G4[4], g);   // (body[APEX]: the top of the hook)
  const bight = (k, sp, eye) => {
    const x = xOf(k), r = WP.r, wf = lerp(WP.Wl, WP.Wf, phi);
    const inPt = Fp(x + sp * 0.5 * Pw, Ld, WP.Wl), body = [];
    for (let i = 1; i <= 4; i++) body.push(Fp(x + sp * lerp(0.5 * Pw, r + WP.L4, i / 4), Ld, WP.Wl));
    body.push(Fp(x + sp * r, Ld, lerp(WP.Wl, lerp(WP.Wl, WP.Wf, WP.T4), phi)), Fp(x + sp * r, Ld, wf));
    const strand = (side, f) => Fp(x + side * sp * r, lerp(Ld, tau, f), wf);
    body.push(strand(1, 1 / 3), strand(1, 2 / 3), strand(1, 1));
    // (round the hook: in front of the needle, just above its tip; while the yarn comes forward it
    // passes under the tip)
    for (let i = 1; i <= 5; i++) {
      const th = (Math.PI / 2) * (1 - i / 3), c = Math.cos(th);
      body.push(Fp(x + sp * r * Math.sin(th), tau - WP.HT * c + WP.DIP * c * Math.sin(Math.PI * phi ** 1.4), wf));
    }
    body.push(strand(-1, 1), strand(-1, 2 / 3), strand(-1, 1 / 3), strand(-1, 0));
    // (and out behind the fabric again in one round turn, toward the gap where the guide waits)
    const sag = 1 - (1.7) * Math.sin(Math.PI * phi), Y5 = [0.3, 0.5, 0.25, 0.5, 0.9, 0.12, 0.5], far = [Fp(x - sp * (r + Y5[5]), Ld + Y5[0] * sag, lerp(WP.Wl, lerp(WP.Wf, WP.Wl, Y5[3]), phi)), Fp(x - sp * (r + Y5[6]), Ld + Y5[1] * lerp(1, sag, 0.5), lerp(WP.Wl, lerp(WP.Wf, WP.Wl, Y5[4]), phi)), Fp(x - sp * (r + U4[0]), Ld + Y5[2], U4[1])];
    const lead = Fp(x - sp * (r + U4[2]), Ld - 0.7, U4[3]);
    // (until the needle draws, the yarn runs from the top of the hook straight to its guide; it sags down into its far side as the hook pulls)
    if (eye) [...body.slice(APEX + 1), ...far, lead].forEach((q, i, all) => { q.copy(body[APEX].clone().lerp(eye, 0.4 * (i + 1) / all.length).lerp(q, fall)); });
    return { inPt, body, far, lead };
  };
  // (round to the back of the fabric, clear of the loops it has come through)
  const behind = q => { const k = clamp((WP.BACK + q.z) / WP.BACK); return [V(q.x, q.y - 0.4 * k, q.z - 0.8 * k), V(q.x, q.y + 0.15 * k, q.z - 1.75 * k)]; };
  const mats = o.mats; let deepest = 0;
  for (let j = -1; j < N; j++) {
    const pts = []; let lead = null;
    for (let c = 0; c < nC; c++) {
      const k = kOf(j, c), sp = c % 2 === 0 ? 1 : -1, top = c === nC - 1;
      const L = fin(c, k, sp, top);
      if (forming && c === st.n) {
        // the new lap: drawn through (g), or as far as the guides have laid it
        const gj = st.guides?.[j + 1], B = bight(k, sp, gj == null ? null : Fp(gj, -(st.eyeY ?? 6), st.eyeW ?? 2.4));
        // (the head goes round behind the needle, under its tip, as the loop settles)
        const mix = (a, b, dip = 0) => { const q = a.clone().lerp(b, e); q.y -= dip * Math.sin(Math.PI * e); return q; };
        const hw = i => (i >= 8 && i <= 14 ? Math.cos((i - 11) * Math.PI / 8) : 0);
        const lap = [mix(B.inPt, L.inPt), ...B.body.map((q, i) => mix(q, L.body[i], WP.DIPE * hw(i))), ...B.far.map((q, i) => mix(q, L.far[i]))];
        if (!(g > 0) && gj != null && pts.length) {
          // (the lap begins on the line the yarn already hangs in, up to its guide)
          const o = pts[pts.length - 1], G = Fp(gj, -(st.eyeY ?? 6), st.eyeW ?? 2.4), f = clamp((lap[0].y - o.y) / ((G.y - o.y) || 1));
          lap[0].lerpVectors(o.clone().lerp(G, f), lap[0].clone(), smoothstep(0, 0.2, st.lap));
        }
        pts.push(...(g > 0 ? lap : alongPath(lap.slice(0, APEX + 2), st.lap)));
        if (g > 0) { const q = lap[lap.length - 1], b = behind(q); lead = [q.clone().lerp(B.lead, 0.4).lerp(b[0], e), B.lead.clone().lerp(b[1], e)]; }
      } else {
        if (k >= 0 && k < N) deepest = Math.max(deepest, L.bottom);
        // under its own base and out into the gap: on the newest course only as the guide's underlap
        // shog takes the yarn back over to its gap
        const u = top && !forming ? st.under ?? 1 : 1;
        pts.push(L.inPt, ...L.body, ...L.far, ...alongPath([L.far[2], L.under, L.outPt], u).slice(1));
      }
    }
    // up to the guide's eye, behind the fabric: first straight back, clear of the loops it has come through
    const gx = st.guides && st.guides[j + 1];
    if (gx != null && pts.length) {
      const q = pts[pts.length - 1];
      if (lead) pts.push(...lead); else if (-q.z < WP.BACK - 0.02) pts.push(...behind(q));
      // (and on up from there: a point on the way, where the next lap will begin)
      const o = pts[pts.length - 1], G = Fp(gx, -(st.eyeY ?? 6), st.eyeW ?? 2.4), f = (-WP.LD - o.y) / ((G.y - o.y) || 1);
      if (f > 0.02) pts.push(o.clone().lerp(G, f));
      pts.push(Fp(gx, -(st.eyeY ?? 6), st.eyeW ?? 2.4));
    }
    const nm = `${name}y${j}`;
    if (pts.length > 1) tubes.set(nm, pts, j === st.trace ? mats.active : mats.passive, WARP_R, { ds: 0.25, smooth: 4 }); else tubes.hide(nm);
  }
  return { height: deepest, width: xs[N - 1] - xs[0], D, tau };
}

// ------------------------------------------------------------------------------------------------
// TWO BEDS AND ONE MOVING LOOP: transfer, rack, transfer back.
// The moving loop (active teal) belongs to wale `from` in the fabric; every other front needle
// holds its own loop (passive). move(tau) with tau in 0..0.6 follows the 2D animation's steps:
// front rises .00–.12, back enters .12–.24, front then back withdraw .24–.36, rack .36–.48,
// transfer back .48–.60.
// ------------------------------------------------------------------------------------------------
// (a cut from one state to another: the yarn goes out and the next comes in)
const fadeTo = (mats, k) => [].concat(...Object.values(mats)).forEach(m => { m.transparent = k < 1; m.opacity = k; });
export function transferRig(scene, xs, o = {}) {
  // (opposite needles pass beside each other, a quarter pitch apart, as everywhere else: the gap between the beds is wide enough
  // for the raised stem to clear the receiving needle's own loop)
  const BDX = o.backDx ?? BACK_DX;
  const front = xs.map(() => makeNeedle(scene, 'front'));
  const back = xs.map(() => makeNeedle(scene, 'back'));
  const bedF = makeBed(scene, xs, { ext: 1.4 * P, cutX: o.cutX });
  const backHolder = new THREE.Group(); scene.add(backHolder);
  const bedB = makeBed(backHolder, xs.map(x => x + BDX), { bed: 'back', ext: 1.4 * P, mat: new THREE.MeshStandardMaterial({ color: PAL.bed, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }) });
  const tubes = tubePool(scene);
  const mats = { active: yarnMat(PAL.active), passive: yarnMat(PAL.passive), fab: [0, 1, 2, 3].map(k => yarnMat(new THREE.Color(PAL.passive).multiplyScalar(1 - k * 0.12))) };
  const HC = 3.9, Pw = xs[1] - xs[0], DC1 = JB - 0.5;
  // the stretch of a course between two loops, across one pitch or (past emptied needles) several
  const spanGap = (xa, xb, Da, Db = Da) => { const k = (xb - xa - P / 2) / (P / 2); return jGap(xa, Da, Db).map(q => { q.x = xa + P / 4 + (q.x - xa - P / 4) * k; return q; }); };
  // a loop moving from a delivering needle (frame F) to a receiving one (frame R), at its transfer time τx
  // (lift: how far above a loop already in the receiving hook it lands)
  // (xr: where the receiving needle is, the back bed sitting BDX to the side)
  // the stem's underside along the needle (local a)
  const stemBot = a => (a <= -10 ? -N.H : a >= -4.2 ? -(N.RO - N.HB) : lerp(-N.H, -(N.RO - N.HB), (a + 10) / 5.8));
  // a leg that leaves a loop on the far side of a needle's stem runs down that side and under the stem,
  // not through it (after the rack the loop sits a needle over from its wale, so both legs head one way)
  const toFrame = (F, xd, p) => (F === NF ? [p.x - xd, (p.y - p.z) * S45, (p.y + p.z) * S45] : [p.x - xd, (p.y + p.z + GAP) * S45, (p.y - p.z - GAP) * S45]);
  // below the verges a yarn runs down the gap, between the two beds' faces (z 0 and −GAP), never into
  // either: it eases in over the first GAP_IN below the verge tops, where it may still wrap a verge
  const GAP_C = 0.5, GAP_IN = 0.6;
  const inGap = pts => pts.map(p => {
    const w = ease(clamp(-p.y / GAP_IN)); if (w <= 0) return p;
    const z = Math.min(Math.max(p.z, -GAP + GAP_C), -GAP_C);
    if (z === p.z) return p;
    const q = V(p.x, p.y, lerp(p.z, z, w)); q.head = p.head; return q;
  });
  // the moving loop against the rest of its course (Eva, Dec 8: "without the yarns clipping into each
  // other"): where the two come nearer than CLEAR they are relaxed apart, each half the overlap along the
  // line between them, smoothed along each yarn and capped per step (as keepClear does at the knock-over).
  // The first and last JOIN of the moving loop, and of each neighbour, where they meet end to end, are left.
  const JOIN = 3.0;
  const relaxApart = (A, Bs) => {
    if (A.length < 2) return;
    const arcs = P2 => { const r = [0]; for (let i = 1; i < P2.length; i++) r.push(r[i - 1] + P2[i].distanceTo(P2[i - 1])); return r; };
    const aA = arcs(A), LA = aA[aA.length - 1];
    const freeA = aA.map(s => Math.min(s, LA - s) > JOIN);
    const B = [], freeB = [];
    for (const Q of Bs) { if (Q.length < 2) continue; const a = arcs(Q), L = a[a.length - 1]; Q.forEach((q, j) => { B.push(q); freeB.push(Math.min(a[j], L - a[j]) > JOIN); }); }
    if (!B.length) return;
    const dA = A.map(() => V(0, 0, 0)), dB = B.map(() => V(0, 0, 0)), v = V(0, 0, 0);
    const smooth = d => { for (let k = 0; k < 3; k++) { const c = d.map(x => x.clone()); for (let i = 1; i < d.length - 1; i++) d[i].copy(c[i]).multiplyScalar(0.5).addScaledVector(c[i - 1], 0.25).addScaledVector(c[i + 1], 0.25); } };
    const cap = w => (w.lengthSq() > 0.09 ? w.setLength(0.3) : w);
    for (let it = 0; it < 12; it++) {
      dA.forEach(x => x.set(0, 0, 0)); dB.forEach(x => x.set(0, 0, 0));
      let any = false;
      A.forEach((p, i) => {
        if (!freeA[i]) return;
        B.forEach((q, j) => {
          if (!freeB[j]) return;
          v.subVectors(p, q); const l2 = v.lengthSq(); if (l2 >= CLEAR * CLEAR) return;
          const d = Math.sqrt(l2); if (d < 1e-4) v.set(0, 0, -1); else v.multiplyScalar(1 / d);
          const s2 = 0.5 * (CLEAR - d); any = true;
          dA[i].addScaledVector(v, s2); dB[j].addScaledVector(v, -s2);
        });
      });
      if (!any) break;
      smooth(dA); smooth(dB);
      A.forEach((p, i) => p.add(cap(dA[i]))); B.forEach((q, j) => q.add(cap(dB[j])));
    }
  };
  // (under a stem out in the gap there is room only short of the other bed's face: u − n below U_FAR)
  const U_FAR = (GAP - GAP_C) / S45;
  // (in: the needle is inside the moving loop, so the loop's legs, never its head, go under it however
  // high they cross: the loop stays round that needle, frame after frame, and no steel goes through it)
  const PAST = 5;
  const underStem = (pts, F, xd, e, al = N.A_CLOSED, inLoop = false) => {
    if (!pts.length) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [xa, ua, na] = toFrame(F, xd, pts[i - 1]), [xb, ub, nb] = toFrame(F, xd, pts[i]);
      if (xa * xb < 0) {
        const t = xa / (xa - xb), uc = lerp(ua, ub, t), nc = lerp(na, nb, t), ac = uc - UV - e;
        const top = al > N.A_OPEN - 1e-3 ? Math.max(0, latchTop(ac, al)) : 0;
        const leg = inLoop && !(pts[i - 1].head && pts[i].head);
        if (ac > N.TAIL && ac < N.RO + RY + PAST && nc < (leg ? top + 3.0 : top) && nc > stemBot(ac) - 0.5) {
          // (it stays under until the needle's tip has gone past the crossing, and only then goes back to its own way, over the
          // needle's next PAST of travel: let go sooner it would go up through the hook)
          const f = 1 - smoothstep(N.RO + RY, N.RO + RY + PAST, ac), sa = Math.sign(xa), off = (N.T / 2 + 0.5) * f;
          const nu = lerp(nc, stemBot(ac) - 0.6, f), uu = lerp(uc, Math.min(uc, U_FAR + nu), f);
          out.push(F(xd + sa * off, uu, nu), F(xd - sa * off, uu, nu));
        }
      }
      out.push(pts[i]);
    }
    return out;
  };
  // then, on the finely sampled yarn, nothing comes nearer a stem (its side, top or underside, up to
  // the hook) than a drawn yarn radius and a little: a point closer is moved straight out
  const clearStem = (pts, F, xd, e, al = N.A_CLOSED, hook = false) => {
    if (!pts.length) return pts;
    const c = RY + 0.05, h = N.T / 2, r0 = N.HB, r1 = (N.HB + N.RO) / 2;
    // (sd: the side the yarn last came from; one inside the stem goes out the top, the bottom or that side)
    const out = (p, sd) => {
      const [lx, u, n] = toFrame(F, xd, p), a = u - UV - e;
      if (hook && a >= 0 && Math.abs(lx) < h + c) {
        // (the hook, for a needle whose loop has left it: yarn keeps out of its wall, in the throat or outside)
        const r = Math.hypot(a, n - N.HB), th = Math.atan2(n - N.HB, a);
        if (th < -Math.PI / 2 || th > N.TIP || r <= r0 - c || r >= N.RO + c) return p;
        const to = r < r1 ? r0 - c : N.RO + c;
        return F(xd + lx, UV + e + a * to / r, N.HB + (n - N.HB) * to / r);
      }
      if (a <= N.TAIL || a >= 0) return p;
      // (an open latch lies back along the top of the stem: its top counts as the stem's)
      const sb = stemBot(a), tp = al > N.A_OPEN - 1e-3 ? Math.max(0, latchTop(a, al)) : 0;
      const qx = clamp(lx, -h, h), qn = clamp(n, sb, tp), dx = lx - qx, dn = n - qn, d = Math.hypot(dx, dn);
      if (d >= c) return p;
      if (d > 1e-6) return F(xd + qx + dx * c / d, u, qn + dn * c / d);
      const f = [[h - sd * lx, sd, 0], [tp - n, 0, 1], [n - sb, 0, -1]].sort((A, B) => A[0] - B[0])[0];
      return F(xd + (f[1] ? f[1] * (h + c) : lx), u, f[2] ? (f[2] > 0 ? tp + c : sb - c) : n);
    };
    const sideOf = (p, prev) => { const lx = p.x - xd; return Math.abs(lx) > h ? Math.sign(lx) : prev; };
    let sd = 1;
    for (const p of pts) if (Math.abs(p.x - xd) > h) { sd = Math.sign(p.x - xd); break; }
    let sides = pts.map(p => (sd = sideOf(p, sd)));
    let q = pts.map((p, i) => out(p, sides[i]));
    // (yarn that went in at the top and out at the bottom, or the other way, goes round the side instead;
    // yarn that went in at one side and out at the other goes under, as a leg does: see underStem)
    {
      const r = [q[0]], rs = [sides[0]];
      for (let i = 1; i < q.length; i++) {
        const [xa, ua, na] = toFrame(F, xd, q[i - 1]), [xb, ub, nb] = toFrame(F, xd, q[i]), am = (ua + ub) / 2 - UV - e;
        if (am > N.TAIL && am < 0 && xa * xb < 0 && Math.min(Math.abs(xa), Math.abs(xb)) > h + c - 0.05) {
          const sb = stemBot(am), tp = al > N.A_OPEN - 1e-3 ? Math.max(0, latchTop(am, al)) : 0, nm = (na + nb) / 2;
          if (nm > sb - c + 0.05 && nm < tp + c - 0.05) {
            const nu = sb - c - 0.1, uu = Math.min((ua + ub) / 2, U_FAR + nu), sa = Math.sign(xa);
            r.push(F(xd + sa * (h + c), uu, nu), F(xd - sa * (h + c), uu, nu)); rs.push(sa, -sa);
          }
        }
        if (am > N.TAIL && am < 0 && Math.abs(xa) < h + c && Math.abs(xb) < h + c && Math.abs(na - nb) > 2 * c) {
          const sb = stemBot(am), tp = al > N.A_OPEN - 1e-3 ? Math.max(0, latchTop(am, al)) : 0, sd = sides[i - 1];
          if (Math.min(na, nb) <= sb - c + 0.05 && Math.max(na, nb) >= tp + c - 0.05) {
            const [n1, n2] = na > nb ? [tp, sb] : [sb, tp];
            r.push(F(xd + sd * (h + c), lerp(ua, ub, 0.25), n1), F(xd + sd * (h + c), lerp(ua, ub, 0.75), n2)); rs.push(sd, sd);
          }
        }
        r.push(q[i]); rs.push(sides[i]);
      }
      q = r; sides = rs;
    }
    // (points pushed out onto two faces leave a chord across the corner between them: fill it)
    for (let pass = 0; pass < 4; pass++) {
      const r = [q[0]], rs = [sides[0]];
      for (let i = 1; i < q.length; i++) {
        // (only where this stem moved the yarn: a gap another stem left is that stem's to fill)
        if (q[i].distanceTo(q[i - 1]) > 0.3) { const m = q[i - 1].clone().lerp(q[i], 0.5), o = out(m, sides[i - 1]); if (o !== m) { r.push(o); rs.push(sides[i - 1]); } }
        r.push(q[i]); rs.push(sides[i]);
      }
      if (r.length === q.length) break;
      q = r; sides = rs;
    }
    return q;
  };
  // (a loop moved off its needle and knitted into the next stitch along: it leans over, behind that one)
  const jLoop = (x, D) => { const o2 = []; for (let sv = -Math.PI / 2; sv <= Math.PI / 2 + 1e-6; sv += JS) o2.push(jp(x, D, sv)); return o2; };
  const leaning = (x, D) => jLoop(x, D).map((p, q, l) => { const k = Math.max(0, Math.sin(Math.PI * q / (l.length - 1))); p.x += Pw * k; return p.add(V(0, 0.7 * k, 0)).add(FB(0, 0, 1.3 * Math.sqrt(k)).sub(FB(0, 0, 0))); });
  // (a loop bound off: off its needle and drawn down, it lies along the top of the fabric, on the gap side, over to the next stitch)
  const boundLoop = (x, D, g) => [jp(x, D, -Math.PI / 2), ...[V(x - 0.9, -2.3, -0.7), V(x + 0.6, -2.15, -1.9), V(x + 2.4, -2.1, -2.1), V(x + 3.3, -2.15, -2.6), V(x + 2.5, -2.3, -3.1), V(x + 1.6, -2.3, -2.5), V(x + 1.35, -2.3, -1.2)].map(p => p.add(V(0, g, 0))), jp(x, D, Math.PI / 2)];
  const rig = { front, back, tubes, mats, bedF, bedB };
  // state: { from, to, tau, empty: Set of wale indices with no loop, stacked: wale index holding an extra loop }
  rig.draw = s => {
    fadeTo(mats, s.show ?? 1);
    const tau = s.tau, from = s.from, to = s.to ?? from + 1;
    let rack = 0, ef = xs.map(() => 0), eb = xs.map(() => E.BACK_IDLE), head = null, alphaF = xs.map(() => N.A_CLOSED), where = 'front', h = null, R_ = 0;
    const xf = xs[from];
    // (the needle the loop is moved onto holds its own loop too: the two make room for each other)
    const toQ = tau >= 0.48 ? ease(seg(lerp(0.10, 0.97, seg(tau, 0.48, 0.60)), 0.52, 0.72)) : 0;
    if (tau < 0.36) {
      const tx = lerp(0.10, 0.97, tau / 0.36);
      const m = moving(xf, NF, NB, tx, 0, xf + BDX, t => 1 - ease(seg(t, 0.89, 0.97)));   // (its near side crosses its own needle's hook only once the back needle has carried it down past that)
      ef[from] = m.ed; eb[from] = m.er + E.BACK_IDLE * (1 - ease(seg(tx, 0.2, 0.36))); head = m.head; alphaF[from] = m.h.alpha; h = m.h; where = m.h.mode === 'gone' ? 'back' : 'front';
      R_ = ease(seg(tx, 0.52, 0.72));
    } else if (tau < 0.48) {
      rack = ease(seg(tau, 0.36, 0.48)); where = 'back'; R_ = 1; eb[from] = 0;
      head = headInHook(xf + BDX + rack * Pw, UV, HOOKY, NB);
    } else {
      rack = 1;
      const tx = lerp(0.10, 0.97, seg(tau, 0.48, 0.60));
      // (it lands in the hook above that needle's own loop, which has slid down the stem to make room)
      const m = moving(xs[to] + BDX, NB, NF, tx, 0.4, xs[to]);
      eb[from] = m.ed; ef[to] = m.er; head = m.head; h = m.h;
      alphaF[to] = inside(-0.45 * toQ - m.er).alpha; where = m.h.mode === 'gone' ? 'front' : 'back';
      R_ = 1 - ease(seg(tx, 0.52, 0.72));
    }
    // needles: front at xs; back needles at xs + rack (the back bed shifts under them)
    front.forEach((n, i) => n.place(xs[i], ef[i], i === from || (i === to && tau >= 0.48) ? alphaF[i] : (s.empty && s.empty.has(i) ? N.A_OPEN : N.A_CLOSED)));
    back.forEach((n, i) => n.place(xs[i] + BDX + rack * Pw, eb[i], N.A_OPEN));
    backHolder.position.x = rack * Pw;
    // yarn: the course on the needles (each needle's own loop), the moving loop, and the fabric below,
    // all on the same clash-free jersey path as the knitting animations (see THE FABRIC)
    const empty = s.empty || new Set();
    const live = xs.map((_, i) => !empty.has(i) || i === from);
    // (a loop spread on the spring, or held across the gap on the other bed, draws its fabric up: it has no more yarn than it had; as in knitRow.
    // At the edge, where one loop makes the whole trip, the fabric hangs a little lower before it starts: that is the yarn the trip takes up)
    const up = !h ? 1 : h.ul == null ? 1 : clamp((h.ul - UV) / (XFER_U - UV)), g0 = (s.edge ? 1.02 : 1) * Math.min(2, lerp(9, 1.4, smoothstep(1, 5, ef[from]))) * (tau < 0.36 ? up * (1 - 1 * smoothstep(0.24, 0.36, tau)) : tau < 0.48 ? 0 : lerp(0, 1, smoothstep(0.48, 0.52, tau)) * (1 - 0.5 * smoothstep(0.57, 0.6, tau)));
    const give = xs.map((_, i) => (g0 - 0.6 * (s.edge ? 1 - smoothstep(0.02, 0.2, tau) : 0)) * Math.exp(-(((i - from) / GIVE_W) ** 2)));
    // k1: how far the far leg goes round under the back needle; k2: under the receiving front needle; lean: see below
    const tA = lerp(0.10, 0.97, clamp(tau / 0.36)), tB = lerp(0.10, 0.97, seg(tau, 0.48, 0.60));
    const k1 = tau < 0.36 ? ease(seg(tA, 0.1, 0.3)) : 1 - ease(seg(tB, 0.785, 0.93)), k2 = tau < 0.48 ? 0 : ease(seg(tB, 0.1, 0.34));
    const k3 = tau < 0.36 ? ease(seg(tA, 0.5, 0.78)) : 1, kx = tau < 0.36 ? ease(seg(tA, 0.88, 0.97)) : 1;   // (out past the hook first, beside the needle; then across it)
    const lean = tau < 0.36 ? k1 : tau < 0.48 ? 1 : 1 - ease(seg(tB, 0.8, 0.93));
    const segs = { left: [], mid: [], right: [] };
    let prev = -1;
    xs.forEach((x, i) => {
      // (s.bind: a bind-off. The loops already bound off stay along the top of the fabric, each leaning into the next)
      const bound = s.bind && i < from; if (!live[i] && !bound) return;
      const part = i < from ? 'left' : i === from ? 'mid' : 'right';
      const P2 = segs[part];
      if (prev < 0) P2.push(...jEdge(x, DC1 - give[i], -1));
      else P2.push(...spanGap(xs[prev], x, DC1 - give[prev], DC1 - give[i]));
      // (the receiving needle's own loop slides down its stem to make room; its two ends stay out in the
      // gap, in front of the verge, rather than following it back into the trick walls)
      const hd = i === from ? head : headInHook(x, UV - (i === to ? 0.45 * toQ : 0), HOOKY);
      if (i === from) for (const p of hd) p.head = true;
      if (i === to && toQ > 0) for (const j of [0, 4]) hd[j] = NF(hd[j].x, UV - 0.3, HOOKY - 0.6 - 0.45 * toQ);
      if (bound) { P2.push(...boundLoop(x, DC1 - give[i], give[i])); prev = i; return; }
      const th = jThru(x, DC1 - give[i]);
      if (i !== from) {
        // (a neighbour's near leg leans away from the moving loop's far side as that passes it: lean)
        const near = i === to && tau < 0.48 ? lean * (1 - rack) : i === to + 1 && tau > 0.36 ? lean * rack : 0;
        if (near) { th.L.x += 0.4 * near; hd[0].x += 0.25 * near; hd[1].x += 0.1 * near; }
        legsAndHead(P2, hd, th, 0, 0, 0, 0, near ? { L: hd[0].clone().lerp(th.L, 0.5).add(V(0.45 * near, 0, 0)), R: hd[4].clone().lerp(th.R, 0.5), k: 1 } : null);
      } else {
        // THE MOVING LOOP. Its near leg goes straight from its head to its wale, standing out in the gap. The back needle, and then the
        // receiving front needle, are inside the loop, so its far leg goes round the far side of each and back under it.
        const nearMid = hd[0].clone().lerp(th.L, 0.4).addScaledVector(U_DIR, 0.5 * R_ + 0.5 * toQ);
        // (held beside its own needle, it passes out over the end of that needle's empty hook: k3)
        const nearLow = hd[0].clone().lerp(th.L, 0.75).lerp(V(xs[from] - lerp(1.3, 0.2, kx), 0.7, -2.6), k3);
        const xb = xs[from] + BDX + rack * Pw, z1 = lerp(-2.6, -1.1, smoothstep(0, 9, eb[from])), y1 = lerp(-0.95, -1.75, smoothstep(0, 9, eb[from]));
        const last = hd[4].clone().lerp(th.R, 0.75).lerp(V(xs[to], -1.35, -2.5), k2);
        P2.push(th.L, nearLow, nearMid, ...hd, ...[V(xb + 1.2, y1 + 1.1, z1), V(xb, y1, z1)].map((v, q) => hd[4].clone().lerp(last, (q + 1) / 3).lerp(v, k1)), last, th.R);
      }
      prev = i;
    });
    segs[prev < from ? 'mid' : prev === from ? 'mid' : 'right'].push(...jEdge(xs[prev], DC1 - give[prev], 1));
    // join the parts so the course stays one yarn: the moving loop's ends meet its neighbours'
    if (segs.left.length && segs.mid.length) segs.mid.unshift(segs.left[segs.left.length - 1].clone());
    if (segs.right.length && segs.mid.length) segs.right.unshift(segs.mid[segs.mid.length - 1].clone());
    // the fabric below: three courses, each the same yarn as the one above it, come round the edge
    // (s.edge: the edge loop has been moved in before every row, so each course down is one loop wider, and its last loop leans over,
    // behind the next, into the stitch knitted through the two of them)
    const lo0 = s.edge ? from : 0, loOf = c => Math.max(0, lo0 - c);     // (c: 0 the course on the needles, 1 the one below it …)
    const end = (c, sd) => { const i = sd < 0 ? loOf(c) : xs.length - 1, q = jEdge(xs[i], DC1 - give[i] + c * HC, sd); return sd < 0 ? q[0] : q[q.length - 1]; };
    const below = [0, 1, 2].map(c => {
      const lo = loOf(c + 1), leans = s.edge && lo < loOf(c), D = i => DC1 - give[i] + (c + 1) * HC, P3 = [...jEdge(xs[lo], D(lo), -1)];
      xs.forEach((x, i) => {
        if (i < lo) return; if (i > lo) P3.push(...jGap(xs[i - 1], D(i - 1), D(i)));
        P3.push(...(leans && i === lo ? leaning(x, D(i)) : jLoop(x, D(i))));
      });
      P3.push(...jEdge(xs[xs.length - 1], D(xs.length - 1), 1));
      if (c < 2) { const sd = c % 2 ? -1 : 1, q = edgeLoop(end(c + 2, sd), end(c + 1, sd), sd); if (sd < 0) P3.unshift(...q); else P3.push(...q.reverse()); }
      return yarnPath(P3);
    });
    // the course on the needles is one yarn, in three colours: relaxed round the steel and itself in one piece (relaxYarns), then cut
    // again where the moving loop meets its neighbours, half way along the stretches between them
    const whole = [...segs.left, ...segs.mid.slice(segs.left.length ? 1 : 0), ...segs.right.slice(1)], cutAt = [segs.left[segs.left.length - 1], segs.right[0]].map(p => p && p.clone());
    { const q = edgeLoop(end(1, -1), end(0, -1), -1); whole.unshift(...q); }
    const one = [yarnPath(whole)];
    { let root = scene; while (root.parent) root = root.parent; scene.updateMatrixWorld(true);
      const loose = s.edge && lo0 > 0 ? below : [];
      relaxYarns([one[0], ...loose], loose.length ? [] : below.slice(0, 2), [...front, ...back].map(n => ({ g: n.g, x: n.x, alpha: n.latch.rotation.x })), bedClearance(root), null, { rest: [lengthOf(below[0]) * ((live.filter(Boolean).length + (s.bind ? 0.75 * from : 0)) / (xs.length - loOf(1))) * (s.edge ? 0.95 : 1)], ends: 0.9 }); }
    const at = p => { let b = 0, bd = Infinity; one[0].forEach((q, i) => { const d = q.distanceToSquared(p); if (d < bd) { bd = d; b = i; } }); return b; };
    const a = cutAt[0] ? at(cutAt[0]) : 0, b = cutAt[1] ? at(cutAt[1]) : one[0].length - 1, raw = { raw: true };
    // (named for how many loops it has: after a decrease and a row it is another course)
    const cn = 'course' + (s.bind ? from + 1 : live.filter(Boolean).length) + '_'; for (const id in tubes.all) if (/^course/.test(id) && !id.startsWith(cn)) tubes.hide(id);
    tubes.set(cn + '.a', one[0].slice(0, a + 1), mats.passive, undefined, raw); tubes.set(cn + '.b', one[0].slice(a, b + 1), mats.active, undefined, raw); tubes.set(cn + '.c', one[0].slice(b), mats.passive, undefined, raw);
    const fn = s.edge ? 'f' + lo0 + '_' : 'f'; for (const id in tubes.all) if (/^f\d/.test(id) && !(id.length === fn.length + 1 && id.startsWith(fn))) tubes.hide(id);
    below.forEach((pts, c) => tubes.set(fn + c, pts, mats.fab[c], undefined, raw));
    return { rack, where, head, h, ef, eb, xLoop: where === 'front' && tau >= 0.48 ? xs[to] : where === 'back' ? xf + BDX + rack * Pw : xf };
  };
  return rig;
}
const TWOBED_SAY = [
  'The front needle rises to transfer height. Its loop slides down the stem and spreads open over the transfer spring.',
  'The opposite back needle slides out, into the spread loop.',
  'The front needle withdraws. The loop stays behind, on the back needle.',
  'The back bed racks one needle sideways. The loop goes with it.',
  'The loop is transferred back to the front, onto the needle one over. That needle now holds two loops.',
];

// ------------------------------------------------------------------------------------------------
// §7 · ANIMATION 6 IN 3D — transfer, rack, transfer back; then the same move at the edge, row after
// row, and the fabric's edge steps in. Views: both beds (turnable); a side cut that follows the
// moving loop; the fabric, face on.
// ------------------------------------------------------------------------------------------------
export function mountTwoBed3D(el, hooks) {
  onRedraw(hooks);
  const host = el.querySelector('[data-km3d="twobed"]'), cutHost = el.querySelector('[data-km3d="twobed-cut"]'), fabHost = el.querySelector('[data-km3d="twobed-fab"]');
  if (!host) return null;
  const xs = Array.from({ length: 8 }, (_, i) => (i - 3.5) * P);
  const scene = new THREE.Scene();
  const ground = groundColour();
  scene.background = new THREE.Color(ground); scene.fog = new THREE.Fog(ground, 80, 150);
  lights(scene);
  const rig = transferRig(scene, xs, { cutX: [] });
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  const view = makeView(host, cam);
  const controls = new OrbitControls(cam, host.querySelector('canvas'));
  controls.enablePan = false; controls.minDistance = 10; controls.maxDistance = 160;
  const home = () => { cam.position.set(15.3, 45.4, 49.9); controls.target.set(-2, 6.5, -2.5); controls.update(); };
  home();
  controls.addEventListener('change', () => hooks.redraw && hooks.redraw());
  // the cut follows the moving loop
  const cam2 = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  cam2.position.set(80, 4, -2.2); cam2.lookAt(0, 4, -2.2);
  const clipA = new THREE.Plane(V(-1, 0, 0), 0), clipB = new THREE.Plane(V(1, 0, 0), 0);
  const cut = cutHost ? makeView(cutHost, cam2, { ortho: { half: 15.5 }, clip: [clipA, clipB] }) : null;
  // the fabric, face on, knitted as you watch (liveFabric)
  const fab = fabricView(fabHost, 6.6);
  const api = { home, look: (p, t) => { cam.position.set(...p); controls.target.set(...t); controls.update(); } };
  api.draw = t => {
    const phase2 = t >= 0.60;
    // (phase 2, four decreases: in each, the move takes the first 65% and a row is knitted in the rest)
    const u = phase2 ? seg(t, 0.60, 0.98) * 4 : 0, nDec = phase2 ? Math.min(3, Math.floor(u)) : 0, f = phase2 ? u - nDec : 0;
    const tau = phase2 ? Math.min(1, f / 0.65) * 0.6 : Math.min(t, 0.6), rowG = phase2 ? seg(f, 0.8, 0.998) : 0, knitG = rowG < 0.2 ? 0.15 * ease(rowG / 0.2) : rowG < 0.45 ? lerp(0.15, 0.27, (rowG - 0.2) / 0.25) : lerp(0.27, 1, (rowG - 0.45) / 0.55);
    // phase 1: needle 4 onto needle 5; phase 2: the edge loop moves in, one needle per row
    const from = phase2 ? nDec : 3;
    const empty = new Set(phase2 ? Array.from({ length: nDec }, (_, i) => i) : []);
    // (while the row is knitted the loops change over: this row's go out, the next row's come in, one loop fewer. The end of the first
    // part, and the start of the second, are a cut in the same way)
    const cutAt = Math.max(1 - Math.abs(t - 0.6) / 0.012, 0), row = phase2 && f > 0.65 ? seg(f, 0.65, 1) : 0, over = row > 0.5;
    const show = Math.min(1 - cutAt, row ? 1 - Math.sin(Math.PI * row) ** 0.5 : 1);
    const R = over ? rig.draw({ edge: true, tau: 0, from: from + 1, empty: new Set([...empty, from]), show }) : rig.draw({ edge: phase2, tau, from, empty, show });
    const L = view.lab;
    L('loop', row > 0 ? `a row on needles ${from + 2}–8: see the fabric` : R.where === 'front' && tau > 0.57 ? `needle ${from + 2} now holds two loops` : `${phase2 ? 'the edge loop' : 'the loop of needle 4'}${R.where === 'back' ? ', on the back bed' : `, to go onto needle ${from + 2}`}`, R.head[2], -60, -70, true, 'is-active');
    L('bedF', 'front bed', NF(xs[7] + 1.2 * P, -16, 0), 24, 30, true);
    L('bedB', bedBName(R), NB(xs[7] + 1.2 * P + R.rack * P, -10, 0), 24, -30, true);
    xs.forEach((x, i) => L('n' + i, String(i + 1), NF(x, -6, 0), 0, 22, true));
    view.render(scene);
    if (cut) {
      clipA.constant = R.xLoop + (R.where === 'back' ? 0 : BACK_DX) + 0.62; clipB.constant = 2.4 + 5.6 * (R.where === 'back' ? R.rack : 0) - R.xLoop;       // (as the bed racks, back as far as the loop's own column)
      const C = cut.lab;
      C('loop', R.where === 'back' ? 'loop: on the back needle' : tau > 0.5 ? `loop: on needle ${from + 2}` : R.h && R.h.ul > UV + 0.5 ? 'loop: spread on the spring' : 'loop', R.head[2], 30, -40, true, 'is-active');
      C('f', 'front needle', NF(R.xLoop, UV + Math.max(...R.ef) - 20, -1), 20, 50, true);
      C('b', 'back needle', NB(R.xLoop, UV + Math.max(...R.eb) - 14, -1), -20, 50, true);
      cut.render(scene);
    }
    if (fab) {
      // three courses, the top one on the needles. Phase 1: needle 4's loop goes to the back bed, leans
      // over as the bed racks and comes down on needle 5. Phase 2: the edge loop moves in one needle,
      // then a row is knitted one needle narrower; four times
      const courses = [{ lo: 0, hi: 7 }, { lo: 0, hi: 7, join: 1 }, { lo: 0, hi: 7, join: -1 }], moves = [];
      const steps = tt => ({ up: smoothstep(0.06, 0.34, tt), rack: seg(tt, 0.36, 0.48), down: seg(tt, 0.48, 0.6) });
      if (!phase2) { if (tau > 0) moves.push({ c: 2, from: 3, to: 4, ...steps(tau) }); }
      else {
        for (let r = 0; r < nDec; r++) { moves.push({ c: 2 + r, from: r, to: r + 1, up: 1, rack: 1, down: 1, lit: false }); courses.push({ lo: r + 1, hi: 7, join: r % 2 ? -1 : 1 }); }
        if (tau > 0) moves.push({ c: 2 + nDec, from: nDec, to: nDec + 1, ...steps(tau) });
        // (the carrier lays the row, from the side the last one ended at, and then the needles draw it through)
        if (row > 0) { const sd = nDec % 2 ? -1 : 1, a = sd > 0 ? xs[7] + 0.6 * P : xs[nDec + 1] - 0.6 * P, b = sd > 0 ? xs[nDec + 1] - P : xs[7] + P; courses.push({ lo: nDec + 1, hi: 7, g: knitG, active: true, join: sd, laid: row < 0.42 ? [lerp(a, b, seg(row, 0.11, 0.41)), -sd, seg(row, 0, 0.11)] : null }); }
      }
      fadeTo(fab.mats, 1 - cutAt);
      fab.live(xs, { courses, moves, lit: row === 0 }, (lab, F) => {
        const done = nDec + (tau > 0.57 ? 1 : 0);
        lab('edge', phase2 ? `each move in makes the piece a wale narrower: ${done}` : tau > 0.57 ? 'needle 4 empty: a wale narrower from here on' : 'to end column 4, its loop moves onto needle 5', V(0, -F.height - 1.5, 0), 0, 14, true, 'km3-lab--cap');
      });
    }
    return { step: Math.min(4, Math.floor(tau / 0.12)), phase2 };
  };
  return api;
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 3: HOLD (short rows) and TRANSFER (one wale narrower), eight needles each, every panel
// with its needles and its fabric face on.
// ------------------------------------------------------------------------------------------------
const TIPLEN = 6.5;   // the needles' visible length in the face-on views
function fabricView(host, rowsMax, fo = {}) {
  if (!host) return null;
  const top = fo.top ?? 0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(groundColour()); lights(scene);
  const tubes = tubePool(scene), mats = { active: yarnMat(PAL.active), passive: yarnMat(PAL.passive) };
  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  const v = makeView(host, cam, { ortho: { half: 10 } });
  // (framed from the needle tips at the top down to the deepest course: the needle line stays put)
  const H = rowsMax * 3.9, fy = -H / 2 + 1.0 + top / 2;
  cam.position.set(0, fy, 80); cam.lookAt(0, fy, 0);
  return {
    v, scene, tubes, mats,
    draw(xs, spec, labs) {
      const key = JSON.stringify(spec);
      if (this.key !== key) { this.key = key; this.F = fabricPanel(tubes, 'r', xs, spec, { mats }); }
      return this.show(labs);
    },
    // (knitted as you watch: liveFabric, every frame; an unchanged yarn keeps its tube)
    live(xs, st, labs, lo = {}) {
      // the needles' tips along the top, each through the loop it holds (head behind it, legs in front)
      if (!this.tips) {
        const m = new THREE.MeshStandardMaterial({ color: PAL.steel, metalness: 0.5, roughness: 0.35 });
        // (each ends at the heads of its loops, which lie behind it: below that a loop's sides cross in front)
        this.tips = xs.map(x => { const t = named('needle tip', new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.3, 10), m)); t.position.set(x, 1.75, 0.2); scene.add(t); return t; });
      }
      this.F = (lo.gen || liveFabric)(tubes, 'r', xs, st, { mats, yarn: lo.yarn });
      // (each reaches down through its old loop to the new yarn, then draws back with it: the fabric says
      // how deep each tip is)
      if (this.F.tips) this.tips.forEach((t, k) => { t.scale.y = TIPLEN / 3.3; t.position.y = -this.F.tips[k] + 0.35 + TIPLEN / 2; });
      return lo.defer ? this.F : this.show(labs);
    },
    show(labs) {
      const F = this.F;
      v.fit(H / 2 + 3.6 + top / 2, F.width / 2 + (fo.padX ?? 3.4));
      labs && labs(v.lab, F);
      v.render(scene);
      return F;
    },
  };
}
function needleScene() {
  const scene = new THREE.Scene(), ground = groundColour();
  scene.background = new THREE.Color(ground); scene.fog = new THREE.Fog(ground, 80, 150);
  lights(scene);
  return scene;
}
function orbit(view, cam, home, hooks) {
  const c = new OrbitControls(cam, view.canvas);
  c.enablePan = false; c.minDistance = 10; c.maxDistance = Math.max(160, home.pos.distanceTo(home.target) * 1.6);
  const h = () => { cam.position.copy(home.pos); c.target.copy(home.target); c.update(); };
  h();
  c.addEventListener('change', () => hooks.redraw && hooks.redraw());
  return h;
}
export function mountHold3D(el, hooks) {
  onRedraw(hooks);
  const q = s => el.querySelector(`[data-km3d="${s}"]`);
  const xs = Array.from({ length: 8 }, (_, i) => (i - 3.5) * P);
  const api = { homes: [] };
  // ---- hold: needles 1–4 keep their loops; 5–8 knit three short rows
  if (q('hold')) {
    const scene = needleScene();
    makeBed(scene, xs, { ext: 1.2 * P, cutX: [] });
    const rowB = knitRow(scene, { xs: xs.slice(4), alternate: true, meet: -1, timing: { mode: 'sync' } });
    const rowA = knitRow(scene, { xs: xs.slice(0, 4), actions: () => ['miss', 'miss', 'miss', 'miss'], fabricMoves: false, meet: 1 });
    rowA.carrier.visible = false; rowA.oldName = 'held';
    const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 400);
    const view = makeView(q('hold'), cam);
    api.homes.push(orbit(view, cam, { pos: V(10, 44, 54), target: V(0.5, 1.5, -2.5) }, hooks));
    const fab = fabricView(q('hold-fab'), 7.5);
    // (the knock-over, where the old loops go over the hooks, is given more of each row's time than the needles' waits)
    const slow = u => u < 0.1 ? lerp(0, 0.16, u / 0.1) : u < 0.5 ? lerp(0.16, 0.6, (u - 0.1) / 0.4) : u < 0.88 ? lerp(0.6, 0.82, (u - 0.5) / 0.38) : lerp(0.82, 1, (u - 0.88) / 0.12);
    api.hold = T => {
      const total = Math.min(3, T * 3.3), pass = Math.min(2, Math.floor(total)), t = total >= 3 ? 1 : slow(total - pass);
      // (the last full course ended at needle 8, so the first short row starts there)
      const M = rowB.model(pass + 1, t, { low: -3.4 }), MA = rowA.model(1, 0, { low: -3.4 });
      // (the courses under the held loops go on under the knitting needles, one course deeper there for every short row)
      const down = (pass + M.W[0].k) * 3.9; rowB.gives(M.W, false);
      rowA.sag = [0.66, 0.74, 0.82, 0.9].map((f, i) => f * down - [0.3, 0.6, 0.9, 1.2][i] * M.W[0].give);   // (and up a little with the fabric beside it, as that is drawn up)
      rowB.courses = 5 + pass; rowB.knitted = pass; rowB.oldName = 'old' + pass; rowB.meets = age => (age > pass ? rowA.depth(MA, 1, age - pass) : null); rowA.meets = age => rowB.depth(M, -1, age + pass);
      // (the held needles are placed first: the knitting row's yarn, running out to its carrier past
      // needle 5, is relaxed round them too)
      const YA = rowA.draw(MA, { handover: false });
      rowB.neighbours = rowA.needles; rowB.neighbourYarns = [YA.old, ...YA.fabric.slice(0, 2)];
      [0, 1, 2].forEach(k => k !== pass && rowB.tubes.hide('old' + k));
      rowB.draw(M);
      rowA.tubes.hide('new'); rowA.carrier.visible = false;
      rowB.carrier.visible = true;                             // (after the last row it waits where the yarn runs up to it)
      const L = view.lab;
      L('held', 'held: 1–4 keep their loops', NF(xs[1] * 0.5 + xs[2] * 0.5, UV + 1, 0), -10, -86, true);
      L('knit', total < 3 ? `knitting: 5–8, row ${pass + 1} of 3` : 'knitting: 5–8, three rows', NF(xs[5] * 0.5 + xs[6] * 0.5, UV + 1, 0), 10, -86, true, 'is-active');
      L('car', 'carrier', rowB.carrier.position, 30, -24, true);
      xs.forEach((x, i) => L('n' + i, String(i + 1), NF(x, -9, 0), 0, 26, true));
      view.render(scene);
      if (fab) {
        // three full courses, then a short row on 5–8 for each pass, drawn down as its needles knit it
        // (each wale as far as its needle has drawn its new loop through: the model's q)
        const courses = [{ lo: 0, hi: 7 }, { lo: 0, hi: 7, join: 1 }, { lo: 0, hi: 7, join: -1 }];
        const gq = k => { const w = M.W[k - 4]; return w ? ease(Math.max(w.q, w.k)) : 0; };
        for (let r = 0; r <= pass; r++) {
          const now = r === pass && total < 3;
          const side = r % 2 ? -1 : 1;
          courses.push({ lo: 4, hi: 7, g: now ? gq : 1, join: side, joinOut: side < 0 ? 0.7 : 1.4, laid: now && t < 0.53 ? [rowB.carrier.position.x, M.dir, seg(t, 0.02, 0.2)] : null, active: now });
        }
        fab.live(xs, { courses }, (lab, F) => {
          lab('h', 'held: 1–4 stay on their needles', V(xs[1] * 0.5 + xs[2] * 0.5, 3.4, 0), -50, -14, true);
          lab('w', total >= 3 ? 'a short-row wedge: 5–8 three rows longer' : 'the fabric, face on, hanging from the needles', V(0, -F.height - 1.5, 0), 0, 14, true, 'km3-lab--cap');
        });
      }
    };
  }
  // ---- transfer: needle 4's loop goes to the back bed, the back bed racks, the loop comes down on 5
  if (q('xfer')) {
    const scene = needleScene();
    const rig = transferRig(scene, xs, { cutX: [] });
    const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 400);
    const view = makeView(q('xfer'), cam);
    api.homes.push(orbit(view, cam, { pos: V(11, 46, 56), target: V(0, 3.5, -3) }, hooks));
    const fab = fabricView(q('xfer-fab'), 5);
    // the 2D steps (0 rest, 1 up to the back bed, 2 rack, 3 down onto 5, 4 knit a row) on the rig's τ
    const tauOf = T => T < 0.2 ? 0 : T < 0.4 ? (T - 0.2) / 0.2 * 0.36 : T < 0.6 ? 0.36 + (T - 0.4) / 0.2 * 0.12 : T < 0.8 ? 0.48 + (T - 0.6) / 0.2 * 0.12 : 0.6;
    api.xfer = T => {
      const tau = tauOf(T);
      const R = rig.draw({ tau, from: 3 });
      const L = view.lab;
      L('loop', T >= 0.81 ? 'needle 5 held two: a row knits them as one' : tau > 0.57 ? 'needle 5 holds two loops' : R.where === 'back' ? 'the loop, on the back bed' : 'the loop of needle 4', R.head[2], -50, -78, true, 'is-active');
      L('bedB', bedBName(R), NB(xs[7] + 1.2 * P + R.rack * P, -10, 0), 14, -34, true);
      xs.forEach((x, i) => L('n' + i, String(i + 1), NF(x, -9, 0), 0, 26, true));
      view.render(scene);
      if (fab) {
        // the rig's own steps, on the loop of wale 4 in the top course: up to the back bed (τ .00–.36),
        // rack (.36–.48), down onto needle 5 (.48–.60); then a row is knitted, needle 4 now empty
        const courses = [{ lo: 0, hi: 7 }, { lo: 0, hi: 7, join: -1 }, { lo: 0, hi: 7, join: 1 }];
        const g = T < 0.885 ? 0.15 * ease(seg(T, 0.86, 0.885)) : T < 0.92 ? lerp(0.15, 0.27, seg(T, 0.885, 0.92)) : lerp(0.27, 1, seg(T, 0.92, 0.995));   // (slowly while the hook turns the yarn forward through both loops)
        if (T > 0.8) courses.push({ lo: 0, hi: 7, skip: [3], g, active: true, join: -1, laid: T < 0.86 ? [lerp(xs[0] - 0.6 * P, xs[7] + P, seg(T, 0.812, 0.858)), 1, seg(T, 0.8, 0.812)] : null });
        const move = { c: 2, from: 3, to: 4, up: smoothstep(0.06, 0.34, tau), rack: seg(tau, 0.36, 0.48), down: seg(tau, 0.48, 0.6) };
        fab.live(xs, { courses, moves: tau > 0 ? [move] : [], lit: T < 0.8 }, (lab, F) => {
          lab('w', T > 0.97 ? 'needle 4 empty: one wale narrower' : tau > 0.57 ? 'two loops on needle 5' : tau > 0.48 ? 'down onto needle 5' : tau > 0.36 ? 'the back bed racks: the loop leans over' : 'to end column 4, its loop moves onto needle 5', V(0, -F.height - 1.5, 0), 0, 14, true, 'km3-lab--cap');
        });
      }
    };
  }
  api.home = () => api.homes.forEach(h => h());
  return api;
}

// ------------------------------------------------------------------------------------------------
// §12 STARTING AND FINISHING: THE CAST-ON (Eva's backlog, item C). Eight empty front needles. The
// gripper at the left holds the yarn's end. Pass 1 tucks every other needle (a knit on an empty needle
// can only catch the yarn, as a tuck does: Kaspar, MIT; Spencer p. 95); pass 2 tucks the needles it
// skipped; pass 3 knits every needle, now that each has a loop to knit through (knitRow, as in every
// other animation). The first two passes have no old loops, so their yarn is drawn here: in each hook
// it lies as a tuck's does (headInHook), and between two hooks of one pass it dips under the needle
// between them, down the gap, where the comb or the take-down would draw it.
// ------------------------------------------------------------------------------------------------
export const CASTON_PASSES = [0, 1 / 3, 2 / 3, 0.97];
export function mountCastOn3D(el, hooks) {
  onRedraw(hooks);
  const host = el.querySelector('[data-km3d="caston"]');
  if (!host) return null;
  const xs = Array.from({ length: 8 }, (_, i) => (i - 3.5) * P), NW = xs.length;
  const scene = needleScene();
  makeBed(scene, xs, { ext: 1.6 * P, cutX: [] });
  // the gripper: a clamp beside the bed's left end that holds the yarn's end until the stitches anchor it
  const gm = new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.5, roughness: 0.4 });
  const FROM = NF(xs[0] - 1.5 * P, 0.5, RY + 0.3);
  const grip = new THREE.Group(); scene.add(grip);
  for (const dz of [-1.05, 1.05]) { const j = named('gripper jaw', new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 0.7), gm)); j.position.set(-1.7, 0, dz); grip.add(j); }
  const arm = named('gripper arm', new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.6, 2.8), gm)); arm.position.set(-5.4, 0, 0); grip.add(arm);
  grip.position.copy(FROM).add(V(-0.4, 0, 0));
  const END = FROM.clone().add(V(-2.2, 0, 0));                 // the yarn's end, between the jaws
  // the knitting pass: the same knitRow as everywhere else, through the loops the two passes before it left
  const ORDER = [0, 2, 4, 6, 7, 5, 3, 1], row = knitRow(scene, { xs, courses: 0, timing: { mode: 'sync' }, laid: { order: ORDER, start: [END, FROM], rest: 156 } });
  const mats = { done: yarnMat(PAL.passive), now: yarnMat(PAL.active) };
  for (const m of [mats.done, mats.now, row.mats.passive, row.mats.active]) { m.transparent = true; m.opacity = 1; }
  const own = tubePool(scene);
  const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 400);
  const view = makeView(host, cam);
  const api = { home: orbit(view, cam, { pos: V(-6, 74, 14), target: V(-6, -3, -5) }, hooks) };
  // the hand-drawn passes: needle heights, the carrier, the yarn
  const TIPU = EYE_U - 0.4, tipAt = cx => NF(cx, EYE_U, CARRIER_N);
  const OV = 3 * P, xa = xs[0] - OV, xb = xs[NW - 1] + OV;
  // (rise to tuck height, wait for the carrier, come back to rest with the yarn in the hook: no dip, as
  // there is no old loop to pass)
  const lift = t => (t < 0.10 ? 0 : t < 0.32 ? E.TUCK * ease(seg(t, 0.10, 0.32)) : t < 0.48 ? E.TUCK : E.TUCK * (1 - ease(seg(t, 0.48, 0.74))));
  const feedT = (i, dir) => 0.27 + 0.26 * ((dir > 0 ? i : NW - 1 - i) + 3) / (NW + 5);
  const carX = (t, dir) => (dir > 0 ? lerp(xa, xb, seg(t, 0.27, 0.53)) : lerp(xb, xa, seg(t, 0.27, 0.53)));
  const head = (i, e) => headInHook(xs[i], UV + e + 0.38, HOOKY + 0.45);
  // the yarn at moment t of a pass: the needles before it in ORDER are done, and this pass's own take it as the carrier goes by (fed only
  // a moment ago, a hook's loop eases down from the straight run to the carrier, and so does the leg that leaves it, until the next is fed)
  const HALF = NW / 2, onRun = (p, A, B) => { const ab = B.clone().sub(A), k = clamp(p.clone().sub(A).dot(ab) / Math.max(1e-6, ab.lengthSq())); return A.clone().addScaledVector(ab, k); };
  // (the way into a hook held up at tuck height: over the top of it, down behind its point, and in under the point; all five points of the
  // head keep together, so the yarn never lies through the point)
  const IN = [[-0.6, 3.6], [-2.2, 2.6], [-1.9, 1.35]];
  const takeIn = (hd, A, tip, f, e) => {
    const L = hd.map(p => onRun(p, A, tip)), u = UV + e, way = new THREE.CatmullRomCurve3([L[2], ...IN.map(([a, b], k) => NF(lerp(L[2].x, hd[2].x, (k + 1) / 4), u + a, N.HB - 1 + b)), hd[2]], false, 'centripetal').getPoint(f);
    const mid = L[2].clone(); return hd.map((p, k) => way.clone().addScaledVector(L[k].clone().sub(mid), 1 - f).addScaledVector(p.clone().sub(hd[2]), f));
  };
  // (at the turn the yarn comes up from beside the last needle, so it goes over that hook with the carrier, not after it)
  const EARLY = -0.006, LATE = 0.26 * TUCK_PAST / (NW + 5);            // (only once the carrier is clear past the hook, as in knitRow's tuck)
  const edge0 = jEdge(xs[0], JB - 0.5, -1)[0];
  const laid = (pass, t) => {
    const tip = tipAt(carX(t, pass === 0 ? 1 : -1)), y = 0.5;
    const fk = ORDER.map((i, n) => { const p = n < HALF ? 0 : 1; return p < pass ? 1 : p > pass ? 0 : ease(clamp((t - feedT(i, p === 0 ? 1 : -1) - (n === HALF ? EARLY : LATE)) / 0.05)); });
    const foot = ORDER.map((i, n) => { const p = n < HALF ? 0 : 1; return p < pass ? 1 : p > pass ? 0 : ease(clamp((t - feedT(i, p === 0 ? 1 : -1) - LATE - 0.045) / 0.06)); });
    const up = i => ((ORDER.indexOf(i) < HALF) === (pass === 0) ? lift(t) : 0);
    // (home again, the yarn settles into the hook, as it lies there when the next row starts)
    const home = i => ((ORDER.indexOf(i) < HALF) === (pass === 0) ? ease(seg(t, 0.72, 0.9)) : ORDER.indexOf(i) < HALF ? 1 : 0);
    const pieces = laidPieces(ORDER, xs, i => ({ y, legs: q => legsAndHead(q, lerpPts(head(i, up(i)), headRound(xs[i], UV, HOOKY), home(i)), laidFeet(xs[i], y, ORDER.indexOf(i) < HALF ? 1 : -1)) }));
    // (at the turn the yarn goes under the last needle, on the gap side, before that needle rises: it comes back over it, into its hook)
    const turn = pass === 0 ? ease(seg(t, 0.55, 0.78)) : 1, round = pieces[HALF].splice(0, 2);
    const pts = [END.clone(), FROM.clone()]; let cut = FROM.clone();
    pieces.forEach((q, n) => {
      const f = fk[n], e = up(ORDER[n]); if (f <= 0) return;
      const A = pts[pts.length - 1].clone(), k0 = q.length - 2, h0 = q.length - 7;
      if (n === HALF) cut = pts[pts.length - 1].clone();
      // (the loop's head goes into the hook first; only then does the yarn before it go down to that loop's near foot)
      const hd = f < 1 ? takeIn(q.slice(h0, k0), A, tip, f, e) : q.slice(h0, k0), near = foot[n];
      // (and at the end of the second pass the yarn goes down under the first needle to the edge, where the row that follows starts)
      const last = n === NW - 1 ? [footAt(xs[0], y, -1), edge0] : null;
      pts.push(...q.slice(0, h0).map(p => (near < 1 ? onRun(p, A, hd[0]).lerp(p, near) : p)), ...hd, ...(n === HALF - 1 ? [...q.slice(k0), ...round].map(p => onRun(p, hd[4], tip).lerp(p, turn)) : last ? [...q.slice(k0), ...last].map(p => onRun(p, hd[4], tip).lerp(p, ease(seg(t, 0.6, 0.86)))) : q.slice(k0).map(p => onRun(p, hd[4], tip).lerp(p, foot[n + 1] ?? 0))));
    });
    const A = pts[pts.length - 1].clone(), nr = Math.floor(A.distanceTo(tip)); for (let k = 1; k < nr; k++) { const p = A.clone().lerp(tip, k / nr); pts.push(p); }
    return { pts, tip, cut };
  };
  const odd = [0, 2, 4, 6], even = [1, 3, 5, 7], REST = row.model(0, 0, { low: -3.4 }).W[0].held.alpha;
  // (the knock-over takes up a tenth of a row's time: it is given more of the last pass, to be seen)
  const slow = u => (u < 0.4 ? lerp(0, 0.55, u / 0.4) : u < 0.88 ? lerp(0.55, 0.86, (u - 0.4) / 0.48) : lerp(0.86, 1, (u - 0.88) / 0.12));
  const label = (key, text, p, dx, dy, show = true, cls = '') => view.lab(key, text, p, dx, dy, show, cls);
  api.draw = T => {
    const pass = Math.min(2, Math.floor(T * 3)), t0 = T >= 0.97 ? 1 : clamp((T - pass / 3) * 3 / (pass === 2 ? 0.91 : 1)), t = pass === 2 ? slow(t0) : t0;
    let phase = pass;
    if (pass < 2) {
      row.needles.forEach(n => n.g.visible = true); row.tubes.hide('new'); row.tubes.hide('old');
      const mine = pass === 0 ? odd : even;
      xs.forEach((x, i) => row.needles[i].place(x, mine.includes(i) ? lift(t) : 0, lerp(N.A_OPEN, REST, mine.includes(i) ? ease(seg(t, 0.72, 0.9)) : pass)));
      const { pts, tip, cut } = laid(pass, t);
      row.carrier.visible = true; row.carrier.position.copy(tip);
      // (one yarn from the gripper to the carrier: relaxed round the steel in one piece, then shown in two colours)
      const one = [yarnPath([...pts, tip.clone(), ...[1.2, 3, 8, 26].map(h => tip.clone().add(V(0, h, 0)))])];
      let root = scene; while (root.parent) root = root.parent; scene.updateMatrixWorld(true);
      relaxYarns(one, [], row.needles.map(n => ({ g: n.g, x: n.x, alpha: n.latch.rotation.x })), bedClearance(root), p => p.distanceToSquared(tip) < 0.05 || p.distanceToSquared(edge0) < 0.03 || (p.y > tip.y + 0.4 && Math.hypot(p.x - tip.x, p.z - tip.z) < 0.3), { ends: 0.9 });
      let b = 0, bd = Infinity; one[0].forEach((q, i) => { const d = q.distanceToSquared(cut); if (d < bd) { bd = d; b = i; } });
      own.set('done', one[0].slice(0, b + 1), mats.done, undefined, { raw: true }); own.set('now', one[0].slice(b), mats.now, undefined, { raw: true });
    } else {
      // pass 3: knitRow knits through the loops the two tuck passes left (its held course is that yarn: opts.laid)
      own.hide('done'); own.hide('now');
      row.draw(row.model(0, t, { low: -3.4 }));
    }
    const L = view.lab;
    L('grip', 'gripper: holds the yarn end', FROM.clone().add(V(-5, 0, 0)), -30, 40, true);
    L('car', 'carrier', row.carrier.position, 30, -24, t > 0.2 && t < 0.6);
    L('say', ['pass 1: needles 1, 3, 5 and 7 catch the yarn', 'pass 2, back: 8, 6, 4 and 2 catch it', 'pass 3: every needle knits'][phase], NF(0, -16, 0), 0, 0, true, 'km3-lab--cap');
    L('bed', 'front bed', NF(xs[7] + 1.1 * P, -6, 0), 24, 24, true);
    xs.forEach((x, i) => L('n' + i, String(i + 1), NF(x, -9, 0), 0, 26, true));
    view.render(scene);
    return { pass: phase, t };
  };
  return api;
}

// ------------------------------------------------------------------------------------------------
// (why it goes over: a loop cannot slide along its own bed, but the whole back bed can)
const bedBName = R => (R.where !== 'back' ? 'back bed' : R.rack <= 0 ? 'back bed: it can slide' : R.rack < 1 ? 'the back bed slides one needle →' : 'back bed: one needle over');
// ------------------------------------------------------------------------------------------------
// §12 THE BIND-OFF: the transfer chain (Shima EP1211341; Kaspar, MIT). Needle 1's loop moves onto
// needle 2 (transfer, rack, transfer back: transferRig, as in Animation 6); needle 2 knits one new loop
// through both; that loop moves onto needle 3; and so on, until needle 8 holds the last loop. The needle
// view shows each move; the fabric, face on (liveFabric), shows the chain each knit adds along the top.
// ------------------------------------------------------------------------------------------------
export function mountBindOff3D(el, hooks) {
  onRedraw(hooks);
  const host = el.querySelector('[data-km3d="bindoff"]'), fabHost = el.querySelector('[data-km3d="bindoff-fab"]');
  if (!host) return null;
  const xs = Array.from({ length: 8 }, (_, i) => (i - 3.5) * P);
  const scene = needleScene();
  const rig = transferRig(scene, xs, { cutX: [] });
  const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 400);
  const view = makeView(host, cam);
  const api = { home: orbit(view, cam, { pos: V(11, 46.5, 56), target: V(0, 4, -3) }, hooks) };
  const fab = fabricView(fabHost, 5.2);
  const steps = tt => ({ up: smoothstep(0.06, 0.34, tt), rack: seg(tt, 0.36, 0.48), down: seg(tt, 0.48, 0.6) });
  api.draw = T => {
    const S = bindOffAt(T), { r, tau, knit, done } = S;
    const empty = new Set(Array.from({ length: r }, (_, i) => i));
    // (while the needle knits, the two loops go out and the one drawn through them comes in: the fabric beside it shows the knitting)
    const over = done || knit > 0.5, show = !done && knit > 0 ? 1 - Math.sin(Math.PI * Math.min(1, knit)) ** 0.5 : 1;
    const R = rig.draw({ bind: true, show, ...(over ? { tau: 0, from: r + 1, empty: new Set([...empty, r]) } : { tau, from: r, empty }) });
    const L = view.lab;
    const say = done ? 'the last loop, on needle 8'
      : knit > 0 ? (over ? `needle ${r + 2} has knit one loop through both` : `needle ${r + 2} holds two loops: it knits through both`)
      : R.where === 'back' ? `the edge loop on the back bed${R.rack > 0 && R.rack < 1 ? ', racking' : ''}`
      : tau > 0.57 ? `needle ${r + 2} holds two loops` : `the edge loop, on needle ${r + 1}, to go onto needle ${r + 2}`;
    L('loop', say, R.head[2], -40, -80, true, 'is-active');
    L('bedB', bedBName(R), NB(xs[7] + 1.2 * P + R.rack * P, -10, 0), 20, -46, true);
    xs.forEach((x, i) => L('n' + i, String(i + 1), NF(x, -9, 0), 0, 26, true));
    view.render(scene);
    if (fab) {
      const courses = [{ lo: 0, hi: 7 }, { lo: 0, hi: 7, join: -1 }, { lo: 0, hi: 7, join: 1 }], moves = [], turn = { join: -1, joinOut: 1.8 };   // (the chain's first loop: its yarn comes round from the end of the last course)
      for (let j = 0; j < r; j++) { moves.push({ c: 2 + j, from: j, to: j + 1, up: 1, rack: 1, down: 1, lit: false }); courses.push({ lo: j + 1, hi: j + 1, chain: true, ...(j ? {} : turn) }); }
      if (tau > 0) moves.push({ c: 2 + r, from: r, to: r + 1, ...steps(tau) });
      // (the carrier goes on to the next needle: the yarn leaves the last loop, lies behind this needle, and is drawn through its two loops)
      const chain = r > 0 ? courses[courses.length - 1] : null;
      if (chain) chain.lead = 1 - seg(knit, 0, 0.1);
      if (knit > 0) courses.push({ lo: r + 1, hi: r + 1, chain: true, ...(r ? {} : turn), laid: [lerp(xs[r + 1] - (r ? 1 : 1.6) * P, xs[r + 1] + P, seg(knit, 0.1, 0.22)), 1], g: seg(knit, 0.2, 1), active: !done, lead: r < 6 ? seg(knit, 0.22, 0.9) : seg(knit, 0.22, 0.55) * (1 - seg(knit, 0.6, 1)) });
      fab.live(xs, { courses, moves, chain: true, lit: knit === 0 }, (lab, F) => {
        lab('w', done ? 'the bound-off edge: a chain of loops along the top' : `bound off so far: ${r + (knit > 0.5 ? 1 : 0)} of 7`, V(0, -F.height - 1.5, 0), 0, 14, true, 'km3-lab--cap');
      });
    }
    return S;
  };
  return api;
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 4: THE CARRIAGE DRAGS A CARRIER ACROSS 24 NEEDLES. Stripes (one carrier per course),
// intarsia (one carrier per block) and plating (two yarns through one carrier). Yarn A is the teal
// pair; B, C and D keep the 2D drawing's plum, indigo and mint, each with a lighter shade while it
// is being knitted.
// ------------------------------------------------------------------------------------------------
export const YARN3 = [
  { id: 'A', active: PAL.active, passive: PAL.passive, name: 'teal' },
  { id: 'B', active: '#efe6fa', passive: '#9a7cbc', name: 'plum' },
  { id: 'C', active: '#cdd1fb', passive: '#7880d8', name: 'indigo' },
  { id: 'D', active: '#e6f8e6', passive: '#8fc792', name: 'mint' },
];
const CY = { ds: 0.4, smooth: 3, radial: 8 };   // the carrier view is far off: a coarser, lighter yarn
// o: { view, NN, PASSES } — the same machine on fewer needles, for the close-ups in section 14
export function mountCarrier3D(el, hooks, o = {}) {
  onRedraw(hooks);
  const host = el.querySelector(`[data-km3d="${o.view || 'carrier'}"]`), fabHost = o.view ? null : el.querySelector('[data-km3d="carrier-fab"]');
  if (!host) return null;
  const NN = o.NN || 24, PASSES = o.PASSES || 12, xs = Array.from({ length: NN }, (_, i) => (i - (NN - 1) / 2) * P);
  const scene = needleScene();
  scene.fog.near = 150; scene.fog.far = 320;                // a wide bed seen from further back
  makeBed(scene, xs, { ext: 1.6 * P, cutX: [] });
  // the rail the carriers hang from, above the gap
  const railY = NF(0, EYE_U, CARRIER_N).y + 26, railZ = NF(0, EYE_U, CARRIER_N).z;
  const steel = new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.5, roughness: 0.4 });
  const rail = named('rail', new THREE.Mesh(new THREE.BoxGeometry(xs[NN - 1] - xs[0] + 8 * P, 0.9, 1.6), steel));
  rail.position.set(0, railY + 0.6, railZ); scene.add(rail);
  // the carriage: a housing over the needle butts that carries the cams
  const carriage = new THREE.Group(); scene.add(carriage);
  {
    const housing = named('carriage', new THREE.Mesh(new THREE.BoxGeometry(7 * P, 22, 7),
      new THREE.MeshStandardMaterial({ color: '#7d8789', metalness: 0.35, roughness: 0.5, transparent: true, opacity: 0.55, depthWrite: false })));
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(BASIS_F);
    housing.position.set(0, -41, 6.5);                       // in the bed's frame: x, u (down the bed), n (off it)
    g.add(housing); carriage.add(g);
  }
  const yarnMats = YARN3.map(Y => ({ active: yarnMat(Y.active), passive: yarnMat(Y.passive) }));
  // carriers: one per yarn, each with a coloured collar
  const carriers = YARN3.map((Y, j) => {
    // (the two rods stand one behind the other, so that two carriers can wait side by side between two needles)
    const c = makeCarrier(scene, { er: 0.77 }); c.rotation.y = Math.PI / 2;
    // (an open sleeve, so the yarn is seen running down through it rather than vanishing into a solid)
    const collar = named('carrier collar', new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.6, 14, 1, true), new THREE.MeshStandardMaterial({ color: Y.passive, roughness: 0.6, side: THREE.DoubleSide })));
    collar.position.set(0, 22, 0); c.add(collar);
    return c;
  });
  // rows of needles: one row across all 24 (stripes, plating), or one per block (intarsia)
  const TM = { t0: 0.06, dur: o.view ? 0.31 : 0.3 }; TM.delta = (1 - TM.t0 - TM.dur - 0.06) / (NN - 1);
  const g0 = new THREE.Group(); scene.add(g0);
  const row = knitRow(g0, { xs, alternate: true, courses: 2, yarn: CY, relax: true, upTo: 25.2, drop: true, timing: { mode: 'wave', t0: TM.t0, delta: TM.delta, dur: TM.dur } });
  row.carrier.visible = false;                                // the coloured carriers stand in for it
  // intarsia: each block is its own needles, its own yarn and its own carrier. blocksOf(n): the last needle of each block but the last
  const blocksOf = n => Array.from({ length: n }, (_, j) => [Math.round(j * NN / n), Math.round((j + 1) * NN / n) - 1]);
  const SEAM = 1.0;                    // (how far from the middle between two needles a block's yarn turns, and its carrier waits)
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 600);
  const view = makeView(host, cam);
  const homeFn = orbit(view, cam, o.view ? { pos: V(12, 46, 62), target: V(0, 2, 0) } : { pos: V(26, 100, 182), target: V(4, 4, 12) }, hooks);
  // the fabric, face on: the last eight courses, newest on top (plating: face left, back right)
  let fab = null;
  if (fabHost) {
    const fscene = new THREE.Scene(); fscene.background = new THREE.Color(groundColour()); lights(fscene);
    const gF = new THREE.Group(), gB = new THREE.Group(); fscene.add(gF, gB);
    const tF = tubePool(gF), tB = tubePool(gB);
    const fcam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
    const v = makeView(fabHost, fcam, { ortho: { half: 10 } });
    fab = { scene: fscene, gF, gB, tF, tB, cam: fcam, v };
  }
  const state = hooks.state;
  const api = { home: homeFn, yarns: YARN3 };
  const yarnOfPass = stripeYarn;
  api.draw = T => {
    const total = T * PASSES, p = Math.min(PASSES - 1, Math.floor(total)), t = total - p >= 1 ? 1 : total - p;
    const mode = state.mode, intarsia = mode === 'intarsia', plating = mode === 'plating', n = plating ? 2 : intarsia ? Math.max(2, state.n) : state.n;
    const blocks = blocksOf(intarsia ? n : 1), dir = p % 2 === 0 ? 1 : -1;
    const L = view.lab;
    const MM = row.model(p, t, { low: -3.4 });
    // the yarn each pass used
    const ofPass = q => (q < 0 || intarsia || plating ? 0 : yarnOfPass(q, n)), j0 = ofPass(p);
    row.col = { active: YARN3[j0].active, passive: YARN3[j0].passive };
    const tint = (m, c, k = 1) => { m.color.set(c).multiplyScalar(k); m.emissive.copy(m.color); };
    tint(row.mats.passive, YARN3[ofPass(p - 1)].passive);
    row.mats.fab.forEach((m, k) => tint(m, YARN3[ofPass(p - 2 - k)].passive, 1 - k * 0.11));
    const hand = ease(seg(t, 0.975, 1));
    yarnMats.forEach((m, j) => { m.active.color.set(YARN3[j].active).lerp(new THREE.Color(YARN3[j].passive), hand); m.active.emissive.copy(m.active.color); });
    row.plate = plating ? yarnMats[1] : null;
    const seams = blocks.slice(1).map(([a]) => (xs[a - 1] + xs[a]) / 2);
    row.blocks = intarsia ? { at: seams, gap: SEAM + 0.32, mats: yarnMats } : null;
    // (intarsia: at a seam the first block's carrier has stopped before it, and the next block's was waiting just past it)
    let bi = 0;
    seams.forEach((x, k) => { if (Math.abs(MM.cx - x) < SEAM) MM.cx = x + (MM.cx < x ? -SEAM : SEAM); if (MM.cx > x) bi = k + 1; });
    // (a block's carrier waits at its edge, at the side where it stopped, until the carriage comes to it)
    const tips = blocks.map((_, j) => NF(j < bi ? seams[j] - SEAM : j > 0 ? seams[j - 1] + SEAM : xs[0] - 3 * P, EYE_U, CARRIER_N));
    if (intarsia) Object.assign(row.blocks, { on: bi, tips });
    const Y = row.draw(MM), used = new Set([intarsia ? bi : j0]);
    const active = carriers[intarsia ? bi : j0]; active.visible = true; active.position.copy(Y.tip);
    if (intarsia) blocks.forEach((_, j) => { if (j === bi) return; carriers[j].visible = true; carriers[j].position.copy(tips[j]); used.add(j); });
    // idle carriers park at the end of the rail they were last left at (stripes)
    carriers.forEach((c, j) => {
      if (used.has(j)) return;
      if (j >= n || mode !== 'stripes') { c.visible = false; return; }
      let q = p - 1; while (q >= 0 && yarnOfPass(q, n) !== j) q--;
      let f = 0; while (q < 0 && f < 2 * n && yarnOfPass(f, n) !== j) f++;       // (not used yet: at the end its first pass starts from)
      const right = q >= 0 ? q % 2 === 0 : f % 2 === 1;
      const x = right ? xs[NN - 1] + (3 + 1.4 * j) * P * 0.5 + 2 * P : xs[0] - (3 + 1.4 * j) * P * 0.5 - 2 * P;
      c.visible = true; c.position.copy(NF(x, EYE_U, CARRIER_N));
    });
    // the carriage runs just ahead of the yarn: its cams lift the needles the carrier is about to feed
    // the needle being fed now, in the carriage's single wave across all 24
    const kFeed = (t - TM.t0 - 0.4 * TM.dur) / TM.delta;
    const camX = (dir > 0 ? xs[0] + kFeed * P : xs[NN - 1] - kFeed * P) + dir * 1.2 * P;
    carriage.position.x = clamp(camX, xs[0] - 6 * P, xs[NN - 1] + 6 * P);
    L('carriage', 'carriage (cams inside)', NF(carriage.position.x, -30, 13), 0, -40, true);
    carriers.forEach((c, j) => L('car' + j, YARN3[j].id + (plating && j === 0 ? '+B' : ''), c.position.clone().add(V(0, 24, 0)), 0, -16, c.visible, used.has(j) ? 'is-active' : ''));
    L('bed', 'front bed', NF(xs[NN - 1] + 1.4 * P, -20, 0), 20, 30, true);
    if (o.view) {
      L('a', plating ? 'every hook takes both yarns' : 'yarn A: needles 1–4', NF(plating ? 0 : (xs[0] + xs[3]) / 2, -13, 0), 0, 0, true, 'km3-lab--cap');
      L('b', plating ? 'A (teal) in front, B (plum) behind it' : 'yarn B: needles 5–8', NF(plating ? 0 : (xs[4] + xs[7]) / 2, plating ? -17 : -13, 0), 0, 0, true, 'km3-lab--cap');
      xs.forEach((x, i) => L('n' + i, String(i + 1), NF(x, -7, 0), 0, 4, true, 'km3-lab--cap'));
    }
    view.render(scene);
    if (fab) {
      // (the course the carriage is making is knitted here too, needle by needle, as it is on the machine)
      const ROWS = 8, half = plating ? 12 : NN, every = NN / half;
      const fx = Array.from({ length: half }, (_, i) => (i - (half - 1) / 2) * P), cx = (dir > 0 ? xs[0] + kFeed * P : xs[NN - 1] - kFeed * P) / every;
      const blockOf = k => blocks.findIndex(([a, b]) => k >= a && k <= b);
      const gk = k => { const w = MM.W[Math.round((k + 0.5) * every - 0.5)]; return smoothstep(0.5, 0.97, w.tau); };
      const q0 = Math.max(-2, p - ROWS), courses = [];
      for (let q = q0; q <= p; q++) {
        const now = q === p, sd = q % 2 === 0 ? -1 : 1;
        // (the lowest course fades out while the one after it is knitted, instead of going out at once)
        const low = q === q0 && p >= ROWS - 2 && p < PASSES - 1, lit = Y => { if (!low) return Y; const m = (Y.low ??= Y.passive.clone()); m.color.copy(Y.passive.color); m.emissive.copy(Y.passive.emissive); m.transparent = true; m.opacity = 1 - seg(t, 0.4, 0.95); return { active: Y.active, passive: m }; }, ofBlock = yarnMats.map(lit);
        courses.push({ lo: 0, hi: half - 1, active: now, g: now ? gk : 1, join: q > -2 ? sd : 0, laid: now ? [cx, dir, seg(t, 0, TM.t0 + 0.4 * TM.dur - 0.6 * TM.delta)] : null,
          mats: lit(yarnMats[ofPass(Math.max(q, 0))]), matsOf: intarsia ? k => ofBlock[blockOf(k)] : null, plate: plating ? lit(yarnMats[1]) : null });
      }
      const PY = { ds: 0.35, smooth: 3, radial: 8, r: 0.92 * YR };
      fab.F = liveFabric(fab.tF, 'f', fx, { courses, base: q0 + 2, level: false }, { mats: yarnMats[0], yarn: PY });
      if (plating) liveFabric(fab.tB, 'f', fx, { courses, base: q0 + 2, level: false }, { mats: yarnMats[0], yarn: PY });
      const F = fab.F;
      const H = ROWS * 3.9, fy = -H / 2 - 1.4, gap = plating ? F.width / 2 + 5 : 0;
      fab.gF.position.x = -gap; fab.gB.position.x = gap; fab.gB.rotation.y = Math.PI; fab.gB.visible = plating;
      fab.cam.position.set(0, fy, 80); fab.cam.lookAt(0, fy, 0);
      fab.v.fit(H / 2 + 3, (plating ? F.width + 10 : F.width) / 2 + 3);
      fab.v.lab('face', plating ? 'face: A shows' : '', V(-gap, 2.4, 0), 0, -6, plating);
      fab.v.lab('back', 'back: B shows', V(gap, 2.4, 0), 0, -6, plating);
      fab.v.render(fab.scene);
    }
    return { pass: p, dir };
  };
  return api;
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 5: THE CIRCULAR MACHINE. 48 needles stand in the tricks of a turning cylinder, hooks up
// and facing out; four feeders stand still around it. Each needle rises to clear before a feeder,
// takes its yarn and draws it down past the knock-over line. The tube hangs inside the cylinder and
// grows down, one course per feeder per revolution. With seamless zones on, the stitches of
// revolutions 3 to 6 are shorter and those courses pull in.
// ------------------------------------------------------------------------------------------------
export function mountCirc3D(el, hooks) {
  onRedraw(hooks);
  const host = el.querySelector('[data-km3d="circ"]');
  if (!host) return null;
  // (the zone: revolutions knitted with shorter stitches; PULL: how much smaller the tube's radius is there)
  const NN = 48, REVS = 10, FEED = [-Math.PI / 4, Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4], ZONE = [3, 6], PULL = 4.2;
  const R = NN * P / (2 * Math.PI), PITCH = 2 * Math.PI / NN;   // the needles at their real pitch
  const scene = needleScene();
  scene.fog.near = 280; scene.fog.far = 520;
  const cyl = new THREE.Group(); scene.add(cyl);           // turns with the needles
  // the cylinder: a drum just inside the needles, cut low so the tube shows through its top
  const drumMat = new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.6, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  const drum = named('cylinder', new THREE.Mesh(new THREE.CylinderGeometry(R - 1.3, R - 1.3, LEN - 8, 64, 1, true), drumMat));
  drum.position.y = -8 - (LEN - 8) / 2; scene.add(drum);
  const lip = named('cylinder lip', new THREE.Mesh(new THREE.TorusGeometry(R - 1.3, 0.45, 8, 96), new THREE.MeshStandardMaterial({ color: PAL.bedTop, metalness: 0.3, roughness: 0.6 })));
  lip.rotation.x = Math.PI / 2; lip.position.y = -8; scene.add(lip);
  // needles: hooks up, facing out (local x: tangent, u: up, n: out)
  const needles = Array.from({ length: NN }, () => makeNeedle(cyl, 'front'));
  const frame = (a, y) => {
    const t = V(Math.sin(a), 0, -Math.cos(a)), up = V(0, 1, 0), out = V(Math.cos(a), 0, Math.sin(a));
    return new THREE.Matrix4().makeBasis(t, up, out).setPosition(out.multiplyScalar(R).add(V(0, y, 0)));
  };
  const at = (a, r, y) => V(r * Math.cos(a), y, r * Math.sin(a));
  // feeders: a fixed arm with an eyelet just outside each needle's hook, its yarn coming in from above
  const steel = new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.5, roughness: 0.4 });
  const yM = YARN3.map(Y => ({ active: yarnMat(Y.active), passive: yarnMat(Y.passive) }));
  const FEY = EYE_U + 1.4, FER = R + CARRIER_N;   // (the eyelet, just above where the flat row's carrier lets the yarn go)
  FEED.forEach((fa, k) => {
    const g = new THREE.Group();
    // (the arm starts at the eyelet's rim, not its middle, where the yarn comes down)
    const arm = named('feeder arm', new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 12), steel)); arm.position.set(0, 0, 7.2); g.add(arm);
    const eye = named('feeder eyelet', new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.28, 8, 18), steel)); eye.rotation.x = Math.PI / 2; g.add(eye);
    const tag = named('feeder tag', new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.4, 14), new THREE.MeshStandardMaterial({ color: YARN3[k].passive, roughness: 0.6 })));
    tag.position.set(0, 0, 13.8); tag.rotation.x = Math.PI / 2; g.add(tag);
    g.position.copy(at(fa, FER, FEY)); g.lookAt(at(fa, FER + 10, FEY)); scene.add(g);
  });
  const CR = 0.86 * YR;                                         // (inside the circle the stitches are narrower than at the needles, and their yarn a little finer)
  // THE KNITTING at a feeder is the flat machine's: a row of needles working one after another (knitRow), seen from the feeder, so that the
  // needles come past it. It is laid out flat and relaxed as every close-up is, then bent round the cylinder. The four feeders all do the
  // same thing at the same moment, twelve needles apart, each with its own yarn: one row serves them all.
  // d: how many needles past the feeder. A feeder's stretch runs from d = -4.5 to 7.5: the needles there are at rest, and what is the new
  // yarn at its end is the held loops at the next feeder's start.
  const flat = needleScene(), WN = 17, KK = 10, xs = Array.from({ length: WN }, (_, i) => i * P), HC = 3.9;
  makeBed(flat, xs, { ext: 2 * P, cutX: [] });
  const DUR = 8, row = knitRow(flat, { xs, alternate: false, courses: 2, yarn: CY, relax: true, fromOut: 0.5, overrun: 1e6, timing: { mode: 'wave', t0: 0, delta: 1, dur: DUR } });
  // how far down a wale is drawn: by the stitch cam just past the feeder, then with the tube, which goes down evenly as it turns
  const TAKE = d => ease(seg(d, 2.6, 8)), EVEN = d => (d + 4) / 12, BLEND = { 2: 0.4, 3: 0.75 };
  // the fabric's plane, at 45 degrees to a needle where it leaves the knock-over edge, bends round to hang straight down inside the cylinder
  const Y0 = -3, BR0 = 6, ARC = BR0 * Math.PI / 4, U0 = (Y0 + W0) * S45, N0 = (Y0 - W0) * S45;
  // (zone(s): the stitch number s of any of the four yarns was knitted s / NN revolutions in. The tube's surface narrows evenly as it goes down,
  // so a stitch's head, which reaches up into the next course, counts as that much later)
  const zone = s => (hooks.state.zones ? PULL * smoothstep(ZONE[0], ZONE[0] + 0.7, s / NN) * (1 - smoothstep(ZONE[1] - 0.7, ZONE[1], s / NN)) : 0);
  // (CURL: a narrower stitch stands deeper, front to back, so that its yarns keep clear of each other)
  const CURL = 0.8;
  const bend = (y, z, pull) => {
    if (y >= Y0) return { u: (y - z) * S45, n: (y + z) * S45 };
    const l = Y0 - y, near = smoothstep(-1, -10, U0 - l), w = (z + W0) * (1 + CURL * near * pull / PULL), f = Math.max(0, Math.PI / 4 - l / BR0), sf = Math.sin(f), cf = Math.cos(f);
    const u = U0 - BR0 * (S45 - sf) - w * sf - Math.max(0, l - ARC);
    const n0 = N0 - BR0 * (cf - S45) + w * cf;
    return { u, n: n0 - pull * near, n0: n0 * (1 - near * pull / PULL) };
  };
  // everything below is made once for the first feeder and drawn four times, a quarter turn and a yarn apart
  const quads = {}, fabG = new THREE.Group(); scene.add(fabG);
  const quad = (name, geo, matOf, parent = scene) => {
    const Q = (quads[name] ??= FEED.map((_, j) => { const m = named(name + '.' + 'abcd'[j], new THREE.Mesh(undefined, yM[j].passive)); m.rotation.y = -j * Math.PI / 2; parent.add(m); return m; }));
    if (Q[0].geometry && Q[0].geometry !== geo && !Q[0].userData.keep) Q[0].geometry.dispose();
    Q.forEach((m, j) => { m.geometry = geo; m.visible = !!geo; m.material = matOf(j); });
    return Q;
  };
  const between = (pts, a, b) => { const q = pts[0].x < pts[pts.length - 1].x ? pts : pts.slice().reverse(), o = []; q.forEach((p, i) => { const r = q[i - 1]; if (r) for (const x of [a, b]) if ((r.x < x) !== (p.x < x)) o.push(r.clone().lerp(p, (x - r.x) / (p.x - r.x))); if (p.x >= a && p.x <= b) o.push(p); }); return o; };
  // the finished tube: every stitch in it only turns with the cylinder and goes down with it, so it is made in lengths of twelve stitches
  // (stitches a to b of a yarn, as they lie when stitch 0 is at the feeder)
  const LOW = d => (d - 8) / 12 * HC + JB - 0.5;               // how deep a stitch is, d needles past its own feeder
  const length12 = (a, b) => {
    const pts = [], put = (s, D, q) => { const x = jx(s * P, q), l = D - JB * Math.cos(q) + Y0, zn = zone(x / P + 12 * JB * Math.cos(q) / HC), w = -JC * Math.cos(2 * q) * (1 + CURL * zn / PULL); pts.push({ x, r: R + N0 - BR0 * (1 - S45) + w - zn, y: U0 - BR0 * S45 - (l - ARC) }); };
    for (let s = Math.floor(a) - 1; s <= b + 2; s++) {
      for (let q = Math.PI / 2 + JS; q < 1.5 * Math.PI - 1e-6; q += JS) { const f = (q - Math.PI / 2) / Math.PI, g = f * f * (3 - 2 * f); put(s - 1, lerp(LOW(1 - s), LOW(-s), g), q); }
      for (let q = -Math.PI / 2; q <= Math.PI / 2 + 1e-6; q += JS) put(s, LOW(-s), q);
    }
    const o = yarnPath(pts.map(p => at(-Math.PI / 4 - p.x / R, p.r, p.y)), { ds: 0.4, smooth: 2 });
    const X = p => { const t = -(Math.atan2(p.z, p.x) + Math.PI / 4) * R / P; return t; };   // (the stitch number there, less whole turns)
    // (cut half way between two needles at both ends)
    let c = X(o[0]) + Math.round((a - 1.5 - X(o[0])) / NN) * NN, prev = c; const q = o.map(p => { let x = X(p); x += Math.round((prev - x) / NN) * NN; prev = x; return { x, p }; }), out = [];
    q.forEach((v, i) => { const r = q[i - 1]; if (r) for (const x of [a, b]) if ((r.x < x) !== (v.x < x)) out.push(r.p.clone().lerp(v.p, (x - r.x) / (v.x - r.x))); if (v.x >= a && v.x <= b) out.push(v.p); });
    return yarnGeo(out, CR, { raw: true, radial: 8 });
  };
  const KEEP = 22, FIRST = -6, blocks = new Map(), RIGID = 43.5;   // (RIGID: from here on, past its own feeder, a stitch belongs to the finished tube)
  const fadeM = YARN3.map(Y => { const m = yarnMat(Y.passive); m.transparent = true; return m; });
  let part = null;
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 700);
  const view = makeView(host, cam);
  const homeFn = orbit(view, cam, { pos: V(76, 134, 186), target: V(0, -24, 0) }, hooks);
  const state = hooks.state;
  const api = { home: homeFn, yarns: YARN3 };
  api.draw = T => {
    const rev = T * REVS, K = rev * NN, K0 = Math.floor(K + 1e-6), ph = Math.max(0, K - K0);   // K: how many needles have gone past a feeder
    const inZone = state.zones && rev >= ZONE[0] && rev < ZONE[1];
    cyl.rotation.y = -K * PITCH;                               // three.js turns +y the other way round
    // the row at the feeder: its needle i is KK + ph - i needles past
    const dOf = i => KK + ph - i;
    const M = row.model(0, KK + ph + 0.4 * DUR, { low: -3.4, takeUp: w => TAKE(dOf(w.i)) });
    // (drawn up by the loops still over their hooks, w.give, the courses just below lie further apart, and their loops are that much longer)
    const depth = (age, w) => { const b = BLEND[age] ?? 1, b1 = age === 1 ? 0 : b; return (age - 1 + lerp(w.k, EVEN(dOf(w.i)), b1)) * HC - w.give * (1 - b1); };
    const Y = row.draw(M, { paths: true, fall: (age, w) => depth(age, w) - ((age - 1 + w.k) * HC - w.give), longer: (age, w) => { const a = depth(age, w) - depth(age - 1, w) - HC, b = depth(age + 1, w) - depth(age, w) - HC; return [age === 2 ? a : a / 2, age === 3 ? b : b / 2]; } });
    needles.forEach((n, i) => {
      const d = ((i + 6 + K + 4.5) % 12 + 12) % 12 - 4.5, w = M.W[Math.round(KK + ph - d)];
      n.g.matrix.copy(frame(i * PITCH, UV + w.e)); n.g.matrixWorldNeedsUpdate = true; n.latch.rotation.x = w.held.alpha;
    });
    // bent round the cylinder, for the first feeder (own: how many needles past its own feeder a yarn's stitches are, beyond this one's)
    const cx = (KK + ph) * P, xa = (KK - 7.5) * P, xb = (KK + 4.5) * P;
    const round = (pts, own) => pts.map(p => { const d = (cx - p.x) / P, q = bend(p.y, p.z, zone(K - 8 - 12 * (-p.y - JB + 0.5) / HC)); return at(FEED[0] + (d + snug(d, q.n0 ?? q.n)) * PITCH, R + q.n, q.u); });
    // (inside the circle the same angle is a shorter way: a loop keeps its width round its own needle)
    const snug = (d, n) => { const e = d - ph - Math.round(d - ph); return -n / (R + n) * e * (1 - 4 * e * e); };
    const tip = Y.nw.reduce((b, p, k) => (p.distanceToSquared(Y.tip) < Y.nw[b].distanceToSquared(Y.tip) ? k : b), 0);
    const fresh = round(between(Y.nw.slice(0, tip + 1), xa, 1e9), 0), top = fresh[fresh.length - 1];
    [0.6, 1.4, 3, 8, 26].forEach(h => fresh.push(V(top.x, top.y + h, top.z)));   // (straight up through the level eyelet)
    const yo = { raw: true, radial: 8 };
    // the finished tube
    fabG.rotation.y = -K * PITCH; fabG.position.y = -K / 12 * HC;
    const done = Math.floor((K0 - RIGID - 11.5) / 12), key = state.zones + ':' + K0;   // (the last whole length of twelve)
    const last = K - KEEP * 12;                                // (stitches knitted before this have gone out of the picture)
    for (const [b, B] of blocks) if (b > done || 12 * b + 12 < last || B.z !== state.zones) { B.Q.forEach(m => fabG.remove(m)); B.Q[0].geometry.dispose(); delete quads['tube course ' + b]; blocks.delete(b); }
    for (let b = Math.max(FIRST, Math.ceil(last / 12 - 1)); b <= done; b++) {
      if (!blocks.has(b)) blocks.set(b, { z: state.zones, Q: quad('tube course ' + b, length12(12 * b - 0.5, 12 * b + 11.5), j => yM[j].passive, fabG) });
      const f = clamp((last - 12 * b) / 12); blocks.get(b).Q.forEach((m, j) => { m.material = f > 0 ? fadeM[j] : yM[j].passive; if (f > 0) m.material.opacity = 1 - f; });
    }
    if (part !== key) { part = key; const a = 12 * done + 11.5, b = K0 - RIGID; quad('tube part', b - a > 0.5 ? length12(a, b) : null, j => yM[j].passive, fabG); }
    const newest = quads['tube part'] && quads['tube part'][0].visible ? quads['tube part'][0] : quads['tube course ' + done][0];
    // (each course goes on into the next feeder's stretch, a quarter turn on: their ends are brought together to the hair)
    const lines = [fresh, round(between(Y.old, xa, xb), 12), ...Y.fabric.map((pts, k) => round(between(pts, xa, xb), 12 * (k + 2)))], qt = p => V(-p.z, p.y, p.x);
    const pull = (l, i0, dv) => { let a = 0; for (let i = i0, st = i0 ? -1 : 1, prev = l[i0].clone(); i >= 0 && i < l.length; i += st) { a += l[i].distanceTo(prev); prev.copy(l[i]); if (a > 3) break; l[i].addScaledVector(dv, 1 - a / 3); } };
    for (let k = 0; k < lines.length - 1; k++) { const A = lines[k], B = lines[k + 1], e = B[B.length - 1], gap = qt(e).sub(A[0]); pull(A, 0, gap.clone().multiplyScalar(0.5)); pull(B, B.length - 1, V(gap.z, gap.y, -gap.x).multiplyScalar(-0.5)); }
    { const q = newest.geometry.parameters.path.p, e = q[q.length - 1].clone().applyAxisAngle(V(0, 1, 0), -K * PITCH), A = lines[lines.length - 1]; e.y -= K / 12 * HC; pull(A, 0, qt(e).sub(A[0])); }
    quad('new', yarnGeo(yarnPath(fresh, { ds: 0.34, smooth: 1 }), CR, yo), j => yM[j].active);
    quad('held', yarnGeo(lines[1], CR, yo), j => yM[(j + 3) % 4].passive);
    Y.fabric.forEach((_, k) => quad('tube' + (k + 2), yarnGeo(lines[k + 2], CR, yo), j => yM[(j + 2 - k) % 4].passive));
    const nc = 4 * rev, deep = d => LOW(d) + 4;
    const L = view.lab;
    FEED.forEach((fa, k) => L('f' + k, 'feeder ' + YARN3[k].id, at(fa, FER + 12, FEY), Math.cos(fa) >= 0 ? 24 : -24, -18, true));
    L('turn', 'the cylinder turns; the feeders stand still', at(Math.PI / 2, R + 2, -30), 0, 60, true);
    L('tube', 'the tube grows down inside it', V(0, -deep(Math.min(K - 12 * FIRST, KEEP * 12)), R - 3.5), 0, 40, true);
    const zd = K - (ZONE[0] + ZONE[1]) / 2 * NN;
    L('zone', 'zone: shorter stitches', V(-(R - 3.5 - PULL) * 0.82, -deep(zd), (R - 3.5 - PULL) * 0.6), -40, 0, !!state.zones && zd > 40 && zd < KEEP * 12, 'is-active');
    view.render(scene);
    return { rev, nc, inZone };
  };
  return api;
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 7: A SWEATER, PASS BY PASS, ON THE MACHINE (Eva, Dec 10). The page passes in the state
// (sweaterAt in knitting-machines-sweater.js), so the needle map and this view tell one story.
// THE BEDS IN SECTION follow Shima Seiki's four-bed patent, US 4,905,483, FIG. 1: the lower beds meet at
// 90 degrees (each 45 from horizontal) with their needle heads at the gap; the upper beds lie almost flat
// on top of them, 8 degrees below horizontal (the patent: 5-10), heads just above and outside the lower
// heads, needles pointing in and slightly up. Two-bed mode hides the upper beds.
// ON THEM: every needle (raised and petrol while it acts), the loops each holds (colour = tube), a loop
// in transfer travelling across the gap, the carriage bridging the beds, twelve yarn carriers on three
// rails above the gap (the MACH2X has 12; 1-3 are in use here), the active carrier's yarn down to the
// needle it feeds. BELOW: the sweater so far hanging down through the gap, translucent, a ghost of the
// garment as it comes off: sleeves and body side by side, the yoke above them once joined, the newest
// round always at the needles. Wale lines show the gauge (every needle, or every other).
// ------------------------------------------------------------------------------------------------
export function mountGarment3D(el, hooks) {
  onRedraw(hooks);
  const hostB = el.querySelector('[data-km3d="garment-beds"]'), hostL = el.querySelector('[data-km3d="garment-lens"]');
  if (!hostB) return null;
  const PX = 2.0, XN = n => (n - (NN - 1) / 2) * PX;
  const G = 1.0, UY = 1.7, UZ = 2.7, A8 = 8 * D2R;
  const TUBEC = { A: YARN3[0], B: YARN3[1], C: YARN3[2] };
  const scene = needleScene(); scene.fog.near = 170; scene.fog.far = 360;
  // ---- the beds: each a frame (tip of needle n, direction out along the needle, normal off the face)
  const F = {
    fl: { head: V(0, 0, G), dir: V(0, -S45, S45), nor: V(0, S45, S45) },
    bl: { head: V(0, 0, -G), dir: V(0, -S45, -S45), nor: V(0, S45, -S45) },
    fu: { head: V(0, UY, UZ), dir: V(0, -Math.sin(A8), Math.cos(A8)), nor: V(0, Math.cos(A8), Math.sin(A8)) },
    bu: { head: V(0, UY, -UZ), dir: V(0, -Math.sin(A8), -Math.cos(A8)), nor: V(0, Math.cos(A8), -Math.sin(A8)) },
  };
  for (const k in F) {
    const f = F[k], x = V(1, 0, 0);
    // a right-handed basis: x along the bed, y out along the needle, z off the face
    const z = new THREE.Vector3().crossVectors(x, f.dir);
    if (z.dot(f.nor) < 0) f.flip = true;
    f.basis = new THREE.Matrix4().makeBasis(f.flip ? x.clone().negate() : x, f.dir, f.flip ? z.clone().negate() : z);
    f.q = new THREE.Quaternion().setFromRotationMatrix(f.basis);
  }
  const front = k => k[0] === 'f';
  const bedMat = (op) => new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.62, transparent: op < 1, opacity: op, depthWrite: op >= 1, side: THREE.DoubleSide });
  const W = (NN + 6) * PX, LEN = { fl: 22, bl: 22, fu: 30, bu: 30 };
  // (HEAD: how much of each needle stands clear of its bed's edge, with the loops it holds)
  const slabs = {}, HEAD = 1.75;
  for (const k of ['fl', 'bl', 'fu', 'bu']) {
    const f = F[k], m = named({ fl: 'front lower bed', bl: 'back lower bed', fu: 'front upper bed', bu: 'back upper bed' }[k], new THREE.Mesh(new THREE.BoxGeometry(W, LEN[k], 1.3), bedMat(k === 'bl' ? 0.85 : k === 'fl' ? 0.16 : 0.22)));
    if (k === 'bl') m.renderOrder = -1;                   // (nearly solid, and behind the garment: painted first, or as the beds rack it is now and then painted over it)
    m.quaternion.copy(f.q);
    m.position.copy(f.head).addScaledVector(f.dir, LEN[k] / 2 + HEAD).addScaledVector(f.nor, -0.75);
    m.userData.base = m.position.clone();
    // (outlined, so the section reads at the end of the beds through the translucent faces)
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: '#8d999b', transparent: true, opacity: 0.55 })));
    scene.add(m); slabs[k] = m;
  }
  // needles: thin blades on each bed's face, instanced, one row per bed
  const nGeo = new THREE.BoxGeometry(0.42, 7, 0.32); nGeo.translate(0, 3.5, 0.16);
  const needles = {};
  for (const k of ['fl', 'bl', 'fu', 'bu']) {
    const m = named('needles ' + k, new THREE.InstancedMesh(nGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.45, roughness: 0.35 }), NN));
    for (let n = 0; n < NN; n++) m.setColorAt(n, new THREE.Color(PAL.steel));
    scene.add(m); needles[k] = m;
  }
  // loops: small rings round the needles, instanced, coloured by tube
  const MAXL = 4 * NN * 2 + 16;
  const lGeo = new THREE.TorusGeometry(0.62, 0.17, 6, 16);
  const loops = named('loops', new THREE.InstancedMesh(lGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0x222222 }), MAXL));
  loops.userData.yarn = true;
  loops.count = 0; scene.add(loops);
  // (a loop just being caught, or just bound off: it comes in or goes out)
  const passing = named('loop passing', new THREE.InstancedMesh(lGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0x222222, transparent: true, depthWrite: false }), 4));
  passing.userData.yarn = true; passing.count = 0; scene.add(passing);
  // the carriage: a bridge over all the beds
  const carMat = new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.3, roughness: 0.5, transparent: true, opacity: 0.22, depthWrite: false });
  const carriage = new THREE.Group();
  const cTop = named('carriage', new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 64), carMat)); cTop.position.set(0, 15, 0); carriage.add(cTop);
  cTop.add(new THREE.LineSegments(new THREE.EdgesGeometry(cTop.geometry), new THREE.LineBasicMaterial({ color: PAL.active, transparent: true, opacity: 0.5 })));
  scene.add(carriage);
  // carrier rails and the twelve carriers
  const railMat = new THREE.MeshStandardMaterial({ color: PAL.bedTop, metalness: 0.4, roughness: 0.5 });
  const RAILZ = [-1.3, 0, 1.3], RAILY = 11;
  RAILZ.forEach(z => { const r = named('carrier rail', new THREE.Mesh(new THREE.BoxGeometry((NN + 18) * PX, 0.5, 0.5), railMat)); r.position.set(PX * 3, RAILY, z); scene.add(r); });
  const carriers = [];
  for (let c = 1; c <= 12; c++) {
    const col = c <= 3 ? TUBEC[['B', 'A', 'C'][c - 1]].passive : '#5b6466';
    const g = new THREE.Group();
    const body = named('carrier ' + c, new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.7), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.2 })));
    body.position.y = RAILY - 1.1; g.add(body);
    const blade = named('carrier ' + c + ' blade', new THREE.Mesh(new THREE.BoxGeometry(0.22, RAILY - 5.6, 0.5), new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.4, roughness: 0.4 })));
    blade.position.y = (RAILY - 1.9 + 3.7) / 2; g.add(blade);
    g.position.z = RAILZ[(c - 1) % 3];
    scene.add(g); carriers.push(g);
  }
  const tubes = tubePool(scene);
  const yarnM = Object.fromEntries(Object.entries(TUBEC).map(([id, y]) => [id, yarnMat(y.active)]));
  // the hanging garment: translucent slabs with a wale-and-course grid
  const gridTex = (() => {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 16, 16);
    x.fillStyle = '#9aa3a4'; x.fillRect(7, 0, 2, 16); x.fillRect(0, 14, 16, 2);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
    return t;
  })();
  const garment = new THREE.Group(); scene.add(garment);
  const HC = 0.42, TOP = -1.0;
  const pieces = {};
  const piece = (name, id) => {
    if (pieces[name]) return pieces[name];
    const tex = gridTex.clone(); tex.needsUpdate = true;
    const m = named('fabric ' + name, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1.6), new THREE.MeshStandardMaterial({ color: TUBEC[id].passive, map: tex, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.9, side: THREE.DoubleSide })));
    m.userData.tex = tex; m.userData.fabric = true; garment.add(m);
    return (pieces[name] = m);
  };
  const place = (m, x0, x1, yTop, h, four) => {
    if (h <= 0.01) { m.visible = false; return; }
    m.visible = true;
    m.scale.set(x1 - x0, h, 1); m.position.set((x0 + x1) / 2, yTop - h / 2, 0);
    m.userData.tex.repeat.set((x1 - x0) / PX / (four ? 1 : 2), h / HC / 2);
  };
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 900);
  const view = makeView(hostB, cam);
  const HOME = { pos: V(-40, 9, 114), target: V(4, -10, 0) };
  const homes = [orbit(view, cam, HOME, hooks)];
  // ---- the gauge, close up: full gauge every wale; half gauge every other needle empty
  let lens = null;
  if (hostL) {
    const ls = new THREE.Scene(); ls.background = new THREE.Color(groundColour()); lights(ls);
    const lt = tubePool(ls);
    const lc = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
    const lv = makeView(hostL, lc, { ortho: { half: 13 } });
    lc.position.set(0, -12.5, 80); lc.lookAt(0, -12.5, 0);
    lens = { lt, lv, ls, full: null, mats: { active: yarnMat(YARN3[0].active), passive: yarnMat(YARN3[0].passive) } };
  }
  // ---- at the carriage, in section: the same scene, sliced to a few needles either side of the
  // carriage and seen from the end of the beds, the camera following the carriage
  const hostC = el.querySelector('[data-km3d="garment-cut"]');
  let cut = null;
  if (hostC) {
    const planes = [new THREE.Plane(V(1, 0, 0), 0), new THREE.Plane(V(-1, 0, 0), 0)];
    const cc = new THREE.PerspectiveCamera(28, 2, 0.5, 400);
    const cv = makeView(hostC, cc, { clip: planes });
    cut = { planes, cc, cv, x: null };
  }
  // where a needle's tip is, and where a loop on it sits
  const tipOf = (k, n, R, e = 0) => F[k].head.clone().add(V(XN(n) + (front(k) ? 0 : R * PX), 0, 0)).addScaledVector(F[k].dir, -e);
  const loopAt = (k, n, R, j, e) => tipOf(k, n, R, e).addScaledVector(F[k].dir, 0.75 + j * 0.5).addScaledVector(F[k].nor, 0.2);
  const M4 = new THREE.Matrix4(), ONE = V(1, 1, 1), Q = new THREE.Quaternion();
  const api = { home: () => homes.forEach(h => h()) };
  api.draw = (t, S) => {
    const four = S.four, st = S.step, R = S.rack;
    for (const k of ['fu', 'bu']) { slabs[k].visible = four; needles[k].visible = four; }
    for (const k of ['bl', 'bu']) slabs[k].position.copy(slabs[k].userData.base).add(V(R * PX, 0, 0));
    // needles: out (toward the gap) and petrol while they act. A needle comes out as the carriage reaches it and goes back as it leaves
    const acting = new Map();
    // (a transfer at one needle, 0 to 1: the front needles hand over first, then the back ones)
    const turn = op => 2 * ((S.cx - op.X) * st.dir + 0.5) - (front(op.bed) ? 0 : 1);
    if (S.f >= 0.18 && st.ops) for (const op of st.ops) { const w = turn(op), a = Math.abs(op.X - S.cx), e = op.op === 'x' ? ease(seg(w, -0.5, -0.06)) * (1 - ease(seg(w, 0.3, 0.66))) : a < 1 ? ease(clamp((1 - a) / 0.6)) : 0; if (e > 0) acting.set(op.bed + op.n, 1.4 * e); }
    const ext = (k, n) => acting.get(k + n) || 0;
    const nowSet = new Set(S.now.map(o => o.bed + o.n));
    for (const k of ['fl', 'bl', 'fu', 'bu']) {
      const m = needles[k];
      for (let n = 0; n < NN; n++) {
        const act = nowSet.has(k + n);
        M4.compose(tipOf(k, n, R, ext(k, n)), F[k].q, ONE); m.setMatrixAt(n, M4);
        const used = four || (k === 'fl' ? n % 2 === 0 : n % 2 === 1);
        m.setColorAt(n, new THREE.Color(act ? PAL.active : used ? PAL.steel : '#4a5254'));
      }
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    }
    // loops on the needles, and a loop on its way across
    let li = 0, pi = 0;
    const addLoop = (p, q, L, fade) => {
      const M = fade == null ? loops : passing, i = fade == null ? li++ : pi++; if (i >= (fade == null ? MAXL : 4)) return;
      M4.compose(p, q, ONE); M.setMatrixAt(i, M4);
      const c = new THREE.Color(follows(L, S) ? TUBEC[L.t].active : TUBEC[L.t].passive); if (L.l === 2 && !follows(L, S)) c.multiplyScalar(0.72);
      M.setColorAt(i, c); if (fade != null) passing.material.opacity = fade;
    };
    const qOf = k => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), F[k].dir);
    // (across: how far the carriage has come past a needle, 0 as it reaches it, 1 as it leaves)
    const across = op => clamp((S.cx - op.X) * st.dir + 0.5);
    const moving = new Map(S.now.filter(op => op.op === 'x' || op.op === 'k' && S.bed[op.bed][op.n].length > 1).map(op => [op.bed + op.n, op]));
    // (front loops first, then back ones: three stretches, off the end of the needle, across the gap, and on over the end of the facing needle)
    const way = op => { const w = clamp(turn(op)); return w < 0.3 ? w / 0.3 : w < 0.7 ? 1 + (w - 0.3) / 0.4 : 2 + (w - 0.7) / 0.3; };
    const landing = new Map(S.now.filter(op => op.op === 'x').map(op => [op.to + op.m, clamp(way(op) - 2) * S.bed[op.bed][op.n].length]));
    for (const k of ['fl', 'bl', 'fu', 'bu']) {
      if (!four && k[1] === 'u') continue;
      // a ring lies across its needle: its axis along the needle. The last one to come lies nearest the tip, and one coming on moves the others down
      Q.copy(qOf(k));
      S.bed[k].forEach((L, n) => { if (!moving.has(k + n)) L.forEach((l, j) => addLoop(loopAt(k, n, R, L.length - 1 - j + (landing.get(k + n) || 0), ext(k, n)), Q, l, S.kind === 'off' ? 1 - seg(S.f, 0, 0.3) : null)); });
    }
    for (const op of S.now) {
      const u = across(op), here = S.bed[op.bed][op.n], N1 = here.length;
      if (op.op === 't') addLoop(loopAt(op.bed, op.n, R, 0, ext(op.bed, op.n)), qOf(op.bed), op.loop, u);
      // (two loops knitted as one: the new loop is drawn through both, and the one on top goes with it)
      if (op.op === 'k' && N1 > 1) here.forEach((l, j) => addLoop(loopAt(op.bed, op.n, R, (N1 - 1 - j) * (j ? 1 : 1 - ease(seg(u, 0.42, 1))), ext(op.bed, op.n)), qOf(op.bed), l, j ? 1 - seg(u, 0, 0.42) : null));
      if (op.op !== 'x') continue;
      const v = way(op);
      here.forEach((l, j) => {
        const i = N1 - 1 - j, a = loopAt(op.bed, op.n, R, i, ext(op.bed, op.n)), b = loopAt(op.to, op.m, R, j, ext(op.to, op.m));
        const a1 = tipOf(op.bed, op.n, R, ext(op.bed, op.n) + 1.1 + 0.5 * j).addScaledVector(F[op.bed].nor, 0.2), b1 = tipOf(op.to, op.m, R, ext(op.to, op.m) + 1.1 + 0.5 * i).addScaledVector(F[op.to].nor, 0.2);
        const p = v < 1 ? a.clone().lerp(a1, v) : v < 2 ? a1.clone().lerp(b1, v - 1).add(V(0, 1.1 * Math.sin(Math.PI * (v - 1)), 0)) : b1.clone().lerp(b, v - 2);
        addLoop(p, qOf(op.bed).slerp(qOf(op.to), clamp(v - 1)), l);
      });
    }
    loops.count = li; loops.instanceMatrix.needsUpdate = true; if (loops.instanceColor) loops.instanceColor.needsUpdate = true;
    passing.count = pi; passing.visible = pi > 0 && passing.material.opacity > 0; passing.instanceMatrix.needsUpdate = true; if (passing.instanceColor) passing.instanceColor.needsUpdate = true;
    // the carriage and the carriers
    carriage.visible = S.kind !== 'off';
    carriage.position.x = XN(S.cx);
    const L = view.lab;
    // the yarn's end: at the needle being fed, then on to the next one as the carriage goes on
    let feed = null; const feeds = st.car ? st.ops.filter(o => o.op !== 'x' && o.by === st.car) : [];
    if (feeds.length) {
      const at = o => tipOf(o.bed, o.n, R, ext(o.bed, o.n)).addScaledVector(F[o.bed].dir, -0.6), d = st.dir, i = feeds.findLastIndex(o => o.X * d <= S.cx * d);
      feed = i < 0 ? at(feeds[0]) : i === feeds.length - 1 ? at(feeds[i]) : at(feeds[i]).lerp(at(feeds[i + 1]), ease(clamp((S.cx - feeds[i].X) / (feeds[i + 1].X - feeds[i].X))));
    }
    for (let c = 1; c <= 12; c++) {
      const C = S.car[c], g = carriers[c - 1];
      g.position.x = XN(C.x);
    }
    const act = st.car && S.car[st.car] && S.car[st.car].active && feed && S.kind !== 'ff' && S.kind !== 'off';
    if (feed) {
      // (along above its rail to the carrier, down beside the carrier, through under its foot to the needle)
      const g = carriers[st.car - 1], id = ['B', 'A', 'C'][st.car - 1], x = g.position.x, z = g.position.z, zl = z + (z > 0 ? -0.65 : 0.65), m = yarnM[id];
      for (let c = 1; c < 4; c++) if (c !== st.car) tubes.hide('feed' + c);
      tubes.set('feed' + st.car, [V(XN(-8), RAILY + 1, zl), V(x - 1.4, RAILY + 1, zl), V(x - 0.2, RAILY + 0.55, zl), V(x, RAILY - 0.8, zl), V(x, 5, zl), V(x, 3.6, zl), feed], m, 0.18, { smooth: 4, ds: 0.3 });
      const [w0, w1] = st.feeds[st.car], xc = S.car[st.car].x, op = seg((xc - w0) * st.dir, 0, 0.5) * seg((w1 - xc) * st.dir, 0, 0.5); m.transparent = op < 1; m.opacity = op;
    } else for (let c = 1; c < 4; c++) tubes.hide('feed' + c);
    // the garment hanging through the gap
    const Rr = S.rounds;
    const yokeH = Math.max(0, Rr.Y) * HC, drop = S.off * 40;
    garment.position.y = -drop;
    garment.children.forEach(m => { m.material.opacity = 0.5 * (1 - S.off * 0.6); });
    // (the sleeves move in until they stand beside the body, and go down with it as their loops are taken into its edge)
    const taken = (Math.min(Rr.Y, JOIN) / 2 + Math.max(0, Rr.Y - JOIN)) * HC, sl = { B: Math.min(2, S.moved), A: 0, C: -Math.min(2, S.moved) };
    for (const id of ['B', 'A', 'C']) place(piece('t' + id, id), XN(TUBES[id].lo + sl[id]) - PX / 2, XN(TUBES[id].hi + sl[id]) + PX / 2, TOP - (id === 'A' ? yokeH : taken), Rr[id] * HC, four);
    // the body above the underarm: bands of equal width, newest at the top
    const prof = yokeBands(Rr.Y);
    for (let i = 0; i < 6; i++) {
      const b = prof[i], m = piece('y' + i, 'A');
      if (!b) { m.visible = false; continue; }
      place(m, XN(b.lo) - PX / 2, XN(b.hi) + PX / 2, TOP - (Rr.Y - b.r1) * HC, (b.r1 - b.r0) * HC, four);
    }
    // labels
    const lowest = TOP - yokeH - Math.max(Rr.B, Rr.A, Rr.C) * HC;
    L('fl', four ? 'front lower bed' : 'front bed', tipOf('fl', NN - 1, 0).addScaledVector(F.fl.dir, 16), 30, 26, true);
    L('bl', four ? 'back lower bed' : 'back bed', tipOf('bl', NN - 1, R).addScaledVector(F.bl.dir, 14), 30, -8, true);
    L('fu', 'front upper bed', tipOf('fu', NN - 1, 0).addScaledVector(F.fu.dir, 24), 24, 18, four);
    L('bu', 'back upper bed', tipOf('bu', NN - 1, R).addScaledVector(F.bu.dir, 24), 24, -14, four);
    // (up with the beds in line, down with the back beds racked: that is how a loop gets to another needle of its own bed. The label
    // names the two beds of the transfer nearest the carriage)
    const bedName = k => (k[0] === 'f' ? 'front' : 'back') + (four ? (k[1] === 'l' ? ' lower' : ' upper') : ' bed');
    const near = S.kind === 'xfer' ? st.ops.filter(o => o.op === 'x').reduce((a, o) => !a || Math.abs(o.X - S.cx) < Math.abs(a.X - S.cx) ? o : a, null) : null, idle = !!near && Math.abs(near.X - S.cx) > 3;
    const why = (Math.abs(R) < 0.5 ? ['', '', 'to reach the body', 'to reach the body', 'to join the body', 'to narrow the body', 'to bind off'] : ['', '', 'nearer the body', 'nearer the body', 'joined to the body', 'onto its neighbour', 'onto its neighbour'])[S.stage] || 'to another needle';
    L('cg', near ? idle ? 'no loop moves here: the carriage passes on' : `${view.cw < 420 ? '' : 'no yarn: '}${bedName(near.bed)} → ${bedName(near.to)}, ${why}` : S.kind === 'rack' ? `racking: the back ${four ? 'beds slide' : 'bed slides'}, to face other needles` : S.kind === 'park' ? 'carriers are set down out of the way' : 'carriage', V(XN(S.cx), 15.6, 0), 0, -26, S.kind !== 'off' && S.kind !== 'ff', 'is-active');
    L('car', 'carriers 1–3 in use', V(XN(S.car[2] ? S.car[2].x : 30), RAILY + 0.6, 0), -10, -34, S.kind !== 'off');
    L('spare', view.cw < 420 ? '4–12 parked' : 'carriers 4–12 parked', V(XN(NN + 6.5), RAILY + 0.6, 0), 10, -30, true);
    L('gB', Rr.Y > 0.01 ? 'B · left sleeve, joined on' : 'B · left sleeve', V(XN(5.5 + sl.B), Math.max(lowest, TOP - 2), 1), -6, 24, Rr.B > 0.5 && S.off < 0.5);
    L('gA', 'A · body', V(XN(19.5), Math.max(lowest, TOP - 2), 1), 0, 30, Rr.A > 0.5 && S.off < 0.5);
    L('gC', Rr.Y > 0.01 ? 'C · right sleeve, joined on' : 'C · right sleeve', V(XN(33.5 + sl.C), Math.max(lowest, TOP - 2), 1), 6, 24, Rr.C > 0.5 && S.off < 0.5);
    L('off', S.kind === 'off' ? 'off the machine' : 'the fabric comes off downward, through the gap', V(XN(1.6), TOP - 5 - drop, 0), -16, 30, Rr.B > 2 || S.kind === 'off');
    view.render(scene);
    if (cut) {
      // (eased toward the carriage, so a jump between passes is a short glide, not a cut)
      // (on a pass that only transfers, over the transfer system, which runs LEAD needles ahead of the carriage's middle, and never
      // past the needles the pass moves; while the beds rack it stays there)
      const aim = i => { const q = S.prog.steps[i], n = q && q.kind === 'xfer' ? q.ops.map(o => o.n) : null; return n ? clamp(S.cx + LEAD * q.dir, Math.min(...n), Math.max(...n)) : q && (q.kind === 'rack' || q.kind === 'park') ? aim(i - 1) : S.cx; };
      const w = seg(S.f, 0, RUN), from = aim(S.i - 1), xc = XN(clamp(from + (aim(S.i) - from) * w * w * (3 - 2 * w), -1, NN));
      cut.x = xc;
      const half = 3.5 * PX;
      cut.planes[0].constant = -(xc - half); cut.planes[1].constant = xc + half;
      cut.cc.position.set(xc + 34, 7, 30); cut.cc.lookAt(xc, -2, 0);
      const C = cut.cv.lab, xl = xc;
      C('fl', four ? 'front lower' : 'front bed', tipOf('fl', 0, 0).setX(xl).addScaledVector(F.fl.dir, 9), 30, 20, true);
      C('bl', four ? 'back lower' : 'back bed', tipOf('bl', 0, 0).setX(xl + half).addScaledVector(F.bl.dir, 9), 30, 20, true);
      C('fu', 'front upper', tipOf('fu', 0, 0).setX(xl).addScaledVector(F.fu.dir, 14), 24, -18, four);
      C('bu', 'back upper', tipOf('bu', 0, 0).setX(xl).addScaledVector(F.bu.dir, 14), -24, -18, four);
      const nowOp = S.now.find(o => o.op !== 'x') || S.now[0];
      const waits = four && S.kind === 'rack';
      C('act', waits ? 'loops wait up here: the back beds slide' : idle ? 'no loop moves here' : nowOp ? (nowOp.op === 'x' ? `loop: ${bedName(nowOp.bed)} → ${bedName(nowOp.to)}` : `${nowOp.op === 'k' ? 'knitting' : 'tucking'} on ${bedName(nowOp.bed)}`) : '', waits || idle ? tipOf('fu', 0, 0, 1.4).setX(xl) : nowOp ? tipOf(nowOp.bed, nowOp.n, front(nowOp.bed) ? 0 : R, 1.4) : V(0, 0, 0), -40, -34, waits || idle || (!!nowOp && Math.abs(XN(nowOp.n) - xl) < half), 'is-active');
      C('cr', st.car && act ? `carrier ${st.car}` : '', st.car ? V(carriers[st.car - 1].position.x, RAILY - 1, carriers[st.car - 1].position.z) : V(0, 0, 0), 30, -10, !!(st.car && act));
      C('fab', 'fabric, going down', V(xl, TOP - 4, 0), 30, 10, Math.max(Rr.B, Rr.A, Rr.C) > 1 && S.kind !== 'off');
      cut.cv.render(scene);
    }
    if (lens && lens.full !== four) {
      lens.full = four;
      const n = four ? 7 : 4, pitch = four ? P : 2 * P, lx = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);
      fabricPanel(lens.lt, 'l', lx, Array.from({ length: 6 }, () => ({ lo: 0, hi: n - 1 })), { mats: lens.mats });
    }
    if (lens) lens.lv.render(lens.ls);
  };
  // the bands: [{ r0, r1, lo, hi }], rounds from 0 at the underarm
  function yokeBands(Y) {
    const out = [];
    for (let j = 1; j <= Math.ceil(Y - 1e-6); j++) { const w = yokeSpan(j), b = out[out.length - 1]; if (b && b.lo === w.lo) b.r1 = Math.min(j, Y); else out.push({ r0: j - 1, r1: Math.min(j, Y), ...w }); }
    return out;
  }
  return api;
}

// ------------------------------------------------------------------------------------------------
// §2c · LATCH NEEDLE BESIDE COMPOUND NEEDLE (Eva, Dec 6: "the side profile needs to be clearer").
// Both needles lie hook-right, one above the other, seen from the side. Three steps, one timeline:
//   1 the parts, whole needles (t < .28) · 2 how each hook closes, close on the hooks (.28–.62) ·
//   3 where a loop can sit (.62–1). The camera eases between the framings unless the reader has
// turned the view. The latch needle is the page's one needle. The compound needle is the same
// stamped body with no latch, and a slider: a thin blade on each face, joined at its own butt,
// sliding along the stem until its tip meets the hook's point. Schematic: the blade is drawn for
// clarity, not to any maker's dimensions.
// ------------------------------------------------------------------------------------------------
const SLIDE_OPEN = -5.6;                      // how far the slider sits back when the hook is open
export const COMPOUND_STEPS = [0, 0.28, 0.62];
export function compoundState(t) {
  const step = t < 0.28 ? 0 : t < 0.62 ? 1 : 2;
  const shut = step === 1 ? ease(seg(t, 0.33, 0.43)) * (1 - ease(seg(t, 0.51, 0.6))) : 0;
  return { step, shut, loops: step === 2 ? ease(seg(t, 0.64, 0.7)) : 0 };
}
// ------------------------------------------------------------------------------------------------
// ANIMATION 8: WEFT AND WARP, side by side, face on (Eva, Dec 9). Both panels are the fabricView of
// Animation 3: needle tips along the top, the fabric hanging from them. Weft: liveFabric, one course
// at a time as a carrier crosses. Warp: warpFabric, a guide bar above the needles with a guide and a
// yarn for every needle, all needles knitting at once. One yarn in each panel is the active colour:
// in weft it is the row being knitted, in warp one yarn followed down its zigzag.
// ------------------------------------------------------------------------------------------------
export function mountWeftWarp3D(el, hooks) {
  onRedraw(hooks);
  const q = s => el.querySelector(`[data-km3d="${s}"]`);
  const N = WW.N, xs = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * P);
  const steel = new THREE.MeshStandardMaterial({ color: PAL.steel, metalness: 0.5, roughness: 0.35 });
  const rows = WW.C0 + WW.NC;
  const api = {};
  // (in both panels every yarn but the one to follow is dimmed toward the ground, so that one reads at
  // a glance; Eva, Dec 9: "understandable as possible for the masses")
  const dim = yarnMat(new THREE.Color(PAL.passive).lerp(new THREE.Color(groundColour()), 0.45));
  // ---- weft
  const wf = fabricView(q('weft'), rows, { top: 9, padX: 2.6 });
  if (wf) {
    wf.mats.passive = dim;
    // (the yarn runs down through the eye, in front of the carrier's own body)
    const car = new THREE.Group(), body = named('carrier', new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.9), steel)), eye = named('carrier eye', new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.14, 10, 28), steel));
    body.position.set(0, 1.1, -1.05); eye.rotation.x = Math.PI / 2; car.add(body, eye); wf.scene.add(car);
    api.weft = S => {
      const W = S.weft, cx = xs[0] + W.p * P;
      // (the row being knitted runs on from the last one, round the edge, and lies as far as the carrier has come)
      const courses = []; for (let c = 0; c < W.c; c++) courses.push({ lo: 0, hi: N - 1, join: c ? (c % 2 ? 1 : -1) : 0 });
      const rowOn = W.p * W.dir > (W.dir > 0 ? -1.6 : 1 - N - 0.6);
      if (rowOn) courses.push({ lo: 0, hi: N - 1, g: W.g, active: true, join: W.dir > 0 ? -1 : 1, laid: [cx - 0.1 * P * W.dir, W.dir, 1], flat: true, first: 4 });
      car.position.set(cx, 7.2, -0.65);
      const F = wf.live(xs, { courses, reach: k => W.rise(k) / 1.3 }, null, { defer: true, yarn: { r: WARP_R, smooth: 4 } });
      // the yarn: from the end of the row being knitted (or of the last row) up behind the loops on the needles, to the carrier's eye
      const last = F.ends[F.ends.length - 1] || F.ends[F.ends.length - 2], from = last[(rowOn && F.ends[F.ends.length - 1]) ? (W.dir > 0 ? 1 : 0) : (W.dir > 0 ? 0 : 1)];
      const tip = V(cx, 7.2, -0.65);
      // (before the row begins, and until its yarn has come round the edge, it runs out round that edge as the row will)
      const a = F.ends[F.ends.length - (rowOn ? 2 : 1)]?.[W.dir > 0 ? 0 : 1], sd = -W.dir, up = V(lerp(clamp(from.x, -xs[N - 1] - P / 2, xs[N - 1] + P / 2), cx, 0.3), Math.max(from.y + 2.5, 1.6), -1.75), edge = (q, e) => V(q.x + e * 1.4, (q.y - WP.LD) / 2 - 0.4, q.z);
      const past = smoothstep(xs[N - 1] + 0.6 * P, xs[N - 1] + 1.6 * P, cx * W.dir), on = smoothstep(-xs[N - 1] - 2.4, -xs[N - 1] - 0.8, from.x * W.dir) * (1 - past);
      const turn = a && from.y < (a.y - WP.LD) / 2 && from.x * sd > xs[N - 1] ? [...(from.distanceTo(a) < 0.1 ? [V(a.x + sd * 0.7, a.y + 0.2, a.z)] : []), edge(a, sd)]
        : rowOn ? [V(from.x + W.dir * 0.45 * on, from.y + 0.06, from.z).lerp(V(from.x + W.dir * 0.7, from.y + 0.2, from.z), past), V(from.x + W.dir * 0.85 * on, from.y + 0.6, from.z - 0.1).lerp(edge(from, W.dir), past)] : [];
      wf.tubes.set('feed', [from, ...turn, up, tip, V(cx, 16, -0.65)], rowOn ? wf.mats.active : wf.mats.passive, WARP_R, { ds: 0.3, smooth: 3 });
      const L = wf.v.lab;
      L('car', 'carrier: one yarn for the whole row', V(cx, 9.4, 0), W.dir > 0 ? -12 : 12, -16, true, 'is-active');
      L('row', 'the needles knit one after another', V(xs[W.dir > 0 ? 0 : N - 1], 3.6, 0), W.dir > 0 ? -6 : 6, -40, rowOn);
      L('w', 'one yarn makes one row', V(0, -F.height - 1.2, 0), 0, 14, true, 'km3-lab--cap');
      wf.show();
    };
  }
  // ---- warp
  const wp = fabricView(q('warp'), rows, { top: 9, padX: 2.6 });
  if (wp) {
    wp.mats.passive = dim;
    const bar = named('guide bar', new THREE.Mesh(new THREE.BoxGeometry((N + 2.2) * P, 1.1, 1.0), new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.5 })));
    wp.scene.add(bar);
    const guides = [];
    for (let j = -1; j < N; j++) { const g = new THREE.Group(), stem = named('guide ' + j, new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.2, 0.24), steel)), eye = named('guide eye ' + j, new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.13, 10, 28), steel)); stem.position.set(0, 1.6, 0.74); eye.rotation.x = Math.PI / 2; g.add(stem, eye); wp.scene.add(g); guides.push(g); }
    const TR = 2;   // the yarn followed (it laps needles 3 and 4)
    api.warp = S => {
      // (the guides stay behind the fabric, on the underlap side; swinging in, they dip between the needles)
      const W = S.warp, eyeY = lerp(6.4, 4.4, W.swing), eyeW = lerp(2.4, 1.8, W.swing);
      const gx = W.guides.map(g => xs[0] + g * P);
      bar.position.set((W.guides[0] + 0.5) * P, eyeY + 3.6, -eyeW + 1.1);   // (where its guides are, whichever way it shogs)
      guides.forEach((g, i) => g.position.set(gx[i], eyeY, -eyeW));
      const fab = { ...W.fab, tip: W.fab.reach != null ? WARP_LD * W.fab.reach : undefined };
      const F = wp.live(xs, { ...fab, guides: gx, eyeY, eyeW, trace: TR }, null, { gen: warpFabric, defer: true });
      // the needles: long enough to reach down through the old loops, their tips where the fabric says
      // (while they draw the new yarn through, their hooks carry it)
      wp.tips.forEach(m => { m.scale.y = TIPLEN / 3.3; m.position.y = -F.tau + 0.1 + TIPLEN / 2; });
      // the warp sheet: each yarn on up from its guide to the beam
      gx.forEach((x, i) => wp.tubes.set('sheet' + i, [V(x, eyeY, eyeW * -1), V(x, eyeY + 2.4, -eyeW), V(x, 16, -eyeW - 0.4)], i - 1 === TR ? wp.mats.active : wp.mats.passive, WARP_R, { ds: 0.3, smooth: 1 }));
      const L = wp.v.lab;
      L('bar', 'guide bar: a guide and a yarn for every needle', V(xs[N - 1] + (W.guides[0] + 0.5) * P, eyeY + 4.4, 0), 10, -14, true);
      L('all', 'all the needles knit at once', V(xs[0], 3.6, 0), -6, -40, W.step === 4);
      L('tr', 'follow one yarn: it zigzags over two wales', V(xs[TR] + P / 2, -(F.D[Math.max(0, F.D.length - 2)] || 0) - 2, 0), 40, 30, true, 'is-active');
      L('w', 'one yarn per needle; each course is made at once', V(0, -F.height - 1.2, 0), 0, 14, true, 'km3-lab--cap');
      wp.show();
    };
  }
  api.pools = [wf && wf.tubes, wp && wp.tubes].filter(Boolean);
  api.draw = t => { const S = weftWarpAt(t); api.weft && api.weft(S); api.warp && api.warp(S); return S; };
  api.home = () => {};
  return api;
}

export function mountCompound3D(el, hooks) {
  onRedraw(hooks);
  const host = el.querySelector('[data-km3d="compound"]'); if (!host) return null;
  const K = parts();
  const scene = needleScene(); scene.fog = null;
  // needle frame (x across its thickness, y = a along it, z = b its height) -> world: a to the
  // right (hook end right), b up, the thickness toward the viewer
  const LIE = new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0));
  const YL = 3.5, YC = -3.9;
  const W = (y0, a, b, x = 0) => V(a, y0 + b, x);
  const place = (g, y0) => { g.matrixAutoUpdate = false; g.matrix.copy(LIE).setPosition(0, y0, 0); g.matrixWorldNeedsUpdate = true; scene.add(g); };
  // the latch needle
  const gL = new THREE.Group(); gL.name = 'latch needle';
  gL.add(named('stem and hook', new THREE.Mesh(K.body, K.steel)));
  const rv = named('rivet', new THREE.Mesh(K.rivet, K.steel)); rv.position.set(0, N.PIV.a, N.PIV.b); gL.add(rv);
  const latch = new THREE.Group(); latch.position.set(0, N.PIV.a, N.PIV.b);
  latch.add(named('latch blade', new THREE.Mesh(K.blade, K.latchMat)), named('latch spoon', new THREE.Mesh(K.spoon, K.latchMat))); gL.add(latch);
  place(gL, YL);
  // the compound needle: the same body, no latch, and the slider
  const gC = new THREE.Group(); gC.name = 'compound needle';
  gC.add(named('stem and hook', new THREE.Mesh(K.body, K.steel)));
  place(gC, YC);
  const sliderMat = new THREE.MeshStandardMaterial({ color: PAL.latch, metalness: 0.35, roughness: 0.32, emissive: '#1a2022' });
  // one blade: a band along the face of the stem, and at its front a short nose rising to the
  // hook's point (closed: the nose's tip at the point)
  const bl = new THREE.Shape();
  bl.moveTo(-23, -0.55); bl.lineTo(-1.6, -0.55);
  bl.quadraticCurveTo(-0.7, 0.4, -0.85, 2.05);
  bl.quadraticCurveTo(-1.25, 2.35, -1.6, 2.0);
  bl.lineTo(-3.6, 0.7); bl.lineTo(-23, 0.7); bl.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bl, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 12 });
  bladeGeo.translate(0, 0, -0.1); bladeGeo.applyMatrix4(PERMUTE);
  const slider = new THREE.Group();
  for (const sx of [-1, 1]) { const m = named('slider blade', new THREE.Mesh(bladeGeo, sliderMat)); m.position.x = sx * (N.T / 2 + 0.14); slider.add(m); }
  const sb = named('slider butt', new THREE.Mesh(new THREE.BoxGeometry(N.T + 0.68, 2.4, 2.3), sliderMat)); sb.position.set(0, -21.2, 1.75); slider.add(sb);
  gC.add(slider);
  // step 3's loops: a loop lying in each hook; on the compound needle a second loop, A, parked round
  // the slider's two noses and the stem they ride on
  const tubes = tubePool(scene), mA = yarnMat(PAL.passive), mB = yarnMat(PAL.active);
  // a held loop: its head lies in the hook's bowl, its legs pass either side of the neck and it
  // closes below the needle (toward the fabric), so the hook runs through it
  const DL = V(0.57, 0.82, 0), HEAD = { a: -0.1, b: HOOKY + 0.3 };
  const inHook = y0 => {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const q = i / 48 * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), r = 1.55 * (c - 1) / 2;   // r: 0 at the head, -1.55 at the bottom
      pts.push(W(y0, HEAD.a + DL.x * 2 * r - 0.25 * s * s, HEAD.b + DL.y * 2 * r, 1.3 * s));
    }
    return pts;
  };
  const onNoses = (y0, a) => {
    const pts = [];
    // (round the whole cross-section there, both blades and the stem between them: from the stem's
    // underside, b -1.32 at this point of its taper, to the noses' top, b 2.0–2.2, and the blades' outer
    // faces, x ±0.77. A loop round the noses alone passed through the blades and the stem's top edge.)
    for (let i = 0; i < 44; i++) { const q = i / 44 * Math.PI * 2; pts.push(W(y0, a + 0.15 * Math.sin(2 * q), 0.52 + 2.56 * Math.cos(q), 1.65 * Math.sin(q))); }
    return pts;
  };
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  const view = makeView(host, cam);
  // each step's framing: a target, a direction to look from, and the width and height to keep in
  // view at whatever aspect the panel has (16:9 on desktop, 4:3 on phones)
  const FR = [
    { target: V(-23, 0, 0), dir: V(7, 8, 66).normalize(), w: 64, h: 17 },     // the whole needles
    { target: V(-7.2, 0.1, 0), dir: V(5.5, 5.4, 34).normalize(), w: 22, h: 18 },  // the hook ends
    { target: V(-7.2, -0.3, 0), dir: V(5.5, 5.4, 34).normalize(), w: 22, h: 18 },  // and the parked loop
  ];
  const tanH = Math.tan(cam.fov / 2 * D2R);
  const at = i => { const f = FR[i], d = Math.max(f.h / 2 / tanH, f.w / 2 / (tanH * cam.aspect)); return { pos: f.target.clone().addScaledVector(f.dir, d), target: f.target }; };
  const FRAMES = { get 0() { return at(0); }, get 1() { return at(1); }, get 2() { return at(2); } };
  const ctl = new OrbitControls(cam, view.canvas);
  ctl.enablePan = false; ctl.minDistance = 8; ctl.maxDistance = 160;
  let moved = false, fr = null;
  ctl.addEventListener('start', () => { moved = true; });
  ctl.addEventListener('change', () => { if (moved) hooks.redraw && hooks.redraw(); });
  const frame = (f, k = 1) => {
    if (!fr) fr = { pos: f.pos.clone(), target: f.target.clone() };
    fr.pos.lerp(f.pos, k); fr.target.lerp(f.target, k);
    cam.position.copy(fr.pos); ctl.target.copy(fr.target); ctl.update(); cam.updateMatrixWorld();
  };
  frame(FRAMES[0]);
  let lastT = null;
  const api = {
    home() { moved = false; fr = null; frame(FRAMES[api.step || 0]); },
    draw(t) {
      const S = compoundState(t);
      api.step = S.step;
      if (!view.w) view.resize();
      if (!moved) {
        // ease toward this step's framing: quickly while playing, at once on a jump
        const jump = lastT === null || Math.abs(t - lastT) > 0.05;
        frame(FRAMES[S.step], jump ? 1 : 0.08);
        if (!jump && fr.pos.distanceTo(FRAMES[S.step].pos) > 0.05) redrawSoon();
      }
      lastT = t;
      latch.rotation.x = lerp(N.A_OPEN, N.A_CLOSED, S.shut);
      slider.position.y = lerp(SLIDE_OPEN, 0, S.shut);
      if (S.loops > 0) {
        tubes.set('L', inHook(YL), mA, YR, { closed: true });
        tubes.set('B', inHook(YC), mB, YR, { closed: true });
        tubes.set('A', onNoses(YC, SLIDE_OPEN - 1.75), mA, YR, { closed: true });
        [mA, mB].forEach(m => { m.transparent = S.loops < 1; m.opacity = S.loops; });
      } else ['L', 'B', 'A'].forEach(n => tubes.hide(n));
      const L = view.lab, so = slider.position.y;
      const s1 = S.step === 0, s2 = S.step === 1, s3 = S.step === 2;
      const swing = S.shut > 0.02 && S.shut < 0.98, shut = S.shut >= 0.98;
      const la = latch.rotation.x, lr = 3.6, roomy = view.cw > 560;
      // the latch needle: labels above it
      L('hookL', 'hook', W(YL, 0.9, 2.3), 26, -26, s1 || s2);
      L('latch', s2 ? (swing ? 'the latch swings on its rivet' : shut ? 'latch shut: its spoon on the hook\u2019s point' : 'latch open') : 'latch, with its spoon',
        W(YL, N.PIV.a + lr * Math.cos(la), N.PIV.b + lr * Math.sin(la), 0.3), s1 ? 10 : -20, -46, s1 || s2);
      L('rivet', 'rivet: the latch pivots here', W(YL, N.PIV.a, N.PIV.b, 0.6), s1 ? -30 : -60, -40, (s1 && roomy) || s2);
      L('buttL', 'butt: the cam pushes it', W(YL, -42, 3.2), 0, -24, s1 && roomy);
      L('aL', 'one loop: in the hook', W(YL, -0.2, HOOKY + 0.35, 1.3), 40, -34, s3);
      // the compound needle: labels below it
      L('hookC', 'hook, no latch', W(YC, 1.3, 0), 26, 34, s1 || s2);
      L('slider', s2 ? (swing ? 'the slider slides along the stem' : shut ? 'slider tip on the hook\u2019s point: shut' : 'slider back: hook open') : 'slider: a thin blade on each face',
        W(YC, -7 + so, -0.45, 0.75), s1 ? 16 : -20, s1 ? (roomy ? 84 : 120) : 42, s1 || s2);
      L('sbutt', 'slider butt: its own cam moves it', W(YC, -21.2 + so, 1.0, 1.05), 12, roomy ? 58 : 86, s1);
      L('buttC', 'needle butt', W(YC, -42, 0, 0.5), -12, 44, s1 && roomy);
      L('bC', 'B \u00b7 in the hook', W(YC, -0.2, HOOKY + 0.35, 1.3), 40, 44, s3, 'is-active');
      L('aC', 'A \u00b7 parked on the slider', W(YC, SLIDE_OPEN - 1.75, 0.1, 1.1), -40, 50, s3);
      L('nameL', 'LATCH NEEDLE', W(YL, -55.5, 0.9), 1, -2, s1, 'km3-lab--name');
      L('nameC', 'COMPOUND (SLIDE) NEEDLE', W(YC, -55.5, 1.1), 1, -2, s1, 'km3-lab--name');
      view.render(scene);
      return S;
    },
  };
  return api;
}
