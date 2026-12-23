// a fabric as the page puts it together, measured over all its passes. Plain, edges and all:
//   node verify-fabric.mjs [step]
// or with a packed scene in its middle, between plain needles:   node verify-fabric.mjs step scene-clip.json
import fs from 'node:fs'; import { readClip, readScene, Cloth, smooth } from '../../../knitting-machines-yarn.js'; import { measure } from './measure.mjs'; import { clothFor, bedsOf, rest } from './repair.mjs';
const D = new URL('.', import.meta.url).pathname, read = f => readClip(JSON.parse(fs.readFileSync(f))), [, , step = 0.05, scene, from = 0, to = 1e9] = process.argv, knit = read(D + 'clip-knit.json'), clip = scene && readScene(JSON.parse(fs.readFileSync(scene)));
const f = clip ? clothFor(clip, knit) : new Cloth({ knit, edge: read(D + 'clip-edge.json'), n: 7, courses: 7 }), F = [];
for (let t = Math.max(0, +from); t <= Math.min(+to, f.length); t += +step) { const m = f.when(t); F.push({ t, needles: f.needles(m).concat(rest(f)), yarns: f.yarns(m).map(y => ({ id: 'c' + y.c, q: smooth(y.pts), ends: ['c' + (y.c - 1), 'c' + (y.c + 1)] })) }); }
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(F.map(g => ({ t: g.t, needles: g.needles, yarns: g.yarns.map(y => ({ id: y.id, p: y.q.flat().map(v => +v.toFixed(3)) })) }))));
const m = measure(F, { bed: clip ? bedsOf(f) : 'F' }); m.print(); const by = {}; for (const [k, v, t, who, at] of m.list) (by[k + ' ' + who] ||= []).push([+t.toFixed(2), +v.toFixed(3), at]); for (const k in by) { const w = by[k].reduce((a, b) => b[1] < a[1] ? b : a); console.log('  ', k, by[k].length, 'worst', w.join(' '), '| at', [...new Set(by[k].map(q => q[0].toFixed(1)))].slice(0, 16).join(' ')); }
