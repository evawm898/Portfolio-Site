/* draper/sim/model.js — cut pieces, sewn and given materials, as the flat arrays both solvers run on.

   Pure: no DOM. Units: metres, kilograms, newtons, seconds.

   MATERIAL  { kWarp, kWeft   membrane stiffness, N/m: tension per metre of width at 100 % strain
               shear          shear stiffness, N/m (sets the bias; see BIAS)
               bWarp, bWeft   bending stiffness, N·m: moment per metre of width per unit curvature
               twist          how the cloth bends on the bias: twisting stiffness as a share of √(bWarp bWeft). 1 bends
                              alike in every direction; near 0, yarns turn past each other and the bias is soft
               gsm            weight, g/m²
               mu             friction against the body
               setWarp, setWeft   the share of a stretch that does not come back (1 − recovery) }
   Pushed along its threads, cloth does not shorten, it wrinkles. Wrinkles finer than the mesh cannot be drawn, so their
   effect is put in as a ceiling on compression: the load at which a strip one mesh edge long buckles, π² B / h².

   ENERGIES are physical, so a stiffness means the same at any mesh size.
     stretch   per triangle, from its flat coordinates: the weft thread vector wu and the warp thread vector wv
               (Baraff & Witkin 1998). ½ A (kWeft (|wu| − 1)² + kWarp (|wv| − 1)² + shear (wu·wv)²).
     bending   per triangle, a curvature tensor built from the bend across its three edges:
               κ = Σ θ_e l_e / (2 A) n_e ⊗ n_e  (Grinspun et al. 2006), θ_e l_e taken as the linear form K_e x of Bergou et
               al. 2006. ½ A (bWarp κ_pp² + bWeft κ_ww² + 2 twist √(bWarp bWeft) κ_wp²): exact for a constant curvature in any
               direction of a regular lattice, and warp and weft stay separate. (The usual sum over hinges is three times
               too stiff on such a lattice and mixes the two.) A free edge carries no moment: its bend is solved out.
               An edge against held cloth bends on the free side only.
     seam      where the two sides' points match, a stitched pair IS one point: no gap can open, both pieces pull on it, and
               the cloth bends across it as if it were whole. Where they do not (one side eased into a longer one with
               its own spacing), each is held to its place on the other edge by a spring: ½ k |x_a − Σ β x_b|².
   Bending and seams are both "a fixed combination of points", so they add up to ONE constant matrix Q (a number per pair
   of points, the same for x, y and z) whose rows sum to zero. Both solvers use it as it stands.

   PATCHES. The solvers pass news from point to neighbour, one mesh edge per iteration, so with the few iterations a phone
   can afford a stiff cloth would fall and swing as if through treacle. The cloth is therefore also cut into a couple of
   dozen patches that can each shift as one; solving for those exactly, alongside, carries the large movements. */

export const BIAS = { stiffness: ({ kWarp, kWeft, shear }) => 4 / (1 / kWarp + 1 / kWeft + 1 / shear),
  shearFor: ({ kWarp, kWeft, bias }) => 1 / (4 / bias - 1 / kWarp - 1 / kWeft) };
const BUCKLE = (Math.PI ** 2 * Math.sqrt(3)) / 4;                  // π² / h² times the area of a triangle of edge h: the ceiling is this × B, whatever the mesh
export const SEAM = { k: 2e4 };             // N/m per point of an unmatched seam: a tenth of a millimetre of gap at 2 N

/* pieces  [{ mesh, material, place(x, y) → [X, Y, Z], grain (radians, warp turned from pattern y), held(i, x, y) → bool,
              addMass(i, x, y) → kg }]
   seams   [{ a: { piece, ids }, b: { piece, ids } }]   ids run along each side in the direction they are sewn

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
      const row = { nn: [np * np, nw * nw, np * nw], pts: null };
      if (other) { const o = T[other[0]], m = o.held ? 2 : 1; row.pts = [...half(t, e), ...half(o, other[1])].map(([p, c]) => [p, m * c]); }
      edges.push(row);
    }
    if (edges.some((e) => e.pts)) out.push({ edges, area: t.area, k: t.k });
  });
  return out;
}
/* the 3 × 3 coupling of a triangle's three bends, free edges solved out (Schur complement) */
function bendMatrix(b, m) {
  const c = (m.twist ?? 1) * Math.sqrt(m.bWarp * m.bWeft), M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => { const p = b.edges[i].nn, q = b.edges[j].nn; return (m.bWarp * p[0] * q[0] + m.bWeft * p[1] * q[1] + 2 * c * p[2] * q[2]) / (4 * b.area); }));
  for (let e = 0; e < 3; e++) if (!b.edges[e].pts) { const d = M[e][e]; if (d > 0) for (let i = 0; i < 3; i++) if (i !== e) for (let j = 0; j < 3; j++) if (j !== e) M[i][j] -= (M[i][e] * M[e][j]) / d; for (let i = 0; i < 3; i++) M[i][e] = M[e][i] = 0; }
  return M;
}

