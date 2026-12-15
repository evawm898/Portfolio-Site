/* ===================================================================
   tools/bloom-hydrangea-branching-lib.mjs — the LAB behind
   docs/bloom-hydrangea-branching-discovery.md (the branching hydrangea
   discovery). DISCOVERY ONLY: nothing here is imported by the generator and
   nothing here changes a byte it emits. `bloom-geometry.js` is IMPORTED
   UNCHANGED (the floret is the shipped reduced-lattice floret, built through
   the exported `withReducedFloretLattice` and placed by the shipped
   `MeshBuilder.appendTransformed`); every twig, fork and node below is a LAB
   primitive and is named as one wherever it is drawn or counted.

   What is here, one owner each:
     * `buildTree(spec)`        — THE FORK LAW: levels, branches per fork, the
                                  fork angle and its decay, the twig length
                                  ratio, the twig diameter law and its floor;
     * `diameters(spec)`        — the diameter at every level under each law;
     * `skeleton(tree, kind)`   — the tree as triangles under one of the
                                  Y-JUNCTION constructions:
          'rods-naive'  (a0) closed rods, flat bases on the fork point, rings
                             in phase — the construction as first written,
                             kept because its weld is the finding;
          'rods'        (a)  closed rods rooted INSIDE the parent on a
                             chamfered root, staggered, rings out of phase;
          'spindle'     (b)  a swelling at the fork (the stem node's Gaussian
                             spindle, closed on a dome) with the rods rooted
                             in it;
          'ball'        (d)  a ball at the fork with the rods rooted in it;
          'hull'        (c1) ONE welded manifold shell: open tubes stitched
                             ring for ring to the convex hull of each fork's
                             rings;
          'implicit'    (c2) ONE welded manifold shell: a smooth blend of the
                             twigs' capsules, meshed by marching tetrahedra;
     * `floretUnit()`           — the shipped reduced-lattice floret at the
                                  derived floret floor;
     * `head()`                 — skeleton + a floret at every twig tip;
     * `coverage()`             — how the floret centres fill the dome;
     * `convexHull()`, `implicitMesh()` — the two meshers (c) needs.

   EVERY LENGTH IS MILLIMETRES. Strength is UNMEASURED: nothing in this
   project has been printed, and the only structural figure reported is the
   slenderness L/d.
   =================================================================== */
import { shipped, registry, coerce, frameMatrix, icosphere, GOLDEN_ANGLE } from './bloom-hydrangea-lib.mjs';

export const SECTORS = 12;         // a twig is a 12-gon, the leaf petiole's own count
export const STEM_SECTORS = 24;
export const GAP = 0.1;            // the lab's clearance between a buried face and the surface that buries it
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => mul(a, 1 / len(a));
const frac = (x) => x - Math.floor(x);

/* ---------------- THE DIAMETER LAWS ----------------
   N_k = the number of twigs at level k (level 0 is the stem, N_0 = 1).
     'davinci' — area-preserving, top down: d_k = D0 / sqrt(N_k). For equal
                 children this IS the project's area rule (`r / sqrt(N)`),
                 applied at every fork instead of once.
     'murray'  — the cube law, top down: d_k = D0 / N_k^(1/3). A gentler
                 taper (vascular trees; botanical trees measure between 2 and 3).
     'pipe'    — area-preserving, BOTTOM UP from the floor: the last twigs are
                 the floor, every parent carries its children's area. The stem
                 it implies is reported; it is not the stem control's.
   Every law is floored at `floorMm` and the floor is told per level. */
export function diameters({ branching, stemDia = 6, law = 'davinci', floorMm = 1.0 }) {
  const N = [1]; for (const n of branching) N.push(N[N.length - 1] * n);
  const L = branching.length;
  return N.map((Nk, k) => {
    const raw = law === 'pipe' ? floorMm * Math.sqrt(N[L] / Nk) : law === 'murray' ? stemDia / Math.cbrt(Nk) : stemDia / Math.sqrt(Nk);
    return { level: k, count: Nk, rawMm: raw, mm: Math.max(raw, floorMm), floored: raw < floorMm };
  });
}

/* ---------------- THE FORK LAW ----------------
   spec: { branching: [n1..nL], theta0 (deg), thetaDecay, len1 (mm), lenRatio,
           leader (one child continues straight), stemDia, stemLen, law,
           floorMm, domeFit }
   Level k twigs leave their parent's end at `theta0 * thetaDecay^(k-1)` off
   the parent's direction, evenly round it, each level's ring of children
   turned by the golden angle from the last (a pair is turned a quarter turn:
   decussate). The frame rides the fork by the minimal rotation. With
   `domeFit` the LAST twig's length is solved so its tip lands on the sphere
   through the median tip about the first fork (held to 0.6..1.6 of the law's
   length, and the hold is counted). */
