/* draper/sim/gpu.js — the cloth solver on WebGPU. The same steps as cpu.js, written for many points at once.

   What differs, and why it does not change where the cloth comes to rest:
     - 32-bit numbers instead of 64-bit
     - each point gathers its own forces from the triangles around it, so nothing is written twice at once
     - a thread is one invocation's work from end to end, so there are only as many at once as there are threads
     - conjugate gradients in the Chronopoulos–Gear form: one sum over the cloth per iteration instead of two
     - the patches' matrix is inverted in JavaScript from the positions the frame starts with, and kept for the frame. It
       only steers the solve; the forces it balances are always the current ones.
   Not here: recovery (the permanent set of a stretch), which only the strip test needs, and moving held points.

   checkGpu() runs a small cloth both ways and compares. The page calls it before trusting a device it has never met. */
import { CpuCloth, CONTACT, FASTEST, FR, Patches, threads, strainOf, tensionOf } from './cpu.js';
import { meshPiece, rectOutline } from './mesh.js';
import { buildCloth } from './model.js';
import { buildCollider, cylinderMesh } from './collider.js';

const GROUP = 64, LINES = 32, MAX_ROUND = 16; // points per workgroup; lines of points per workgroup; most neighbours a point may share an edge with
let shared = null;
export async function gpuDevice() {
  if (shared) return shared;
  if (typeof navigator === 'undefined' || !navigator.gpu) throw new Error('this browser has no WebGPU');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!adapter) throw new Error('WebGPU is there but gave no adapter');
  const device = await adapter.requestDevice(), info = adapter.info || {};
  shared = { device, name: [...new Set([info.vendor, info.architecture, info.device, info.description].filter(Boolean))].join(' ') || 'unnamed', software: !!(info.isFallbackAdapter ?? adapter.isFallbackAdapter) };
  device.lost.then(() => { shared = null; });
  return shared;
}

export class GpuCloth {
  static async create(cloth, opt) { const g = new GpuCloth(); await g.setUp(cloth, opt, await gpuDevice()); return g; }

  async setUp(cloth, { gravity = [0, -9.81, 0], damping = 1, collider = null, iterations = 10 } = {}, { device, name }) {
    this.c = cloth; this.kind = 'gpu'; this.device = device; this.adapter = name; this.gravity = gravity; this.damping = damping; this.collider = collider; this.iterations = iterations;
    this.time = 0; this.lost = false; device.lost.then(() => { this.lost = true; });
    const { n } = cloth; this.patches = new Patches(cloth);
    this.at0 = { md: new Float64Array(n), fr: new Float64Array(FR * cloth.nt), touch: new Uint8Array(n), nrm: new Float64Array(3 * n), kt: new Float64Array(n) };
    this.x = cloth.x0.slice(); this.v = new Float64Array(3 * n); this.f = new Float64Array(3 * n);
    this.tables(); await this.pipelines(); this.reset();
  }

