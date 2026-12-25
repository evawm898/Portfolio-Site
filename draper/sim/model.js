/* draper/sim/model.js — cut pieces, sewn and given materials, as the flat arrays both solvers run on.

   Pure: no DOM. Units: metres, kilograms, newtons, seconds.

   MATERIAL  { kWarp, kWeft   membrane stiffness, N/m: tension per metre of width at 100 % strain
               shear          shear stiffness, N/m (sets the bias; see BIAS)
               bWarp, bWeft   bending stiffness, N·m: moment per metre of width per unit curvature
               twist          how the cloth bends on the bias: twisting stiffness as a share of √(bWarp bWeft). 1 bends
                              alike in every direction; near 0, yarns turn past each other and the bias is soft
               rub            the share of bWarp and bWeft that is only threads rubbing on each other (0 if left out). A strip
                              pushed out over an edge is bent one way from flat and feels all of it. Cloth that has been
                              shaken into place does not: there the rubbing is as likely to help as to hinder
               gsm            weight, g/m²
               mu             friction against the body
               setWarp, setWeft   the share of a stretch that does not come back (1 − recovery) }
   Pushed along its threads, cloth does not shorten, it wrinkles. Wrinkles finer than the mesh cannot be drawn, so their
   effect is put in as a ceiling on compression: the load at which a strip one mesh edge long buckles, π² B / h².

   ENERGIES are physical, so a stiffness means the same at any mesh size, but for one correction (COARSE, below).
     stretch   per triangle, from its flat coordinates: the weft thread vector wu and the warp thread vector wv
               (Baraff & Witkin 1998). ½ A (kWeft (|wu| − 1)² + kWarp (|wv| − 1)² + shear (wu·wv)²).
     bending   per triangle, a curvature tensor built from the bend across its three edges:
               κ = Σ θ_e l_e / (2 A) n_e ⊗ n_e  (Grinspun et al. 2006), θ_e l_e taken as the linear form b = K_e x of Bergou et
               al. 2006. ½ A (bWarp κ_pp² + bWeft κ_ww² + 2 twist √(bWarp bWeft) κ_wp²): exact for a constant curvature in any
               direction of a regular grid, and warp and weft stay separate. (The usual sum over hinges is three times
               too stiff on such a grid and mixes the two.) A free edge carries no moment: its bend is solved out.
               An edge against held cloth bends on the free side only.
     folding   that linear form is 2 l sin(θ/2) long, so cloth folded square would resist a third less than it should, and
               drapey cloth on a 1 cm mesh is folded that sharply all over. Each edge therefore gets a little more, growing with
               the fold: N (1 + y / 5) b in place of N b, where y = |b|² / l² = 4 sin²(θ/2). That is within 1 % of N θ l up
               to 60° and 11 % short at 90° (a fold along the mesh's own diagonals comes out up to 12 % stiff). More terms
               would be nearer still, but would leave sharp folds swinging back and forth for ever: a step works with a
               fold's stiffness as it was, and that must be over half of what it is.
     seam      where the two sides' points match, a stitched pair IS one point: no gap can open, both pieces pull on it, and
               the cloth bends across it as if it were whole. Where they do not (one side eased into a longer one with
               its own spacing), each is held to its place on the other edge by a spring: ½ k |x_a − Σ β x_b|².
   Bending and seams are both "a fixed combination of points", so they add up to ONE matrix Q (a number per pair of points,
   the same for x, y and z) whose rows sum to zero. The folding term adds to it for the folds there are, afresh every
   substep (refold): a frame old, it can feed the sharpest folds more than they lose, and a few points tremble for ever.

   THREADS AND PATCHES. On its own a solver passes news from point to neighbour, one mesh edge per iteration, and a phone has time
   for a few. So two kinds of parts are solved exactly alongside: the threads, lines of points along the warp and the weft,
   because a pull runs along a thread; and up to 40 patches that can each shift as one, which carry the large movements.
   Without the first, light cloth hangs on the unfinished solve and slides off the body. Without the second, cloth swings far
   too slowly. */

export const BIAS = { stiffness: ({ kWarp, kWeft, shear }) => 4 / (1 / kWarp + 1 / kWeft + 1 / shear),
  shearFor: ({ kWarp, kWeft, bias }) => 1 / (4 / bias - 1 / kWarp - 1 / kWeft) };
