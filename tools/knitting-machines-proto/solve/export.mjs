// the polished moments of plain knitting -> the page's clip: each strand's stretch at one needle, by stage
import fs from 'node:fs'; import { P, lift } from './rig.mjs'; import { evenN } from './knit.mjs'; import { track, curve } from './pack.mjs';
const [src, dst, m, tol] = process.argv.slice(2), M = +(m || 28), TOL = +(tol || 0.02), W = JSON.parse(fs.readFileSync(src)), fr = new Map();
W.moments.forEach((w, r) => w.needles.forEach((n, k) => { const j = Math.round((n.xi - (W.HI - 0.999)) * W.PER), f = { xi: n.xi, th: n.th, s: [] }; w.S.slice(0, 4).forEach((s, id) => { const pc = s.pieces[k]; if (!pc) return f.s.push(null); const [a, c] = pc, q = evenN(s.p.slice(a * 3, (a + c + 1) * 3), M - 1); f.s.push(q.map((v, i) => i % 3 ? v : v - k * P)); }); fr.set(j, f); }));
const js = [...fr.keys()].sort((a, b) => a - b).filter(j => { const x = fr.get(j).xi; return x > -3.62 && x < 5.46; }), F = js.map(j => fr.get(j)), clip = { M, t: {} };
const rest = W.rest.slice(0, 4).map(r => evenN(r, M - 1));
F.forEach((f, i) => { f.xi = +f.xi.toFixed(4); if (i === 0) f.s = [null, rest[0], rest[1], rest[2]]; if (i === F.length - 1) f.s = rest; });
['S0', 'S1', 'S2', 'S3'].forEach((s, id) => { const G = F.filter(f => f.s[id]); clip.t[s] = track(G.map(f => f.xi), G.map(f => Float64Array.from(f.s[id])), TOL); });
clip.t.rest = track([0], [Float64Array.from(rest[3])], TOL); clip.th = curve(F.map(f => f.xi), F.map(f => f.th), 0.004);
fs.writeFileSync(dst, JSON.stringify(clip)); console.log('clip', Object.entries(clip.t).map(([k, q]) => k + ' ' + q.k.length).join(', '), 'th', clip.th.k.length, '|', fs.statSync(dst).size, 'bytes; new yarn from', clip.t.S0.k[0]);