export function buildTree(spec) {
  const S = { theta0: 50, thetaDecay: 0.8, len1: 34, lenRatio: 0.62, leader: false, stemDia: 6, stemLen: 80, law: 'davinci', floorMm: 1.0, domeFit: true, ...spec };
  const D = diameters(S), L = S.branching.length;
  const nodes = [{ id: 0, level: 0, parent: -1, a: [0, 0, -S.stemLen], b: [0, 0, 0], d: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], r: D[0].mm / 2, kids: [], idx: 0 }];
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i]; if (p.level >= L) continue;
    const k = p.level + 1, n = S.branching[k - 1];
    const th = (S.theta0 * Math.pow(S.thetaDecay, k - 1) * Math.PI) / 180;
    const length = S.len1 * Math.pow(S.lenRatio, k - 1);
    const ring = S.leader && n > 2 ? n - 1 : n;
    const phase = n === 2 ? (k * Math.PI) / 2 : k * GOLDEN_ANGLE;
    for (let j = 0; j < n; j++) {
      const straight = S.leader && n > 2 && j === n - 1;
      const t = straight ? 0 : th, az = phase + (2 * Math.PI * j) / ring;
      const side = add(mul(p.u, Math.cos(az)), mul(p.v, Math.sin(az)));
      const d = nrm(add(mul(p.d, Math.cos(t)), mul(side, Math.sin(t))));
      /* the minimal rotation p.d -> d carries the frame */
      const ax = cross(p.d, d), s = len(ax), c = dot(p.d, d);
      const rot = (x) => s < 1e-12 ? x : (() => { const e = mul(ax, 1 / s); return add(add(mul(x, c), mul(cross(e, x), s)), mul(e, dot(e, x) * (1 - c))); })();
      const u = nrm(rot(p.u)), v = cross(d, u);
      const q = { id: nodes.length, level: k, parent: p.id, a: p.b, b: add(p.b, mul(d, length)), d, u, v, r: D[k].mm / 2, kids: [], idx: j, tilt: t, nominalLen: length };
      p.kids.push(q.id); nodes.push(q);
    }
  }
  const tips = nodes.filter((q) => q.level === L);
  let held = 0;
  if (S.domeFit && tips.length > 2) {
    const R = tips.map((q) => len(q.b)).sort((x, y) => x - y)[tips.length >> 1];
    for (const q of tips) {
      /* |a + t d| = R, the outward root */
      const bq = dot(q.a, q.d), cq = dot(q.a, q.a) - R * R, disc = bq * bq - cq;
      let t = disc > 0 ? -bq + Math.sqrt(disc) : q.nominalLen;
      const lo = 0.6 * q.nominalLen, hi = 1.6 * q.nominalLen;
      if (t < lo || t > hi) { held++; t = Math.min(hi, Math.max(lo, t)); }
      q.b = add(q.a, mul(q.d, t));
    }
  }
  for (const q of nodes) q.len = len(sub(q.b, q.a));
  return { spec: S, nodes, tips, levels: L, diam: D, domeHeld: held };
}

