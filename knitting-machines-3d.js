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
import { P, R, S45, HC, VERGE, BEDS, HEIGHT, RACK0, NEEDLE as N, onBed as at3, offBed, smooth, lift, drop, PLY } from './knitting-machines-yarn.js';
import { GUIDE } from './knitting-machines-warp.js';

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

// host: an element, given a <canvas> and an <svg>. o.persp: seen in perspective, from this far away in mm (without: every line of sight parallel). o.at: the point looked at; o.az, o.el: where it is seen from, in degrees (0, 0: straight on,
// from the operator's side; 90: from the right). o.box: what has to be in the picture, in mm right of and above that point: [left, right, bottom,
// top]; o.pad(v): the room its labels need round that, in pixels: [left, right, top, bottom]; o.fit 'x': the box takes up the view's whole width,
// whatever its height (a view that lines up with a loop map); o.low: how far down the drawing goes on, for a view with height to spare. clip: planes
// that cut it open; before, after: run round every drawing (to hide what this view does not show)
export function makeView(host, o = {}) {
  if (!host.querySelector('canvas')) host.insertAdjacentHTML('afterbegin', '<canvas></canvas><svg class="km3-labels" aria-hidden="true"></svg>');
  const canvas = host.querySelector('canvas'), svg = host.querySelector('svg'), ctx = canvas.getContext('2d'), far = o.persp || 200, cam = o.persp ? new THREE.PerspectiveCamera(30, 1, o.persp / 30, o.persp * 4) : new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  const v = { host, canvas, svg, cam, o, w: 0, h: 0, cw: 0, ch: 0, labels: true, clip: o.clip || [], turned: false, onTurn: null };
  const home = () => {
    const az = (o.az || 0) * D2R, el = (o.el || 0) * D2R, t = V(...o.at); cam.position.set(t.x + far * Math.sin(az) * Math.cos(el), t.y + far * Math.sin(el), t.z + far * Math.cos(az) * Math.cos(el)); cam.up.set(0, 1, 0); cam.lookAt(t); cam.zoom = 1; v.turned = false;
  };
  // (o.hold instead of o.box: the points of the scene that have to be in the picture, seen from where the view starts)
  const held = () => { cam.updateMatrixWorld(); const inv = cam.matrixWorld.clone().invert(), b = [1e9, -1e9, 1e9, -1e9]; for (const p of o.hold) { const q = (p.isVector3 ? p.clone() : V(...p)).applyMatrix4(inv), k = o.persp ? far / Math.max(1, -q.z) : 1; b[0] = Math.min(b[0], q.x * k); b[1] = Math.max(b[1], q.x * k); b[2] = Math.min(b[2], q.y * k); b[3] = Math.max(b[3], q.y * k); } return b; };
  v.frame = () => {
    const [x0, x1, y0, y1] = v.box ||= o.hold ? held() : o.box, [l, r, t, b] = o.pad ? o.pad(v) : [0, 0, 0, 0], kx = (v.cw - l - r) / (x1 - x0), k = o.fit === 'x' ? kx : Math.min(kx, (v.ch - t - b) / (y1 - y0)), w = v.cw / k, h = v.ch / k, more = h - (y1 - y0) - (t + b) / k, down = clamp(more, 0, y0 - (o.low ?? y0));
    const L = x0 - l / k - (w - (x1 - x0) - (l + r) / k) / 2, T = y1 + t / k + (more - down) / 2;
    // (seen in perspective: the same frame, at the distance of the point looked at; what is nearer is larger)
    if (o.persp) { const f = cam.near / far; cam.projectionMatrix.makePerspective(L * f, (L + w) * f, T * f, (T - h) * f, cam.near, cam.far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); return; }
    cam.left = L; cam.right = L + w; cam.top = T; cam.bottom = T - h; cam.updateProjectionMatrix();
  };
  v.resize = () => {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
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
  // side: -1 the strip above, 1 the one below, 'l' and 'r' the empty margins left and right of it, or the point of the scene the words are
  // centred on; line: false for only the words. A \n in the text starts a second line
  v.lab = (id, text, p, side = 1, show = true, cls = '', line = true) => {
    let L = LAB[id]; if (!L) { const g = document.createElementNS(NSV, 'g'); g.innerHTML = '<line/><circle r="2.4"/><text></text>'; svg.appendChild(g); L = LAB[id] = { g, line: g.children[0], dot: g.children[1], t: g.children[2] }; }
    L.on = show && v.labels; L.g.style.display = L.on ? '' : 'none'; if (!L.on) return; L.g.setAttribute('class', 'km3-lab ' + cls); if (L.text !== text) { L.text = text; L.t.textContent = ''; L.rows = text.split('\n').map((w, i) => { const q = document.createElementNS(NSV, 'tspan'); q.textContent = w; if (i) q.setAttribute('dy', 12); L.t.appendChild(q); return q; }); }
    const [x, y] = v.px(p); L.x = x; L.y = y; L.side = side; L.line.style.display = L.dot.style.display = line ? '' : 'none'; if (!settling) { settling = true; queueMicrotask(settle); }
  };
  let settling = false; const wide = L => Math.max(...L.rows.map(q => q.getComputedTextLength())), put_ = (L, x, y) => { L.t.setAttribute('y', y.toFixed(1)); for (const q of L.rows) q.setAttribute('x', x.toFixed(1)); };
  const settle = () => {
    settling = false; for (const L of Object.values(LAB)) if (L.on && typeof L.side === 'object') {
      const w = wide(L), [cx, cy] = v.px(L.side), x = clamp(cx - w / 2, 4, v.cw - 4 - w), y = clamp(cy + 4, 12, v.ch - 5), to = L.x < x - 4 ? [x - 4, y - 4] : L.x > x + w + 4 ? [x + w + 4, y - 4] : [clamp(L.x, x, x + w), L.y < y ? y - 12 : y + 4];
      put_(L, x, y); L.line.setAttribute('x1', L.x); L.line.setAttribute('y1', L.y); L.line.setAttribute('x2', to[0]); L.line.setAttribute('y2', to[1]); L.dot.setAttribute('cx', L.x); L.dot.setAttribute('cy', L.y);
    }
    for (const side of [-1, 1]) {
      const row = Object.values(LAB).filter(L => L.on && L.side === side).sort((a, b) => a.x - b.x); if (!row.length) continue; const gap = 10, w = row.map(wide), h = 13;
      // side by side in one row if they fit, in two rows if not
      const total = w.reduce((a, b) => a + b + gap, -gap), rows = total <= v.cw - 12 ? 1 : 2, put = (list, line) => {
        let q = list.map(i => clamp(row[i].x - w[i] / 2, 6, v.cw - 6 - w[i])); for (let r = 0; r < 60; r++) { let moved = false; for (let j = 0; j < q.length - 1; j++) { const o = q[j] + w[list[j]] + gap - q[j + 1]; if (o > 0.1) { q[j] -= o / 2; q[j + 1] += o / 2; moved = true; } } for (let j = 0; j < q.length; j++) q[j] = clamp(q[j], 6, v.cw - 6 - w[list[j]]); if (!moved) break; }
        list.forEach((i, j) => { const L = row[i], y = side < 0 ? 5 + h * (line + 0.8) : v.ch - 6 - h * line, tx = q[j]; put_(L, tx, y); const cx = clamp(L.x, tx + 3, tx + w[i] - 3); L.line.setAttribute('x1', L.x); L.line.setAttribute('y1', L.y); L.line.setAttribute('x2', cx); L.line.setAttribute('y2', side < 0 ? y + 4 : y - h + 1); L.dot.setAttribute('cx', L.x); L.dot.setAttribute('cy', L.y); });
      };
      const all = row.map((_, i) => i); if (rows === 1) put(all, 0); else { put(all.filter(i => i % 2 === 0), 0); put(all.filter(i => i % 2), 1); }
    }
    for (const side of ['l', 'r']) {
      const col = Object.values(LAB).filter(L => L.on && L.side === side).sort((a, b) => a.y - b.y); let last = -99; for (const L of col) {
        const w = wide(L), y = clamp(Math.max(L.y + 4, last + 15), 30, v.ch - 8), x = side === 'l' ? 8 : v.cw - 8 - w; if (L.line.style.display === 'none' && (side === 'l' ? x + w > L.x - 4 : x < L.x + 4)) { L.g.style.display = 'none'; continue; } last = y; put_(L, x, y); L.line.setAttribute('x1', L.x); L.line.setAttribute('y1', L.y); L.line.setAttribute('x2', side === 'l' ? x + w + 4 : x - 4); L.line.setAttribute('y2', y - 4); L.dot.setAttribute('cx', L.x); L.dot.setAttribute('cy', L.y);
      }
    }
  };
  v.home = () => { home(); v.frame(); }; home();
  if (o.turn !== false) {
    if (o.persp) cam.updateProjectionMatrix = v.frame; const c = new OrbitControls(cam, canvas); c.enableDamping = false; c.enablePan = false; c.enableZoom = true; c.minZoom = 0.6; c.maxZoom = 5; c.minDistance = far / 4; c.maxDistance = far * 1.7; c.target.set(...o.at); c.update(); v.controls = c;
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
  // the leaf: three plates, rebuilt as it opens
  const leaf = new Map(), leafAt = f => { const k = Math.round(f * 90) / 90; let g = leaf.get(k); if (!g) { const A = N.LEAF.a, x = N.LEAF.x.map(q => 0.5 + (q - 0.5) * k), [b0, b1] = N.LEAF.b, t = N.LEAF.t / 2, out = A.map((a, i) => [a, x[i] + t]), inn = A.map((a, i) => [a, x[i] - t]).reverse(), sh = new THREE.Shape([...out, ...inn].map(q => new THREE.Vector2(...q))); g = new THREE.ExtrudeGeometry(sh, { depth: b1 - b0, bevelEnabled: false }); g.translate(0, 0, b0); g.applyMatrix4(new THREE.Matrix4().set(0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)); g.computeVertexNormals(); leaf.set(k, g); } return g; };
  const leafMat = latch.clone(); leafMat.side = THREE.DoubleSide; return PARTS = { steel, latch, leafMat, body, blade, spoon, rivet, leafAt };
}
// a needle's frame as it stands in its bed (seen from the operator's side, a back bed's own right is on the left)
const BASIS = Object.fromEntries(Object.entries(BEDS).map(([k, b]) => [k, new THREE.Matrix4().makeBasis(V(b.side, 0, 0), V(0, ...b.u), V(0, ...b.n))])), short = bed => BEDS[bed].name.replace(' bed', '');
// the same frame for a needle standing upright on a cylinder of radius r, at angle a round it, its hook open to the outside
const upright = (M, a, r, u) => { const c = Math.cos(a), s = Math.sin(a); return M.makeBasis(V(c, 0, -s), V(0, 1, 0), V(s, 0, c)).setPosition(r * s, u, r * c); };
export const latchAngle = shut => N.OPEN + (N.SHUT - N.OPEN) * shut;
export const onBed = (bed, x, u, n) => V(...at3(bed, x, u, n));
export function makeNeedle(scene, bed) {
  const K = parts(), g = named(short(bed) + ' needle', new THREE.Group()), latch = new THREE.Group(), leaf = named('transfer spring', new THREE.Mesh(K.leafAt(0), K.leafMat)), rivet = named('rivet', new THREE.Mesh(K.rivet, K.steel)); g.matrixAutoUpdate = false;
  rivet.position.set(0, N.PIV.a, N.PIV.b); latch.position.copy(rivet.position); latch.add(named('latch blade', new THREE.Mesh(K.blade, K.latch)), named('latch spoon', new THREE.Mesh(K.spoon, K.latch))); g.add(named('stem and hook', new THREE.Mesh(K.body, K.steel)), rivet, latch, leaf); scene.add(g);
  const q = { g, bed, x: 0, body: g.children[0], plain() { leaf.visible = false; }, set({ x, u, th, leaf: open = 0 }) { q.x = x; g.matrix.copy(BASIS[bed]).setPosition(onBed(bed, x, u, 0)); latch.rotation.x = th; leaf.geometry = K.leafAt(open); g.matrixWorldNeedsUpdate = true; },
    ring(r, { x, u, th }) { q.x = x; upright(g.matrix, x / r, r, u); latch.rotation.x = th; g.matrixWorldNeedsUpdate = true; } }; return q;
}
const SLOT = N.T + 0.3, FLOOR = -N.H - 0.25;                     // a trick: its width, how deep its floor lies
// a bed's section, in (u, n): the trick top along n = 0, the face of the gap below the edge
function section(len) {
  const arc = [], cy = -VERGE / S45 - VERGE; for (let i = 0; i <= 5; i++) { const a = Math.PI / 4 * i / 5; arc.push([(cy - VERGE) * S45 + VERGE * Math.sin(a), (cy + VERGE) * S45 + VERGE * Math.cos(a)]); }
  const D = 6.5, face = [arc[5][0] - D * S45 * Math.SQRT2 * 0.5, arc[5][1] - D * S45 * Math.SQRT2 * 0.5]; return { wall: [...arc, face, [-len, face[1]], [-len, 0]], base: [[FLOOR + (arc[5][0] - arc[5][1]), FLOOR], face, [-len, face[1]], [-len, FLOOR]] };
}
// a needle bed round needles at xs: walls between the tricks, a floor under them; its edge at the gap rounded
export function makeBed(scene, bed, xs, { len = -DRAWN_TAIL - 4, ext = P / 2 + 0.6, mat = null } = {}) {
  const g = named(BEDS[bed].name, new THREE.Group()), m = mat || new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.62 }), slot = SLOT, lo = xs[0] - ext, hi = xs[xs.length - 1] + ext; g.matrixAutoUpdate = false; g.matrix.copy(BASIS[bed]).setPosition(onBed(bed, 0, 0, 0));
  const { wall, base } = section(len);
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
// yarn: each point has its colour. Where a view cuts a yarn through, its inside shows as one flat tone: a cut end, not a hollow pipe
const CUT = 0.5; let YARN = null;
const yarnStuff = () => YARN ||= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide }), { userData: { cut: CUT }, onBeforeCompile: s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if (!gl_FrontFacing) outgoingLight = diffuseColor.rgb * ${CUT.toFixed(2)};\n#include <opaque_fragment>`); } });
export class Tube {
  constructor(parent, name, { r = R, sides = 10, mat = null } = {}) { this.r = r; this.sides = sides; this.max = 0; this.mesh = named(name, new THREE.Mesh(new THREE.BufferGeometry(), mat || yarnStuff())); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.tube = { r, sides }; parent.add(this.mesh); }
  hide() { this.mesh.visible = false; }
  room(n) {
    if (n <= this.max) return; const s = this.sides + 1, m = this.max = Math.ceil(n * 1.25), g = this.mesh.geometry; g.dispose(); const G = this.mesh.geometry = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = new THREE.BufferAttribute(new Float32Array((m + 4) * s * 3), 3); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, a); }
    const ix = new Uint32Array((m + 3) * this.sides * 6); let o = 0; for (let i = 0; i < m + 3; i++) for (let j = 0; j < this.sides; j++) { const a = i * s + j, b = a + s; ix[o++] = a; ix[o++] = a + 1; ix[o++] = b; ix[o++] = b; ix[o++] = a + 1; ix[o++] = b + 1; } G.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  // pts: [[x, y, z], ...]; col: one [r, g, b], or i => [r, g, b]
  set(pts, col) {
    const n = pts.length; if (n < 2) return this.hide(); this.room(n); const { sides, r } = this, G = this.mesh.geometry, X = G.attributes.position.array, Q = G.attributes.normal.array, C = G.attributes.color.array; let o = 0, nx = 0, ny = 0, nz = 0;
    const ring = (p, tx, ty, tz, rad, lean, c) => { const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx; for (let j = 0; j <= sides; j++) { const a = j / sides * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), ux = nx * ca + bx * sa, uy = ny * ca + by * sa, uz = nz * ca + bz * sa; X[o] = p[0] + ux * rad; X[o + 1] = p[1] + uy * rad; X[o + 2] = p[2] + uz * rad; const w = Math.sqrt(1 - lean * lean); Q[o] = ux * w + tx * lean; Q[o + 1] = uy * w + ty * lean; Q[o + 2] = uz * w + tz * lean; C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; o += 3; } };
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (!i) { [nx, ny, nz] = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0]; } const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m; const c = typeof col === 'function' ? col(i, n) : col, p = pts[i];
      if (!i) { ring([p[0] - tx * r * 0.5, p[1] - ty * r * 0.5, p[2] - tz * r * 0.5], tx, ty, tz, 0, -0.999, c); ring([p[0] - tx * r * 0.25, p[1] - ty * r * 0.25, p[2] - tz * r * 0.25], tx, ty, tz, r * 0.75, -0.6, c); } ring(p, tx, ty, tz, r, 0, c);
      if (i === n - 1) { ring([p[0] + tx * r * 0.25, p[1] + ty * r * 0.25, p[2] + tz * r * 0.25], tx, ty, tz, r * 0.75, 0.6, c); ring([p[0] + tx * r * 0.5, p[1] + ty * r * 0.5, p[2] + tz * r * 0.5], tx, ty, tz, 0, 0.999, c); }
    }
    G.setDrawRange(0, (n + 3) * sides * 6); for (const k of ['position', 'normal', 'color']) G.attributes[k].needsUpdate = true; this.mesh.visible = true;
  }
}
const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
// where each loop hangs: the place where it lies over its needle, or, once it is off (or on its way), the middle of its head, which is
// what lies farthest from the line between its feet. Then the rest of its yarn, from there outwards (but for its two ends, where its colour
// runs into its neighbours')
// (marks: [loop, from, to] in points of the course; from: which point of the course each drawn one came from; over: loop -> its needle)
function heads(marks, from, pts, out, over) {
  for (const [id, a, b] of marks) {
    const i0 = from.findIndex(q => q >= a); let i1 = i0; if (i0 < 0) continue; while (i1 + 1 < pts.length && from[i1 + 1] <= b) i1++; if (i1 < i0 + 2) continue;
    let mid = -1, top = -1e9; const n = over.get(id); if (n) for (let i = i0; i < i1; i++) if ((pts[i][0] < n.x) !== (pts[i + 1][0] < n.x)) { const [u, out] = offBed(n.bed, pts[i][1], pts[i][2]); if (u - n.u < 1.6 && out > top) { top = out; mid = i; } }       // (not where it goes over the bed's edge beyond a hook that is drawn down)
    if (mid < 0) { const A = pts[i0], w = pts[i1].map((v, i) => v - A[i]), far = []; for (let i = i0; i <= i1; i++) { const q = pts[i].map((v, k) => v - A[k]); far.push(Math.hypot(q[1] * w[2] - q[2] * w[1], q[2] * w[0] - q[0] * w[2], q[0] * w[1] - q[1] * w[0])); } const most = Math.max(...far), on = far.map((d, i) => i).filter(i => far[i] >= 0.9 * most); mid = i0 + Math.round(on.reduce((m, i) => m + i, 0) / on.length); }
    const e = Math.min(3, (i1 - i0) >> 3); out.set(id, Object.assign(Array.from({ length: i1 - i0 + 1 - 2 * e }, (_, i) => i0 + e + i).sort((i, j) => Math.abs(i - mid) - Math.abs(j - mid)).map(i => pts[i]), { strand: pts.slice(Math.max(0, i0 - 12), i1 + 13), held: !!n }));          // (strand: with 5 mm more at each end)
  }
}
// a loop still being made is part of the stretch on its way to the carrier: the yarn over its own needle, half a pitch to either side
function coming(cloth, m, y, on) {
  const { marks, tail } = y.pts; if (!tail) return marks; const out = marks.slice();
  for (const id in on) for (const l of on[id]) { if (l.c !== y.c || marks.some(q => q[0] === l.id)) continue; const x = cloth.place(id, m) * P, over = i => Math.abs(y.pts[i][0] - x) < P / 2; let a = tail[1]; while (a <= tail[2] && !over(a)) a++; let b = a; while (b < tail[2] && over(b + 1)) b++; if (b > a) out.push([l.id, a, b]); }
  return out;
}

