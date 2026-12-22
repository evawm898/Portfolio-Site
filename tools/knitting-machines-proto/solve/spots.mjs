// what the yarn touches in a solved or polished scene: node spots.mjs scene.json t0 t1 [bar]
import fs from 'node:fs'; import { World } from './solve.mjs'; import { P, GAP, S45, NEEDLE as N } from '../../../knitting-machines-yarn.js'; import { sdStem, sdHook, sdLatch, sdRivet, sdLeaf, sdBedF, sdBedB } from './shapes.mjs';
const [, , f, a, b, bar] = process.argv, J = JSON.parse(fs.readFileSync(f)), F = J.frames || J, w = new World({ bed: 'FB' }), B = +(bar || 0.45);
for (const g of F) { if (g.t < +a || g.t > +b) continue; w.needles = g.needles; const out = [];
  for (const y of g.yarns) for (let i = 0; i < y.n; i++) { const p = y.p.slice(i * 3, i * 3 + 3), d = w.steel(...p); if (d >= B) continue; let who = Math.min(sdBedF(p[1], p[2]), sdBedB(p[1], p[2])) < d + 1e-6 ? 'bed' : '?';
    for (const q of w.near(p[0])) { const s = q.bed === 'F' ? 1 : -1, z = q.bed === 'F' ? p[2] : -GAP - p[2], u = (p[1] - z) * S45 - q.u, n = (p[1] + z) * S45, x = p[0] - q.x; for (const [k, v] of [['stem', sdStem(x, u, n)], ['hook', u > -5 ? sdHook(x, u, n) : 9], ['latch', sdLatch(x, u, n, q.th)], ['rivet', sdRivet(x, u, n)], ['leaf', q.leaf > 0.01 ? sdLeaf(x * s, u, n, q.leaf) : 9]]) if (v < d + 1e-6) who = `${q.id} ${k} x ${x.toFixed(2)} a ${u.toFixed(1)} b ${n.toFixed(1)} (u ${q.u.toFixed(1)} th ${q.th.toFixed(2)})`; }
    out.push([+d.toFixed(3), y.id + '#' + i, who]); }
  if (out.length) console.log(g.t, out.sort((p, q) => p[0] - q[0]).slice(0, 3).map(q => q.join(' ')).join(' | ')); }