/* ---------------- TRIANGLE EMITTERS ---------------- */
function ringPts(c, u, v, r, S, phase) {
  const out = [];
  for (let j = 0; j < S; j++) { const a = (2 * Math.PI * (j + phase)) / S; out.push(add(c, add(mul(u, r * Math.cos(a)), mul(v, r * Math.sin(a))))); }
  return out;
}
const tri = (P, a, b, c) => { P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
/* a band between two rings of one frame (outward for u x v = the axis) */
function band(P, A, B) { const S = A.length; for (let j = 0; j < S; j++) { const k = (j + 1) % S; tri(P, A[j], A[k], B[k]); tri(P, A[j], B[k], B[j]); } }
/* a RIM FAN (no centre vertex — the stem cap's lesson: a centre vertex on the
   axis is a vertex two coaxial shells can share) */
function capFan(P, A, up) { for (let j = 1; j + 1 < A.length; j++) up ? tri(P, A[0], A[j], A[j + 1]) : tri(P, A[0], A[j + 1], A[j]); }
/* a closed tube through a list of stations { c, r } on one axis and frame */
function tubeInto(P, stations, u, v, S, phase, { capStart = true, capEnd = true } = {}) {
  const R = stations.map((s) => ringPts(s.c, u, v, s.r, S, phase));
  for (let i = 0; i + 1 < R.length; i++) band(P, R[i], R[i + 1]);
  if (capStart) capFan(P, R[0], false);
  if (capEnd) capFan(P, R[R.length - 1], true);
  return R;
}
/* a closed body of revolution about `axis` through `c0`: profile [{ z, r }] in
   rising z, closed on a rim fan at each end */
function revolveInto(P, c0, axis, u, v, profile, S, phase) {
  const R = profile.map((p) => ringPts(add(c0, mul(axis, p.z)), u, v, p.r, S, phase));
  for (let i = 0; i + 1 < R.length; i++) band(P, R[i], R[i + 1]);
  capFan(P, R[0], false); capFan(P, R[R.length - 1], true);
}

/* ---------------- THE CONVEX HULL (c1's mesher) ----------------
   Incremental, O(N^2) for the few dozen points of one fork. Faces come back
   as index triples wound outward. */
export function convexHull(pts, eps = 1e-10) {
  const n = pts.length;
  const plane = (a, b, c) => { const nn = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])); const l = len(nn); return { n: mul(nn, 1 / l), l }; };
  /* a starting tetrahedron */
  let i1 = 1; while (i1 < n && len(sub(pts[i1], pts[0])) < 1e-9) i1++;
  let i2 = i1 + 1; while (i2 < n && len(cross(sub(pts[i1], pts[0]), sub(pts[i2], pts[0]))) < 1e-9) i2++;
  let i3 = i2 + 1; const p0 = plane(0, i1, i2);
  while (i3 < n && Math.abs(dot(p0.n, sub(pts[i3], pts[0]))) < 1e-6) i3++;
  if (i3 >= n) throw new Error('convexHull: the points are coplanar');
  const faces = [];
  const push = (a, b, c) => { const pl = plane(a, b, c); faces.push({ v: [a, b, c], n: pl.n, d: dot(pl.n, pts[a]), alive: true }); };
  const T4 = [0, i1, i2, i3], cen = mul(T4.reduce((x, i) => add(x, pts[i]), [0, 0, 0]), 0.25);
  for (const [a, b, c] of [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]].map((f) => f.map((i) => T4[i]))) {
    const pl = plane(a, b, c); if (dot(pl.n, sub(cen, pts[a])) > 0) push(a, c, b); else push(a, b, c);
  }
  const used = new Set([0, i1, i2, i3]);
  for (let p = 0; p < n; p++) {
    if (used.has(p)) continue;
    const vis = faces.filter((f) => f.alive && dot(f.n, pts[p]) - f.d > eps);
    if (!vis.length) continue;
    const edges = new Set(); for (const f of vis) for (let e = 0; e < 3; e++) edges.add(`${f.v[e]},${f.v[(e + 1) % 3]}`);
    const horizon = [];
    for (const f of vis) for (let e = 0; e < 3; e++) { const a = f.v[e], b = f.v[(e + 1) % 3]; if (!edges.has(`${b},${a}`)) horizon.push([a, b]); }
    for (const f of vis) f.alive = false;
    for (const [a, b] of horizon) push(a, b, p);
  }
  return faces.filter((f) => f.alive).map((f) => f.v);
}

/* ---------------- THE IMPLICIT BLEND (c2's mesher) ----------------
   f(x) = -(1/kappa) ln( sum_i exp(-kappa d_i(x)) ), d_i the signed distance to
   capsule i; the surface is f = 0. Accumulated SPARSELY (each capsule writes
   only the grid vertices of its own padded box) and meshed by marching
   tetrahedra (six to a cube round one diagonal, so neighbouring cubes agree
   on every face and the result is a closed manifold by construction).
   Vertices are welded by grid edge, so shared corners are the same double. */
