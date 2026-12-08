// narrow-webbing-3d.js — the 3D views of Field Notes No. 11, "Pick by Pick" (/narrow-webbing.html).
// Loaded on demand by narrow-webbing.js, only when the browser has WebGL; without it every figure
// keeps its 2D drawing and nothing is logged. three.js comes from the repo's vendored copy through
// the page's import map, as on the knitting page.
//
// ONE MODEL. Nothing here keeps its own idea of the weaving. The loom view is drawn from the very
// state the 2D drawings use: cycleState() in narrow-webbing-engine.js, handed over by Animation 1's
// player on every frame (scrubber, stage buttons and Play all reach it). The band view is drawn
// from Animation 4's own state (single / double weft, density, insertions laid, the loop).
// COORDINATES: X = the engine's top-view x / 10 (across the tape), Z = the engine's top-view y / 10
// (back of the machine at Z = 0, take-off toward +Z), Y = up out of the cloth (the side slice's
// vertical).
//
// THE WEFT NEEDLE swings on an arc, as it does on the machine: its tip runs on a circle through the
// rest position outside the tape and the full insertion over the latch needle, bowing toward the
// reed in between, and the needle itself is curved to that circle, so its whole body follows the
// tip through the shed. The tip's position across the tape is the engine's xt.
//
// COLOUR (the page's key, DESIGN.md rule 6): warp petrol; weft 1 plum, solid; weft 2 indigo, drawn
// as a DASHED tube; binding warp petrol, dashed; elastic dashed. Steel parts are neutral. Every view
// names its parts in words, so colour is never the only cue. Colours are read from the page's own
// tokens, so the 3D cannot drift from the 2D.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, lerp, ease, seg } from './knitting-machines.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const K = 0.1;                                   // engine px -> scene units
const tok = (name, fb) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fb; };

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
const mat = (MATS, key, color, o = {}) => (MATS[key] ??= new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, emissive: new THREE.Color(color), emissiveIntensity: o.glow ?? 0.14, transparent: o.op != null, opacity: o.op ?? 1 }));

