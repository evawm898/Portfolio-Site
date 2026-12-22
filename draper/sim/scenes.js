/* draper/sim/scenes.js — what the page drapes: the mixed-material demo, a circle, a flounce, and the benchmark cloth.
   Pure: no DOM. Units: metres. */
import { meshPiece, rectOutline, circleLoop } from './mesh.js';
import { buildCloth } from './model.js';
import { buildCollider, cylinderMesh } from './collider.js';
import { strainOf, tensionOf } from './cpu.js';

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

/* A circle of cloth laid flat on the demo's cylinder and let go: it falls into folds that lie on each other. */
export const CIRCLE = { radius: 0.28 };
export function circleScene({ material, h = DEMO.h, radius = CIRCLE.radius }) {
  const body = buildCollider(cylinderMesh({ radius: DEMO.radius, length: DEMO.bar })), y0 = DEMO.radius + body.skin + 0.001, mesh = meshPiece({ outline: circleLoop(radius, h), sampled: true, h });
  return { cloth: buildCloth({ pieces: [{ mesh, material, place: (x, y) => [x, y0, y] }] }), body, seams: [] };
}

/* A flounce: a flat ring cut open, `turns` full circles long, its inner edge held round an upright limb. The more turns, the
   more cloth there is at the hem and the deeper it folds. Cut from half circles sewn end to end, as it would be, since a
   ring of more than one turn does not lie flat. It starts spread out level, a little wavy so that it has a way to fall. */
export const FLOUNCE = { limb: 0.05, depth: 0.16, turns: 2 };
export function flounceScene({ material, h = DEMO.h, limb = FLOUNCE.limb, depth = FLOUNCE.depth, turns = FLOUNCE.turns }) {
  const inner = limb / turns, outer = inner + depth, count = Math.ceil(2 * turns), each = (2 * Math.PI * turns) / count, body = buildCollider(cylinderMesh({ radius: limb - 0.002, length: 0.5, axis: 1 })), top = 0.1;
  const around = (r) => Math.max(2, Math.round((r * each) / h)), rows = Math.round(depth / h), arc = (r, from, to, n) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / n; return [r * Math.cos(a), r * Math.sin(a)]; }), end = (a, from, to) => Array.from({ length: rows }, (_, i) => { const r = from + ((to - from) * i) / rows; return [r * Math.cos(a), r * Math.sin(a)]; });
  const outline = [...arc(outer, 0, each, around(outer)), ...end(each, outer, inner), ...arc(inner, each, 0, around(inner)), ...end(0, inner, outer)], mesh = meshPiece({ outline, sampled: true, h }), N = outline.length, ids = (from) => Array.from({ length: rows + 1 }, (_, i) => (from + i) % N);
  const pieces = Array.from({ length: count }, (_, k) => ({ mesh, material, held: (i, x, y) => Math.hypot(x, y) < inner + 1e-6,
    place: (x, y) => { let a = Math.atan2(y, x); if (a < -1e-9) a += 2 * Math.PI; a = (k * each + a) / turns; const out = Math.hypot(x, y) - inner; return [(limb + out) * Math.cos(a), top + 0.004 * Math.sin(9 * a) * (out / depth), (limb + out) * Math.sin(a)]; } }));
  const far = ids(around(outer)), near = ids(around(outer) + rows + around(inner)), seams = pieces.map((_, k) => ({ a: { piece: k, ids: far }, b: { piece: (k + 1) % count, ids: near.slice().reverse() } }));
  return { cloth: buildCloth({ pieces, seams }), body, seams };
}

/* One square metre, half woven and half knit, dropped over a cylinder about the size of a body. */
export const BENCH_EDGES = [0.03, 0.02, 0.015, 0.012, 0.01];
export function benchScene({ materials, h }) {
  const body = buildCollider(cylinderMesh({ radius: 0.15, length: 1.2, segments: 128 }), { cell: 0.01 }), y0 = 0.15 + body.skin + 0.02, mesh = meshPiece({ outline: rectOutline(0.5, 1), h }), seams = [{ a: { piece: 0, ids: run(mesh, 1) }, b: { piece: 1, ids: run(mesh, 3, true) } }];
  const cloth = buildCloth({ pieces: [{ mesh, material: materials[0], place: (x, y) => [x - 0.5, y0, y - 0.5] }, { mesh, material: materials[1], place: (x, y) => [x, y0, y - 0.5] }], seams });
  return { cloth, body, seams };
}