export function implicitMesh(capsules, { cell = 0.3, kappa = 8, pad = 1.0 } = {}) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const c of capsules) for (const p of [c.a, c.b]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - c.r - pad - cell); hi[k] = Math.max(hi[k], p[k] + c.r + pad + cell); }
  const dim = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 2);
  const key = (x, y, z) => x + dim[0] * (y + dim[1] * z);
  const acc = new Map();
  for (const c of capsules) {
    const ab = sub(c.b, c.a), l2 = dot(ab, ab) || 1e-30;
    const i0 = [0, 1, 2].map((k) => Math.max(0, Math.floor((Math.min(c.a[k], c.b[k]) - c.r - pad - lo[k]) / cell)));
    const i1 = [0, 1, 2].map((k) => Math.min(dim[k] - 1, Math.ceil((Math.max(c.a[k], c.b[k]) + c.r + pad - lo[k]) / cell)));
    for (let z = i0[2]; z <= i1[2]; z++) for (let y = i0[1]; y <= i1[1]; y++) for (let x = i0[0]; x <= i1[0]; x++) {
      const p = [lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell];
      const t = Math.max(0, Math.min(1, dot(sub(p, c.a), ab) / l2));
      const d = len(sub(p, add(c.a, mul(ab, t)))) - c.r;
      if (d > pad) continue;
      const kk = key(x, y, z); acc.set(kk, (acc.get(kk) || 0) + Math.exp(-kappa * d));
    }
  }
  const val = (kk) => { const s = acc.get(kk); if (s === undefined) return pad; let f = -Math.log(s) / kappa; if (Math.abs(f) < 1e-4 * cell) f = -1e-4 * cell; return f; };
  const cubes = new Set();
  for (const [kk, s] of acc) {
    if (-Math.log(s) / kappa > cell * 2) continue;
    const x = kk % dim[0], y = Math.floor(kk / dim[0]) % dim[1], z = Math.floor(kk / (dim[0] * dim[1]));
    for (let dz = -1; dz <= 0; dz++) for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) if (x + dx >= 0 && y + dy >= 0 && z + dz >= 0) cubes.add(key(x + dx, y + dy, z + dz));
  }
  const TETS = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];
  const P = []; const vcache = new Map();
  const pos = (kk) => { const x = kk % dim[0], y = Math.floor(kk / dim[0]) % dim[1], z = Math.floor(kk / (dim[0] * dim[1])); return [lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell]; };
  const edgeV = (ka, fa, kb, fb) => {
    const e = ka < kb ? `${ka},${kb}` : `${kb},${ka}`; let v = vcache.get(e);
    if (!v) { const [k0, f0, k1, f1] = ka < kb ? [ka, fa, kb, fb] : [kb, fb, ka, fa]; const t = f0 / (f0 - f1), a = pos(k0), b = pos(k1); v = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; vcache.set(e, v); }
    return v;
  };
  for (const ck of cubes) {
    const x = ck % dim[0], y = Math.floor(ck / dim[0]) % dim[1], z = Math.floor(ck / (dim[0] * dim[1]));
    const K = [], F = [];
    for (let c = 0; c < 8; c++) { const kk = key(x + (c & 1), y + ((c >> 1) & 1), z + ((c >> 2) & 1)); K.push(kk); F.push(val(kk)); }
    let s = 0; for (const f of F) if (f < 0) s++; if (s === 0 || s === 8) continue;
    for (const T of TETS) {
      const ins = T.filter((c) => F[c] < 0), out = T.filter((c) => F[c] >= 0);
      if (!ins.length || !out.length) continue;
      const emit = (a, b, c) => {
        /* outward = toward rising f: from an inside corner to an outside one */
        const nn = cross(sub(b, a), sub(c, a)), w = sub(pos(K[out[0]]), pos(K[ins[0]]));
        if (dot(nn, w) >= 0) tri(P, a, b, c); else tri(P, a, c, b);
      };
      const ev = (i, o) => edgeV(K[i], F[i], K[o], F[o]);
      if (ins.length === 1) emit(ev(ins[0], out[0]), ev(ins[0], out[1]), ev(ins[0], out[2]));
      else if (ins.length === 3) emit(ev(ins[0], out[0]), ev(ins[1], out[0]), ev(ins[2], out[0]));
      else { const a = ev(ins[0], out[0]), b = ev(ins[0], out[1]), c = ev(ins[1], out[1]), d = ev(ins[1], out[0]); emit(a, b, c); emit(a, c, d); }
    }
  }
  return P;
}

/* ---------------- THE JUNCTION CONSTRUCTIONS ----------------
   Returns { positions (array), parts: [{ kind, from, to }] (triangle ranges),
   forks: per-fork records, refused: [] }. `kind` is 'stem' | 'twig' | 'node'
   | 'shell' (a welded skeleton is one part). */
