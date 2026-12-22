// the finished warp fabric: one row's yarn, repeated: a needle further on it is the next yarn, and the row above it is the
// same turned over. node warp-cell.mjs length out.json
import fs from 'node:fs'; import { P, HC } from './rig.mjs'; import { World, Strand } from './solve.mjs'; import { evenN, lengthOf, guide, ZF } from './knit.mjs'; import { lap, SEGW } from './warp.mjs';
const [, , L = 21.5, out = 'cell.json'] = process.argv, ROWS = 7, MID = 3, D = -24, M = SEGW;
class Cell extends World {
  constructor() { super({ bed: 'F' }); this.shifts = [-3, -2, -1, 1, 2, 3]; }
  // row r of the strand from its middle row: up by rows, turned over every other time
  put(p, o, i, r, v) { const j = o + ((r * M) + i) * 3, k = r - MID, odd = k & 1; p[j] = odd ? P - v[0] : v[0]; p[j + 1] = v[1] + k * HC; p[j + 2] = v[2]; }
  sync() { const { X, off } = this, V = []; for (let i = 0; i <= M; i++) V.push([0, 1, 2].map(c => X[(MID * M + i) * 3 + c]));
    // (the row's last point is the next one's first)
    const a = V[0], b = V[M], e = [P - b[0], b[1] - HC, b[2]], m = a.map((v, c) => (v + e[c]) / 2); V[0] = m; V[M] = [P - m[0], m[1] + HC, m[2]];
    for (let r = 0; r < ROWS; r++) for (let i = 0; i <= M; i++) this.put(X, 0, i, r, V[i]);
    const n = (ROWS * M + 1) * 3; this.shifts.forEach((k, s) => { const o = off[s + 1] * 3; for (let j = 0; j < n; j += 3) { X[o + j] = X[j] + k * P; X[o + j + 1] = X[j + 1]; X[o + j + 2] = X[j + 2]; } }); }
  pins() { this.sync(); } yarnYarn() { const w = super.yarnYarn(0.5); this.sync(); return w; }
}
// (row MID is an even one, on needle 0 from the right)
let p = []; for (let r = 0; r < ROWS; r++) { const c = MID - r + 100 + (MID % 2 ? 0 : 0), q = lap(Math.abs(r - MID) % 2 ? 1 : 2, D + (r - MID) * HC), e = evenN(p.length ? [...p.slice(-3), ...q] : q, M); p.push(...(p.length ? e.slice(3) : e)); }
const y = new Strand('y', p), w = new Cell(), l0 = y.len() / ROWS, T0 = Date.now(); y.given = new Uint8Array(y.n); let r;
const N = +(process.env.N || 500); w.kL = +(process.env.KL || 0); for (let i = 0; i < N; i++) { const l = Math.max(+L, l0 - (l0 - L) * i / (N * 0.6)); y.rest.fill(l / M); w.strands = [y, ...w.shifts.map(k => new Strand('i' + k, Array.from(y.p, (v, j) => j % 3 ? v : v + k * P), { fixed: true }))]; r = w.relax(20); if (i % 100 === 99) console.log(i + 1, 'length', l.toFixed(2), (y.len() / ROWS).toFixed(2), 'touch', r.yy.toFixed(3), r.ys.toFixed(3), ((Date.now() - T0) / 1000).toFixed(0) + 's'); }
const y0 = guide(D, 0)[0] - D, q = Array.from(y.p.subarray(MID * M * 3, (MID * M + M + 1) * 3)); // as x, depth from the row's middle, distance behind the fabric's plane
fs.writeFileSync(out, JSON.stringify({ L: +L, q: q.map((v, i) => +(i % 3 === 1 ? v - y0 - D : i % 3 === 2 ? ZF - v : v).toFixed(4)) }));
const f = { X: 0, needles: [{ x: 0, bed: 'F', u: -60, th: 0.41 }, { x: 2 * P, bed: 'F', u: -60, th: 0.41 }], yarns: [-1, 0, 1, 2].map(k => ({ id: k ? 'n' + k : 'new', p: Array.from(y.p, (v, i) => +(i % 3 ? v : v + k * P).toFixed(3)) })) }; fs.writeFileSync(out + '.pic', JSON.stringify([f]));
