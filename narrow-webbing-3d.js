// narrow-webbing-3d.js — the 3D views of Field Notes No. 11, "Pick by Pick" (/narrow-webbing.html).
// Loaded on demand by narrow-webbing.js, only when the browser has WebGL; without it every figure
// keeps its 2D drawing and nothing is logged. three.js comes from the repo's vendored copy through
// the page's import map, as on the knitting page.
//
// ONE MODEL. Nothing here keeps its own idea of the weaving. The loom view is drawn from the very
// state the 2D drawings use: cycleState() in narrow-webbing-engine.js, handed over by Animation 1's
// player on every frame (scrubber, stage buttons, Play, the speed and step buttons all reach it). The
// band view is drawn from Animation 4's own state (single / double weft, density, insertions laid,
// the loop).
// COORDINATES: X = the engine's top-view x / 10 (across the tape), Z = the engine's top-view y / 10
// (back of the machine at Z = 0, take-off toward +Z), Y = up out of the cloth (the side slice's
// vertical).
//
// NO YARN PASSES THROUGH ANOTHER. Every yarn is a tube round a centreline, and the centrelines are
// built to keep their tubes apart:
//  · a warp end is a curve y(z) in its own plane x = X(i): a base (back of the machine, its heald,
//    a plateau over or under each pair of picks, cosine runs between) PUSHED clear of every weft
//    point and of the weft needle near that plane, to the side the weave puts it on. The push is a
//    circle of the summed radii (plus a margin) round each obstacle, so the tubes never overlap.
//  · the weft is ONE continuous yarn, as on the machine: oldest pair, turn, next pair, ..., the
//    hairpin in the shed, the needle's eye, the weft guide. Its two legs lie s apart (> 2 radii).
//  · the knitted chain alternates in height: a loop runs low where the newer loop's head lies over
//    it and high where the older loop's legs pass under, so neighbouring loops never share space.
//  · the weft needle is a thin upright blade with a ring eye at its tip; the legs ride beside it,
//    one each side, and the hairpin passes through the ring. The latch needle hooks from below: the
//    new loop dips under the blade while the blade is still over it.
// clearance() measures all of it on the drawn centrelines (yarn-yarn, and yarn against the weft
// needle) and the page gate holds it at every state of the cycle.
//
// COLOUR (the page's key, DESIGN.md rule 6): warp petrol; weft 1 plum, solid; weft 2 indigo, drawn
// solid too (in 3D a dashed tube read as stray stripes; its height under the face and its name tell it apart);
// binding warp a lighter petrol, solid. Steel parts are neutral. Every part has a NAME:
// hover (or tap) shows it, a click picks it out and fades the rest, and the readout says what it does.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, lerp, ease, seg } from './knitting-machines.js';
import { DW2_PICK, DW2_ENDS, DW2_KINDS, dw2Over, dw2EndAt } from './narrow-webbing-band.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const K = 0.1;                                   // engine px -> scene units
const tok = (name, fb) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fb; };
const sstep = t => { t = clamp(t); return t * t * (3 - 2 * t); };

export function webglOK() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return true;
  } catch (e) { return false; }
}

let PAL = null;
const pal = () => (PAL ??= {
  warp: tok('--petrol-bright', '#2fa3a3'), w1: tok('--color-plum', '#a98cc8'), w2: tok('--color-indigo', '#7880d8'),
  mint: tok('--color-mint', '#b3dbb4'), ground: tok('--black', '#060707'), ink: tok('--ink', '#e8e8e6'),
  steel: '#c9cfd1', steelDark: '#7f8a8d', frame: '#4a5356', rail: '#5c6669',
});
// materials are per view: a material is tied to the renderer (WebGL context) that compiled it
const mat = (MATS, key, color, o = {}) => (MATS[key] ??= Object.assign(new THREE.MeshStandardMaterial({ color: new THREE.Color(o.vc ? '#ffffff' : color), vertexColors: !!o.vc, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, emissive: new THREE.Color(color), emissiveIntensity: o.glow ?? 0.14, transparent: o.op != null, opacity: o.op ?? 1 }), { userData: { grp: o.grp || key } }));

// ------------------------------------------------------------------------------------------------
// GEOMETRY HELPERS
// ------------------------------------------------------------------------------------------------
// a centreline as y(z) in one plane: lead-in anchors (linear), then plateaus round groups (cosine runs
// between them), then a cosine run down to `endY` over `zTail` and flat after it.
function profile(lead, groups, PL, zTail, endY = 0) {
  return z => {
    if (!groups.length) {
      for (let k = 0; k + 1 < lead.length; k++) if (z <= lead[k + 1][0]) return lerp(lead[k][1], lead[k + 1][1], clamp((z - lead[k][0]) / ((lead[k + 1][0] - lead[k][0]) || 1)));
      const l = lead[lead.length - 1]; return lerp(l[1], endY, sstep((z - l[0]) / 2));
    }
    const g0 = groups[0], a0 = g0.z - (g0.pl ?? PL);
    if (z < a0) {
      const pts = lead.concat([[a0, g0.v]]);
      for (let k = 0; k + 1 < pts.length; k++) if (z <= pts[k + 1][0]) return lerp(pts[k][1], pts[k + 1][1], clamp((z - pts[k][0]) / ((pts[k + 1][0] - pts[k][0]) || 1)));
    }
    for (let k = 0; k < groups.length; k++) {
      const g = groups[k], pl = g.pl ?? PL;
      if (z <= g.z + pl) return g.v;
      const n = groups[k + 1];
      if (!n) { const t = (z - (g.z + pl)) / zTail; return lerp(g.v, endY, sstep(t)); }
      const b = n.z - (n.pl ?? PL);
      if (z < b) { const t = (z - (g.z + pl)) / Math.max(1e-6, b - (g.z + pl)); return g.v + (n.v - g.v) * (1 - Math.cos(Math.PI * t)) / 2; }
    }
    return endY;
  };
}
// push a value y at z clear of round obstacles {z, y, c, side}: side +1 keeps it above, -1 below
function pushY(y, z, obs) {
  for (const o of obs) {
    const dz = z - o.z; if (dz <= -o.c || dz >= o.c) continue;
    const h = Math.sqrt(o.c * o.c - dz * dz);
    if (o.side > 0) { if (y < o.y + h) y = o.y + h; } else if (y > o.y - h) y = o.y - h;
  }
  return y;
}
// a curve along x: z and y as functions of x, sampled from a to b
function alongX(a, b, zf, yf, step = 0.15) {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / step)), out = [];
  for (let k = 0; k <= n; k++) { const x = lerp(a, b, k / n); out.push(V(x, yf(x), zf(x))); }
  return out;
}
function bezier(p0, p1, p2, p3, n = 18) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push(V(a * p0.x + b * p1.x + c * p2.x + d * p3.x, a * p0.y + b * p1.y + c * p2.y + d * p3.y, a * p0.z + b * p1.z + c * p2.z + d * p3.z));
  }
  return out;
}
function arcLen(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + pts[i].distanceTo(pts[i - 1])); return s; }
function resample(pts, n) {
  const s = arcLen(pts), T = s[s.length - 1] || 1, out = []; let j = 1;
  for (let k = 0; k < n; k++) {
    const d = T * k / (n - 1); while (j < s.length - 1 && s[j] < d) j++;
    const t = clamp((d - s[j - 1]) / Math.max(1e-9, s[j] - s[j - 1])); out.push(pts[j - 1].clone().lerp(pts[j], t));
  }
  return out;
}
const join = (...parts) => { const out = []; for (const p of parts) for (const q of p) if (!out.length || out[out.length - 1].distanceToSquared(q) > 1e-10) out.push(q); return out; };

// ------------------------------------------------------------------------------------------------
// CLEARANCE: the smallest gap between tube surfaces, over every pair of yarns (and each yarn with
// itself, beyond a stretch of its own length), and every yarn against the solids (the weft needle).
// ------------------------------------------------------------------------------------------------
function segDist(p1, q1, p2, q2) {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z, d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  let s, t;
  if (a < 1e-12 && e < 1e-12) { s = t = 0; }
  else if (a < 1e-12) { s = 0; t = clamp(f / e); }
  else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e < 1e-12) { t = 0; s = clamp(-c / a); }
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
      s = den > 1e-12 ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  const x = rx + d1x * s - d2x * t, y = ry + d1y * s - d2y * t, z = rz + d1z * s - d2z * t;
  return { d: Math.sqrt(x * x + y * y + z * z), s, t };
}
export function clearance(yarns, solids = [], selfSkip = 1.3) {
  const C = 0.9, H = new Map(), segs = [];
  for (const y of yarns) {
    const s = arcLen(y.pts);
    for (let i = 0; i + 1 < y.pts.length; i++) segs.push({ y, a: y.pts[i], b: y.pts[i + 1], s0: s[i], s1: s[i + 1] });
  }
  const key = (i, j, k) => `${i},${j},${k}`;
  const cells = g => {
    const r = g.y.r, out = [];
    const x0 = Math.floor((Math.min(g.a.x, g.b.x) - r) / C), x1 = Math.floor((Math.max(g.a.x, g.b.x) + r) / C);
    const y0 = Math.floor((Math.min(g.a.y, g.b.y) - r) / C), y1 = Math.floor((Math.max(g.a.y, g.b.y) + r) / C);
    const z0 = Math.floor((Math.min(g.a.z, g.b.z) - r) / C), z1 = Math.floor((Math.max(g.a.z, g.b.z) + r) / C);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (let k = z0; k <= z1; k++) out.push(key(i, j, k));
    return out;
  };
  segs.forEach((g, n) => { g.cells = cells(g); for (const h of g.cells) { let L = H.get(h); if (!L) H.set(h, L = []); L.push(n); } });
  let min = Infinity, worst = null, checked = 0;
  const stamp = new Int32Array(segs.length).fill(-1);
  segs.forEach((g, n) => {
    for (const h0 of g.cells) {
      const L = H.get(h0);
      for (const m of L) {
        if (m <= n || stamp[m] === n) continue; stamp[m] = n;
        const h = segs[m];
        if (h.y === g.y) { const ds = Math.max(h.s0 - g.s1, g.s0 - h.s1); if (ds < selfSkip) continue; }
        const q = segDist(g.a, g.b, h.a, h.b), gap = q.d - g.y.r - h.y.r; checked++;
        if (gap < min) { min = gap; worst = { a: g.y.name, b: h.y.name, at: g.a.clone().lerp(g.b, q.s).toArray().map(v => +v.toFixed(2)) }; }
      }
    }
  });
  // yarn points against solids (each a signed-distance function of a point)
  for (const S of solids) for (const y of yarns) for (const p of y.pts) {
    const gap = S.dist(p) - y.r; if (gap < min) { min = gap; worst = { a: y.name, b: S.name, at: p.toArray().map(v => +v.toFixed(2)) }; }
  }
  return { min: +min.toFixed(4), worst, checked };
}