export function skeleton(tree, kind = 'rods', opts = {}) {
  const P = [], parts = [], forks = [], refused = [];
  const N = tree.nodes, L = tree.levels;
  const Sof = (q) => q.level === 0 ? (opts.stemSectors || STEM_SECTORS) : (opts.sectors || SECTORS);
  const phaseOf = (q, naive) => naive ? 0 : frac(0.5 + q.id * 0.6180339887);
  const mark = (k, from) => parts.push({ kind: k, from: from / 9, to: P.length / 9 });
  const stepOf = (q) => (2 * Math.PI * q.r) / Sof(q);

  if (kind === 'implicit') {
    const caps = N.map((q) => ({ a: q.level === 0 ? q.a : q.a, b: q.b, r: q.r }));
    const M = implicitMesh(caps, { cell: opts.cell || 0.3, kappa: opts.kappa || 8 });
    for (const x of M) P.push(x); mark('shell', 0);
    return { positions: P, parts, forks, refused, kind };
  }

  if (kind === 'hull') {
    /* every twig carries ONE frame and phase, so its two end rings are the
       same polygon moved along the axis and its sides are flat quads */
    const startAt = new Map(), endAt = new Map();   // node id -> distance along its own axis where its tube starts / ends
    const rings = new Map();                        // `${id}:s|e` -> ring points
    for (const p of N) {
      if (!p.kids.length) continue;
      const kids = p.kids.map((i) => N[i]);
      const a = p.r;                                // the parent ring stands one radius back from the fork point
      endAt.set(p.id, p.len - a);
      for (const q of kids) {
        let b = Math.max(q.r, p.r * Math.sin(q.tilt || 0) - a * Math.cos(q.tilt || 0));
        for (const o of kids) if (o !== q) { const c = Math.max(-1, Math.min(1, dot(q.d, o.d))), ph = Math.acos(c); b = Math.max(b, Math.max(q.r, o.r) / Math.tan(ph / 2)); }
        startAt.set(q.id, b + 0.05);
      }
    }
    for (const q of N) {
      const s = q.level === 0 ? 0 : startAt.get(q.id), e = q.kids.length ? endAt.get(q.id) : q.len;
      if (!(e - s > 0.2)) { refused.push({ id: q.id, level: q.level, why: `the twig (${q.len.toFixed(2)} mm) is shorter than its two junctions (${(s + q.len - e).toFixed(2)} mm)` }); }
      const ph = phaseOf(q, false), S = Sof(q);
      rings.set(`${q.id}:s`, ringPts(add(q.a, mul(q.d, s)), q.u, q.v, q.r, S, ph));
      rings.set(`${q.id}:e`, ringPts(add(q.a, mul(q.d, Math.max(e, s + 0.2))), q.u, q.v, q.r, S, ph));
    }
    const from = P.length;
    for (const q of N) {
      const A = rings.get(`${q.id}:s`), B = rings.get(`${q.id}:e`);
      band(P, A, B);
      if (q.level === 0) capFan(P, A, false);
      if (!q.kids.length) capFan(P, B, true);
    }
    for (const p of N) {
      if (!p.kids.length) continue;
      const t0 = P.length;
      const pts = [], tag = [];   // tag: ring index, -1 - ring index for an apex
      const R = [{ pts: rings.get(`${p.id}:e`), c: add(p.a, mul(p.d, endAt.get(p.id))), n: mul(p.d, -1), r: p.r }];
      for (const i of p.kids) { const q = N[i]; R.push({ pts: rings.get(`${q.id}:s`), c: add(q.a, mul(q.d, startAt.get(q.id))), n: q.d, r: q.r }); }
      R.forEach((g, gi) => { for (const x of g.pts) { pts.push(x); tag.push(gi); } pts.push(add(g.c, mul(g.n, 0.05 * g.r))); tag.push(-1 - gi); });
      const F = convexHull(pts);
      let lost = 0;
      for (const [a, b, c] of F) { if (tag[a] < 0 || tag[b] < 0 || tag[c] < 0) continue; if (tag[a] === tag[b] && tag[b] === tag[c]) { lost++; continue; } tri(P, pts[a], pts[b], pts[c]); }
      forks.push({ parent: p.id, level: p.level, n: p.kids.length, tris: (P.length - t0) / 9, ringFacesDropped: lost });
    }
    mark('shell', from);
    return { positions: P, parts, forks, refused, kind };
  }

  const naive = kind === 'rods-naive';
  for (const q of N) {
    const p = q.parent >= 0 ? N[q.parent] : null;
    const S = Sof(q), ph = phaseOf(q, naive), from = P.length;
    const end = q.b;
    q.part = parts.length;
    if (!p) { tubeInto(P, [{ c: q.a, r: q.r }, { c: end, r: q.r }], q.u, q.v, S, ph); mark('stem', from); continue; }
    const th = q.tilt || 0;
    if (naive) {
      /* (a0) as first written: a flat base ON the fork point, rings in phase */
      q.rootRing = tubeInto(P, [{ c: q.a, r: q.r }, { c: end, r: q.r }], q.u, q.v, S, ph)[0];
    } else if (kind === 'rods') {
      /* (a) THE CHAMFERED ROOT. The root ring is the largest that sits `GAP`
         inside the parent's wall AND under its end cap when the rod is drawn
         back `e` along its own line:
             rho0 <= (R - g) cos(th) - g sin(th),   e = (rho0 sin(th) + g) / cos(th)
         and the rod reaches its own radius where its axis crosses the fork
         point, pushed along its own line by a QUARTER-STEP stagger per child
         so two children's rings are never centred on one point. */
      const R = p.r, g = Math.min(GAP, R / 4);
      const rho0 = Math.min(q.r, (R - g) * Math.cos(th) - g * Math.sin(th));
      if (!(rho0 > 0.05)) refused.push({ id: q.id, level: q.level, why: `no root ring fits inside the parent at ${(th * 180 / Math.PI).toFixed(0)} deg` });
      const r0 = Math.max(rho0, 0.05), e = (r0 * Math.sin(th) + g) / Math.max(0.05, Math.cos(th));
      const stag = (q.idx + 0.25) * 0.25 * stepOf(q);
      q.rootRing = tubeInto(P, [{ c: add(q.a, mul(q.d, -e)), r: r0 }, { c: add(q.a, mul(q.d, stag)), r: q.r }, { c: end, r: q.r }], q.u, q.v, S, ph)[0];
      q.rootMm = { rho0: r0, e, stag };
    } else {
      /* (b) / (d): a flat base inside the node, staggered along its own line */
      const stag = (q.idx + 0.25) * 0.25 * stepOf(q);
      q.rootRing = tubeInto(P, [{ c: add(q.a, mul(q.d, stag)), r: q.r }, { c: end, r: q.r }], q.u, q.v, S, ph)[0];
      q.rootMm = { stag };
    }
    mark('twig', from);
  }
  if (kind === 'spindle' || kind === 'ball') {
    for (const p of N) {
      if (!p.kids.length) continue;
      const kids = p.kids.map((i) => N[i]), from = P.length;
      p.nodePart = parts.length;
      /* what the node must hold: the parent's end disc and every child's base
         disc (its centre `stag` along its line, its rim r from that) */
      let need = p.r, top = 0;
      for (const q of kids) { need = Math.max(need, Math.hypot(q.r, q.rootMm.stag)); top = Math.max(top, q.rootMm.stag * Math.cos(q.tilt || 0) + q.r * Math.sin(q.tilt || 0)); }
      const g = Math.min(GAP, p.r / 4);
      const S = Sof(p), ph = frac(0.25 + p.id * 0.381966);
      if (kind === 'ball') {
        /* an icosphere whose FACES (not its vertices) clear what it holds */
        const sub2 = opts.ballSub == null ? 1 : opts.ballSub, inr = inradiusRatio(sub2);
        const rho = (need + g) / inr;
        const B = icosphere(rho, p.b, sub2); for (const x of B) P.push(x);
        forks.push({ parent: p.id, level: p.level, n: kids.length, tris: (P.length - from) / 9, widthMm: 2 * rho, ratio: rho / p.r });
      } else {
        /* the stem node's Gaussian spindle, one node AT the fork point, drawn
           2w below it and closed above on a dome: R(z) = R (1 + k exp(-(z/w)^2)).
           k is the ruled 0.2 (1.2x) or what holds the roots, whichever is more. */
        const k = Math.max(0.2, (need + g) / (p.r * Math.cos(Math.PI / S)) - 1), w = 3.2738 * p.r * 0.5;
        const prof = [];
        const rodR = p.r - g;
        prof.push({ z: -2 * w - (p.r * (1 + k * Math.exp(-4)) - rodR), r: rodR });
        for (const z of [-2, -1.5, -1, -0.5, 0]) prof.push({ z: z * w, r: p.r * (1 + k * Math.exp(-z * z)) });
        const Rm = p.r * (1 + k), h = Math.max(top + g, 0.6 * Rm);
        for (const a of [30, 60]) prof.push({ z: h * Math.sin((a * Math.PI) / 180), r: Rm * Math.cos((a * Math.PI) / 180) });
        prof.push({ z: h, r: Rm * 0.2 });
        revolveInto(P, p.b, p.d, p.u, p.v, prof, S, ph);
        forks.push({ parent: p.id, level: p.level, n: kids.length, tris: (P.length - from) / 9, widthMm: 2 * Rm, ratio: 1 + k, lengthMm: 2 * w + h });
      }
      mark('node', from);
    }
  }
  /* BURIED? every root-ring vertex of every twig, and (with a node) every
     end-ring vertex of every parent, tested by ray parity against the solid
     that should hold it: the node where there is one, else the parent rod. */
  let rootPts = 0, rootOut = 0;
  for (const q of N) {
    if (q.parent < 0 || !q.rootRing) continue;
    const p = N[q.parent], host = parts[p.nodePart != null ? p.nodePart : p.part];
    for (const x of q.rootRing) { rootPts++; if (!pointInside(P, host.from, host.to, x)) rootOut++; }
  }
  return { positions: P, parts, forks, refused, kind, rootPts, rootOut };
}

