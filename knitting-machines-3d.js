// Field Notes No. 05, "Needle by Needle": the 3D drawings.
//
// Loaded on demand by knitting-machines-scene.js. Nothing here decides what a needle or a yarn does: a drawing is
// handed a moment, and the moment comes from the state model and the solved yarn (knitting-machines-yarn.js). So
// what is drawn is what was measured: the needles, latches, leaves and beds below are the same shapes, to the
// tenth of a millimetre, as the ones the yarn was held clear of.
//
// ONE RENDERER. Every view on the page draws through one shared WebGL context on an offscreen canvas and copies
// its pixels into its own 2D canvas. Without WebGL the same scene is drawn by a small renderer of our own
// (knitting-machines-soft.js).
//
// COLOUR. Yarn that is already knitted is petrol, yarn that is being laid is light teal, the loop to follow is plum.
// Where there are several yarns, each has its own colour. Every loop to follow also carries a letter.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { P, R, S45, VERGE, BEDS, HEIGHT, RACK0, NEEDLE as N, onBed as at3, smooth } from './knitting-machines-yarn.js';

export { THREE };
export const PAL = {
  passive: '#2fa3a3', active: '#5ff0dc', follow: '#A98CC8',          // one yarn: knitted, being laid, the loop to follow
  a: '#2fa3a3', b: '#A98CC8', c: '#7880D8', d: '#B3DBB4',            // several yarns
  steel: '#cfd5d6', latch: '#8f9b9e', bed: '#3e4648', carrier: '#b9c0c1',
};
const V = (x, y, z) => new THREE.Vector3(x, y, z), D2R = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const RGB = new Map(); export const rgb = c => { let q = RGB.get(c); if (!q) { const k = new THREE.Color(c); RGB.set(c, q = [k.r, k.g, k.b]); } return q; };

// ------------------------------------------------------------------------------------------------
// VIEWS: one renderer, many canvases
// ------------------------------------------------------------------------------------------------
// (the checks, tools/knitting-machines-proto/check-geometry.mjs and check-logic.mjs, set PROBE.view to be handed every
// view as it is about to be drawn, with the very meshes that would be drawn; returning false skips the drawing)
export const PROBE = { view: null };
let SHARED = null, SOFT = null;
export function webglOK() {
  if (SHARED) return true;
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.localClippingEnabled = true; SHARED = { r, w: 0, h: 0 }; return true;
  } catch (e) { return false; }
}
// ask for this once before the first view: it settles which renderer draws
export async function ready() { if (!webglOK() && !SOFT) SOFT = await import('./knitting-machines-soft.js'); return SOFT ? 'soft' : 'webgl'; }
export const ground = () => getComputedStyle(document.documentElement).getPropertyValue('--color-ground').trim() || '#060707';