const BUCKLE = (Math.PI ** 2 * Math.sqrt(3)) / 4;                  // π² / h² times the area of a triangle of edge h: the ceiling is this × B, whatever the mesh
export const SEAM = { k: 2e4 };             // N/m per point of an unmatched seam: a tenth of a millimetre of gap at 2 N
const FOLDED = 1 / 5;                       // the folding term, see above
/* A fold can only turn at a mesh edge, so the coarser the mesh the more easily cloth folds and the lower it hangs. Bending
   stiffness times 1 + (h / 19 mm)² makes up for it. Found by matching a 7 mm mesh at 10, 15 and 20 mm with five cloths; with
   the same material the drape coefficient then stays within 2.5 points for drapey cloth (tools/draper/SIM-PLAN.md). */
export const COARSE = 0.019;
/* what a mesh of edge h has to work with, as a share of the material's bending stiffness. `pushed`: bent one way from flat, slowly, on a mesh made for it, as on the cantilever */
const share = (m, h, pushed) => (pushed ? 1 : (1 - (m.rub ?? 0)) * (1 + (h / COARSE) ** 2));

/* pieces  [{ mesh, material, place(x, y) → [X, Y, Z], grain (radians, warp turned from pattern y), held(i, x, y) → bool,
              addMass(i, x, y) → kg, pushed (see share) }]
   seams   [{ a: { piece, ids }, b: { piece, ids }, matched }]   ids run along each side in the direction they are sewn

   Two numberings: a SPOT is a mesh point of one piece (spot = start[piece] + i); a POINT is what moves, shared by every spot
   stitched together there. point[spot] gives one from the other. Solvers know only points. Drawing uses spots, so that
   two pieces can have different colours either side of a seam. */
export function buildCloth({ pieces, seams = [], patches = 40 }) {
  const start = []; let spots = 0;
  for (const p of pieces) { start.push(spots); spots += p.mesh.n; }
  const S = [], twin = new Map(), same = Uint32Array.from({ length: spots }, (_, v) => v), root = (v) => { while (same[v] !== v) v = same[v] = same[same[v]]; return v; };
  const key = (i, j) => (i < j ? i * spots + j : j * spots + i);            // twin: an edge of one side → the matching edge of the other
  for (const s of seams) sew(pieces, start, s, S, twin, key, (a, b) => { const p = root(a), q = root(b); same[Math.max(p, q)] = Math.min(p, q); });
  const point = new Uint32Array(spots); let n = 0; for (let v = 0; v < spots; v++) point[v] = root(v) === v ? n++ : point[root(v)];

  const x0 = new Float64Array(3 * n), mass = new Float64Array(n), w = new Float64Array(n), mu = new Float64Array(n), count = new Uint8Array(n);
  const pieceOf = new Uint8Array(n), held = new Uint8Array(n), pattern = new Float64Array(2 * n), flat = new Float64Array(2 * spots), T = [];
  pieces.forEach((p, k) => {
    const { mesh, material: m, grain = 0 } = p, o = start[k], X = mesh.X, cg = Math.cos(grain), sg = Math.sin(grain);
    for (let i = 0; i < mesh.n; i++) {
      const x = X[2 * i], y = X[2 * i + 1], v = o + i, q = point[v];
      flat[2 * v] = cg * x + sg * y; flat[2 * v + 1] = -sg * x + cg * y;        // (weft, warp)
      if (!count[q]++) { pieceOf[q] = k; pattern[2 * q] = x; pattern[2 * q + 1] = y; }
      p.place(x, y).forEach((c, e) => { x0[3 * q + e] += (c - x0[3 * q + e]) / count[q]; }); mu[q] += ((m.mu ?? 0.3) - mu[q]) / count[q];
      if (p.held && p.held(i, x, y)) held[q] = 1; if (p.addMass) mass[q] += p.addMass(i, x, y);
    }
    for (let t = 0; t < mesh.tris.length; t += 3) {
      const v = [o + mesh.tris[t], o + mesh.tris[t + 1], o + mesh.tris[t + 2]], [i, j, l] = v;
      const e1u = flat[2 * j] - flat[2 * i], e1v = flat[2 * j + 1] - flat[2 * i + 1], e2u = flat[2 * l] - flat[2 * i], e2v = flat[2 * l + 1] - flat[2 * i + 1];
      const det = e1u * e2v - e2u * e1v, area = det / 2;
      for (const q of v) mass[point[q]] += (area * m.gsm) / 1000 / 3;
      T.push({ v, a: e2v / det, b: -e1v / det, c: -e2u / det, d: e1u / det, area, k });
    }
  });
  for (const t of T) t.held = t.v.every((q) => held[point[q]]);
  for (let i = 0; i < n; i++) w[i] = held[i] ? 0 : 1 / mass[i];
  for (const s of S) s.v = s.v.map((v) => point[v]);
  const B = bends(T, flat, twin, key); for (const b of B) for (const e of b.edges) if (e.pts) e.pts = e.pts.map(([v, c]) => [point[v], c]);
  return pack({ n, spots, point, patches, x0, mass, w, mu, pieceOf, held, pattern, pieces, start, T: T.filter((t) => !t.held).map((t) => ({ ...t, v: t.v.map((v) => point[v]) })), B, S: S.filter((s) => s.v.some((i) => w[i] > 0)),
    faces: Uint32Array.from(T.flatMap((t) => t.v)) });
}