// ------------------------------------------------------------------------------------------------
// ONE VIEW: a WebGL canvas, a label layer, orbit (drag), zoom (wheel / pinch), pan (right drag or
// two fingers), named camera stops the camera flies to, and Reset.
// ------------------------------------------------------------------------------------------------
function makeView(host, o) {
  const canvas = host.querySelector('canvas'), svg = host.querySelector('svg.nw3d__labels');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(new THREE.Color(pal().ground), 1);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(o.fov || 32, 1.6, 0.05, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223030, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-20, 40, 30); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.55); rim.position.set(25, 15, -30); scene.add(rim);
  const controls = new OrbitControls(cam, canvas);
  controls.enableDamping = false; controls.enableZoom = true; controls.enablePan = true; controls.zoomToCursor = true;
  controls.minDistance = o.minDist || 1.5; controls.maxDistance = o.maxDist || 160;
  const v = { host, scene, cam, controls, renderer, frames: 0, flying: null, draw: null, labels: [] };
  // a camera move made here is not the visitor's: it must not clear the stop it is flying to
  let selfMove = false;
  const upd = () => { selfMove = true; controls.update(); selfMove = false; };
  const setStop = s => { cam.position.copy(V(...s.pos)); controls.target.copy(V(...s.target)); upd(); };
  v.go = (name, instant) => {
    const s = o.stops[name]; if (!s) return;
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
    const tx = clamp(sx + dx, 4, v.cw - 4), ty = clamp(sy + dy, 12, v.ch - 4);
    L.c.setAttribute('cx', sx); L.c.setAttribute('cy', sy);
    L.l.setAttribute('x1', sx); L.l.setAttribute('y1', sy); L.l.setAttribute('x2', tx); L.l.setAttribute('y2', ty + (dy < 0 ? 3 : -10));
    L.t.setAttribute('x', tx); L.t.setAttribute('y', ty); L.t.setAttribute('text-anchor', dx < 0 ? 'end' : 'start');
  };
  v.render = () => {
    if (!v.cw && !v.resize()) return;
    for (const L of Object.values(LAB)) L.used = false;
    v.draw && v.draw(v);
    for (const L of Object.values(LAB)) if (!L.used) L.g.style.display = 'none';
    renderer.render(scene, cam); v.frames++;
  };
  controls.addEventListener('change', () => { if (!selfMove) { v.stop = null; cancelAnimationFrame(v.flying); } v.render(); });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (v.resize()) v.render(); }).observe(host);
  v.resize(); setStop(o.stops[o.start]); v.stop = o.start;
  // the stop buttons and Reset
  const bar = host.parentElement.querySelector('[data-nw3d-stops]');
  if (bar) {
    bar.innerHTML = Object.entries(o.stops).map(([k, s]) => `<button type="button" class="km-btn" data-nw3d-stop="${k}" aria-pressed="${k === o.start}">${s.name}</button>`).join('');
    bar.addEventListener('click', e => { const b = e.target.closest('[data-nw3d-stop]'); if (!b) return; v.go(b.dataset.nw3dStop); bar.querySelectorAll('[data-nw3d-stop]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  }
  const lb = host.parentElement.querySelector('[data-nw3d-labels]');
  if (lb) lb.addEventListener('click', () => { v.showLabels = v.showLabels === false; lb.setAttribute('aria-pressed', String(v.showLabels !== false)); v.render(); });
  return v;
}

// ------------------------------------------------------------------------------------------------
// YARN: a tube through points; a dashed yarn is the same tube cut into runs with gaps
// ------------------------------------------------------------------------------------------------
class Poly extends THREE.Curve {
  constructor(pts) { super(); this.p = pts; const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1])); this.L = L; this.T = L[L.length - 1] || 1; }
  getPoint(t, out = new THREE.Vector3()) {
    const d = t * this.T, L = this.L; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
    const k = (d - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]); return out.copy(this.p[i - 1]).lerp(this.p[i], clamp(k));
  }
}
function smoothPts(pts, n = 6) {
  if (pts.length < 3) return pts;
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return c.getPoints(Math.max(8, pts.length * n));
}
// a pool of meshes: geometry rebuilt in place each frame, meshes reused
function pool(scene) {
  const all = []; let used = 0;
  return {
    begin() { used = 0; },
    tube(pts, r, material, o = {}) {
      if (pts.length < 2) return;
      const sp = o.raw ? pts : smoothPts(pts, o.k || 6);
      const runs = [];
      if (o.dash) {
        const c = new Poly(sp), on = o.dash[0], off = o.dash[1];
        for (let d = 0; d < c.T; d += on + off) { const a = d / c.T, b = Math.min(1, (d + on) / c.T); const q = []; for (let j = 0; j <= 4; j++) q.push(c.getPoint(lerp(a, b, j / 4))); runs.push(q); }
      } else runs.push(sp);
      for (const run of runs) {
        let m = all[used];
        if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), material); scene.add(m); all.push(m); }
        m.geometry.dispose();
        m.geometry = new THREE.TubeGeometry(new Poly(run), Math.max(2, Math.ceil(run.length * 1.2)), r, 7, false);
        m.material = material; m.visible = true; m.userData = o.data || {}; used++;
      }
    },
    end() { for (let i = used; i < all.length; i++) all[i].visible = false; },
    meshes: all,
  };
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 1 IN 3D — the loom
// ------------------------------------------------------------------------------------------------
const WR = 0.3, FR = 0.25;                       // warp and weft radius: the legs of a pair (0.7 apart) just clear each other
const SHED_H = 3.2;                              // a frame's lift at the heald, either way
function needleArc(L) {
  // the circle through the rest tip and the full-insertion tip, bowing SAG toward the reed between
  const xa = L.xOut * K, xb = L.xIn * K, z = L.Ys * K - (L.s * K) / 2, sag = 2.1;
  const half = (xb - xa) / 2, R = (half * half + sag * sag) / (2 * sag);
  return { cx: (xa + xb) / 2, cz: z - sag + R, R, z };
}
const arcZ = (A, x) => A.cz - Math.sqrt(Math.max(0, A.R * A.R - (x - A.cx) ** 2));