// THE LOCK, MEASURED: how many times curve B passes through the opening of loop A. A is closed by
// the straight line along the cloth edge between its two ends, and its opening is the fan of
// triangles from its centroid; every segment of B that crosses that fan is counted. A chain loop
// pulled through the loop before has BOTH legs through it: 2, and loops two apart do not meet (0).
// (The reverse count, the older loop's legs against the newer loop's fan, is reported but not
// judged: on a loop that is not flat, as the face/back loops of mode 2 are, a centroid fan is not
// a fair spanning surface for it.) (A linking number is the wrong
// test here: a loop whose two legs both pass through a ring, closed along the edge, is a clasp,
// and its linking number is 0 whether it is knitted through or not.)
export function threads(A, B) {
  const c = A.reduce((s, p) => ({ x: s.x + p.x / A.length, y: s.y + p.y / A.length, z: s.z + p.z / A.length }), { x: 0, y: 0, z: 0 });
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const crs = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  let n = 0;
  for (let i = 0; i < A.length; i++) {
    const e1 = sub(A[i], c), e2 = sub(A[(i + 1) % A.length], c);
    for (let j = 0; j + 1 < B.length; j++) {
      const d = sub(B[j + 1], B[j]), p = crs(d, e2), det = dot(e1, p); if (Math.abs(det) < 1e-12) continue;
      const t = sub(B[j], c), u = dot(t, p) / det; if (u < 0 || u > 1) continue;
      const q = crs(t, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue;
      const s = dot(e2, q) / det; if (s >= 0 && s < 1) n++;
    }
  }
  return n;
}

// ------------------------------------------------------------------------------------------------
// ONE VIEW: a WebGL canvas, a label layer, orbit (drag), zoom (wheel / pinch), pan (right drag or
// two fingers), named camera stops the camera flies to, Reset, and PICKING: hover names a part,
// a click picks it out (the rest fade) and the readout says what it is and does.
// ------------------------------------------------------------------------------------------------
function makeView(host, o) {
  const canvas = host.querySelector('canvas'), svg = host.querySelector('svg.nw3d__labels');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(new THREE.Color(pal().ground), 1);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(o.fov || 32, 1.6, 0.03, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223030, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-20, 40, 30); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.55); rim.position.set(25, 15, -30); scene.add(rim);
  const controls = new OrbitControls(cam, canvas);
  controls.enableDamping = false; controls.enableZoom = true; controls.enablePan = true; controls.zoomToCursor = true;
  controls.minDistance = o.minDist || 0.6; controls.maxDistance = o.maxDist || 160;
  const v = { host, scene, cam, controls, renderer, frames: 0, flying: null, draw: null, labels: [], sel: null, hover: null, steel: [] };
  // a camera move made here is not the visitor's: it must not clear the stop it is flying to
  let selfMove = false;
  const upd = () => { selfMove = true; controls.update(); selfMove = false; };
  const stopOf = name => { const s = o.stops[name]; return s && s.at ? { ...s, ...s.at() } : s; };   // a stop may follow a moving part
  const setStop = s => { cam.position.copy(V(...s.pos)); controls.target.copy(V(...s.target)); upd(); };
  v.go = (name, instant) => {
    const s = stopOf(name); if (!s) return;
    v.stop = name;
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { setStop(s); v.render(); return; }
    const p0 = cam.position.clone(), t0 = controls.target.clone(), t1 = performance.now();
    cancelAnimationFrame(v.flying);
    const step = now => {
      const k = ease(clamp((now - t1) / 700));
      cam.position.lerpVectors(p0, V(...s.pos), k); controls.target.lerpVectors(t0, V(...s.target), k); upd();
      v.render();
      if (k < 1) v.flying = requestAnimationFrame(step);
    };
    v.flying = requestAnimationFrame(step);
  };
  v.resize = () => {
    const r = host.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const dpr = Math.min(2, devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / r.height; cam.updateProjectionMatrix();
    v.cw = r.width; v.ch = r.height; svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    return true;
  };
  // labels: an SVG layer over the canvas; each label is a dot on the part and its name
  const NS = 'http://www.w3.org/2000/svg', LAB = {};
  v.lab = (id, text, p, dx = 10, dy = -10) => {
    let L = LAB[id];
    if (!L) { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'nw3d__lab'); g.innerHTML = '<line/><circle r="2.4"/><text></text>'; svg.appendChild(g); L = LAB[id] = { g, t: g.querySelector('text'), l: g.querySelector('line'), c: g.querySelector('circle') }; }
    L.used = true;
    if (L.t.textContent !== text) L.t.textContent = text;
    const q = p.clone().project(cam), sx = (q.x + 1) / 2 * v.cw, sy = (1 - q.y) / 2 * v.ch;
    const on = q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && v.showLabels !== false;
    L.g.style.display = on ? '' : 'none'; if (!on) return;
    // keep the whole name on the view: an end-anchored name needs its width to the left of tx
    const tw = L.t.getComputedTextLength ? L.t.getComputedTextLength() : 0;
    const tx = dx < 0 ? clamp(sx + dx, Math.min(4 + tw, v.cw - 4), v.cw - 4) : clamp(sx + dx, 4, Math.max(4, v.cw - 4 - tw)), ty = clamp(sy + dy, 12, v.ch - 4);
    L.c.setAttribute('cx', sx); L.c.setAttribute('cy', sy);
    L.l.setAttribute('x1', sx); L.l.setAttribute('y1', sy); L.l.setAttribute('x2', tx); L.l.setAttribute('y2', ty + (dy < 0 ? 3 : -10));
    L.t.setAttribute('x', tx); L.t.setAttribute('y', ty); L.t.setAttribute('text-anchor', dx < 0 ? 'end' : 'start');
  };
  // picking: every mesh may carry userData { id, name, info }; the steel parts are registered once
  const dimOf = new Map(), hiOf = new Map(), ghostOf = new Map();
  const dim = m => { let d = dimOf.get(m); if (!d) { d = m.clone(); d.transparent = true; d.opacity = 0.13; d.depthWrite = false; d.emissiveIntensity = 0.02; dimOf.set(m, d); } return d; };
  const hi = m => { let d = hiOf.get(m); if (!d) { d = m.clone(); d.emissiveIntensity = 0.6; hiOf.set(m, d); } return d; };
  // GHOST: a whole group of yarns (or the steel) drawn see-through, so what is behind and under it shows
  const ghost = m => { let d = ghostOf.get(m); if (!d) { d = m.clone(); d.transparent = true; d.opacity = 0.16; d.depthWrite = false; d.emissiveIntensity = 0.1; ghostOf.set(m, d); } return d; };
  v.ghost = new Set();
  v.pickables = () => [];
  v.addSteel = (obj, id, name, info) => { obj.traverse(m => { if (m.isMesh) { m.userData = { id, name, info, base: m.material, grp: 'steel' }; v.steel.push(m); } }); };
  const applySel = () => {
    for (const m of v.pickables()) {
      const base = m.userData.base || m.material; m.userData.base = base;
      const grp = m.userData.grp || base.userData.grp;
      m.material = v.sel ? (m.userData.id === v.sel ? hi(base) : dim(base)) : v.ghost.has(grp) ? ghost(base) : base;
    }
  };
  // hover tip and the readout under the view
  const tip = document.createElement('div'); tip.className = 'nw3d__tip'; tip.hidden = true; host.appendChild(tip);
  const wrap = host.closest('.nw3d'), out = document.createElement('p');
  out.className = 'km-readout nw3d__part'; out.setAttribute('aria-live', 'polite');
  const IDLE = '<span class="km-dim">Point at a yarn or a part to name it; click it to pick it out.</span>';
  out.innerHTML = IDLE;
  wrap.querySelector('.nw3d__bar')?.after(out);
  let lastSaid = IDLE;
  const say = (u, gone) => {
    const s = gone ? `<b>${v.selName}</b> <span class="km-dim">is not in this frame; it comes back as the cycle runs. Click empty space to clear.</span>`
      : u ? `<b>${u.name}</b>${u.info ? ` &middot; ${u.info}` : ''} <span class="km-dim">Click it again, or empty space, to clear.</span>` : IDLE;
    if (s !== lastSaid) { out.innerHTML = s; lastSaid = s; }
  };
  v.render = () => {
    if (!v.cw && !v.resize()) return;
    for (const L of Object.values(LAB)) L.used = false;
    v.draw && v.draw(v);
    applySel();
    for (const L of Object.values(LAB)) if (!L.used) L.g.style.display = 'none';
    renderer.render(scene, cam); v.frames++;
    if (v.sel) { const m = v.pickables().find(x => x.visible && x.userData.id === v.sel); if (m) say(m.userData); else say(null, true); }
  };
  controls.addEventListener('change', () => { if (!selfMove) { v.stop = null; cancelAnimationFrame(v.flying); } v.render(); });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (v.resize()) v.render(); }).observe(host);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  v.pickAt = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const hits = ray.intersectObjects(v.pickables().filter(m => m.visible && m.userData.id), false);
    return hits.length ? hits[0].object.userData : null;
  };
  v.select = id => {
    v.sel = id || null;
    const m = id && v.pickables().find(x => x.userData.id === id); v.selName = m ? m.userData.name : '';
    say(m ? m.userData : null); v.render();
  };
  const showTip = (u, cx, cy) => {
    if (!u) { tip.hidden = true; v.hover = null; return; }
    const r = host.getBoundingClientRect();
    tip.textContent = u.name; tip.hidden = false; v.hover = u.id;
    const x = clamp(cx - r.left + 14, 4, Math.max(4, r.width - tip.offsetWidth - 4)), y = clamp(cy - r.top + 14, 4, Math.max(4, r.height - tip.offsetHeight - 4));
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };
  v.hoverAt = (cx, cy) => showTip(v.pickAt(cx, cy), cx, cy);
  let down = null, hoverRaf = 0;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, b: e.button }; tip.hidden = true; });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); const b = down.b; down = null;
    if (moved > 5 || b !== 0) return;
    const u = v.pickAt(e.clientX, e.clientY);
    v.select(u && u.id !== v.sel ? u.id : null);
    if (u && e.pointerType !== 'mouse') showTip(u, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', e => {
    if (down || e.pointerType !== 'mouse') return;
    cancelAnimationFrame(hoverRaf);
    const cx = e.clientX, cy = e.clientY;
    hoverRaf = requestAnimationFrame(() => showTip(v.pickAt(cx, cy), cx, cy));
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; v.hover = null; });
  v.resize(); setStop(stopOf(o.start)); v.stop = o.start;
  // the stop buttons and Reset
  // see-through: one toggle per group of yarns (and the steel); a stop may set them for its part
  const gbar = document.createElement('div');
  gbar.className = 'km-seg nw3d__ghost'; gbar.setAttribute('role', 'group'); gbar.setAttribute('aria-label', 'See through');
  gbar.innerHTML = '<span class="nw3d__ghostlab">See through</span>' + (o.ghosts || []).map(g => `<button type="button" class="km-btn" data-nw3d-ghost="${g.k}" aria-pressed="false">${g.name}</button>`).join('');
  const syncGhost = () => gbar.querySelectorAll('[data-nw3d-ghost]').forEach(b => b.setAttribute('aria-pressed', String(v.ghost.has(b.dataset.nw3dGhost))));
  v.setGhost = ks => { v.ghost = new Set(ks); syncGhost(); v.render(); };
  gbar.addEventListener('click', e => { const b = e.target.closest('[data-nw3d-ghost]'); if (!b) return; const k = b.dataset.nw3dGhost; v.ghost.has(k) ? v.ghost.delete(k) : v.ghost.add(k); syncGhost(); v.render(); });
  if (o.ghosts?.length) wrap.querySelector('.nw3d__bar')?.after(gbar);
  const bar = wrap.querySelector('[data-nw3d-stops]');
  if (bar) {
    bar.innerHTML = Object.entries(o.stops).map(([k, s]) => `<button type="button" class="km-btn" data-nw3d-stop="${k}" aria-pressed="${k === o.start}">${s.name}</button>`).join('');
    bar.addEventListener('click', e => { const b = e.target.closest('[data-nw3d-stop]'); if (!b) return; const s = o.stops[b.dataset.nw3dStop]; if (s.ghost) v.setGhost(s.ghost); v.go(b.dataset.nw3dStop); bar.querySelectorAll('[data-nw3d-stop]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  }
  const lb = wrap.querySelector('[data-nw3d-labels]');
  if (lb) lb.addEventListener('click', () => { v.showLabels = v.showLabels === false; lb.setAttribute('aria-pressed', String(v.showLabels !== false)); v.render(); });
  wrap.querySelector('[data-nw3d-reset]')?.addEventListener('click', () => { v.select(null); v.setGhost([]); v.go(o.start); wrap.querySelectorAll('[data-nw3d-stop]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.nw3dStop === o.start))); });
  return v;
}

// ------------------------------------------------------------------------------------------------
// YARN TUBES: a tube through points; a dashed yarn is the same tube cut into runs with gaps
// ------------------------------------------------------------------------------------------------
class Poly extends THREE.Curve {
  constructor(pts) { super(); this.p = pts; const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1])); this.L = L; this.T = L[L.length - 1] || 1; }
  getPoint(t, out = new THREE.Vector3()) {
    const d = t * this.T, L = this.L; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
    const k = (d - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]); return out.copy(this.p[i - 1]).lerp(this.p[i], clamp(k));
  }
}
// a pool of meshes: geometry rebuilt in place each frame, meshes reused. A dashed yarn is ONE tube
// coloured in runs (its colour, then a dark gap), so its surface stays closed: no open ends to see
// into. Caps (spheres) close the true ends of a yarn.
const CAP = new THREE.SphereGeometry(1, 12, 8);
function pool(scene) {
  const all = [], caps = []; let used = 0, cu = 0;
  const gapCol = new THREE.Color(), onCol = new THREE.Color();
  return {
    begin() { used = 0; cu = 0; },
    tube(pts, r, material, data = {}, o = {}) {
      if (pts.length < 2) return;
      let m = all[used];
      if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), material); scene.add(m); all.push(m); }
      m.geometry.dispose();
      const curve = new Poly(pts), seg = Math.max(2, pts.length - 1), rad = 8;
      const geo = new THREE.TubeGeometry(curve, seg, r, rad, false);
      if (o.dash) {
        const on = o.dash[0], per = o.dash[0] + o.dash[1], col = [];
        onCol.set(o.color); gapCol.set(o.color).lerp(new THREE.Color(o.gap), 0.78);
        for (let j = 0; j <= seg; j++) { const d = (j / seg) * curve.T, c = (d % per) < on ? onCol : gapCol; for (let k = 0; k <= rad; k++) col.push(c.r, c.g, c.b); }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      }
      m.geometry = geo; m.material = material; m.visible = true; m.userData = { ...data, base: material }; used++;
      for (const [k, on] of [[0, o.capA], [pts.length - 1, o.capB]]) {
        if (!on) continue;
        let c = caps[cu]; if (!c) { c = new THREE.Mesh(CAP, material); scene.add(c); caps.push(c); }
        c.position.copy(pts[k]); c.scale.setScalar(r); c.material = material; c.visible = true; c.userData = { ...data, base: material }; cu++;
      }
    },
    end() { for (let i = used; i < all.length; i++) all[i].visible = false; for (let i = cu; i < caps.length; i++) caps[i].visible = false; },
    meshes: all, caps,
    visible() { return all.filter(m => m.visible).concat(caps.filter(c => c.visible)); },
  };
}
// a thin straight bar between two points (for heald wires)
function bar(a, b, w, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, a.distanceTo(b), w), material);
  m.position.copy(a.clone().add(b).multiplyScalar(0.5)); return m;
}