// host: an element, given a <canvas> and an <svg>. o.at: the point looked at; o.v: how far down the view it sits (0 top, 1
// bottom); o.wide: the mm across that fill the view's width; o.tall: at least this many mm from top to bottom; o.az, o.el:
// where it is seen from, in degrees (0, 0: straight on, from the operator's side; 90: from the right); clip: planes that
// cut it open; before, after: run round every drawing (to hide what this view does not show)
export function makeView(host, o = {}) {
  if (!host.querySelector('canvas')) host.insertAdjacentHTML('afterbegin', '<canvas></canvas><svg class="km3-labels" aria-hidden="true"></svg>');
  const canvas = host.querySelector('canvas'), svg = host.querySelector('svg'), ctx = canvas.getContext('2d'), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  const v = { host, canvas, svg, cam, o, w: 0, h: 0, cw: 0, ch: 0, labels: true, clip: o.clip || [], turned: false, onTurn: null };
  const home = () => {
    const az = (o.az || 0) * D2R, el = (o.el || 0) * D2R, t = V(...o.at); cam.position.set(t.x + 200 * Math.sin(az) * Math.cos(el), t.y + 200 * Math.sin(el), t.z + 200 * Math.cos(az) * Math.cos(el)); cam.up.set(0, 1, 0); cam.lookAt(t); cam.zoom = 1; v.turned = false;
  };
  v.frame = () => {
    const a = v.cw / v.ch, hw = Math.max(o.wide / 2, (o.tall || 0) / 2 * a), hh = hw / a, c = o.v ?? 0.5; cam.left = -hw; cam.right = hw; cam.top = hh * 2 * c; cam.bottom = -hh * 2 * (1 - c); cam.updateProjectionMatrix();
  };
  v.resize = () => {
    const r = host.getBoundingClientRect(); if (!r.width || !r.height) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
    v.cw = r.width; v.ch = r.height; v.w = Math.round(r.width * dpr); v.h = Math.round(r.height * dpr); if (canvas.width !== v.w || canvas.height !== v.h) { canvas.width = v.w; canvas.height = v.h; }
    v.frame(); svg && svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  };
  v.render = scene => {
    if (!v.w) v.resize(); if (!v.w) return; cam.updateMatrixWorld(); o.before && o.before(v); if (PROBE.view && PROBE.view(v, scene, cam) === false) { o.after && o.after(v); return; }
    if (SHARED) {
      const S = SHARED; if (S.w < v.w || S.h < v.h) { S.w = Math.max(S.w, v.w); S.h = Math.max(S.h, v.h); S.r.setSize(S.w, S.h, false); }
      S.r.setViewport(0, 0, v.w, v.h); S.r.setScissor(0, 0, v.w, v.h); S.r.setScissorTest(true); S.r.clippingPlanes = v.clip; S.r.render(scene, cam); ctx.clearRect(0, 0, v.w, v.h); ctx.drawImage(S.r.domElement, 0, S.h - v.h, v.w, v.h, 0, 0, v.w, v.h);
    } else if (SOFT) SOFT.render(ctx, v, scene, cam);
    o.after && o.after(v);
  };
  // where a point of the scene is in the view, in CSS pixels
  v.px = p => { if (!v.w) v.resize(); cam.updateMatrixWorld(); const q = (p.isVector3 ? p.clone() : V(...p)).project(cam); return [(q.x + 1) / 2 * v.cw, (1 - q.y) / 2 * v.ch]; };
  const LAB = {}, NSV = 'http://www.w3.org/2000/svg';
  // a label in the empty strip above or below the drawing, over the thing it names, with a line to it.
  // side: -1 the strip above, 1 the one below, 'l' and 'r' the empty margins left and right of it; line: false for only
  // the words
  v.lab = (id, text, p, side = 1, show = true, cls = '', line = true) => {
    let L = LAB[id]; if (!L) { const g = document.createElementNS(NSV, 'g'); g.innerHTML = '<line/><circle r="2.4"/><text></text>'; svg.appendChild(g); L = LAB[id] = { g, line: g.children[0], dot: g.children[1], t: g.children[2] }; }
    L.on = show && v.labels; L.g.style.display = L.on ? '' : 'none'; if (!L.on) return; L.g.setAttribute('class', 'km3-lab ' + cls); if (L.text !== text) L.t.textContent = L.text = text;
    const [x, y] = v.px(p); L.x = x; L.y = y; L.side = side; L.line.style.display = L.dot.style.display = line ? '' : 'none'; if (!settling) { settling = true; queueMicrotask(settle); }
  };
  let settling = false; const head = host.querySelector('.km-3d__vt') ? 20 : 0;            // (the view's own title is up there)
  const settle = () => {
    settling = false; for (const side of [-1, 1]) {
      const row = Object.values(LAB).filter(L => L.on && L.side === side).sort((a, b) => a.x - b.x); if (!row.length) continue; const gap = 10, w = row.map(L => L.t.getComputedTextLength()), h = 13;
      // side by side in one row if they fit, in two rows if not
      const total = w.reduce((a, b) => a + b + gap, -gap), rows = total <= v.cw - 12 ? 1 : 2, put = (list, line) => {
        let q = list.map(i => clamp(row[i].x - w[i] / 2, 6, v.cw - 6 - w[i])); for (let r = 0; r < 60; r++) { let moved = false; for (let j = 0; j < q.length - 1; j++) { const o = q[j] + w[list[j]] + gap - q[j + 1]; if (o > 0.1) { q[j] -= o / 2; q[j + 1] += o / 2; moved = true; } } for (let j = 0; j < q.length; j++) q[j] = clamp(q[j], 6, v.cw - 6 - w[list[j]]); if (!moved) break; }
        list.forEach((i, j) => { const L = row[i], y = side < 0 ? head + 5 + h * (line + 0.8) : v.ch - 6 - h * line, tx = q[j]; L.t.setAttribute('x', tx.toFixed(1)); L.t.setAttribute('y', y.toFixed(1)); const cx = clamp(L.x, tx + 3, tx + w[i] - 3); L.line.setAttribute('x1', L.x); L.line.setAttribute('y1', L.y); L.line.setAttribute('x2', cx); L.line.setAttribute('y2', side < 0 ? y + 4 : y - h + 1); L.dot.setAttribute('cx', L.x); L.dot.setAttribute('cy', L.y); });
      };
      const all = row.map((_, i) => i); if (rows === 1) put(all, 0); else { put(all.filter(i => i % 2 === 0), 0); put(all.filter(i => i % 2), 1); }
    }
    for (const side of ['l', 'r']) {
      const col = Object.values(LAB).filter(L => L.on && L.side === side).sort((a, b) => a.y - b.y); let last = -99; for (const L of col) {
        const w = L.t.getComputedTextLength(), y = clamp(Math.max(L.y + 4, last + 15), 30, v.ch - 8), x = side === 'l' ? 8 : v.cw - 8 - w; if (L.line.style.display === 'none' && (side === 'l' ? x + w > L.x - 4 : x < L.x + 4)) { L.g.style.display = 'none'; continue; } last = y; L.t.setAttribute('x', x.toFixed(1)); L.t.setAttribute('y', y.toFixed(1)); L.line.setAttribute('x1', L.x); L.line.setAttribute('y1', L.y); L.line.setAttribute('x2', side === 'l' ? x + w + 4 : x - 4); L.line.setAttribute('y2', y - 4); L.dot.setAttribute('cx', L.x); L.dot.setAttribute('cy', L.y);
      }
    }
  };
  v.home = () => { home(); v.frame(); }; home();
  if (o.turn !== false) {
    const c = new OrbitControls(cam, canvas); c.enableDamping = false; c.enablePan = false; c.enableZoom = true; c.minZoom = 0.6; c.maxZoom = 5; c.target.set(...o.at); c.update(); v.controls = c;
    c.addEventListener('change', () => { if (!v.quiet) { v.turned = true; v.onTurn && v.onTurn(); } }); v.home = () => { v.quiet = true; home(); c.target.set(...o.at); c.update(); v.quiet = false; v.turned = false; v.frame(); };
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const a = v.w, b = v.h; v.resize(); if (v.w !== a || v.h !== b) o.redraw && o.redraw(); }).observe(host);
  return v;
}
export function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x203030, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-30, 60, 40); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.65); rim.position.set(40, 20, -50); scene.add(rim);
}
export const newScene = () => { const s = new THREE.Scene(); s.background = new THREE.Color(ground()); lights(s); return s; };

