// one row of warp knitting as a film: every moment held clear, and the motion between them smooth
// node warp-film.mjs out.json [sweeps]
import fs from 'node:fs'; import { P, HC } from './rig.mjs'; import { Film } from './film.mjs'; import { Warp, Band, rings, exitAt, picture, SEGW } from './warp.mjs';
const [, , out = 'warp-f.json', sweeps = 160] = process.argv, W = new Warp(), T0 = Date.now(), y = W.y, sec = () => ((Date.now() - T0) / 1000).toFixed(0) + 's';
{ const e = exitAt(0); y.pin.set(y.n - 1, e); y.setRest(); for (let i = y.lock; i < y.n - 1; i++) y.rest[i] = -1; for (let i = 0; i < 80; i++) { y.respace(); W.w.set(y); W.w.relax(30); } W.places(); }
for (let r = 0; r < 8; r++) { while (W.s < 1) W.move(W.next()); W.turn(); } console.log('eight rows', sec());
// the ninth, moment by moment
const take = () => { const n = y.n, p = Float64Array.from(y.p.subarray(0, n * 3)), given = new Uint8Array(n); for (let i = 0; i <= W.marks[3]; i++) given[i] = 1; return { t: W.s, needles: W.needles.map(q => ({ ...q })), solids: rings(W.s), marks: W.marks.slice(), yarns: [{ id: 'y', p, n, lock: y.lock, rest: Float64Array.from(y.rest), given: Array.from(given), eye: exitAt(W.s) }] }; };
const F = [take()]; let i = 0; while (W.s < 1) { W.move(W.next()); if (++i % 2 === 0 || W.s >= 1) F.push(take()); }
// the end is the beginning, turned over and one row up: made exactly so
{ const a = F[0], b = F[F.length - 1], q = a.yarns[0], z = b.yarns[0]; let d = 0; for (let k = 0; k <= q.lock; k++) { const A = k * 3, B = (k + SEGW) * 3; if (k + SEGW > z.lock) break; const v = [P - q.p[A], q.p[A + 1], q.p[A + 2]]; for (let c = 0; c < 3; c++) { d = Math.max(d, Math.abs(z.p[B + c] - v[c])); z.p[B + c] = v[c]; } } console.log(F.length, 'moments; the end misses the beginning by', d.toFixed(3), sec()); }
const film = new Film(F, { from: 1, to: F.length - 1, dYY: +(process.env.DYY || 0.89), dYS: +(process.env.DYS || 0.54), make: (f, o) => { const w = new Band(o); return w; } });
film.own = () => true; film.run(+sweeps, console.log); console.log('still touching at', film.bad.map(t => t.toFixed(3)).join(' ') || 'no moment', sec());
const O = film.out(); fs.writeFileSync(out, JSON.stringify(O.map(f => ({ t: f.t, marks: f.marks, u: f.needles[0].u, th: f.needles[0].th, lock: f.yarns[0].lock, n: f.yarns[0].n, p: Array.from(f.yarns[0].p, v => +v.toFixed(4)) }))));
