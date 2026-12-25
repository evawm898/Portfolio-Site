/* draper/sim/scenes.js — what the page drapes: the mixed-material demo, a circle, a flounce, and the benchmark cloth.
   Pure: no DOM. Units: metres. */
import { meshPiece, rectOutline, circleLoop } from './mesh.js';
import { buildCloth } from './model.js';
import { buildCollider, cylinderMesh, joinColliders } from './collider.js';
import { CpuCloth, strainOf, tensionOf } from './cpu.js';
import { surfaceOf, crossings } from './crossings.js';

const run = (mesh, side, back = false) => { const ids = mesh.sides[side].slice(); return back ? ids.reverse() : ids; };

/* The mesh edges the page offers, in metres. The example cards are tuned and stored at each. */
export const MESHES = [0.01, 0.015, 0.02];

/* Two rectangles, a woven and a knit unless told otherwise, sewn together and laid over a cylinder with a weight in each hem.
     end    sewn end to end, the seam along the top: each side hangs from the other, so both carry the same load
     beside sewn side by side, the seam running over the cylinder: the two share the load, each as stiffly as it can
   materials: one for each; hem: kilograms in each hem, spread evenly along it. */
export const DEMO = { width: 0.3, length: 0.4, radius: 0.08, bar: 0.34, h: 0.01 };
export function mixedDemo({ materials, h = DEMO.h, hem = 0.6, layout = 'end', names = ['Woven', 'Knit'] }) {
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
  return { cloth, body, seams, layout, setHem, names, read: (x) => readPieces(cloth, x, layout), slid: (x) => slidFrom(cloth, mesh.sides[2], radius + body.skin, x) };
}

/* Sewn end to end: how far the seam has slid from the top of the cylinder, along the cylinder and then straight down, in metres.
   Negative is towards the first piece. */
function slidFrom(c, side, R, x) {
  let y = 0, z = 0; for (const i of side) { y += x[3 * c.point[i + c.start[0]] + 1] / side.length; z += x[3 * c.point[i + c.start[0]] + 2] / side.length; }
  return Math.sign(z) * (y > 0 ? R * Math.atan2(Math.abs(z), y) : (R * Math.PI) / 2 - y);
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
   ring of more than one turn does not lie flat.
   It starts spread out level, and since the hem is far longer than the circle it lies on, standing in flutes: at every
   distance from the limb the waves are as high as that much cloth needs. Laid flat instead, with the hem squeezed into half
   its length, it ends up hanging the same, a second or two later. */
export const FLOUNCE = { limb: 0.05, depth: 0.16, turns: 2, flutes: 8 };
export function flounceScene({ material, h = DEMO.h, limb = FLOUNCE.limb, depth = FLOUNCE.depth, turns = FLOUNCE.turns, flutes = FLOUNCE.flutes }) {
  const inner = limb / turns, outer = inner + depth, count = Math.ceil(2 * turns), each = (2 * Math.PI * turns) / count, body = buildCollider(cylinderMesh({ radius: limb - 0.002, length: 0.5, axis: 1 })), top = 0.1;
  const around = (r) => Math.max(2, Math.round((r * each) / h)), rows = Math.round(depth / h), arc = (r, from, to, n) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / n; return [r * Math.cos(a), r * Math.sin(a)]; }), end = (a, from, to) => Array.from({ length: rows }, (_, i) => { const r = from + ((to - from) * i) / rows; return [r * Math.cos(a), r * Math.sin(a)]; });
  const outline = [...arc(outer, 0, each, around(outer)), ...end(each, outer, inner), ...arc(inner, each, 0, around(inner)), ...end(0, inner, outer)], mesh = meshPiece({ outline, sampled: true, h }), N = outline.length, ids = (from) => Array.from({ length: rows + 1 }, (_, i) => (from + i) % N);
  const stand = ruffle({ limb, depth, turns, flutes });
  const pieces = Array.from({ length: count }, (_, k) => ({ mesh, material, held: (i, x, y) => Math.hypot(x, y) < inner + 1e-6,
    place: (x, y) => { let a = Math.atan2(y, x); if (a < -1e-9) a += 2 * Math.PI; const [R, up, t] = stand((k * each + a) / turns, Math.hypot(x, y) - inner); return [R * Math.cos(t), top + up, R * Math.sin(t)]; } }));
  const far = ids(around(outer)), near = ids(around(outer) + rows + around(inner)), seams = pieces.map((_, k) => ({ a: { piece: k, ids: far }, b: { piece: (k + 1) % count, ids: near.slice().reverse() } }));
  return { cloth: buildCloth({ pieces, seams }), body, seams };
}

/* A ring of cloth round a limb, longer than the circles it lies on, standing in even waves, so that hardly any of it is
   stretched or squeezed. Returns where the cloth at a given share of the way round (an angle, 0 to 2π) and distance out ends
   up: how far from the middle, how high, and at what angle. */
