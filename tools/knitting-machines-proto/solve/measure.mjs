// what a drawn moment is held to: the yarn clear of the steel and of itself, and no bend too tight. The same bars as
// check-geometry.mjs (centre to steel 0.45, centre to centre 0.80, radius 0.40), read on the drawn points.
import { R, N } from './rig.mjs'; import { World } from './solve.mjs'; import { onBed } from '../../../knitting-machines-yarn.js';
const segd = (a, b, c, d) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2], wx = a[0] - c[0], wy = a[1] - c[1], wz = a[2] - c[2];
  const A = ux * ux + uy * uy + uz * uz, B = ux * vx + uy * vy + uz * vz, C = vx * vx + vy * vy + vz * vz, D = ux * wx + uy * wy + uz * wz, E = vx * wx + vy * wy + vz * wz, den = A * C - B * B;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (B * E - C * D) / den)) : 0, t = (B * s + E) / C; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -D / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - D) / A)); }
  return Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t);
};
export function measure(F, { x0 = -1e9, x1 = 1e9, bed = 'FB', bars = { yy: 0.8, ys: 0.45, bend: 0.4, latch: -1.5 } } = {}) {
  const w = new World({ bed }), inn = p => p[0] > x0 && p[0] < x1, low = { yy: [9], ys: [9], bend: [9], latch: [99] }, bad = { yy: 0, ys: 0, bend: 0, latch: 0 }, list = [], T0 = Date.now(), where = p => p.map(v => +v.toFixed(2)).join();
  for (const { t, needles, yarns, solids } of F) {
    w.needles = needles; w.eyelets = solids || []; if (t === F[0].t) for (const q of needles) if (!(w.steel(...onBed(q.bed, q.x, q.u - 11, (q.n || 0) - 0.6)) < 0)) throw new Error('needle ' + q.id + ' is not steel to this measurement'); const f = { yy: [9], ys: [9], bend: [9], latch: [99] }, segs = [], G = new Map();
    yarns.forEach((c, ci) => { let l = 0; for (let i = 0; i < c.q.length - 1; i++) { const a = c.q[i], b = c.q[i + 1]; segs.push([ci, l, a, b]); l += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); } });
    segs.forEach((s, i) => { const k = Math.floor(s[2][0] / 1.4) * 73856093 ^ Math.floor(s[2][1] / 1.4) * 19349663 ^ Math.floor(s[2][2] / 1.4) * 83492791; const g = G.get(k); if (g) g.push(i); else G.set(k, [i]); });
    for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (!inn(s[2])) continue; const a = Math.floor(s[2][0] / 1.4), b = Math.floor(s[2][1] / 1.4), c = Math.floor(s[2][2] / 1.4);
      for (let da = -1; da < 2; da++) for (let db = -1; db < 2; db++) for (let dc = -1; dc < 2; dc++) for (const j of G.get((a + da) * 73856093 ^ (b + db) * 19349663 ^ (c + dc) * 83492791) || []) { const q = segs[j]; if (j <= i && inn(q[2])) continue; if (s[0] === q[0] && Math.abs(s[1] - q[1]) < 3.5 * R + 0.45) continue;
        // two yarns joined end to end are one yarn there
        if (s[0] !== q[0] && yarns[s[0]].ends?.includes(yarns[q[0]].id) && near(yarns, s, q)) continue;
        const e = segd(s[2], s[3], q[2], q[3]); if (e < f.yy[0]) f.yy = [e, t, yarns[s[0]].id + '/' + yarns[q[0]].id, where(s[2])]; } }
    for (const c of yarns) for (let i = 0; i < c.q.length; i++) { const p = c.q[i]; if (!inn(p)) continue; const e = w.steel(p[0], p[1], p[2]); if (e < f.ys[0]) f.ys = [e, t, c.id, where(p)];
      if (i && i < c.q.length - 1) { const a = c.q[i - 1], b = c.q[i + 1], ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2], vx = b[0] - p[0], vy = b[1] - p[1], vz = b[2] - p[2], lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz), cs = (ux * vx + uy * vy + uz * vz) / lu / lv, r = (lu + lv) / 2 / (2 * Math.tan(Math.acos(Math.max(-1, Math.min(1, cs))) / 2) || 1e-9); if (r < f.bend[0]) f.bend = [r, t, c.id, where(p)]; } }
    // a latch swings between shut (on the hook's point) and open (back along the stem), and no further
    for (const q of needles) if (q.th != null) { const e = Math.min(q.th - N.SHUT, N.OPEN - q.th) * 57.3; if (e < f.latch[0]) f.latch = [e, t, q.id || 'needle at ' + q.x.toFixed(1), (q.th * 57.3).toFixed(1) + ' deg']; }
    for (const k in low) { if (f[k][0] < low[k][0]) low[k] = f[k]; if (f[k][0] < bars[k]) { bad[k]++; list.push([k, ...f[k]]); } }
  }
  return { low, bad, list, frames: F.length, print() { console.log(F.length, 'moments', ((Date.now() - T0) / 1000).toFixed(0) + 's', Object.keys(low).map(k => `| ${k} min ${low[k][0].toFixed(3)} at t ${(+low[k][1]).toFixed(2)} ${low[k][2]} ${low[k][3]}, under ${bars[k]}: ${bad[k]}`).join(' ')); return this; } };
}
function near(yarns, s, q) { const a = yarns[s[0]].q, b = yarns[q[0]].q, d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); for (const e of [a[0], a[a.length - 1]]) for (const g of [b[0], b[b.length - 1]]) if (d(e, g) < 0.05 && d(s[2], e) + d(q[2], g) < 3.5 * R + 0.9) return true; return false; }