// ------------------------------------------------------------------------------------------------
// A FABRIC ON THE MACHINE (Cloth, knitting-machines-yarn.js), drawn: needles, beds, a yarn for each course, the carrier
// ------------------------------------------------------------------------------------------------
// look(loop, m): { c: its colour } (loop: { id: 'course.needle', c: course }; the yarn on its way to the needles has id '');
export class ClothDrawing {
  constructor(scene, cloth, { look, backBed = true, sides = 10, supply = 9, len } = {}) {
    Object.assign(this, { scene, cloth, look, supply, sides }); const { n, back } = cloth; this.byId = new Map(); this.tubes = new Map();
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
    const { cloth, look } = this, needles = cloth.needles(m), yarns = cloth.yarns(m), rk = cloth.rack(m), e = cloth.eye(m) || (cloth.edged ? cloth.parked(m) : null), old = m.p.yarn ? cloth.courses - 1 : 1e3, gone = 1 - clamp(m.s / m.p.span);
    for (const q of needles) this.byId.get(q.id).set(q); this.back && this.back.move(rk * P);
    // (the oldest row that is drawn goes out while the next one is made)
    const loops = new Map(), live = new Set(), on = cloth.loops(m), over = new Map(); for (const q of needles) for (const l of on[q.id] || []) if (!l.from || !over.has(l.id)) over.set(l.id, q);
    for (const y of yarns) { const t = this.tube('c' + (y.c % 40 + 40) % 40), from = [], pts = smooth(y.pts, 0.42, from), col = this.dye(y, from, m), f = y.age >= old ? gone : 1; live.add(t); heads(coming(cloth, m, y, on), from, pts, loops, over); t.set(pts, i => f < 1 ? col[i].map(v => v * f) : col[i]); y.drawn = pts; }
    for (const t of this.tubes.values()) if (!live.has(t)) t.hide();
    // (a carrier that feeds two yarns: both run through its one eyelet, the second a little behind and above the first)
    const e2 = e && m.p.yarn && m.p.plus ? cloth.eye(m, { d: m.d, ...m.p.plus[0] }) : null;
    this.carrier.visible = !!e; this.carrier.userData.by = m.p.by; if (e) { this.carrier.position.set(...(e2 ? e.map((v, k) => (v + e2[k]) / 2) : e)); this.feed.set(Array.from({ length: 13 }, (_, i) => [e[0], e[1] + this.supply * i / 12, e[2]]), rgb(look({ id: '', c: m.p.c0 + 1 }, m).c)); } else this.feed.hide();
    if (e2 && !this.feed2) this.feed2 = new Tube(this.scene, 'yarn from the carrier, the second', { sides: this.sides });
    if (this.feed2) { if (e2) this.feed2.set(Array.from({ length: 13 }, (_, i) => [e2[0], e2[1] + this.supply * i / 12, e2[2]]), rgb(look({ id: '', c: m.p.c0 + 1 + PLY }, m).c)); else this.feed2.hide(); }
    // (the other carriers, where they wait)
    { const W = cloth.waiting ? cloth.waiting(m) : [], on = new Set(); this.others ||= new Map(); for (const q of W) { let o = this.others.get(q.by); if (!o) this.others.set(q.by, o = { carrier: makeCarrier(this.scene), feed: new Tube(this.scene, 'yarn from the waiting carrier ' + q.by, { sides: this.sides }) }); on.add(q.by); o.carrier.userData.by = q.by; o.carrier.visible = true; o.carrier.position.set(...q.at); o.feed.set(Array.from({ length: 13 }, (_, i) => [q.at[0], q.at[1] + this.supply * i / 12, q.at[2]]), rgb(look({ id: '', c: q.c, by: q.by }, m).c)); }
      for (const [by, o] of this.others) if (!on.has(by)) { o.carrier.visible = false; o.feed.hide(); } }
    return { needles, yarns, eye: e, loops };          // (loops: each loop's yarn, from the place where it hangs outwards)
  }
}