// ------------------------------------------------------------------------------------------------
// PARTS. A needle's own frame: x across it, y along it (the hook's centre at 0, + toward the tip), z out of the bed.
// ------------------------------------------------------------------------------------------------
const named = (name, m) => { m.name = name; return m; };
const PERMUTE = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);          // (along, out, across) -> (across, along, out)
const prism = (pts, x0, w, bevel = 0) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1]))), { depth: w - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 12 }); g.translate(0, 0, x0 + bevel); g.applyMatrix4(PERMUTE); return g; };
const merge = list => { const gs = list.map(g => g.index ? g.toNonIndexed() : g), n = gs.reduce((a, g) => a + g.attributes.position.count, 0), p = new Float32Array(n * 3), q = new Float32Array(n * 3); let o = 0; for (const g of gs) { p.set(g.attributes.position.array, o * 3); q.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(p, 3)); m.setAttribute('normal', new THREE.BufferAttribute(q, 3)); return m; };
let PARTS = null;
export const DRAWN_TAIL = -34;                                    // a needle and its bed are drawn this far back
function parts() {
  if (PARTS) return PARTS;
  const steel = new THREE.MeshStandardMaterial({ color: PAL.steel, metalness: 0.4, roughness: 0.36 }), latch = new THREE.MeshStandardMaterial({ color: PAL.latch, metalness: 0.35, roughness: 0.32, emissive: '#1a2022' }), T = N.T, S = N.SHO;
  const stem = prism([[DRAWN_TAIL, -N.H], [-10, -N.H], [-4.2, -0.52], [0.02, -0.52], [0.02, 0], [S.a, 0], [S.a, S.h], [DRAWN_TAIL, S.h]], -T / 2, T, 0.05);
  const hook = [], seg = 22; for (let i = 0; i <= seg; i++) { const t = -Math.PI / 2 + (N.TIP + Math.PI / 2) * i / seg; hook.push([Math.cos(t) * N.RO, N.HB + Math.sin(t) * N.RO]); } for (let i = seg; i >= 0; i--) { const t = -Math.PI / 2 + (N.TIP + Math.PI / 2) * i / seg; hook.push([Math.cos(t) * N.RI, N.HB + Math.sin(t) * N.RI]); }
  const body = merge([stem, prism(hook, -N.TH / 2, N.TH, 0.05)]), blade = new THREE.BoxGeometry(0.5, N.L - 0.2, 0.26); blade.translate(0, (N.L - 0.2) / 2, 0);
  const spoon = new THREE.SphereGeometry(0.5, 16, 10); spoon.scale(1, 1.35, 0.5); spoon.translate(0, N.L - 0.05, 0); const rivet = new THREE.CylinderGeometry(0.27, 0.27, T + 0.16, 14); rivet.rotateZ(Math.PI / 2);
  // the leaf: three plates, rebuilt as it opens (it takes a dozen shapes at most)
  const leaf = new Map(), leafAt = f => { const k = Math.round(f * 24) / 24; let g = leaf.get(k); if (!g) { const A = N.LEAF.a, x = N.LEAF.x.map(q => 0.5 + (q - 0.5) * k), [b0, b1] = N.LEAF.b, t = N.LEAF.t / 2, out = A.map((a, i) => [a, x[i] + t]), inn = A.map((a, i) => [a, x[i] - t]).reverse(), sh = new THREE.Shape([...out, ...inn].map(q => new THREE.Vector2(...q))); g = new THREE.ExtrudeGeometry(sh, { depth: b1 - b0, bevelEnabled: false }); g.translate(0, 0, b0); g.applyMatrix4(new THREE.Matrix4().set(0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)); g.computeVertexNormals(); leaf.set(k, g); } return g; };
  const leafMat = latch.clone(); leafMat.side = THREE.DoubleSide; return PARTS = { steel, latch, leafMat, body, blade, spoon, rivet, leafAt };
}
// a needle's frame as it stands in its bed (seen from the operator's side, a back bed's own right is on the left)
const BASIS = Object.fromEntries(Object.entries(BEDS).map(([k, b]) => [k, new THREE.Matrix4().makeBasis(V(b.side, 0, 0), V(0, ...b.u), V(0, ...b.n))])), short = bed => BEDS[bed].name.replace(' bed', '');
export const onBed = (bed, x, u, n) => V(...at3(bed, x, u, n));
export function makeNeedle(scene, bed) {
  const K = parts(), g = named(short(bed) + ' needle', new THREE.Group()), latch = new THREE.Group(), leaf = named('transfer spring', new THREE.Mesh(K.leafAt(0), K.leafMat)), rivet = named('rivet', new THREE.Mesh(K.rivet, K.steel)); g.matrixAutoUpdate = false;
  rivet.position.set(0, N.PIV.a, N.PIV.b); latch.position.copy(rivet.position); latch.add(named('latch blade', new THREE.Mesh(K.blade, K.latch)), named('latch spoon', new THREE.Mesh(K.spoon, K.latch))); g.add(named('stem and hook', new THREE.Mesh(K.body, K.steel)), rivet, latch, leaf); scene.add(g);
  const q = { g, bed, x: 0, set({ x, u, th, leaf: open = 0 }) { q.x = x; g.matrix.copy(BASIS[bed]).setPosition(onBed(bed, x, u, 0)); latch.rotation.x = th; leaf.geometry = K.leafAt(open); g.matrixWorldNeedsUpdate = true; } }; return q;
}
// a needle bed round needles at xs: walls between the tricks, a floor under them; its edge at the gap rounded
export function makeBed(scene, bed, xs, { len = -DRAWN_TAIL - 4, ext = P / 2 + 0.6, mat = null } = {}) {
  const g = named(BEDS[bed].name, new THREE.Group()), m = mat || new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.62 }), slot = N.T + 0.3, lo = xs[0] - ext, hi = xs[xs.length - 1] + ext, floor = -N.H - 0.25; g.matrixAutoUpdate = false; g.matrix.copy(BASIS[bed]).setPosition(onBed(bed, 0, 0, 0));
  // the section, in (u, n): the trick top along n = 0, the face of the gap below the edge
  const arc = []; const c = [-VERGE / S45 * 0.5 - VERGE * 0.5, -VERGE]; { const cy = -VERGE / S45 - VERGE, y = cy * S45, z = VERGE * S45; for (let i = 0; i <= 5; i++) { const a = Math.PI / 4 * i / 5; const u0 = (cy - VERGE) * S45, n0 = (cy + VERGE) * S45; arc.push([u0 + VERGE * Math.sin(a), n0 + VERGE * Math.cos(a)]); } }
  const D = 6.5, face = [arc[5][0] - D * S45 * Math.SQRT2 * 0.5, arc[5][1] - D * S45 * Math.SQRT2 * 0.5], wall = [...arc, face, [-len, face[1]], [-len, 0]], base = [[floor + (arc[5][0] - arc[5][1]), floor], face, [-len, face[1]], [-len, floor]];
  const sx = BEDS[bed].side, edges = [lo, ...xs, hi], W = []; for (let i = 0; i < edges.length - 1; i++) { const a = edges[i] + (i ? slot / 2 : 0), b = edges[i + 1] - (i < edges.length - 2 ? slot / 2 : 0); if (b > a) W.push([a, b]); }
  for (const [a, b] of W) g.add(named('trick wall', new THREE.Mesh(prism(wall, sx > 0 ? a : -b, b - a), m))); g.add(named('trick floor', new THREE.Mesh(prism(base, sx > 0 ? lo : -hi, hi - lo), m))); scene.add(g);
  return { g, mat: m, move(dx) { g.position.x = dx; g.matrix.setPosition(onBed(bed, dx, 0, 0)); g.matrixWorldNeedsUpdate = true; }, section: { wall, base } };
}
// the carrier: a level eyelet above the point where the yarn turns to the needles, hung on two rods either side of it
export function makeCarrier(scene, colour = PAL.carrier, tall = 7) {
  const g = named('carrier', new THREE.Group()), m = new THREE.MeshStandardMaterial({ color: colour, metalness: 0.5, roughness: 0.38 }), EY = 0.8, ER = 1.45;
  for (const s of [-1, 1]) { const q = named('carrier rod', new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, tall, 10), m)); q.position.set(s * (ER + tall / 2 * Math.sin(0.12)), EY + tall / 2 * Math.cos(0.12), 0); q.rotation.z = -s * 0.12; g.add(q); }
  const e = named('carrier eyelet', new THREE.Mesh(new THREE.TorusGeometry(ER, 0.22, 8, 24), m)); e.rotation.x = Math.PI / 2; e.position.y = EY; g.add(e); scene.add(g); return g;
}