/* the least distance from the centre to a FACE of the unit icosphere */
const INR = new Map();
function inradiusRatio(sub2) {
  if (INR.has(sub2)) return INR.get(sub2);
  const B = icosphere(1, [0, 0, 0], sub2); let m = 1;
  for (let t = 0; t < B.length; t += 9) { const a = [B[t], B[t + 1], B[t + 2]], b = [B[t + 3], B[t + 4], B[t + 5]], c = [B[t + 6], B[t + 7], B[t + 8]]; m = Math.min(m, Math.abs(dot(nrm(cross(sub(b, a), sub(c, a))), a))); }
  INR.set(sub2, m); return m;
}
/* is `p` inside the closed surface made of triangles [from, to)? Ray parity
   along a fixed skew direction (Moller-Trumbore). */
export function pointInside(positions, from, to, p) {
  const d = [0.5773, 0.6113, 0.5417]; let hits = 0;
  for (let t = from; t < to; t++) {
    const o = t * 9, a = [positions[o], positions[o + 1], positions[o + 2]], e1 = [positions[o + 3] - a[0], positions[o + 4] - a[1], positions[o + 5] - a[2]], e2 = [positions[o + 6] - a[0], positions[o + 7] - a[1], positions[o + 8] - a[2]];
    const h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-14) continue;
    const s = sub(p, a), u = dot(s, h) / det; if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue;
    if (dot(e2, q) / det > 0) hits++;
  }
  return (hits & 1) === 1;
}