// ------------------------------------------------------------------------------------------------
// A CIRCULAR MACHINE (Ring, knitting-machines-yarn.js). near: a scene with the needles at one feeder, true to the last loop;
// far: one with the whole machine, simplified (no single loops: the tube is a surface, striped as the feeders make it)
// ------------------------------------------------------------------------------------------------
export class RingDrawing {
  // look: as for a cloth; colours: each feeder's; mark: the needle to follow (its index, 0 for needle 1); len: how much of the cylinder
  constructor(near, far, ring, { look, colours, mark = 0, len = 26, supply = 9, sides = 10 }) {
    Object.assign(this, { scene: near, far, ring, look, colours, mark, supply, sides }); this.dye = ClothDrawing.prototype.dye; this.tubes = new Map(); const slots = ring.slots, m = new THREE.MeshStandardMaterial({ color: PAL.bed, metalness: 0.3, roughness: 0.62 });
    this.needles = slots.map(() => makeNeedle(near, 'F')); this.steel = parts().steel; this.bright = this.steel.clone(); this.bright.color.set('#ffffff'); this.bright.emissive.set('#6d7272'); this.cylinder = named('cylinder', new THREE.Group()); near.add(this.cylinder); const { wall, base } = section(len), r = ring.radius, bend = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / r, q = r + p.getZ(i); p.setX(i, q * Math.sin(a)); p.setZ(i, q * Math.cos(a) - r); } g.computeBoundingSphere(); return g; }, a = bend(prism(wall, SLOT / 2, P - SLOT)), b = bend(prism(base, 0, P));
    this.walls = slots.map(() => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.add(named('trick wall', new THREE.Mesh(a, m)), named('trick floor', new THREE.Mesh(b, m))); this.cylinder.add(g); return g; });
    this.carrier = makeCarrier(near); this.carrier.name = 'feeder'; this.carrier.position.set(...ring.bent(ring.eye())); this.carrier.rotation.x = Math.PI / 4; this.feed = new Tube(near, 'yarn from the feeder', { sides }); this.whole();
  }
  tube(name) { let t = this.tubes.get(name); if (!t) this.tubes.set(name, t = new Tube(this.scene, name, { sides: this.sides })); return t; }
  draw(m) {
    const { ring, look } = this, r = ring.radius, needles = ring.needles(m), yarns = ring.yarns(m), h = ring.n / 2 * P, live = new Set();
    needles.forEach((q, i) => { const n = this.needles[i], w = this.walls[i]; n.ring(r, q); n.body.material = q.k === this.mark ? this.bright : this.steel; n.g.visible = Math.abs(q.x) < h + 1; upright(w.matrix, q.x / r, r, 0); w.matrixWorldNeedsUpdate = true; w.visible = q.x > -h - P && q.x < h; });
    for (const y of yarns) { const t = this.tube('yarn ' + 'ABCD'[((y.c % 4) + 4) % 4]), from = [], flat = smooth(y.pts, 0.42, from), col = this.dye(y, from, m); live.add(t); const q = flat.map(p => ring.bent(p)); t.set(q, i => col[i]); y.drawn = q; }
    for (const t of this.tubes.values()) if (!live.has(t)) t.hide();
    const e = ring.eye(m), c = rgb(look({ id: '', c: m.p.c0 + 1 }, m).c), pts = []; for (let i = 0; i <= 12; i++) pts.push(ring.bent([e[0], e[1] + this.supply * i / 12, e[2]])); this.feed.set(pts, c);
    this.turn(m); return { needles, yarns, eye: e };
  }
  // the whole machine, with what does not move
  whole() {
    const { far, ring, colours } = this, r = ring.radius, F = ring.feeders, step = 2 * Math.PI / F, add = (name, g, mat) => { const o = named(name, new THREE.Mesh(g, mat)); o.userData.chrome = true; far.add(o); return o; }, mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.6, ...o }), bed = mat(PAL.bed), cam = mat('#5a6568'), steel = mat(PAL.steel, { metalness: 0.4, roughness: 0.4 });
    // a block that follows the ring: from radius r0 to r1, u0 to u1 high, between the angles a0 and a1
    const arc = (r0, r1, u0, u1, a0, a1, seg = 16) => { const X = [], put = (...q) => q.forEach(p => X.push(...p)), at = (a, r, u) => [r * Math.sin(a), u, r * Math.cos(a)], quad = (a, b, c, d) => put(a, b, c, a, c, d); for (let i = 0; i < seg; i++) { const a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg; quad(at(a, r1, u0), at(b, r1, u0), at(b, r1, u1), at(a, r1, u1)); quad(at(b, r0, u0), at(a, r0, u0), at(a, r0, u1), at(b, r0, u1)); quad(at(a, r1, u1), at(b, r1, u1), at(b, r0, u1), at(a, r0, u1)); quad(at(a, r0, u0), at(b, r0, u0), at(b, r1, u0), at(a, r1, u0)); } if (a1 - a0 < 6.2) { quad(at(a0, r0, u0), at(a0, r1, u0), at(a0, r1, u1), at(a0, r0, u1)); quad(at(a1, r1, u0), at(a1, r0, u0), at(a1, r0, u1), at(a1, r1, u1)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(X), 3)); g.computeVertexNormals(); return g; };
    add('cylinder', arc(r - 5, r - 1, -34, -0.8, 0, 2 * Math.PI, 96), bed); this.posts = [];
    for (let i = 0; i < F; i++) {
      const a = (i - ring.feeder) * step, c = colours[i], post = arc(r + 9, r + 12, -30, 24, a - 0.022, a + 0.022, 1); add('cams', arc(r + 3, r + 9, -30, -10, a - 5 * P / r, a + 5 * P / r), cam); add('post', post, cam); add('arm', arc(r + 3.6, r + 12, 11, 13.4, a - 0.022, a + 0.022, 1), cam);
      const eye = named('feeder', new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.45, 8, 20), steel)); eye.userData.chrome = true; eye.position.set((r + 3) * Math.sin(a), 9.4, (r + 3) * Math.cos(a)); eye.rotation.x = Math.PI / 2; far.add(eye);
      const t = new Tube(far, 'yarn', { r: 0.7, sides: 6 }), k = rgb(c), last = a + 0.9 * P / r; t.mesh.userData.chrome = true; t.set([[r + 11, 52, a], [r + 3, 9.4, a], [r + 1.4, lift(0.9) + 1, last]].map(([q, u, b]) => [q * Math.sin(b), u, q * Math.cos(b)]).flatMap((p, j, l) => j < 2 ? Array.from({ length: 6 }, (_, e) => mix(p, l[j + 1], e / 6)) : [p]), j => j < 4 ? mix([0, 0, 0], k, j / 4) : k); this.posts.push(V((r + 10.5) * Math.sin(a), 24, (r + 10.5) * Math.cos(a)));
    }
    // the tube: each feeder's row a stripe, lying where the take-down has it when the needles are so far past the feeder
    const rows = 40, cells = 2 * ring.N, X = [], Q = [], C = [], ix = [], put = (a, s, c) => { const [n, u, dn, du] = this.hang(s); X.push((r + n) * Math.sin(a), u, (r + n) * Math.cos(a)); Q.push(-du * Math.sin(a), dn, -du * Math.cos(a)); C.push(...c); return X.length / 3 - 1; };
    for (let i = 0; i < cells; i++) { const q = i / 2, j = Math.floor(q / ring.every), x0 = q - j * ring.every, a0 = q * P / r, a1 = (q + 0.5) * P / r, s0 = drop(x0), s1 = drop(x0 + 0.5); for (let k = 0; k < rows; k++) { const top = s => Math.max(0, HC * (k - 1) + s), low = s => HC * k + s; if (low(Math.max(s0, s1)) < 0.05) continue; const f = clamp((rows - 1 - k) / 9), c = rgb(colours[(((ring.feeder + j - k) % F) + F) % F]).map(v => v * f), e = [put(a0, top(s0), c), put(a1, top(s1), c), put(a1, low(s1), c), put(a0, low(s0), c)]; ix.push(e[0], e[2], e[1], e[0], e[3], e[2]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(X), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(Q), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(C), 3)); g.setIndex(ix); add('tube of fabric', g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
    // the piece the other view shows, framed; the way the cylinder turns
    const line = (pts, c, w = 0.45) => { const t = new Tube(far, 'mark', { r: w, sides: 6 }); t.mesh.userData.chrome = true; t.set(pts, rgb(c)); return t; }, ink = '#8f9b9e', e = ring.n / 2 * P / r, R1 = r + 13.5, run = (a0, a1, u, q = R1) => Array.from({ length: 25 }, (_, i) => { const a = a0 + (a1 - a0) * i / 24; return [q * Math.sin(a), u, q * Math.cos(a)]; });
    line(run(-e, e, 20), ink); line(run(-e, e, -33), ink); for (const a of [-e, e]) line([[R1 * Math.sin(a), 20, R1 * Math.cos(a)], [R1 * Math.sin(a), -33, R1 * Math.cos(a)]], ink); const tip = 0.98; line(run(0.46, tip, -22, r + 6), '#e9ece9', 1.1); const head = add('arrow', new THREE.ConeGeometry(4, 10, 14), mat('#e9ece9', { emissive: '#555b5b' })); head.position.set((r + 6) * Math.sin(tip + 0.04), -22, (r + 6) * Math.cos(tip + 0.04)); head.rotation.set(0, 0, -Math.PI / 2); head.rotation.order = 'YXZ'; head.rotation.y = tip;
    // what moves: the needles, as plain bars with a nub for the hook, and the followed one with its column of the fabric
    this.bars = add('needles', new THREE.BufferGeometry(), steel); this.one = add('needle followed', new THREE.BufferGeometry(), mat('#ffffff', { emissive: '#777c7c' })); this.wale = line([[0, 0, 0], [0, 1, 0]], '#ffffff', 0.9);
  }
  // the fabric's way down from the needles: s mm along it -> n (outward), u (up) and its direction: in and down over the
  // edge, then round into a tube
  hang(s) { const A = 14, B = 30, a = Math.min(s, A), f = clamp((s - A) / B, 0, Math.PI / 4), b = Math.PI / 4 - f, v = Math.max(0, s - A - B * Math.PI / 4); return [-1.9 - a * S45 - B * (Math.cos(b) - S45), -1.2 - a * S45 - B * (S45 - Math.sin(b)) - v, -Math.sin(b), -Math.cos(b)]; }
  turn(m) {
    const { ring, mark } = this, r = ring.radius, bar = (X, a, u) => { const c = Math.cos(a), s = Math.sin(a), box = (n0, n1, u0, u1, w) => { const p = (x, n, y) => [(r + n) * s + x * c, y, (r + n) * c - x * s], q = [p(-w, n0, u0), p(w, n0, u0), p(w, n1, u0), p(-w, n1, u0), p(-w, n0, u1), p(w, n0, u1), p(w, n1, u1), p(-w, n1, u1)]; for (const f of [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4]]) for (const i of [0, 1, 2, 0, 2, 3]) X.push(...q[f[i]]); }; box(-1.2, 0.9, u - 31, u + 2.4, 0.6); box(0.9, 2.4, u + 1.2, u + 2.4, 0.6); };
    const X = [], Y = [], F = ring.every; let a1 = 0; for (let k = 0; k < ring.N; k++) { const q = m.t - ring.lead + k, x = ((q + F / 2) % F + F) % F - F / 2, a = q * P / r; bar(k === mark ? Y : X, a, lift(x)); if (k === mark) a1 = a; }
    const put = (o, X) => { const n = X.length / 3; let g = o.geometry; if (!g.attributes.position || g.attributes.position.count !== n) { g = o.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); o.frustumCulled = false; } g.attributes.position.array.set(X); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }; put(this.bars, X); put(this.one, Y);
    this.wale.set(Array.from({ length: 42 }, (_, i) => { const [n, u] = this.hang(i * 3.4); return [(r + n) * Math.sin(a1), u, (r + n) * Math.cos(a1)]; }), i => { const f = clamp((42 - i) / 12); return [f, f, f]; }); this.at = V((r + 2) * Math.sin(a1), 6, (r + 2) * Math.cos(a1));
  }
}