/* For every free triangle: its bend rows (one per edge that can carry a moment) and the numbers that turn material into
   their 3 × 3 coupling. A row is a list of points and weights whose sum is θ_e l_e, the bend across the edge times its length. */
function bends(T, flat, twin, key) {
  const side = new Map();
  T.forEach((t, q) => { for (let e = 0; e < 3; e++) { const i = t.v[e], j = t.v[(e + 1) % 3], k = key(i, j); if (side.has(k)) side.get(k).push([q, e]); else side.set(k, [[q, e]]); } });
  const cotAt = (p, q, r) => { const ax = flat[2 * q] - flat[2 * p], ay = flat[2 * q + 1] - flat[2 * p + 1], bx = flat[2 * r] - flat[2 * p], by = flat[2 * r + 1] - flat[2 * p + 1]; return (ax * bx + ay * by) / Math.abs(ax * by - ay * bx); };
  const half = (t, e) => { const i = t.v[e], j = t.v[(e + 1) % 3], o = t.v[(e + 2) % 3], ci = cotAt(i, j, o), cj = cotAt(j, i, o); return [[i, cj], [j, ci], [o, -ci - cj]]; };
  const out = [];
  T.forEach((t, q) => {
    if (t.held) return;
    const edges = [];
    for (let e = 0; e < 3; e++) {
      const i = t.v[e], j = t.v[(e + 1) % 3], dw = flat[2 * j] - flat[2 * i], dp = flat[2 * j + 1] - flat[2 * i + 1], l = Math.hypot(dw, dp), nw = dp / l, np = -dw / l;
      let other = (side.get(key(i, j)) || []).find(([s]) => s !== q);
      if (!other && twin.has(key(i, j))) other = (side.get(twin.get(key(i, j))) || [])[0];
      const row = { nn: [np * np, nw * nw, np * nw], pts: null, l };
      if (other) { const o = T[other[0]], m = o.held ? 2 : 1; row.l = m * l; row.pts = [...half(t, e), ...half(o, other[1])].map(([p, c]) => [p, m * c]); }
      edges.push(row);
    }
    if (edges.some((e) => e.pts)) out.push({ edges, area: t.area, k: t.k });
  });
  return out;
}
/* the 3 × 3 coupling of a triangle's three bends, free edges solved out (Schur complement) */
function bendMatrix(b, m, s) {
  const c = (m.twist ?? 1) * Math.sqrt(m.bWarp * m.bWeft), M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => { const p = b.edges[i].nn, q = b.edges[j].nn; return s * (m.bWarp * p[0] * q[0] + m.bWeft * p[1] * q[1] + 2 * c * p[2] * q[2]) / (4 * b.area); }));
  for (let e = 0; e < 3; e++) if (!b.edges[e].pts) { const d = M[e][e]; if (d > 0) for (let i = 0; i < 3; i++) if (i !== e) for (let j = 0; j < 3; j++) if (j !== e) M[i][j] -= (M[i][e] * M[e][j]) / d; for (let i = 0; i < 3; i++) M[i][e] = M[e][i] = 0; }
  return M;
}