// ------------------------------------------------------------------------------------------------
// YARN: a round tube swept along points, each point with its own colour
// ------------------------------------------------------------------------------------------------
export class Tube {
  constructor(parent, name, { r = R, sides = 10, mat = null } = {}) { this.r = r; this.sides = sides; this.max = 0; this.mesh = named(name, new THREE.Mesh(new THREE.BufferGeometry(), mat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }))); this.mesh.frustumCulled = false; this.mesh.visible = false; parent.add(this.mesh); }
  hide() { this.mesh.visible = false; }
  room(n) {
    if (n <= this.max) return; const s = this.sides + 1, m = this.max = Math.ceil(n * 1.25), g = this.mesh.geometry; g.dispose(); const G = this.mesh.geometry = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = new THREE.BufferAttribute(new Float32Array((m + 4) * s * 3), 3); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, a); }
    const ix = new Uint32Array((m + 3) * this.sides * 6); let o = 0; for (let i = 0; i < m + 3; i++) for (let j = 0; j < this.sides; j++) { const a = i * s + j, b = a + s; ix[o++] = a; ix[o++] = a + 1; ix[o++] = b; ix[o++] = b; ix[o++] = a + 1; ix[o++] = b + 1; } G.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  // pts: [[x, y, z], ...]; col: one [r, g, b], or i => [r, g, b]
  set(pts, col) {
    const n = pts.length; if (n < 2) return this.hide(); this.room(n); const { sides, r } = this, G = this.mesh.geometry, X = G.attributes.position.array, Q = G.attributes.normal.array, C = G.attributes.color.array, s = sides + 1; let o = 0, nx = 0, ny = 0, nz = 0;
    const ring = (p, tx, ty, tz, rad, lean, c) => { const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx; for (let j = 0; j <= sides; j++) { const a = j / sides * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), ux = nx * ca + bx * sa, uy = ny * ca + by * sa, uz = nz * ca + bz * sa; X[o] = p[0] + ux * rad; X[o + 1] = p[1] + uy * rad; X[o + 2] = p[2] + uz * rad; const w = Math.sqrt(1 - lean * lean); Q[o] = ux * w + tx * lean; Q[o + 1] = uy * w + ty * lean; Q[o + 2] = uz * w + tz * lean; C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; o += 3; } };
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (!i) { [nx, ny, nz] = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0]; } const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m; const c = typeof col === 'function' ? col(i, n) : col, p = pts[i];
      if (!i) { ring([p[0] - tx * r * 0.5, p[1] - ty * r * 0.5, p[2] - tz * r * 0.5], tx, ty, tz, 0, -0.999, c); ring([p[0] - tx * r * 0.25, p[1] - ty * r * 0.25, p[2] - tz * r * 0.25], tx, ty, tz, r * 0.75, -0.6, c); } ring(p, tx, ty, tz, r, 0, c);
      if (i === n - 1) { ring([p[0] + tx * r * 0.25, p[1] + ty * r * 0.25, p[2] + tz * r * 0.25], tx, ty, tz, r * 0.75, 0.6, c); ring([p[0] + tx * r * 0.5, p[1] + ty * r * 0.5, p[2] + tz * r * 0.5], tx, ty, tz, 0, 0.999, c); }
    }
    G.setDrawRange(0, (n + 3) * sides * 6); for (const k of ['position', 'normal', 'color']) G.attributes[k].needsUpdate = true; this.mesh.userData.path = pts; this.mesh.visible = true;
  }
}
const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