/* Joins the two sides by share of length: matching points become one (weld), others are tied to the edge across from them. */
function sew(pieces, start, { a, b }, out, twin, key, weld) {
  const run = (s) => { const { mesh } = pieces[s.piece]; let L = 0; const at = [0];
    for (let q = 1; q < s.ids.length; q++) { const i = s.ids[q - 1], j = s.ids[q]; L += Math.hypot(mesh.X[2 * j] - mesh.X[2 * i], mesh.X[2 * j + 1] - mesh.X[2 * i + 1]); at.push(L); }
    return { ids: s.ids.map((i) => i + start[s.piece]), at: at.map((d) => d / L) }; };
  const A = run(a), B = run(b), same = A.ids.length === B.ids.length && A.at.every((t, q) => Math.abs(t - B.at[q]) < 1e-6);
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
  out.slot = (i, j) => rows[i].get(j);
  cutPatches(out, m.patches);
  applyMaterials(out);
  return out;
}

/* patch[i]: the patch a free point belongs to (255 for a held one). Patches are even in size and never span two pieces.
   Inside a patch that shifts as one nothing strains, so only the triangles on patch borders matter: rim lists them, with
   the patches at their corners (rimP) and how far a shift of each stretches the weft and warp threads (rimD). */
function cutPatches(c, wanted) {
  const { n, w, pieceOf, pattern, ti, tD, nt } = c, free = []; for (let i = 0; i < n; i++) if (w[i] > 0) free.push(i);
  const total = Math.max(1, Math.min(wanted, Math.round(free.length / 40))), centre = [], home = []; c.patch = new Uint8Array(n).fill(255);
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

/* Material numbers into per-triangle stiffness and Q. Called again whenever a material changes; the mesh does not. */
export function applyMaterials(c, materials = c.pieces.map((p) => p.material)) {
  c.pieces.forEach((p, k) => { p.material = materials[k]; });
  for (let q = 0; q < c.nt; q++) {
    const m = materials[c.tk[q]], A = c.tA[q];
    c.tK[3 * q] = A * m.kWeft; c.tK[3 * q + 1] = A * m.kWarp; c.tK[3 * q + 2] = A * m.shear;
    c.tc[2 * q] = 1 / (BUCKLE * m.bWeft); c.tc[2 * q + 1] = 1 / (BUCKLE * m.bWarp);
  }
  c.qv.fill(0); c.qd.fill(0);
  for (const b of c.B) {
    const M = bendMatrix(b, materials[b.k]);
    for (let e = 0; e < 3; e++) for (let g = 0; g < 3; g++) if (M[e][g] && b.edges[e].pts && b.edges[g].pts)
      for (const [i, ci] of b.edges[e].pts) for (const [j, cj] of b.edges[g].pts) if (i < j) c.qv[c.slot(i, j)] += M[e][g] * ci * cj;
  }
  for (const s of c.S) for (let a = 0; a < s.v.length; a++) for (let b = 0; b < s.v.length; b++) if (s.v[a] < s.v[b]) c.qv[c.slot(s.v[a], s.v[b])] += SEAM.k * s.c[a] * s.c[b];
  for (let i = 0; i < c.n; i++) for (let k = c.qp[i]; k < c.qp[i + 1]; k++) { c.qd[i] -= c.qv[k]; c.qd[c.qj[k]] -= c.qv[k]; }   // rows sum to zero
  const N = c.nPatch, { patch, patchQ } = c; patchQ.fill(0);        // Q as the patches feel it
  for (let i = 0; i < c.n; i++) { const g = patch[i]; if (g !== 255) patchQ[g * N + g] += c.qd[i]; for (let k = c.qp[i]; k < c.qp[i + 1]; k++) { const e = patch[c.qj[k]]; if (g !== 255 && e !== 255) { patchQ[g * N + e] += c.qv[k]; patchQ[e * N + g] += c.qv[k]; } } }
  return c;
}
