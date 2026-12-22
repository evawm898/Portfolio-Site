// knit3d.js — PROTOTYPE (working sheet, not shipped): Animation 1, the knit cycle, in 3D.
//
// What it draws, in millimetres, at 5 gauge (5.08 mm needle pitch):
//   · the FRONT BED of a flat V-bed machine, tilted 45° as on the machine, cut open at the gap.
//     Its trick walls end in the knock-over edge (the verge); the fabric hangs straight down the gap.
//   · eleven latch needles in their tricks (the middle seven on screen), each with a hook, a latch on a
//     rivet, and a butt. A needle only ever slides along its trick.
//   · the yarn as a tube: the course being knit (new yarn), the course held on the needles (old loop)
//     and the fabric below. Every loop is built from the same parts (head, legs, sinker loop) so a
//     loop keeps its identity as it moves from the carrier, into the hook, through the old loop and
//     down into the fabric.
//
// THE PHYSICS THAT DRIVES IT (not keyframes):
//   · the take-down holds every held loop at the verge, so when a needle moves the loop slides along it;
//   · the latch angle is set by contact with that loop: the loop pushes it open on the way up and
//     shut on the way down (Spencer, Knitting Technology, 3rd ed., §3.3; Stoll training, p. 14);
//   · the loop is knocked over when the hook's front passes below it;
//   · the hook draws the new yarn down through the old loop, and the sinker loops catch on the verge.
// The needle's height through the cycle is the live page's own timing (STAGES and the cycleState
// profile in knitting-machines.js), so this model and Animation 1 agree on when each stage happens.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STAGES, clamp, lerp, ease, seg } from '../../knitting-machines.js';

// ---- dimensions (mm) ----------------------------------------------------------------------------
const P = 5.08;               // needle pitch, 5 gauge
const RY = 0.45;              // yarn radius
const UV = 0.6;               // where the take-down holds a loop: 0.6 mm past the verge
const NC = 0.55;              // hook-interior centre, above the stem's top face
const RH = 0.77, RW = 0.22;   // hook centreline radius, hook wire radius
const HOOK_FRONT = RH + RW;   // hook's front, ahead of the hook-interior centre
const TIP = { u: UV - RH, n: NC - 0.2 };          // the hook's point (rest position)
const PIV = { u: UV - 6.27, n: 0.15 };            // the latch rivet (rest position)
const LATCH_L = Math.hypot(TIP.u - PIV.u, TIP.n - PIV.n);
const A_CLOSED = Math.atan2(TIP.n - PIV.n, TIP.u - PIV.u);
const A_OPEN = Math.PI - 0.14;                    // lying back along the stem, spoon end raised
const SPOON_END = PIV.u + LATCH_L * Math.cos(A_OPEN);
const STEM_H = 1.6, STEM_W = 0.7;
// needle travel from rest (mm along the trick)
const E_CLEAR = (UV - SPOON_END) + 0.9;           // the loop ends 0.9 mm below the open spoon
const E_LATCH = UV - PIV.u;                       // the loop at the rivet
const E_KNOCK = -(HOOK_FRONT + RY + 0.2);         // the hook's front just below the held loop
const E_LOW = -3.4;                               // stitch depth set by the stitch cam
const HC = 3.9;                                   // course spacing in the fabric
const NW = 11, MID = 5;                           // needles drawn; the middle one is "the" needle
const XS = Array.from({ length: NW }, (_, i) => (i - MID) * P);
const LAID_BACK = 2.4;                            // the carrier lays yarn this far behind the hook

// ---- frames: needle frame (x, u along the trick toward the gap, n out of the bed) -> world --------
const S45 = Math.SQRT1_2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NF = (x, u, n) => V(x, (u + n) * S45, (n - u) * S45);
const W0 = 1.0;                                   // the fabric plane, just inside the gap
const FP = (x, d, w) => V(x, -d, -(W0 + w));      // fabric plane: d down the gap, w toward the back
const BASIS = new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, S45, -S45), V(0, S45, S45));

// ---- the needle's motion (the live page's cycle timing) -----------------------------------------
function needleE(t) {
  if (t < 0.10) return 0;
  if (t < 0.32) return lerp(0, E_CLEAR, ease(seg(t, 0.10, 0.32)));
  if (t < 0.48) return E_CLEAR;
  if (t < 0.62) return lerp(E_CLEAR, E_LATCH, seg(t, 0.48, 0.62));
  if (t < 0.74) return lerp(E_LATCH, E_KNOCK, seg(t, 0.62, 0.74));
  if (t < 0.86) return lerp(E_KNOCK, E_LOW, ease(seg(t, 0.74, 0.86)));
  return lerp(E_LOW, 0, ease(seg(t, 0.86, 1)));
}