/* Joins the two sides by share of length: matching points become one (weld), others are tied to the edge across from them.
   `matched`: the two sides were cut into the same number of stitches on purpose (a curve eased into another, draper/drape.js),
   so point q of one IS point q of the other however the lengths between them compare. */
function sew(pieces, start, { a, b, matched }, out, twin, key, weld) {
  const run = (s) => { const { mesh } = pieces[s.piece]; let L = 0; const at = [0];
    for (let q = 1; q < s.ids.length; q++) { const i = s.ids[q - 1], j = s.ids[q]; L += Math.hypot(mesh.X[2 * j] - mesh.X[2 * i], mesh.X[2 * j + 1] - mesh.X[2 * i + 1]); at.push(L); }
    return { ids: s.ids.map((i) => i + start[s.piece]), at: at.map((d) => d / L) }; };
  const A = run(a), B = run(b), same = A.ids.length === B.ids.length && (matched || A.at.every((t, q) => Math.abs(t - B.at[q]) < 1e-6));
  if (same) { A.ids.forEach((i, q) => { weld(i, B.ids[q]); if (q) { const ka = key(A.ids[q - 1], i), kb = key(B.ids[q - 1], B.ids[q]); twin.set(ka, kb); twin.set(kb, ka); } }); return; }
  const tie = (P, Q, q) => {
    const t = P.at[q]; let s = 0; while (s < Q.at.length - 2 && Q.at[s + 1] < t) s++;
    const f = Math.min(1, Math.max(0, (t - Q.at[s]) / (Q.at[s + 1] - Q.at[s])));
    out.push({ v: [P.ids[q], Q.ids[s], Q.ids[s + 1]], c: [1, f - 1, -f] });
  };
  A.ids.forEach((_, q) => tie(A, B, q)); B.ids.forEach((_, q) => tie(B, A, q));
}

function pack(m) {
  const { n, w, T, B, S, pieces } = m, nt = T.length;
  const heldIds = []; for (let i = 0; i < n; i++) if (w[i] === 0) heldIds.push(i);
  const out = { n, spots: m.spots, point: m.point, x0: m.x0, mass: m.mass, w, mu: m.mu, pieceOf: m.pieceOf, held: m.held, heldIds, nHeld: heldIds.length, pattern: m.pattern, start: m.start, pieces, faces: m.faces, S, B,
    nt, ti: new Uint32Array(3 * nt), tD: new Float64Array(4 * nt), tA: new Float64Array(nt), tk: new Uint8Array(nt), tK: new Float64Array(3 * nt), tSet: new Float64Array(2 * nt), tc: new Float64Array(2 * nt) };
  T.forEach((t, q) => { out.ti.set(t.v, 3 * q); out.tD.set([t.a, t.b, t.c, t.d], 4 * q); out.tA[q] = t.area; out.tk[q] = t.k; });
  // the pattern of Q: for each point, the higher-numbered points it shares a bend or a seam with
  const rows = Array.from({ length: n }, () => new Map()), link = (ids) => { for (const i of ids) for (const j of ids) if (i < j) rows[i].set(j, 0); };
  for (const b of B) link([...new Set(b.edges.flatMap((e) => (e.pts || []).map((p) => p[0])))]);
  for (const s of S) link(s.v);
  out.qp = new Uint32Array(n + 1); rows.forEach((r, i) => { out.qp[i + 1] = out.qp[i] + r.size; });
  out.qj = new Uint32Array(out.qp[n]); out.qv = new Float64Array(out.qp[n]); out.qd = new Float64Array(n);
  rows.forEach((r, i) => { [...r.keys()].sort((a, b) => a - b).forEach((j, k) => { out.qj[out.qp[i] + k] = j; r.set(j, out.qp[i] + k); }); });
  out.slot = (i, j) => rows[i].get(j); out.qv0 = out.qv.slice(); out.qd0 = out.qd.slice();
  listFolds(out); cutPatches(out, m.patches); layThreads(out);
  applyMaterials(out);
  return out;
}