  /* index tables: triangles round each point, edges round each point, Q as full rows, the folds that add to each pair of
     points in it, points of each patch, the lines of points with the edge that leads to each, and where each point is on its two */
  tables() {
    const { c, device } = this, { n, nt, ti, qp, qj, nPatch, patch, nFold, fp, fw, fs } = c, round = Array.from({ length: n }, () => []), edge = Array.from({ length: n }, () => []), slot = (i, j) => { let k = edge[i].indexOf(j); if (k < 0) k = edge[i].push(j) - 1; return k; };
    for (let q = 0; q < nt; q++) for (let k = 0; k < 3; k++) { const i = ti[3 * q + k]; round[i].push([q, k, slot(i, ti[3 * q + (k + 1) % 3]), slot(i, ti[3 * q + (k + 2) % 3])]); }
    if (edge.some((e) => e.length > MAX_ROUND)) throw new Error('a mesh point has too many neighbours for the GPU solver');
    const row = Array.from({ length: n }, () => []); for (let i = 0; i < n; i++) for (let k = qp[i]; k < qp[i + 1]; k++) { row[i].push([qj[k], k]); row[qj[k]].push([i, k]); }
    const members = Array.from({ length: nPatch }, () => []); for (let i = 0; i < n; i++) if (patch[i] !== 255) members[patch[i]].push(i);
    const shares = Array.from({ length: qj.length }, () => []); for (let f = 0; f < nFold; f++) [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].forEach(([a, b], k) => shares[fs[6 * f + k]].push([f, fw[4 * f + a] * fw[4 * f + b]]));
    const lines = [], first = [], place = new Uint32Array(2 * n), seen = new Uint8Array(n); edge.reduce((s, e, i) => { first[i] = s; return s + e.length; }, 0); c.la.forEach((i, p) => { if (c.lf[p]) lines.push([]); lines[lines.length - 1].push(i); });
    lines.sort((a, b) => b.length - a.length); { let p = 0; for (const l of lines) for (const i of l) place[2 * i + seen[i]++] = p++; }       // long lines together: a workgroup takes as long as its longest
    const ints = [], put = (list) => { const at = ints.length; for (const v of list) ints.push(v); return at; }, starts = (rows) => { let s = 0; return put([0, ...rows.map((r) => (s += r.length))]); };
    const at = this.at = { tri: put(ti), roundStart: starts(round), round: put(round.flat(2)), edgeStart: starts(edge), edge: put(edge.flat()), rowStart: starts(row), row: put(row.flat().map((e) => e[0])), rowPair: put(row.flat().map((e) => e[1])), shareStart: starts(shares), share: put(shares.flat().map((e) => e[0])), foldPoint: put(fp), memberStart: starts(members), member: put(members.flat()), patch: put(patch), lineStart: starts(lines), linePoint: put(lines.flat()), lineEdge: put(lines.flatMap((l) => l.map((i, k) => (k ? first[l[k - 1]] + edge[l[k - 1]].indexOf(i) : 0)))), place: put(place), lines: lines.length };
    this.shareOf = shares.flat().map((e) => e[1]); this.nE = edge.reduce((s, e) => s + e.length, 0);
    this.segments = ['X', 'VEL', 'DV', 'GRIP', 'NRM', 'B', 'DX', 'R', 'Z', 'P', 'S', 'W', 'LOAD', 'A0', 'A1', 'M0', 'M1'];
    const usage = GPUBufferUsage, buf = (size, use) => device.createBuffer({ size: Math.max(16, Math.ceil(size / 16) * 16), usage: use });
    this.V = buf(16 * (this.segments.length * n + 2 * nPatch + 3 * c.la.length), usage.STORAGE | usage.COPY_DST | usage.COPY_SRC);
    this.E = buf(48 * this.nE, usage.STORAGE); this.I = buf(4 * ints.length, usage.STORAGE | usage.COPY_DST); device.queue.writeBuffer(this.I, 0, Uint32Array.from(ints));
    // F: numbers per triangle, then per pair of points, per share of a fold in a pair, and per fold. G: Q, made afresh every substep
    at.pair = 12 * nt; at.shareOf = at.pair + qj.length; at.foldWeight = at.shareOf + 6 * nFold; at.foldK = at.foldWeight + 4 * nFold; this.nF = at.foldK + nFold; this.F = buf(4 * this.nF, usage.STORAGE | usage.COPY_DST);
    at.rowV = 0; at.rowD = 2 * qj.length; at.foldMore = at.rowD + n; at.folds = nFold; this.G = buf(4 * (at.foldMore + nFold), usage.STORAGE);
    const field = this.collider ? this.collider.field : new Float32Array(4); this.D = buf(field.byteLength, usage.STORAGE | usage.COPY_DST); device.queue.writeBuffer(this.D, 0, field);
    this.groups = Math.ceil(n / GROUP); this.T = buf(4 * (16 + 2 * this.groups), usage.STORAGE | usage.COPY_DST | usage.COPY_SRC);
    this.C = buf(4 * 9 * nPatch * nPatch, usage.STORAGE | usage.COPY_DST); this.U = buf(96, usage.UNIFORM | usage.COPY_DST);
    this.back = [0, 1].map(() => device.createBuffer({ size: 32 * n, usage: usage.MAP_READ | usage.COPY_DST })); this.turn = 0;
    this.setMaterials();
  }
  /* call after applyMaterials(cloth, …) */
  setMaterials() {
    const { c, device, at } = this, F = new Float32Array(this.nF);
    for (let q = 0; q < c.nt; q++) F.set([c.tD[4 * q], c.tD[4 * q + 1], c.tD[4 * q + 2], c.tD[4 * q + 3], c.tK[3 * q], c.tK[3 * q + 1], c.tK[3 * q + 2], c.tSet[2 * q], c.tSet[2 * q + 1], c.tc[2 * q], c.tc[2 * q + 1], 0], 12 * q);
    F.set(c.qv0, at.pair); F.set(this.shareOf, at.shareOf); F.set(c.fw, at.foldWeight); F.set(c.fk, at.foldK); device.queue.writeBuffer(this.F, 0, F);
  }