/* ---------------- THE FLORET ----------------
   The shipped reduced-lattice floret at the derived floret floor (the
   mophead's own: four round petals, `floretBodyFloor`'s scale of the 35 x 16
   petal), SESSILE — the last twig is its stalk — or on the shipped pedicel. */
export const ROUND = Object.freeze({ petalTipShape: 2.0, petalCup: 0.2, petalTilt: 15 });
let G = null, REG = null;
export async function modules() { if (!G) { G = await shipped(); REG = await registry(); } return { G, DEFAULTS: REG.DEFAULTS }; }
export async function floretUnit({ pedicelMm = 0, pedicelDia = 3 } = {}) {
  const { G, DEFAULTS } = await modules();
  const fl = G.floretBodyFloor(coerce({ ...DEFAULTS, ...ROUND, floretPetals: 4 }));
  const st = coerce({ ...DEFAULTS, ...ROUND, petalCount: 4, petalLength: fl.lengthMm, petalWidth: fl.widthMm, stemLength: pedicelMm, stemDiameter: pedicelDia, stemCut: 'FLAT' });
  const out = {};
  for (const mode of [true, false]) {
    const acc = new G.MeshBuilder({ exportMode: mode });
    const rec = G.withReducedFloretLattice(() => G.buildBloomInto(acc, st, { below: null, pedicel: true }));
    out[mode ? 'export' : 'live'] = { acc, rec, tris: acc.triangleCount };
  }
  const E = out.export;
  return { acc: E.acc, tris: E.tris, liveTris: out.live.tris, floor: fl, hubR: E.rec.hub.radius, hubT: E.acc.floorThickness(E.rec.hub.thickness),
    acrossMm: E.acc.hi[0] - E.acc.lo[0], radiusMm: (E.acc.hi[0] - E.acc.lo[0]) / 2, tipZ: E.acc.lo[2] };
}

