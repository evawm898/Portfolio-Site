/* draper-scenes.js — the mixed-material demo and the benchmark cloth. Pure: no DOM. Units: metres. */
import { meshPiece, rectOutline } from './draper-mesh.js';
import { buildCloth } from './draper-model.js';
import { buildCollider, cylinderMesh } from './draper-collider.js';
import { strainOf, tensionOf } from './draper-cpu.js';

const run = (mesh, side, back = false) => { const ids = mesh.sides[side].slice(); return back ? ids.reverse() : ids; };

/* A woven rectangle sewn to a knit one, laid over a cylinder with a weight in each hem.
     end    sewn end to end, the seam along the top: each side hangs from the other, so both carry the same load
     beside sewn side by side, the seam running over the cylinder: the two share the load, each as stiffly as it can
   materials [woven, knit]; hem: kilograms in each hem, spread evenly along it. */
export const DEMO = { width: 0.3, length: 0.4, radius: 0.08, bar: 0.34, h: 0.01 };
export function mixedDemo({ materials, h = DEMO.h, hem = 0.6, layout = 'end' }) {
  const { width: W, length: L, radius, bar } = DEMO, body = buildCollider(cylinderMesh({ radius, length: bar })), y0 = radius + body.skin + 0.0005;
  const mesh = layout === 'end' ? meshPiece({ outline: rectOutline(W, L), h }) : meshPiece({ outline: rectOutline(W / 2, 2 * L), h });
  const pieces = layout === 'end'
    ? [{ mesh, material: materials[0], place: (x, y) => [x - W / 2, y0, y - L] }, { mesh, material: materials[1], place: (x, y) => [x - W / 2, y0, y] }]
    : [{ mesh, material: materials[0], place: (x, y) => [x - W / 2, y0, y - L] }, { mesh, material: materials[1], place: (x, y) => [x, y0, y - L] }];
  // sides of a rectangle: 0 bottom, 1 right, 2 top, 3 left, each running anticlockwise
  const seams = layout === 'end' ? [{ a: { piece: 0, ids: run(mesh, 2) }, b: { piece: 1, ids: run(mesh, 0, true) } }] : [{ a: { piece: 0, ids: run(mesh, 1) }, b: { piece: 1, ids: run(mesh, 3, true) } }];
  const cloth = buildCloth({ pieces, seams }), hems = layout === 'end' ? [[0, 0], [1, 2]] : [[0, 0], [1, 0], [0, 2], [1, 2]], own = cloth.mass.slice();
  const setHem = (kg) => {
    cloth.mass.set(own); const X = mesh.X;
    for (const [p, side] of hems) { const ids = mesh.sides[side], share = (layout === 'end' ? 1 : 0.5) * kg, len = layout === 'end' ? W : W / 2;
      for (let q = 1; q < ids.length; q++) { const l = Math.hypot(X[2 * ids[q]] - X[2 * ids[q - 1]], X[2 * ids[q] + 1] - X[2 * ids[q - 1] + 1]); for (const i of [ids[q - 1], ids[q]]) cloth.mass[cloth.point[i + cloth.start[p]]] += (share * l) / (2 * len); } }
  };
  setHem(hem);
  return { cloth, body, seams, layout, setHem, names: ['Woven', 'Knit'], read: (x) => readPieces(cloth, x, layout) };
}

/* What each piece is doing: strain and load along its length, averaged over its area, and how much longer it is. */
function readPieces(c, x, layout) {
  const e = strainOf(c, x), T = tensionOf(c, x), out = c.pieces.map(() => ({ area: 0, strain: 0, load: 0, peak: 0, most: 0 }));
  for (let q = 0; q < c.nt; q++) { const o = out[c.tk[q]], a = c.tA[q]; o.area += a; o.strain += a * e[3 * q + 1]; o.load += a * T[3 * q + 1]; o.peak = Math.max(o.peak, e[3 * q + 1]); o.most = Math.max(o.most, T[3 * q + 1]); }
  return out.map((o, k) => ({ strain_pct: (100 * o.strain) / o.area, peak_pct: 100 * o.peak, load_N_per_m: o.load / o.area, most_N_per_m: o.most, longer_pct: 100 * (lengthOf(c, x, k) - 1) }));
}
/* Length over rest length, along columns of the cloth from one end to the other. */
function lengthOf(c, x, k) {
  const { mesh } = c.pieces[k], o = c.start[k], X = mesh.X, [lo, hi] = [0, 2].map((s) => mesh.sides[s]), rest = X[2 * hi[0] + 1] - X[2 * lo[0] + 1]; let sum = 0, n = 0;
  // walk across the triangles along lines of constant x: exact on a flat triangle, whatever the mesh
  const w = X[2 * lo[lo.length - 1]] - X[2 * lo[0]], lines = [0.2, 0.35, 0.5, 0.65, 0.8].map((f) => X[2 * lo[0]] + f * w + 1e-7);
  for (const u of lines) { let len = 0; for (let t = 0; t < mesh.tris.length; t += 3) { const hit = []; for (let e = 0; e < 3; e++) { const i = mesh.tris[t + e], j = mesh.tris[t + (e + 1) % 3], a = X[2 * i], b = X[2 * j]; if ((a < u) !== (b < u)) { const f = (u - a) / (b - a); hit.push([0, 1, 2].map((q) => x[3 * c.point[o + i] + q] * (1 - f) + x[3 * c.point[o + j] + q] * f)); } } if (hit.length === 2) len += Math.hypot(hit[0][0] - hit[1][0], hit[0][1] - hit[1][1], hit[0][2] - hit[1][2]); } sum += len / rest; n++; }
  return sum / n;
}

/* One square metre, half woven and half knit, dropped over a cylinder about the size of a body. */
export const BENCH_EDGES = [0.03, 0.02, 0.015, 0.012, 0.01];
export function benchScene({ materials, h }) {
  const body = buildCollider(cylinderMesh({ radius: 0.15, length: 1.2, segments: 128 }), { cell: 0.01 }), y0 = 0.15 + body.skin + 0.02, mesh = meshPiece({ outline: rectOutline(0.5, 1), h });
  const cloth = buildCloth({ pieces: [{ mesh, material: materials[0], place: (x, y) => [x - 0.5, y0, y - 0.5] }, { mesh, material: materials[1], place: (x, y) => [x, y0, y - 0.5] }], seams: [{ a: { piece: 0, ids: run(mesh, 1) }, b: { piece: 1, ids: run(mesh, 3, true) } }] });
  return { cloth, body };
}
