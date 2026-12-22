/* draper-model.js — cut pieces, sewn and given materials, as the flat arrays both solvers run on.

   Pure: no DOM. Units: metres, kilograms, newtons, seconds.

   MATERIAL  { kWarp, kWeft   membrane stiffness, N/m: tension per metre of width at 100 % strain
               shear          shear stiffness, N/m (sets the bias; see BIAS)
               bWarp, bWeft   bending stiffness, N·m: moment per metre of width per unit curvature
               gsm            weight, g/m²
               mu             friction against the body
               setWarp, setWeft   the share of a stretch that does not come back (1 − recovery)
               compress       stiffness in compression as a share of stiffness in tension: cloth buckles instead }

   ENERGIES are physical, so a stiffness means the same at any mesh size.
     stretch   per triangle, from its flat coordinates: the weft thread vector wu and the warp thread vector wv
               (Baraff & Witkin 1998). ½ A (kWeft (|wu| − 1)² + kWarp (|wv| − 1)² + shear (wu·wv)²).
     bending   per triangle, a curvature tensor built from the bend across its three edges:
               κ = Σ θ_e l_e / (2 A) n_e ⊗ n_e  (Grinspun et al. 2006), θ_e l_e taken as the linear form K_e x of Bergou et
               al. 2006. ½ A (bWarp κ_pp² + bWeft κ_ww² + 2 √(bWarp bWeft) κ_wp²): exact for a constant curvature in any
               direction of a regular lattice, and warp and weft stay separate. (The usual sum over hinges is three times
               too stiff on such a lattice and mixes the two.) A free edge carries no moment: its bend is solved out.
               An edge against held cloth bends on the free side only.
     seam      a point of one piece held to a point on the other piece's edge: ½ k |x_a − Σ β x_b|². Where the two sides'
               points match, the cloth also bends across the seam as if it were whole.
   Bending and seams are both "a fixed combination of points", so they add up to ONE constant matrix Q (a number per pair
   of points, the same for x, y and z) whose rows sum to zero. Both solvers use it as it stands. */

export const BIAS = { stiffness: ({ kWarp, kWeft, shear }) => 4 / (1 / kWarp + 1 / kWeft + 1 / shear),
  shearFor: ({ kWarp, kWeft, bias }) => 1 / (4 / bias - 1 / kWarp - 1 / kWeft) };
export const SEAM = { k: 4e4 };             // N/m per stitched point: a tenth of a millimetre of gap at 4 N

/* pieces  [{ mesh, material, place(x, y) → [X, Y, Z], grain (radians, warp turned from pattern y), held(i, x, y) → bool,
              addMass(i, x, y) → kg }]
   seams   [{ a: { piece, ids }, b: { piece, ids } }]   ids run along each side in the direction they are sewn */
export function buildCloth({ pieces, seams = [] }) {
  const start = []; let n = 0;
  for (const p of pieces) { start.push(n); n += p.mesh.n; }
  const x0 = new Float64Array(3 * n), mass = new Float64Array(n), w = new Float64Array(n), mu = new Float64Array(n), flat = new Float64Array(2 * n);
  const pieceOf = new Uint8Array(n), held = new Uint8Array(n), pattern = new Float64Array(2 * n), T = [];
  pieces.forEach((p, k) => {
    const { mesh, material: m, grain = 0 } = p, o = start[k], X = mesh.X, cg = Math.cos(grain), sg = Math.sin(grain);
    for (let i = 0; i < mesh.n; i++) {
      const x = X[2 * i], y = X[2 * i + 1], v = o + i;
      flat[2 * v] = cg * x + sg * y; flat[2 * v + 1] = -sg * x + cg * y;        // (weft, warp)
      x0.set(p.place(x, y), 3 * v); pattern[2 * v] = x; pattern[2 * v + 1] = y;
      pieceOf[v] = k; mu[v] = m.mu ?? 0.3; held[v] = p.held && p.held(i, x, y) ? 1 : 0;
      if (p.addMass) mass[v] += p.addMass(i, x, y);
    }
    for (let t = 0; t < mesh.tris.length; t += 3) {
      const v = [o + mesh.tris[t], o + mesh.tris[t + 1], o + mesh.tris[t + 2]], [i, j, l] = v;
      const e1u = flat[2 * j] - flat[2 * i], e1v = flat[2 * j + 1] - flat[2 * i + 1], e2u = flat[2 * l] - flat[2 * i], e2v = flat[2 * l + 1] - flat[2 * i + 1];
      const det = e1u * e2v - e2u * e1v, area = det / 2;
      for (const q of v) mass[q] += (area * m.gsm) / 1000 / 3;
      T.push({ v, a: e2v / det, b: -e1v / det, c: -e2u / det, d: e1u / det, area, k, held: v.every((q) => held[q]) });
    }
  });
  for (let i = 0; i < n; i++) w[i] = held[i] ? 0 : 1 / mass[i];
  const S = [], twin = new Map();           // twin: "a-b" of one side → the matching edge of the other
  for (const s of seams) sew(pieces, start, s, S, twin, n);
  const B = bends(T, flat, twin, n);
  return pack({ n, x0, mass, w, mu, pieceOf, held, pattern, pieces, start, T: T.filter((t) => !t.held), B, S: S.filter((s) => s.v.some((i) => w[i] > 0)),
    faces: Uint32Array.from(T.flatMap((t) => t.v)) });
}

/* For every free triangle: its bend rows (one per edge that can carry a moment) and the numbers that turn material into
   their 3 × 3 coupling. A row is a list of points and weights whose sum is θ_e l_e, the bend across the edge times its length. */
