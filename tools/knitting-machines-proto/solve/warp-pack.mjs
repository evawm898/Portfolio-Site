// the filmed row of warp knitting -> the page's clip, and a check of what the page will draw from it
// node warp-pack.mjs film.json out.json [tol]
import fs from 'node:fs'; import { gzipSync } from 'node:zlib'; import { P, N, S45, R } from './rig.mjs'; import { evenN, crossings } from './knit.mjs'; import { track, curve } from './pack.mjs'; import { World, Strand } from './solve.mjs'; import { Band, rings } from './warp.mjs';
import { readScene, SCENE_QUANTUM as Q, smooth } from '../../../knitting-machines-yarn.js'; import { WarpKnit } from '../../../knitting-machines-warp.js';
const [, , src, dst, tol = 0.02] = process.argv, F = JSON.parse(fs.readFileSync(src)), M = 48, MF = 64, ML = 28, S = F.map(f => f.t);
const cut = (f, a, b, m) => Float64Array.from(evenN(f.p.slice(a * 3, (b + 1) * 3), m - 1)), done = F.findIndex(f => f.marks.length === 8), of = (a, b, g, m) => { const l = F.slice(a, b); return { ...track(l.map(f => f.t), l.map(g), +tol, Q), M: m }; };
const clip = { t: { rest: { ...track([0], [cut(F[0], F[0].marks[2], F[0].marks[3], M)], +tol, Q), M } }, th: curve(S, F.map(f => f.th), 0.006) };
for (const c of [3, 2, 1]) clip.t['r' + c] = of(0, F.length, f => cut(f, f.marks[6 - c], f.marks[7 - c], M), M);
clip.t.f0 = of(0, done + 1, f => cut(f, f.marks[6], f.n - 1, MF), MF); clip.t.r0 = of(done, F.length, f => cut(f, f.marks[6], f.marks[7], M), M); clip.t.f1 = of(done, F.length, f => cut(f, f.marks[7], f.n - 1, ML), ML);
// when things happen: read off the yarn. The old loop, on needle 1, and the new one, on needle 0, where they cross the needle
const loop = (f, a, b, x) => crossings({ p: f.p.slice(a * 3, (b + 1) * 3), n: b - a + 1 }, x, f.u), first = (g, from = 0) => { const i = F.findIndex((f, k) => k >= from && g(f)); return i < 0 ? null : +F[i].t.toFixed(3); };
const old = f => loop(f, f.marks[5], f.marks[6], P).filter(c => c.b > 0 && c.a > -24).sort((a, b) => b.b - a.b)[0], top = F.findIndex(f => f.u > 15), fresh = f => loop(f, f.marks[6], f.n - 1, 0).filter(c => c.b > -0.2 && Math.abs(c.a) < N.RO + 1).sort((a, b) => b.b - a.b)[0];
clip.stage = { leave: first(f => { const c = old(f); return c && c.a < -1.3; }), behind: first(f => { const c = old(f); return c && c.a < N.PIV.a - N.L - 0.4; }), laid: first(f => { const c = fresh(f); return c && Math.hypot(c.a, c.b - N.HB) < N.RI; }, top), back: first(f => { const c = old(f); return c && c.a > N.PIV.a - N.L - 0.4; }, top), shut: first(f => f.th < N.SHUT + 0.12, F.findIndex((f, k) => k > top && f.th < 2)), off: first(f => { const c = old(f); return !c || c.a > N.RO; }, top) };
fs.writeFileSync(dst, JSON.stringify(clip)); const z = fs.readFileSync(dst); console.log(Object.entries(clip.t).map(([k, q]) => `${k}: ${q.k.length}`).join(', '), '|', z.length, 'bytes,', gzipSync(z).length, 'gzipped | stages', JSON.stringify(clip.stage));
// as drawn: yarn 0 and its neighbours, at moments between the ones that were kept
const K = Object.assign(new WarpKnit({ n: 3, courses: 6 }), { warp: readScene(JSON.parse(z)) }), low = { yy: [9], ys: [9], bend: [9] }, prev = {}; let jump = [0], last = null;
for (let i = 0; i <= 900; i++) {
  const s = Math.min(0.9999, i / 900 + 0.0003), m = K.when(s), o = K.one(m), cutAt = o.pts.length - 14, q = smooth(o.pts.slice(0, cutAt), 0.42), w = new World({ dYY: 1.1, dYS: 0.8 }), flat = q.flat();
  w.strands = [new Strand('y', flat), ...[-2, -1, 1, 2].map(k => new Strand('n' + k, flat.map((v, j) => j % 3 ? v : v + k * P), { fixed: true }))]; w.needles = [-1, 0, 1, 2].map(k => ({ x: k * P, bed: 'F', u: m.u, n: 0, th: K.needles(m)[0].th })); w.eyelets = rings(s); w.gather(); w.pairs(0.4); w.steelList(0.5); w.W.fill(0);
  const yy = 1.1 - w.yarnYarn(), ys = 0.8 - w.yarnSteel(); if (yy < low.yy[0]) low.yy = [yy, s]; if (ys < low.ys[0]) low.ys = [ys, s];
  for (let k = 1; k < q.length - 1; k++) { const a = q[k - 1], b = q[k], c = q[k + 1], u = b.map((v, h) => v - a[h]), v = c.map((e, h) => e - b[h]), lu = Math.hypot(...u), lv = Math.hypot(...v), cs = Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (lu * lv))), r = (lu + lv) / 2 / Math.max(1e-6, Math.acos(cs)); if (r < low.bend[0]) low.bend = [r, s, k]; }
}
console.log('as drawn: yarn to yarn', low.yy.map(v => v.toFixed(3)).join(' at '), '| to steel', low.ys.map(v => v.toFixed(3)).join(' at '), '| bend', low.bend.map(v => (+v).toFixed(3)).join(' at '));