// ------------------------------------------------------------------------------------------------
// WARP KNITTING (WarpKnit, knitting-machines-warp.js): the needles, a guide for every yarn, and the yarns
// ------------------------------------------------------------------------------------------------
export class WarpDrawing {
  // colours: yarn j has colour j, over and over; rod: how much of each guide is drawn above its ring
  constructor(scene, knit, { colours, sides = 10, rod = 4.2 }) {
    Object.assign(this, { scene, knit, colours }); this.needles = Array.from({ length: knit.n }, () => makeNeedle(scene, 'F')); for (const q of this.needles) q.plain(); this.byId = new Map(this.needles.map((q, k) => ['F' + k, q])); this.tubes = new Map(); this.sides = sides;
    const ring = new THREE.TorusGeometry(GUIDE.r, GUIDE.w, 8, 24), bar = new THREE.CylinderGeometry(GUIDE.rod, GUIDE.rod, rod, 10); bar.translate(0, GUIDE.r + rod / 2, 0);
    this.guides = Array.from({ length: knit.n + 1 }, () => { const m = new THREE.MeshStandardMaterial({ color: PAL.carrier, metalness: 0.5, roughness: 0.38 }), g = named('guide', new THREE.Group()); g.matrixAutoUpdate = false; g.add(named('guide eyelet', new THREE.Mesh(ring, m)), named('guide rod', new THREE.Mesh(bar, m))); scene.add(g); return g; });
  }
  tube(j) { let t = this.tubes.get(j); if (!t) this.tubes.set(j, t = new Tube(this.scene, 'yarn ' + (j + 2), { sides: this.sides })); return t; }
  colour(j) { const n = this.colours.length; return this.colours[((j % n) + n) % n]; }
  draw(m) {
    const { knit } = this, needles = knit.needles(m), guides = knit.guides(m), yarns = knit.yarns(m), live = new Set(), gone = 1 - clamp(m.s);
    needles.forEach((q, k) => this.needles[k].set(q));
    guides.forEach((g, i) => { const o = this.guides[i]; o.matrix.copy(BASIS.F).setPosition(V(...at3('F', g.x, g.u, g.n))); o.matrixWorldNeedsUpdate = true; });
    for (const y of yarns) {
      const from = [], pts = smooth(y.pts, 0.42, from), c = rgb(this.colour(y.j)), n = pts.length, end = y.pts.marks[0][2], top = y.pts.length - 6;
      // (the oldest row goes out as the new one is made; above its guide the yarn fades into the dark)
      const t = this.tube(y.j); live.add(t); y.drawn = pts; t.set(pts, i => { const f = (from[i] < end ? gone : 1) * (from[i] > top ? clamp((n - 1 - i) / 8) : 1); return f < 1 ? c.map(v => v * f) : c; });
    }
    for (const t of this.tubes.values()) if (!live.has(t)) t.hide();
    return { needles, yarns, guides };
  }
}