function bends(T, flat, twin, n) {
  const key = (i, j) => (i < j ? i * n + j : j * n + i), side = new Map();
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
  const c = Math.sqrt(m.bWarp * m.bWeft), M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => { const p = b.edges[i].nn, q = b.edges[j].nn; return (m.bWarp * p[0] * q[0] + m.bWeft * p[1] * q[1] + 2 * c * p[2] * q[2]) / (4 * b.area); }));
  for (let e = 0; e < 3; e++) if (!b.edges[e].pts) { const d = M[e][e]; if (d > 0) for (let i = 0; i < 3; i++) if (i !== e) for (let j = 0; j < 3; j++) if (j !== e) M[i][j] -= (M[i][e] * M[e][j]) / d; for (let i = 0; i < 3; i++) M[i][e] = M[e][i] = 0; }
  return M;
}

/* Every boundary point of each side is held to the matching place, by share of length, on the other side. */
function sew(pieces, start, { a, b }, out, twin, n) {
  const run = (s) => { const { mesh } = pieces[s.piece]; let L = 0; const at = [0];
    for (let q = 1; q < s.ids.length; q++) { const i = s.ids[q - 1], j = s.ids[q]; L += Math.hypot(mesh.X[2 * j] - mesh.X[2 * i], mesh.X[2 * j + 1] - mesh.X[2 * i + 1]); at.push(L); }
    return { ids: s.ids.map((i) => i + start[s.piece]), at: at.map((d) => d / L) }; };
  const A = run(a), B = run(b), same = A.ids.length === B.ids.length && A.at.every((t, q) => Math.abs(t - B.at[q]) < 1e-6);
  if (same) {
    const key = (i, j) => (i < j ? i * n + j : j * n + i);
    A.ids.forEach((i, q) => { out.push({ v: [i, B.ids[q]], c: [1, -1] }); if (q) { const ka = key(A.ids[q - 1], i), kb = key(B.ids[q - 1], B.ids[q]); twin.set(ka, kb); twin.set(kb, ka); } });
    return;
  }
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
  const out = { n, x0: m.x0, mass: m.mass, w, mu: m.mu, pieceOf: m.pieceOf, held: m.held, heldIds, nHeld: heldIds.length, pattern: m.pattern, start: m.start, pieces, faces: m.faces, S, B,
    nt, ti: new Uint32Array(3 * nt), tD: new Float64Array(4 * nt), tA: new Float64Array(nt), tk: new Uint8Array(nt), tK: new Float64Array(3 * nt), tSet: new Float64Array(2 * nt), tc: new Float64Array(nt) };
  T.forEach((t, q) => { out.ti.set(t.v, 3 * q); out.tD.set([t.a, t.b, t.c, t.d], 4 * q); out.tA[q] = t.area; out.tk[q] = t.k; });
  // the pattern of Q: for each point, the higher-numbered points it shares a bend or a seam with
  const rows = Array.from({ length: n }, () => new Map()), link = (ids) => { for (const i of ids) for (const j of ids) if (i < j) rows[i].set(j, 0); };
  for (const b of B) link([...new Set(b.edges.flatMap((e) => (e.pts || []).map((p) => p[0])))]);
  for (const s of S) link(s.v);
  out.qp = new Uint32Array(n + 1); rows.forEach((r, i) => { out.qp[i + 1] = out.qp[i] + r.size; });
  out.qj = new Uint32Array(out.qp[n]); out.qv = new Float64Array(out.qp[n]); out.qd = new Float64Array(n);
  rows.forEach((r, i) => { [...r.keys()].sort((a, b) => a - b).forEach((j, k) => { out.qj[out.qp[i] + k] = j; r.set(j, out.qp[i] + k); }); });
  out.slot = (i, j) => rows[i].get(j);
  applyMaterials(out);
  return out;
}

/* Material numbers into per-triangle stiffness and Q. Called again whenever a material changes; the mesh does not. */
export function applyMaterials(c, materials = c.pieces.map((p) => p.material)) {
  c.pieces.forEach((p, k) => { p.material = materials[k]; });
  for (let q = 0; q < c.nt; q++) {
    const m = materials[c.tk[q]], A = c.tA[q];
    c.tK[3 * q] = A * m.kWeft; c.tK[3 * q + 1] = A * m.kWarp; c.tK[3 * q + 2] = A * m.shear; c.tc[q] = m.compress ?? 1;
  }
  c.qv.fill(0); c.qd.fill(0);
  for (const b of c.B) {
    const M = bendMatrix(b, materials[b.k]);
    for (let e = 0; e < 3; e++) for (let g = 0; g < 3; g++) if (M[e][g] && b.edges[e].pts && b.edges[g].pts)
      for (const [i, ci] of b.edges[e].pts) for (const [j, cj] of b.edges[g].pts) if (i < j) c.qv[c.slot(i, j)] += M[e][g] * ci * cj;
  }
  for (const s of c.S) for (let a = 0; a < s.v.length; a++) for (let b = 0; b < s.v.length; b++) if (s.v[a] < s.v[b]) c.qv[c.slot(s.v[a], s.v[b])] += SEAM.k * s.c[a] * s.c[b];
  for (let i = 0; i < c.n; i++) for (let k = c.qp[i]; k < c.qp[i + 1]; k++) { c.qd[i] -= c.qv[k]; c.qd[c.qj[k]] -= c.qv[k]; }   // rows sum to zero
  return c;
}
