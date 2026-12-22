// plain knitting as the page puts it together, measured: a wave through a row of needles, rebuilt from the clip alone
import fs from 'node:fs'; import { P, HC, lift, drop, EYE } from './rig.mjs'; import { readClip, at, lay, join, smooth, num } from '../../../knitting-machines-yarn.js'; import { measure } from './measure.mjs';
const n = 7;
export function compose(clip, X) {
  const xi = k => (X - k * P) / P, yarns = [], needles = [];
  for (let k = 0; k < n; k++) needles.push({ x: k * P, bed: 'F', u: lift(xi(k)), n: 0, th: num(clip.th, xi(k)) });
  for (let c = 0; c < 6; c++) {
    const q = []; for (let k = 0; k < n; k++) { const x = xi(k); if (c === 0 && x < clip.t.S0.k[0]) { q.push([X, EYE.y, EYE.z]); break; }
      const p = c <= 3 ? at(clip.t['S' + c], x) : at(clip.t.rest, 0); join(q, lay(p, k * P, 1, c > 3 ? XX => HC * (c - 4) + drop((X - XX) / P) : null)); if (c === 0 && x < 0.5) break; }
    if (q.length > 3) yarns.push({ id: 'c' + c, q: smooth(q) }); }
  return { needles, yarns };
}
if (process.argv[1].endsWith('verify.mjs')) {
  const clip = readClip(JSON.parse(fs.readFileSync(process.argv[2]))), step = +(process.env.STEP || 0.031), F = [];
  for (let x = -3.4; x < n - 1 + 5.1; x += step) F.push({ t: x, ...compose(clip, x * P) });
  measure(F, { x0: 1.5 * P - 0.01, x1: 4.5 * P + 0.01 }).print();
}
