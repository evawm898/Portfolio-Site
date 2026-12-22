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

const HOME = fileURLToPath(new URL('../../draper/sim/', import.meta.url)), H = 0.01, LOAD = 98.1;      // the demo's mesh edge, and 500 g on 5 cm: the load on both example cards
const FILES = readdirSync(HOME).filter((f) => f.endsWith('.js')), PURE = ['card', 'mesh', 'model', 'collider', 'cpu', 'tests', 'calibrate', 'calibrated', 'scenes', 'bench', 'self', 'search', 'crossings'];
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
const springy = (m) => ({ ...m, setWarp: 0, setWeft: 0 });
/* Runs a scene and counts, at every frame, how often the cloth passes through itself. The count is crossings.js, which shares
   nothing with self.js; Xcount holds it to answers worked out by hand. */
function crossed(M, { cloth, body }, { self = true, seconds = 3, damping = 5, kick = null } = {}) {
  const surface = M.surfaceOf(cloth), sim = new M.CpuCloth(cloth, { collider: body, iterations: 10, damping, self }), start = M.crossings(surface, sim.x); let worst = 0, frames = 0; if (kick) kick(sim);
  for (let k = 0; k < seconds * 60; k++) { sim.step(1 / 60, 2); const c = M.crossings(surface, sim.x); worst = Math.max(worst, c); if (c) frames++; } return { sim, start, worst, frames, end: M.crossings(surface, sim.x) };
}
const never = (name, r) => [r.start === 0 && r.worst === 0, `${name}, ${r.sim.c.n} points: ${r.worst ? `passes through itself in ${r.frames} frames, ${r.worst} places at worst` : `0 crossings in every one of ${Math.round(60 * r.sim.time)} frames`}${r.start ? `, and in ${r.start} before it started` : ''}`];
/* soft as chiffon: it folds as sharply as the mesh lets it */
const limp = (m) => ({ ...m, kWarp: 6000, kWeft: 4000, shear: 20, bWarp: 0.05 * 9.81 * 0.017 ** 3, bWeft: 0.05 * 9.81 * 0.014 ** 3, twist: 0.1, gsm: 50, mu: 0.25, setWarp: 0, setWeft: 0 });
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
  /* P2: a strip droops to 41.5° at an overhang of twice ∛(B / weight), Peirce's bending length */
  async P2(M) {
    const out = []; for (const [name, stored] of [['woven', M.CALIBRATED[0]], ['knit', M.CALIBRATED[1]]]) for (const [along, k] of [['warp', 'bWarp'], ['weft', 'bWeft']]) { const m = stored.material, want = 100 * Math.cbrt(m[k] / ((m.gsm / 1000) * 9.81)); out.push(near(`${name}, ${along}, bending length`, M.cantileverTest(m, { expect: (want / 100) * 1.15, along, h: H }).bending_length_cm, want, 3, ' cm')); } return out;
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
    const out = []; for (const [name, k, it] of [['woven', 0, 10], ['woven', 0, 40], ['knit', 1, 10], ['knit', 1, 40]]) { const { sim, body } = overCylinder(M, M.CALIBRATED[k].material, LOAD, it), r = rest(sim, { max: 6 }), d = 1000 * deepest(sim, body); out.push([d < 0.1, `${name}, ${LOAD} N/m on each end, ${it} iterations: ${d.toFixed(4)} mm deep (bar 0.1)`], [r.ok, `${name}, ${it} iterations: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'never comes to rest'}`]); } return out;
  },
  /* O: ten times the load, all at once. It cannot be solved in the time given; it has to come back all the same */
  async O(M) { const out = []; for (const [name, k, it] of [['woven', 0, 6], ['woven', 0, 10], ['knit', 1, 6]]) { const { sim } = overCylinder(M, M.CALIBRATED[k].material, 1000, it), r = rest(sim, { max: 5 }); out.push([r.ok, `${name}, 1000 N/m at once, ${it} iterations: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'does not recover'}, fastest ${r.most.toPrecision(2)} m/s`]); } return out; },
  /* F: with the few iterations the page uses, does cloth still fall and swing at the right speed? */
  async F(M) {
    const mesh = M.meshPiece({ outline: M.rectOutline(0.5, 0.5), h: 0.02 }), out = [], sheet = (m, held) => M.buildCloth({ pieces: [{ mesh, material: m, place: (x, y) => [x, 0, y], held }] });
    for (const [name, k] of [['woven', 0], ['knit', 1]]) {
      const m = M.CALIBRATED[k].material, sim = new M.CpuCloth(sheet(m), { damping: 0, iterations: 10 }); for (let q = 0; q < 15; q++) sim.step(1 / 60, 2); let v = 0; for (let i = 0; i < sim.c.n; i++) v -= sim.v[3 * i + 1] / sim.c.n; out.push(near(`${name}, falling freely for a quarter of a second`, v, 9.81 / 4, 1, ' m/s'));
      const run = (iterations) => { const s = new M.CpuCloth(sheet(m, (i, x, y) => y < 1e-9), { damping: 1, iterations }); for (let q = 0; q < 18; q++) s.step(1 / 60, 2); return s; }, a = run(10), b = run(80); let far = 0, moved = 0; for (let i = 0; i < a.c.n; i++) { far = Math.max(far, Math.hypot(...[0, 1, 2].map((e) => a.x[3 * i + e] - b.x[3 * i + e]))); moved = Math.max(moved, Math.hypot(...[0, 1, 2].map((e) => b.x[3 * i + e] - b.c.x0[3 * i + e]))); }
      out.push([far < 0.1 * moved, `${name}, let go from the horizontal: 10 iterations are ${((100 * far) / moved).toFixed(1)} % off 80 after 0.3 s (bar 10 %)`]);
    }
    return out;
  },
  /* T: thrown at the body at 5 m/s, a hand's breadth a step. Nothing may come out on the other side */
  async T(M) {
    const mesh = M.meshPiece({ outline: M.rectOutline(0.3, 0.3), h: H }), body = M.buildCollider(M.cylinderMesh({ radius: 0.08, length: 0.4 })), out = [];
    for (const [name, k] of [['woven', 0], ['knit', 1]]) { const sim = new M.CpuCloth(M.buildCloth({ pieces: [{ mesh, material: M.CALIBRATED[k].material, place: (x, y) => [x - 0.15, 0.13, y - 0.15] }] }), { collider: body, damping: 2, iterations: 10 }); for (let i = 0; i < sim.c.n; i++) sim.v[3 * i + 1] = -5; let d = 0; for (let q = 0; q < 60; q++) { sim.step(1 / 60, 2); d = Math.max(d, deepest(sim, body)); } out.push([d < 6e-4, `${name}, thrown down at 5 m/s: never more than ${(1000 * d).toFixed(2)} mm in (bar 0.6)`]); }
    return out;
  },
  /* S: thrown along a cylinder, sliding to a stop. Ten iterations against a solve with 80 times the work. The bar is wide
     because the answer is: SIM-PLAN.md, limits */
  async S(M) {
    const mesh = M.meshPiece({ outline: M.rectOutline(0.12, 0.12), h: 0.012 }), body = M.buildCollider(M.cylinderMesh({ radius: 0.05, length: 0.5, segments: 64 }), { cell: 0.006 }), out = [];
    for (const [name, k] of [['woven', 0], ['knit', 1]]) for (const speed of [0.8, 0.4]) {
      const run = (sub, iterations) => { const sim = new M.CpuCloth(M.buildCloth({ pieces: [{ mesh, material: M.CALIBRATED[k].material, place: (x, y) => [x - 0.16, 0.053, y - 0.06] }] }), { iterations, collider: body, damping: 1 }), { n } = sim.c; for (let i = 0; i < n; i++) sim.v[3 * i] = speed; for (let q = 0; q < 20; q++) sim.step(1 / 60, sub); let far = 0; for (let i = 0; i < n; i++) far += (1000 * (sim.x[3 * i] - sim.c.x0[3 * i])) / n; return far; };
      out.push(near(`${name}, thrown at ${speed} m/s, slides`, run(2, 10), run(8, 200), 30, ' mm'));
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
    for (const [name, change, word] of [['no weight', { weight_gsm: undefined }, 'weight_gsm'], ['stretch as text', { stretch: { ...good.stretch, warp_pct: '0.8' } }, 'stretch.warp_pct'], ['a drape of 780 %', { drape: { coefficient_pct: 780 } }, 'drape.coefficient_pct'], ['another format', { format: 'x' }, 'format'], ['a newer version', { version: 9 }, 'newer'], ['no version', { version: undefined }, 'version is missing']]) { const s = says({ ...good, ...change }); out.push([!!s && s.includes(word), `${name}: ${s ? `refused, “${s}”` : 'let through'}`]); }
    return out;
  },
  /* B: the benchmark goes on with one solver when the other fails, and says so. Stand-ins: only the bookkeeping is tested */
  async B(M) {
    const runs = [0.1, 0.08, 0.06].map((h) => ({ what: 'square', h })), cpu = (scene) => new M.CpuCloth(scene.cloth, { iterations: 2, collider: scene.body }), broken = (scene) => ({ step: () => (scene.cloth.n > 150 ? Promise.reject(new Error('device lost')) : Promise.resolve()) });
    const { rows, failed } = await M.runBench({ materials: M.CALIBRATED.map((c) => c.material), kinds: ['gpu', 'cpu'], runs, make: async (kind, scene) => (kind === 'gpu' ? broken(scene) : cpu(scene)) }), of = (k) => rows.filter((r) => r.kind === k).length, text = M.benchText(rows, failed);
    return [[of('cpu') === 3, `JavaScript is timed at ${of('cpu')} of 3 sizes`], [of('gpu') === 1 && failed.length === 1, `the failing one at ${of('gpu')}, then left out: “${failed[0]}”`], [/WebGPU stopped at 80 mm: device lost/.test(text) && text.trim().split('\n').filter((l) => /^\s*square +\d+ .* (WebGPU|JavaScript) /.test(l)).length === 4, 'the report has the 4 rows and the reason']];
  },
  /* C: the tuner, from the textbook guess and from a badly wrong one. The bars are the card's */
  Cwoven: (M) => tune(M, 0), Cknit: (M) => tune(M, 1), CwovenWrong: (M) => tune(M, 0, true), CknitWrong: (M) => tune(M, 1, true),
  /* the knit with a drape it cannot have at its bending lengths: matched everywhere else, and told how near it came.
     At a 15 mm mesh, to be quick */
  async Creach(M) {
    const out = [];
    for (const [ask, side] of [[60, -1], [8, 1]]) {
      const r = M.summary(M.calibrate({ ...M.CARDS[1], drape: { coefficient_pct: ask } }, { h: 0.015 })), d = r.residuals.find((q) => q.name === 'Drape coefficient'), missed = r.residuals.filter((q) => !q.ok).map((q) => q.name);
      out.push([!r.converged && missed.length === 1 && missed[0] === d.name, `asked for ${ask} %: ${r.converged ? 'claims to have it' : `misses ${missed.join(', ')}`}`], [Math.sign(r.outOfReach) === side && Math.abs(r.outOfReach - (d.reads - ask)) < 0.01, `says ${r.outOfReach === null ? 'nothing' : signed(r.outOfReach, 2)} points is as near as it gets; the table has ${signed(d.reads - ask, 2)}`]);
    }
    return out;
  },
  /* X: cloth against itself. First the judge: two triangles worked out by hand, then every edge against every triangle */
  async Xcount(M) {
    const pair = (move) => { const x = [0, 0, 0, 1, 0, 0, 0, 1, 0, ...move([0.25, 0.25, -1, 0.25, 0.25, 1, 3, 3, 0.5])]; return M.crossings(M.surfaceOf({ faces: [0, 1, 2, 3, 4, 5], point: [0, 1, 2, 3, 4, 5] }), x); }, flat = (dx) => pair(() => [dx, 0.1, 0, dx + 1, 0.1, 0, dx, 1.1, 0]), out = [];
    for (const [name, got, want] of [['a triangle standing through another', pair((q) => q), 2], ['the same, turned over', pair((q) => [...q.slice(3, 6), ...q.slice(0, 3), ...q.slice(6)]), 2], ['through its underside', pair((q) => q.map((v, i) => (i % 3 === 2 ? -v : v))), 2], ['the same, lifted clear', pair((q) => q.map((v, i) => (i % 3 === 2 ? v + 5 : v))), 0], ['two in one plane, apart', flat(1.5), 0]]) out.push([got === want, `${name}: ${got}, should be ${want}`]); const lap = flat(0.1); out.push([lap > 0, `two in one plane, overlapping: ${lap}, should be more than 0`]);
    const s = M.circleScene({ material: M.CALIBRATED[1].material, h: 0.02 }), surface = M.surfaceOf(s.cloth), sim = new M.CpuCloth(s.cloth, { collider: s.body, iterations: 10, damping: 2 }), { tri, edge } = surface; let most = 0, all = 0;
    for (let k = 0; k < 90; k++) { sim.step(1 / 60, 2); if (k % 15 !== 14) continue; const got = M.crossings(surface, sim.x); let brute = 0; for (let e = 0; e < edge.length; e += 2) for (let t = 0; t < tri.length; t += 3) { const p = edge[e], q = edge[e + 1], a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (p !== a && p !== b && p !== c && q !== a && q !== b && q !== c && M.cuts(sim.x, 3 * p, 3 * q, 3 * a, 3 * b, 3 * c)) brute++; } if (got !== brute) out.push([false, `frame ${k + 1}: counts ${got}, trying every pair gives ${brute}`]); most = Math.max(most, brute); all++; }
    out.push([most > 0, `on ${all} shapes of a circle left to fall through itself, the same as trying every pair (up to ${most})`]); return out;
  },
  /* the gate of this step: a circle and a flounce fold on the page's cylinder and limb, and nowhere pass through themselves */
  async Xcircle(M) { const out = []; for (const [name, k] of [['woven', 0], ['knit', 1]]) { const make = () => M.circleScene({ material: M.CALIBRATED[k].material, h: 0.015 }), off = crossed(M, make(), { self: false }); out.push(never(`circle over the cylinder, ${name}`, crossed(M, make()))); if (k) out.push([off.worst > 20, `the same with self-collision off: ${off.worst} places at worst, so there was something to stop`]); } return out; },
  async Xflounce(M) { const make = (material, h) => M.flounceScene({ material, h }), knit = M.CALIBRATED[1].material, off = crossed(M, make(knit, 0.015), { self: false }); return [never('flounce, knit', crossed(M, make(knit, 0.015))), [off.worst > 300, `the same with self-collision off: ${off.worst} places at worst`], never('flounce, soft as chiffon', crossed(M, make(limp(knit), 0.015)))]; },
  /* and at the mesh the page uses */
  async Xfine(M) { const knit = M.CALIBRATED[1].material; return [never('flounce, 10 mm mesh', crossed(M, M.flounceScene({ material: knit }), { seconds: 1.5 })), never('circle, 10 mm mesh', crossed(M, M.circleScene({ material: knit }), { seconds: 1.5 }))]; },
  /* thrown together from all sides at up to 5 m/s, 4 cm a substep: far more than the push between layers can stop */
  async Xthrown(M) { const inward = (v) => (sim) => { for (let i = 0; i < sim.c.n; i++) { const x = sim.x[3 * i], z = sim.x[3 * i + 2]; sim.v[3 * i] = -v * x; sim.v[3 * i + 1] = 3 * Math.sin(23 * x) + 2 * Math.cos(19 * z); sim.v[3 * i + 2] = -v * z; } }, knit = M.CALIBRATED[1].material; return [never('soft circle thrown together', crossed(M, M.circleScene({ material: limp(knit), h: 0.015 }), { seconds: 1.5, damping: 2, kick: inward(14) })), never('stiff circle thrown together', crossed(M, M.circleScene({ material: M.CALIBRATED[0].material, h: 0.015 }), { seconds: 1.5, damping: 2, kick: inward(18) }))]; },
  /* it comes to rest in its own folds; and where nothing folds, the demo reads what it did */
  async Xrest(M) {
    const out = [], material = M.CALIBRATED[1].material; for (const [name, s] of [['circle', M.circleScene({ material, h: 0.015 })], ['flounce', M.flounceScene({ material, h: 0.015 })]]) { const r = rest(new M.CpuCloth(s.cloth, { collider: s.body, iterations: 10, damping: 5, self: true }), { max: 15 }); out.push([r.ok, `${name}, knit: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'still moving after 15 s'}`]); }
    const [a, b] = [false, true].map((self) => { const d = M.mixedDemo({ materials: M.CALIBRATED.map((c) => c.material), h: 0.015 }), sim = new M.CpuCloth(d.cloth, { iterations: 10, damping: 5, collider: d.body, self }); rest(sim); return d.read(sim.x); }), off = Math.max(...[0, 1].map((k) => Math.abs(b[k].strain_pct / a[k].strain_pct - 1))); out.push([off < 0.01, `the sewn demo, where nothing folds, reads the same with it on: ${(100 * off).toFixed(2)} % apart (bar 1 %)`]); return out;
  },
  /* one sheet lying on another that is held: a hair under the gap away, by its weight on the springs; and let go on a slope it
     slides when friction says so, as far in half a second as Coulomb says */
  async Xlayers(M) {
    const out = [], mesh = M.meshPiece({ outline: M.rectOutline(0.08, 0.08), h: H }), under = M.meshPiece({ outline: M.rectOutline(0.3, 0.12), h: 1.3 * H });
    for (const [k, mu] of [[0, 0.35], [1, 0.1]]) for (const off of [null, -3, 3]) {
      const s = off === null ? 0 : Math.atan(mu) + (off * Math.PI) / 180, c = Math.cos(s), n = Math.sin(s), m = { ...M.CALIBRATED[k].material, mu }, at = (a, b, up) => [c * a + n * up, -n * a + c * up, b];
      const cloth = M.buildCloth({ pieces: [{ mesh: under, material: m, held: () => true, place: (x, y) => at(x - 0.1, y - 0.06, 0) }, { mesh, material: m, place: (x, y) => at(x - 0.04, y - 0.04, 0.00205) }] }), sim = new M.CpuCloth(cloth, { damping: 0, iterations: 10, self: true });
      const o = cloth.start[1], mean = (f) => { let q = 0; for (let i = 0; i < mesh.n; i++) { const a = 3 * cloth.point[o + i]; q += f(sim.x[a], sim.x[a + 1]) / mesh.n; } return 1000 * q; }, along = () => mean((x, y) => x * c - y * n), a = along(); for (let q = 0; q < 30; q++) sim.step(1 / 60, 2); const moved = along() - a, high = mean((x, y) => x * n + y * c), should = (1000 * 9.81 * (n - mu * c)) / 8;
      if (off === null) out.push([high > 1.9 && high < 2.02, `${k ? 'knit' : 'woven'} lying on itself: ${high.toFixed(3)} mm above it (bar 1.9 to 2.02)`]); else out.push([off < 0 ? Math.abs(moved) < 1 : Math.abs(moved / should - 1) < 0.1, `friction ${mu} between layers, ${signed(off, 0)}° from ${((Math.atan(mu) * 180) / Math.PI).toFixed(1)}°: ${Math.abs(moved).toFixed(1)} mm in half a second, should be ${Math.max(0, should).toFixed(1)} (bar ${off < 0 ? '1 mm' : '10 %'})`]);
    }
    return out;
  },
  /* the list of pairs against a search with no shortcuts: every two edges, and every point and triangle, that come near each
     other on their way. Distances are sampled along the way, so they can only read too large: a pair found here is truly near */
  async Xlist(M) {
    const out = [], want = { gap: 2e-3, pad: 1e-3, ahead: 1 }, need = want.gap + 2 * want.pad, N = 12, on = (S, a, b) => (S.length === 1 ? S[0] : S[0].map((v, d) => v + a * (S[1][d] - v) + (S.length === 3 ? b * (S[2][d] - v) : 0)));
    const dist = (P, Q) => { let best = Infinity; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { if (P.length === 1 && i + j > N) break; const p = P.length === 1 ? P[0] : on(P, i / N), q = P.length === 1 ? on(Q, i / N, j / N) : on(Q, j / N); best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2); } return Math.sqrt(best); };
    for (const [name, scene, frames] of [['circle', M.circleScene({ material: limp(M.CALIBRATED[1].material), h: 0.02 }), [20, 50]], ['flounce', M.flounceScene({ material: M.CALIBRATED[1].material, h: 0.02 }), [15, 40]]]) {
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
  /* the two ends of the page's weight slider: light cloth hovers at the body, heavy cloth is hard on it */
  async Dhem(M) { const out = []; for (const hem of [0, 2]) { const d = M.mixedDemo({ materials: M.CALIBRATED.map((c) => c.material), layout: 'end', hem }), r = rest(new M.CpuCloth(d.cloth, { iterations: 10, damping: 5, collider: d.body })); out.push([r.ok, `${hem} kg in each hem: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'never comes to rest'}`]); } return out; },
};
async function tune(M, k, wrong = false) {
  const card = M.CARDS[k], g = M.firstGuess(card), stored = M.CALIBRATED[k], start = wrong ? { kWarp: 0.3 * g.kWarp, kWeft: 3 * g.kWeft, setWarp: 0.4, setWeft: 0, bWarp: 4 * g.bWarp, bWeft: 0.25 * g.bWeft, twist: 1.5 } : {};
  const r = M.summary(M.calibrate(card, { h: H, start })), out = r.residuals.map((q) => { const bar = /^Stretch|^Bending/.test(q.name) ? [2, '%'] : /^Recovery/.test(q.name) ? [1, 'points'] : [2, 'points'], off = bar[1] === '%' ? (100 * q.reads) / wants(card, q.name) - 100 : q.reads - wants(card, q.name); return [Math.abs(off) <= bar[0], `${q.name}: ${q.reads.toFixed(2)} ${q.unit}, card ${wants(card, q.name)} (${signed(off, 2)} ${bar[1]}, bar ${bar[0]})`]; });
  out.push([out.length === 7, `${out.length} of the card's 7 numbers checked, after ${r.trials} trials from ${wrong ? 'a badly wrong start' : 'the textbook guess'}`]);
  for (const [name, q, power] of [['warp stretch', 'kWarp', 1], ['weft stretch', 'kWeft', 1], ['warp bending length', 'bWarp', 1 / 3], ['weft bending length', 'bWeft', 1 / 3]]) { const off = 100 * ((r.material[q] / stored.material[q]) ** power - 1); out.push([Math.abs(off) < 1, `${q}: worth ${signed(off, 2)} % of ${name} against the stored one (bar 1 %)`]); }
  if (!wrong) out.push([Math.abs(r.material.twist - stored.material.twist) < 0.02, `twist ${r.material.twist.toFixed(3)}, stored ${stored.material.twist.toFixed(3)} (bar 0.02)`]);
  return out;
}
const wants = (c, name) => { const [what, along] = name.split(', '), pair = (v) => (typeof v === 'number' ? v : v[along]); return { Stretch: c.stretch[`${along}_pct`], Recovery: pair(c.recovery_pct), 'Bending length': pair(c.bending_length_cm), 'Drape coefficient': c.drape.coefficient_pct }[what]; };
async function demo(M, layout) {
  const d = M.mixedDemo({ materials: M.CALIBRATED.map((c) => c.material), layout }), sim = new M.CpuCloth(d.cloth, { iterations: 10, damping: 5, collider: d.body }), r = rest(sim), [woven, knit] = d.read(sim.x), deep = 1000 * deepest(sim, d.body);
  const out = [[r.ok, `${layout === 'end' ? 'sewn end to end' : 'sewn side by side'}: ${r.ok ? `at rest after ${r.seconds.toFixed(1)} s` : 'never comes to rest'}`], [deep < 0.1, `${deep.toFixed(3)} mm into the cylinder (bar 0.1)`], [knit.strain_pct >= 10 * woven.strain_pct, `knit stretches ${knit.strain_pct.toFixed(2)} %, woven ${woven.strain_pct.toFixed(3)} %: ${(knit.strain_pct / woven.strain_pct).toFixed(1)} times (bar 10)`], [Math.abs(woven.longer_pct) < 2, `woven is ${woven.longer_pct.toFixed(3)} % longer than it was cut (bar 2 %)`]];
  if (layout === 'end') out.push([Math.abs(woven.load_N_per_m / knit.load_N_per_m - 1) < 0.1, `both carry the same load: ${woven.load_N_per_m.toFixed(1)} and ${knit.load_N_per_m.toFixed(1)} N/m`]); else out.push([woven.load_N_per_m > 1.2 * knit.load_N_per_m, `woven carries ${woven.load_N_per_m.toFixed(1)} N/m, knit ${knit.load_N_per_m.toFixed(1)}`]);
  return out;
}
const TITLES = { Xcount: 'X  Counting crossings', Xcircle: 'X  Self-collision: a circle over the cylinder', Xflounce: 'X  Self-collision: a flounce', Xfine: 'X  Self-collision at the page’s mesh', Xthrown: 'X  Cloth thrown together', Xrest: 'X  At rest in its own folds', Xlayers: 'X  One layer on another', Xlist: 'X  The list of pairs that could meet', P1: 'P1, P3  Strip against Hooke’s law, few and many substeps', P2: 'P2  Droop of a strip against its bending length', P4: 'P4  Friction on a slope', P5: 'P5  Seam under load', P6: 'P6  Resting on the body', O: 'O  Overload', F: 'F  Falling and swinging at ten iterations', T: 'T  Thrown at the body', S: 'S  Sliding to a stop at ten iterations', R: 'R  Drape reader', K: 'K  Fabric card', B: 'B  Benchmark with one solver failing', Cwoven: 'C  Tuning the stiff woven', Cknit: 'C  Tuning the soft knit', CwovenWrong: 'C  Stiff woven, from a wrong start', CknitWrong: 'C  Soft knit, from a wrong start', Creach: 'C  A drape the model cannot reach', Dend: 'D  Knit sewn to woven, end to end', Dbeside: 'D  Knit sewn to woven, side by side', Dhem: 'D  The same with no weight and with the most' };

/* ---------- breaking it on purpose ----------
   name, file, the line that is there, what replaces it, the checks that have to notice */
const MUTANTS = [
  ['soft-stretch', 'cpu', 'let ku = tK[q3], kv = tK[q3 + 1];', 'let ku = 0.95 * tK[q3], kv = 0.95 * tK[q3 + 1];', ['P1']],
  ['soft-shear', 'cpu', 'G = tK[q3 + 2];', 'G = 0.9 * tK[q3 + 2];', ['P1']],
  ['stiff-bending', 'model', 'return (m.bWarp * p[0] * q[0]', 'return 1.3 * (m.bWarp * p[0] * q[0]', ['P2']],
  ['strong-friction', 'cpu', '(mu[i] * press[i])', '(1.1 * mu[i] * press[i])', ['P4']],
  ['loose-seam', 'model', 'export const SEAM = { k: 2e4 }', 'export const SEAM = { k: 2e2 }', ['P5']],
  ['soft-wall', 'cpu', 'export const CONTACT = { k: 2e4,', 'export const CONTACT = { k: 2e2,', ['P6']],
  ['touch-judged-by-mass', 'cpu', 'on = d * stiff +', 'on = d * this.md[i] +', ['Dhem']],
  ['pressure-from-the-wall-alone', 'cpu', 'Math.max(0, -K * end - x * r[a] - y * r[a + 1] - z * r[a + 2])', 'Math.max(0, -K * end)', ['S']],
  ['no-speed-limit', 'cpu', 'export const FASTEST = 10;', 'export const FASTEST = 1e9;', ['O']],
  ['no-patches', 'cpu', 'return s + this.patches.add(r, z);', 'return s;', ['F']],
  ['nothing-stops-it', 'cpu', 'if (this.collider) this.stop(); }', '}', ['T']],
  ['no-guard', 'cpu', 'if (self) self.guard(', 'if (false) self.guard(', ['Xthrown', 'Xflounce']],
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
  ['one-failure-ends-it', 'bench', 'tired.add(kind); failed.push(', 'for (const k of kinds) tired.add(k); failed.push(', ['B']],
  ['timid-tuner', 'calibrate', 'm[`k${D}`] *= r.stretch_pct / want;', 'm[`k${D}`] *= (r.stretch_pct / want) ** 0.1;', ['CknitWrong']],
  ['two-stories', 'calibrate', 'reach.edge * off > 0 ? off : null;', 'reach.edge * off > 0 ? 1.1 * off : null;', ['Creach']],
  ['nothing-stays-stretched', 'cpu', 'if (this.creep) this.set(dt);', '', ['Cknit']],
  ['pieces-swapped', 'scenes', '? [{ mesh, material: materials[0], place: (x, y) => [x - W / 2, y0, y - L] }, { mesh, material: materials[1],', '? [{ mesh, material: materials[1], place: (x, y) => [x - W / 2, y0, y - L] }, { mesh, material: materials[0],', ['Dend']],
];

/* ---------- running ---------- */
function copy(mutant) {
  const dir = mkdtempSync(join(tmpdir(), 'draper-sim-')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  for (const f of FILES) { let s = readFileSync(join(HOME, f), 'utf8'); if (mutant && f === `${mutant[1]}.js`) s = s.replace(mutant[2], () => mutant[3]) ; writeFileSync(join(dir, f), s); }
  return dir;
}
const thread = (root, id) => new Promise((yes) => { const t0 = Date.now(), w = new Worker(fileURLToPath(import.meta.url), { workerData: { draperGate: true, root, id } }); w.once('message', (lines) => yes({ lines, seconds: (Date.now() - t0) / 1000 })); w.once('error', (e) => yes({ lines: [[false, `stopped: ${e.message}`]], seconds: (Date.now() - t0) / 1000 })); });
async function pool(jobs, work, done) { const queue = jobs.slice(), hands = Math.max(1, Math.min(8, availableParallelism())); await Promise.all(Array.from({ length: hands }, async () => { while (queue.length) { const j = queue.shift(); done(j, await work(j)); } })); }

if (!isMainThread && workerData?.draperGate) { const M = await modules(workerData.root); parentPort.postMessage(await CHECKS[workerData.id](M)); }
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(',') : null; }, t0 = Date.now(), slowFirst = ['CknitWrong', 'CwovenWrong', 'Cwoven', 'Cknit', 'P1', 'P2', 'Xflounce', 'Xcircle', 'Dend', 'Xfine', 'Xrest', 'Dhem', 'P6', 'Xthrown'], order = (a, b) => (slowFirst.indexOf(a) + 99) % 99 - (slowFirst.indexOf(b) + 99) % 99, dirs = [];
  let bad = 0; const took = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
  try {
    if (process.argv.includes('--negative-control') || arg('--mutant')) {
      const chosen = MUTANTS.filter((m) => !arg('--mutant') || arg('--mutant').includes(m[0]));
      for (const m of MUTANTS) { const n = readFileSync(join(HOME, `${m[1]}.js`), 'utf8').split(m[2]).length - 1; if (n !== 1) { bad++; console.log(`✕ ${m[0]}: the line it changes is there ${n} times, not once`); } }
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