// where the held loop sits on the needle, and the latch angle its contact sets.
// ul = the loop's position in the needle's own (rest) coordinates.
function heldLoop(t, e) {
  const ul = UV - e;
  const rising = t <= 0.48;
  const yarnTop = 2 * RY + 0.12;                  // the latch's underside rests on the yarn's top
  const pushed = d => Math.atan2(yarnTop - PIV.n, d);
  let mode = 'in', alpha = A_CLOSED, crest = NC;
  if (t < 0.10 || t >= 0.86) return { mode: t < 0.10 ? 'hook' : 'off', alpha: A_CLOSED, crest: t < 0.10 ? NC : 0.3, ul };
  if (rising) {
    crest = ul > TIP.u ? NC : RY;
    if (ul >= PIV.u) alpha = ul > TIP.u ? A_CLOSED : Math.max(A_CLOSED, pushed(ul - PIV.u));
    else alpha = Math.min(A_OPEN, Math.PI - pushed(PIV.u - ul));
    if (ul > TIP.u) mode = 'hook';
  } else {
    if (ul < PIV.u) { alpha = Math.min(A_OPEN, Math.PI - pushed(PIV.u - ul)); crest = RY; }
    else {
      // past the rivet the latch flips shut and the loop rides on its back, then over the hook
      alpha = lerp(Math.PI / 2, A_CLOSED, clamp((ul - PIV.u) / 0.6));
      mode = 'out';
      const latchTop = PIV.n + (ul - PIV.u) * Math.tan(A_CLOSED) + 0.24;
      const dh = ul - UV;                         // distance from the hook-interior centre
      const hookTop = Math.abs(dh) < HOOK_FRONT ? NC + Math.sqrt(HOOK_FRONT ** 2 - dh * dh) : -9;
      crest = Math.max(latchTop, hookTop) + RY;
      if (ul > UV + HOOK_FRONT + 0.25) { mode = 'off'; crest = 0.3; }
    }
  }
  return { mode, alpha, crest, ul };
}

// ---- geometry of loops --------------------------------------------------------------------------
// a loop head draped across a needle at bed position u, crest height n (needle frame)
const headOnNeedle = (x, u, crest, hw = 0.42) => [
  NF(x - hw - RY * 0.9, u, crest - 1.15), NF(x - hw * 0.85, u, crest - 0.3), NF(x, u, crest),
  NF(x + hw * 0.85, u, crest - 0.3), NF(x + hw + RY * 0.9, u, crest - 1.15)];
// a loop head lying through a hook (or across the stem, before the hook takes it): runs along x
const headInHook = (x, u, n) => [
  NF(x - 0.95, u - 0.25, n - 0.55), NF(x - 0.45, u, n - 0.05), NF(x, u, n + 0.02),
  NF(x + 0.45, u, n - 0.05), NF(x + 0.95, u - 0.25, n - 0.55)];
// a loop head in the fabric, d down the gap
const headFabric = (x, d) => [
  FP(x - 1.05, d + 0.55, 0), FP(x - 0.8, d - 0.2, RY), FP(x, d - 0.5, RY), FP(x + 0.8, d - 0.2, RY), FP(x + 1.05, d + 0.55, 0)];
// where the course above passes through a loop
const thruFabric = (x, d) => ({ L: FP(x - 0.45, d - 0.15, -RY), R: FP(x + 0.45, d - 0.15, -RY) });
const thruOnVerge = x => ({ L: NF(x - 0.3, UV, -0.6), R: NF(x + 0.3, UV, -0.6) });
const lerpPts = (A, B, k) => A.map((a, i) => a.clone().lerp(B[i], k));
const lerpThru = (A, B, k) => ({ L: A.L.clone().lerp(B.L, k), R: A.R.clone().lerp(B.R, k) });
// a sinker loop between two wales
const sinkerFabric = (xm, d) => [FP(xm - 0.9, d - 0.25, RY * 0.9), FP(xm, d + 0.1, RY), FP(xm + 0.9, d - 0.25, RY * 0.9)];
const CORNER = (xm) => [NF(xm - 0.9, 0.35, RY + 0.05), NF(xm, 0.55, RY + 0.25), NF(xm + 0.9, 0.35, RY + 0.05)];