/* Every mesh edge that can fold: its four points, the weights that add up to its bend b, the squared length that makes y of
   |b|², which triangles it takes its stiffness from, and where its six pairs are in Q. (An edge with fewer than four points
   round it, on a tube only a triangle or two about, goes without the folding term.) */
function listFolds(c) {
  const at = new Map(); c.B.forEach((b, t) => b.edges.forEach((e, k) => {
    if (!e.pts) return; const sum = new Map(); for (const [p, v] of e.pts) sum.set(p, (sum.get(p) ?? 0) + v); if (sum.size !== 4) return;
    const P = [...sum].sort((a, b) => a[0] - b[0]), key = P.map((q) => q[0]).join(); if (!at.has(key)) at.set(key, { P, l2: e.l * e.l, from: [] }); at.get(key).from.push([t, k]);
  }));
  const L = [...at.values()], n = L.length; c.nFold = n; c.foldFrom = L.map((f) => f.from); c.fl = Float64Array.from(L, (f) => f.l2); c.fk = new Float64Array(n);
  c.fp = Uint32Array.from(L.flatMap((f) => f.P.map((q) => q[0]))); c.fw = Float64Array.from(L.flatMap((f) => f.P.map((q) => q[1])));
  c.fs = Uint32Array.from(L.flatMap(({ P }) => [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(([a, b]) => c.slot(P[a][0], P[b][0]))));
}
/* Q for the cloth as it is folded at x: a substep's, no older. gpu.js does the same on the GPU (folds, refold). */
export function refold({ nFold, fp, fw, fk, fs, qv, qd, qv0, qd0 }, x) {
  qv.set(qv0); qd.set(qd0);
  for (let f = 0; f < nFold; f++) {
    const o = 4 * f, e = 6 * f, i = fp[o], j = fp[o + 1], k = fp[o + 2], l = fp[o + 3], a = fw[o], b = fw[o + 1], c = fw[o + 2], d = fw[o + 3], i3 = 3 * i, j3 = 3 * j, k3 = 3 * k, l3 = 3 * l;
    const bx = a * x[i3] + b * x[j3] + c * x[k3] + d * x[l3], by = a * x[i3 + 1] + b * x[j3 + 1] + c * x[k3 + 1] + d * x[l3 + 1], bz = a * x[i3 + 2] + b * x[j3 + 2] + c * x[k3 + 2] + d * x[l3 + 2];
    const s = fk[f] * (bx * bx + by * by + bz * bz), sa = s * a, sb = s * b, sc = s * c; qd[i] += sa * a; qd[j] += sb * b; qd[k] += sc * c; qd[l] += s * d * d;
    qv[fs[e]] += sa * b; qv[fs[e + 1]] += sa * c; qv[fs[e + 2]] += sa * d; qv[fs[e + 3]] += sb * c; qv[fs[e + 4]] += sb * d; qv[fs[e + 5]] += sc * d;
  }
}

/* patch[i]: the patch a free point belongs to (255 for a held one). Patches are even in size and never span two pieces.
   Inside a patch that shifts as one nothing strains, so only the triangles on patch borders matter: rim lists them, with
   the patches at their corners (rimP) and how far a shift of each stretches the weft and warp threads (rimD). */
function cutPatches(c, wanted) {
  const { n, w, pieceOf, pattern, ti, tD, nt } = c, free = []; for (let i = 0; i < n; i++) if (w[i] > 0) free.push(i);
  const total = Math.max(1, Math.min(wanted, Math.round(free.length / 12))), centre = [], home = []; c.patch = new Uint8Array(n).fill(255);
  c.pieces.forEach((_, k) => {
    const mine = free.filter((i) => pieceOf[i] === k); if (!mine.length) return;
    const count = Math.max(1, Math.round((total * mine.length) / free.length)), far = new Float64Array(n).fill(Infinity), C = [[pattern[2 * mine[0]], pattern[2 * mine[0] + 1]]];
    const gap = (i, q) => Math.hypot(pattern[2 * i] - q[0], pattern[2 * i + 1] - q[1]), nearest = (i) => { let b = 0, e = Infinity; C.forEach((q, j) => { const d = gap(i, q); if (d < e) { e = d; b = j; } }); return b; };
    while (C.length < count) { const last = C[C.length - 1]; let at = mine[0], best = -1; for (const i of mine) { const d = gap(i, last); if (d < far[i]) far[i] = d; if (far[i] > best) { best = far[i]; at = i; } } C.push([pattern[2 * at], pattern[2 * at + 1]]); }
    for (let r = 0; r < 12; r++) { const sum = C.map(() => [0, 0, 0]); for (const i of mine) { const s = sum[nearest(i)]; s[0] += pattern[2 * i]; s[1] += pattern[2 * i + 1]; s[2]++; } sum.forEach((s, j) => { if (s[2]) C[j] = [s[0] / s[2], s[1] / s[2]]; }); }
    const o = centre.length; for (const i of mine) c.patch[i] = o + nearest(i); for (const q of C) { centre.push(q); home.push(k); }
  });
  c.nPatch = centre.length; const rim = [], rimP = [], rimD = [];
  for (let q = 0; q < nt; q++) {
    const a = tD[4 * q], b = tD[4 * q + 1], d = tD[4 * q + 2], e = tD[4 * q + 3], S = [-a - b, a, b], T = [-d - e, d, e], at = new Map();
    for (let k = 0; k < 3; k++) { const g = c.patch[ti[3 * q + k]]; if (g === 255) continue; const v = at.get(g) || [0, 0]; v[0] += S[k]; v[1] += T[k]; at.set(g, v); }
    if (at.size === 1 && [0, 1, 2].every((k) => c.patch[ti[3 * q + k]] !== 255)) continue;
    const L = [...at]; if (!L.length) continue; rim.push(q); for (let k = 0; k < 3; k++) { rimP.push(L[k] ? L[k][0] : 255); rimD.push(L[k] ? L[k][1][0] : 0, L[k] ? L[k][1][1] : 0); }
  }
  c.rim = Uint32Array.from(rim); c.rimP = Uint8Array.from(rimP); c.rimD = Float64Array.from(rimD); c.patchQ = new Float64Array(c.nPatch ** 2);
}

/* THREADS. Every free point on one line of points along the warp and on one along the weft, following the mesh edges nearest the
   threads and going on across seams. A point has at most one link to either side of it, no line closes on itself, and no
   triangle has two links in the same direction, so a line can be taken out of the cloth and solved on its own (cpu.js, Threads).
   Where the mesh has no edge near a thread, as it has not if it was laid against the grain, a line ends.
     la   the points, line by line, warp lines first      lf   1 where a line begins
     tu   for each triangle, the place in la of its warp link and of its weft link, −1 for none. A link is named by its later end
     tw   how far moving that link's ends pulls the triangle's threads: weft and warp for the earlier end, then for the later */
function layThreads(c) {
  const { n, nt, ti, tD, tA, tk, w } = c, la = [], lf = [], corner = (q, k) => [k === 0 ? -tD[4 * q] - tD[4 * q + 1] : tD[4 * q + k - 1], k === 0 ? -tD[4 * q + 2] - tD[4 * q + 3] : tD[4 * q + 1 + k]];
  c.tu = new Int32Array(2 * nt).fill(-1); c.tw = new Float64Array(8 * nt);
  for (const along of [0, 1]) {                                     // 0 the warp, 1 the weft
    const edges = new Map();
    for (let q = 0; q < nt; q++) for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3, i = ti[3 * q + k], j = ti[3 * q + l]; if (w[i] === 0 || w[j] === 0) continue;
      const o = corner(q, (k + 2) % 3), weft = 2 * tA[q] * o[1], warp = -2 * tA[q] * o[0], on = along ? weft : warp, slant = Math.abs((along ? warp : weft) / on);      // the edge in the flat, from the corner across from it
      const key = i < j ? i * n + j : j * n + i, e = edges.get(key) ?? { slant: Infinity, tris: [] }; if (slant < e.slant) Object.assign(e, { slant, i, j, side: 2 * tk[q] + (on > 0 ? 1 : 0) }); e.tris.push([q, k, l]); edges.set(key, e);
    }
    const at = Array.from({ length: n }, () => []), full = new Uint8Array(nt), root = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    for (const e of [...edges.values()].filter((e) => e.slant <= 0.5).sort((a, b) => a.slant - b.slant || a.i - b.i || a.j - b.j)) {      // straightest first
      const { i, j, side, tris } = e; if (at[i].length > 1 || at[j].length > 1 || at[i].some((g) => g.side === side) || at[j].some((g) => g.side === (side ^ 1)) || tris.some(([q]) => full[q]) || find(i) === find(j)) continue;
      at[i].push({ to: j, side, tris }); at[j].push({ to: i, side: side ^ 1, tris }); for (const [q] of tris) full[q] = 1; root[find(i)] = find(j);
    }
    const done = new Uint8Array(n);
    for (let s = 0; s < n; s++) {
      if (w[s] === 0 || done[s] || at[s].length > 1) continue;
      for (let from = -1, i = s, link = null; ;) {
        done[i] = 1; if (link) for (const [q, k, l] of link.tris) { const later = ti[3 * q + l] === i; c.tu[2 * q + along] = la.length; c.tw.set([...corner(q, later ? k : l), ...corner(q, later ? l : k)], 8 * q + 4 * along); }
        lf.push(link ? 0 : 1); la.push(i); link = at[i].find((g) => g.to !== from); if (!link) break; from = i; i = link.to;
      }
    }
  }
  c.la = Uint32Array.from(la); c.lf = Uint8Array.from(lf);
}

