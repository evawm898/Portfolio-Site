// the last step of a clip: all its moments at once. Every moment is a row of yarn held clear of the steel and of
// itself; between neighbouring moments each point of the yarn is drawn towards the mean of where it was and will be,
// so the motion comes out smooth, and still clear.
import fs from 'node:fs'; import { P } from './rig.mjs'; import { World, Strand, H0 } from './solve.mjs'; import { SEG, lift, HC, slope, evenN } from './knit.mjs'; import { pieceOf } from './wave.mjs';
export class Moments {
  // worlds: one per moment; prev(i, s, k) names the piece a piece came from: [moment, strand, needle, shift in x]
  constructor(worlds, { before, after, kt = 0.25, kb = 0.3 }) { Object.assign(this, { worlds, before, after, kt }); worlds.forEach(w => { w.kB = kb; w.gather(); }); }
  sample(w, s, k, f, out) { const st = w.strands[s], pc = st.pieces[k]; if (!pc) return null; const [a, m] = pc, o = (w.off[s] + a) * 3, u = f * m, j = Math.min(m - 1, Math.floor(u)), t = u - j, X = w.X; for (let c = 0; c < 3; c++) out[c] = X[o + j * 3 + c] + (X[o + j * 3 + 3 + c] - X[o + j * 3 + c]) * t; return out; }
  time() {   // every point towards the mean of its two neighbours in time
    const A = [0, 0, 0], B = [0, 0, 0], T = this.worlds.map(w => new Float64Array(w.N * 3)), W = this.worlds.map(w => new Float64Array(w.N));
    this.worlds.forEach((w, i) => w.strands.forEach((st, s) => { if (st.fixed) return; for (const k in st.pieces) { const [a, m] = st.pieces[k], p = this.before(i, s, +k), q = this.after(i, s, +k); if (!p || !q) continue; const wp = this.worlds[p[0]], wq = this.worlds[q[0]]; for (let j = 0; j <= m; j++) { const f = j / m, n = w.off[s] + a + j; if (!this.sample(wp, s, p[1], f, A) || !this.sample(wq, s, q[1], f, B)) break; T[i][n * 3] += (A[0] + p[2] + B[0] + q[2]) / 2; T[i][n * 3 + 1] += (A[1] + B[1]) / 2; T[i][n * 3 + 2] += (A[2] + B[2]) / 2; W[i][n]++; } } }));
    this.worlds.forEach((w, i) => { for (let n = 0; n < w.N; n++) if (W[i][n] && w.W[n]) for (let c = 0; c < 3; c++) { const v = T[i][n * 3 + c] / W[i][n]; w.X[n * 3 + c] += (v - w.X[n * 3 + c]) * this.kt; } });
  }
  // the yarn still being fed has no fixed points of its own: they stay evenly spread along each stretch
  spread() { for (const w of this.worlds) w.strands.forEach((st, s) => { if (st.fixed || st.lock >= st.n - 1) return; for (const k in st.pieces) { const [a, m] = st.pieces[k]; if (a < st.lock) continue; const o = (w.off[s] + a) * 3, q = evenN(Array.from(w.X.subarray(o, o + (m + 1) * 3)), m); for (let i = 3; i < m * 3; i++) w.X[o + i] = q[i]; } }); }
  sweep(inner = 2, fresh = false) {
    this.spread(); this.time(); let yy = 0, ys = 0;
    for (const w of this.worlds) { if (fresh) { w.scatter(); w.gather(); w.pairs(0.3); w.steelList(0.3); } for (let i = 0; i < inner; i++) { w.smooth(); w.bends(); w.lengths(); w.pins(); w.yarnYarn(); w.yarnSteel(); w.yarnYarn(); w.pins(); } yy = Math.max(yy, w.yarnYarn()); ys = Math.max(ys, w.yarnSteel()); }
    return [yy, ys];
  }
  settle(n = 40, tol = 0.004) { // contacts alone, until every moment is clear
    let yy = 0, ys = 0; for (const w of this.worlds) { w.scatter(); w.gather(); w.pairs(0.2); w.steelList(0.2); let a = 1, b = 1; for (let i = 0; i < n && (a > tol || b > tol); i++) { if (i % 4 === 3) { w.bends(); w.lengths(); } a = w.yarnYarn(); b = w.yarnSteel(); w.pins(); } yy = Math.max(yy, a); ys = Math.max(ys, b); w.scatter(); } return [yy, ys];
  }
  jerk() { const A = [0, 0, 0], B = [0, 0, 0]; let m = 0, at = null; this.worlds.forEach((w, i) => w.strands.forEach((st, s) => { if (st.fixed) return; for (const k in st.pieces) { const [a, c] = st.pieces[k], p = this.before(i, s, +k), q = this.after(i, s, +k); if (!p || !q) continue; for (let j = 0; j <= c; j++) { if (!this.sample(this.worlds[p[0]], s, p[1], j / c, A) || !this.sample(this.worlds[q[0]], s, q[1], j / c, B)) break; const n = (w.off[s] + a + j) * 3, d = Math.hypot(A[0] + p[2] + B[0] + q[2] - 2 * w.X[n], A[1] + B[1] - 2 * w.X[n + 1], A[2] + B[2] - 2 * w.X[n + 2]); if (d > m) { m = d; at = [i, s, k, j]; } } } })); return [m, at]; }
}
if (process.argv[1].endsWith('polish.mjs')) {
  const src = process.argv[2] || 'row.json', dst = process.argv[3] || 'wave.json', SW = +(process.argv[4] || 60), T0 = Date.now();
  const { places, F } = JSON.parse(fs.readFileSync(src)), PER = +(process.env.PER || 40), KS = 11, K0 = 4, LO = -3.6, HI = 5.5; // needles in a moment: stages LO.. in steps of one
  const fr = X => { let i = 0; while (i < F.length - 2 && F[i + 1].X < X) i++; const t = (X - F[i].X) / (F[i + 1].X - F[i].X); return t < 0.5 ? F[i] : F[i + 1]; };
  // a resting loop is the same seen from either side, so a pass may follow in either direction
  const sym = q => { const n = q.length / 3; return q.map((v, i) => { const c = i % 3, k = (n - 1 - (i - c) / 3) * 3 + c; return (v + (c ? q[k] : -q[k])) / 2; }); };
  const rest = places.map(q => sym(Array.from(q.p.slice(q.ports[K0] * 3, (q.ports[K0 + 1] + 1) * 3), (v, i) => i % 3 ? v : v - K0 * P)));
  const worlds = [];
  for (let r = 0; r < PER; r++) {
    const w = new World({ dYY: +(process.env.DYY || 0.87), dYS: +(process.env.DYS || 0.52) }); w.needles = []; const S = [[], [], [], [], []], pcs = [{}, {}, {}, {}, {}]; const pinS0 = new Map(); let lock = 0, eye = null;
    // needle k of this moment stands at stage HI - k + r / PER (the leftmost is furthest on)
    for (let k = 0; k < KS; k++) {
      const xi = HI - 0.999 - k + r / PER, xk = k * P, f = fr((Math.min(5.42, Math.max(LO, xi)) + K0) * P), nd = f.needles[K0];
      w.needles.push({ x: xk, bed: 'F', u: lift(xi), n: 0, th: nd.th, xi });
      for (let id = 0; id < 5; id++) {
        let q; if (id === 4) q = rest[2].map((v, i) => i % 3 === 1 ? v - 2 * HC + 0 : v); else if (xi >= 5.42) q = rest[id]; else if (xi <= LO + 0.05) q = id ? rest[id - 1] : null; else { const m = id === 0 && xi < 2.4 ? null : SEG, pc = pieceOf(f, id, K0, SEG + 1); if (!pc || (id === 0 && xi < -0.42)) q = null; else q = Array.from(pc.o); if (q && id === 0 && xi < 2.4) { const c = Math.max(3, Math.round(pc.L / H0)); q = evenN(q, Math.min(SEG, c)); } }
        // into and out of the resting shapes gently
        if (q && id < 4 && q.length / 3 === SEG + 1) { const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), w1 = sm((xi - 3.7) / 1.4), w0 = id ? 1 - sm((xi + 3.6) / 1.0) : 0; q = q.map((v, i) => { v += (rest[id][i] + (i % 3 === 1 ? HC - HC * slope((xi - rest[id][i - 1] / P - 3.1) / 1.8, 0.3) : 0) - v) * w1; return id ? v + (rest[id - 1][i] - v) * w0 : v; }); }
        if (!q) continue; const m = q.length / 3 - 1, st = S[id].length / 3; const g = q.map((v, i) => i % 3 ? v : v + xk); if (st) { for (let c = 0; c < 3; c++) { const e = (st - 1) * 3 + c; S[id][e] = (S[id][e] + g[c]) / 2; } S[id].push(...g.slice(3)); pcs[id][k] = [st - 1, m]; } else { S[id].push(...g); pcs[id][k] = [0, m]; }
        if (id === 0) { const e = S[0].length / 3 - 1; if (xi < 0.5) { eye = e; } else if (xi < 2.4) pinS0.set(e, [xk + P / 2, null, null]); else lock = e; }
      }
    }
    // the lowest course is given: the take-down's own motion
    { const q = S[4]; const X = (HI - 0.999 + r / PER) * P; const s = q.map((v, i) => i % 3 === 1 ? v + HC - HC * slope(((X - q[i - 1]) / P - 3.1) / 1.8, 0.3) : v); S[4] = s; }
    const E = [(HI - 0.999 + r / PER) * P, 6.4, -2.6]; if (eye != null) { for (let c = 0; c < 3; c++) S[0][eye * 3 + c] = E[c]; pinS0.set(eye, E); }
    w.strands = S.map((q, id) => { const s = new Strand('S' + id, q, { fixed: id === 4, lock: id === 0 ? lock : undefined }); s.pieces = pcs[id]; const n = s.n; if (id === 0) { for (const [i, p] of pinS0) s.pin.set(i, p); for (let i = lock; i < n - 1; i++) s.rest[i] = -1; } 
      // both ends of the row rest: their needles are done, or not yet begun
      if (id < 4) { for (const [k, [a, m]] of Object.entries(s.pieces)) { const xi = w.needles[k].xi; if (xi >= 5.42 || xi <= LO + 0.05) for (let i = a; i <= a + m; i++) s.pin.set(i, [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]); } }
      return s; });
    // lengths: every locked loop has the mean length of its strand
    w.strands.forEach((s, id) => { if (id === 4) return; for (const [k, [a, m]] of Object.entries(s.pieces)) { if (id === 0 && w.needles[k].xi < 2.4) continue; const L = places0(places, id === 0 ? 0 : id - 1, K0); for (let i = a; i < a + m; i++) s.rest[i] = L / m; } });
    worlds.push(w);
  }
  function places0(pl, i, k) { const q = pl[Math.min(i, 2)]; let L = 0; for (let a = q.ports[k]; a < q.ports[k + 1]; a++) L += Math.hypot(q.p[a * 3 + 3] - q.p[a * 3], q.p[a * 3 + 4] - q.p[a * 3 + 1], q.p[a * 3 + 5] - q.p[a * 3 + 2]); return L; }
  // one moment earlier: the moment before, or the last one, a needle further left in the row
  const before = (i, s, k) => i > 0 ? [i - 1, k, 0] : k < KS - 1 ? [PER - 1, k + 1, -P] : null, after = (i, s, k) => i < PER - 1 ? [i + 1, k, 0] : k > 0 ? [0, k - 1, P] : null;
  const M = new Moments(worlds, { before, after, kt: +(process.env.KT || 0.5), kb: +(process.env.KB || 0.15) }); worlds.forEach(w => { w.kT = +(process.env.KF || 0.12); }); worlds.forEach(w => { w.pairs(0.3); w.steelList(0.3); });
  console.log('nodes in a moment', worlds[0].N, 'jerk at start', M.jerk()[0].toFixed(2));
  for (let i = 0; i < SW; i++) { const [yy, ys] = M.sweep(2, i % 4 === 3); if (i % 50 === 49) console.log(i + 1, 'touch', yy.toFixed(3), ys.toFixed(3), 'jerk', M.jerk().map(v => typeof v === 'number' ? v.toFixed(2) : v.join('/')).join(' at '), ((Date.now() - T0) / 1000).toFixed(0) + 's'); }
  console.log('settled', M.settle().map(v => v.toFixed(4)).join(' '), 'jerk', M.jerk()[0].toFixed(2));
  fs.writeFileSync(dst, JSON.stringify({ PER, KS, HI, LO, moments: worlds.map(w => ({ needles: w.needles, S: w.strands.map(s => ({ p: Array.from(s.p, v => +v.toFixed(4)), pieces: s.pieces })) })), rest }));
}