function ruffle({ limb, depth, turns, flutes }) {
  const N = 40, rows = 64, wave = (R, A) => { const at = [0]; for (let i = 0; i < N; i++) { const s = (A * flutes * Math.cos((2 * Math.PI * (i + 0.5)) / N)) / R; at.push(at[i] + Math.sqrt(1 + s * s) / N); } return at; };      // length along one wave, as a share of the circle under it
  const long = (out) => limb + turns * out, high = (R, out) => { let lo = 0, hi = 1; for (let q = 0; q < 30; q++) { const A = (lo + hi) / 2; if (R * wave(R, A)[N] < long(out)) lo = A; else hi = A; } return (lo + hi) / 2; };
  const T = [[limb, 0]]; for (let j = 1; j <= rows; j++) { const d = depth / rows, out = j * d, [R0, A0] = T[j - 1]; let R = R0 + d, A = A0; for (let q = 0; q < 6; q++) { A = high(R, out); R = R0 + d * Math.sqrt(Math.max(0.1, 1 - ((A - A0) / d) ** 2 / 2)); } T.push([R, A]); }      // rising costs reach, half as much on average as at the crests
  return (a, out) => {
    const f = Math.min(rows - 1e-9, Math.max(0, (out / depth) * rows)), j = Math.floor(f), [R, A] = [0, 1].map((e) => T[j][e] + (f - j) * (T[j + 1][e] - T[j][e])), at = wave(R, A), turn = (a * flutes) / (2 * Math.PI), n = Math.floor(turn), want = (turn - n) * at[N]; let i = 0; while (i < N - 1 && at[i + 1] < want) i++;
    const t = (2 * Math.PI * (n + (i + (want - at[i]) / (at[i + 1] - at[i])) / N)) / flutes; return [R, A * Math.sin(flutes * t), t];
  };
}

/* One square metre, half woven and half knit, dropped over a cylinder about the size of a body. */
export const BENCH_EDGES = [0.03, 0.02, 0.015, 0.012, 0.01];
export function benchScene({ materials, h }) {
  const body = buildCollider(cylinderMesh({ radius: 0.15, length: 1.2, segments: 128 }), { cell: 0.01 }), y0 = 0.15 + body.skin + 0.02, mesh = meshPiece({ outline: rectOutline(0.5, 1), h }), seams = [{ a: { piece: 0, ids: run(mesh, 1) }, b: { piece: 1, ids: run(mesh, 3, true) } }];
  const cloth = buildCloth({ pieces: [{ mesh, material: materials[0], place: (x, y) => [x - 0.5, y0, y - 0.5] }, { mesh, material: materials[1], place: (x, y) => [x, y0, y - 0.5] }], seams });
  return { cloth, body, seams };
}

/* A garment put together elsewhere (draper/drape.js): pieces meshed and placed round a body, seams by point number.
   Everything given is plain data, so it can be handed to a worker.
     pieces  [{ mesh: { n, X, tris, h }, material, grain, at }]   at: [x, y, z] of every mesh point, where it starts
     seams   [{ a: { piece, ids }, b: { piece, ids }, matched }]
     body    [{ positions, indices }], closed meshes that may overlap (collider.js, joinColliders)
   A stitched point starts halfway between the places its two sides gave it, and that can be inside the body. So every point
   nearer the body than `clear` is first moved straight out to it. */
export function garmentScene({ pieces, seams, body: meshes, cell = 0.008, clear = 0.003 }) {
  const body = joinColliders(meshes.map((m) => buildCollider(m, { cell })));
  const cloth = buildCloth({ seams, pieces: pieces.map(({ mesh, material, grain, at }) => { const where = new Map(); for (let i = 0; i < mesh.n; i++) where.set(`${mesh.X[2 * i]} ${mesh.X[2 * i + 1]}`, i); return { mesh, material, grain, place: (x, y) => { const i = 3 * where.get(`${x} ${y}`); return [at[i], at[i + 1], at[i + 2]]; } }; }) });
  const x = cloth.x0, out = [0, 0, 0, 0]; let moved = 0;
  for (let round = 0; round < 4; round++) for (let i = 0; i < cloth.n; i++) { const a = 3 * i; if (!body.distance(x[a], x[a + 1], x[a + 2], out) || out[0] >= clear) continue; const far = clear - out[0] + 1e-4; x[a] += far * out[1]; x[a + 1] += far * out[2]; x[a + 2] += far * out[3]; if (!round) moved++; }
  return { cloth, body, seams, moved };
}

/* A garment being draped, a sixtieth of a second at a time, on the JavaScript solver with self-collision. Used by worker.js for
   the page and by the checks in Node, so both drape the same way.
     step()    one frame; returns the milliseconds it took       rest     nothing has moved faster than 2 mm/s for 20 frames
     count()   how often the cloth passes through itself now     most     the worst count so far, the start included */
export class Draping {
  constructor(data, { iterations = 20, damping = 5, substeps = 2 } = {}) {
    Object.assign(this, garmentScene(data)); this.substeps = substeps; this.sim = new CpuCloth(this.cloth, { iterations, damping, collider: this.body, self: true });
    this.surface = surfaceOf(this.cloth); this.start = this.most = crossings(this.surface, this.cloth.x0); this.now = this.start; this.frames = 0; this.still = 0; this.speed = 0; this.ms = 0;
  }
  step() { const from = performance.now(); this.sim.step(1 / 60, this.substeps); const ms = performance.now() - from; this.speed = this.sim.speed(); this.still = this.speed < 2e-3 ? this.still + 1 : 0; this.frames++; this.ms += (ms - this.ms) / Math.min(this.frames, 20); return ms; }
  count(where = null) { this.now = crossings(this.surface, this.sim.x, where); this.most = Math.max(this.most, this.now); return this.now; }
  get rest() { return this.still > 20; }
  get time() { return this.frames / 60; }
  strain(out) { return strainOf(this.cloth, this.sim.x, out); }
}