/* Material numbers into per-triangle stiffness and Q. Called again whenever a material changes; the mesh does not. */
export function applyMaterials(c, materials = c.pieces.map((p) => p.material)) {
  c.pieces.forEach((p, k) => { p.material = materials[k]; });
  const has = c.pieces.map((p, k) => share(materials[k], p.mesh.h, p.pushed)), Ms = [];
  for (let q = 0; q < c.nt; q++) {
    const m = materials[c.tk[q]], A = c.tA[q], s = has[c.tk[q]] * BUCKLE;
    c.tK[3 * q] = A * m.kWeft; c.tK[3 * q + 1] = A * m.kWarp; c.tK[3 * q + 2] = A * m.shear;
    c.tc[2 * q] = 1 / (s * m.bWeft); c.tc[2 * q + 1] = 1 / (s * m.bWarp);
  }
  c.qv.fill(0); c.qd.fill(0);
  for (const b of c.B) {
    const M = bendMatrix(b, materials[b.k], has[b.k]); Ms.push(M);
    for (let e = 0; e < 3; e++) for (let g = 0; g < 3; g++) if (M[e][g] && b.edges[e].pts && b.edges[g].pts)
      for (const [i, ci] of b.edges[e].pts) for (const [j, cj] of b.edges[g].pts) if (i < j) c.qv[c.slot(i, j)] += M[e][g] * ci * cj;
  }
  for (const s of c.S) for (let a = 0; a < s.v.length; a++) for (let b = 0; b < s.v.length; b++) if (s.v[a] < s.v[b]) c.qv[c.slot(s.v[a], s.v[b])] += SEAM.k * s.c[a] * s.c[b];
  for (let i = 0; i < c.n; i++) for (let k = c.qp[i]; k < c.qp[i + 1]; k++) { c.qd[i] -= c.qv[k]; c.qd[c.qj[k]] -= c.qv[k]; }   // rows sum to zero
  c.foldFrom.forEach((from, f) => { let N = 0; for (const [t, e] of from) N += Ms[t][e][e]; c.fk[f] = (FOLDED * N) / c.fl[f]; }); c.qv0.set(c.qv); c.qd0.set(c.qd);
  const N = c.nPatch, { patch, patchQ } = c; patchQ.fill(0);        // Q as the patches feel it, flat: they only steer the solve
  for (let i = 0; i < c.n; i++) { const g = patch[i]; if (g !== 255) patchQ[g * N + g] += c.qd[i]; for (let k = c.qp[i]; k < c.qp[i + 1]; k++) { const e = patch[c.qj[k]]; if (g !== 255 && e !== 255) { patchQ[g * N + e] += c.qv[k]; patchQ[e * N + g] += c.qv[k]; } } }
  return c;
}