/* skeleton + a floret at every twig tip. The floret's hub mid-plane sits ON
   the twig's end, so the twig's end cap lies strictly inside the hub slab
   (half a sheet under its top, half a sheet over its underside). */
export async function head(tree, kind, opts = {}) {
  const { G } = await modules();
  const U = opts.unit || await floretUnit();
  const sk = skeleton(tree, kind, opts);
  const acc = new G.MeshBuilder({ exportMode: true });
  acc.appendTransformed({ positions: sk.positions, minThickness: Infinity, normals: null }, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  const kinds = new Uint8Array(sk.positions.length / 9);   // 0 skeleton, 1 node, 2 stem
  for (const p of sk.parts) for (let t = p.from; t < p.to; t++) kinds[t] = p.kind === 'node' ? 1 : p.kind === 'stem' ? 2 : 0;
  const skelTris = acc.triangleCount;
  tree.tips.forEach((q, i) => { acc.appendTransformed(U.acc, frameMatrix(q.b, q.d, i * GOLDEN_ANGLE)); });
  return { acc, sk, skelTris, florets: tree.tips.length, floretTris: U.tris, tris: acc.triangleCount, kinds, unit: U };
}

/* ---------------- THE DOME ----------------
   How the floret centres fill the dome, about the first fork: the share of
   the upper hemisphere (and of the cap within 60 deg of the axis) lying
   within one floret radius of some floret centre, on 4,000 equal-area
   directions; the nearest-neighbour spacing over the floret's own width
   (under 1 the florets overlap); and how round the dome is. */
export function coverage(tree, floretRadiusMm) {
  const T = tree.tips.map((q) => ({ d: nrm(q.b), R: len(q.b), b: q.b }));
  const M = 4000; let hemi = 0, hemiN = 0, cap = 0, capN = 0;
  for (let i = 0; i < M; i++) {
    const c = 1 - (i + 0.5) / M, s = Math.sqrt(1 - c * c), a = i * GOLDEN_ANGLE, d = [s * Math.cos(a), s * Math.sin(a), c];
    let ok = false;
    for (const t of T) { if (dot(d, t.d) >= Math.cos(Math.atan(floretRadiusMm / t.R))) { ok = true; break; } }
    hemiN++; if (ok) hemi++;
    if (c >= 0.5) { capN++; if (ok) cap++; }
  }
  const nn = T.map((t, i) => { let m = Infinity; T.forEach((o, j) => { if (i !== j) m = Math.min(m, len(sub(t.b, o.b))); }); return m; }).sort((x, y) => x - y);
  const R = T.map((t) => t.R), mean = R.reduce((x, y) => x + y, 0) / R.length, sd = Math.sqrt(R.reduce((x, y) => x + (y - mean) ** 2, 0) / R.length);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of T) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], t.b[k]); hi[k] = Math.max(hi[k], t.b[k]); }
  return { hemisphere: hemi / hemiN, cap60: cap / capN, nnMedianMm: nn[nn.length >> 1], nnMinMm: nn[0], crowding: nn[nn.length >> 1] / (2 * floretRadiusMm), domeRadiusMm: mean, roundness: sd / mean,
    acrossMm: Math.max(hi[0] - lo[0], hi[1] - lo[1]) + 2 * floretRadiusMm, lowestTipPolarDeg: Math.max(...T.map((t) => Math.acos(Math.max(-1, Math.min(1, t.d[2]))) * 180 / Math.PI)) };
}

/* L/d per level: the twig's own length over its own diameter. */
export function slenderness(tree) {
  const out = [];
  for (let k = 0; k <= tree.levels; k++) {
    const q = tree.nodes.filter((x) => x.level === k); const Ls = q.map((x) => x.len);
    out.push({ level: k, count: q.length, dMm: 2 * q[0].r, lenMinMm: Math.min(...Ls), lenMaxMm: Math.max(...Ls), LdMax: Math.max(...Ls) / (2 * q[0].r) });
  }
  return out;
}
/* weld test between parts: vertices (float32, the STL's own) carried by more
   than one PART */
export function sharedVertices(positions, parts) {
  const owner = new Map(); let shared = 0; const f = Math.fround;
  parts.forEach((p, pi) => { for (let t = p.from; t < p.to; t++) for (let v = 0; v < 3; v++) { const o = t * 9 + v * 3, k = `${f(positions[o])},${f(positions[o + 1])},${f(positions[o + 2])}`; const w = owner.get(k); if (w === undefined) owner.set(k, pi); else if (w !== pi && w !== -1) { shared++; owner.set(k, -1); } } });
  return shared;
}
