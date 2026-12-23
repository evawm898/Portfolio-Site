// how alike the needles are: each needle's strands against the others' at the same stage
import fs from 'node:fs'; import { P } from './rig.mjs';
export const M = 24;
export const evenly = (p, a, b, M, xk, end = null) => { // nodes a..b of a flat array, M points evenly along; end: cut where x passes this plane
  const q = []; for (let i = a; i <= b; i++) { const v = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]; if (end != null && i > a && v[0] > end) { const u = q[q.length - 1], f = (end - u[0]) / (v[0] - u[0]); q.push(u.map((x, k) => x + (v[k] - x) * f)); break; } q.push(v); }
  const s = [0]; for (let i = 1; i < q.length; i++) s.push(s[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2])); const L = s[s.length - 1], o = new Float64Array(M * 3); let j = 0;
  for (let k = 0; k < M; k++) { const t = L * k / (M - 1); while (j < q.length - 2 && s[j + 1] < t) j++; const u = q[j], v = q[Math.min(j + 1, q.length - 1)], f = Math.min(1, Math.max(0, (t - s[j]) / ((s[j + 1] ?? L) - s[j] || 1))); for (let c = 0; c < 3; c++) o[k * 3 + c] = u[c] + (v[c] - u[c]) * f - (c ? 0 : xk); } return { o, L }; };
// needle k's piece of strand id (0 new, 1.. older) in a frame, or null
export function pieceOf(f, id, k, M) {
  const y = f.yarns, i = y[0].id === 'new' ? id : id - 1; if (i < 0) return null; const s = y[i], p = s.p, n = p.length / 3, xk = k * P;
  if (s.id === 'new') { // locked loops by their own ends; the loops still being fed, by the plane between needles
    const po = s.ports || [0], a = po[k]; let i0 = a; if (i0 == null) { i0 = -1; for (let q = s.lock || 0; q < n - 1; q++) if (p[q * 3] <= xk - P / 2 && p[q * 3 + 3] > xk - P / 2) { i0 = q; break; } if (i0 < 0) return null; }
    if (po[k + 1] != null) return evenly(p, a, po[k + 1], M, xk);
    if (a == null) { const e = [0, 1, 2].map(c => p[i0 * 3 + c] + (p[i0 * 3 + 3 + c] - p[i0 * 3 + c]) * (xk - P / 2 - p[i0 * 3]) / (p[i0 * 3 + 3] - p[i0 * 3])), q = [...e, ...p.slice(i0 * 3 + 3)]; return evenly(q, 0, q.length / 3 - 1, M, xk, xk + P / 2); }
    return evenly(p, a, n - 1, M, xk, xk + P / 2);
  }
  return s.ports ? evenly(p, s.ports[k], s.ports[k + 1], M, xk) : null;
}
export function waves(F, ks, M, X0, X1, DX) { // [k][strand][j]
  const N = Math.round((X1 - X0) / DX) + 1, out = {};
  for (const k of ks) { const w = out[k] = { L: [], S: [[], [], [], []], th: [], u: [] }; for (let j = 0; j < N; j++) { const X = (X0 + j * DX + k) * P; let i = 0; while (i < F.length - 2 && F[i + 1].X < X) i++; const t = Math.min(1, Math.max(0, (X - F[i].X) / (F[i + 1].X - F[i].X))); for (let id = 0; id < 4; id++) { const A = pieceOf(F[i], id, k, M), B = pieceOf(F[i + 1], id, k, M); w.S[id].push(A && B ? A.o.map((v, q) => v + (B.o[q] - v) * t) : null); if (id === 0) w.L.push(A ? A.L : 0); } w.th.push(F[i].needles[k].th + (F[i + 1].needles[k].th - F[i].needles[k].th) * t); } }
  return out;
}
if (process.argv[1].endsWith('wave.mjs')) {
  const { F } = JSON.parse(fs.readFileSync(process.argv[2] || 'row.json')), ks = [3, 4, 5], X0 = -3.6, X1 = 4.4, DX = 0.1, W = waves(F, ks, M, X0, X1, DX), N = W[4].th.length;
  for (let j = 0; j < N; j += 4) { const r = [0, 1, 2, 3].map(id => { let m = 0; const a = W[3].S[id][j], b = W[4].S[id][j], c = W[5].S[id][j]; if (!a || !b || !c) return '  – '; for (let i = 0; i < M; i++) for (const [u, v] of [[a, b], [b, c]]) m = Math.max(m, Math.hypot(u[i * 3] - v[i * 3], u[i * 3 + 1] - v[i * 3 + 1], u[i * 3 + 2] - v[i * 3 + 2])); return m.toFixed(2); }); console.log((X0 + j * DX).toFixed(1).padStart(5), r.join('  '), '  L', ks.map(k => W[k].L[j].toFixed(2)).join(' '), ' th', ks.map(k => W[k].th[j].toFixed(2)).join(' ')); }
}

// the mean motion of several needles, on a grid; strands as solved (every node)
export function meanWave(F, ks, SEG, X0, X1, DX) {
  const N = Math.round((X1 - X0) / DX) + 1, m = (SEG + 1) * 3, S = [[], [], [], []], th = [], spread = [0, 0, 0, 0];
  const raw = (f, id, k) => { const y = f.yarns, i = y[0].id === 'new' ? id : id - 1; if (i < 0) return null; const s = y[i], a = s.ports?.[k], b = s.ports?.[k + 1]; if (a == null || b == null) return null; const q = s.p.slice(a * 3, (b + 1) * 3); for (let j = 0; j < q.length; j += 3) q[j] -= k * P; return q.length === m ? q : null; };
  for (let j = 0; j < N; j++) for (let id = 0; id < 4; id++) { const a = new Float64Array(m); let c = 0; const L = []; for (const k of ks) { const X = (X0 + j * DX + k) * P; let i = 0; while (i < F.length - 2 && F[i + 1].X < X) i++; const t = Math.min(1, Math.max(0, (X - F[i].X) / (F[i + 1].X - F[i].X))), A = raw(F[i], id, k), B = raw(F[i + 1], id, k); if (!A || !B) continue; const q = A.map((v, h) => v + (B[h] - v) * t); q.forEach((v, h) => a[h] += v); L.push(q); c++; } if (c === ks.length) { for (let h = 0; h < m; h++) a[h] /= c; for (const q of L) for (let h = 0; h < m; h++) spread[id] = Math.max(spread[id], Math.abs(q[h] - a[h])); S[id].push(a); } else S[id].push(null); }
  return { x0: X0, dx: DX, n: N, S, spread };
}
