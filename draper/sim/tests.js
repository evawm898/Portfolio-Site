/* draper/sim/tests.js — the lab tests behind a fabric card, run on simulated cloth. Pure: no DOM.

   Each test builds the specimen the way the lab cuts it, runs it to rest, and reads the number the lab would write down.
   A specimen has no seams, so its mesh points and the points that move are numbered alike.
   docs/fabric-card.md describes the real procedures. `watch(sim, info)` is called every few steps so a page can draw. */
import { meshPiece, circleLoop, rectOutline } from './mesh.js';
import { buildCloth } from './model.js';
import { CpuCloth } from './cpu.js';

const DT = 1 / 60;

/* Steps until nothing moves faster than `tol` (m/s) for six frames running. Returns simulated seconds.
   One long substep per frame gets most cloth to rest soonest, but it can hold a fold that is ready to snap over. A run
   still moving after `patience` seconds goes on with four short ones, which let it. */
export function settle(sim, { sub = 1, tol = 2e-4, max = 20, patience = 8, watch = null, info = {} } = {}) {
  let t = 0, still = 0, k = 0;
  while (t < max && still < 6) { sim.step(DT, t < patience ? sub : 4 * sub); t += DT; still = sim.speed() < tol ? still + 1 : 0; if (watch && ++k % 4 === 0) watch(sim, { ...info, t }); }
  return { t, still: still >= 6 };
}

/* ---------- strip: stretch % at a load, then recovery % ----------
   A 5 × 20 cm strip along warp, weft or the bias, pulled evenly across its ends to the card's load, read, let go, read
   again. Let go it springs back at once, and every step has to be solved to the end: what is a little short at one moment
   is pushed together at the next, where threads have hardly any force to come out again. Eighty iterations are just enough. */
export function stripTest(material, { load, along = 'warp', h = 0.0075, spin = 0, width = 0.05, length = 0.2, iterations = 120, watch = null } = {}) {
  const mesh = meshPiece({ outline: rectOutline(width, length), h, spin }), X = mesh.X;
  const cloth = buildCloth({ pieces: [{ mesh, material, grain: along === 'warp' ? 0 : along === 'weft' ? Math.PI / 2 : Math.PI / 4, place: (x, y) => [x - width / 2, y - length / 2, 0] }] });
  const sim = new CpuCloth(cloth, { gravity: [0, 0, 0], damping: 20, iterations });
  const pull = (T) => { sim.f.fill(0); for (const [side, dir] of [[0, -1], [2, 1]]) { const ids = mesh.sides[side]; for (let q = 1; q < ids.length; q++) { const l = Math.abs(X[2 * ids[q]] - X[2 * ids[q - 1]]) / 2; for (const i of [ids[q - 1], ids[q]]) sim.f[3 * i + 1] += dir * T * l; } } };
  const mean = (side) => mesh.sides[side].reduce((s, i) => s + sim.x[3 * i + 1], 0) / mesh.sides[side].length, stretch = () => ((mean(2) - mean(0)) / length - 1) * 100;
  sim.creep = 0.05;                              // seconds: long enough to follow, short enough that a hold is a full hold
  pull(load); settle(sim, { tol: 1e-5, watch, info: { test: 'strip', along, phase: 'loaded' } }); const loaded = stretch();
  pull(0); settle(sim, { tol: 1e-5, watch, info: { test: 'strip', along, phase: 'released' } }); const left = stretch();
  return { stretch_pct: loaded, left_pct: left, recovery_pct: ((loaded - left) / loaded) * 100, sim };
}

/* ---------- cantilever: bending length ----------
   A strip slid out over an edge until its tip touches a plane 41.5° below the horizontal; half the overhang. Here the
   overhang is solved for: each trial is a strip clamped at the edge and left to droop. The mesh has at least eight rows
   over the overhang, and as many of them, and of points across the clamp, at every trial: one more or less moves the reading
   by 0.4 %. The strip is `pushed`: it is bent one way from flat, so it feels the threads rubbing as well as the spring in
   them (model.js, rub). */