// ------------------------------------------------------------------------------------------------
// A FABRIC ON THE MACHINE (Cloth, knitting-machines-yarn.js), drawn: needles, beds, a yarn for each course, the carrier
// ------------------------------------------------------------------------------------------------
// look(loop, m): { c: its colour } (loop: { id: 'course.needle', c: course }; the yarn on its way to the needles has id '');
// fade: [from, to] mm in from each end over which a yarn that runs on (this is the middle of a wider fabric) fades out
export class ClothDrawing {
  constructor(scene, cloth, { look, fade = null, backBed = true, sides = 10, supply = 9, len } = {}) {
    Object.assign(this, { scene, cloth, look, fade, supply, sides }); const { n, back } = cloth; this.byId = new Map(); this.tubes = new Map();
    for (let k = 0; k < n; k++) this.byId.set('F' + k, makeNeedle(scene, 'F')); for (const k of back) this.byId.set(cloth.bb + k, makeNeedle(scene, cloth.bb));
    const xs = Array.from({ length: n }, (_, k) => k * P), xb = xs.map(x => x + RACK0); this.front = makeBed(scene, 'F', xs, { len }); if (backBed) this.back = makeBed(scene, cloth.bb, xb, { len: cloth.upper ? 14 : len });
    // the two beds of a four-bed machine that have nothing to do here stand by, their needles at rest: { B: [bed, needles by place], O: ... }
    this.idle = {}; if (cloth.upper) for (const bed of ['B', 'O']) { const at = bed === 'B' ? xb : xs; this.idle[bed] = [makeBed(scene, bed, at, { len: bed === 'B' ? len : 14 }).g, at.map(x => { const q = makeNeedle(scene, bed); q.set({ x, u: HEIGHT.REST, th: N.SHUT }); return q.g; })]; }
    this.carrier = makeCarrier(scene); this.feed = new Tube(scene, 'yarn from the carrier', { sides });
  }
  tube(name, r) { let t = this.tubes.get(name); if (!t) this.tubes.set(name, t = new Tube(this.scene, name, { sides: this.sides, r })); return t; }
  // the colours along a yarn: each loop's own, one running into the next over a millimetre or so
  dye(y, from, m) {
    const own = id => rgb(this.look({ id, c: y.c }, m).c), M = y.pts.marks.map(([id, a, b]) => [own(id), a, b]), rest = own(''), out = new Array(from.length); let j = 0;
    const at = i => { while (j < M.length && M[j][2] < i) j++; while (j > 0 && M[j - 1] && M[j - 1][2] >= i) j--; const q = M[j]; return q && i >= q[1] ? q[0] : rest; };
    for (let i = 0; i < from.length; i++) out[i] = at(from[i]); const raw = out.slice(), W = 3; for (let i = 0; i < out.length; i++) { const a = raw[Math.max(0, i - W)], b = raw[Math.min(raw.length - 1, i + W)]; if (a === b && a === raw[i]) continue; const s = [0, 0, 0]; let n = 0; for (let k = -W; k <= W; k++) { const c = raw[Math.min(raw.length - 1, Math.max(0, i + k))]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } out[i] = [s[0] / n, s[1] / n, s[2] / n]; } return out;
  }
  // m: a moment, cloth.when(t)
  draw(m) {
    const { cloth, look, fade } = this, needles = cloth.needles(m), yarns = cloth.yarns(m), rk = cloth.rack(m), x1 = (cloth.n - 1) * P, dim = x => fade ? clamp(Math.min(x + P / 2 - fade[0], x1 + P / 2 - fade[0] - x) / fade[1]) : 1;
    for (const q of needles) this.byId.get(q.id).set(q); this.back && this.back.move(rk * P);
    const loops = new Map(), live = new Set(); for (const y of yarns) { const t = this.tube('c' + (y.c % 40 + 40) % 40), from = [], pts = smooth(y.pts, 0.42, from), col = this.dye(y, from, m); live.add(t); for (const [id, a, b] of y.pts.marks) { const h = (a + b) / 2, i = from.findIndex(q => q >= h); if (i >= 0) loops.set(id, pts[i]); } let a = 0, b = pts.length; if (fade) { while (a < b && dim(pts[a][0]) <= 0) a++; while (b > a && dim(pts[b - 1][0]) <= 0) b--; } const q = a || b < pts.length ? pts.slice(a, b) : pts; t.set(q, i => { const c = col[a + i], f = dim(q[i][0]); return f < 1 ? [c[0] * f, c[1] * f, c[2] * f] : c; }); y.drawn = q; }
    for (const t of this.tubes.values()) if (!live.has(t)) t.hide();
    const e = cloth.eye(m); this.carrier.visible = !!e; if (e) { this.carrier.position.set(...e); const c = rgb(look({ id: '', c: m.p.c0 + 1 }, m).c), pts = []; for (let i = 0; i <= 12; i++) pts.push([e[0], e[1] + this.supply * i / 12, e[2]]); this.feed.set(pts, i => i > 7 ? mix(c, [0, 0, 0], (i - 7) / 5) : c); } else this.feed.hide();
    return { needles, yarns, eye: e, loops };          // (loops: a point on each loop, its middle)
  }
}