// ------------------------------------------------------------------------------------------------
// THE LOOM IN 3D — Animation 1 (single weft) and Animation 2 (double weft, modes 1 and 2). One
// builder, three set-ups (loomSetup):
//  · single: one weft needle, two heald frames, one knitted edge.
//  · double weft: ONE FORKED weft needle (Eva's loom video, Dec 9): two blades one above the other,
//    joined behind the shed (the bridge), swinging in and out together every cycle, each with its own
//    eye and its own weft. (On the machine the upper blade reaches a little further. Here the two eyes
//    are level, LEAD 0: an offset breaks the shared central path the doubled loop is built from, and the
//    upper weft clears the lower eye by its timing instead: the hook takes the upper tip a few degrees
//    after the lower one, once the eyes have started back off the hook.)
//  · dw1, two separate tapes: each heald carries two ends, one per tape, one eye above the other;
//    two latch needles knit two edges.
//  · dw2, the bound double layer, reconstructed from a vendor cross-section (the DW2 block in
//    narrow-webbing-band.js; Eva, Dec 13): ONE ordinary two-level shed per cycle, both blades in the
//    same opening with no end between them, laying one doubled pick (the upper blade's yarn above the
//    lower blade's by 2 SEP in the cloth). The sheds take turns, a face shed then a back shed, so a pick lies at the
//    face level (+DL) or the back level (-DL), and both yarns go into both layers. Six ends make the
//    repeat (A face ends, B back ends, C binding ends); each warp position carries two of them, the
//    second DX beside the first. ONE latch needle takes both tips together and knits them as one
//    DOUBLED loop. The two wefts are drawn finer (FR2) so the doubled loop fits the one hook.
// Every set-up is a list of LAYERS (a weft, its needle level nY and cloth level cY, which insertions
// it carries), FRAMES (heald frames: a plane, eyes, closed and open heights), ENDS (each on one frame
// and eye, weaving one layer, or binding) and CHAINS (a latch needle, its height, the layers it knits).
// ------------------------------------------------------------------------------------------------
const WR = 0.28, FR = 0.22;                      // warp and weft radius (the legs lie 0.7 apart: > 2 FR)
const CP = 0.46, CW = 0.12;                      // in the cloth: a warp end over / under a pair, a pick's crimp at an end
const SHED_H = 4.2;                              // a heald frame's lift, either way
const OFF = 0.35;                                // a leg beside the needle: half the leg spacing
const BT = 0.06, BH = 0.2, BODY = 26;            // the weft needle blade: half-thickness, half-height, length
const RING = 0.3, RING_T = 0.045, RING_OUT = RING + RING_T;   // its eye: a ring the hairpin passes through
const CHAIN_H = 0.3, CHAIN_DROP = 1.0, UNDER = -0.63;   // UNDER: the new loop below the ring eye (its bottom, a yarn radius and a margin)
const CLEAR = 0.04;                              // the margin every push adds to touching
// THE LATCH NEEDLE, in its own frame: z along it (+z toward the cloth), y up, the origin on the stem's axis
// under the middle of the hook's throat. A loop in the hook crosses the throat at (0, HR, 0): the hook
// bends round it (radius HR), and the closed latch, from its pivot to the hook's tip, shuts it in.
const LN = (() => {
  const SR = 0.1, HR = 0.34, HT = 0.06, PIV = [0.06, 0.7], tip = [2 * HR - 0.03, 0.1];
  const dy = tip[0] - PIV[0], dz = tip[1] - PIV[1];
  return { SR, HR, HT, LEN: 7.3, PIV, LL: Math.hypot(dy, dz), LT: 0.035, TH_C: Math.atan2(dy, -dz), TH_O: Math.PI - 0.05, TIP: tip };
})();
const HOOK_PATH = (() => { const p = []; for (let k = 0; k <= 16; k++) { const f = Math.PI * k / 16; p.push([LN.HR - LN.HR * Math.cos(f), -LN.HR * Math.sin(f)]); } p.push(LN.TIP); return p; })();   // [y, z]
const latchTip = open => { const th = LN.TH_C + (LN.TH_O - LN.TH_C) * open; return [LN.PIV[0] + LN.LL * Math.sin(th), LN.PIV[1] - LN.LL * Math.cos(th)]; };
// the distance from a point (in the needle's frame) to its steel: stem, hook, latch
function latchNeedleDist(x, y, z, open) {
  const seg2 = (y0, z0, y1, z1) => { const dy = y1 - y0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((y - y0) * dy + (z - z0) * dz) / (dy * dy + dz * dz))); return Math.hypot(x, y - y0 - t * dy, z - z0 - t * dz); };
  let d = seg2(0, 0, 0, LN.LEN) - LN.SR;
  for (let k = 0; k + 1 < HOOK_PATH.length; k++) d = Math.min(d, seg2(HOOK_PATH[k][0], HOOK_PATH[k][1], HOOK_PATH[k + 1][0], HOOK_PATH[k + 1][1]) - LN.HT);
  const t = latchTip(open); return Math.min(d, seg2(LN.PIV[0], LN.PIV[1], t[0], t[1]) - LN.LT - 0.02);
}
const SH2 = SHED_H / 2;                          // dw1: each tape's shed, either way
const DL = 0.8, DX = 0.62;                       // dw2: the face and back levels (needles and picks); a back end beside its face end
const FR2 = 0.085, PLY = 0.12, SEP = 0.3;        // dw2: each weft's radius, each strand's height off the doubled loop's centre, and off the pick's centre in the cloth
const LEAD = 0, EXT = 8, BRIDGE = 2;              // the forked needle: the upper eye's lead (0, see the header), the blades' extra length back, the bridge's length
function needleArc(L) {
  // the circle through the rest tip and the full-insertion tip, bowing SAG toward the reed between
  const xa = L.xOut * K, xb = L.xIn * K, z = L.Ys * K - (L.s * K) / 2, sag = 2.1;
  const half = (xb - xa) / 2, R = (half * half + sag * sag) / (2 * sag);
  return { cx: (xa + xb) / 2, cz: z - sag + R, R, z, xa, xb };
}
const zOn = (A, x, r) => A.cz - Math.sqrt(Math.max(0, r * r - (x - A.cx) ** 2));
const angOf = (A, x) => Math.atan2(zOn(A, x, A.R) - A.cz, x - A.cx);
const onArc = (A, th, r = A.R, y = 0) => V(A.cx + r * Math.cos(th), y, A.cz + r * Math.sin(th));