// ------------------------------------------------------------------------------------------------
// TWO KINDS OF NEEDLE, their hook ends laid down side by side, hooks to the right: one shuts its hook with a latch, the other
// with a slider (simplified: a blade on each side of the stem, each ending in a tongue in front of a step, joined at a butt of
// their own). m: { shut: 0 open to 1 shut, loops: 0 to 1, how far the loops have come into view }
// ------------------------------------------------------------------------------------------------
export class CompoundDrawing {
  constructor(scene, { latch = 4.7, slide = -3.9, back = -5.6 } = {}) {
    Object.assign(this, { scene, y: { latch, slide }, back }); const K = parts(), lie = (g, y) => { g.matrixAutoUpdate = false; g.matrix.makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)).setPosition(0, y, 0); g.matrixWorldNeedsUpdate = true; };
    this.latch = makeNeedle(scene, 'F'); this.latch.plain(); this.latch.set({ x: 0, u: 0, th: N.OPEN }); lie(this.latch.g, latch); this.latch.g.name = 'latch needle';
    const g = named('compound needle', new THREE.Group()), m = K.latch, S = this.slider = named('slider', new THREE.Group()); lie(g, slide); g.add(named('stem and hook', new THREE.Mesh(K.body, K.steel)), S); scene.add(g);
    const q = new THREE.Shape(); q.moveTo(-20, -0.55); q.lineTo(-1.5, -0.55); q.quadraticCurveTo(-0.6, 0.3, -0.75, 1.3); q.quadraticCurveTo(-0.85, 1.62, -1.3, 1.62); q.lineTo(-4.4, 1.62); q.lineTo(-4.55, 2.35); q.lineTo(-5.6, 2.35); q.lineTo(-7.4, 0.7); q.lineTo(-20, 0.7); q.closePath();
    const blade = new THREE.ExtrudeGeometry(q, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 1, curveSegments: 10 }); blade.translate(0, 0, -0.07); blade.applyMatrix4(PERMUTE);
    for (const s of [-1, 1]) { const b = named('slider blade', new THREE.Mesh(blade, m)); b.position.x = s * (N.T / 2 + 0.14); S.add(b); }
    const butt = named('slider butt', new THREE.Mesh(new THREE.BoxGeometry(N.T + 0.48, 2.2, 2.3), m)); butt.position.set(0, -16.6, 1.75); S.add(butt); this.tubes = ['A', 'A', 'B'].map((l, i) => new Tube(scene, `loop ${l}${i ? '' : ' of the latch needle'}`));
  }
  // a loop hung over something: its head at (along, up), half as wide as w, its legs down either side
  loop(y, a, b, w) { const p = [], down = 3.1, n = 6; for (let i = 0; i < n; i++) p.push([a, y + b - w - down * (1 - i / n), w]); for (let i = 0; i <= 20; i++) { const t = i / 20 * Math.PI; p.push([a, y + b - w + w * Math.sin(t), w * Math.cos(t)]); } for (let i = 1; i <= n; i++) p.push([a, y + b - w - down * i / n, -w]); return p; }
  draw({ shut, loops }) {
    const { y, tubes } = this, slide = this.back * (1 - shut); this.latch.g.children[2].rotation.x = latchAngle(shut); this.slider.position.y = slide; const at = {};
    const put = (t, col, y, a, b, w) => { const p = smooth(this.loop(y, a, b, w), 0.42), low = p[0][1], c = rgb(col); t.set(p, i => { const f = loops * clamp((p[i][1] - low) / 2.2); return [c[0] * f, c[1] * f, c[2] * f]; }); return [a, y + b, 0]; };
    if (loops > 0.01) { at.latch = put(tubes[0], PAL.b, y.latch, 0.1, 0.62, 1.75); at.A = put(tubes[1], PAL.b, y.slide, slide - 2.7, 2.27, 1.75); at.B = put(tubes[2], PAL.a, y.slide, 0.1, 0.62, 1.75); } else tubes.forEach(t => t.hide()); return { slide, at };
  }
}