  reset(x = this.c.x0) {
    const { c, device } = this, { n } = c, d = new Float32Array(4 * n), seg = (name, fill) => { for (let i = 0; i < n; i++) fill(i, 4 * i); device.queue.writeBuffer(this.V, 16 * n * this.segments.indexOf(name), d); };
    this.x.set(x); this.v.fill(0); this.time = 0;
    seg('X', (i, a) => { d[a] = x[3 * i]; d[a + 1] = x[3 * i + 1]; d[a + 2] = x[3 * i + 2]; d[a + 3] = c.w[i] > 0 ? 1 : 0; });
    seg('VEL', (i, a) => { d[a] = d[a + 1] = d[a + 2] = 0; d[a + 3] = c.mass[i]; }); seg('DV', (i, a) => { d[a + 3] = c.mu[i]; }); seg('GRIP', (i, a) => { d[a + 3] = 0; }); seg('B', () => {}); seg('R', () => {});
    this.setLoads();
  }
  /* call after changing masses or speeds */
  setMass() { const { n, mass } = this.c, d = new Float32Array(4 * n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) d[4 * i + k] = this.v[3 * i + k]; d[4 * i + 3] = mass[i]; } this.device.queue.writeBuffer(this.V, 16 * n * this.segments.indexOf('VEL'), d); }
  setLoads() { const { n } = this.c, d = new Float32Array(4 * n); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[4 * i + k] = this.f[3 * i + k]; this.device.queue.writeBuffer(this.V, 16 * n * this.segments.indexOf('LOAD'), d); }

  /* The patches' matrix, inverted, as the frame starts. A point that could reach the body before the frame is over counts
     as on it already: a patch told of a wall that is not there yet moves a little less, but one that has not been told of
     a wall that is there throws the whole solve. */
  steer(h, dt) {
    const { c, device, x, v, collider: col, at0 } = this, { n, mass, mu, w, rim } = c, { md, fr, touch, nrm, kt } = at0, N = 3 * c.nPatch, inv = new Float32Array(N * N), e = new Float64Array(N), out = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = 3 * i; md[i] = (mass[i] * (1 + this.damping * h)) / (h * h); touch[i] = 0; if (!col || !(w[i] > 0) || !col.distance(x[a], x[a + 1], x[a + 2], out)) continue;
      const toward = -(v[a] * out[1] + v[a + 1] * out[2] + v[a + 2] * out[3]); if (out[0] > 1e-3 + 2 * dt * Math.max(0, toward)) continue;
      touch[i] = 1; nrm[a] = out[1]; nrm[a + 1] = out[2]; nrm[a + 2] = out[3]; kt[i] = (mu[i] * CONTACT.k * Math.max(0, -out[0])) / CONTACT.give;
    }
    for (const q of rim) threads(c, x, q, fr);
    this.patches.factor(at0); const { L } = this.patches;
    for (let j = 0; j < N; j++) {
      e.fill(0); e[j] = 1;
      for (let i = j; i < N; i++) { let s = e[i]; for (let k = j; k < i; k++) s -= L[i * N + k] * e[k]; e[i] = s / L[i * N + i]; }
      for (let i = N - 1; i >= 0; i--) { let s = e[i]; for (let k = i + 1; k < N; k++) s -= L[k * N + i] * e[k]; e[i] = s / L[i * N + i]; }
      for (let i = 0; i < N; i++) inv[i * N + j] = e[i];
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { const s = (inv[i * N + j] + inv[j * N + i]) / 2; inv[i * N + j] = inv[j * N + i] = s; }
    device.queue.writeBuffer(this.C, 0, inv);
  }

  /* Sends one frame off. Resolves with this.x and this.v filled in from the GPU. */
  async step(dt, substeps) {
    const { device, c, collider: col } = this, { n, nPatch } = c, h = dt / substeps, u = new ArrayBuffer(96), f = new Float32Array(u), i = new Uint32Array(u);
    f.set([...this.gravity, h, 1 / h, 1 + this.damping * h, CONTACT.k, CONTACT.give, CONTACT.deepest, col ? 1 / col.cell : 1, col ? col.skin : 0, col ? 1 : 0, ...(col ? col.origin : [0, 0, 0]), CONTACT.near]); i.set([...(col ? col.dims : [2, 2, 2]), n, nPatch, this.groups, 0, 0], 16);
    device.queue.writeBuffer(this.U, 0, u); this.steer(h, dt);
    const enc = device.createCommandEncoder(), pass = enc.beginComputePass(), P = this.pipe, points = this.groups, patches = Math.ceil(nPatch / 8), folds = Math.max(1, Math.ceil(c.nFold / GROUP)), lines = Math.ceil(this.at.lines / LINES);
    const run = (name, groups = points) => { pass.setPipeline(P[name]); pass.dispatchWorkgroups(groups); };
    const guess = (first) => { run('lines', lines); run('gather', patches); run('spread', patches); run('precondition'); run('multiply'); run(first ? 'open' : 'reduce', 1); };
    const solve = (count) => { run('chain', lines); run('multiplyDX'); run('residual'); guess(true); for (let k = 0; k < count; k++) { run('advance'); if (k < count - 1) guess(false); } };
    pass.setBindGroup(0, this.bind); const half = col ? Math.ceil(this.iterations / 2) : this.iterations;
    for (let s = 0; s < substeps; s++) { run('folds', folds); run('refold'); run('assemble'); solve(half); if (col && this.iterations > half) { run('again'); solve(this.iterations - half); } run('finish'); }
    pass.end();
    const back = this.back[this.turn]; this.turn ^= 1; enc.copyBufferToBuffer(this.V, 0, back, 0, 32 * n); device.queue.submit([enc.finish()]);
    await back.mapAsync(GPUMapMode.READ); const d = new Float32Array(back.getMappedRange()), { x, v } = this;
    for (let q = 0, a = 0, b = 0, e = 4 * n; q < n; q++, a += 3, b += 4, e += 4) { x[a] = d[b]; x[a + 1] = d[b + 1]; x[a + 2] = d[b + 2]; v[a] = d[e]; v[a + 1] = d[e + 1]; v[a + 2] = d[e + 2]; }
    back.unmap(); this.time += dt;
  }

  async pipelines() {
    const { device, at, segments } = this, { n, nPatch } = this.c, consts = [...segments.map((s, k) => `const ${s} = ${k * n}u;`), `const CC = ${segments.length * n}u;`, `const YY = ${segments.length * n + nPatch}u;`, `const LL = ${segments.length * n + 2 * nPatch}u;`, `const LZ = ${segments.length * n + 2 * nPatch + 2 * this.c.la.length}u;`, ...Object.entries(at).map(([k, v]) => `const at_${k} = ${v}u;`)].join('\n');
    const module = device.createShaderModule({ code: consts + WGSL }), info = await module.getCompilationInfo?.(), bad = (info?.messages ?? []).filter((m) => m.type === 'error'); if (bad.length) throw new Error('shader: ' + bad.map((m) => `${m.lineNum}: ${m.message}`).join('; '));
    const S = GPUShaderStage.COMPUTE, entry = (binding, type) => ({ binding, visibility: S, buffer: { type } });
    const layout = device.createBindGroupLayout({ entries: [entry(0, 'uniform'), entry(1, 'storage'), entry(2, 'storage'), entry(3, 'read-only-storage'), entry(4, 'read-only-storage'), entry(5, 'read-only-storage'), entry(6, 'storage'), entry(7, 'read-only-storage'), entry(8, 'storage')] });
    const whole = device.createPipelineLayout({ bindGroupLayouts: [layout] }), names = ['folds', 'refold', 'assemble', 'again', 'multiplyDX', 'residual', 'chain', 'lines', 'gather', 'spread', 'precondition', 'multiply', 'open', 'reduce', 'advance', 'finish'];
    const made = await Promise.all(names.map((entryPoint) => device.createComputePipelineAsync({ layout: whole, compute: { module, entryPoint } }))); this.pipe = Object.fromEntries(names.map((k, q) => [k, made[q]]));
    this.bind = device.createBindGroup({ layout, entries: [this.U, this.V, this.E, this.I, this.F, this.D, this.T, this.C, this.G].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  }

  strain(out) { return strainOf(this.c, this.x, out); }
  tension(out) { return tensionOf(this.c, this.x, out); }
  speed() { let m = 0; const { v } = this; for (let a = 0; a < v.length; a += 3) m = Math.max(m, v[a] * v[a] + v[a + 1] * v[a + 1] + v[a + 2] * v[a + 2]); return Math.sqrt(m); }
  destroy() { for (const b of [this.V, this.E, this.I, this.F, this.D, this.T, this.C, this.G, this.U, ...this.back]) b.destroy(); }
}

/* Four short scenes run by both solvers, each solved fully so that rounding is all that can differ. Between them every
   force decides the outcome somewhere:
     a woven, half of it held, sticking out             bending, gravity
     a woven sewn to a knit, on the bias, weighted      warp, weft and shear, read as stretch; the seam
     a knit laid along a sloping cylinder, let go       the body, friction, air
     a knit, half of it held, folded back on itself      what sharp folds add to bending
   Returns the largest disagreement: of places, as a share of how far the cloth moved; of stretch, as a share of the most
   there is. This solver is 0.02 % out, from its 32-bit numbers; a force a fifth out shows as 13 % or more, and what sharp folds
   add, a fifth out, as 2.8 % (the table is in tools/draper/SIM-PLAN.md). */
export async function checkGpu(materials) {
  const side = 0.12, r = 0.05, slope = 0.6, mesh = meshPiece({ outline: rectOutline(side, side), h: 0.012 }), body = buildCollider(cylinderMesh({ radius: r, length: 0.5, segments: 64 }), { cell: 0.006 });
  const out = () => buildCloth({ pieces: [{ mesh, material: materials[0], place: (x, y) => [x, 0, y], held: (i, x, y) => y < side / 2 + 1e-4 }] });
  const sewn = () => buildCloth({ pieces: [{ mesh, material: materials[0], grain: Math.PI / 4, place: (x, y) => [x, -y, 0], held: (i, x, y) => y < 1e-9 }, { mesh, material: materials[1], grain: Math.PI / 4, place: (x, y) => [x, -y - side, 0], addMass: (i, x, y) => (y > side - 1e-9 ? 0.1 / 11 : 0) }], seams: [{ a: { piece: 0, ids: mesh.sides[2].slice() }, b: { piece: 1, ids: mesh.sides[0].slice().reverse() } }] });
  const laid = () => buildCloth({ pieces: [{ mesh, material: materials[1], place: (x, y) => { const R = r + body.skin, a = (y - side / 2) / R; return [x - 0.16, R * Math.cos(a), R * Math.sin(a)]; } }] });
  const folded = () => buildCloth({ pieces: [{ mesh, material: materials[1], held: (i, x, y) => y < side / 2 + 1e-4, place: (x, y) => { const R = 0.006, s = Math.max(0, y - side / 2), a = Math.min(s / R, 2.6), on = s - a * R; return [x, R * (1 - Math.cos(a)) + on * Math.sin(a), Math.min(y, side / 2) + R * Math.sin(a) + on * Math.cos(a)]; } }] });
  let worst = 0; const each = [];
  for (const [name, build, frames, opt] of [['sticking out', out, 14, { damping: 6 }], ['on the bias, weighted', sewn, 8, { damping: 6 }], ['sliding', laid, 14, { damping: 1, collider: body, gravity: [9.81 * Math.sin(slope), -9.81 * Math.cos(slope), 0] }], ['folded back', folded, 4, { damping: 4, gravity: [0, 0, 0] }]]) {
    const a = new CpuCloth(build(), { iterations: 60, ...opt }), b = await GpuCloth.create(build(), { iterations: 60, ...opt });
    for (let k = 0; k < frames; k++) { a.step(1 / 60, 2); await b.step(1 / 60, 2); }
    let apart = 0, moved = 0; for (let i = 0; i < a.x.length; i++) { const d = Math.abs(a.x[i] - b.x[i]); apart = Math.max(apart, d === d ? d : Infinity); moved = Math.max(moved, Math.abs(a.x[i] - a.c.x0[i])); }
    const p = a.strain(), q = b.strain(), off = [0, 0, 0], most = [0, 0, 0]; for (let i = 0; i < p.length; i++) { const d = Math.abs(p[i] - q[i]); off[i % 3] = Math.max(off[i % 3], d === d ? d : Infinity); most[i % 3] = Math.max(most[i % 3], Math.abs(p[i])); }
    const stretch = off.map((d, k) => (most[k] > 0.005 ? d / most[k] : 0)); b.destroy(); each.push({ name, apart_mm: apart * 1000, moved_mm: moved * 1000, weft: stretch[0], warp: stretch[1], shear: stretch[2] }); worst = Math.max(worst, apart / moved, ...stretch);
  }
  return { ok: worst < 0.02, worst, each };
}

/* ---------- shaders ---------- */
const WGSL = /* wgsl */ `
struct Settings { gravity: vec3f, h: f32, ih: f32, drag: f32, K: f32, give: f32, deepest: f32, icell: f32, skin: f32, body: f32, origin: vec3f, near: f32, dims: vec3u, n: u32, patches: u32, groups: u32, pad2: vec2u };
@group(0) @binding(0) var<uniform> U: Settings;
@group(0) @binding(1) var<storage, read_write> V: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> E: array<vec4f>;
@group(0) @binding(3) var<storage, read> I: array<u32>;
@group(0) @binding(4) var<storage, read> F: array<f32>;
@group(0) @binding(5) var<storage, read> D: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> T: array<f32>;
@group(0) @binding(7) var<storage, read> C: array<f32>;
@group(0) @binding(8) var<storage, read_write> G: array<f32>;
var<workgroup> part: array<vec2f, ${GROUP}>;

/* distance to the body and the way out of it: collider.js, distance() */
fn bodyAt(p: vec3f) -> vec4f {
  let none = vec4f(0.0, 0.0, 0.0, 1e9); if (U.body == 0.0) { return none; }
  let g = (p - U.origin) * U.icell; let c = floor(g); if (any(c < vec3f(0.0)) || any(c >= vec3f(U.dims) - 1.0)) { return none; }
  let a = g - c; let i = vec3u(c); let sy = U.dims.x; let sz = sy * U.dims.y; let q = i.x + sy * i.y + sz * i.z;
  let m = mix(mix(mix(D[q], D[q + 1u], a.x), mix(D[q + sy], D[q + sy + 1u], a.x), a.y), mix(mix(D[q + sz], D[q + sz + 1u], a.x), mix(D[q + sz + sy], D[q + sz + sy + 1u], a.x), a.y), a.z);
  return vec4f(m.xyz / max(length(m.xyz), 1e-6), m.w - U.skin);
}

/* contact, friction and each point's own block: choose() and contacts() of cpu.js */
fn contact(i: u32, solved: bool) {
  var dx = V[DX + i].xyz; let nd = V[NRM + i]; let nrm = nd.xyz; let d = nd.w; let end = d + dot(nrm, dx); let was = V[B + i].w;
  var kt = 0.0; let left = V[R + i]; var press = left.w; var b = V[B + i].xyz; var d0 = V[A0 + i]; var d1 = V[A1 + i].xy; let x = V[X + i].xyz; var grip = V[GRIP + i];
  let stiff = dot(nrm * nrm, vec3f(d0.x, d0.w, d1.y)) + 2.0 * dot(nrm.xxy * nrm.yzz, vec3f(d0.y, d0.z, d1.x));
  let touch = end < 0.0 || (!solved && d < U.near && d * stiff + dot(nrm, b) < 0.0);
  if (touch) {
    if (solved && was > 0.0) { press = max(0.0, -U.K * end - dot(nrm, left.xyz)); } if (grip.w == 0.0) { grip = vec4f(x, 1.0); }
    var t = x - grip.xyz; t -= dot(t, nrm) * nrm; let l = length(t); if (l > U.give) { t *= U.give / l; } grip = vec4f(x - t, 1.0);
    var e = dx; if (!solved) { e += U.h * V[DV + i].xyz; } let u = t + e - dot(e, nrm) * nrm;
    kt = V[DV + i].w * press / max(U.give, length(u)); let s = U.K - kt; b -= U.K * d * nrm + kt * t;
    d0 += vec4f(kt + s * nrm.x * nrm.x, s * nrm.x * nrm.y, s * nrm.x * nrm.z, kt + s * nrm.y * nrm.y); d1 += vec2f(s * nrm.y * nrm.z, kt + s * nrm.z * nrm.z);
  } else { grip.w = 0.0; press = 0.0; }
  V[GRIP + i] = grip; V[B + i].w = select(0.0, 1.0, touch); V[DX + i].w = kt; V[R + i] = vec4f(b, press);
  V[M0 + i] = d0; V[M1 + i] = vec4f(d1, 0.0, 0.0);
}

/* Q for the cloth as it is folded: refold() of model.js. First what each fold adds, then every row with that in it; the rows
   sum to zero, which gives a point's own number */
@compute @workgroup_size(${GROUP}) fn folds(@builtin(global_invocation_id) id: vec3u) {
  let f = id.x; if (f >= at_folds) { return; } let first = V[X + I[at_foldPoint + 4u * f]].xyz; var b = vec3f(0.0);
  for (var k = 1u; k < 4u; k++) { b += F[at_foldWeight + 4u * f + k] * (V[X + I[at_foldPoint + 4u * f + k]].xyz - first); }
  G[at_foldMore + f] = F[at_foldK + f] * dot(b, b);
}
@compute @workgroup_size(${GROUP}) fn refold(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= U.n) { return; } var own = 0.0;
  for (var k = I[at_rowStart + i]; k < I[at_rowStart + i + 1u]; k++) {
    let q = I[at_rowPair + k]; var s = F[at_pair + q]; for (var e = I[at_shareStart + q]; e < I[at_shareStart + q + 1u]; e++) { s += F[at_shareOf + e] * G[at_foldMore + I[at_share + e]]; }
    G[at_rowV + k] = s; own -= s;
  }
  G[at_rowD + i] = own;
}

/* forces and stiffness at p: linear() and triangles() of cpu.js, gathered point by point */
@compute @workgroup_size(${GROUP}) fn assemble(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= U.n) { return; }
  let xi = V[X + i]; let vel = V[VEL + i]; let m = vel.w; let md = m * U.drag * U.ih * U.ih;
  if (xi.w == 0.0) { V[DX + i] = vec4f(0.0); V[R + i] = vec4f(0.0); V[Z + i] = vec4f(0.0); V[P + i] = vec4f(0.0); V[S + i] = vec4f(0.0); return; }
  var f = vec3f(0.0); let own = md + G[at_rowD + i]; var d0 = vec4f(own, 0.0, 0.0, own); var d1 = vec2f(0.0, own); var block: array<mat3x3f, ${MAX_ROUND}>;
  let e0 = I[at_edgeStart + i]; let ne = I[at_edgeStart + i + 1u] - e0; for (var k = 0u; k < ne; k++) { block[k] = mat3x3f(vec3f(0.0), vec3f(0.0), vec3f(0.0)); }
  for (var r = I[at_roundStart + i]; r < I[at_roundStart + i + 1u]; r++) {
    let q = I[at_round + 4u * r]; let k = I[at_round + 4u * r + 1u]; let o = 12u * q;
    let p0 = V[X + I[at_tri + 3u * q]].xyz; let e1 = V[X + I[at_tri + 3u * q + 1u]].xyz - p0; let e2 = V[X + I[at_tri + 3u * q + 2u]].xyz - p0;
    let a = F[o]; let b = F[o + 1u]; let c = F[o + 2u]; let d = F[o + 3u]; let u = a * e1 + b * e2; let v = c * e1 + d * e2; let lu = max(length(u), 1e-6); let lv = max(length(v), 1e-6);
    let su = (dot(u, u) - 1.0) / (lu + 1.0) - F[o + 7u]; let sv = (dot(v, v) - 1.0) / (lv + 1.0) - F[o + 8u];
    var ku = F[o + 4u]; var kv = F[o + 5u]; if (su < 0.0) { ku /= 1.0 - ku * su * F[o + 9u]; } if (sv < 0.0) { kv /= 1.0 - kv * sv * F[o + 10u]; }
    let Tu = ku * su / lu; let Tv = kv * sv / lv; let gu = max(Tu, 0.0); let gv = max(Tv, 0.0); let G = F[o + 6u]; let Sh = G * dot(u, v); let pu = Tu * u + Sh * v; let pv = Tv * v + Sh * u;
    let cu = (ku - gu) / (lu * lu); let cv = (kv - gv) / (lv * lv);
    let sa = vec3f(-a - b, a, b); let ta = vec3f(-c - d, c, d); let s = sa[k]; let t = ta[k]; f -= s * pu + t * pv;
    let w = s * v + t * u; let iso = s * s * gu + t * t * gv; let su2 = s * s * cu; let sv2 = t * t * cv;
    d0 += vec4f(iso + su2 * u.x * u.x + sv2 * v.x * v.x + G * w.x * w.x, su2 * u.x * u.y + sv2 * v.x * v.y + G * w.x * w.y, su2 * u.x * u.z + sv2 * v.x * v.z + G * w.x * w.z, iso + su2 * u.y * u.y + sv2 * v.y * v.y + G * w.y * w.y);
    d1 += vec2f(su2 * u.y * u.z + sv2 * v.y * v.z + G * w.y * w.z, iso + su2 * u.z * u.z + sv2 * v.z * v.z + G * w.z * w.z);
    for (var z = 0u; z < 2u; z++) {                                  // the two other corners
      let j = (k + 1u + z) % 3u; let S2 = sa[j]; let T2 = ta[j]; let g = s * S2 * gu + t * T2 * gv; let w2 = G * (S2 * v + T2 * u); let ua = s * S2 * cu * u; let va = t * T2 * cv * v; let at = I[at_round + 4u * r + 2u + z];
      block[at] += mat3x3f(ua * u.x + va * v.x + w * w2.x + vec3f(g, 0.0, 0.0), ua * u.y + va * v.y + w * w2.y + vec3f(0.0, g, 0.0), ua * u.z + va * v.z + w * w2.z + vec3f(0.0, 0.0, g));
    }
  }
  for (var k = 0u; k < ne; k++) { let e = 3u * (e0 + k); E[e] = vec4f(block[k][0], 0.0); E[e + 1u] = vec4f(block[k][1], 0.0); E[e + 2u] = vec4f(block[k][2], 0.0); }
  for (var k = I[at_rowStart + i]; k < I[at_rowStart + i + 1u]; k++) { f -= G[at_rowV + k] * (V[X + I[at_row + k]].xyz - xi.xyz); }
  V[A0 + i] = d0; V[A1 + i] = vec4f(d1, 0.0, md); V[DX + i] = vec4f(U.h * vel.xyz, 0.0); V[NRM + i] = bodyAt(xi.xyz);
  V[B + i] = vec4f(m * (vel.xyz * U.ih + U.gravity) + V[LOAD + i].xyz + f, V[B + i].w); contact(i, false);
}
@compute @workgroup_size(${GROUP}) fn again(@builtin(global_invocation_id) id: vec3u) { let i = id.x; if (i >= U.n || V[X + i].w == 0.0) { return; } contact(i, true); }

fn product(i: u32, seg: u32) -> vec3f {
  let z = V[seg + i].xyz; var y = V[A1 + i].w * z; let e0 = I[at_edgeStart + i]; let ne = I[at_edgeStart + i + 1u] - e0;
  for (var k = 0u; k < ne; k++) { let d = V[seg + I[at_edge + e0 + k]].xyz - z; let e = 3u * (e0 + k); y += E[e].xyz * d.x + E[e + 1u].xyz * d.y + E[e + 2u].xyz * d.z; }
  for (var k = I[at_rowStart + i]; k < I[at_rowStart + i + 1u]; k++) { y += G[at_rowV + k] * (V[seg + I[at_row + k]].xyz - z); }
  if (V[B + i].w > 0.0) { let kt = V[DX + i].w; let nrm = V[NRM + i].xyz; y += kt * z + (U.K - kt) * dot(nrm, z) * nrm; }
  return y;
}
@compute @workgroup_size(${GROUP}) fn multiplyDX(@builtin(global_invocation_id) id: vec3u) { let i = id.x; if (i >= U.n || V[X + i].w == 0.0) { return; } V[W + i] = vec4f(product(i, DX), 0.0); }
@compute @workgroup_size(${GROUP}) fn residual(@builtin(global_invocation_id) id: vec3u) { let i = id.x; if (i >= U.n || V[X + i].w == 0.0) { return; } V[R + i] = vec4f(V[R + i].xyz - V[W + i].xyz, V[R + i].w); V[P + i] = vec4f(0.0); V[S + i] = vec4f(0.0); }

/* the threads: Threads of cpu.js, one invocation to a line, end to end. A block is kept as its triangles and pivots (L D Lᵀ)
   rather than inverted: that much 32-bit numbers can do, with a thread ten thousand times as stiff as the cloth is across it */
fn answer(k: u32, r: vec3f) -> vec3f { let m = V[LL + 2u * k]; let d = V[LL + 2u * k + 1u].xyz; let b = r.y - m.x * r.x; let z = (r.z - m.y * r.x - m.z * b) * d.z; let y = b * d.y - m.z * z; return vec3f(r.x * d.x - m.x * y - m.y * z, y, z); }
@compute @workgroup_size(${LINES}) fn chain(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= at_lines) { return; } let top = I[at_lineStart + id.x];
  for (var k = top; k < I[at_lineStart + id.x + 1u]; k++) {
    let i = I[at_linePoint + k]; var d0 = V[M0 + i]; var d1 = V[M1 + i].xy;
    if (k > top) {
      let e = 3u * I[at_lineEdge + k]; let a = E[e].xyz; let b = E[e + 1u].xyz; let c = E[e + 2u].xyz; let q = answer(k - 1u, b); let r = answer(k - 1u, c);
      d0 -= vec4f(dot(a, answer(k - 1u, a)), dot(a, q), dot(a, r), dot(b, q)); d1 -= vec2f(dot(b, r), dot(c, r));
    }
    let l = d0.yz / d0.x; let t = d1.x - l.y * d0.y; let y = d0.w - l.x * d0.y; V[LL + 2u * k] = vec4f(l, t / y, 0.0); V[LL + 2u * k + 1u] = vec4f(1.0 / d0.x, 1.0 / y, 1.0 / (d1.y - l.y * d0.z - t * t / y), 0.0);
  }
}
@compute @workgroup_size(${LINES}) fn lines(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= at_lines) { return; } let top = I[at_lineStart + id.x]; let end = I[at_lineStart + id.x + 1u]; var x = vec3f(0.0);
  for (var k = top; k < end; k++) { var r = V[R + I[at_linePoint + k]].xyz; if (k > top) { let e = 3u * I[at_lineEdge + k]; r -= vec3f(dot(E[e].xyz, x), dot(E[e + 1u].xyz, x), dot(E[e + 2u].xyz, x)); } x = answer(k, r); V[LZ + k] = vec4f(x, 0.0); }
  for (var k = end - 1u; k > top; k--) { let e = 3u * I[at_lineEdge + k]; x = V[LZ + k - 1u].xyz - answer(k - 1u, E[e].xyz * x.x + E[e + 1u].xyz * x.y + E[e + 2u].xyz * x.z); V[LZ + k - 1u] = vec4f(x, 0.0); }
}

/* the patches: sum what is left over each, answer with their inverted matrix */
@compute @workgroup_size(8) fn gather(@builtin(global_invocation_id) id: vec3u) { let g = id.x; if (g >= U.patches) { return; } var s = vec3f(0.0); for (var k = I[at_memberStart + g]; k < I[at_memberStart + g + 1u]; k++) { s += V[R + I[at_member + k]].xyz; } V[CC + g] = vec4f(s, 0.0); }
@compute @workgroup_size(8) fn spread(@builtin(global_invocation_id) id: vec3u) {
  let g = id.x; if (g >= U.patches) { return; } let N = 3u * U.patches; var y = vec3f(0.0);
  for (var e = 0u; e < U.patches; e++) { let c = V[CC + e].xyz; let a = 3u * g * N + 3u * e; y += vec3f(dot(vec3f(C[a], C[a + 1u], C[a + 2u]), c), dot(vec3f(C[a + N], C[a + N + 1u], C[a + N + 2u]), c), dot(vec3f(C[a + 2u * N], C[a + 2u * N + 1u], C[a + 2u * N + 2u]), c)); }
  V[YY + g] = vec4f(y, 0.0);
}
@compute @workgroup_size(${GROUP}) fn precondition(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= U.n || V[X + i].w == 0.0) { return; } V[Z + i] = vec4f(V[LZ + I[at_place + 2u * i]].xyz + V[LZ + I[at_place + 2u * i + 1u]].xyz + V[YY + I[at_patch + i]].xyz, 0.0);
}
@compute @workgroup_size(${GROUP}) fn multiply(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) l: u32, @builtin(workgroup_id) w: vec3u) {
  let i = id.x; part[l] = vec2f(0.0); if (i < U.n && V[X + i].w > 0.0) { let y = product(i, Z); V[W + i] = vec4f(y, 0.0); let z = V[Z + i].xyz; part[l] = vec2f(dot(V[R + i].xyz, z), dot(y, z)); }
  workgroupBarrier(); if (l == 0u) { var s = vec2f(0.0); for (var k = 0u; k < ${GROUP}u; k++) { s += part[k]; } T[16u + 2u * w.x] = s.x; T[17u + 2u * w.x] = s.y; }
}
fn total() -> vec2f { var s = vec2f(0.0); for (var k = 0u; k < U.groups; k++) { s += vec2f(T[16u + 2u * k], T[17u + 2u * k]); } return s; }
/* T: r·z, step length, share of the last direction kept, r·z at the start. A solve that has nothing left to do stops: 0 steps. */
@compute @workgroup_size(1) fn open() { let s = total(); let go = s.x > 0.0 && s.y > 0.0; T[0] = select(0.0, s.x, go); T[1] = select(0.0, s.x / max(s.y, 1e-37), go); T[2] = 0.0; T[3] = s.x; }
@compute @workgroup_size(1) fn reduce() {
  let s = total(); let was = T[0]; T[0] = 0.0; let step = T[1]; T[1] = 0.0; T[2] = 0.0; if (!(was > 0.0) || !(step > 0.0) || !(s.x > 1e-12 * T[3])) { return; }
  let beta = s.x / was; let den = s.y - beta * s.x / step; if (!(den > 0.0)) { return; } T[0] = s.x; T[1] = s.x / den; T[2] = beta;
}
@compute @workgroup_size(${GROUP}) fn advance(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= U.n || V[X + i].w == 0.0) { return; } let p = V[Z + i].xyz + T[2] * V[P + i].xyz; let s = V[W + i].xyz + T[2] * V[S + i].xyz; V[P + i] = vec4f(p, 0.0); V[S + i] = vec4f(s, 0.0);
  V[DX + i] = vec4f(V[DX + i].xyz + T[1] * p, V[DX + i].w); V[R + i] = vec4f(V[R + i].xyz - T[1] * s, V[R + i].w);
}
@compute @workgroup_size(${GROUP}) fn finish(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= U.n || V[X + i].w == 0.0) { return; } var dx = V[DX + i].xyz; let nd = V[NRM + i]; let least = select(0.0, -U.deepest, V[B + i].w > 0.0); let end = nd.w + dot(nd.xyz, dx); if (end < least) { dx += (least - end) * nd.xyz; }
  let l = length(dx); if (l > ${FASTEST}.0 * U.h) { dx *= ${FASTEST}.0 * U.h / l; } let v = dx * U.ih; V[DV + i] = vec4f(v - V[VEL + i].xyz, V[DV + i].w); V[VEL + i] = vec4f(v, V[VEL + i].w); V[X + i] = vec4f(V[X + i].xyz + dx, 1.0);
}
`;
