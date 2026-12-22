// plain knitting at any needle and stage, from the clip: what a solved window stands between
import { P, HC, drop } from './rig.mjs';
import { SEG } from './sim.mjs';
import { evenN } from './knit.mjs';
import { at, smooth, num, XA } from '../../../knitting-machines-yarn.js';
export class Plain {
  constructor(clip) { this.clip = clip; this.cache = new Map(); }
  // the stretch at a needle, left to right, x from the needle: c courses down (0: the one being knitted), at stage xi
  piece(c, xi, dir = 1) {
    const { t, th } = this.clip, key = c + '|' + dir + '|' + xi.toFixed(4); let q = this.cache.get(key); if (q) return q;
    if (c === 0 && xi < t.S0.k[0] - 1e-9) return null;
    const v = at(c <= 3 ? t['S' + c] : t.rest, c <= 3 ? xi : 0), pts = []; for (let i = 0; i < v.length; i += 3) pts.push([v[i], v[i + 1] - (c > 3 ? HC * (c - 4) + (xi === XA ? 0 : drop(xi - v[i] / P)) : 0), v[i + 2]]);
    const s = evenN(smooth(pts, 0.2).flat(), SEG); q = new Float64Array(s.length); const n = s.length / 3;
    for (let i = 0; i < n; i++) { const j = dir > 0 ? i : n - 1 - i; q[i * 3] = dir * s[j * 3]; q[i * 3 + 1] = s[j * 3 + 1]; q[i * 3 + 2] = s[j * 3 + 2]; }
    if (this.cache.size > 4000) this.cache.clear(); this.cache.set(key, q); return q;
  }
  th(xi) { return num(this.clip.th, xi); }
}
export { XA, XB } from '../../../knitting-machines-yarn.js';                                 // a needle's stages in one pass, with a little rest each side