// ------------------------------------------------------------------------------------------------
// THE WHOLE FLAT MACHINE (Sweater, knitting-machines-sweater.js), simplified: the needles as bars, each loop a collar on its
// needle, the carriage an open frame, the carriers on their rails, and the tubes of fabric as surfaces hanging from the
// needles that hold them. The gap is drawn wider than it is, so that a tube shows its two layers. No single yarn is drawn
// ------------------------------------------------------------------------------------------------
const WIDE = 8, T8 = 8 * D2R, FLAT = { F: { y: 0, z: WIDE, u: [S45, -S45], n: [S45, S45], len: 30 }, B: { y: 0, z: -WIDE, u: [S45, S45], n: [S45, -S45], len: 30 }, U: { y: 13, z: -WIDE - 3, u: [Math.sin(T8), Math.cos(T8)], n: [Math.cos(T8), -Math.sin(T8)], len: 30 }, O: { y: 13, z: WIDE + 3, u: [Math.sin(T8), -Math.cos(T8)], n: [Math.cos(T8), Math.sin(T8)], len: 8 } };
const inBed = (bed, x, u, n) => { const b = FLAT[bed]; return [x, b.y + u * b.u[0] + n * b.n[0], b.z + u * b.u[1] + n * b.n[1]]; };
export class MachineDrawing {
  // sweater: the program; needles: how many the machine has; hue: the colour of each tube's yarn
  constructor(scene, sweater, { needles, hue }) {
    Object.assign(this, { scene, sweater, needles, hue }); const S = sweater, beds = S.four ? 'FBUO' : 'FB', W = (needles + 2) * P, steel = '#9aa5a8', add = (name, parent, X, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(X), 3)); g.computeVertexNormals(); const o = named(name, new THREE.Mesh(g, mat)); o.userData.chrome = true; parent.add(o); return o; }, mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.6, ...o });
    this.X = k => (k - (needles - 1) / 2) * P; this.bed = {}; for (const b of beds) { const g = named(BEDS[b].name, new THREE.Group()), X = []; this.block(X, [-W / 2, W / 2], [-FLAT[b].len, -1], [-3.4, -1.6], (x, u, n) => inBed(b, x, u, n)); add('bed', g, X, mat(PAL.bed)); scene.add(g); this.bed[b] = g; }
    // rails, carriage and carriers
    const box = (x, y, z) => { const X = []; this.block(X, x, y, z, (a, b, c) => [a, b, c]); return X; }, ry = this.ry = 34; this.rails = [-5, 0, 5]; for (const z of this.rails) add('rail', scene, box([-W / 2 - 4, W / 2 + 4], [ry, ry + 1.6], [z - 0.8, z + 0.8]), mat('#5a6568'));
    this.carriage = new THREE.Group(); scene.add(this.carriage); const w = 5.5 * P, d = 33, y0 = 24, y1 = 43, e = 0.7, bar = (x, y, z) => add('carriage', this.carriage, box(x, y, z), mat('#aab4b6')); for (const x of [-w, w]) { for (const z of [-d, d]) bar([x - e, x + e], [z > 0 ? -14 : y0, y1], [z - e, z + e]); bar([x - e, x + e], [y1 - e, y1 + e], [-d, d]); } for (const z of [-d, d]) { bar([-w, w], [y1 - e, y1 + e], [z - e, z + e]); }
    this.car = {}; for (const c of [1, 2, 3]) { const g = named('carrier', new THREE.Group()), z = this.rails[c - 1], m = mat(hue[{ 1: 'b', 2: 'a', 3: 'c' }[c]], { metalness: 0.1 }); add('carrier', g, box([-3, 3], [ry - 1.5, ry + 3], [z - 1.8, z + 1.8]), m); add('carrier', g, box([-0.8, 0.8], [20, ry - 1.5], [z * 0.45 - 0.8, z * 0.45 + 0.8]), m); scene.add(g); this.car[c] = g; }
    const dyed = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.7 }), moving = (name, m) => { const o = named(name, new THREE.Mesh(new THREE.BufferGeometry(), m)); o.userData.chrome = true; o.frustumCulled = false; scene.add(o); return o; };
    this.bars = moving('needles and loops', dyed); this.cloth = moving('fabric', new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.9, side: THREE.DoubleSide })); this.steel = rgb(steel); this.lit = rgb('#ffffff'); this.lab = {};
  }
  // a block between two values of each of its three directions; put: where a point of it is in the scene
  block(X, a, b, c, put, C, col) { const q = []; for (const k of c) for (const j of b) for (const i of a) q.push(put(i, j, k)); const o = (p, r) => p.map((v, i) => v - r[i]), u = o(q[1], q[0]), v = o(q[2], q[0]), w = o(q[4], q[0]), det = u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]); for (const f of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) { const r = det > 0 ? f : f.slice().reverse(); for (const i of [0, 1, 2, 0, 2, 3]) { X.push(...q[r[i]]); C && C.push(...col); } } }
  fill(o, X, C) { const n = X.length / 3; let g = o.geometry; if (!g.attributes.position || g.attributes.position.count < n) { g.dispose(); g = o.geometry = new THREE.BufferGeometry(); for (const k of ['position', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(Math.ceil(n * 1.2 / 3) * 9), 3)); } g.attributes.position.array.set(X); g.attributes.color.array.set(C); g.setDrawRange(0, n); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals(); }
  draw(m) {
    const { sweater: S, X, hue } = this, V3 = [], C = [], x = id => X(S.place(id, m)), reach = { knit: { F: 12, B: 12, U: 9, O: 9 }, give: { F: 20, B: 20, U: 16, O: 16 }, take: { F: 6, B: 6, U: 4, O: 4 } }, out = {}; for (const b in this.bed) this.bed[b].position.x = b === 'B' || b === 'U' ? m.rack * P : 0;
    for (const id in m.busy) out[id] = m.busy[id] * reach.knit[id[0]]; for (const g of m.going) { out[g.from] = m.busy[g.from] * reach.give[g.from[0]]; out[g.to] = m.busy[g.to] * reach.take[g.to[0]]; }
    const loop = (at, l) => { const c = rgb(hue[l.part]); this.block(V3, [-1.7, 1.7], [-1.5, 1.5], [-1.5, 1.5], (a, b, c) => [at[0] + a, at[1] + b, at[2] + c], C, S.follows(l, m) ? this.lit : c); }, hook = id => inBed(id[0], x(id), (out[id] || 0) - 2.5, 0);
    for (const b in this.bed) for (let k = 0; k < this.needles; k++) { const id = b + k, u = out[id] || 0, c = u > 0.3 ? this.lit : this.steel; this.block(V3, [x(id) - 0.65, x(id) + 0.65], [u - Math.min(26, FLAT[b].len - 1), u], [-1.6, -0.3], (a, p, n) => inBed(b, a, p, n), C, c); (m.on[id] || []).forEach((l, j, a) => { const h = hook(id), d = inBed(b, x(id), (out[id] || 0) - 2.5 - (a.length - 1 - j) * 3.4, 0); loop(a.length > 1 ? d : h, l); }); }
    for (const g of m.going) { const a = hook(g.from), b = hook(g.to), f = g.u * g.u * (3 - 2 * g.u); g.loops.forEach(l => loop(mix(a, b, f), l)); } this.fill(this.bars, V3, C); this.carriage.visible = m.p.kind === 'stroke'; if (m.X !== null) this.carriage.position.x = X(m.X); for (const c in this.car) this.car[c].position.x = X(m.at[c]);
    // the fabric: for each tube and layer the top and the bottom of every column
    const F = [], K = [], g = m.grown, H = 2.3, ARM = 30, NECK = 16, all = 39, { pitch } = S, col = (c, f) => c.map(v => v * f), xs = (part, l) => { const q = []; for (const id in m.on) for (const o of m.on[id]) if (o.part === part && o.layer === l) q.push(S.place(id, m)); for (const w of m.going) for (const o of w.loops) if (o.part === part && o.layer === l) q.push(S.place(w.from, m) + (S.place(w.to, m) - S.place(w.from, m)) * w.u); return q.sort((a, b) => a - b); };
    const sheet = (part, layer) => {
      const s = layer ? -1 : 1, n = (part === 'a' ? 16 : 8) / pitch, top = [], low = [], neck = clamp(g.neck) * NECK, arm = clamp(g.join) * ARM, len = Math.min(g[part], all) * H; if (len <= 0) return null;
      if (part === 'a') { const gone = Math.floor(g.neck * 4 / pitch + 1e-6); for (let i = 0; i < n; i++) { const e = Math.min(i, n - 1 - i), h = e < gone ? -(gone - e - 0.5) * NECK * pitch / 4 : 0, q = X(12 + layer * (pitch - 1) + i * pitch); top.push([q, h, h === 0]); low.push([q, -len - arm - neck]); } }
      else { const at = xs(part, layer), r = at.length, side = part === 'b' ? -1 : 1, body = X(side < 0 ? 12 : 27) + side * P / 2, T = []; for (let j = 0; j < n; j++) T.push(j < r ? [X(side < 0 ? at[j] : at[r - 1 - j]), 0, true] : [body, -neck - (j - r + 0.5) / n * ARM, false]); const a = (n - r) / n * 34 * D2R, D = [side * Math.sin(a), -Math.cos(a)], E = [-side * Math.cos(a), -Math.sin(a)], M = T.reduce((q, p) => [q[0] + p[0] / n, q[1] + p[1] / n], [0, 0]), B = T.map((_, j) => { const w = (j - (n - 1) / 2) * P * pitch; return [M[0] + D[0] * len + E[0] * w, M[1] + D[1] * len + E[1] * w]; }); if (side < 0) { top.push(...T); low.push(...B); } else { top.push(...T.reverse()); low.push(...B.reverse()); } }
      const edge = l => Array.from({ length: n + 1 }, (_, j) => { const a = l[Math.max(0, j - 1)], b = l[Math.min(n - 1, j)]; if (j > 0 && j < n) return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] && b[2]]; const o = j ? l[n - 2] : l[1], q = j ? l[n - 1] : l[0]; return [q[0] + clamp((q[0] - o[0]) / 2, -P, P), q[1] + clamp((q[1] - o[1]) / 2, -3, 3), q[2]]; }), A = edge(top), Z = edge(low), rib = clamp(8 * H / len), cols = [];
      // a column's edge, from the needle over the bed's own edge into the gap and down; where the rib starts
      for (let j = 0; j <= n; j++) { const [ax, ay, on] = A[j], [zx, zy] = Z[j], l = Math.hypot(zx - ax, zy - ay), bend = Math.min(0.9, 9 / l), p = f => [ax + (zx - ax) * f, ay + (zy - ay) * f]; cols.push([[...p(0), s * (on ? WIDE - 1 : 4)], [...p(bend), s * 4], [...p(Math.max(bend, 1 - rib)), s * 4], [...p(1), s * 4]]); }
      const quad = (a, b, c, d, k) => { for (const q of [a, b, c, a, c, d]) { F.push(...q); K.push(...k); } }, c = rgb(hue[part]); for (let j = 0; j < n; j++) for (let r = 0; r < 3; r++) quad(cols[j][r], cols[j + 1][r], cols[j + 1][r + 1], cols[j][r + 1], col(c, r === 2 ? (j % 2 ? 0.95 : 0.42) : j % 2 ? 0.8 : 0.62)); return cols;
    };
    for (const p of ['b', 'c', 'a']) { const a = sheet(p, 0), b = sheet(p, 1); if (!a || !b) { this.lab[p] = null; continue; } const c = col(rgb(hue[p]), 0.7); for (const j of [0, a.length - 1]) for (let r = 0; r < 3; r++) { const q = [a[j][r], b[j][r], b[j][r + 1], a[j][r + 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { F.push(...q[i]); K.push(...c); } } const h = a[a.length >> 1]; this.lab[p] = V(...mix(h[1], h[3], 0.55)); } this.cloth.visible = F.length > 0; if (F.length) this.fill(this.cloth, F, K);
  }
}
