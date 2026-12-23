// the edge scene polished as one repeating motion, then cut into the page's tracks
import fs from 'node:fs'; import { P, EYE } from './rig.mjs'; import { Film } from './film.mjs'; import { evenN } from './knit.mjs'; import { track, curve } from './pack.mjs'; import { measure } from './measure.mjs'; import { smooth, readClip } from '../../../knitting-machines-yarn.js'; import { Plain, Row } from './window.mjs';
const [, , src, dst, sweeps, tol] = process.argv, F = JSON.parse(fs.readFileSync(src)), num = id => +id.slice(1);
for (const f of F) f.yarns.forEach(y => { y.p = Float64Array.from(y.p); });
const film = new Film(F, { loop: { next: id => 'h' + (num(id) - 2), prev: id => 'h' + (num(id) + 2) }, dYY: +(process.env.DYY || 0.9), dYS: +(process.env.DYS || 0.54), rho: +(process.env.RHO || 1.05), slack: +(process.env.SLACK || 6), kB: +(process.env.KB || 0.15) });
// the first few points past the neighbour's loop leave it the way they do in plain knitting
{
  const row = new Row({ plain: new Plain(readClip(JSON.parse(fs.readFileSync('clip-knit.json')))), n: 2, passes: [{ dir: 1 }, { dir: -1 }] }), K = +(process.env.KP || 0.3), D = 3.4, list = F.map(() => []);
  F.forEach((f, i) => f.yarns.forEach((y, s) => {
    if (num(y.id) === -5) return; const st = film.w[i].strands[s], ends = y.marks.filter(m => m.k === 1).map(m => m.c > num(y.id) ? [m.c, m.b, -1] : [m.c, m.a, 1]); if (!y.marks.some(m => m.k === 1 && m.c === num(y.id)) && y.lock < y.n - 3) ends.push([num(y.id), y.lock, 1]);
    for (const [c, a, d] of ends) { const q = row.at(c, 1, f.t); if (!q) continue; const o = [0, 1, 2].map(k => y.p[a * 3 + k] - q[k]); let l = 0, j = 0, acc = 0; const sg = k => Math.hypot(q[k * 3 + 3] - q[k * 3], q[k * 3 + 4] - q[k * 3 + 1], q[k * 3 + 5] - q[k * 3 + 2]); for (let h = 1; h < 12; h++) { const n = a + d * h; if (n < 0 || n >= y.n) break; l += st.seg(d > 0 ? n - 1 : n); if (l > D) break; while (j < q.length / 3 - 2 && acc + sg(j) < l) acc += sg(j++); const t = (l - acc) / (sg(j) || 1), u = 1 - l / D; list[i].push([s, n, K * u * u, ...[0, 1, 2].map(k => o[k] + q[j * 3 + k] + (q[j * 3 + 3 + k] - q[j * 3 + k]) * t)]); } }
  }));
  film.pull = w => { const i = film.w.indexOf(w), X = w.X; for (const [s, n, k, x, y, z] of list[i]) { const o = w.off[s] + n; if (!w.W[o]) continue; X[o * 3] += (x - X[o * 3]) * k; X[o * 3 + 1] += (y - X[o * 3 + 1]) * k; X[o * 3 + 2] += (z - X[o * 3 + 2]) * k; } };
}
film.own = n => Math.abs(n.x - P) < 0.01;
film.run(+(sweeps || 100), console.log); const G = film.out(), E = 1, TOL = +(tol || 0.02);
// measured as solved: the middle of the picture is the edge needle
measure(G.map(f => ({ t: f.t, needles: f.needles, yarns: f.yarns.map(y => { const q = []; for (let i = 0; i < y.n; i++) q.push([y.p[i * 3], y.p[i * 3 + 1], y.p[i * 3 + 2]]); return { id: y.id, q }; }) })), { x0: 0.62 * P }).print().list.forEach(q => console.log('   ', q[0], q[1].toFixed(3), 't', q[2].toFixed(2), q[3], q[4]));
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(G.map(f => ({ ...f, yarns: f.yarns.map(y => ({ ...y, p: Array.from(y.p, v => +v.toFixed(3)) })) }))));
const cross = (y, from, x) => { for (let i = from; i < y.n - 1; i++) { const a = y.p[i * 3] - x, b = y.p[i * 3 + 3] - x; if (a * b <= 0 && a !== b) return i + a / (a - b); } return null; };
const cut = (y, a, b, M) => { const q = []; const at = u => { const i = Math.min(y.n - 2, Math.floor(u)), f = u - i; return [0, 1, 2].map(c => y.p[i * 3 + c] + (y.p[i * 3 + 3 + c] - y.p[i * 3 + c]) * f); }; q.push(...at(a)); for (let i = Math.floor(a) + 1; i < b; i++) q.push(y.p[i * 3], y.p[i * 3 + 1], y.p[i * 3 + 2]); q.push(...at(b)); const s = []; for (let i = 0; i < q.length; i += 3) s.push([q[i], q[i + 1], q[i + 2]]); return Float64Array.from(evenN(s.length > 2 ? smooth(s, 0.2).flat() : q, M - 1), (v, i) => i % 3 ? v : v - E * P); };
const MA = +(process.env.MA || 24), MB = +(process.env.MB || 28), MT = 10, out = {}, put = (name, xi, q) => (out[name] ||= { s: [], f: [] }, out[name].s.push(+xi.toFixed(4)), out[name].f.push(q));
const th = { A: { s: [], v: [] }, B: { s: [], v: [] } };
for (const f of G) {
  const pass = f.pass.d > 0 ? 'A' : 'B', xi = f.pass.d * (f.pass.X - E), cur = 'h' + (pass === 'A' ? f.pass.p + 1 : f.pass.p); th[pass].s.push(+xi.toFixed(4)); th[pass].v.push(f.needles[1].th);
  for (const y of f.yarns) {
    const c = num(y.id); if (c === -5) continue; const h = (num(cur) - c) / 2, a = y.marks.find(m => m.k === 1 && m.c === c), b = y.marks.find(m => m.k === 1 && m.c === c + 1);
    if (h === 0 && pass === 'A') {        // arriving: from the neighbour's loop to the edge needle, and on to the eyelet
      if (xi < -0.3805) continue; const s = 43, lockAt = a ? a.b : xi < 0.5 ? y.n - 1 : cross(y, y.lock, (E + 0.5) * P) ?? y.n - 1; put('A0', xi, cut(y, s, lockAt, MA)); put('At', xi, lockAt >= y.n - 1.001 ? new Float64Array(MT * 3).map((_, i) => y.p[(y.n - 1) * 3 + i % 3] - (i % 3 ? 0 : E * P)) : cut(y, lockAt, y.n - 1, MT)); continue;
    }
    put(pass + h + 'a', xi, cut(y, a.a, a.b, MA));
    if (b) put(pass + h + 'b', xi, cut(y, b.a, b.b, MB)); else if (pass === 'B') { const e = xi < 0.5 ? y.n - 1 : cross(y, y.lock + 12, (E - 0.5) * P) ?? y.n - 1; put('B0b', xi, cut(y, a.b, e, MB)); }
  }
}
const t = {}; for (const k in out) t[k] = { M: out[k].f[0].length / 3, ...track(out[k].s, out[k].f, TOL) };
const clip = { t, th: { A: curve(th.A.s, th.A.v, 0.004), B: curve(th.B.s, th.B.v, 0.004) } }; fs.writeFileSync(dst, JSON.stringify(clip)); console.log(Object.entries(t).map(([k, q]) => `${k} ${q.k.length} [${q.k[0]}..${q.k[q.k.length - 1]}]`).join(', '), '|', fs.statSync(dst).size, 'bytes');