export const PLANE_DEG = 41.5;
export function overhangTest(material, { overhang, rows = 8, along = 'warp', spin = 0, width = 0.05, across = Math.max(2, Math.round((width * rows) / overhang)), watch = null } = {}) {
  const e = overhang / rows, back = 2 * e;
  const edge = Array.from({ length: across - 1 }, (_, i) => [(width * (i + 1)) / across, 0]);
  const mesh = meshPiece({ outline: [[0, -back], [width, -back], [width, 0], [width, overhang], [0, overhang], [0, 0]], loops: [edge], h: e, spin });
  const cloth = buildCloth({ pieces: [{ mesh, material, grain: along === 'warp' ? 0 : Math.PI / 2, place: (x, y) => [x - width / 2, 0, y], held: (i, x, y) => y <= 1e-9, pushed: true }] });
  const sim = new CpuCloth(cloth, { damping: 22, iterations: 40 });
  settle(sim, { tol: 1e-4, watch, info: { test: 'cantilever', along, overhang } });
  let y = 0, z = 0; const tip = mesh.sides[3]; for (const i of tip) { y += sim.x[3 * i + 1]; z += sim.x[3 * i + 2]; }
  return { angle: (Math.atan2(-y, z) * 180) / Math.PI, sim };
}
export function cantileverTest(material, { expect, h = 0.0075, width = 0.05, ...opt }) {      // expect: the bending length to make the mesh for and to start from, metres
  const rows = Math.max(8, Math.round((2 * expect) / h)), across = Math.max(2, Math.round((width * rows) / (2 * expect))), f = (L) => overhangTest(material, { ...opt, width, rows, across, overhang: L }).angle - PLANE_DEG;
  let a = 2 * expect, fa = f(a), b = a * (fa > 0 ? 0.93 : 1.07), fb = f(b), n = 2;
  while (Math.abs(fb) > 0.02 && n < 14) { const c = Math.min(1.4 * b, Math.max(0.6 * b, b - (fb * (b - a)) / (fb - fa || 1e-9))); a = b; fa = fb; b = c; fb = f(b); n++; }
  return { bending_length_cm: (b / 2) * 100, solves: n, off_deg: fb };
}

/* ---------- drape circle: drape coefficient and nodes ----------
   A 30 cm circle over an 18 cm disc (Cusick). The part on the disc is held flat; the ring outside falls and folds.
   Seen from above, DC = (shadow − disc) / (circle − disc).

   LET DOWN SLOWLY. Dropped all at once the ring crumples into more folds than it needs, and stays that way: silk satin read
   55 % and chiffon 47 where they can hang at 50 and 38. Labs know this, and bounce the specimen until it finds its natural
   folds. Here its weight comes on over four seconds, gently at first, and the folds form where they are easiest.

   PLACEMENTS. A specimen is never laid down twice the same way, so labs average several. A placement here slides the mesh to
   another place under the circle and starts the ring with another flutter of a tenth of a millimetre. One reading is good to
   about two points; five that are spread evenly average to within half a point, twice as well as five at random.
   Twenty-four iterations read the same as sixty to a fifth of a point, in three fifths of the time. */