// the blade (in the needle group's frame: the arc's centre at the origin), from angle a0 to a1
function bladeGeometry(A, a0, a1) {
  const n = 48, pos = [], idx = [];
  for (let k = 0; k <= n; k++) {
    const th = lerp(a0, a1, k / n), c = Math.cos(th), s = Math.sin(th);
    for (const [dr, dy] of [[-BT, -BH], [BT, -BH], [BT, BH], [-BT, BH]]) pos.push((A.R + dr) * c, dy, (A.R + dr) * s);
  }
  for (let k = 0; k < n; k++) for (let f = 0; f < 4; f++) {
    const a = k * 4 + f, b = k * 4 + (f + 1) % 4, c2 = a + 4, d = b + 4; idx.push(a, c2, b, b, c2, d);
  }
  const cap = (o, flip) => { flip ? idx.push(o, o + 2, o + 1, o, o + 3, o + 2) : idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  cap(0, false); cap(n * 4, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const pm = (a, m) => ((a % m) + m) % m;
export function loomSetup(mode, L) {
  const X = i => (L.x0 + i * L.P) * K, N = L.N;
  if (mode === 'single') {
    const layers = [{ k: 'S', nY: 0, cY: 0, wid: 1, inserts: () => true, owns: () => true, j: g => g, name: 'weft', needle: 'Weft needle', fr: FR, ply: 0, lead: 0 }];
    const frames = [0, 1].map(f => ({ id: `heald:${f}`, z: L.yH[f] * K, eyes: [0], closed: 0, open: (st, g) => (st.up(f, g) ? 1 : -1) * SHED_H, rails: 2.2,
      name: `Heald frame ${f + 1}`, info: `it carries ends ${f + 1}, ${f + 3}, ${f + 5} ... through the eyes of its wires. One frame rises and the other falls: that opens the shed.` }));
    const ends = [];
    for (let i = 0; i < N; i++) ends.push({ x: X(i), frame: i % 2, eye: 0, id: `warp:${i}`, layer: 'S', weaves: k => k === 'S', side: (st, k, g) => (st.up(i, g) ? 1 : -1),
      name: `Warp end ${i + 1} of ${N}`, info: (st, un) => `heald frame ${i % 2 + 1}. In this shed it is ${un > 0 ? 'raised' : 'lowered'}${st.o > 0.05 ? '' : ' (the shed is closed)'}; in the cloth it passes over one pair of picks and under the next.` });
    return { mode, layers, frames, ends, chains: [{ y: 0, yd: -CHAIN_DROP, layers: ['S'] }] };
  }
  if (mode === 'dw1') {
    const layers = [
      { k: 'U', nY: SH2, cY: SH2, wid: 1, inserts: () => true, owns: () => true, j: g => g, name: 'upper weft', needle: 'Forked weft needle: upper blade (upper tape)', fr: FR, ply: 0, lead: LEAD },
      { k: 'L', nY: -SH2, cY: -SH2, wid: 2, inserts: () => true, owns: () => true, j: g => g, name: 'lower weft', needle: 'Forked weft needle: lower blade (lower tape)', fr: FR, ply: 0, lead: 0 },
    ];
    const frames = [0, 1].map(f => ({ id: `heald:${f}`, z: L.yH[f] * K, eyes: [SH2, -SH2], closed: 0, open: (st, g) => (st.up(f, g) ? 1 : -1) * SH2, rails: 5.0,
      name: `Heald frame ${f + 1}`, info: 'each heald on it has two eyes, one above the other: the upper end and the lower end of one position. When the frame rises the upper end goes to the top and the lower end to the middle; when it falls, the upper end to the middle and the lower end to the bottom. That opens two sheds at once.' }));
    const ends = [];
    for (let i = 0; i < N; i++) for (const [k, dy, nm] of [['U', SH2, 'Upper-tape end'], ['L', -SH2, 'Lower-tape end']]) {
      ends.push({ x: X(i), frame: i % 2, eye: dy, id: `${k.toLowerCase()}:${i}`, layer: k, weaves: q => q === k,
        side: (st, q, g) => (q === k ? (st.up(i, g) ? 1 : -1) : k === 'U' ? 1 : -1),
        name: `${nm} ${i + 1} of ${N}`, info: () => `heald frame ${i % 2 + 1}, ${k === 'U' ? 'upper' : 'lower'} eye. It weaves only the ${k === 'U' ? 'upper' : 'lower'} tape's picks.` });
    }
    return { mode, layers, frames, ends, chains: [{ y: SH2, yd: SH2 - CHAIN_DROP, layers: ['U'] }, { y: -SH2, yd: -SH2 - CHAIN_DROP, layers: ['L'] }] };
  }
  // dw2: the bound double layer (reading (b)): one two-level shed per cycle, both blades in it
  const lev = g => (DW2_PICK(g) === 'F' ? DL : -DL);
  const side = (e, g) => (dw2Over(e, g) ? 1 : -1);
  const pickName = (g, nm) => `${DW2_PICK(g) === 'F' ? 'Face' : 'Back'} pick, ${nm}`;
  const layers = [
    { k: 'U', nY: DL, cY: DL, cyAt: g => lev(g) + SEP, wid: 1, inserts: () => true, owns: () => true, j: g => g, name: 'upper blade’s yarn (plum)', pickName: g => pickName(g, 'upper blade’s yarn (plum)'), needle: 'Forked weft needle: upper blade', fr: FR2, ply: PLY, lead: LEAD },
    { k: 'L', nY: -DL, cY: -DL, cyAt: g => lev(g) - SEP, wid: 2, inserts: () => true, owns: () => true, j: g => g, name: 'lower blade’s yarn (indigo)', pickName: g => pickName(g, 'lower blade’s yarn (indigo)'), needle: 'Forked weft needle: lower blade', fr: FR2, ply: -PLY, lead: 0 },
  ];
  const z0 = 1.0, dz = (L.yH[1] - L.yH[0]) * K;   // six frames, one per end of the repeat, from well back
  const frames = DW2_ENDS.map((e, f) => ({ id: `heald:${e.id}`, z: z0 + f * dz, eyes: [0], closed: 0, rails: 2.2, open: (st, g) => side(e, g) * SHED_H,
    name: `Heald frame ${f + 1}: ${DW2_KINDS[e.kind].names} (${e.id})`, info: `it carries the ${DW2_KINDS[e.kind].names} marked ${e.id}. Every cycle it lifts them to the top or drops them to the bottom: one ordinary shed, with both blades in the one opening. Which way it goes follows the four-pick repeat.` }));
  const ends = [];
  for (let i = 0; i < N; i++) for (const h of [0, 1]) {
    const e = dw2EndAt(2 * i + h), Kd = DW2_KINDS[e.kind];
    ends.push({ x: X(i) + h * DX, frame: DW2_ENDS.indexOf(e), eye: 0, id: `${e.id}:${i}`, layer: 'U', binder: e.kind === 'C', mat: e.kind === 'B' ? 'back' : null, weaves: () => true,
      side: (st, q, g) => side(e, g),
      name: `${Kd.name[0].toUpperCase()}${Kd.name.slice(1)} ${e.id} at position ${i + 1}${e.kind === 'C' ? ' (light petrol)' : e.kind === 'B' ? ' (dark petrol)' : ''}`, info: () => `${Kd.info} The two of each kind take the same path, half a repeat apart.` });
  }
  return { mode, layers, frames, ends, chains: [{ y: 0, yd: -DL - CHAIN_DROP, layers: ['U', 'L'] }], shared: true, levelOf: lev };
}

export function mountLoom3D(el, L, hooks, opts = {}) {
  const key = opts.key || 'loom';
  const host = el.querySelector(`[data-nw3d-view="${key}"]`); if (!host) return null;
  el.querySelector('.nw3d')?.removeAttribute('hidden');
  const xm = (L.x0 + L.xLast) / 2 * K, F = L.F * K, Ys = L.Ys * K, s = L.s * K;
  const xl = L.xl * K, xR = L.xR * K, xc = L.xL * K, zBottom = L.bottom * K + 3;
  const X = i => (L.x0 + i * L.P) * K;
  const A = needleArc(L);
  const dbl = key !== 'loom';
  const stops = dbl ? {
    whole: { name: 'Whole loom', pos: [xm - 24, 18, F + 30], target: [xm, 0, F - 4] },
    shed: { name: 'Sheds from the side', pos: [L.x0 * K - 26, 2.5, 13], target: [xm, 0, 13] },
    needles: { name: 'The forked needle', pos: [xl - 8, 6.5, Ys + 7], target: [xl + 1, 0, Ys] },   // where the two blades enter the shed: the bridge joining them stays in view
    healds: { name: 'Heald frames', pos: [xm - 14, 9, 22], target: [xm, 0, 9] },
    edge: { name: 'Knitted edge', pos: [xc + 7, 6.5, F + 6], target: [xc - 1, 0, F - 1] },
    chain: { name: 'Chain, close', pos: [xc + 5.5, 3.0, F + 6.5], target: [xc - 0.3, -1, F + 1.6] },
    lock: { name: 'How the loops lock', pos: [xc + 1.6, 9.5, F + 6.2], target: [xc - 0.4, -1, F + 1.9], ghost: ['warp', 'bind', 'steel'] },
    weave: { name: 'Layers, end-on', pos: [L.x0 * K - 15, 1.6, F + 6.5], target: [L.x0 * K + 4, 0, F + 6.5] },
    cloth: { name: 'Cloth, close', pos: [xm - 2, 4.5, F + 9.5], target: [xm + 1.1, 0, F + 4.6] },
  } : {
    whole: { name: 'Whole loom', pos: [xm - 26, 24, F + 30], target: [xm, 0, F - 4] },
    needle: { name: 'Weft needle in the shed', pos: [xm - 5, 7.5, Ys + 9], target: [xm, 0, Ys - 1] },
    eye: { name: 'Needle eye, close', pos: [xc - 1.6, 2.2, Ys + 2.4], target: [xc + 0.6, 0, Ys - 0.6], at: () => { const E = v.model?.layers[0]?.E; return E ? { pos: [E.x - 1.6, 1.9, E.z + 2.3], target: [E.x - 0.2, 0, E.z] } : {}; } },
    latch: { name: 'Latch needle, knitted edge', pos: [xc + 7.5, 3.2, F + 2.5], target: [xc - 0.5, -1.2, F - 2.8] },
    chain: { name: 'Chain loops, close', pos: [xc + 5.5, 3.0, F + 6.5], target: [xc - 0.3, -1, F + 1.6] },
    lock: { name: 'How the loops lock', pos: [xc + 1.6, 9.5, F + 6.2], target: [xc - 0.4, -1, F + 1.9], ghost: ['warp', 'steel'] },
    insertion: { name: 'Insertion edge', pos: [xl - 6, 5.5, F + 7], target: [xl + 2, 0, F + 1.5] },
    reed: { name: 'Reed and fell', pos: [xm + 9, 8, F + 9], target: [xm, 0, F - 2] },
    weave: { name: 'Weave, close', pos: [xm - 1.5, 2.6, F + 8.5], target: [xm + 1.1, 0, F + 4.6] },
    shed: { name: 'Shed from the side', pos: [L.x0 * K - 26, 2.5, 13], target: [xm, 0, 13] },
  };
  const ghosts = dbl ? [{ k: 'warp', name: 'Warp' }, { k: 'bind', name: 'Binding ends' }, { k: 'w1', name: 'Plum weft' }, { k: 'w2', name: 'Indigo weft' }, { k: 'steel', name: 'Steel parts' }]
    : [{ k: 'warp', name: 'Warp' }, { k: 'w1', name: 'Weft' }, { k: 'steel', name: 'Steel parts' }];
  const v = makeView(host, { stops, start: 'whole', fov: 30, minDist: 0.6, ghosts });
  const P = pal(), S = v.scene;
  const bindCol = new THREE.Color(P.warp).lerp(new THREE.Color(P.ink), 0.38).getStyle();
  const backCol = new THREE.Color(P.warp).lerp(new THREE.Color('#000000'), 0.32).getStyle();
  const MM = {}, M = { warp: mat(MM, 'warp', P.warp), back: mat(MM, 'back', backCol, { grp: 'warp' }), bind: mat(MM, 'bind', bindCol), w1: mat(MM, 'w1', P.w1), w2: mat(MM, 'w2', P.w2), steel: mat(MM, 'steel', P.steel, { metal: 0.55, rough: 0.35, glow: 0.05 }), dark: mat(MM, 'dark', P.steelDark, { metal: 0.5, rough: 0.4, glow: 0.04 }), frame: mat(MM, 'frame', P.frame, { glow: 0.05 }), rail: mat(MM, 'rail', P.rail, { metal: 0.4, rough: 0.5, glow: 0.05 }) };
  // the reed (rails and dents): taller for two layers, whose ends open wider
  const reed = new THREE.Group(); S.add(reed);
  const W = (L.xLast - L.x0) * K + 3.6, RH = dbl ? 5.0 : 2.6;
  for (const y of [-RH, RH]) { const r = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.35, 0.5), M.rail); r.position.set(xm, y, 0); reed.add(r); }
  for (let i = 0; i <= L.N; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2 * RH, 0.42), M.steel); d.position.set((L.x0 + (i - 0.5) * L.P) * K, 0, 0); reed.add(d); }
  v.addSteel(reed, 'reed', 'Reed', 'a comb of steel dents, one gap per warp position. It swings forward to beat the new pair of picks into the fell, then back.');
  const tubes = pool(S);
  v.pickables = () => tubes.visible().concat(v.steel);

  // ---- the parts that depend on the set-up: heald frames, needles, latch needles, guides ----------
  let C = null, parts = null;
  const thRestF = angOf(A, L.xOut * K), thE0 = thRestF - RING_OUT / A.R;
  function setup(mode) {
    if (C && C.mode === mode) return;
    if (parts) { for (const o of parts.all) S.remove(o); v.steel = v.steel.filter(m => m.userData.id === 'reed'); }
    C = loomSetup(mode, L);
    const all = [];
    const EYE = mode === 'single' ? 0.4 : 0.3;
    const frames = C.frames.map(fr => {
      const g = new THREE.Group(); S.add(g); all.push(g);
      const top = Math.max(...fr.eyes) + fr.rails, bot = Math.min(...fr.eyes) - fr.rails;
      for (const y of [bot, top]) { const b = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.32, 0.32), M.frame); b.position.set(xm, y, 0); g.add(b); }
      for (const e of C.ends.filter(e => C.frames[e.frame] === fr)) {
        const ys = [...fr.eyes].sort((a, b) => b - a);
        let yHi = top - 0.15;
        for (const ey of ys) { g.add(bar(V(e.x, ey + EYE + 0.04, 0), V(e.x, yHi, 0), 0.06, M.dark)); yHi = ey - EYE - 0.04; }
        g.add(bar(V(e.x, bot + 0.15, 0), V(e.x, yHi, 0), 0.06, M.dark));
        for (const ey of fr.eyes) { const eye = new THREE.Mesh(new THREE.TorusGeometry(EYE, 0.05, 6, 18), M.steel); eye.position.set(e.x, ey, 0); g.add(eye); }
      }
      g.position.z = fr.z;
      v.addSteel(g, fr.id, fr.name, fr.info);
      return g;
    });
    // the weft needle; for double weft ONE forked needle: two blades, one above the other, the upper one
    // reaching LEAD further, both running back EXT past the usual blade to a bridge that joins them
    // (behind the shed at full insertion), so the two swing as one part
    const fork = C.layers.length > 1, ext = fork ? EXT : 0;
    const needles = C.layers.map((ly, li) => {
      const n = new THREE.Group(); n.position.set(A.cx, ly.nY, A.cz); S.add(n); all.push(n);
      const tE = thE0 + ly.lead / A.R;
      n.add(new THREE.Mesh(bladeGeometry(A, tE - RING_OUT / A.R - (BODY + ext + ly.lead) / A.R, tE - RING_OUT / A.R), M.steel));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(RING, RING_T, 8, 24), M.steel);
      ring.position.copy(onArc(A, tE).sub(V(A.cx, 0, A.cz)));
      ring.quaternion.setFromUnitVectors(V(0, 0, 1), V(Math.cos(tE), 0, Math.sin(tE)));   // the hole faces across the arc
      n.add(ring);
      if (fork && li === 0) {
        // the bridge: from the upper blade down to the lower one, at the blades' back end
        const hb = C.layers[0].nY - C.layers[1].nY, back = thE0 - RING_OUT / A.R - (BODY + ext) / A.R;
        for (let q = 0; q < 5; q++) {
          const th = back + (0.3 + q * (BRIDGE - 0.6) / 4) / A.R, plate = new THREE.Mesh(new THREE.BoxGeometry(2 * BT, hb, 0.62), M.steel);
          plate.position.set(A.R * Math.cos(th), -hb / 2, A.R * Math.sin(th)); plate.rotation.y = -th; n.add(plate);
        }
      }
      v.addSteel(n, C.layers.length > 1 ? `needle:${ly.k}` : 'needle', ly.needle, mode === 'single'
        ? 'swings in on an arc through the open shed. The weft runs through the ring eye at its tip, so it lays a hairpin: leg 1 beside the blade on the fell side, leg 2 on the reed side.'
        : `one blade of ONE forked weft needle. The two blades are joined behind the shed and swing in and out together every cycle, each with its own weft, ${mode === 'dw2' ? 'both through the one opening of one ordinary shed: together they lay one doubled pick, in the face layer on a face shed and in the back layer on a back shed' : 'each through its own shed'}. (On the machine the upper blade reaches a little further. Here the two eyes are level; the hook takes the lower weft’s tip first and the upper weft’s a few degrees later, as the blades start back.)`);
      return n;
    });
    const latches = C.chains.map((ch, c) => {
      const g = new THREE.Group(); S.add(g); all.push(g);
      // along the far edge, hook toward the reed, stem and holder toward the cloth (as on the machine),
      // in its own frame (LN): the stem, the hook bent round the throat, the latch on its pivot
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(LN.SR, LN.SR, LN.LEN, 12), M.steel); shank.rotation.x = Math.PI / 2; shank.position.z = LN.LEN / 2; g.add(shank);
      const hook = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(HOOK_PATH.map(([y, z]) => V(0, y, z))), 40, LN.HT, 8, false), M.steel); g.add(hook);
      const end = HOOK_PATH[HOOK_PATH.length - 1], knob = new THREE.Mesh(new THREE.SphereGeometry(LN.HT, 8, 6), M.steel); knob.position.set(0, end[0], end[1]); g.add(knob);
      const arm = new THREE.Group(); arm.position.set(0, LN.PIV[0], LN.PIV[1]); g.add(arm);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2 * LN.LT, LN.LL), M.dark); blade.position.z = -LN.LL / 2; arm.add(blade);
      const spoon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M.dark); spoon.scale.set(0.8, 0.45, 1); spoon.position.z = -LN.LL + 0.06; arm.add(spoon);
      v.addSteel(g, C.chains.length > 1 ? `latch:${c}` : 'latch', C.chains.length > 1 ? `Latch needle ${c + 1} (${c ? 'lower' : 'upper'} tape)` : 'Latch needle',
        mode === 'dw2' ? 'on the far side. Each cycle it takes BOTH hairpin tips together, the upper blade’s yarn and the lower blade’s, and knits them as one doubled loop: one chain of both yarns along this edge.'
          : 'on the far side, below the weft, lying along the edge with its hook toward the reed. It reaches forward past the weft, takes the tip of the hairpin and draws back, pulling it through the last loop; the latch closes the hook so the old loop slides off over it.');
      return { g, arm };
    });
    const guides = C.layers.map(ly => {
      const G = V(L.G[0] * K, ly.nY, L.G[1] * K);
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 18), M.steel); m.position.copy(G); m.rotation.y = Math.PI / 2 - 0.3; S.add(m); all.push(m);
      v.addSteel(m, C.layers.length > 1 ? `guide:${ly.k}` : 'guide', C.layers.length > 1 ? `Weft guide (${ly.name})` : 'Weft guide', 'the weft arrives here from its package and runs on to the needle’s eye.');
      return G;
    });
    parts = { all, frames, needles, latches, guides };
  }

  // ---- the build: every weft as one continuous yarn, every warp end round them --------------------
  const zPlus = x => zOn(A, x, A.R - OFF), zMinus = x => zOn(A, x, A.R + OFF);
  // a pick's height across the tape: cY, pressed down under each end that passes over it and up over
  // each that passes under (crimp CW), easing to cY at the two edges
  function crimpOf(anch, cY) {
    return x => {
      const a0 = anch[0], aN = anch[anch.length - 1];
      if (x <= a0.x) return cY + lerp(0, -a0.s * CW, sstep((x - xl) / (a0.x - xl)));
      if (x >= aN.x) return cY + lerp(-aN.s * CW, 0, sstep((x - aN.x) / (xR - aN.x)));
      let k = 0; while (k + 2 < anch.length && anch[k + 1].x <= x) k++;
      const p = anch[k], q = anch[k + 1], t = (x - p.x) / (q.x - p.x), a = -p.s * CW, b = -q.s * CW;
      return cY + a + (b - a) * (1 - Math.cos(Math.PI * t)) / 2;
    };
  }
  // ONE KNITTED-EDGE LOOP (the chain law). Leg 1 runs from the edge (along z1(x)) to the NEAR side of
  // the latch needle's column, along it to the head at zH, round it, back down the FAR side, and back
  // along z2(x) to q (the edge, or the weft needle's eye while that is still out past the edge). Its
  // feet are where its two legs turn into the column: zB (leg 1, further from the fell) and zA (leg 2).
  // A finished loop's head points back toward the latch needle, a loop length LD behind its picks. On
  // the needle a loop's head lies OVER the stem; at the knit it slides off over the hook, so it ends up
  // lying OVER the new loop's two legs, and the new loop's feet pass OVER its near leg: each loop is
  // drawn through the one before, and the one before closes round its two legs. So a loop is NARROW at
  // its feet (A_N) and WIDE toward its head (A_S), so the newer loop's feet fit inside it; its foot runs
  // and its head are HIGH and its legs LOW (a new loop's head stays low, in the hook, until it has been
  // drawn through and is clear of the last loop's head).
  const LD = L.D * K, A_N = 0.32, A_S = 0.95, CR = 0.2;
  const widthAt = (d, spread = 1) => A_N + (A_S - A_N) * spread * sstep((d - 1.45) / 1.0);
  // The chain hangs a little below the weft needle's path near the needle (the needle swings in over the
  // latch needle and the loop it holds) and comes back up to the cloth's own level a few picks down.
  const chainY = (ch, z) => lerp(ch.yd, ch.y, sstep((z - (F + 1.0)) / 5.0));
  // A DOUBLED LOOP (dw2): the face and back wefts held together. Both strands are built from ONE central
  // path: each is that path moved by ply square to the yarn (in the upright plane along it, so a climbing
  // leg keeps the full gap) plus, near the loop's two ends, a vertical offset ofs that carries it to its
  // own pick (face above, back below). The weight w fades the ply in, and the ofs out, over the first and
  // last 0.9 of the loop, so each strand joins its own pick exactly. Two strands built this way are apart
  // by at least 2 ply everywhere, square to the yarn.
  // The direction the two strands lie apart in (square to the yarn) is carried along the central path
  // like a ribbon: a rotation-minimising frame, so where the loop turns back on itself (as it does in
  // the hook at the knit) the pair rolls with it instead of one strand passing through the other. Near
  // the loop's two ends (where each strand eases to its own pick) it is the upright one; between, it
  // turns from one to the other steadily (a little twist in the doubled yarn).
  const strandFrom = (C0, plyW, vofs) => {
    const up = V(0, 1, 0), N = C0.length, T = [], U = [];
    for (let i = 0; i < N; i++) {
      const a = C0[Math.max(0, i - 1)], b = C0[Math.min(N - 1, i + 1)], t = b.clone().sub(a);
      T.push(t.lengthSq() < 1e-12 ? (T[i - 1] || V(1, 0, 0)).clone() : t.normalize());
      const u = up.clone().addScaledVector(T[i], -T[i].y); U.push(u.lengthSq() < 1e-8 ? (U[i - 1] || V(0, 0, 1)).clone() : u.normalize());
    }
    const R = [U[0].clone()];
    for (let i = 0; i + 1 < N; i++) {
      const v1 = C0[i + 1].clone().sub(C0[i]), c1 = v1.lengthSq();
      if (c1 < 1e-14) { R.push(R[i].clone()); continue; }
      const rL = R[i].clone().addScaledVector(v1, -2 * v1.dot(R[i]) / c1), tL = T[i].clone().addScaledVector(v1, -2 * v1.dot(T[i]) / c1);
      const v2 = T[i + 1].clone().sub(tL), c2 = v2.lengthSq();
      const r = c2 < 1e-14 ? rL : rL.addScaledVector(v2, -2 * v2.dot(rL) / c2);
      R.push(r.addScaledVector(T[i + 1], -r.dot(T[i + 1])).normalize());
    }
    // the angle from the frame to the upright, unwrapped along the path
    const phiStar = []; let prev = 0;
    for (let i = 0; i < N; i++) {
      const B = T[i].clone().cross(R[i]); let ph = Math.atan2(U[i].dot(B), U[i].dot(R[i]));
      if (i) { while (ph - prev > Math.PI) ph -= 2 * Math.PI; while (ph - prev < -Math.PI) ph += 2 * Math.PI; }
      phiStar.push(ph); prev = ph;
    }
    const plyMax = Math.max(...plyW.map(Math.abs)), full = i => Math.abs(plyW[i]) >= plyMax * 0.999;   // (the lower strand's ply is negative)
    let iA = -1, iB = N; for (let i = 0; i < N && !full(i); i++) iA = i; for (let i = N - 1; i >= 0 && !full(i); i--) iB = i;
    const L = arcLen(C0);
    return C0.map((p, i) => {
      const q = p.clone().addScaledVector(up, vofs[i]);
      if (!plyW[i]) return q;
      let ph = phiStar[i];
      if (i > iA && i < iB && iA >= 0 && iB < N) ph = lerp(phiStar[iA], phiStar[iB], (L[i] - L[iA]) / Math.max(1e-9, L[iB] - L[iA]));
      const B = T[i].clone().cross(R[i]), d = R[i].clone().multiplyScalar(Math.cos(ph)).addScaledVector(B, Math.sin(ph));
      return q.addScaledVector(d, plyW[i]);
    });
  };
  // a few passes of neighbour averaging (the two ends held): takes the kinks out of a central path
  const smoothPath = (P, n = 6) => { let Q = P.map(p => p.clone()); for (let it = 0; it < n; it++) Q = Q.map((p, i) => (i === 0 || i === Q.length - 1 ? p : Q[i - 1].clone().add(Q[i + 1]).multiplyScalar(0.25).addScaledVector(p, 0.5))); return Q; };
  const endFade = pts => { const u = arcLen(pts), T = u[u.length - 1]; return u.map(x => sstep(x / 0.9) * sstep((T - x) / 0.9)); };
  // the central loop of a doubled pair (both ends at the pair's middle height) and its two end offsets
  const centralLoop = o => {
    // (resampled densely: two strands offset from a coarse, steep chord would pass closer than 2 ply)
    let C = chainLoop0({ ...o, y1: 0, q: V(o.q.x, 0, o.q.z) }); const L0 = arcLen(C); C = resample(C, Math.max(C.length, Math.ceil(L0[L0.length - 1] / 0.06)));
    if (o.push) C = o.push(smoothPath(o.push(C), 24));
    return { C0: C, o1: o.y1, o2: o.q.y };
  };
  const strandOf = (C0, o1, o2, ply) => {
    const w = endFade(C0), u = arcLen(C0), T = u[u.length - 1];
    return strandFrom(C0, w.map(x => ply * x), w.map((x, i) => (1 - x) * (u[i] < T / 2 ? o1 : o2)));
  };
  function chainLoop(o) {
    if (!o.ply) return chainLoop0(o);
    const { C0, o1, o2 } = centralLoop(o); return strandOf(C0, o1, o2, o.ply);
  }
  function chainLoop0({ z1, y1, z2, q, zH, ch, headY, sinkY = 0, fall = [0.75, 0.85], corner = 0.65, spread = 1, dip = null }) {
    const lo = z => chainY(ch, z) - CHAIN_H - sinkY, hi = z => chainY(ch, z) + CHAIN_H, hd = headY;
    const xN = xc - A_N - CR, rdir = q.x > xc + A_N + 0.05 ? 1 : -1, xF = xc + A_N + rdir * CR;
    const zB = z1(xN), zA = z2(xF);
    const back = zH < Math.min(zA, zB), sH = back ? -1 : 1;
    let a = back ? A_S : A_N, zc = zH;
    for (let it = 0; it < 3; it++) { zc = zH - sH * a; a = back ? widthAt(zA - zc, spread) : A_N; }
    // while the hook passes between the loop's two feet (the knit), the head is flattened: its depth
    // along the band, az, falls to nothing as the head reaches the feet and grows again past them, so
    // the head never bulges back over a leg it has just come down (the yarn would pass through itself)
    const dFeet = back ? Math.min(zA, zB) - zH : zH - Math.max(zA, zB);
    const az = a * sstep(dFeet / (0.8 * a));
    zc = zH - sH * az;
    const legPts = (side, zFoot) => {
      const sg = Math.sign(zc - zFoot) || sH, z0 = zFoot + sg * CR, pts = [];
      if ((zc - z0) * sg > 0.05) { const n = Math.max(1, Math.ceil(Math.abs(zc - z0) / 0.12)); for (let k = 0; k <= n; k++) { const z = lerp(z0, zc, k / n); pts.push(V(xc + side * (back ? widthAt(zA - z, spread) : A_N), 0, z)); } }
      return pts;
    };
    const quad = (p0, c, p1, n = 6) => { const o = []; for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; o.push(V(u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, 0, u * u * p0.z + 2 * u * t * c.z + t * t * p1.z)); } return o; };
    const nl = legPts(-1, zB), fl = legPts(1, zA).reverse();
    const arc = []; for (let k = 0; k <= 14; k++) { const ph = Math.PI - Math.PI * k / 14; arc.push(V(xc + a * Math.cos(ph), 0, zc + sH * az * Math.sin(ph))); }
    const nc = quad(V(xN, 0, zB), V(xc - A_N, 0, zB), nl.length ? nl[0] : arc[0]);
    const fc = quad(fl.length ? fl[fl.length - 1] : arc[arc.length - 1], V(xc + A_N, 0, zA), V(xF, 0, zA));
    const col = join(nc, nl, arc, fl, fc);
    // heights along the column: legs rise from the corners, the head at hd
    // (the legs start rising in the corners: the near leg crosses this loop's own return run just past them)
    const u = arcLen(col), uT = u[u.length - 1], iA = col.indexOf(arc[7]), uH = iA >= 0 ? u[iA] : uT / 2;
    col.forEach((p, k) => {
      const sf = Math.min(u[k], uT - u[k]), sh = Math.abs(u[k] - uH);
      p.y = lerp(hi(p.z), lerp(hd, lo(p.z), sstep((sh - fall[0]) / fall[1])) - (dip ? dip[0] * Math.exp(-(((sh - dip[1]) / dip[2]) ** 2)) : 0), sstep(sf / corner));
    });
    const y0 = col[0].y, y1e = col[col.length - 1].y;
    const run1 = alongX(xR, xN, z1, x => lerp(y1, y0, sstep((x - xR) / 0.9)), 0.1);
    const run2 = alongX(xF, q.x, z2, x => lerp(q.y, y1e, sstep(Math.abs(x - q.x) / 0.9)), 0.04);
    run2[run2.length - 1] = q.clone();
    return join(run1, col, run2);
  }
  // the latch needle: below its chain's lowest weft, so every weft needle passes over it
  const latchY = ch => ch.yd - CHAIN_H - LN.HR;   // so a loop's head, at its chain's low level, crosses the throat
  // the turn at the insertion edge: from a round end 1 to b, arriving along tangent tb
  const turnPath = (a, b, tb) => bezier(a, V(a.x - 1.4, a.y, a.z), b.clone().addScaledVector(tb, -1.4), b, 22);
  const tanOf = (f, x) => V(1, 0, (f(x + 0.01) - f(x - 0.01)) / 0.02).normalize();

  function build(st) {
    const multi = C.layers.length > 1, pre = k => (multi ? `${k}:` : '');
    const lyOf = k => C.layers.find(l => l.k === k);
    const anchCache = new Map();
    const anchors = (k, g) => {
      const kk = `${k}|${g}`; let a = anchCache.get(kk);
      if (!a) { a = C.ends.filter(e => e.weaves(k)).map(e => ({ x: e.x, s: e.side(st, k, g) })).sort((p, q) => p.x - q.x); anchCache.set(kk, a); }
      return a;
    };
    const chainOf = k => C.chains.find(c => c.layers.includes(k));
    const pieces = [];                                        // { pts, id, name, info, g, k }
    const add = (pts, id, name, info, g, k) => { if (pts.length > 1) pieces.push({ pts, id, name, info, g, k }); };
    const out = { pieces, layers: [] };
    // a doubled loop's central path is pushed clear of the latch needle by the pair's half-height, so the
    // steel never squeezes its two strands together (single strands are pushed one by one, below)
    const pairPush = pts => {
      const ch2 = C.chains[0], oy = latchY(ch2), oz = st.hookY * K, open = clamp(st.latchOpen), need = FR2 + PLY + CLEAR + 0.005, e = 1e-3;
      const D = (x, y, z) => latchNeedleDist(x - xc, y - oy, z - oz, open);
      for (const p of pts) for (let it = 0; it < 4; it++) {
        const d = D(p.x, p.y, p.z); if (d >= need) break;
        const g = V(D(p.x + e, p.y, p.z) - D(p.x - e, p.y, p.z), D(p.x, p.y + e, p.z) - D(p.x, p.y - e, p.z), D(p.x, p.y, p.z + e) - D(p.x, p.y, p.z - e));
        if (g.lengthSq() < 1e-12) break; p.addScaledVector(g.normalize(), need - d);
      }
      return pts;
    };
    for (const ly of C.layers) {
      const P0 = pieces.length;
      const k = ly.k, cY = ly.cY, nY = ly.nY, ch = chainOf(k);
      const cyOf = g => (ly.cyAt ? ly.cyAt(g) : cY);   // a pick's level in the cloth (dw2: face or back, by its shed)
      const lw = multi ? ` (${ly.name})` : '';
      const prs = st.pairs.filter(p => ly.owns(p.g)), nP = prs.length;
      const nth = a => (a === 0 ? 'the newest pair at the fell' : `pair ${a + 1} back from the fell`);
      const ageOf = p => prs.indexOf(p);
      // the woven cloth, oldest first: leg 1, loop, leg 2, turn into the next pair's leg 1
      for (let q = nP - 1; q >= 0; q--) {
        const p = prs[q], zA = p.y * K, zB = zA + s, cy = crimpOf(anchors(k, p.g), cyOf(p.g)), a = ageOf(p);
        if (q < nP - 1) { const o = prs[q + 1]; add(turnPath(V(xl, cyOf(o.g), o.y * K), V(xl, cyOf(p.g), zB), V(1, 0, 0)), `${pre(k)}turn:${p.g}`, `Insertion-edge turn${lw}`, `leg 2 of ${nth(a + 1)} turns round end 1 into leg 1 of ${nth(a)}: this is what makes the left edge look woven.`, null, k); }
        add(alongX(xl, xR, () => zB, cy), `${pre(k)}pick:${p.g}:1`, `${ly.pickName ? ly.pickName(p.g) : multi ? (k === 'U' ? 'Upper-tape pick' : 'Lower-tape pick') : 'Pick'}: leg 1 of ${nth(a)}`, 'one insertion laid two picks in one shed: leg 1 went in beside the needle, leg 2 came back. Every end crosses both the same way.', p.g, k);
        const held = st.latch && p === st.pairs[0];          // the newest finished loop: on the needle until the next knit
        const zH = held ? st.held * K : zA - LD;
        // from the needle's reach to after the beat-up the old loop's head lies on the reed side of the new
        // loop's legs, its own legs either side of them: its head is high over the new legs and comes down
        // quickly past them, so the new loop's foot runs cross over its legs
        const hk = held && st.latch ? sstep((st.th - 50) / 20) * (1 - sstep((st.th - 290) / 25)) : 0;
        // on the needle it is low: in the hook's throat, then over the stem; once the latch is open it rises
        // clear (the new loop comes in under it), and higher still while the hook passes under it at the knit
        let hY = chainY(ch, zH) + CHAIN_H, dip = null;
        if (held && st.latch) {
          // ON THE NEEDLE the whole time (Eva, Dec 9): in the hook's throat; then, as the needle reaches
          // forward, back over the open latch onto the stem just behind it, draped over the stem, its legs
          // hanging down either side of it; up over the closing latch and the hook's top at the knit
          const th = st.th, ay = latchY(ch);
          const on = lerp(ay + LN.HR, ay + 0.41, sstep((th - 52) / 10));
          const kn = hY + sstep((th - 190) / 10) * (0.25 - 0.05 * sstep((th - 222) / 8)) * (1 - sstep((th - 262) / 12));
          hY = lerp(on, kn, sstep((th - 180) / 12));
          const dr = sstep((th - 58) / 10) * (1 - sstep((th - 178) / 10));
          if (dr > 0) dip = [0.62 * dr, 1.55, 0.75];
        }
        add(chainLoop({ z1: () => zB, y1: cyOf(p.g), z2: () => zA, q: V(xR, cyOf(p.g), zA), zH, ch, headY: hY, dip, ply: ly.ply, push: pairPush, fall: held && st.latch ? [lerp(0.75 + 0.1 * hk, 0.2, sstep((st.th - 58) / 10) * (1 - sstep((st.th - 178) / 10))), 0.85 - 0.4 * hk] : [0.75 + 0.1 * hk, 0.85 - 0.4 * hk] }),
          `${pre(k)}link:${p.g}`, `Knitted-edge loop of ${nth(a)}${lw}`,
          held && st.th < 214 ? 'the loop the latch needle knitted last cycle. It is on the needle: first in the hook, then, as the needle reaches forward past the weft, back over the latch onto the stem. At 5 Knit the needle draws back; this loop is held back, slides over the closed latch and off the hook, and the new loop is drawn through it.'
            : (C.mode === 'dw2' ? 'the tip of a hairpin. The newer loop beside it was pulled through it, so its head now lies over that loop’s two legs and that loop’s feet cross over its near leg: they cannot pull apart. Each loop is doubled: the two blades’ yarn tips, caught together and knitted as one.'
              : 'the tip of a hairpin. The next newer loop was pulled through it: its head lies over that loop’s two legs (it closes round them), and that loop’s feet cross over its near leg. Pull on the weft and they only lock tighter; only a cut lets the chain run.'), null, k);
        add(alongX(xR, xl, () => zA, cy), `${pre(k)}pick:${p.g}:2`, `${ly.pickName ? ly.pickName(p.g) : multi ? (k === 'U' ? 'Upper-tape pick' : 'Lower-tape pick') : 'Pick'}: leg 2 of ${nth(a)}`, 'the return leg, laid nearer the reed, so in the cloth it lies nearer the fell.', p.g, k);
      }
      // the hairpin: in progress if this layer inserts in this cycle; else its needle waits at rest
      const act = ly.inserts(st.g);
      const sl = act ? st : { ...st, xt: L.xOut, caught: false, beaten: false };
      const g = act ? st.g : null;
      const thF = angOf(A, sl.xt * K) + ly.lead / A.R, thE = thF - RING_OUT / A.R, thU = thE - OFF / A.R;
      const E = onArc(A, thE, A.R, nY), xP = A.cx + (A.R - OFF) * Math.cos(thU), xM = A.cx + (A.R + OFF) * Math.cos(thU);
      const u = onArc(A, thU, A.R, nY), uo = V(Math.cos(thU), 0, Math.sin(thU)), ut = V(-Math.sin(thU), 0, Math.cos(thU));
      // U: the hairpin before the catch, from beside the blade (fell side) forward round through the
      // ring and back on the reed side. Sc: after the catch the weft comes FROM the hook, ahead of the
      // eye: a quarter turn into the ring, through it, a quarter turn back along the reed side. Both
      // pass through the ring's centre square to it, and both end at the same point.
      const U = []; for (let q = 0; q <= 14; q++) { const ph = Math.PI * q / 14; U.push(u.clone().addScaledVector(uo, -OFF * Math.cos(ph)).addScaledVector(ut, OFF * Math.sin(ph))); }
      const eo = V(Math.cos(thE), 0, Math.sin(thE)), et = V(-Math.sin(thE), 0, Math.cos(thE)), E0 = E.clone();
      const Sc = [];
      for (let q = 0; q <= 7; q++) { const a = (Math.PI / 2) * q / 7; Sc.push(E0.clone().addScaledVector(et, OFF - OFF * Math.sin(a)).addScaledVector(eo, -OFF * Math.cos(a))); }
      for (let q = 1; q <= 7; q++) { const a = (Math.PI / 2) * q / 7; Sc.push(E0.clone().addScaledVector(et, -OFF + OFF * Math.cos(a)).addScaledVector(eo, OFF * Math.sin(a))); }
      Sc[Sc.length - 1] = U[U.length - 1].clone();
      const S1 = Sc[0], xS1 = S1.x;
      const p0 = prs[0], z0 = p0 ? p0.y * K : F, cy0 = p0 ? cyOf(p0.g) : cY;
      const z2 = sl.legs2 * K, z1 = z2 + s;
      const cb = sl.beaten ? ease(seg(sl.th, 262, 330)) : 0, cyH = act ? crimpOf(anchors(k, g), cyOf(g)) : () => cY, yH = x => nY + (cyH(x) - nY) * cb;
      const G = parts.guides[C.layers.indexOf(ly)];
      const guideFrom = last => {
        const t = tanOf(zMinus, Math.min(last.x, xl));
        return bezier(last, last.clone().addScaledVector(t, -1.5), V(G.x + 1.2, nY, G.z + 0.3), G.clone(), 18).concat([V(G.x - 1.2, nY + 0.5, G.z - 0.3), V(G.x - 3, nY + 1.4, G.z - 0.9)]);
      };
      let ub = 0;
      if (!sl.caught) {
        // the needle has the weft: leg 1 beside the blade on the fell side, through the eye, leg 2 back on the reed side
        const inShed = xP > xl + 0.05;
        const B = inShed ? V(xl, nY, zPlus(xl)) : U[0].clone();
        add(turnPath(V(xl, cy0, z0), B, inShed ? tanOf(zPlus, xl) : ut), `${pre(k)}hp:turn`, `Insertion-edge turn (new)${lw}`, act ? 'the weft from the last pair turning round end 1 into the needle’s eye.' : 'this weft waits: its needle is outside the shed while the other needle inserts.', null, k);
        if (inShed) add(alongX(xl, xP, zPlus, () => nY, 0.12), `${pre(k)}hp:leg1`, `Hairpin in the shed: leg 1${lw}`, 'beside the blade on the fell side, from the edge to the eye.', g, k);
        add(U, `${pre(k)}hp:tip`, `Hairpin tip, through the eye${lw}`, act ? 'the weft passes through the ring eye at the needle’s tip. The latch needle will take it here.' : 'the weft through the eye of the waiting needle.', g, k);
        if (xM > xl + 0.05) add(alongX(xM, xl, zMinus, () => nY, 0.12), `${pre(k)}hp:leg2`, `Hairpin in the shed: leg 2${lw}`, 'beside the blade on the reed side, back from the eye to the edge.', g, k);
        const last = xM > xl + 0.05 ? V(xl, nY, zMinus(xl)) : U[U.length - 1].clone();
        add(guideFrom(last), `${pre(k)}hp:guide`, `Weft to the guide${lw}`, 'from the needle back out of the shed to the weft guide and the package.', null, k);
      } else {
        // the latch needle has the tip: leg 1 eases straight; leg 2 is straight ahead of the eye and
        // still beside the blade behind it; the new loop dips under the blade while the blade is over it
        const k1 = ease(seg(sl.th, 150, 168));
        const l1z = x => lerp(zPlus(x), z1, k1);
        const w = d => sstep((d - 0.25) / 2.5);
        const l2z = x => lerp(zPlus(x), z2, w(x - xS1));
        add(turnPath(V(xl, cy0, z0), V(xl, yH(xl), l1z(xl)), tanOf(l1z, xl)), `${pre(k)}hp:turn`, `Insertion-edge turn (new)${lw}`, 'the weft from the last pair turning round end 1 into leg 1 of the new pair.', null, k);
        add(alongX(xl, xR, l1z, yH, 0.12), `${pre(k)}hp:leg1`, `New pair: leg 1${lw}`, 'from the insertion edge to the latch needle’s hook.', g, k);
        ub = sstep((E.x + RING_OUT - (xR - 0.3)) / 0.8);   // under while the needle is over any part of the loop
        const q = xS1 > xR ? S1.clone() : V(xR, yH(xR), l2z(xR));
        // the new loop's head: low, in the hook, while the knit draws it back under the last loop's head;
        // up, as every loop's head lies, once the beat-up has carried its pick past it to the fell
        const H = sl.hookY * K;
        // (from the catch through the beat-up it and the legs sit right down by the hook, under the old loop's head)
        const sink = 0;
        // (in the hook it stays low, in the throat, until the next cycle's knit has drawn it through)
        const hdN = chainY(ch, H) - CHAIN_H - 0.6 * sink;
        // in the hook it is pulled snug (narrow); the beat-up opens it out as every finished loop lies
        // while the last loop is draped on the stem, the new loop's legs dip under its head, beside the stem
        const dN = st.latch ? 1 - sstep((sl.th - 184) / 10) : 0, hz = (st.held - sl.hookY) * K;
        const postO = { z1: l1z, y1: yH(xR), z2: l2z, q, zH: H, ch, headY: hdN, sinkY: 0.6 * sink, corner: 0.65 - 0.4 * sink, spread: sstep((sl.th - 232) / 30), dip: dN > 0 ? [0.7 * dN, hz + 0.3, 1.0] : null, ply: ly.ply, push: pairPush };
        const post = chainLoop(postO);
        // (a doubled loop: the hook takes the lower (back) weft's tip as it would a single weft's, and the
        // upper (face) weft's a few degrees later, as the needle starts back: by then the lower eye has
        // moved off the hook, so the upper strand drops straight onto its place above the lower one,
        // moving along the band as it drops, and clear of the lower needle's tip)
        const km = ly.ply > 0 ? ease(seg(sl.th, 164, 172)) : ease(seg(sl.th, 150, 168));
        if (km < 1) {
          // the catch: the tip leaves the eye for the hook. Morph the stretch beyond the far edge and the
          // turn through the eye, each on its own, so the two halves meet at one point all the way
          const pre2 = alongX(xR, xP, zPlus, () => nY, 0.1);
          const a = resample(pre2.length > 1 ? pre2 : [V(xR, nY, zPlus(xR)), U[0]], 90), b = resample(post, 90);
          const ta = resample(U, 30), tb = resample(Sc, 30);
          // a little down first (clear of the blade), across (above the last loop, which is held just on
          // the reed side of the new weft), down (the loop's legs inside the last loop's two legs), then
          // along to the hook under its head
          const k0 = sstep(km / 0.2), kx = sstep((km - 0.15) / 0.35), ky = sstep((km - 0.45) / 0.3), kz = sstep((km - 0.62) / 0.38);
          // (while the last loop is draped on the stem, the column runs in low, under its head, and only settles
          // onto its place as it arrives along the needle)
          const yLow = latchY(ch) + LN.HR - 0.7 * dN;
          const mv = (pt, q) => {
            const y0 = lerp(pt.y, Math.min(pt.y, nY - lerp(0.45, 0.7, sstep((pt.x - xP + 1.2) / 0.5))), k0);
            // (on the needle's column: one level, then its place; a doubled loop's upper strand, caught after the
            // lower one, goes straight to its place above it)
            const col = ly.ply > 0 ? 0 : dN * (1 - sstep((Math.abs(q.x - xc) - 0.42) / 0.12));
            const yt = lerp(q.y, lerp(q.y, yLow, col), 1 - kz * kz);
            return V(lerp(pt.x, q.x, kx), lerp(y0, yt, ky), lerp(pt.z, q.z, ly.ply > 0 ? Math.max(kz, ky) : kz));
          };
          const morph = a.map((pt, i) => mv(pt, b[i]).lerp(pt.clone().lerp(b[i], km), sstep((i - 72) / 17)));
          // (the turn through the eye keeps a plain blend: it is still threaded through the ring)
          add(morph.concat(ta.map((pt, i) => pt.lerp(tb[i], km)).slice(1)), `${pre(k)}hp:loop`, `New loop on the latch needle${lw}`, 'the latch needle’s hook has taken the tip of the hairpin and draws it out of the needle’s eye.', null, k);
        } else {
          add(post, `${pre(k)}hp:loop`, `New loop on the latch needle${lw}`, 'the tip of the new hairpin in the latch needle’s hook. At 5 Knit the needle draws back and pulls it through the last loop; at 6 Beat-up the reed carries its pick past that loop to the fell.', null, k);
          if (xS1 < xR) add(alongX(xR, xS1, l2z, x => lerp(nY, yH(x), sstep((x - xS1 - 0.4) / 2)), 0.12), `${pre(k)}hp:leg2`, `New pair: leg 2${lw}`, 'from the hook back toward the needle’s eye.', g, k);
          add(Sc, `${pre(k)}hp:tip`, `Weft through the eye${lw}`, 'the needle withdraws; the weft runs on through its eye, back toward the guide.', g, k);
        }
        if (xM > xl + 0.05) add(alongX(xM, xl, zMinus, () => nY, 0.12), `${pre(k)}hp:leg2b`, `Weft beside the withdrawing needle${lw}`, 'from the eye back beside the blade to the edge.', g, k);
        const last = xM > xl + 0.05 ? V(xl, nY, zMinus(xl)) : U[U.length - 1].clone();
        add(guideFrom(last), `${pre(k)}hp:guide`, `Weft to the guide${lw}`, 'from the needle back out of the shed to the weft guide and the package.', null, k);
      }
      // a yarn that brushes the latch needle (its hook, the latch) is pushed clear of it, along the steel's
      // own distance gradient, as the warps are pushed clear of the wefts (the loop in the throat is clear)
      { const ch2 = chainOf(k), oy = latchY(ch2), oz = st.hookY * K, open = clamp(st.latchOpen), need = ly.fr + CLEAR + 0.005, e = 1e-3;
        const D = (x, y, z) => latchNeedleDist(x - xc, y - oy, z - oz, open);
        for (const pc of pieces.slice(P0)) for (const p of pc.pts) for (let it = 0; it < 3; it++) {
          const d = D(p.x, p.y, p.z); if (d >= need) break;
          const g = V(D(p.x + e, p.y, p.z) - D(p.x - e, p.y, p.z), D(p.x, p.y + e, p.z) - D(p.x, p.y - e, p.z), D(p.x, p.y, p.z + e) - D(p.x, p.y, p.z - e));
          if (g.lengthSq() < 1e-12) break; p.addScaledVector(g.normalize(), need - d);
        } }
      const k1 = ease(seg(sl.th, 150, 168));
      out.layers.push({ k, ly, act, E, thE, xS1, z1, z2, k1, ext: multi ? EXT : 0, caught: sl.caught, from: P0, to: pieces.length, weft: join(...pieces.slice(P0).map(p => p.pts)) });
    }

    // the warp: each end a curve y(z) in its own plane, pushed clear of the wefts and the needles
    const latchOn = st.latch !== false;
    const wH = latchOn ? (st.th < 45 ? st.o : 1) : st.o;
    const warps = [];
    const frOf = k => (C.layers.find(l => l.k === k) || C.layers[0]).fr;
    const pairsAll = st.pairs.map(p => ({ p, ly: C.layers.filter(l => l.owns(p.g)) }));
    for (const e of C.ends) {
      const x = e.x, fr = C.frames[e.frame];
      const fy = lerp(fr.closed, fr.open(st, st.g), st.o), hy = fy + e.eye, hz = fr.z;
      const closedY = fr.closed + e.eye;
      const pg = [];
      // dw2 (one shed per cycle): one point per pick, over or under the doubled pick at its own level
      if (C.shared) for (const p of st.pairs) pg.push({ z: p.y * K + s / 2, v: C.levelOf(p.g) + e.side(st, null, p.g) * (CP + SEP) });
      else for (const { p, ly } of pairsAll) for (const l of ly) {
        if (!e.weaves(l.k)) continue;
        const sd = e.side(st, l.k, p.g), zc = p.y * K + s / 2;
        // a binding warp: one plateau per pair (face and back picks of a pair are stacked at one z)
        if (e.binder) { if (l.k === 'F' && sd > 0) pg.push({ z: zc, v: l.cY + CP }); else if (l.k === 'B' && sd < 0) pg.push({ z: zc, v: l.cY - CP }); else if (!pg.some(q => Math.abs(q.z - zc) < 1e-6)) pg.push({ z: zc, v: 0 }); if (pg.filter(q => Math.abs(q.z - zc) < 1e-6).length > 1) { const keep = pg.filter(q => Math.abs(q.z - zc) < 1e-6 && q.v !== 0); if (keep.length) { for (let i2 = pg.length - 1; i2 >= 0; i2--) if (Math.abs(pg[i2].z - zc) < 1e-6 && pg[i2].v === 0) pg.splice(i2, 1); } } }
        else pg.push({ z: zc, v: l.cY + sd * CP });
      }
      // where an active hairpin lies at this end, for the layers this end weaves
      const hp = [];
      for (const Ly of out.layers) {
        if (!Ly.act || !e.weaves(Ly.k)) continue;
        if (C.shared && hp.length) continue;   // dw2: both blades in one opening, one point above or below both
        let zH;
        if (!Ly.caught) zH = zOn(A, x, A.R);
        else { const a1 = lerp(zPlus(x), Ly.z1, Ly.k1); const a2 = x < Ly.xS1 - 0.7 ? zMinus(x) : lerp(zPlus(x), Ly.z2, sstep((x - Ly.xS1 - 0.25) / 2.5)); zH = (a1 + a2) / 2; }
        const sd = e.side(st, Ly.k, st.g);
        if (e.binder && out.layers.length > 1 && !C.shared) {
          // a binding warp between two blades at once: one height, over the face, under the back, or between
          const old = hp.find(h => Math.abs(h.z - zH) < 0.05);
          const v = Ly.k === 'F' && sd > 0 ? Ly.ly.nY + 0.62 : Ly.k === 'B' && sd < 0 ? Ly.ly.nY - 0.62 : null;
          if (old) { if (v != null) old.v = v; } else hp.push({ z: zH, v: v ?? 0 });
          continue;
        }
        if (C.shared) { const ys = out.layers.map(l2 => l2.ly.nY); hp.push({ z: zH, v: sd > 0 ? Math.max(...ys) + 0.62 : Math.min(...ys) - 0.62 }); continue; }
        hp.push({ z: zH, v: Ly.ly.nY + sd * 0.62 });
      }
      const lead = [[-2, closedY], [hz, hy]];
      const fWith = profile(lead, hp.concat(pg).sort((a, b) => a.z - b.z), 0.55, 2.0, closedY);
      const fWo = profile(lead, pg.slice().sort((a, b) => a.z - b.z), 0.55, 2.0, closedY);
      const obs = [];
      for (const pc of pieces) if (pc.g != null) {
        const side = e.side(st, pc.k, pc.g);
        const c = WR + frOf(pc.k) + CLEAR;
        for (const p of pc.pts) { const dx = p.x - x; if (dx > -c && dx < c) obs.push({ z: p.z, y: p.y, c: Math.sqrt(c * c - dx * dx), side }); }
      }
      // the needles, where they pass this end
      const thx = angOf(A, x);
      for (const Ly of out.layers) {
        const blade0 = Ly.thE - RING_OUT / A.R, bladeBack = blade0 - (BODY + Ly.ext + Ly.ly.lead) / A.R, side = e.side(st, Ly.k, st.g);
        if (thx > bladeBack - 0.02 && thx < blade0 + 0.02) obs.push({ z: zOn(A, x, A.R), y: Ly.ly.nY, c: Math.hypot(BT, BH) + WR + CLEAR, side });
        if (Math.abs(Ly.E.x - x) < RING_OUT + WR + CLEAR) obs.push({ z: Ly.E.z, y: Ly.ly.nY, c: RING_OUT + WR + CLEAR, side });
      }
      const pts = [];
      for (let z = -2; z <= zBottom; z += 0.1) {
        let y = lerp(fWo(z), fWith(z), hp.length ? wH : 0);
        y = pushY(y, z, obs);
        pts.push(V(x, y, z));
      }
      const un = e.side(st, e.layer === 'X' ? 'F' : e.layer, st.g);
      warps.push({ pts, id: e.id, name: e.name, info: e.info(st, un), binder: !!e.binder, mat: e.mat || null, r: WR });
    }
    const solids = [];
    for (const Ly of out.layers) {
      const blade0 = Ly.thE - RING_OUT / A.R, bladeBack = blade0 - (BODY + Ly.ext + Ly.ly.lead) / A.R, nY = Ly.ly.nY, E = Ly.E;
      const bladeDist = p => {
        // the blade, in its own frame: radial and vertical half-sizes, ends at its two angles
        const dx = p.x - A.cx, dz = p.z - A.cz, rr = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
        const dr = Math.abs(rr - A.R) - BT, dy = Math.abs(p.y - nY) - BH;
        let dth = 0; if (th > blade0) dth = (th - blade0) * A.R; else if (th < bladeBack) dth = (bladeBack - th) * A.R;
        if (dth === 0 && dr < 0 && dy < 0) return Math.max(dr, dy);
        return Math.hypot(Math.max(0, dr), Math.max(0, dy), dth);
      };
      const nE = V(Math.cos(Ly.thE), 0, Math.sin(Ly.thE));
      const ringDist = p => { const d = p.clone().sub(E), o2 = d.dot(nE), inp = d.clone().addScaledVector(nE, -o2); return Math.hypot(inp.length() - RING, o2) - RING_T; };
      solids.push({ name: `${Ly.ly.needle} blade`, dist: bladeDist }, { name: `${Ly.ly.needle} eye`, dist: ringDist });
    }
    if (out.layers.length > 1) {
      // the forked needle's bridge, between the two blades at their back end
      const L0 = out.layers[0], L1 = out.layers[1], back = L0.thE - L0.ly.lead / A.R - RING_OUT / A.R - (BODY + L0.ext) / A.R, yTop = L0.ly.nY, yBot = L1.ly.nY;
      solids.push({ name: 'Forked weft needle: bridge', dist: p => {
        const dx = p.x - A.cx, dz = p.z - A.cz, rr = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
        const dr = Math.max(0, Math.abs(rr - A.R) - BT), dy = Math.max(0, Math.max(yBot - p.y, p.y - yTop)), dth = Math.max(0, back - th, th - (back + BRIDGE / A.R)) * A.R;
        return Math.hypot(dr, dy, dth);
      } });
    }
    C.chains.forEach((ch, c) => {
      const oy = latchY(ch), oz = st.hookY * K, open = clamp(st.latchOpen);
      solids.push({ name: C.chains.length > 1 ? `Latch needle ${c + 1}` : 'Latch needle', dist: p => latchNeedleDist(p.x - xc, p.y - oy, p.z - oz, open) });
    });
    out.warps = warps; out.solids = solids;
    out.weft = out.layers[0].weft; out.E = out.layers[0].E; out.thE = out.layers[0].thE;
    return out;
  }

  v.draw = () => {
    const st = v.st; if (!st) return;
    setup(v.mode || 'single');
    tubes.begin();
    C.frames.forEach((fr, f) => { const g2 = parts.frames[f]; g2.position.y = lerp(fr.closed, fr.open(st, st.g), st.o); g2.position.z = fr.z; });
    reed.position.z = st.reedY * K;
    const B = build(st); v.model = B;
    for (const w of B.warps) tubes.tube(w.pts, WR, w.mat === 'back' ? M.back : w.binder ? M.bind : M.warp, { id: w.id, name: w.name, info: w.info }, { capA: true, capB: true });
    // each weft is one yarn drawn in named pieces; each piece overlaps its neighbours by one sample, so
    // the joins are seamless, and only the yarn's two true ends are capped
    for (const Ly of B.layers) {
      const ps = B.pieces.slice(Ly.from, Ly.to), m = Ly.ly.wid === 2 ? M.w2 : M.w1;
      ps.forEach((pc, k) => {
        const a = ps[k - 1], b = ps[k + 1];
        const pts = (a ? [a.pts[a.pts.length - 2]] : []).concat(pc.pts, b ? [b.pts[1]] : []);
        tubes.tube(pts, Ly.ly.fr, m, { id: pc.id, name: pc.name, info: pc.info }, { capA: !a, capB: !b });
      });
      parts.needles[B.layers.indexOf(Ly)].rotation.y = -(Ly.thE - Ly.ly.lead / A.R - thE0);
    }
    C.chains.forEach((ch, c) => {
      // a latch needle stays below its chain, along the edge, hook toward the reed
      const lt = parts.latches[c];
      lt.g.position.set(xc, latchY(ch), st.hookY * K);
      lt.arm.rotation.x = lerp(LN.TH_C, LN.TH_O, clamp(st.latchOpen));
    });
    tubes.end();
    // labels
    const ly0 = B.layers[0];
    v.lab('reed', 'reed', V(xm + W / 2, 2.8, st.reedY * K), 12, -12);
    v.lab('fell', 'fell', V(L.x0 * K - 0.8, 0, F), -16, 10);
    if (!dbl) {
      v.lab('heald', 'heald frames', V(L.x0 * K - 1.5, 2.4 + SHED_H * st.o, L.yH[0] * K), -14, -12);
      v.lab('needle', 'weft needle', onArc(A, B.thE - 8 / A.R), -12, -14);
      v.lab('eye', 'eye', B.E.clone().add(V(0, RING_OUT, 0)), 10, -12);
      v.lab('latch', 'latch needle', V(xc, latchY(C.chains[0]), st.hookY * K + 4), 14, 14);
      if (v.stop !== 'lock') v.lab('chain', 'knitted edge', V(xc, 0, F + 4), 14, 8);
      v.lab('insert', 'insertion edge', V(xl - 1, 0, F + 3.5), -14, 10);
      v.lab('warp', 'warp (petrol)', V(X(L.N - 1), 0.3, L.bottom * K - 3), 14, 10);
      v.lab('weft', 'weft (plum)', V(X(Math.floor(L.N / 2)), 0.2, F + 5.6), 10, 16);
    } else if (C.mode === 'dw1') {
      v.lab('heald', 'heald frames: two eyes per heald', V(L.xLast * K + 1.5, SH2 * 2 + 0.4 + SH2 * st.o, L.yH[0] * K), 12, -12);
      v.lab('n1', 'forked needle, upper blade: upper tape (plum)', onArc(A, B.layers[0].thE - 8 / A.R, A.R, SH2), -12, -14);
      v.lab('n2', 'lower blade: lower tape (indigo)', onArc(A, B.layers[1].thE - 8 / A.R, A.R, -SH2), -12, 16);
      v.lab('c1', 'two knitted edges, one per tape', V(xc, SH2, F + 4), 14, -10);
      v.lab('warp', 'upper and lower ends (petrol)', V(X(L.N - 1), SH2, L.bottom * K - 3), 14, 10);
    } else {
      const shedNow = DW2_PICK(st.g) === 'F' ? 'face' : 'back';
      v.lab('heald', `heald frames: six, one per end of the repeat · this cycle: a ${shedNow} shed`, V(L.xLast * K + 1.5, 6.5, 4.2), 12, -12);
      v.lab('n1', 'forked needle, both blades in one shed · upper blade: plum', onArc(A, B.layers[0].thE - 8 / A.R, A.R, DL), -12, -14);
      v.lab('n2', 'lower blade: indigo', onArc(A, B.layers[1].thE - 8 / A.R, A.R, -DL), -12, 16);
      if (v.stop !== 'lock') v.lab('c1', 'one knitted edge: each loop doubled, both yarns together', V(xc, 0, F + 4), 14, -10);
      v.lab('bind', 'binding ends (light petrol) · back ends (dark petrol)', V(X(5), 0, F + 7.2), 12, 14);
      v.lab('fp', 'face picks', V(X(2), DL, F + 2.2), -12, -12);
      v.lab('bp', 'back picks', V(X(2), -DL, F + 3.6), -12, 14);
    }
    // the lock, named where it is: an older loop's head under the newer loop's legs, its leg over the newer foot
    if (v.stop === 'lock' || v.stop === 'chain' || v.stop === 'latch' || v.stop === 'edge') {
      const ch = C.chains[0], p1 = st.pairs[1], p2 = st.pairs[2];
      if (p1 && p2) {
        const at = (x, z, dy) => V(x, chainY(ch, z) + dy, z);
        v.lab('lk1', 'older loop’s head: over the newer loop’s two legs', at(xc, p2.y * K - LD, CHAIN_H), 16, -16);
        v.lab('lk2', 'newer loop’s foot: over the older loop’s leg', at(xc - 0.95, p1.y * K, CHAIN_H), -16, -14);
        v.lab('lk3', 'each new loop is pulled through the one before', at(xc + 0.32, p1.y * K - 1.4, -CHAIN_H), 18, 18);
      }
    }
    const H = {
      frames: v.frames, stop: v.stop, cam: v.cam.position.toArray(), dist: v.cam.position.distanceTo(v.controls.target),
      needleIn: st.xt * K > xl, tipZ: ly0.E.z, caught: st.caught, hookZ: st.hookY * K, meshes: tubes.meshes.filter(m => m.visible).length, sel: v.sel, hover: v.hover,
      mode: C.mode, active: B.layers.filter(l => l.act).map(l => l.k), ends: B.warps.length, binders: B.warps.filter(w => w.binder).length,
      fork: B.solids.some(o => /bridge/.test(o.name)), chains: C.chains.length,
    };
    hooks[dbl ? `${key}3d` : 'loom3d'] = H;
  };
  // the state on screen: every yarn pair, every yarn against the needles
  const clearanceNow = () => {
    const B = v.model; if (!B) return null;
    const yarns = B.warps.map(w => ({ pts: w.pts, r: WR, name: w.name })).concat(B.layers.map(l => ({ pts: l.weft, r: l.ly.fr, name: l.ly.name })));
    return clearance(yarns, B.solids);
  };
  // test chrome: the screen point of a named part (its middle sample), so a gate can point at it
  const partAt = (id, at = 0.5) => {
    const B = v.model; if (!B) return null;
    const src = B.warps.find(w => w.id === id) || B.pieces.find(p => p.id === id); if (!src) return null;
    const p = src.pts[Math.floor((src.pts.length - 1) * at)].clone().project(v.cam), r = v.host.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, on: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1 };
  };
  // test chrome: how many times each finished chain loop passes through the opening of the one
  // before it (2: both legs), the older back through the newer (0), and two apart (0)
  const lock = () => {
    const B = v.model, st = v.st; if (!B || !st) return null;
    const loopOf = p => { const pc = B.pieces.find(q => new RegExp(`(^|:)link:${p.g}$`).test(q.id)); return pc && pc.pts; };
    const fin = st.pairs.slice(1, 6).map(loopOf).filter(Boolean);
    // fin runs newest first: fin[i] is the newer of each pair, fin[i + 1] the older
    return { next: fin.slice(1).map((older, i) => threads(older, fin[i])), back: fin.slice(1).map((older, i) => threads(fin[i], older)), skip: fin.slice(2).map((L2, i) => threads(fin[i], L2) + threads(L2, fin[i])) };
  };
  // THE HOOK, MEASURED: the yarn nearest the middle of the hook's throat (which piece, how far), and where
  // the old loop's head sits along the needle (its own frame: >= the open latch's end means behind it)
  const throat = () => {
    const B = v.model, st = v.st; if (!B || !st) return null;
    const c = V(xc, latchY(C.chains[0]) + LN.HR, st.hookY * K);
    let best = { d: Infinity, id: null };
    for (const pc of B.pieces) for (const p of pc.pts) { const d = p.distanceTo(c); if (d < best.d) best = { d, id: pc.id }; }
    return { d: +best.d.toFixed(3), id: best.id, heldZ: st.latch ? +((st.held - st.hookY) * K).toFixed(3) : null, latchEnd: +(LN.PIV[1] + LN.LL * Math.abs(Math.cos(LN.TH_O))).toFixed(3) };
  };
  // ON THE NEEDLE, MEASURED: the gap between the latch needle's steel and the nearest knitted-edge loop
  // (any chain loop or the new loop). A loop is on the needle the whole cycle, in the hook or on the
  // stem just behind the latch, so this stays at touching (the push's margin) at every crank angle
  const onNeedle = () => {
    const B = v.model; if (!B) return null;
    const S = B.solids.filter(o => /^Latch needle/.test(o.name));
    let best = { gap: Infinity, id: null };
    for (const pc of B.pieces) if (/link:|hp:loop/.test(pc.id)) for (const p of pc.pts) for (const o of S) { const g = o.dist(p) - (C.layers.find(l => l.k === pc.k) || C.layers[0]).fr; if (g < best.gap) best = { gap: g, id: pc.id }; }
    return { gap: +best.gap.toFixed(3), id: best.id };
  };
  if (dbl) {
    hooks[`${key}Throat`] = throat;
    hooks[`${key}Lock`] = lock;
    hooks[`${key}Draw`] = (st, mode) => { v.st = st; v.mode = mode; v.render(); };
    hooks[`${key}Clearance`] = clearanceNow; hooks[`${key}PartAt`] = partAt; hooks[`${key}View`] = v;
  } else {
    hooks.cycle3d = st => { v.st = st; v.mode = 'single'; v.render(); };
    hooks.loomClearance = clearanceNow; hooks.loomPartAt = partAt; hooks.loomView = v; hooks.loomLock = lock; hooks.loomThroat = throat; hooks.loomOnNeedle = onNeedle;
  }
  return v;
}