export function mountLoom3D(el, L, hooks) {
  const host = el.querySelector('[data-nw3d-view="loom"]'); if (!host) return null;
  el.querySelector('.nw3d')?.removeAttribute('hidden');
  const xm = (L.x0 + L.xLast) / 2 * K, F = L.F * K, Ys = L.Ys * K;
  const stops = {
    whole: { name: 'Whole loom', pos: [xm - 26, 24, F + 30], target: [xm, 0, F - 4] },
    needle: { name: 'Weft needle in the shed', pos: [xm - 5, 7.5, Ys + 9], target: [xm, 0, Ys - 1] },
    latch: { name: 'Latch needle, knitted edge', pos: [L.xL * K + 7, 6.5, F + 9], target: [L.xL * K - 1, 0, F + 1.5] },
    insertion: { name: 'Insertion edge', pos: [L.x0 * K - 7, 5.5, F + 7], target: [L.x0 * K + 1, 0, F + 1.5] },
    reed: { name: 'Reed and fell', pos: [xm + 9, 8, F + 9], target: [xm, 0, F - 2] },
    shed: { name: 'Shed from the side', pos: [L.x0 * K - 26, 2.5, 13], target: [xm, 0, 13] },
  };
  const v = makeView(host, { stops, start: 'whole', fov: 30, minDist: 2 });
  const P = pal(), S = v.scene;
  const MM = {}, M = { warp: mat(MM, 'warp', P.warp), w1: mat(MM, 'w1', P.w1), steel: mat(MM, 'steel', P.steel, { metal: 0.55, rough: 0.35, glow: 0.05 }), dark: mat(MM, 'dark', P.steelDark, { metal: 0.5, rough: 0.4, glow: 0.04 }), frame: mat(MM, 'frame', P.frame, { glow: 0.05 }), rail: mat(MM, 'rail', P.rail, { metal: 0.4, rough: 0.5, glow: 0.05 }), hole: mat(MM, 'hole', P.ground, { glow: 0 }) };
  // static parts: the reed (rails and dents), the heald frames, the cloth's take-off plate edge
  const reed = new THREE.Group(); S.add(reed);
  const W = (L.xLast - L.x0) * K + 3.6;
  for (const y of [-2.4, 2.4]) { const r = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.35, 0.5), M.rail); r.position.set(xm, y, 0); reed.add(r); }
  for (let i = 0; i <= L.N; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.07, 4.8, 0.42), M.steel); d.position.set((L.x0 + (i - 0.5) * L.P) * K, 0, 0); reed.add(d); }
  const frames = [0, 1].map(f => {
    const g = new THREE.Group(); S.add(g);
    for (const y of [-1.9, 1.9]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.32, 0.32), M.frame); bar.position.set(xm, y, 0); g.add(bar); }
    for (let i = f; i < L.N; i += 2) {
      const wire = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.8, 0.06), M.dark); wire.position.set((L.x0 + i * L.P) * K, 0, 0); g.add(wire);
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 14), M.steel); eye.position.set((L.x0 + i * L.P) * K, 0, 0); g.add(eye);
    }
    g.position.z = L.yH[f] * K; return g;
  });
  // the weft needle: a flat blade curved to its arc, with an eye at the tip
  const A = needleArc(L), blade = 0.42, thick = 0.13, bodyLen = 26;
  const needle = new THREE.Group(); S.add(needle);
  const needleBody = new THREE.Mesh(new THREE.BufferGeometry(), M.steel); needle.add(needleBody);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 14), M.hole); eye.rotation.x = Math.PI / 2; needle.add(eye);
  const setNeedle = xt => {
    // the body: points on the circle from the tip back along the arc
    const thT = Math.atan2(arcZ(A, xt) - A.cz, xt - A.cx), dth = bodyLen / A.R;
    const pts = []; for (let k = 0; k <= 24; k++) { const th = thT - dth * (k / 24); pts.push(V(A.cx + A.R * Math.cos(th), 0, A.cz + A.R * Math.sin(th))); }
    needleBody.geometry.dispose();
    const shape = new THREE.Shape(); shape.moveTo(-blade / 2, -thick / 2); shape.lineTo(blade / 2, -thick / 2); shape.lineTo(blade / 2, thick / 2); shape.lineTo(-blade / 2, thick / 2);
    needleBody.geometry = new THREE.ExtrudeGeometry(shape, { steps: 24, bevelEnabled: false, extrudePath: new THREE.CatmullRomCurve3(pts) });
    const tip = pts[0], back = pts[2];
    eye.position.copy(tip.clone().lerp(back, 0.25)); eye.position.y = 0;
    return { tip, pts };
  };
  // the latch needle: shank along Z, hook facing the reed, latch on a rivet
  const latchN = new THREE.Group(); S.add(latchN);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 9, 10), M.steel); shank.rotation.x = Math.PI / 2; shank.position.z = 4.5 + 0.35; latchN.add(shank);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 16, Math.PI * 1.15), M.steel); hook.rotation.y = Math.PI / 2; hook.rotation.z = -Math.PI * 0.55; hook.position.set(0, 0.5, 0.25); latchN.add(hook);
  const latchArm = new THREE.Group(); latchArm.position.set(0, 0.12, 1.35); latchN.add(latchArm);
  const latchBlade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.15), M.dark); latchBlade.position.z = -0.55; latchArm.add(latchBlade);
  const spoon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M.dark); spoon.scale.set(0.7, 0.45, 1); spoon.position.z = -1.12; latchArm.add(spoon);
  const tubes = pool(S);
  const X = i => (L.x0 + i * L.P) * K;
  v.draw = () => {
    const st = v.st; if (!st) return;
    tubes.begin();
    const oy = SHED_H * st.o;
    // heald frames rise and fall with the shed (frame f carries ends f, f+2, ...)
    frames.forEach((g, f) => { const up = st.up(f, st.g); g.position.y = (up ? 1 : -1) * oy; g.position.z = L.yH[f] * K; });
    reed.position.z = st.reedY * K;
    // WARP: from the back, through its heald, to the fell, then through the woven pairs
    const A2 = FR + WR + 0.04;
    for (let i = 0; i < L.N; i++) {
      const up = st.up(i, st.g), hz = L.yH[i % 2] * K, hy = (up ? 1 : -1) * oy;
      const pts = [V(X(i), 0, -2), V(X(i), hy, hz)];
      // a straight sheet from the heald to the fell: sample it so the shed reads as two flat sheets
      const fellZ = (st.pairs.length ? st.pairs[0].y : L.F) * K;
      for (let k = 1; k <= 4; k++) { const z = lerp(hz, fellZ, k / 5); pts.push(V(X(i), lerp(hy, 0, k / 5), z)); }
      const cloth = [];
      if (st.hairpin && st.legs2 < L.F - 1 && st.tip.x > L.x0 + i * L.P - 4) { /* the hairpin in the shed is not yet beaten: the end passes straight */ }
      for (const p of st.pairs) { const cz = (p.y + L.s / 2) * K; cloth.push(V(X(i), 0, cz - L.Q * K / 2), V(X(i), (st.up(i, p.g) ? 1 : -1) * A2, cz)); }
      cloth.sort((a, b) => a.z - b.z);
      // the shed is two flat sheets: straight from the back to the heald and from the heald to the fell
      tubes.tube([pts[0], pts[1], V(X(i), 0, fellZ)], WR, M.warp, { raw: true, data: { end: i } });
      // in the cloth the end bends over and under the beaten pairs
      tubes.tube([V(X(i), 0, fellZ)].concat(cloth.filter(q => q.z > fellZ + 0.01), [V(X(i), 0, L.bottom * K + 3)]), WR, M.warp, { k: 4 });
    }
    // WEFT already woven: each pair, two legs; turns at the insertion edge; chain links at the far edge
    const xl = L.xl * K, xR = L.xR * K, xLn = L.xL * K, s = L.s * K;
    for (const p of st.pairs) for (const z of [p.y * K, p.y * K + s]) {
      const pts = [V(xl, 0, z)];
      for (let i = 0; i < L.N; i++) pts.push(V(X(i), (st.up(i, p.g) ? -1 : 1) * 0.05, z));
      pts.push(V(xR, 0, z)); tubes.tube(pts, FR, M.w1, { k: 3, data: { pick: p.g } });
    }
    for (let k = 0; k + 1 < st.pairs.length; k++) {
      const nw = st.pairs[k], ol = st.pairs[k + 1], a = ol.y * K, b = nw.y * K + s;
      tubes.tube([V(xl, 0, a), V(xl - 0.8, 0, a + 0.1), V(xl - 1.0, 0, (a + b) / 2), V(xl - 0.8, 0, b - 0.1), V(xl, 0, b)], FR, M.w1);
    }
    const link = (yTop, y2, yHead, k) => {
      const lift = k % 2 ? 0.12 : -0.12, o = xLn + 0.7, i = xLn - 0.7;
      return [V(xR, 0, yTop), V(o - 0.3, lift, yTop + 0.1), V(o, lift, yTop + 0.8), V(o, lift, yHead - 0.6), V(xLn, -lift, yHead), V(i, lift, yHead - 0.6), V(i, lift, y2 + 0.6), V(xR + 0.3, 0, y2 - 0.05), V(xR, 0, y2)];
    };
    st.pairs.forEach((p, k) => tubes.tube(link(p.y * K, p.y * K + s, (p.y + L.Q + L.s + 8) * K, k), FR, M.w1, { data: { link: p.g } }));
    // THE HAIRPIN in progress, and the needle
    const nd = setNeedle(st.xt * K);
    needle.visible = true;
    const inShed = st.xt * K > xl;
    if (st.hairpin) {
      const y2 = st.legs2 * K, y1 = y2 + s;
      const arcness = st.caught ? 1 - ease(seg(st.th, 160, 230)) : 1;
      const xEnd = st.caught ? xR : Math.min(st.tip.x * K, xR);
      const legPts = zOff => { const q = []; for (let k = 0; k <= 16; k++) { const x = lerp(xl, xEnd, k / 16), za = arcZ(A, x) + zOff, zs = (zOff < 0 ? y2 : y1); q.push(V(x, 0, lerp(zs, za, arcness * (st.beaten ? 0 : 1)))); } return q; };
      const l2 = legPts(-s / 2), l1 = legPts(s / 2);
      tubes.tube(l2, FR, M.w1, { raw: true, data: { leg: 2 } }); tubes.tube(l1, FR, M.w1, { raw: true, data: { leg: 1 } });
      if (st.caught) {
        // the tip, pulled round the latch needle's hook into the new chain link
        tubes.tube(link(l2[16].z, l1[16].z, st.hookY * K, st.pairs.length), FR, M.w1, { data: { link: 'new' } });
      } else {
        // the tip of the loop wraps the needle's eye
        const t0 = l2[16], t1 = l1[16]; tubes.tube([t0, V(xEnd + 0.35, 0, (t0.z + t1.z) / 2), t1], FR, M.w1);
      }
      // the leg running back to the weft guide, outside the tape
      tubes.tube([l2[0], V(xl - 2.2, 0.4, l2[0].z - 0.4), V(L.G[0] * K - 1, 0.8, L.G[1] * K)], FR * 0.85, M.w1);
    }
    // the latch needle
    latchN.position.set(xLn, -0.62, st.hookY * K);   // the shank runs just under the chain; the hook reaches up to the weft
    latchArm.rotation.x = lerp(0.05, -2.6, clamp(st.latchOpen));
    tubes.end();
    // labels
    v.lab('reed', 'reed', V(xm + W / 2, 2.6, st.reedY * K), 12, -12);
    v.lab('heald', 'heald frames', V(L.x0 * K - 1.5, 2.1 + SHED_H * st.o, L.yH[0] * K), -14, -12);
    v.lab('fell', 'fell', V(L.x0 * K - 0.8, 0, F), -16, 10);
    v.lab('needle', 'weft needle', nd.pts[8], -12, -14);
    v.lab('latch', 'latch needle', V(xLn, 0.4, st.hookY * K + 3), -14, -14);
    v.lab('chain', 'knitted edge', V(xLn, 0, F + 4), 14, 8);
    v.lab('insert', 'insertion edge', V(xl - 1, 0, F + 3.5), -14, 10);
    v.lab('warp', 'warp (petrol)', V(X(L.N - 1), 0.3, L.bottom * K - 3), 14, 10);
    v.lab('weft', 'weft (plum)', V(X(Math.floor(L.N / 2)), 0.2, F + 5.6), 10, 16);
    hooks.loom3d = { frames: v.frames, stop: v.stop, cam: v.cam.position.toArray(), dist: v.cam.position.distanceTo(v.controls.target), needleIn: inShed, tipZ: nd.tip.z, caught: st.caught, hookZ: st.hookY * K, meshes: tubes.meshes.filter(m => m.visible).length };
  };
  hooks.cycle3d = st => { v.st = st; v.render(); };
  el.querySelector('[data-nw3d-reset]')?.addEventListener('click', () => { v.go('whole'); el.querySelectorAll('[data-nw3d-stop]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.nw3dStop === 'whole'))); });
  return v;
}

// ------------------------------------------------------------------------------------------------
// §07 IN 3D — the band's structure: single weft (one plane) or double weft (face and back picks,
// face, back and binding warps), density, insertions laid, a woven loop
// ------------------------------------------------------------------------------------------------
export function mountBand3D(el, hooks) {
  const host = el.querySelector('[data-nw3d-view="band"]'); if (!host) return null;
  el.querySelector('.nw3d')?.removeAttribute('hidden');
  const stops = {
    whole: { name: 'Three-quarter', pos: [-9, 9, 15], target: [4.5, 0, 7] },
    side: { name: 'Side: the planes', pos: [-12, 0.4, 7], target: [4.5, 0, 7] },
    face: { name: 'Face from above', pos: [4.5, 15, 7.01], target: [4.5, 0, 7] },
    back: { name: 'Back from below', pos: [4.5, -15, 7.01], target: [4.5, 0, 7] },
    bind: { name: 'Close on a binding warp', pos: [-1.5, 2.8, 5.6], target: [2.4, 0, 5.2] },
  };
  const v = makeView(host, { stops, start: 'whole', fov: 34, minDist: 1 });
  const P = pal();
  const MM = {}, M = { warp: mat(MM, 'warp', P.warp), w1: mat(MM, 'w1', P.w1), w2: mat(MM, 'w2', P.w2) };
  const tubes = pool(v.scene);
  v.draw = () => {
    const s0 = v.s; if (!s0) return;
    tubes.begin();
    const dw = s0.mode === 'dw', d = s0.d * 0.05, s = 0.3, NE = dw ? 6 : 8, pitch = dw ? 1.5 : 1.1;
    const len = 14, nIns = Math.floor(len / d), g = dw ? 0.62 : 0, A = 0.36;
    const loop = dw && s0.loop ? { a: 3 * d, b: 3 * d + 5.5 * d, H: 2.2 } : null;
    const lift = z => (loop && z > loop.a && z < loop.b ? loop.H * Math.sin(Math.PI * (z - loop.a) / (loop.b - loop.a)) : 0);
    const shown = (k, i) => (dw ? 2 * i + (k === 'B' ? 1 : 0) : i) < s0.n;
    const planes = dw ? [{ k: 'F', y: g, off: 0, m: M.w1 }, { k: 'B', y: -g, off: d / 2, m: M.w2, dash: [0.28, 0.16] }] : [{ k: 'S', y: 0, off: 0, m: M.w1 }];
    const W = (NE - 1) * pitch + (dw ? pitch / 2 : 0);
    let picks = 0;
    for (const pl of planes) for (let i = 0; i < nIns; i++) {
      if (!shown(pl.k, i)) continue;
      const z0 = pl.off + i * d;
      for (const z of [z0, z0 + s]) {
        const y = pl.y + (pl.k !== 'B' ? lift(z + s / 2) : 0);
        tubes.tube([V(-0.6, y, z), V(W + 0.6, y, z)], 0.13, pl.m, { raw: true, dash: pl.dash, data: { plane: pl.k } }); picks++;
      }
    }
    // warp ends
    const endPts = (x, yc, off, ph, isF) => {
      const pts = [V(x, yc, -1)];
      for (let i = 0; i < nIns; i++) { const zc = off + i * d + s / 2, l = isF ? lift(zc) : 0; pts.push(V(x, yc + (isF ? lift(zc - d / 2) : 0), zc - d / 2 + 0.001), V(x, yc + l + ((i + ph) % 2 ? -A : A), zc)); }
      pts.push(V(x, yc, len + 1)); return pts;
    };
    let binders = 0;
    if (!dw) for (let e = 0; e < NE; e++) tubes.tube(endPts(e * pitch, 0, 0, e, true), 0.12, M.warp, { k: 3, data: { end: 'S' } });
    else {
      for (let e = 0; e < NE; e++) {
        tubes.tube(endPts(e * pitch, g, 0, e, true), 0.12, M.warp, { k: 3, data: { end: 'F' } });
        tubes.tube(endPts(e * pitch + pitch / 2, -g, d / 2, e, false), 0.12, M.warp, { k: 3, data: { end: 'B' } });
      }
      // binding warps, between ends 1/2 and 3/4: over a face pick, down, under a back pick, up
      for (const [bx, ph] of [[pitch * 1.25, 0], [pitch * 3.25, 2]]) {
        const pts = [V(bx, 0, -1)];
        for (let i = 0; i < nIns; i++) {
          const zf = i * d + s / 2, zb = zf + d / 2, inLoop = loop && zf > loop.a - d && zf < loop.b + d;
          if ((i + ph) % 4 === 0 && !inLoop) pts.push(V(bx, g + A, zf));
          else if ((i + ph) % 4 === 2 && !inLoop) pts.push(V(bx, -g - A, zb));
          else pts.push(V(bx, 0, zf));
        }
        pts.push(V(bx, 0, len + 1));
        tubes.tube(pts, 0.12, M.warp, { k: 3, dash: [0.34, 0.18], data: { end: 'bind' } }); binders++;
      }
    }
    tubes.end();
    v.lab('a', dw ? 'face picks (weft 1, plum)' : 'every pick in one plane (weft 1, plum)', V(W + 0.6, dw ? g : 0, 1), 12, -12);
    if (dw) { v.lab('b', 'back picks (weft 2, indigo, dashed)', V(W + 0.6, -g, 1.6), 12, 16); v.lab('c', 'binding warp (dashed)', V(pitch * 1.25, 0, 2.6), -14, -18); }
    v.lab('w', dw ? 'face warp · back warp (petrol)' : 'warp (petrol)', V(0, dw ? g + A : A, 9), -12, -14);
    if (loop) v.lab('l', 'woven loop: face layer leaves the strap', V(W / 2, g + loop.H + 0.4, (loop.a + loop.b) / 2), 10, -14);
    hooks.band3d = { frames: v.frames, stop: v.stop, cam: v.cam.position.toArray(), mode: s0.mode, picks, binders, loop: !!loop };
  };
  hooks.planes3d = s => { v.s = s; v.render(); };
  hooks.bandView = v;
  el.querySelector('[data-nw3d-reset]')?.addEventListener('click', () => { v.go('whole'); el.querySelectorAll('[data-nw3d-stop]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.nw3dStop === 'whole'))); });
  return v;
}
