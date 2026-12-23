#!/usr/bin/env node
/* verify-sim.mjs — runs the bars of tools/draper/SIM-PLAN.md again, on the tree as it is.

     node tools/draper/verify-sim.mjs                      everything
     node tools/draper/verify-sim.mjs --only P4,D          some of it
     node tools/draper/verify-sim.mjs --negative-control   breaks a copy of the solver in one place at a time and
                                                              requires the check that owns that place to notice
     … --mutant loose-seam,soft-wall                          some of those

   Needs nothing but Node; the checks run side by side, one thread each. The page, WebGPU and the drawing have their own
   check, verify-sim-page.mjs.

   Where each expected number comes from: a formula written out here, or the fabric card. Never the solver. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { storeText } from './calibrate.mjs';

const HOME = fileURLToPath(new URL('../../draper/sim/', import.meta.url)), SITE = fileURLToPath(new URL('../../', import.meta.url)), H = 0.01, LOAD = 98.1;      // the page's mesh edge to begin with, and 500 g on 5 cm: the load on every example card
const FILES = readdirSync(HOME).filter((f) => f.endsWith('.js')), PAGE = ['draper-sim.js', 'draper-sim.html', 'draper-sim.css'], PURE = ['card', 'mesh', 'model', 'collider', 'cpu', 'tests', 'calibrate', 'calibrated', 'scenes', 'bench', 'self', 'search', 'crossings', 'pace', 'library', 'fit'];
async function modules(root) { const M = {}; for (const f of PURE) Object.assign(M, await import(pathToFileURL(join(root, `${f}.js`)).href)); return M; }

/* ---------- helpers ---------- */
const near = (name, got, want, pct, unit = '') => [Math.abs(got / want - 1) * 100 <= pct, `${name}: ${got.toFixed(3)}${unit}, should be ${want.toFixed(3)}${unit} (${signed((got / want - 1) * 100, 2)} %, bar ${pct} %)`];
const signed = (v, d) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`;
/* runs until nothing moves for a third of a second; says so if it never does */
function rest(sim, { sub = 2, max = 8, tol = 2e-3 } = {}) { let k = 0, still = 0, most = 0; while (k < max * 60 && still < 20) { sim.step(1 / 60, sub); const s = sim.speed(); most = Math.max(most, s); still = s < tol ? still + 1 : 0; k++; } return { ok: still >= 20, seconds: (k - still) / 60, most }; }
function pullEnds(M, sim, mesh, sides, T, o = 0) { for (const [side, dir] of sides) { const ids = mesh.sides[side], X = mesh.X; for (let q = 1; q < ids.length; q++) { const l = Math.hypot(X[2 * ids[q]] - X[2 * ids[q - 1]], X[2 * ids[q] + 1] - X[2 * ids[q - 1] + 1]) / 2; for (const i of [ids[q - 1], ids[q]]) sim.f[3 * sim.c.point[i + o] + 1] += dir * T * l; } } }
const deepest = (sim, body) => { const o = [0, 0, 0, 0]; let d = Infinity; for (let i = 0; i < sim.c.n; i++) if (body.distance(sim.x[3 * i], sim.x[3 * i + 1], sim.x[3 * i + 2], o)) d = Math.min(d, o[0]); return Math.max(0, -d); };
/* a 10 cm strip bent over a 16 cm cylinder, a load on each end */
function overCylinder(M, material, T, iterations) {
  const R = 0.08, W = 0.1, mesh = M.meshPiece({ outline: M.rectOutline(W, 0.35), h: H }), body = M.buildCollider(M.cylinderMesh({ radius: R, length: 0.3 }));
  const place = (x, y) => { const s = y - 0.175, r = R + 0.003, q = (Math.PI / 2) * r; return Math.abs(s) <= q ? [x - W / 2, r * Math.cos(s / r), r * Math.sin(s / r)] : [x - W / 2, q - Math.abs(s), Math.sign(s) * r]; };
  const sim = new M.CpuCloth(M.buildCloth({ pieces: [{ mesh, material, place }] }), { collider: body, damping: 3, iterations }); pullEnds(M, sim, mesh, [[0, -1], [2, -1]], T); return { sim, body };
}
/* the fewest iterations the page ever uses */
const least = (M) => M.PACE.least;
/* a stored result, and the two cloths of the demo */
const tuned = (M, name, h = H) => M.CALIBRATED.find((r) => r.name === name && r.h === h), two = (M, h = H) => ['Stiff woven', 'Soft knit'].map((name) => tuned(M, name, h).material);
const springy = (m) => ({ ...m, setWarp: 0, setWeft: 0 });
/* Runs a scene and counts, at every frame, how often the cloth passes through itself. The count is crossings.js, which shares
   nothing with self.js; Xcount holds it to answers worked out by hand. */
function crossed(M, { cloth, body }, { self = true, seconds = 3, damping = 5, iterations = 20, kick = null } = {}) {
  const surface = M.surfaceOf(cloth), sim = new M.CpuCloth(cloth, { collider: body, iterations, damping, self }), start = M.crossings(surface, sim.x); let worst = 0, frames = 0; if (kick) kick(sim);
  for (let k = 0; k < seconds * 60; k++) { sim.step(1 / 60, 2); const c = M.crossings(surface, sim.x); worst = Math.max(worst, c); if (c) frames++; } return { sim, start, worst, frames, end: M.crossings(surface, sim.x) };
}
const never = (name, r) => [r.start === 0 && r.worst === 0, `${name}, ${r.sim.c.n} points: ${r.worst ? `passes through itself in ${r.frames} frames, ${r.worst} places at worst` : `0 crossings in every one of ${Math.round(60 * r.sim.time)} frames`}${r.start ? `, and in ${r.start} before it started` : ''}`];
/* chiffon, with all a card leaves open at its loosest: it folds as sharply as the mesh lets it */
const limp = (M, h = H) => ({ ...tuned(M, 'Chiffon', h).material, ...M.dial(-1) });
/* How far a strip cut at 45° stretches under T newtons a metre, from the material law alone. Its sides and ends are free, so
   it narrows by a, tilts by c and lengthens by d until the energy per area, less the work of the load, is least (Newton).
   For small loads this is Hooke's T (1/kWarp + 1/kWeft + 1/shear) / 4; at a few per cent a square turned to a diamond is stiffer. */
function biasStretch(m, T) {
  const W = ([a, c, d]) => { const u = Math.hypot(a, d + c) / Math.SQRT2 - 1, v = Math.hypot(a, d - c) / Math.SQRT2 - 1, s = (d * d - c * c - a * a) / 2; return (m.kWeft * u * u + m.kWarp * v * v + m.shear * s * s) / 2 - T * d; };
  const q = [1, 0, 1], e = 1e-4, at = (i, j, si, sj) => { const p = q.slice(); p[i] += si * e; p[j] += sj * e; return W(p); };
  for (let n = 0; n < 40; n++) {
    const g = [0, 1, 2].map((i) => (at(i, i, 0.5, 0.5) - at(i, i, -0.5, -0.5)) / (2 * e)), A = [0, 1, 2].map((i) => [...[0, 1, 2].map((j) => (at(i, j, 1, 1) - at(i, j, 1, -1) - at(i, j, -1, 1) + at(i, j, -1, -1)) / (4 * e * e)), -g[i]]);
    for (let i = 0; i < 3; i++) { for (let r = i + 1; r < 3; r++) { const f = A[r][i] / A[i][i]; for (let k = i; k < 4; k++) A[r][k] -= f * A[i][k]; } } const x = [0, 0, 0]; for (let i = 2; i >= 0; i--) { x[i] = A[i][3]; for (let k = i + 1; k < 3; k++) x[i] -= A[i][k] * x[k]; x[i] /= A[i][i]; } x.forEach((v, i) => { q[i] += v; });
  }
  return q[2] - 1;
}

/* ---------- the checks ---------- */
const CHECKS = {
  /* P1 and P3: a strip against Hooke's law, solved with few and many substeps and iterations */
  async P1(M) {
    const out = [];
    for (const [name, stored] of [['woven', M.CALIBRATED[0]], ['knit', M.CALIBRATED[1]]]) {
      const m = springy(stored.material), hooke = (T) => (T * (1 / m.kWarp + 1 / m.kWeft + 1 / m.shear)) / 4;
      for (const [along, T, want, by = ''] of [['warp', LOAD, LOAD / m.kWarp], ['weft', LOAD, LOAD / m.kWeft], ['bias', 0.49, hooke(0.49), ' by Hooke'], ['bias', 4.9, biasStretch(m, 4.9), ' by the exact law']]) for (const [sub, iterations] of name === 'woven' ? [[1, 20], [2, 10], [4, 10], [8, 5]] : [[2, 10]]) {
        const mesh = M.meshPiece({ outline: M.rectOutline(0.05, 0.2), h: H }), cloth = M.buildCloth({ pieces: [{ mesh, material: m, grain: { warp: 0, weft: Math.PI / 2, bias: Math.PI / 4 }[along], place: (x, y) => [x, y, 0] }] });
        const sim = new M.CpuCloth(cloth, { gravity: [0, 0, 0], damping: 20, iterations }); pullEnds(M, sim, mesh, [[0, -1], [2, 1]], T); rest(sim, { sub, tol: 1e-6, max: 20 });
        const y = (side) => mesh.sides[side].reduce((s, i) => s + sim.x[3 * i + 1], 0) / mesh.sides[side].length, got = (y(2) - y(0)) / 0.2 - 1;
        out.push(near(`${name}, ${along}, ${T} N/m${by}, ${sub} substep${sub > 1 ? 's' : ''} × ${iterations}`, 100 * got, 100 * want, 1, ' %'));
      }
    }
    return out;
  },
  /* P2: a strip droops to 41.5° at an overhang of twice ∛(B / weight), Peirce's bending length. The tuner steers by small
     differences, so a strip made a little stiffer has to read a little longer, by the cube root, without jumps */
  async P2(M) {
    const out = [], strip = M.CALIBRATED[0].material, reads = Array.from({ length: 13 }, (_, k) => { const f = 1.02 ** (k - 6); return M.cantileverTest({ ...strip, bWarp: f * strip.bWarp }, { expect: M.CARDS[0].bending_length_cm.warp / 100 }).bending_length_cm / Math.cbrt(f); }), stray = 100 * (Math.max(...reads) / Math.min(...reads) - 1);
    out.push([stray < 0.1, `woven, at 13 stiffnesses 2 % apart: the readings stray ${stray.toFixed(3)} % from their cube root (bar 0.1 %)`]); for (const [name, stored] of [['woven', M.CALIBRATED[0]], ['knit', M.CALIBRATED[1]]]) for (const [along, k] of [['warp', 'bWarp'], ['weft', 'bWeft']]) { const m = stored.material, want = 100 * Math.cbrt(m[k] / ((m.gsm / 1000) * 9.81)); out.push(near(`${name}, ${along}, bending length`, M.cantileverTest(m, { expect: (want / 100) * 1.15, along, h: H }).bending_length_cm, want, 3, ' cm')); } return out;
  },
  /* P4: a square of cloth on a slope one degree either side of where friction gives way */
  async P4(M) {
    const out = [], mesh = M.meshPiece({ outline: M.rectOutline(0.08, 0.08), h: H });
    for (const [k, mu] of [[0, 0.35], [1, 0.1]]) for (const off of [-1, 1]) {
      const s = Math.atan(mu) + (off * Math.PI) / 180, c = Math.cos(s), n = Math.sin(s), body = M.buildCollider(M.slabMesh({ width: 0.6, depth: 0.2, slope: -s }), { skin: 0.001 });
      const cloth = M.buildCloth({ pieces: [{ mesh, material: { ...M.CALIBRATED[k].material, mu }, place: (x, y) => [c * (x - 0.24) + n * 0.0012, -n * (x - 0.24) + c * 0.0012, y - 0.04] }] }), sim = new M.CpuCloth(cloth, { collider: body, damping: 0, iterations: 20 });
      const at = () => { let q = 0; for (let i = 0; i < cloth.n; i++) q += sim.x[3 * i] * c - sim.x[3 * i + 1] * n; return q / cloth.n; }; for (let q = 0; q < 30; q++) sim.step(1 / 60, 2); const a = at(); for (let q = 0; q < 60; q++) sim.step(1 / 60, 2); const moved = 1000 * (at() - a);
      out.push([off < 0 ? Math.abs(moved) < 0.05 : moved > 50, `friction ${mu}, ${signed(off, 0)}° from ${((Math.atan(mu) * 180) / Math.PI).toFixed(1)}°: ${off < 0 ? 'holds' : 'slides'}, ${Math.abs(moved).toFixed(2)} mm in a second`]);
    }
    return out;
  },
  /* P5: how far a seam opens under the card's load, with matching and with unmatched points either side */
  async P5(M) {
    const out = [], W = 0.1, L = 0.15;
    for (const other of [H, 1.37 * H]) {
      const a = M.meshPiece({ outline: M.rectOutline(W, L), h: H }), b = M.meshPiece({ outline: M.rectOutline(W, L), h: other }), [woven, knit] = M.CALIBRATED.map((c) => c.material);
      const cloth = M.buildCloth({ pieces: [{ mesh: a, material: woven, place: (x, y) => [x, y - L, 0] }, { mesh: b, material: knit, place: (x, y) => [x, y, 0] }], seams: [{ a: { piece: 0, ids: a.sides[2].slice() }, b: { piece: 1, ids: b.sides[0].slice().reverse() } }] });
      const sim = new M.CpuCloth(cloth, { gravity: [0, 0, 0], damping: 20, iterations: 40 }); pullEnds(M, sim, a, [[0, -1]], LOAD); pullEnds(M, sim, b, [[2, 1]], LOAD, cloth.start[1]); for (let k = 0; k < 240; k++) sim.step(1 / 60, 1);
      // each point of one side against the straight line through the two nearest of the other
      const P = (piece, i) => [0, 1, 2].map((e) => sim.x[3 * cloth.point[cloth.start[piece] + i] + e]), A = a.sides[2].map((i) => P(0, i)), B = b.sides[0].map((i) => P(1, i)); let gap = 0;
      for (const p of A) { let best = Infinity; for (let q = 1; q < B.length; q++) { const u = B[q - 1], v = B[q], d = v.map((x, e) => x - u[e]), t = Math.min(1, Math.max(0, p.reduce((s, x, e) => s + (x - u[e]) * d[e], 0) / d.reduce((s, x) => s + x * x, 0))); best = Math.min(best, Math.hypot(...p.map((x, e) => x - u[e] - t * d[e]))); } gap = Math.max(gap, best); }
      out.push([gap < 0.01 * H, `${A.length} points sewn to ${B.length}: opens ${(1000 * gap).toFixed(3)} mm, ${((100 * gap) / H).toFixed(2)} % of an edge (bar 1 %)`]);
    }
    return out;
  },
  /* P6: how deep a loaded cloth sinks into the body, and that it comes to rest there */
  async P6(M) {
    const out = []; for (const [name, k, it] of [['woven', 0, least(M)], ['woven', 0, 40], ['knit', 1, least(M)], ['knit', 1, 40]]) { const { sim, body } = overCylinder(M, M.CALIBRATED[k].material, LOAD, it), r = rest(sim, { max: 6 }), d = 1000 * deepest(sim, body); out.push([d < 0.1, `${name}, ${LOAD} N/m on each end, ${it} iterations: ${d.toFixed(4)} mm deep (bar 0.1)`], [r.ok, `${name}, ${it} iterations: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'never comes to rest'}`]); } return out;
  },
  /* P7: a sheet folded along a line by θ pushes back with its bending stiffness times θ, over the width the mesh bends it
     across. Of a cloth's stiffness, what its threads rub away does not count here, and a coarse mesh gets more (written out
     again: 1 + (h / 19 mm)²). The bias bends with (bWarp + bWeft + 2 twist √(bWarp bWeft)) / 4. The ends of a fold are softer,
     so what is read is how much more a fold 10 cm longer takes. Along the squares' diagonals the whole fold sits on one line of
     edges and is stiffer than it should be */
  async P7(M) {
    const m = { ...tuned(M, 'Stiff woven').material, rub: 0.3, twist: 0.4 }, has = 0.7 * (1 + (H / 0.019) ** 2), r = Math.SQRT1_2, bias = (m.bWarp + m.bWeft + 2 * 0.4 * Math.sqrt(m.bWarp * m.bWeft)) / 4, out = [], meshes = [0.1, 0.2].map((side) => M.meshPiece({ outline: M.rectOutline(side, side), h: H }));
    const torque = (mesh, d, t) => {
      const mid = mesh.X[2 * mesh.sides[2][0]] / 2, c = M.buildCloth({ pieces: [{ mesh, material: m, place: (x, y) => { const u = x - mid, v = y - mid, a = u * d[0] + v * d[1], b = v * d[0] - u * d[1]; return b > 1e-9 ? [a, b * Math.cos(t), b * Math.sin(t)] : [a, b, 0]; } }] }), x = c.x0, f = new Float64Array(3 * c.n); M.refold(c, x);
      for (let i = 0; i < c.n; i++) for (let k = c.qp[i]; k < c.qp[i + 1]; k++) for (let e = 0; e < 3; e++) { const j = c.qj[k], g = c.qv[k] * (x[3 * j + e] - x[3 * i + e]); f[3 * i + e] -= g; f[3 * j + e] += g; }
      let turn = 0; for (let i = 0; i < c.n; i++) if (x[3 * i + 2] > 1e-9) turn += x[3 * i + 1] * f[3 * i + 2] - x[3 * i + 2] * f[3 * i + 1]; return Math.abs(turn);
    };
    for (const [name, d, B, gap, more, bar] of [['warp', [1, 0], m.bWarp, H, 0.1, 1], ['weft', [0, 1], m.bWeft, H, 0.1, 1], ['bias', [r, -r], bias, r * H, 0.1 / r, 1], ['bias, along the diagonals', [r, r], bias, r * H, 0.1 / r, 12]]) {
      const off = [5, 30, 60, 90].map((deg) => { const t = (deg * Math.PI) / 180; return 100 * ((torque(meshes[1], d, t) - torque(meshes[0], d, t)) / ((has * B * more * t) / gap) - 1); });
      out.push([off.slice(0, 3).every((v) => Math.abs(v) < bar) && Math.abs(off[3]) < 12, `folded across the ${name}: ${[5, 30, 60, 90].map((deg, i) => `${deg}° ${signed(off[i], 1)} %`).join(', ')} (bar ${bar} % up to 60°, 12 % at 90°)`]);
    }
    const s = M.circleScene({ material: two(M, 0.02)[1], h: 0.02 }), sim = new M.CpuCloth(s.cloth, { collider: s.body, iterations: 10 }); let fresh = 0; for (let k = 0; k < 20; k++) sim.step(1 / 60, 2);
    for (let k = 0; k < 4; k++) { const from = sim.x.slice(); sim.substep(1 / 120); const used = s.cloth.qv.slice(); M.refold(s.cloth, from); if (used.every((v, i) => v === s.cloth.qv[i])) fresh++; } out.push([fresh === 4, `every substep works with the folds it starts from, none older: ${fresh} of 4`]);
    return out;
  },
  /* P8: let go of, a strip keeps the share of its stretch that the material says stays, and no more. It springs back at once, and
     a step not solved to the end leaves it pushed together. At 15 mm, where that shows most */
  async P8(M) { const out = [], h = 0.015; for (const name of ['Stiff woven', 'Silk satin', 'Chiffon']) for (const [along, k] of [['warp', 'setWarp'], ['weft', 'setWeft']]) { const m = tuned(M, name, h).material, got = M.stripTest(m, { load: LOAD, along, h }).recovery_pct, want = 100 * (1 - m[k]); out.push([Math.abs(got - want) < 0.1, `${name.toLowerCase()}, ${along}: ${got.toFixed(2)} % of the stretch comes back, should be ${want.toFixed(2)} (bar 0.1 points)`]); } return out; },
  /* O: ten times the load, all at once. It cannot be solved in the time given; it has to come back all the same */
  async O(M) { const out = []; for (const [name, k, it] of [['woven', 0, 6], ['woven', 0, 10], ['knit', 1, 6]]) { const { sim } = overCylinder(M, M.CALIBRATED[k].material, 1000, it), r = rest(sim, { max: 5 }); out.push([r.ok, `${name}, 1000 N/m at once, ${it} iterations: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'does not recover'}, fastest ${r.most.toPrecision(2)} m/s`]); } return out; },
  /* F: with the fewest iterations the page uses, does cloth still fall and swing at the right speed? */
  async F(M) {
    const mesh = M.meshPiece({ outline: M.rectOutline(0.5, 0.5), h: 0.02 }), out = [], sheet = (m, held) => M.buildCloth({ pieces: [{ mesh, material: m, place: (x, y) => [x, 0, y], held }] });
    for (const [name, k] of [['woven', 0], ['knit', 1]]) {
      const m = M.CALIBRATED[k].material, sim = new M.CpuCloth(sheet(m), { damping: 0, iterations: least(M) }); for (let q = 0; q < 15; q++) sim.step(1 / 60, 2); let v = 0; for (let i = 0; i < sim.c.n; i++) v -= sim.v[3 * i + 1] / sim.c.n; out.push(near(`${name}, falling freely for a quarter of a second`, v, 9.81 / 4, 1, ' m/s'));
      const run = (iterations) => { const s = new M.CpuCloth(sheet(m, (i, x, y) => y < 1e-9), { damping: 1, iterations }); for (let q = 0; q < 18; q++) s.step(1 / 60, 2); return s; }, a = run(least(M)), b = run(80); let far = 0, moved = 0; for (let i = 0; i < a.c.n; i++) { far = Math.max(far, Math.hypot(...[0, 1, 2].map((e) => a.x[3 * i + e] - b.x[3 * i + e]))); moved = Math.max(moved, Math.hypot(...[0, 1, 2].map((e) => b.x[3 * i + e] - b.c.x0[3 * i + e]))); }
      out.push([far < 0.1 * moved, `${name}, let go from the horizontal: ${least(M)} iterations are ${((100 * far) / moved).toFixed(1)} % off 80 after 0.3 s (bar 10 %)`]);
    }
    return out;
  },
  /* T: thrown at the body at 5 m/s, a hand's breadth a step. Nothing may come out on the other side */
  async T(M) {
    const mesh = M.meshPiece({ outline: M.rectOutline(0.3, 0.3), h: H }), body = M.buildCollider(M.cylinderMesh({ radius: 0.08, length: 0.4 })), out = [];
    for (const [name, k] of [['woven', 0], ['knit', 1]]) { const sim = new M.CpuCloth(M.buildCloth({ pieces: [{ mesh, material: M.CALIBRATED[k].material, place: (x, y) => [x - 0.15, 0.13, y - 0.15] }] }), { collider: body, damping: 2, iterations: least(M) }); for (let i = 0; i < sim.c.n; i++) sim.v[3 * i + 1] = -5; let d = 0; for (let q = 0; q < 60; q++) { sim.step(1 / 60, 2); d = Math.max(d, deepest(sim, body)); } out.push([d < 6e-4, `${name}, thrown down at 5 m/s: never more than ${(1000 * d).toFixed(2)} mm in (bar 0.6)`]); }
    return out;
  },
  /* S: thrown along a cylinder, sliding to a stop, against a solve with 40 times the work: at the twenty iterations the page
     begins with, and at the fewest it uses */
  async S(M) {
    const mesh = M.meshPiece({ outline: M.rectOutline(0.12, 0.12), h: 0.012 }), body = M.buildCollider(M.cylinderMesh({ radius: 0.05, length: 0.5, segments: 64 }), { cell: 0.006 }), out = [];
    for (const [name, k] of [['woven', 0], ['knit', 1]]) for (const speed of [0.8, 0.4]) {
      const run = (sub, iterations) => { const sim = new M.CpuCloth(M.buildCloth({ pieces: [{ mesh, material: M.CALIBRATED[k].material, place: (x, y) => [x - 0.16, 0.053, y - 0.06] }] }), { iterations, collider: body, damping: 1 }), { n } = sim.c; for (let i = 0; i < n; i++) sim.v[3 * i] = speed; for (let q = 0; q < 20; q++) sim.step(1 / 60, sub); let far = 0; for (let i = 0; i < n; i++) far += (1000 * (sim.x[3 * i] - sim.c.x0[3 * i])) / n; return far; };
      const best = run(8, 200); for (const [iterations, bar] of [[20, 10], [least(M), 30]]) out.push(near(`${name}, thrown at ${speed} m/s, ${iterations} iterations, slides`, run(2, iterations), best, bar, ' mm'));
    }
    return out;
  },
  /* R: the drape reader, on shapes whose answer is known */
  async R(M) {
    const { mesh, cloth } = M.drapeSpecimen(M.CALIBRATED[1].material, { h: H }), out = [], shape = (r) => { const x = new Float64Array(3 * cloth.n); for (let i = 0; i < mesh.n; i++) { const a = mesh.X[2 * i], b = mesh.X[2 * i + 1], q = Math.hypot(a, b), t = Math.atan2(b, a), s = q <= 0.09 + 1e-9 ? q : 0.09 + ((q - 0.09) / 0.06) * (r(t) - 0.09); x[3 * i] = s * Math.cos(t); x[3 * i + 2] = s * Math.sin(t); } return M.readDrape(x, cloth.faces, { sample: 0.3, disc: 0.18 }); };
    for (const [name, r, dc, nodes] of [['flat', () => 0.15, 100, 0], ['hanging straight down', () => 0.09, 0, 0], ...[4, 7].map((k) => [`${k} folds`, (t) => 0.12 + 0.015 * Math.cos(k * t), (100 * (0.12 ** 2 + 0.015 ** 2 / 2 - 0.09 ** 2)) / (0.15 ** 2 - 0.09 ** 2), k])]) { const got = shape(r); out.push([Math.abs(got.drape_coefficient_pct - dc) < 1 && got.nodes === nodes, `${name}: reads ${got.drape_coefficient_pct.toFixed(2)} % and ${got.nodes} nodes, should be ${dc.toFixed(2)} % and ${nodes}`]); }
    return out;
  },
  /* K: a card with something wrong is refused, by name; one with everything right is read */
  async K(M) {
    const good = M.CARDS[0], says = (c) => { try { M.readCard(c); return null; } catch (e) { return e.message; } }, out = [[says(good) === null, 'the example card is read']];
    for (const [name, change, word] of [['no weight', { weight_gsm: undefined }, 'weight_gsm'], ['stretch as text', { stretch: { ...good.stretch, warp_pct: '0.8' } }, 'stretch.warp_pct'], ['a drape of 780 %', { drape: { coefficient_pct: 780 } }, 'drape.coefficient_pct'], ['another format', { format: 'x' }, 'format'], ['a newer version', { version: 9 }, 'newer'], ['no version', { version: undefined }, 'version is missing'], ['no name', { name: ' ' }, 'name is missing']]) { const s = says({ ...good, ...change }); out.push([!!s && s.includes(word), `${name}: ${s ? `refused, “${s}”` : 'let through'}`]); }
    const file = (text) => { try { return M.unbundle(text).length; } catch (e) { return e.message; } }, back = M.unbundle(M.bundle(M.CARDS)), spoilt = JSON.stringify([good, { ...M.CARDS[1], weight_gsm: 0 }]);
    out.push([JSON.stringify(back) === JSON.stringify(M.CARDS), `${back.length} cards into a file and out again, unchanged`], [/^card 2, “Soft knit”: weight_gsm/.test(file(spoilt)), `a file with one wrong card: “${file(spoilt)}”`], [/not JSON/.test(file('{')) && /no cards/.test(file('[]')), `a file of something else: “${file('{')}”, “${file('[]')}”`]);
    const key = M.cardKey(good); out.push([M.cardKey({ ...good, name: 'x', note: 'y' }) === key && ['weight_gsm', 'recovery_pct', 'friction'].every((f) => M.cardKey({ ...good, [f]: 0.9 * good[f] }) !== key) && M.cardKey({ ...good, drape: { ...good.drape, coefficient_pct: 77 } }) !== key, 'two cards count as the same cloth when every number does, whatever they are called']);
    return out;
  },
  /* W1: the lines threads are solved along (model.js, layThreads), against the mesh they were laid on. Every free point is on one
     line each way and a held one on none; neighbours on a line share an edge of the mesh, no more than 27° off the thread, and
     every triangle at that edge knows; lines run the whole length of a cloth, on across its seam, and one that would close on
     itself is cut open */
  async W1(M) {
    const out = [], [woven] = two(M), round = 0.2 / (2 * Math.PI), tube = M.meshPiece({ outline: M.rectOutline(0.2, 0.12), h: H }), square = (h, more = {}) => ({ mesh: M.meshPiece({ outline: M.rectOutline(0.12, 0.12), h, spin: more.grain ?? 0 }), material: woven, place: (x, y) => [x, 0, y], ...more }), a = square(H), b = square(1.37 * H, { place: (x, y) => [x, 0, y + 0.12] });
    for (const [name, c] of [['a square cut on the bias, held along one side', M.buildCloth({ pieces: [square(H, { grain: Math.PI / 4, held: (i, x, y) => y < 1e-9 })] })], ['two squares sewn 13 points to 10', M.buildCloth({ pieces: [a, b], seams: [{ a: { piece: 0, ids: a.mesh.sides[2].slice() }, b: { piece: 1, ids: b.mesh.sides[0].slice().reverse() } }] })], ['a sleeve, sewn into a tube, where every weft thread is a ring', M.buildCloth({ pieces: [{ mesh: tube, material: woven, place: (x, y) => [round * Math.cos(x / round), y, round * Math.sin(x / round)] }], seams: [{ a: { piece: 0, ids: tube.sides[1].slice() }, b: { piece: 0, ids: tube.sides[3].slice().reverse() } }] })], ['a flounce, sewn into a ring', M.flounceScene({ material: woven }).cloth], ['a drape specimen, its middle held', M.drapeSpecimen(woven, { h: H }).cloth], ['the demo, sewn end to end', M.mixedDemo({ materials: two(M), layout: 'end' }).cloth]]) {
      const { n, nt, la, lf, tu, ti, w } = c, free = w.reduce((s, v) => s + (v > 0 ? 1 : 0), 0), half = la.length / 2, once = [0, 1].every((d) => new Set(la.subarray(d * half, (d + 1) * half)).size === free) && la.length === 2 * free && la.every((i) => w[i] > 0) && lf[0] === 1 && lf[half] === 1, key = (i, j) => (i < j ? i * n + j : j * n + i), slope = [new Map(), new Map()];
      c.pieces.forEach(({ mesh: { X, tris }, grain = 0 }, k) => { const p = (i) => c.point[c.start[k] + i], cg = Math.cos(grain), sg = Math.sin(grain); for (let t = 0; t < tris.length; t++) { const i = tris[t], j = tris[t % 3 === 2 ? t - 2 : t + 1], x = X[2 * j] - X[2 * i], y = X[2 * j + 1] - X[2 * i + 1], weft = Math.abs(cg * x + sg * y), warp = Math.abs(cg * y - sg * x), at = key(p(i), p(j)); slope[0].set(at, Math.min(weft / warp, slope[0].get(at) ?? Infinity)); slope[1].set(at, Math.min(warp / weft, slope[1].get(at) ?? Infinity)); } });
      let off = 0, untold = 0; const links = [0, 0], link = [new Map(), new Map()], lengths = [[], []]; for (let p = 0; p < la.length; p++) { const d = p < half ? 0 : 1; if (lf[p]) { lengths[d].push(1); continue; } lengths[d][lengths[d].length - 1]++; links[d]++; const at = key(la[p - 1], la[p]); link[d].set(at, p); if (!(slope[d].get(at) <= 0.5)) off++; }
      for (let q = 0; q < nt; q++) for (const d of [0, 1]) { const mine = [0, 1, 2].map((k) => link[d].get(key(ti[3 * q + k], ti[3 * q + ((k + 1) % 3)]))).filter((p) => p !== undefined); if (mine.length > 1 || (mine[0] ?? -1) !== tu[2 * q + d]) untold++; }
      const joined = links.map((l) => Math.round((100 * l) / free)); out.push([once && !off && !untold && Math.min(...joined) >= 75, `${name}: ${free} free points ${once ? 'on one warp and one weft line each' : 'NOT all on one line each way'}, ${lengths[0].length} and ${lengths[1].length} lines, ${joined.join(' and ')} % of them joined to the one before (bar 75); ${off} links stray from the thread, ${untold} triangles are told wrong`]);
      if (/demo/.test(name)) out.push([lengths[0].length === 31 && lengths[0].every((l) => l === 81) && lengths[1].length === 81 && lengths[1].every((l) => l === 31), `cut 30 by 80 cm in squares of 1 cm: ${lengths[0].length} warp lines of ${lengths[0][0]} points, hem to hem, and ${lengths[1].length} weft lines of ${lengths[1][0]}`]);
    }
    return out;
  },
  /* W2: most of a step has to be solved in very few iterations. What is left of one after four, against a solve with six hundred
     more: light cloth a second into its fall on the cylinder. Measured by its energy, as the solve itself goes by */
  async W2(M) {
    const h = 0.015, out = [], m = (name) => tuned(M, name, h).material;
    for (const [name, s, bar] of [['a chiffon circle', M.circleScene({ material: m('Chiffon'), h }), 10], ['a silk satin circle', M.circleScene({ material: m('Silk satin'), h }), 15], ['silk satin sewn to lace', M.mixedDemo({ materials: [m('Silk satin'), m('Stretch lace')], hem: 0, h }), 12]]) {
      const sim = new M.CpuCloth(s.cloth, { iterations: 20, damping: 5, collider: s.body }), wrong = (a, b) => { const d = a.map((v, i) => v - b[i]), y = new Float64Array(d.length); sim.apply(d, y); return Math.sqrt(d.reduce((e, v, i) => e + v * y[i], 0)); }; for (let k = 0; k < 60; k++) sim.step(1 / 60, 2);
      sim.prepare(1 / 120); const from = sim.dx.slice(); sim.begin(); sim.iterate(4); const few = sim.dx.slice(); sim.iterate(600); const left = (100 * wrong(few, sim.dx)) / wrong(from, sim.dx); out.push([left < bar, `${name}: ${left.toFixed(1)} % of a step left to solve after 4 iterations (bar ${bar} %)`]);
    }
    return out;
  },
  /* W3: light cloth stays on the body at the fewest iterations the page uses. Only friction holds it, and friction is drawn from how
     hard the points are pressed: together, by as much as the cloth weighs. No weight in the hems */
  async W3(M) {
    const h = 0.015, out = [];
    for (const pair of [['Silk satin', 'Stretch lace'], ['Silk satin', 'Chiffon']]) for (const iterations of [least(M), 40]) {
      const d = M.mixedDemo({ materials: pair.map((name) => tuned(M, name, h).material), hem: 0, h }), sim = new M.CpuCloth(d.cloth, { iterations, damping: 5, collider: d.body }), W = 9.81 * d.cloth.mass.reduce((a, b) => a + b, 0), slid = []; let up = 0;
      for (let k = 1; k <= 240; k++) { sim.step(1 / 60, 2); if (k === 120 || k === 240) slid.push(1000 * d.slid(sim.x)); if (k > 180) for (let i = 0; i < d.cloth.n; i++) up += (sim.press[i] * sim.nrm[3 * i + 1]) / (60 * W); }
      const bar = iterations === 40 ? 10 : 40, stays = Math.abs(slid[1] - slid[0]) < 2;
      out.push([stays && Math.abs(slid[1]) < bar, `${pair[0].toLowerCase()} sewn to ${pair[1].toLowerCase()}, ${iterations} iterations: the seam lands ${Math.abs(slid[0]).toFixed(1)} mm from the top of the cylinder (bar ${bar}) and ${stays ? 'stays there' : `goes on to ${Math.abs(slid[1]).toFixed(0)}`}`], [Math.abs(up - 1) < 0.12, `pressed to the body with ${up.toFixed(2)} of its weight (bar 0.88 to 1.12)`]);
    }
    return out;
  },
  /* B: the benchmark goes on with one solver when the other fails, and says so. Stand-ins: only the bookkeeping is tested */
  async B(M) {
    const runs = [0.1, 0.08, 0.06].map((h) => ({ what: 'square', h })), cpu = (scene) => new M.CpuCloth(scene.cloth, { iterations: 2, collider: scene.body }), broken = (scene) => ({ step: () => (scene.cloth.n > 150 ? Promise.reject(new Error('device lost')) : Promise.resolve()) });
    const { rows, failed } = await M.runBench({ materials: two(M), kinds: ['gpu', 'cpu'], runs, make: async (kind, scene) => (kind === 'gpu' ? broken(scene) : cpu(scene)) }), of = (k) => rows.filter((r) => r.kind === k).length, text = M.benchText(rows, failed);
    return [[of('cpu') === 3, `JavaScript is timed at ${of('cpu')} of 3 sizes`], [of('gpu') === 1 && failed.length === 1, `the failing one at ${of('gpu')}, then left out: “${failed[0]}”`], [/WebGPU stopped at 80 mm: device lost/.test(text) && text.trim().split('\n').filter((l) => /^\s*square +\d+ .* (WebGPU|JavaScript) /.test(l)).length === 4, 'the report has the 4 rows and the reason']];
  },
  /* C: the tuner, from the textbook's guess and from badly wrong ones. The bars are the card's. Silk satin is the drapey end of
     the range; the knit is tuned afresh at every mesh the page offers */
  Csatin: (M) => tune(M, 'Silk satin', 0.01), Cknit10: (M) => tune(M, 'Soft knit', 0.01), Cknit15: (M) => tune(M, 'Soft knit', 0.015), Cknit20: (M) => tune(M, 'Soft knit', 0.02), Cwoven: (M) => tune(M, 'Stiff woven', 0.015), CwovenWrong: (M) => tune(M, 'Stiff woven', 0.02, true), CknitWrong: (M) => tune(M, 'Soft knit', 0.02, true),
  /* the stored results: what this engine gives, for the cards as they are, and the file as calibrate.mjs writes it */
  Cstored10: (M) => stored(M, 0.01), Cstored15: (M) => stored(M, 0.015), Cstored20: (M) => stored(M, 0.02),
  async Cfile(M, root) {
    const all = M.MESHES.flatMap((h) => M.CARDS.map((card) => [card, h, tuned(M, card.name, h)])), missing = all.filter(([card, , r]) => r?.key !== M.cardKey(card)), over = all.flatMap(([card, h, r]) => (r ? against(card, r).filter((l) => !l[0]).map((l) => `${card.name} at ${1000 * h} mm, ${l[1]}`) : []));
    return [[!missing.length && M.CALIBRATED.length === all.length, `${all.length} results, one for every card at every mesh${missing.length ? `; out of date or missing: ${missing.map(([c, h]) => `${c.name} at ${1000 * h} mm`).join(', ')}` : ''}`], [!over.length, `all inside the cards' bars${over.length ? ` but ${over.join('; ')}` : ''}`], [readFileSync(join(root, 'calibrated.js'), 'utf8') === storeText(M.CALIBRATED), 'the file is as it was written, with the engine number that belongs to it'], [M.CARDS.every((c) => c.source === 'invented'), 'every card in it is an invented one']];
  },
  /* the dial's two ends, as the lowest and highest drape a cloth can be given; and a card that asks for more than that: matched
     everywhere else, and told how near it came. At a 20 mm mesh, to be quick */
  async Creach(M) {
    const out = [], h = 0.02;
    for (const [name, low, high] of [['Silk satin', 38, 60], ['Viscose jersey', 16, 24]]) { const [a, b] = M.reachOf(M.CARDS.find((c) => c.name === name), tuned(M, name, h).material, { h, count: 3 }); out.push([a < low && b > high, `${name.toLowerCase()} can be made to drape to anything from ${a.toFixed(1)} to ${b.toFixed(1)} % (bar ${low} to ${high})`]); }
    for (const [ask, side] of [[60, -1], [8, 1]]) {
      const r = M.summary(M.calibrate({ ...M.CARDS[1], drape: { coefficient_pct: ask } }, { h })), d = r.residuals.find((q) => q.name === 'Drape coefficient'), missed = r.residuals.filter((q) => !q.ok).map((q) => q.name);
      out.push([!r.converged && missed.length === 1 && missed[0] === d.name, `the knit, asked for ${ask} %: ${r.converged ? 'claims to have it' : `misses ${missed.join(', ')}`}`], [Math.sign(r.outOfReach) === side && Math.abs(r.outOfReach - (d.reads - ask)) < 0.01, `says ${r.outOfReach === null ? 'nothing' : signed(r.outOfReach, 2)} points is as near as it gets; the table has ${signed(d.reads - ask, 2)}`]);
    }
    return out;
  },
  /* L: which material a fabric gets at a mesh, and what is left when a browser keeps nothing. A browser that does is the page check's */
  async L(M) {
    const lib = await M.Library.open('x'), fit = new M.Fitter(lib), satin = M.CARDS[2], mine = { ...satin, name: 'Mine', drape: { coefficient_pct: 44 } }, out = [[!lib.lasting, 'with nowhere to keep anything, it says so']];
    out.push([M.MESHES.every((h) => M.CARDS.every((c) => { const r = fit.known(c, h); return r && r.h === h && r.name === c.name; })), 'every example is ready at every mesh'], [fit.known({ ...satin, name: 'Mine' }, 0.01) === tuned(M, 'Silk satin'), 'the same numbers under another name are the same cloth']);
    out.push([!fit.known(mine, 0.01) && fit.material(mine, 0.01).kWarp === M.firstGuess(mine).kWarp && fit.near(satin, 0.0125).h !== 0.02, 'a card nobody has tuned starts from the textbook, and a mesh nobody has tuned from the nearest one']);
    const { id } = await lib.save(mine); await lib.save({ ...mine, name: 'Other' }); await lib.keep({ ...tuned(M, 'Silk satin', 0.015), key: M.cardKey(mine), dial: 0.5 }); out.push([fit.known(mine, 0.015)?.dial === 0.5 && !fit.known(mine, 0.01) && fit.near(mine, 0.01).dial === 0.5, 'tuned at 15 mm, it is known there, and only a place to start from at 10']);
    await lib.save({ ...mine, name: 'Renamed' }, id); const names = lib.cards.map((c) => c.card.name).join(); await lib.remove(id); out.push([names === 'Renamed,Other' && lib.cards.map((c) => c.card.name).join() === 'Other', `cards are kept, changed in place and removed: ${names}, then ${lib.cards.map((c) => c.card.name).join()}`]);
    const shared = lib.tuned.size, [other] = lib.cards; await lib.save({ ...other.card, weight_gsm: 91 }, other.id); out.push([shared === 1 && lib.tuned.size === 0, 'what was tuned for a card stays while a card has those numbers, and goes with the last one']); return out;
  },
  /* the pace: as many iterations as a frame has time for, inside its limits, and settled there. Frame times are made up, with a tenth
     of noise; the cloth moves fast unless told otherwise */
  async Pace(M) {
    let seed = 1; const noise = () => { seed = (seed * 16807) % 2147483647; return 0.9 + (0.2 * seed) / 2147483647; }, out = [];
    for (const [name, fixed, each, speed, least, most] of [['small cloth on a fast device', 2, 0.1, 1, 40, 40], ['cloth that just fills the frame', 4, 0.4, 1, 16, 24], ['the same once it hardly moves', 4, 0.4, 0.02, 32, 40], ['more cloth than the device can do', 20, 1, 1, 8, 8]]) { const pace = new M.Pace(), seen = [pace.iterations]; for (let k = 0; k < 600; k++) seen.push(pace.after((fixed + each * pace.iterations) * noise(), speed)); const late = seen.slice(-300), a = Math.min(...late), b = Math.max(...late), turns = late.filter((v, i) => i && v !== late[i - 1]).length; out.push([seen[0] === 20 && a >= least && b <= most && turns < 3, `${name}: from ${seen[0]} iterations to ${a === b ? a : `${a} to ${b}`}, ${turns} changes in the last 5 seconds`]); }
    return out;
  },
  /* V: nothing entered on the page leaves the device (SIM-PLAN.md, privacy). Every script of the page and the page itself, read as
     text, comments and all, for any way a browser has of sending something */
  async V(M, root) {
    const read = (f) => readFileSync(join(root, f), 'utf8'), scripts = [...FILES, 'draper-sim.js'], page = read('draper-sim.html'), out = [], found = (what, list) => out.push([!list.length, `${what}: ${list.length ? list.join('; ') : 'none'}`]);
    const look = (re) => scripts.flatMap((f) => [...read(f).matchAll(re)].map((m) => `${f} “${m[0].slice(0, 40)}”`));
    found('requests and connections', look(/\bfetch\b|XMLHttpRequest|sendBeacon|serviceWorker|WebSocket|EventSource|WebTransport|\bRTC\w+|\bcaches\b|(?<!typeof )navigator\b(?!\.(gpu|userAgent|hardwareConcurrency|clipboard\.writeText)\b).{0,20}|\b(window|globalThis|document|top|parent)\s*\[.{0,20}/g));
    found('addresses given to an element or the window', look(/\.(src|srcset|action|formAction|ping|poster|cookie)\s*=[^=]|\.href\s*=(?!\s*url;)|setAttribute\(\s*['"`](src|href|action|style)|new Image|\blocation\b|\bhistory\b|window\s*\.\s*open|url\(|https?:/g));
    found('text turned into markup or code', look(/innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write|DOMParser|\beval\b|new Function|importScripts|\bimport\s*\(/g));
    const modules = scripts.flatMap((f) => [...read(f).matchAll(/^import[^']*'([^']+)'/gm)].map((m) => [f, m[1]])), strange = modules.filter(([f, to]) => !(f === 'view.js' && /^three(\/addons\/controls\/OrbitControls\.js)?$/.test(to)) && !FILES.includes(to.replace(f === 'draper-sim.js' ? './draper/sim/' : './', ''))), workers = scripts.flatMap((f) => [...read(f).matchAll(/new (?:Shared)?Worker\((.{0,50})/g)].map((m) => [f, m[1]]));
    out.push([modules.length > 30 && !strange.length, `${modules.length} modules loaded, all of them read here${strange.length ? ` but ${strange.map((q) => q.join(' → ')).join(', ')}` : ', and three.js to draw with'}`], [workers.length === 3 && workers.every(([, a]) => /^new URL\('\.\/(draper\/sim\/)?worker\.js', import\.meta\.url\)/.test(a)), `${workers.length} workers, all of them worker.js`]);
    const policy = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)?.[1] ?? '', outside = [...page.matchAll(/(?:src|href)="(?:https?:)?\/\/([^/"]+)/g)].map((m) => m[1]).filter((h) => !/^fonts\.(googleapis|gstatic)\.com$/.test(h)), code = [...page.matchAll(/<script([^>]*)>/g)].map((m) => m[1].trim());
    out.push([["connect-src 'none'", "form-action 'none'", "img-src 'self' data: blob:"].every((p) => policy.split('; ').includes(p)) && page.indexOf('Content-Security-Policy') < page.indexOf('<link'), `the page's own policy, before anything else loads: “${policy}”`], [!/<(form|iframe|object|embed|video|audio)\b|\bon\w+=|\bping=/.test(page) && !outside.length && code.join('|') === 'type="importmap"|src="/pwa.js" defer|type="module" src="draper-sim.js"', `on it no form, no frame, and nothing from anywhere but here and Google's fonts${outside.length ? `: ${outside.join(', ')}` : ''}`]);
    return out;
  },
  /* X: cloth against itself. First the judge: two triangles worked out by hand, then every edge against every triangle */
  async Xcount(M) {
    const pair = (move) => { const x = [0, 0, 0, 1, 0, 0, 0, 1, 0, ...move([0.25, 0.25, -1, 0.25, 0.25, 1, 3, 3, 0.5])]; return M.crossings(M.surfaceOf({ faces: [0, 1, 2, 3, 4, 5], point: [0, 1, 2, 3, 4, 5] }), x); }, flat = (dx) => pair(() => [dx, 0.1, 0, dx + 1, 0.1, 0, dx, 1.1, 0]), out = [];
    for (const [name, got, want] of [['a triangle standing through another', pair((q) => q), 2], ['the same, turned over', pair((q) => [...q.slice(3, 6), ...q.slice(0, 3), ...q.slice(6)]), 2], ['through its underside', pair((q) => q.map((v, i) => (i % 3 === 2 ? -v : v))), 2], ['the same, lifted clear', pair((q) => q.map((v, i) => (i % 3 === 2 ? v + 5 : v))), 0], ['two in one plane, apart', flat(1.5), 0]]) out.push([got === want, `${name}: ${got}, should be ${want}`]); const lap = flat(0.1); out.push([lap > 0, `two in one plane, overlapping: ${lap}, should be more than 0`]);
    const s = M.circleScene({ material: tuned(M, 'Soft knit', 0.02).material, h: 0.02 }), surface = M.surfaceOf(s.cloth), sim = new M.CpuCloth(s.cloth, { collider: s.body, iterations: 10, damping: 2 }), { tri, edge } = surface; let most = 0, all = 0;
    for (let k = 0; k < 90; k++) { sim.step(1 / 60, 2); if (k % 15 !== 14) continue; const got = M.crossings(surface, sim.x); let brute = 0; for (let e = 0; e < edge.length; e += 2) for (let t = 0; t < tri.length; t += 3) { const p = edge[e], q = edge[e + 1], a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (p !== a && p !== b && p !== c && q !== a && q !== b && q !== c && M.cuts(sim.x, 3 * p, 3 * q, 3 * a, 3 * b, 3 * c)) brute++; } if (got !== brute) out.push([false, `frame ${k + 1}: counts ${got}, trying every pair gives ${brute}`]); most = Math.max(most, brute); all++; }
    out.push([most > 0, `on ${all} shapes of a circle left to fall through itself, the same as trying every pair (up to ${most})`]); return out;
  },
  /* a circle and a flounce fold on the page's cylinder and limb, and nowhere pass through themselves: heavy cloth and light, and
     at the fewest, the usual and the most iterations the page uses */
  async Xcircle(M) { const h = 0.015, out = [], make = (material) => M.circleScene({ material, h }), [woven, knit] = two(M, h), off = crossed(M, make(knit), { self: false }); for (const [name, material, iterations] of [['stiff woven', woven, 20], ['soft knit', knit, least(M)], ['chiffon at its loosest', limp(M, h), 40]]) out.push(never(`circle over the cylinder, ${name}, ${iterations} iterations`, crossed(M, make(material), { iterations }))); out.push([off.worst > 20, `the knit with self-collision off: ${off.worst} places at worst, so there was something to stop`]); return out; },
  async Xflounce(M) { const h = 0.015, make = (material) => M.flounceScene({ material, h }), [, knit] = two(M, h), off = crossed(M, make(knit), { self: false }); return [never(`flounce, soft knit, ${least(M)} iterations`, crossed(M, make(knit), { iterations: least(M) })), [off.worst > 300, `the same with self-collision off: ${off.worst} places at worst`], never('flounce, chiffon at its loosest, 40 iterations', crossed(M, make(limp(M, h)), { iterations: 40 }))]; },
  /* and at the finest mesh the page offers */
  async Xfine(M) { const { material } = tuned(M, 'Viscose jersey'); return [never('flounce, viscose jersey, 10 mm mesh', crossed(M, M.flounceScene({ material }), { seconds: 1.5 })), never('circle, viscose jersey, 10 mm mesh', crossed(M, M.circleScene({ material }), { seconds: 1.5 }))]; },
  /* a flounce starts standing in waves, so that hardly any of it is squeezed, and has to fall open however little of a step is
     solved. One that jams in mid-air crosses nothing, so no count of crossings says so. Its hem starts 10 cm above where the
     middle of the hanging cloth ends up, and comes to rest 5 below */
  async Xfall(M) {
    const c = M.flounceScene({ material: tuned(M, 'Chiffon').material }).cloth, off = c.pieces.flatMap(({ mesh: { X, tris } }, k) => Array.from(tris, (i, t) => { const j = tris[t % 3 === 2 ? t - 2 : t + 1], [a, b] = [i, j].map((v) => 3 * c.point[c.start[k] + v]); return Math.hypot(...[0, 1, 2].map((e) => c.x0[b + e] - c.x0[a + e])) / Math.hypot(X[2 * j] - X[2 * i], X[2 * j + 1] - X[2 * i + 1]) - 1; })), many = (100 * off.filter((v) => Math.abs(v) > 0.12).length) / off.length;
    const out = [[many < 10, `it starts much as it was cut: ${many.toFixed(0)} % of its edges are more than 12 % too short or too long (bar 10 %)`]]; for (const [iterations, seconds] of [[least(M), 4], [20, 2]]) {
      const s = M.flounceScene({ material: tuned(M, 'Chiffon').material }), sim = new M.CpuCloth(s.cloth, { collider: s.body, iterations, damping: 5, self: true }), { n, nFold, fp, fw, fl } = s.cloth; for (let k = 0; k < 60 * seconds; k++) sim.step(1 / 60, 2);
      const up = Array.from({ length: n }, (_, i) => sim.x[3 * i + 1]).sort((a, b) => a - b), hem = 100 * up[Math.floor(n / 20)]; let sharp = 0; for (let f = 0; f < nFold; f++) { let q = 0; for (let e = 0; e < 3; e++) { let b = 0; for (let k = 0; k < 4; k++) b += fw[4 * f + k] * sim.x[3 * fp[4 * f + k] + e]; q += b * b; } if (q > fl[f]) sharp += 100 / nFold; }      // |b| = 2 l sin(θ/2), so this is θ > 60°
      out.push([hem < -3 && sharp < 6, `chiffon flounce, ${iterations} iterations, after ${seconds} s: hem down to ${signed(hem, 1)} cm, ${sharp.toFixed(0)} % of the mesh folded sharply (bars −3 cm, 6 %)`]);
    } return out;
  },
  /* two sheets thrown flat at each other, 8 cm nearer every substep where 2 mm is too near, and solved as little as the page ever
     does. Cloth that has gone clean through the other crosses nothing, so each has to end on its own side as well. And a sheet
     held along its middle and let go, so that its halves swing down and shut: at the start neither was anywhere near the other */
  async Xthrown(M) {
    const h = 0.015, L = 0.24, out = [], [a, b, long] = [[L, h], [L, 1.3 * h], [2 * L, h]].map(([l, e]) => M.meshPiece({ outline: M.rectOutline(L, l), h: e }));
    for (const [name, material] of [['soft', limp(M, h)], ['stiff', two(M, h)[0]]]) {
      const cloth = M.buildCloth({ pieces: [{ mesh: a, material, place: (x, y) => [x, y, 0] }, { mesh: b, material, place: (x, y) => [x + h, y + h, 0.1] }] }), r = crossed(M, { cloth }, { seconds: 0.5, iterations: least(M), kick: (sim) => { for (let i = 0; i < cloth.n; i++) sim.v[3 * i + 2] = cloth.x0[3 * i + 2] > 0 ? -5 : 5; } });
      const { faces, point, start: [, o] } = cloth, at = (v) => r.sim.x.subarray(3 * point[v], 3 * point[v] + 3), area = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]), across = [];      // from each point of the one, straight across to the other
      for (let v = 0; v < o; v++) for (let t = 0; t < faces.length; t += 3) if (faces[t] >= o) { const p = at(v), [a, b, c] = [0, 1, 2].map((k) => at(faces[t + k])), all = area(a, b, c), [i, j] = [area(p, b, c) / all, area(a, p, c) / all]; if (i >= 0 && j >= 0 && i + j <= 1) across.push(1000 * (i * a[2] + j * b[2] + (1 - i - j) * c[2] - p[2])); }
      const nearest = Math.min(...across); out.push(never(`two ${name} sheets thrown at each other at 5 m/s each`, r), [across.length > 200 && nearest > 0, `${across.length} points of one face the other, ${nearest > 0 ? `the nearest ${nearest.toFixed(1)} mm in front of it` : 'some from behind'}`]);
    }
    out.push(never('a soft sheet held along its middle, swinging shut', crossed(M, { cloth: M.buildCloth({ pieces: [{ mesh: long, material: limp(M, h), place: (x, y) => [x, 0, y - L], held: (i, x, y) => Math.abs(y - L) < 1e-6 }] }) }, { seconds: 1 }))); return out;
  },
  /* it comes to rest in its own folds; layers that lie on each other are not dropped halfway through one step and caught in the
     next, which at the fewest iterations is what keeps them trembling; and where nothing folds, the demo reads what it did */
  async Xrest(M) {
    const out = [], lace = M.flounceScene({ material: tuned(M, 'Stretch lace', 0.02).material, h: 0.02 }), hangs = new M.CpuCloth(lace.cloth, { collider: lace.body, iterations: least(M), damping: 5, self: true }), { self: layers } = hangs, { F } = layers, choose = layers.choose.bind(layers), pressing = () => { const all = new Set(); for (let p = 0; p < F.n; p++) if (F.on[p]) all.add(F.id.slice(4 * p, 4 * p + 4).join()); return all; }; let dropped = [], press = 0, again = 0; for (let k = 0; k < 300; k++) hangs.step(1 / 60, 2);
    layers.choose = (dx, solved, step) => { const were = pressing(), count = choose(dx, solved, step), are = pressing(); if (solved) dropped = [...were].filter((q) => !are.has(q)); else { press += are.size; again += dropped.filter((q) => are.has(q)).length; } return count; }; for (let k = 0; k < 60; k++) hangs.step(1 / 60, 2);
    out.push([press > 2e3 && again < 0.1 * press, `flounce, stretch lace, 20 mm, ${least(M)} iterations, hanging: ${(press / 120).toFixed(0)} pairs press, and ${((100 * again) / press).toFixed(1)} % of them were dropped in the step before (bar 10 %)`]);
    for (const [what, name, h] of [['circle', 'Soft knit', 0.015], ['flounce', 'Viscose jersey', 0.015], ['flounce', 'Viscose jersey', 0.02]]) { const s = M[`${what}Scene`]({ material: tuned(M, name, h).material, h }), r = rest(new M.CpuCloth(s.cloth, { collider: s.body, iterations: 20, damping: 5, self: true }), { max: 15 }); out.push([r.ok, `${what}, ${name.toLowerCase()}, ${1000 * h} mm: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'still moving after 15 s'}`]); } const h = 0.015;
    const [a, b] = [false, true].map((self) => { const d = M.mixedDemo({ materials: two(M, h), h }), sim = new M.CpuCloth(d.cloth, { iterations: 20, damping: 5, collider: d.body, self }); rest(sim); return d.read(sim.x); }), off = Math.max(...[0, 1].map((k) => Math.abs(b[k].strain_pct / a[k].strain_pct - 1))); out.push([off < 0.01, `the sewn demo, where nothing folds, reads the same with it on: ${(100 * off).toFixed(2)} % apart (bar 1 %)`]); return out;
  },
  /* one sheet lying on another that is held: a hair under the gap away, by its weight on the springs. Let go on a slope, it holds
     or slides as friction says, speeding up as Coulomb says. Watched from a fifth of a second on, when it has landed */
  async Xlayers(M) {
    const out = [], mesh = M.meshPiece({ outline: M.rectOutline(0.08, 0.08), h: H }), under = M.meshPiece({ outline: M.rectOutline(0.5, 0.12), h: 1.3 * H });
    for (const [k, mu] of [[0, 0.35], [1, 0.1]]) for (const off of [null, -3, 3]) {
      const s = off === null ? 0 : Math.atan(mu) + (off * Math.PI) / 180, c = Math.cos(s), n = Math.sin(s), m = { ...two(M)[k], mu }, at = (a, b, up) => [c * a + n * up, -n * a + c * up, b];
      const cloth = M.buildCloth({ pieces: [{ mesh: under, material: m, held: () => true, place: (x, y) => at(x - 0.1, y - 0.06, 0) }, { mesh, material: m, place: (x, y) => at(x - 0.04, y - 0.04, 0.00205) }] }), sim = new M.CpuCloth(cloth, { damping: 0, iterations: 10, self: true });
      const o = cloth.start[1], mean = (f) => { let q = 0; for (let i = 0; i < mesh.n; i++) { const a = 3 * cloth.point[o + i]; q += f(sim.x[a], sim.x[a + 1]) / mesh.n; } return q; }, along = () => mean((x, y) => x * c - y * n), went = [12, 18, 18].map((frames) => { for (let q = 0; q < frames; q++) sim.step(1 / 60, 2); return along(); });
      const high = 1000 * mean((x, y) => x * n + y * c), crept = 1000 * (went[2] - went[0]), speeds = (went[2] - 2 * went[1] + went[0]) / 0.09, should = 9.81 * (n - mu * c), name = `friction ${mu} between layers, ${signed(off ?? 0, 0)}° from ${((Math.atan(mu) * 180) / Math.PI).toFixed(1)}°`;
      if (off === null) out.push([high > 1.9 && high < 2.02, `${k ? 'soft knit' : 'stiff woven'} lying on itself: ${high.toFixed(3)} mm above it (bar 1.9 to 2.02)`]); else if (off < 0) out.push([Math.abs(crept) < 0.5, `${name}: holds, ${Math.abs(crept).toFixed(2)} mm in six tenths of a second (bar 0.5)`]); else out.push(near(`${name}: slides, speeding up by`, speeds, should, 5, ' m/s²'));
    }
    return out;
  },
  /* the list of pairs against a search with no shortcuts: every two edges, and every point and triangle, that come near each
     other on their way. Distances are sampled along the way, so they can only read too large: a pair found here is truly near */
  async Xlist(M) {
    const out = [], want = { gap: 2e-3, pad: 1e-3, ahead: 1 }, need = want.gap + 2 * want.pad, N = 12, on = (S, a, b) => (S.length === 1 ? S[0] : S[0].map((v, d) => v + a * (S[1][d] - v) + (S.length === 3 ? b * (S[2][d] - v) : 0)));
    const dist = (P, Q) => { let best = Infinity; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { if (P.length === 1 && i + j > N) break; const p = P.length === 1 ? P[0] : on(P, i / N), q = P.length === 1 ? on(Q, i / N, j / N) : on(Q, j / N); best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2); } return Math.sqrt(best); };
    for (const [name, scene, frames] of [['circle', M.circleScene({ material: limp(M, 0.02), h: 0.02 }), [50, 110]], ['flounce', M.flounceScene({ material: two(M, 0.02)[1], h: 0.02 }), [15, 40]]]) {
      const sim = new M.CpuCloth(scene.cloth, { collider: scene.body, damping: 2, iterations: 10, self: true }), search = new M.Search(scene.cloth), { edge, tri } = search; let near = 0, missing = 0, listed = 0;
      for (let k = 0; k <= frames[1]; k++) {
        sim.step(1 / 60, 2); if (!frames.includes(k)) continue; const way = sim.v.map((v) => v / 120), got = new Set(), key = (f, ids) => (f === 1 ? `${ids[0]}|${ids.slice(1).sort((a, b) => a - b)}` : [ids.slice(0, 2), ids.slice(2)].map((e) => e.sort((a, b) => a - b).join()).sort().join('|')); search.find(sim.x, way, want, { keep(f, ...ids) { got.add(key(f, ids)); } }); listed += got.size;
        const at = (i, t) => [0, 1, 2].map((d) => sim.x[3 * i + d] + t * way[3 * i + d]), part = (ids) => { const all = [0, 0.5, 1].map((t) => ids.map((i) => at(i, t))), c = [0, 1, 2].map((d) => all.flat().reduce((s, p) => s + p[d], 0) / (3 * ids.length)); return { ids, all, c, r: Math.max(...all.flat().map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) }; };      // where it is at the start, the middle and the end, and a ball round all of that
        const test = (f, A, B) => { const r = A.r + B.r + need, x = A.c[0] - B.c[0], y = A.c[1] - B.c[1], z = A.c[2] - B.c[2]; if (x * x + y * y + z * z > r * r || A.ids.some((i) => B.ids.includes(i)) || !A.all.some((P, t) => dist(P, B.all[t]) < need)) return; near++; if (!got.has(key(f, [...A.ids, ...B.ids]))) missing++; };
        const edges = Array.from({ length: edge.length / 2 }, (_, e) => part([edge[2 * e], edge[2 * e + 1]])), faces = Array.from({ length: tri.length / 3 }, (_, t) => part([tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]])), points = Array.from({ length: scene.cloth.n }, (_, i) => part([i]));
        for (let e = 0; e < edges.length; e++) for (let f = e + 1; f < edges.length; f++) test(2, edges[e], edges[f]); for (const p of points) for (const t of faces) test(1, p, t);
      }
      out.push([near > (name === 'circle' ? 3 : 500) && missing === 0, `${name}: ${near} pairs come within ${1000 * need} mm, ${missing} of them missing from the ${listed} listed`]);
    }
    return out;
  },
  /* D: the knit sewn to the woven, at the page's own settings */
  Dend: (M) => demo(M, 'end'), Dbeside: (M) => demo(M, 'beside'),
  /* the two ends of the page's weight slider: light cloth hovers at the body, heavy cloth is hard on it. The lightest pair last */
  async Dhem(M) {
    const out = []; for (const [pair, layout, hem] of [[['Stiff woven', 'Soft knit'], 'end', 0], [['Stiff woven', 'Soft knit'], 'end', 2], [['Silk satin', 'Chiffon'], 'beside', 0]]) { const d = M.mixedDemo({ materials: pair.map((name) => tuned(M, name).material), layout, hem }), r = rest(new M.CpuCloth(d.cloth, { iterations: least(M), damping: 5, collider: d.body })); out.push([r.ok, `${pair.join(' and ').toLowerCase()}, sewn ${layout === 'end' ? 'end to end' : 'side by side'}, ${hem} kg in each hem: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'never comes to rest'}`]); } return out;
  },
};
/* a result against its card, by the bars of SIM-PLAN.md */
const against = (card, r) => r.residuals.map((q) => { const bar = /^Stretch|^Bending/.test(q.name) ? [2, '%'] : /^Recovery/.test(q.name) ? [1, 'points'] : [2, 'points'], want = wants(card, q.name), off = bar[1] === '%' ? (100 * q.reads) / want - 100 : q.reads - want; return [Math.abs(off) <= bar[0], `${q.name}: ${q.reads.toFixed(2)} ${q.unit}, card ${want} (${signed(off, 2)} ${bar[1]}, bar ${bar[0]})`]; });
async function tune(M, name, h, wrong = false) {
  const card = M.CARDS.find((c) => c.name === name), g = M.firstGuess(card), was = tuned(M, name, h), opt = wrong ? { from: 1, start: { kWarp: 0.3 * g.kWarp, kWeft: 3 * g.kWeft, setWarp: 0.4, setWeft: 0, bWarp: 4 * g.bWarp, bWeft: 0.25 * g.bWeft } } : {};
  const r = M.summary(M.calibrate(card, { h, ...opt })), out = against(card, r); out.push([out.length === 7, `${out.length} of the card's 7 numbers checked`], [r.trials <= (wrong ? 24 : 12), `found after ${r.trials} trials from ${wrong ? 'a badly wrong start (bar 24)' : 'the textbook guess (bar 12)'}`]);
  for (const [what, q, power] of [['warp stretch', 'kWarp', 1], ['weft stretch', 'kWeft', 1], ['warp bending length', 'bWarp', 1 / 3], ['weft bending length', 'bWeft', 1 / 3]]) { const off = 100 * ((r.material[q] / was.material[q]) ** power - 1); out.push([Math.abs(off) < 1, `${q}: worth ${signed(off, 2)} % of ${what} against the stored one (bar 1 %)`]); }
  if (!wrong) out.push([Math.abs(r.dial - was.dial) < 0.02, `the dial at ${signed(r.dial, 3)}, stored ${signed(was.dial, 3)} (bar 0.02)`]); return out;
}
/* one drape test of every card again. Here it comes out the same to the hundredth; Safari's engine, whose sines differ in the last
   digit, moves one by 0.4 points at most and their averages by 0.04. If only this fails, the solver has changed and still
   calibrates: run calibrate.mjs --write */
async function stored(M, h) {
  const off = M.CARDS.map((card) => { const r = tuned(M, card.name, h), got = M.drapeTest(r.material, { h, place: M.placements(8, 10)[0] }).drape_coefficient_pct; return [card.name, got, r.drape.placements[0]]; }), far = ([, got, was]) => Math.abs(got - was) > 0.5;
  return [[!off.some(far), `at ${1000 * h} mm: ${off.map((q) => `${q[0].toLowerCase()} ${q[1].toFixed(2)}${far(q) ? `, stored ${q[2]}` : ''}`).join('; ')} (bar 0.5 points from the stored ones)`]];
}
const wants = (c, name) => { const [what, along] = name.split(', '), pair = (v) => (typeof v === 'number' ? v : v[along]); return { Stretch: c.stretch[`${along}_pct`], Recovery: pair(c.recovery_pct), 'Bending length': pair(c.bending_length_cm), 'Drape coefficient': c.drape.coefficient_pct }[what]; };
async function demo(M, layout) {
  const d = M.mixedDemo({ materials: two(M), layout }), sim = new M.CpuCloth(d.cloth, { iterations: 20, damping: 5, collider: d.body }), r = rest(sim), [woven, knit] = d.read(sim.x), deep = 1000 * deepest(sim, d.body);
  const out = [[r.ok, `${layout === 'end' ? 'sewn end to end' : 'sewn side by side'}: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'never comes to rest'}`], [deep < 0.1, `${deep.toFixed(3)} mm into the cylinder (bar 0.1)`], [knit.strain_pct >= 10 * woven.strain_pct, `knit stretches ${knit.strain_pct.toFixed(2)} %, woven ${woven.strain_pct.toFixed(3)} %: ${(knit.strain_pct / woven.strain_pct).toFixed(1)} times (bar 10)`], [Math.abs(woven.longer_pct) < 2, `woven is ${woven.longer_pct.toFixed(3)} % longer than it was cut (bar 2 %)`]];
  if (layout === 'end') out.push([Math.abs(woven.load_N_per_m / knit.load_N_per_m - 1) < 0.1, `both carry the same load: ${woven.load_N_per_m.toFixed(1)} and ${knit.load_N_per_m.toFixed(1)} N/m`]); else out.push([woven.load_N_per_m > 1.2 * knit.load_N_per_m, `woven carries ${woven.load_N_per_m.toFixed(1)} N/m, knit ${knit.load_N_per_m.toFixed(1)}`]);
  return out;
}
const TITLES = { P1: 'P1, P3  Strip against Hooke’s law, few and many substeps', P2: 'P2  Droop of a strip against its bending length', P4: 'P4  Friction on a slope', P5: 'P5  Seam under load', P6: 'P6  Resting on the body', P7: 'P7  A fold against its angle', P8: 'P8  A strip let go', O: 'O  Overload', F: 'F  Falling and swinging at the fewest iterations', W1: 'W  Threads: the lines they are solved along', W2: 'W  Threads: what four iterations leave', W3: 'W  Threads: light cloth stays on the body', T: 'T  Thrown at the body', S: 'S  Sliding to a stop', R: 'R  Drape reader', K: 'K  Fabric cards', B: 'B  Benchmark with one solver failing',
  Csatin: 'C, S1  Tuning silk satin at 10 mm', Cknit10: 'C, M1  Tuning the soft knit at 10 mm', Cknit15: 'C, M1  Tuning the soft knit at 15 mm', Cknit20: 'C, M1  Tuning the soft knit at 20 mm', Cwoven: 'C  Tuning the stiff woven at 15 mm', CwovenWrong: 'C  Stiff woven, from a wrong start', CknitWrong: 'C  Soft knit, from a wrong start', Cstored10: 'C  Stored results against this engine', Cstored15: 'C  Stored results against this engine', Cstored20: 'C  Stored results against this engine', Cfile: 'C  Stored results against their cards', Creach: 'C  How far drape can be turned',
  L: 'L  Which material a fabric gets', Pace: 'L  Iterations to suit the device', V: 'V  Privacy: no way out', Xcount: 'X  Counting crossings', Xcircle: 'X1  Self-collision: a circle over the cylinder', Xflounce: 'X1  Self-collision: a flounce', Xfine: 'X1  Self-collision at 10 mm', Xfall: 'X  A flounce falls open', Xthrown: 'X  Cloth thrown at cloth', Xrest: 'X  At rest in its own folds', Xlayers: 'X  One layer on another', Xlist: 'X  The list of pairs that could meet', Dend: 'D  Knit sewn to woven, end to end', Dbeside: 'D  Knit sewn to woven, side by side', Dhem: 'D  The same with no weight, with the most, and with the lightest cloth' };

/* ---------- breaking it on purpose ----------
   name, file (.js if it does not say), the line that is there, what replaces it, the checks that have to notice */
const MUTANTS = [
  ['soft-stretch', 'cpu', 'let ku = tK[q3], kv = tK[q3 + 1];', 'let ku = 0.95 * tK[q3], kv = 0.95 * tK[q3 + 1];', ['P1']],
  ['soft-shear', 'cpu', 'G = tK[q3 + 2];', 'G = 0.9 * tK[q3 + 2];', ['P1']],
  ['stiff-bending', 'model', 'return s * (m.bWarp * p[0] * q[0]', 'return 1.3 * s * (m.bWarp * p[0] * q[0]', ['P2', 'P7']],
  ['folds-give-way', 'model', 'const FOLDED = 1 / 5;', 'const FOLDED = 0;', ['P7']],
  ['coarse-mesh-left-soft', 'model', ' * (1 + (h / COARSE) ** 2)', '', ['P7', 'Cstored20']],
  ['rubbing-counted-as-spring', 'model', '(1 - (m.rub ?? 0))', '1', ['P7', 'Creach']],
  ['cantilever-without-the-rubbing', 'tests', ', pushed: true', '', ['P2']],
  ['folds-a-frame-old', 'cpu', 'refold(this.c, this.x);', 'if ((this.odd = !this.odd)) refold(this.c, this.x);', ['P7']],
  ['dropped-all-at-once', 'tests', 'export const LOWER = 4;', 'export const LOWER = 0;', ['Cstored20']],
  ['mesh-across-the-threads', 'mesh', 'const c = Math.cos(spin), s = Math.sin(spin), reach', 'const c = Math.cos(spin + 0.5), s = Math.sin(spin + 0.5), reach', ['Cstored20']],
  ['strong-friction', 'cpu', '(mu[i] * press[i])', '(1.1 * mu[i] * press[i])', ['P4']],
  ['loose-seam', 'model', 'export const SEAM = { k: 2e4 }', 'export const SEAM = { k: 2e2 }', ['P5']],
  ['soft-wall', 'cpu', 'export const CONTACT = { k: 2e4,', 'export const CONTACT = { k: 2e2,', ['P6']],
  ['touch-judged-by-mass', 'cpu', 'on = d * stiff +', 'on = d * this.md[i] +', ['Dhem']],
  ['pressure-from-the-wall-alone', 'cpu', 'Math.max(0, -K * end - x * r[a] - y * r[a + 1] - z * r[a + 2])', 'Math.max(0, -K * end)', ['S']],
  ['no-speed-limit', 'cpu', 'export const FASTEST = 10;', 'export const FASTEST = 1e9;', ['O']],
  ['no-patches', 'cpu', 'return this.threadsOf.add(r, z) + this.patches.add(r, z);', 'return this.threadsOf.add(r, z);', ['F', 'Xfall']],
  ['point-by-point', 'model', '.filter((e) => e.slant <= 0.5)', '.filter(() => false)', ['W1', 'W2', 'W3']],
  ['round-and-round', 'model', ' || find(i) === find(j)) continue;', ') continue;', ['W1']],
  ['half-the-triangles-told', 'model', 'if (link) for (const [q, k, l] of link.tris) {', 'if (link) for (const [q, k, l] of link.tris.slice(1)) {', ['W1']],
  ['down-the-thread-and-not-back', 'cpu', 'if (on) { const q = 9 * p + 9;', 'if (false) { const q = 9 * p + 9;', ['W2']],
  ['let-go-half-solved', 'tests', 'length = 0.2, iterations = 120,', 'length = 0.2, iterations = 40,', ['P8']],
  ['a-mesh-for-every-trial', 'tests', 'width, rows, across, overhang: L', 'width, rows, overhang: L', ['P2']],
  ['nothing-stops-it', 'cpu', 'if (this.collider) this.stop(); }', '}', ['T']],
  ['no-guard', 'cpu', 'if (self) self.guard(', 'if (false) self.guard(', ['Xthrown']],
  ['guard-lets-through', 'self', 'let left = 1;', 'let left = 0;', ['Xthrown', 'Xflounce']],
  ['flounce-laid-flat', 'scenes', 'else hi = A; } return (lo + hi) / 2; };', 'else hi = A; } return 0; };', ['Xfall']],
  ['edges-forgotten', 'search', 'this.to.keep(2, p, q, a, b);', ';', ['Xlist', 'Xflounce']],
  ['points-forgotten', 'search', 'this.to.keep(1, p, a, b, c);', ';', ['Xlist']],
  ['neighbours-taken-on-trust', 'search', 'least = need / low[h];', 'least = -Infinity;', ['Xlist']],
  ['old-list-for-ever', 'self', 'if (p * p + q * q + r * r > far) return false;', '', ['Xthrown']],
  ['layers-judged-by-speed', 'self', 'if (!on && !solved &&', 'if (false &&', ['Xrest']],
  ['slippery-layers', 'self', 'F.t[q] = (F.mu[q] * F.press[q]', 'F.t[q] = (0.8 * F.mu[q] * F.press[q]', ['Xlayers']],
  ['layers-run-into-edges', 'self', 'this.aim(dx); said.fill(0);', 'said.fill(0);', ['Xlayers']],
  ['friction-from-half-solved-springs', 'self', '(u > 0 ? s / u : 1)', '1', ['Xlayers']],
  ['let-go-halfway', 'self', '(solved && F.on[q] ? hold : 0)', '0', ['Xrest']],
  ['blind-judge', 'crossings', 'return (u >= 0 && v >= 0 && w >= 0) ||', 'return', ['Xcount']],
  ['drape-without-the-disc', 'tests', '(100 * (area - D)) / (A - D)', '(100 * area) / A', ['R']],
  ['blind-to-folds', 'tests', 'countNodes(r, proud = 0.003)', 'countNodes(r, proud = 0.05)', ['R']],
  ['anything-is-a-card', 'card', "if (bad.length) throw new Error(bad.join('; '));", '', ['K']],
  ['friction-left-off-the-key', 'card', 'c.drape.disc_cm, c.friction,', 'c.drape.disc_cm,', ['K']],
  ['numbers-left-behind', 'library', '.filter(([, r]) => !keys.has(r.key))', '.filter(() => false)', ['L']],
  ['any-mesh-will-do', 'fit', 'r.key === key && r.h === h', 'r.key === key', ['L']],
  ['pace-never-lets-up', 'pace', 'this.ms > aim ?', 'this.ms > 1e9 ?', ['Pace']],
  ['no-more-time-when-calm', 'pace', 'speed < PACE.calm ? 2 * PACE.aim : PACE.aim', 'PACE.aim', ['Pace']],
  ['stored-by-hand', 'calibrated', '78 30 18 0.35","h":0.02,"material":{"kWarp":', '78 30 18 0.35","h":0.02,"material":{"kWarp":1', ['Cfile']],
  ['card-sent-home', 'library', 'async remove(id) {', "async remove(id) { navigator['send' + 'Beacon']('/cards', JSON.stringify(this.cards));", ['V']],
  ['card-in-a-picture', 'draper-sim.js', 'const { id } = await library.save(', "new Image().src = `/x.png?${encodeURIComponent($('own').value)}`; const { id } = await library.save(", ['V']],
  ['policy-dropped', 'draper-sim.html', "connect-src 'none'; ", '', ['V']],
  ['one-failure-ends-it', 'bench', 'tired.add(kind); failed.push(', 'for (const k of kinds) tired.add(k); failed.push(', ['B']],
  ['timid-tuner', 'calibrate', 'm[`k${D}`] *= r.stretch_pct / want;', 'm[`k${D}`] *= (r.stretch_pct / want) ** 0.1;', ['CknitWrong']],
  ['stuck-dial', 'calibrate', 'const set = (t) => { Object.assign(m, dial(t));', 'const set = () => { Object.assign(m, dial(0));', ['Cwoven']],
  ['two-stories', 'calibrate', 'reach.edge * off > 0 ? off : null;', 'reach.edge * off > 0 ? 1.1 * off : null;', ['Creach']],
  ['nothing-stays-stretched', 'cpu', 'if (this.creep) this.set(dt);', '', ['Cknit20']],
  ['pieces-swapped', 'scenes', '? [{ mesh, material: materials[0], place: (x, y) => [x - W / 2, y0, y - L] }, { mesh, material: materials[1],', '? [{ mesh, material: materials[1], place: (x, y) => [x - W / 2, y0, y - L] }, { mesh, material: materials[0],', ['Dend']],
];

/* ---------- running ---------- */
const text = (f) => readFileSync(join(PAGE.includes(f) ? SITE : HOME, f), 'utf8'), fileOf = (m) => (m[1].includes('.') ? m[1] : `${m[1]}.js`);
function copy(mutant) {
  const dir = mkdtempSync(join(tmpdir(), 'draper-sim-')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  for (const f of [...FILES, ...PAGE]) { let s = text(f); if (mutant && f === fileOf(mutant)) s = s.replace(mutant[2], () => mutant[3]); writeFileSync(join(dir, f), s); }
  return dir;
}
const thread = (root, id) => new Promise((yes) => { const t0 = Date.now(), w = new Worker(fileURLToPath(import.meta.url), { workerData: { draperGate: true, root, id } }); w.once('message', (lines) => yes({ lines, seconds: (Date.now() - t0) / 1000 })); w.once('error', (e) => yes({ lines: [[false, `stopped: ${e.message}`]], seconds: (Date.now() - t0) / 1000 })); });
async function pool(jobs, work, done) { const queue = jobs.slice(), hands = Math.max(1, Math.min(8, availableParallelism())); await Promise.all(Array.from({ length: hands }, async () => { while (queue.length) { const j = queue.shift(); done(j, await work(j)); } })); }

if (!isMainThread && workerData?.draperGate) { const M = await modules(workerData.root); parentPort.postMessage(await CHECKS[workerData.id](M, workerData.root)); }
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(',') : null; }, t0 = Date.now(), slowFirst = ['Csatin', 'Cknit10', 'Cwoven', 'Cknit15', 'CwovenWrong', 'CknitWrong', 'Creach', 'Cknit20', 'Cstored10', 'Xcircle', 'Xflounce', 'Xfall', 'W3', 'Xrest', 'Xfine', 'P2', 'P1', 'Dhem', 'Dend', 'Xthrown', 'P6'], order = (a, b) => (slowFirst.indexOf(a) + 99) % 99 - (slowFirst.indexOf(b) + 99) % 99, dirs = [];
  let bad = 0; const took = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
  try {
    if (process.argv.includes('--negative-control') || arg('--mutant')) {
      const chosen = MUTANTS.filter((m) => !arg('--mutant') || arg('--mutant').includes(m[0]));
      for (const m of MUTANTS) { const n = text(fileOf(m)).split(m[2]).length - 1; if (n !== 1) { bad++; console.log(`✕ ${m[0]}: the line it changes is there ${n} times, not once`); } }
      const jobs = chosen.flatMap((m) => { const root = copy(m); dirs.push(root); return m[4].map((id) => ({ m, root, id })); }).sort((a, b) => order(a.id, b.id));
      if (!bad) await pool(jobs, (j) => thread(j.root, j.id), (j, r) => {
        const red = r.lines.filter((l) => !l[0]), crash = red.find((l) => l[1].startsWith('stopped:')), ok = red.length && !crash;      // a copy that cannot run proves nothing about the check
        if (!ok) bad++; console.log(`${ok ? 'ok' : '✕ '} ${j.m[0].padEnd(29)} ${j.id.padEnd(10)} ${ok ? `caught: ${red[0][1]}` : crash ? `BROKEN: ${crash[1]}` : 'NOT CAUGHT'}`);
      });
      console.log(bad ? `\nFAIL: ${bad} breakage(s) not caught, ${took()}` : `\nPASS: ${jobs.length} breakages, every one caught by the check that owns it, ${took()}`);
    } else {
      const want = arg('--only'), ids = Object.keys(CHECKS).filter((id) => !want || want.some((w) => id === w || (/^[A-Z]$/.test(w) && id.startsWith(w)))).sort(order), root = copy(null), all = {}; dirs.push(root); let count = 0;
      await pool(ids, (id) => thread(root, id), (id, r) => { all[id] = r; });
      for (const id of Object.keys(CHECKS)) if (all[id]) { console.log(`\n${TITLES[id]}  (${all[id].seconds.toFixed(0)} s)`); for (const [ok, text] of all[id].lines) { count++; if (!ok) bad++; console.log(`  ${ok ? 'ok' : '✕ '} ${text}`); } }
      console.log(bad || !count ? `\nFAIL: ${bad} of ${count}, ${took()}` : `\nPASS: ${count} checks, ${took()}`); if (!count) bad++;
    }
  } finally { for (const d of dirs) rmSync(d, { recursive: true, force: true }); }
  process.exitCode = bad ? 1 : 0;
}