// ---- the scene ----------------------------------------------------------------------------------
export function mount(root, opts = {}) {
  const css = getComputedStyle(document.documentElement);
  const tok = (n, f) => (css.getPropertyValue(n).trim() || f);
  const COL = {
    ground: tok('--color-ground', '#060707'), new: tok('--color-plum', '#a98cc8'), old: tok('--color-mint', '#b3dbb4'),
    fab: '#8d9594', steel: '#c3cacc', bed: '#2b3133', carrier: '#c9cfcf',
  };
  const canvas = root.querySelector('[data-k3-main] canvas'), canvas2 = root.querySelector('[data-k3-sec] canvas'), canvas3 = root.querySelector('[data-k3-under] canvas');
  const mkR = c => { const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: !!opts.shots }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); return r; };
  const renderer = mkR(canvas), renderer2 = mkR(canvas2), renderer3 = mkR(canvas3);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.ground);
  scene.fog = new THREE.Fog(COL.ground, 60, 120);
  const camera = new THREE.PerspectiveCamera(30, 16 / 10, 0.5, 400);
  // the section: looking along the needle row from the right, cut just past the middle needle
  const cam2 = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  cam2.position.set(80, 1, -2); cam2.lookAt(0, 1, -2);
  // the fabric seen from under the gap, looking up at the knock-over edge
  const cam3 = new THREE.PerspectiveCamera(22, 16 / 4.6, 0.5, 400);
  cam3.position.set(4, -11, -34); cam3.lookAt(0, -2.2, -1.5);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  controls.minDistance = 8; controls.maxDistance = 140;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223030, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(30, 60, 40); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.6); rim.position.set(-40, 20, -50); scene.add(rim);
  renderer2.clippingPlanes = [new THREE.Plane(V(-1, 0, 0), 0.47)];   // the cut, just past the middle needle

  const steel = new THREE.MeshStandardMaterial({ color: COL.steel, metalness: 0.45, roughness: 0.5 });
  const latchMat = new THREE.MeshStandardMaterial({ color: '#eef2f2', metalness: 0.3, roughness: 0.4, emissive: '#3a4446' });
  const bedMat = new THREE.MeshStandardMaterial({ color: COL.bed, metalness: 0.3, roughness: 0.6, transparent: true, opacity: 1 });
  const capMat = new THREE.MeshBasicMaterial({ color: '#1b2021', side: THREE.DoubleSide });
  const yarnMat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0 });

  // the front bed: trick walls ending at the verge, a floor under the tricks, cut square at the gap
  const bed = new THREE.Group(); bed.matrixAutoUpdate = false; bed.matrix.copy(BASIS); scene.add(bed);
  const toLocal = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1); // (u,n,x) -> (x,u,n)
  const prism = (pts, x0, w) => {
    const sh = new THREE.Shape(pts.map(([u, n]) => new THREE.Vector2(u, n)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    g.applyMatrix4(toLocal); g.translate(x0, 0, 0); return g;
  };
  const LEN = 30;
  for (let i = -1; i < NW; i++) {
    const a = (i < 0 ? XS[0] - P : XS[i]) + STEM_W / 2 + 0.18, b = (i + 1 < NW ? XS[i + 1] : XS[NW - 1] + P) - STEM_W / 2 - 0.18;
    bed.add(new THREE.Mesh(prism([[0, 0], [-LEN, 0], [-LEN, -5], [-5, -5]], a, b - a), bedMat));
  }
  bed.add(new THREE.Mesh(prism([[-STEM_H, -STEM_H], [-LEN, -STEM_H], [-LEN, -5], [-5, -5]], XS[0] - P, XS[NW - 1] - XS[0] + 2 * P), bedMat));
  const capShape = new THREE.Shape([[-STEM_H, -STEM_H], [-LEN, -STEM_H], [-LEN, -5], [-5, -5]].map(([u, n]) => new THREE.Vector2(u, n)));
  const capGeo = new THREE.ShapeGeometry(capShape); capGeo.applyMatrix4(toLocal); capGeo.translate(0.46, 0, 0);
  const cap = new THREE.Mesh(capGeo, capMat); cap.visible = false; bed.add(cap);
  // the back bed, as a ghost (toggle): the front bed mirrored across the gap, offset half a pitch
  const GAP = 3.2;
  const back = new THREE.Group(); back.matrixAutoUpdate = false;
  back.matrix.copy(new THREE.Matrix4().makeTranslation(P / 2, 0, -GAP).multiply(new THREE.Matrix4().makeScale(1, 1, -1)).multiply(BASIS));
  const ghost = new THREE.MeshStandardMaterial({ color: COL.bed, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  for (const m of bed.children) if (m !== cap) back.add(new THREE.Mesh(m.geometry, ghost));
  back.visible = false; scene.add(back);

  // one needle, built in its own frame (x, u, n) at rest; moved along its trick by e
  const hookCurve = new THREE.CatmullRomCurve3([
    ...Array.from({ length: 15 }, (_, k) => { const a = -Math.PI / 2 + (k / 14) * 1.5 * Math.PI; return V(0, UV + RH * Math.cos(a), NC + RH * Math.sin(a)); }),
    V(0, TIP.u, TIP.n)]);
  const hookGeo = new THREE.TubeGeometry(hookCurve, 40, RW, 10, false);
  // the stem, tapering into the hook at its front (the needle's neck)
  const stemGeo = prism([[UV + 0.05, 0], [UV - 46, 0], [UV - 46, -STEM_H], [UV - 1.6, -STEM_H], [UV + 0.05, -0.35]], -STEM_W / 2, STEM_W);
  const buttGeo = new THREE.BoxGeometry(STEM_W, 3, 2.6); buttGeo.translate(0, UV - 34, 1.0);
  const latchGeo = new THREE.BoxGeometry(0.5, LATCH_L - 0.3, 0.22); latchGeo.translate(0, (LATCH_L - 0.3) / 2, 0);
  const spoonGeo = new THREE.SphereGeometry(0.42, 16, 10); spoonGeo.scale(1.05, 1.35, 0.55); spoonGeo.translate(0, LATCH_L - 0.25, 0.04);
  const rivetGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.95, 12); rivetGeo.rotateZ(Math.PI / 2);
  const needles = XS.map(x => {
    const g = new THREE.Group(); g.matrixAutoUpdate = false;
    g.add(new THREE.Mesh(stemGeo, steel), new THREE.Mesh(hookGeo, steel), new THREE.Mesh(buttGeo, steel));
    const r = new THREE.Mesh(rivetGeo, steel); r.position.set(0, PIV.u, PIV.n); g.add(r);
    const latch = new THREE.Group(); latch.position.set(0, PIV.u, PIV.n);
    latch.add(new THREE.Mesh(latchGeo, latchMat), new THREE.Mesh(spoonGeo, latchMat)); g.add(latch);
    scene.add(g);
    return { g, latch, x };
  });
  const placeNeedle = (nd, e, alpha) => {
    nd.g.matrix.copy(BASIS).setPosition(V(nd.x, 0, 0).add(NF(0, e, 0)));
    nd.latch.rotation.x = alpha;
  };

  // the carrier: a rod hanging from the rail, the yarn leaving through its tip
  const carrier = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 26, 16), new THREE.MeshStandardMaterial({ color: COL.carrier, metalness: 0.5, roughness: 0.4 }));
  rod.position.y = 15.5; carrier.add(rod);
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3, 16), rod.material); nozzle.rotation.x = Math.PI; nozzle.position.y = 1.5; carrier.add(nozzle);
  scene.add(carrier);
  const TIPY = 12.0, TIPZ = -9.6;

  // yarn meshes, rebuilt every frame from the model
  const mats = { new: yarnMat(COL.new), old: yarnMat(COL.old), fab: [0, 1, 2, 3, 4].map(k => yarnMat(new THREE.Color(COL.fab).multiplyScalar(1 - k * 0.12))) };
  const tubes = {};
  const setTube = (name, pts, mat) => {
    let m = tubes[name];
    if (!m) { m = tubes[name] = new THREE.Mesh(undefined, mat); scene.add(m); }
    m.material = mat;
    if (m.geometry) m.geometry.dispose();
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    m.geometry = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 7), RY, 9, false);
  };

  // ---- the model at time g (passes; one pass = one course) ----------------------------------------
  const state = { stagger: false };
  function model(g) {
    const pass = Math.floor(g), t = g - pass, dir = pass % 2 === 0 ? 1 : -1;
    const order = i => dir > 0 ? i : NW - 1 - i;
    const delta = state.stagger ? 0.04 : 0, dur = 1 - (NW - 1) * delta;
    const tau = XS.map((_, i) => clamp((t - order(i) * delta) / dur));
    // the carrier crosses needle i at feedT[i]
    const feedT = XS.map((_, i) => state.stagger ? order(i) * delta + 0.40 * dur : 0.27 + 0.26 * (order(i) + 3) / (NW + 5));
    const xAt = tt => {               // carrier x at time tt
      if (state.stagger) return XS[order(0)] + dir * ((tt - 0.40 * dur) / delta) * P;
      const a = XS[0] - 3 * P, b = XS[NW - 1] + 3 * P;
      return dir > 0 ? lerp(a, b, seg(tt, 0.27, 0.53)) : lerp(b, a, seg(tt, 0.27, 0.53));
    };
    const cx = xAt(t);
    const W = XS.map((x, i) => {
      const e = needleE(tau[i]);
      const held = heldLoop(tau[i], e);
      const k = ease(seg(tau[i], 0.86, 1));           // take-down for this wale
      const Cu = UV + e;                               // hook interior along the trick
      const fed = t >= feedT[i];
      const laidU = UV + E_CLEAR - LAID_BACK;
      const inHook = Cu <= laidU;
      return { x, i, tau: tau[i], e, held, k, Cu, fed, newU: Math.min(Cu, laidU), newN: inHook ? NC : RY + 0.05, inHook, knocked: held.mode === 'off' };
    });
    return { pass, t, dir, W, cx, tau };
  }

  function build(M) {
    const { W, dir, t } = M;
    // --- fabric courses (age 2..6): head at depth (age-1+k)·HC
    const depth = (age, w) => (age - 1 + w.k) * HC;
    const fabricCourse = age => {
      const pts = [];
      W.forEach((w, i) => {
        const d = depth(age, w), db = depth(age + 1, w);
        const xm = w.x - P / 2, kk = i > 0 ? (W[i - 1].k + w.k) / 2 : w.k;
        const s = sinkerFabric(xm, (age + kk) * HC + 0.6);
        pts.push(...s);
        legsAndHead(pts, headFabric(w.x, d), thruFabric(w.x, db), s, null);
      });
      const last = W[NW - 1], s = sinkerFabric(last.x + P / 2, (age + last.k) * HC + 0.6);
      pts.push(...s);
      return pts;
    };
    // the held course: on the needles, then knocked over, then taken down into the fabric
    const oldHead = w => {
      const h = w.held;
      if (h.mode === 'hook') return headInHook(w.x, w.Cu, NC);
      if (h.mode === 'off') return lerpPts(headOnNeedle(w.x, UV, 0.3, 0.32), headFabric(w.x, HC), w.k);
      return headOnNeedle(w.x, UV, h.crest);
    };
    const oldThru = w => lerpThru(thruOnVerge(w.x), thruFabric(w.x, HC), w.k);
    const oldCourse = () => {
      const pts = [];
      W.forEach((w, i) => {
        const kk = i > 0 ? (W[i - 1].k + w.k) / 2 : w.k;
        const s = sinkerFabric(w.x - P / 2, (1 + kk) * HC + 0.6);
        pts.push(...s);
        legsAndHead(pts, oldHead(w), thruFabric(w.x, (1 + w.k) * HC), s, null);
      });
      pts.push(...sinkerFabric(W[NW - 1].x + P / 2, (1 + W[NW - 1].k) * HC + 0.6));
      return pts;
    };
    // the new course: only the wales the carrier has passed, then up to the carrier
    const newHead = w => headInHook(w.x, w.newU, w.newN);
    const newSinker = (a, b) => {
      const xm = (a.x + b.x) / 2;
      const hA = newHead(a), hB = newHead(b);
      const mid = hA[4].clone().lerp(hB[0], 0.5); mid.y -= 0.6;
      const sag = [hA[4].clone().lerp(mid, 0.5), mid, mid.clone().lerp(hB[0], 0.5)];
      const lowest = Math.min(a.Cu, b.Cu);
      const wc = ease(clamp((UV + 3.0 - lowest) / 3.0));
      const kk = (a.k + b.k) / 2;
      const verge = lerpPts(CORNER(xm), sinkerFabric(xm, HC * kk + 0.6), kk);
      return lerpPts(sag, verge, wc);
    };
    const fed = W.filter(w => w.fed);
    const newPts = [];
    if (fed.length) {
      const seq = fed;                              // contiguous, ascending x
      // the edge the pass started from: the yarn comes in from the previous course
      if (dir > 0) newPts.push(...newSinker({ ...seq[0], x: seq[0].x - P }, seq[0]).map(p => p.clone().setX(p.x)));
      seq.forEach((w, j) => {
        if (j > 0) newPts.push(...newSinker(seq[j - 1], w));
        const thru = w.knocked ? oldThru(w) : null;
        legsAndHead(newPts, newHead(w), thru, null, null);
      });
      if (dir < 0) newPts.push(...newSinker(seq[seq.length - 1], { ...seq[seq.length - 1], x: seq[seq.length - 1].x + P }));
    }
    const tip = V(M.cx, TIPY, TIPZ);
    if (dir > 0) newPts.push(tip, V(M.cx, 40, TIPZ));
    else newPts.unshift(V(M.cx, 40, TIPZ), tip);
    if (!fed.length) newPts.splice(dir > 0 ? 0 : newPts.length, 0, ...(dir > 0 ? [V(XS[0] - 4 * P, TIPY - 1, TIPZ)] : [V(XS[NW - 1] + 4 * P, TIPY - 1, TIPZ)]));
    const m = W[MID];
    return { fabric: [2, 3, 4, 5, 6].map(fabricCourse), old: oldCourse(), nw: newPts, oldCrest: oldHead(m)[2], oldHead4: oldHead(m)[3], newCrest: m.fed ? newHead(m)[2] : null };
  }
  // left leg (through the loop below) -> head -> right leg
  function legsAndHead(pts, head, thru, sNext) {
    if (thru) {
      pts.push(thru.L.clone().add(V(-0.75, 0.35, -0.35)), thru.L);
      pts.push(head[0].clone().lerp(thru.L, 0.45).add(V(0, 0, 0.25)));
    }
    pts.push(...head);
    if (thru) {
      pts.push(head[4].clone().lerp(thru.R, 0.45).add(V(0, 0, 0.25)));
      pts.push(thru.R, thru.R.clone().add(V(0.75, 0.35, -0.35)));
    }
  }

  // ---- labels ---------------------------------------------------------------------------------
  const svgs = { main: root.querySelector('[data-k3-main] svg'), sec: root.querySelector('[data-k3-sec] svg'), under: root.querySelector('[data-k3-under] svg') };
  const which = id => id.startsWith('s:') ? 'sec' : id.startsWith('u:') ? 'under' : 'main';
  const LAB = {};
  const label = (id, text, cls) => {
    if (LAB[id]) return LAB[id];
    const svg = svgs[which(id)];
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'k3-lab ' + (cls || ''));
    g.innerHTML = `<line/><circle r="2.6"/><text>${text}</text>`; svg.appendChild(g);
    return (LAB[id] = { g, line: g.querySelector('line'), dot: g.querySelector('circle'), txt: g.querySelector('text') });
  };
  const CAMS = { main: camera, sec: cam2, under: cam3 };
  const project = (p, view) => { const svg = svgs[view]; const v = p.clone().project(CAMS[view]); return { x: (v.x + 1) / 2 * svg.clientWidth, y: (1 - v.y) / 2 * svg.clientHeight, on: v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02 }; };
  function placeLabel(id, text, p, dx, dy, show, cls) {
    const L = label(id, text, cls);
    const s = project(p, which(id));
    const vis = show && state.labels && s.on;
    L.g.style.display = vis ? '' : 'none';
    if (!vis) return;
    const sc = clamp(svgs[which(id)].clientWidth / 560, 0.5, 1);   // shorter leaders on small panels
    const tx = s.x + dx * sc, ty = s.y + dy * sc;
    L.dot.setAttribute('cx', s.x); L.dot.setAttribute('cy', s.y);
    L.line.setAttribute('x1', s.x); L.line.setAttribute('y1', s.y); L.line.setAttribute('x2', tx); L.line.setAttribute('y2', ty + (dy < 0 ? 4 : -12));
    L.txt.setAttribute('x', tx); L.txt.setAttribute('y', ty); L.txt.setAttribute('text-anchor', dx < 0 ? 'end' : 'start');
  }

  // ---- render a moment --------------------------------------------------------------------------
  const caption = root.querySelector('[data-k3-caption]');
  const stageEls = [...root.querySelectorAll('[data-k3-stage]')];
  const scrub = root.querySelector('[data-k3-scrub]');
  let lastStage = -1;
  function draw(g) {
    const M = model(g);
    M.W.forEach((w, i) => placeNeedle(needles[i], w.e, w.held.alpha));
    carrier.position.set(M.cx, TIPY, TIPZ);
    const Y = build(M);
    // colours hand over at the end of a pass: the new course becomes the held course
    const hand = ease(seg(M.t, 0.975, 1));
    mats.new.color.set(COL.new).lerp(new THREE.Color(COL.old), hand);
    mats.old.color.set(COL.old).lerp(new THREE.Color(COL.fab), hand);
    setTube('new', Y.nw, mats.new);
    setTube('old', Y.old, mats.old);
    Y.fabric.forEach((pts, k) => setTube('fab' + k, pts, mats.fab[k]));
    // labels on the middle needle
    const w = M.W[MID], h = w.held, sec = state.view === 'section';
    const dxs = sec ? 1 : 1;
    placeLabel('old', 'old loop', Y.oldCrest, -70 * dxs, 54, true, 'is-old');
    placeLabel('new', 'new yarn', Y.newCrest || V(M.cx, TIPY + 8, TIPZ), -80, -46, w.fed || Math.abs(M.cx) < 4 * P, 'is-new');
    const ln = NF(0, PIV.u + w.e, PIV.n).add(V(w.x, 0, 0));
    const lm = ln.clone().add(NF(0, Math.cos(h.alpha) * LATCH_L * 0.6, Math.sin(h.alpha) * LATCH_L * 0.6));
    const lat = h.alpha < A_CLOSED + 0.08 ? 'latch: shut' : h.alpha > A_OPEN - 0.08 ? 'latch: open' : (w.tau < 0.48 ? 'latch: opening' : 'latch: closing');
    placeLabel('latch', 'latch', lm, 60, -40, true);
    LAB.latch.txt.textContent = lat;
    placeLabel('hook', 'hook', NF(w.x, UV + w.e + 0.2, NC + RH + RW), 64, -64, true);
    placeLabel('verge', 'knock-over edge', NF(w.x + P / 2 + 1.4, 0, 0), 80, 70, true);
    placeLabel('carrier', 'carrier', V(M.cx, TIPY + 14, TIPZ), 26, -8, Math.abs(M.cx) < 4.2 * P);

    // the section's own labels
    placeLabel('s:bed', 'needle bed, cut open', NF(0, -6, -4.5), -10, 52, true);
    placeLabel('s:needle', 'needle', NF(0, Math.max(UV + w.e - 22, -12), -0.3), 10, -60, true);
    placeLabel('s:verge', 'knock-over edge', NF(0, -0.2, -0.2), 40, 74, true);
    placeLabel('s:gap', 'fabric, down the gap', FP(0, 2.6 * HC, RY), 34, 16, true);
    placeLabel('s:old', 'old loop', Y.oldCrest, 36, -22, true, 'is-old');
    placeLabel('u:old', 'old loop', Y.oldHead4 || Y.oldCrest, 60, 44, true, 'is-old');
    placeLabel('u:new', 'new yarn', w.fed ? NF(w.x - 0.6, w.newU, w.newN - 0.3) : V(0, TIPY, TIPZ), -70, -36, w.fed, 'is-new');
    placeLabel('u:fab', 'fabric', FP(w.x - 2 * P, 1.7 * HC, -RY), -30, 26, true);
    placeLabel('s:new', 'new yarn', Y.newCrest || V(0, TIPY, TIPZ), -86, -30, w.fed, 'is-new');
    // the stage of the middle needle
    const st = STAGES.findIndex(s => w.tau < s.b);
    const si = st < 0 ? STAGES.length - 1 : st;
    if (si !== lastStage) {
      lastStage = si;
      stageEls.forEach((el, k) => el.classList.toggle('is-on', k === si));
      if (caption) caption.innerHTML = CAPTIONS[si];
    }
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(M.t * 1000));
    bedMat.opacity = 0.9; cap.visible = false;
    renderer.render(scene, camera);
    bedMat.opacity = 1; cap.visible = true;
    renderer2.render(scene, cam2);
    bedMat.opacity = 1; cap.visible = false;
    renderer3.render(scene, cam3);
  }

  // ---- views ------------------------------------------------------------------------------------
  const VIEWS = {
    three: { pos: V(17, 24, 27), tgt: V(0, 2.6, -2.6) },
    wide: { pos: V(34, 36, 54), tgt: V(0, 0, -2) },
    below: { pos: V(16, -6, -34), tgt: V(0, 0.5, -2) },
  };
  function setView(name) {
    const v = VIEWS[name]; state.view = name;
    camera.position.copy(v.pos); controls.target.copy(v.tgt); controls.update();
    root.querySelectorAll('[data-k3-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k3View === name)));
  }

  // ---- playback ---------------------------------------------------------------------------------
  state.labels = true; state.speed = 1; state.playing = !matchMedia('(prefers-reduced-motion: reduce)').matches && !opts.shots;
  let g = opts.start ?? 0.03, last = performance.now();
  const PASS_SECONDS = 16;
  function resize() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    svgs.main.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    const r2 = canvas2.getBoundingClientRect();
    renderer2.setSize(r2.width, r2.height, false);
    const half = 12.5, asp = r2.width / r2.height;      // section frame: 25 mm tall
    cam2.left = -half * asp; cam2.right = half * asp; cam2.top = half; cam2.bottom = -half;
    cam2.position.set(80, -0.5, -3); cam2.lookAt(0, -0.5, -3); cam2.updateProjectionMatrix();
    svgs.sec.setAttribute('viewBox', `0 0 ${r2.width} ${r2.height}`);
    const r3 = canvas3.getBoundingClientRect();
    renderer3.setSize(r3.width, r3.height, false);
    cam3.aspect = r3.width / r3.height; cam3.updateProjectionMatrix();
    svgs.under.setAttribute('viewBox', `0 0 ${r3.width} ${r3.height}`);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); ro.observe(canvas2); ro.observe(canvas3);
  resize(); setView(opts.view || 'three');
  // runs only while on screen
  let onScreen = true, rafId = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (state.playing) g += dt * state.speed / PASS_SECONDS;
    controls.update();
    draw(g);
    rafId = !opts.shots && onScreen ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(es => {
    onScreen = es[0].isIntersecting;
    if (onScreen && !rafId && !opts.shots) { last = performance.now(); rafId = requestAnimationFrame(frame); }
  }).observe(root);
  rafId = requestAnimationFrame(frame);

  // ---- controls ---------------------------------------------------------------------------------
  const playBtn = root.querySelector('[data-k3-play]');
  const syncPlay = () => { if (playBtn) { playBtn.textContent = state.playing ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', String(state.playing)); } };
  syncPlay();
  playBtn?.addEventListener('click', () => { state.playing = !state.playing; syncPlay(); });
  scrub?.addEventListener('input', () => { g = Math.floor(g) + Number(scrub.value) / 1000; state.playing = false; syncPlay(); });
  // a stage button sets the middle needle to the middle of that stage
  const tForStage = si => { const s = STAGES[si]; const tau = (s.a + s.b) / 2; const M = model(Math.floor(g)); const i = M.dir > 0 ? MID : NW - 1 - MID; const delta = state.stagger ? 0.04 : 0; return tau * (1 - (NW - 1) * delta) + i * delta; };
  stageEls.forEach((el, si) => el.addEventListener('click', () => { g = Math.floor(g) + tForStage(si); state.playing = false; syncPlay(); draw(g); }));
  root.querySelector('[data-k3-prev]')?.addEventListener('click', () => { const si = Math.max(0, lastStage - 1); g = Math.floor(g) + tForStage(si); state.playing = false; syncPlay(); });
  root.querySelector('[data-k3-next]')?.addEventListener('click', () => { const si = (lastStage + 1) % STAGES.length; g = Math.floor(g) + (si === 0 ? 1 : 0) + tForStage(si); state.playing = false; syncPlay(); });
  root.querySelectorAll('[data-k3-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.k3View)));
  root.querySelector('[data-k3-speed]')?.addEventListener('change', e => { state.speed = Number(e.target.value); });
  root.querySelector('[data-k3-labels]')?.addEventListener('change', e => { state.labels = e.target.checked; });
  root.querySelector('[data-k3-back]')?.addEventListener('change', e => { back.visible = e.target.checked; });
  root.querySelector('[data-k3-stagger]')?.addEventListener('change', e => { state.stagger = e.target.checked; });

  // for screenshots and tests
  const api = { seek: (v) => { g = v; draw(g); }, view: setView, set: (k, v) => { state[k] = v; if (k === 'back') back.visible = v; }, stageT: si => tForStage(si), draw: () => draw(g), state };
  window.__k3 = api;
  return api;
}

const CAPTIONS = [
  '<b>1 &middot; Rest.</b> The needle sits back in its trick. The <span class="k3-old">old loop</span>, the last stitch it made, is in its hook. The take-down pulls the fabric down the gap, so that loop is held at the knock-over edge.',
  '<b>2 &middot; Clearing.</b> The needle slides up and out over the gap. The <span class="k3-old">old loop</span> is held down, so it can&rsquo;t follow: it slides down the needle, pushes the latch open on the way, and ends up on the bare stem below the latch.',
  '<b>3 &middot; Yarn feeding.</b> The carrier passes and lays the <span class="k3-new">new yarn</span> across the needle, just behind the hook. As the needle starts back down, the open hook catches it.',
  '<b>4 &middot; Latch closing.</b> The needle slides back down. The <span class="k3-old">old loop</span> slides up the stem, gets under the latch&rsquo;s spoon and swings it shut over the hook. The <span class="k3-new">new yarn</span> is now trapped inside the hook.',
  '<b>5 &middot; Knock-over.</b> The <span class="k3-old">old loop</span> rides up over the back of the closed latch and off the end of the hook. It is knocked over, and now hangs on the <span class="k3-new">new yarn</span>.',
  '<b>6 &middot; Stitch formation.</b> The hook pulls the <span class="k3-new">new yarn</span> down through the <span class="k3-old">old loop</span>, below the knock-over edge: that is the new stitch. Between needles, the yarn catches on the edge (the sinker loops). The take-down pulls the fabric away, and the needle comes back to rest with the new loop in its hook, ready to be the old loop of the next course.',
];
