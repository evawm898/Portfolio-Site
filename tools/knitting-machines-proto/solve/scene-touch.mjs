// touches to a polished film, each over a short stretch of time, before it is packed (see scenes/bindoff.sh for the ones the bind-off needs):
//   node scene-touch.mjs in.json out.json time "t0:t1:sigma;..."      the yarn averaged over time (a loop that slips too fast while the machine stands still)
//   node scene-touch.mjs in.json out.json ahead "t0:tp:t1:by"         the yarn runs up to 'by' ahead of time, most at tp (it then comes to rest sooner)
//   node scene-touch.mjs in.json out.json wider "t0:ta:tb:t1:node:reach:k"  a small slack curl made k times larger about its own middle
// (tried and left out, each made the curl tighter: smoothing it along the yarn, flattening it onto the line between its ends, drawing it out into a cubic)
import { read, write } from './scene.mjs';
const [, , src, dst, what, spec] = process.argv, { meta, frames: F } = read(src), ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
if (what === 'time') { const out = F.map(f => f.yarns.map(y => Array.from(y.p)));
  for (const [t0, t1, sg] of spec.split(';').map(s => s.split(':').map(Number))) for (let k = 0; k < F.length; k++) { const t = F[k].t; if (t < t0 || t > t1) continue; const m = Math.min(1, ease((t - t0) / (2 * sg)), ease((t1 - t) / (2 * sg)));
    F[k].yarns.forEach((y, j) => { const acc = new Float64Array(y.p.length); let ws = 0; const add = q => { const z = F[q].yarns[j]; if (!z || z.id !== y.id || z.p.length !== y.p.length) return false; const w = Math.exp(-((F[q].t - t) ** 2) / (2 * sg * sg)); ws += w; for (let i = 0; i < acc.length; i++) acc[i] += w * z.p[i]; return true; };
      for (let q = k; q >= 0 && F[q].t > t - 3 * sg; q--) if (!add(q)) break; for (let q = k + 1; q < F.length && F[q].t < t + 3 * sg; q++) if (!add(q)) break;
      for (let i = 0; i < acc.length; i++) out[k][j][i] = +(y.p[i] * (1 - m) + m * acc[i] / ws).toFixed(3); }); }
  F.forEach((f, k) => f.yarns.forEach((y, j) => { y.p = out[k][j]; })); }
else if (what === 'ahead') { const [t0, tp, t1, by] = spec.split(':').map(Number), was = F.map(f => f.yarns.map(y => Array.from(y.p)));
  F.forEach((f, k) => { if (f.t <= t0 || f.t >= t1) return; const d = by * (f.t < tp ? ease((f.t - t0) / (tp - t0)) : ease((t1 - f.t) / (t1 - tp))), T = f.t + d; let q = k; while (q < F.length - 2 && F[q + 1].t <= T) q++; const g = (T - F[q].t) / (F[q + 1].t - F[q].t);
    f.yarns.forEach((y, j) => { const a = was[q][j], b = was[q + 1][j]; if (!a || !b || a.length !== y.p.length || b.length !== y.p.length) return; y.p = Array.from(y.p, (_, i) => +(a[i] + (b[i] - a[i]) * g).toFixed(3)); }); }); }
else if (what === 'wider') { const [t0, ta, tb, t1, j, R, k] = spec.split(':').map(Number);
  for (const f of F) { if (f.t <= t0 || f.t >= t1) continue; const m = (k - 1) * (f.t < ta ? ease((f.t - t0) / (ta - t0)) : f.t > tb ? ease((t1 - f.t) / (t1 - tb)) : 1); for (const y of f.yarns) { const p = Array.from(y.p), c = [0, 0, 0]; for (let i = j - R; i <= j + R; i++) for (let e = 0; e < 3; e++) c[e] += p[3 * i + e] / (2 * R + 1);
    for (let i = j - R + 1; i < j + R; i++) { const w = 1 + m * ease(1 - Math.abs(i - j) / R); for (let e = 0; e < 3; e++) p[3 * i + e] = +(c[e] + (p[3 * i + e] - c[e]) * w).toFixed(3); } y.p = p; } } }
else throw new Error('time, ahead or wider');
write(dst, meta, F);
