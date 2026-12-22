// the plain knitting pass, solved on a wide row and recorded at every twentieth of a needle pitch
import fs from 'node:fs'; import { Knit, CAM } from './knit.mjs'; import { P } from './rig.mjs'; import { meanWave } from './wave.mjs'; import { SEG } from './knit.mjs';
const n = +(process.env.N || 8), k = new Knit({ n, iters: +(process.env.IT || 20) }); for (let i = 0; i < 80; i++) k.w.relax(30); k.learn();
const F = [], t0 = Date.now(), W = 4;
const PASSES = +(process.env.PASSES || 4); let F1 = [];
for (let p = 0; p < PASSES; p++) { F1 = [];
  k.begin(); let c = 0, wy = 0, ws = 0;
  while (k.X < (n - 1 + 5.6) * P) { const r = k.stepOnce(k.step); if (k.X > 2 * P && k.X < 7 * P) { wy = Math.max(wy, r.yy); ws = Math.max(ws, r.ys); } c++; const xi = k.xi(W);
    if (p >= 1 && c % 5 === 0) { const f = { xi, ...k.snap() }; F1.push(f); if (p === PASSES - 1 && xi > -4.7 && xi < 5.5) F.push(f); } }
  if (p >= 1) { const w = meanWave(F1, [2, 3, 4, 5].filter(q => q < n - 2), SEG, -3.6, 5.2, 0.05); console.log('  spread between needles', w.spread.map(v => v.toFixed(3)).join(' ')); k.wave = w; }
  k.end(); const s = k.courses[0]; console.log('pass', p + 1, ((Date.now() - t0) / 1000).toFixed(0) + 's', 'by needle', s.ports.slice(1).map((b, i) => s.len(s.ports[i], b).toFixed(2)).join(' '), 'worst', wy.toFixed(3), ws.toFixed(3), 'extra sweeps', k.w.extra);
}
fs.writeFileSync('row.json', JSON.stringify({ places: k.places.map(q => ({ p: Array.from(q.p), ports: q.ports })), F }));
console.log(F.length, 'frames');