export const LOWER = 4;                          // seconds for the weight to come on
export function placements(count, from = 0) {    // from: 0 for the ones that are tuned on, anything else for a set that shares none of them
  const g = Math.max(1, Math.round(0.382 * count)), wrap = (v) => v - Math.floor(v); return Array.from({ length: count }, (_, i) => ({ seed: from + i + 1, shift: [wrap(i / count + 0.37 * from), wrap((g * i) / count + 0.61 * from)] }));
}
export function drapeSpecimen(material, { sample = 0.3, disc = 0.18, h = 0.0075, spin = 0, shift = [0, 0] } = {}) {
  const outline = circleLoop(sample / 2, h), mesh = meshPiece({ outline, sampled: true, loops: [circleLoop(disc / 2, h)], h, spin, shift }), r0 = disc / 2 + 1e-6;
  return { mesh, cloth: buildCloth({ pieces: [{ mesh, material, place: (x, y) => [x, 0, y], held: (i, x, y) => Math.hypot(x, y) <= r0 }] }) };
}
export function flutter(cloth, seed, size = 1e-4) {
  const x = cloth.x0.slice();
  for (let i = 0; i < cloth.n; i++) if (cloth.w[i]) { const a = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453; x[3 * i + 1] += (a - Math.floor(a) - 0.5) * 2 * size; }
  return x;
}
export function drapeTest(material, { sample = 0.3, disc = 0.18, h = 0.0075, spin = 0, place = placements(1)[0], lower = LOWER, sub = 1, iterations = 24, damping = 12, tol = 5e-4, max = 20, watch = null, specimen = null, ...rest } = {}) {
  const { cloth } = specimen || drapeSpecimen(material, { sample, disc, h, spin, shift: place.shift }), info = { test: 'drape', seed: place.seed };
  const sim = new CpuCloth(cloth, { damping, iterations, ...rest }), [, g] = sim.gravity; sim.reset(flutter(cloth, place.seed));
  for (let k = 1, all = Math.round(lower / DT); k <= all; k++) { sim.gravity = [0, g * (k / all) ** 2, 0]; sim.step(DT, sub); if (watch && k % 4 === 0) watch(sim, { ...info, t: k * DT }); }
  sim.gravity = [0, g, 0]; const run = settle(sim, { sub, tol, max, watch, info });
  return { ...readDrape(sim.x, cloth.faces, { sample, disc }), ...run, sim };
}

/* The shadow from above as a radius for every direction, the area under it, and the lobes around it. */
export function silhouette(x, faces, disc, rays = 720) {
  const r = new Float64Array(rays).fill(disc / 2), step = (2 * Math.PI) / rays;
  const edge = (i, j) => {                                       // where the shadow of an edge crosses each ray
    const ax = x[3 * i], ay = x[3 * i + 2], bx = x[3 * j], by = x[3 * j + 2]; let p = Math.atan2(ay, ax), q = Math.atan2(by, bx), d = q - p;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; if (d < 0) { p = q; d = -d; } if (p < 0) p += 2 * Math.PI;
    for (let k = Math.ceil(p / step); k * step <= p + d; k++) { const c = Math.cos(k * step), s = Math.sin(k * step), den = c * (by - ay) - s * (bx - ax); if (Math.abs(den) < 1e-15) continue; const t = (ax * by - ay * bx) / den; if (t > r[k % rays]) r[k % rays] = t; }
  };
  for (let t = 0; t < faces.length; t += 3) { edge(faces[t], faces[t + 1]); edge(faces[t + 1], faces[t + 2]); edge(faces[t + 2], faces[t]); }
  return r;
}
export function readDrape(x, faces, { sample, disc }) {
  const r = silhouette(x, faces, disc), n = r.length; let area = 0; for (let k = 0; k < n; k++) area += (r[k] * r[k] * Math.PI) / n;
  const A = Math.PI * (sample / 2) ** 2, D = Math.PI * (disc / 2) ** 2;
  return { drape_coefficient_pct: (100 * (area - D)) / (A - D), nodes: countNodes(r), outline: r };
}
/* A node is a lobe that stands at least `proud` metres above the hollows on both sides of it. */
export function countNodes(r, proud = 0.003) {
  const n = r.length, w = 7, s = r.map((_, k) => { let t = 0; for (let d = -w; d <= w; d++) t += r[(k + d + n) % n]; return t / (2 * w + 1); });
  let lo = 0; for (let k = 1; k < n; k++) if (s[k] < s[lo]) lo = k;
  let nodes = 0, floor = s[lo], top = -Infinity, up = true;       // walk once round from the deepest hollow
  for (let q = 1; q <= n; q++) { const v = s[(lo + q) % n]; if (up) { if (v > top) top = v; if (top - floor >= proud && top - v >= proud) { nodes++; up = false; floor = v; } else if (v < floor && top - floor < proud) { floor = v; top = v; } } else { if (v < floor) floor = v; if (v - floor >= proud) { up = true; top = v; } } }
  return nodes;
}