// ------------------------------------------------------------------------------------------------
// §07 IN 3D — the band's structure: single weft (one plane) or double weft (the DW2 model: doubled
// picks, face and back in turn; face, back and binding ends), density, insertions laid, a woven loop. Built by the same rule as
// the loom: picks straight with a crimp, every warp a curve pushed clear of the picks near it. At
// the highest density the yarns are drawn a little thinner, so the binding warp still fits between
// two face picks rather than through them.
// ------------------------------------------------------------------------------------------------
export function mountBand3D(el, hooks) {
  const host = el.querySelector('[data-nw3d-view="band"]'); if (!host) return null;
  el.querySelector('.nw3d')?.removeAttribute('hidden');
  const stops = {
    whole: { name: 'Three-quarter', pos: [-9, 9, 15], target: [4.5, 0, 7] },
    side: { name: 'Side: the planes', pos: [-12, 0.4, 7], target: [4.5, 0, 7] },
    face: { name: 'Face from above', pos: [4.5, 15, 7.01], target: [4.5, 0, 7] },
    back: { name: 'Back from below', pos: [4.5, -15, 7.01], target: [4.5, 0, 7] },
    bind: { name: 'Close on a binding end', pos: [-1.5, 2.8, 5.6], target: [2.4, 0, 5.2] },
    cross: { name: 'Cut end-on, close', pos: [-4.5, 0.5, 4.6], target: [2.2, 0, 4.6] },
    foot: { name: 'Loop foot: the layers lock', pos: [-2.6, 3.2, 3.2], target: [2.6, 0, 4.2], at: () => { const B = v.model; return B && B.loop ? { pos: [-2.4, 3.4, B.loop.a - 1.6], target: [2.6, 0.2, B.loop.a + 0.4] } : {}; } },
  };
  const v = makeView(host, { stops, start: 'whole', fov: 34, minDist: 0.5, ghosts: [{ k: 'warp', name: 'Warp' }, { k: 'bind', name: 'Binding ends' }, { k: 'w1', name: 'Plum weft' }, { k: 'w2', name: 'Indigo weft' }] });
  const P = pal();
  const bindCol = new THREE.Color(P.warp).lerp(new THREE.Color(P.ink), 0.38).getStyle();
  const backCol = new THREE.Color(P.warp).lerp(new THREE.Color('#000000'), 0.32).getStyle();
  const MM = {}, M = { warp: mat(MM, 'warp', P.warp), back: mat(MM, 'back', backCol, { grp: 'warp' }), w1: mat(MM, 'w1', P.w1), w2: mat(MM, 'w2', P.w2), bind: mat(MM, 'bind', bindCol) };
  const tubes = pool(v.scene);
  v.pickables = () => tubes.visible();
  function build(s0) {
    if (s0.mode === 'dw') return buildDW(s0);
    const dw = false, d = s0.d * 0.05, sc = Math.min(1, d / 1.2), s = 0.3;
    const rp = 0.13 * sc, rw = 0.12 * sc, cw = 0.07 * sc, A = 0.24 * sc, g = 0;
    const NE = 8, pitch = 1.1, len = 14, nIns = Math.floor(len / d);
    const W = (NE - 1) * pitch;
    const upOf = (e, i) => ((i + e) % 2 ? -1 : 1);                       // the end over (+1) or under (-1) insertion i
    const picks = [];
    for (let i = 0; i < nIns; i++) {
      if (i >= s0.n) continue;
      for (const [leg, z] of [[1, i * d], [2, i * d + s]]) {
        const yf = x => {
          const f = x / pitch, e0 = clamp(Math.floor(f), 0, NE - 1), e1 = clamp(e0 + 1, 0, NE - 1), t = clamp(f - Math.floor(f));
          const a = -upOf(e0, i) * cw, b = -upOf(e1, i) * cw; return a + (b - a) * (1 - Math.cos(Math.PI * t)) / 2;
        };
        picks.push({ pts: alongX(-0.6, W + 0.6, () => z, yf, 0.08), r: rp, plane: 'S', i, wid: 1, id: `pick:S:${i}:${leg}`, name: `Pick ${2 * i + leg} (weft 1, plum)`, info: 'every pick lies in this one plane; the warp interlaces up and down round it.' });
      }
    }
    const warps = [];
    const PL = s / 2 + rp + 0.05;
    for (let e = 0; e < NE; e++) {
      const groups = [];
      for (let i = 0; i < nIns; i++) if (i < s0.n) groups.push({ z: i * d + s / 2, v: upOf(e, i) * A });
      const f = profile([[-1, groups.length ? groups[0].v : 0]], groups, PL, 1.6, 0);
      const obs = [];
      for (const pk of picks) { const side = upOf(e, pk.i), cc = rw + pk.r + 0.03; for (const p of pk.pts) { const dx = p.x - e * pitch; if (dx > -cc && dx < cc) obs.push({ z: p.z, y: p.y, c: Math.sqrt(cc * cc - dx * dx), side }); } }
      const pts = []; for (let z = -1; z <= len + 1; z += 0.04) pts.push(V(e * pitch, pushY(f(z), z, obs), z));
      warps.push({ pts, r: rw, id: `s:end:${e}`, name: `Warp end ${e + 1}`, info: 'over one insertion, under the next: one weave round one plane of picks.', bind: false });
    }
    return { picks, warps, binders: 0, dw, W, g, loop: null, A, feet: [] };
  }
  // DOUBLE WEFT (the DW2 model, reading (b)): one doubled pick per insertion, the upper blade's yarn
  // (plum) over the lower blade's (indigo), each a hairpin; face and back picks in turn along the band;
  // the six-end repeat across it (two repeats). In a woven loop the face ends go with the lifted face
  // picks and the back and binding ends stay with the base; at each foot of the loop the binding ends
  // cross over the face pick again, which ties the loop back into the strap.
  function buildDW(s0) {
    const d = s0.d * 0.05, sc = Math.min(1, d / 1.2), s = 0.3;
    const rp = 0.13 * sc, rp2 = rp * 0.72, pl = rp2 + 0.012, rw = 0.12 * sc, cw = 0.06 * sc, g = 0.62, Ab = pl + rp2 + rw + 0.06, A = Ab;
    const NE = 12, pitch = 0.75, len = 14, nIns = Math.floor(len / d), W = (NE - 1) * pitch;
    const loop = s0.loop ? { a: 3 * d, b: 3 * d + 5.5 * d, H: 2.2 } : null;
    const lift = z => (loop && z > loop.a && z < loop.b ? loop.H * Math.sin(Math.PI * (z - loop.a) / (loop.b - loop.a)) : 0);
    const isF = i => DW2_PICK(i) === 'F', zOf = i => i * d + s / 2;
    const inLoopI = i => loop && zOf(i) > loop.a && zOf(i) < loop.b;
    const yc = i => (isF(i) ? g + lift(zOf(i)) : -g);
    const endOf = e => dw2EndAt(e);
    // the face picks just outside the loop: its feet
    const feet = new Set();
    if (loop) for (let i = 0; i < nIns; i++) if (isF(i) && !inLoopI(i) && (inLoopI(i + 1) || inLoopI(i - 1) || inLoopI(i + 2) || inLoopI(i - 2))) feet.add(i);
    // where end e sits against pick i: +1 over, -1 under, 0 not woven with it (the loop)
    const sideAt = (e, i) => {
      const E = endOf(e), F = isF(i);
      if (inLoopI(i)) { if (E.kind === 'A' && !F) return 1; if (E.kind !== 'A' && F) return -1; }
      if (E.kind === 'C' && feet.has(i)) return 1;
      return dw2Over(E, i) ? 1 : -1;
    };
    const woven = (e, i) => !(inLoopI(i) && ((endOf(e).kind === 'A') !== isF(i)));
    const picks = [];
    for (let i = 0; i < nIns; i++) {
      if (i >= s0.n) continue;
      const F = isF(i);
      for (const [leg, z] of [[1, i * d], [2, i * d + s]]) for (const [wid, dy, who] of [[1, pl, 'upper blade’s yarn (plum)'], [2, -pl, 'lower blade’s yarn (indigo)']]) {
        const y0 = yc(i) + dy;
        const yf = x => {
          // past the outer ends the crimp holds the outer end's value (no jump at the edge)
          const f = clamp(x / pitch, 0, NE - 1), e0 = Math.min(Math.floor(f), NE - 1), e1 = Math.min(e0 + 1, NE - 1), t = f - e0;
          const a = woven(e0, i) ? -sideAt(e0, i) * cw : 0, b = woven(e1, i) ? -sideAt(e1, i) * cw : 0; return y0 + a + (b - a) * (1 - Math.cos(Math.PI * t)) / 2;
        };
        picks.push({ pts: alongX(-0.6, W + 0.6, () => z, yf, 0.08), r: rp2, plane: F ? 'F' : 'B', i, wid, id: `pick:${F ? 'F' : 'B'}:${i}:${leg}:${wid}`,
          name: `${F ? 'Face' : 'Back'} pick ${i + 1}, leg ${leg}: ${who}`,
          info: `one doubled pick: both blades of the forked needle went into one ${F ? 'face' : 'back'} shed together, so the plum and the indigo yarn lie side by side in the ${F ? 'face' : 'back'} layer. The next insertion goes into the other layer.` });
      }
    }
    const warps = [];
    const PL = s / 2 + rp2 + 0.05;
    for (let e = 0; e < NE; e++) {
      const E = endOf(e), Kd = DW2_KINDS[E.kind], x = e * pitch, groups = [];
      for (let i = 0; i < nIns; i++) { if (i >= s0.n || !woven(e, i)) continue; groups.push({ z: zOf(i), v: yc(i) + sideAt(e, i) * Ab }); }
      const f = profile([[-1, groups.length ? groups[0].v : 0]], groups, PL, 1.6, 0);
      const obs = [];
      for (const pk of picks) { const side = sideAt(e, pk.i), cc = rw + pk.r + 0.03; for (const p of pk.pts) { const dx = p.x - x; if (dx > -cc && dx < cc) obs.push({ z: p.z, y: p.y, c: Math.sqrt(cc * cc - dx * dx), side }); } }
      const pts = []; for (let z = -1; z <= len + 1; z += 0.04) pts.push(V(x, pushY(f(z), z, obs), z));
      const nm = `${Kd.name[0].toUpperCase()}${Kd.name.slice(1)} ${E.id}${E.kind === 'C' ? ' (light petrol)' : E.kind === 'B' ? ' (dark petrol)' : ' (petrol)'}`;
      warps.push({ pts, r: rw, id: `${E.id}:end:${e}`, name: nm, info: `${Kd.info}${loop ? (E.kind === 'A' ? ' In the loop it goes up with the face picks.' : E.kind === 'C' ? ' Inside the loop it stays in the base; at each foot it crosses over the face pick again, and that ties the loop back into the strap.' : ' Inside the loop it stays in the base.') : ''}`, bind: E.kind === 'C', back: E.kind === 'B' });
    }
    return { picks, warps, binders: warps.filter(w => w.bind).length, dw: true, W, g, loop, A, feet: [...feet].map(zOf) };
  }
  v.draw = () => {
    const s0 = v.s; if (!s0) return;
    tubes.begin();
    const B = build(s0); v.model = B;
    for (const pk of B.picks) tubes.tube(pk.pts, pk.r, pk.wid === 2 ? M.w2 : M.w1, { id: pk.id, name: pk.name, info: pk.info }, { capA: true, capB: true });
    for (const w of B.warps) tubes.tube(w.pts, w.r, w.bind ? M.bind : w.back ? M.back : M.warp, { id: w.id, name: w.name, info: w.info }, { capA: true, capB: true });
    tubes.end();
    const dw = B.dw, g = B.g, W = B.W;
    v.lab('a', dw ? 'face picks: each doubled, plum (upper blade) + indigo (lower)' : 'every pick in one plane (weft 1, plum)', V(W + 0.6, dw ? g : 0, 1), 12, -12);
    if (dw) { v.lab('b', 'back picks, in turn with the face picks', V(W + 0.6, -g, 1.6), 12, 16); v.lab('c', 'binding ends (light petrol) · back ends (dark petrol)', V(2 * 0.75, 0, 2.6), -14, -18); }
    v.lab('w', dw ? 'face ends (petrol)' : 'warp (petrol)', V(0, dw ? g + B.A : B.A, 9), -12, -14);
    if (B.loop) {
      v.lab('l', 'woven loop: face layer leaves the strap', V(W / 2, g + B.loop.H + 0.4, (B.loop.a + B.loop.b) / 2), 10, -14);
      if (B.feet.length) v.lab('ft', 'binding ends cross here: the loop is tied back in', V(2 * 0.75, g + 0.4, B.feet[0]), -14, -16);
    }
    hooks.band3d = { frames: v.frames, stop: v.stop, cam: v.cam.position.toArray(), mode: s0.mode, picks: B.picks.length, binders: B.binders, loop: !!B.loop, sel: v.sel };
  };
  hooks.planes3d = s => { v.s = s; v.render(); };
  hooks.bandClearance = () => { const B = v.model; if (!B) return null; return clearance(B.picks.map(p => ({ pts: p.pts, r: p.r, name: p.name })).concat(B.warps.map(w => ({ pts: w.pts, r: w.r, name: w.name })))); };
  hooks.bandPartAt = (id, at = 0.5) => {
    const B = v.model; if (!B) return null;
    const src = B.warps.find(w => w.id === id) || B.picks.find(p => p.id === id); if (!src) return null;
    const p = src.pts[Math.floor((src.pts.length - 1) * at)].clone().project(v.cam), r = v.host.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, on: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1 };
  };
  hooks.bandView = v;
  return v;
}
