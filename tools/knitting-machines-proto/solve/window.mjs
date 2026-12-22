// a few needles of a row that do something else than knit plainly, solved between neighbours that do. The neighbours'
// yarn is given (the plain clip), so what is solved here meets the plain fabric exactly.
//
// Time is the carriage's place, in needle pitches, counted on from pass to pass. Course names are the pass that made
// them: 1, 2, ... are knitted here; 0, -1, -2, ... hang from the start.
import { P, R, GAP, S45, N, EYE, HC, lift, drop } from './rig.mjs';
import { Sim, Yarn, SEG } from './sim.mjs';
import { H0 } from './solve.mjs';
import { evenN } from './knit.mjs';
import { at, smooth, num } from '../../../knitting-machines-yarn.js';
export class Plain {
  constructor(clip) { this.clip = clip; this.cache = new Map(); }
  // the stretch at a needle, left to right, x from the needle: c courses down (0: the one being knitted), at stage xi
  piece(c, xi, dir = 1) {
    const { t, th } = this.clip, key = c + '|' + dir + '|' + xi.toFixed(4); let q = this.cache.get(key); if (q) return q;
    if (c === 0 && xi < t.S0.k[0] - 1e-9) return null;
    const v = at(c <= 3 ? t['S' + c] : t.rest, c <= 3 ? xi : 0), pts = []; for (let i = 0; i < v.length; i += 3) pts.push([v[i], v[i + 1] - (c > 3 ? HC * (c - 4) + drop(xi - v[i] / P) : 0), v[i + 2]]);
    const s = evenN(smooth(pts, 0.2).flat(), SEG); q = new Float64Array(s.length); const n = s.length / 3;
    for (let i = 0; i < n; i++) { const j = dir > 0 ? i : n - 1 - i; q[i * 3] = dir * s[j * 3]; q[i * 3 + 1] = s[j * 3 + 1]; q[i * 3 + 2] = s[j * 3 + 2]; }
    if (this.cache.size > 4000) this.cache.clear(); this.cache.set(key, q); return q;
  }
  th(xi) { return num(this.clip.th, xi); }
}
export const XA = -3.7, XB = 5.55;                                 // a needle's stages in one pass, with a little rest each side
export class Row {
  // passes: [{ dir, op: k => 'K' | 'T' | 'M' }]; n needles; free: [first, last] needle solved here
  constructor({ plain, n, free, passes, down = 4, old = null }) {
    Object.assign(this, { plain, n, free, passes, down }); this.T = []; let t = 0;
    for (const p of passes) { this.T.push(t); t += n - 1 + XB - XA; } this.end = t;
  }
  // the pass going on at time t, and the carriage's place in it
  pass(t) { let p = 0; while (p < this.passes.length - 1 && t >= this.T[p + 1]) p++; const s = t - this.T[p] + XA, d = this.passes[p].dir; return { p, d, X: d > 0 ? s : this.n - 1 - s }; }
  xi(t, k) { const { d, X } = this.pass(t); return d * (X - k); }
  // plain fabric at time t: course c at needle k (c counted by pass, 1 first)
  at(c, k, t) { const { p, d } = this.pass(t), xi = this.xi(t, k), age = p + 1 - c; if (age < 0) return null; const q = this.plain.piece(age, xi, d); if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i] += k * P; return o; }
}
