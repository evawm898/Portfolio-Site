// the last word on a packed scene: it is put together as the page does it and measured at small steps; where something is
// still too close or too sharp (between two kept moments, or where the window meets its plain neighbour), the yarn is
// pushed clear there and that moment is kept as well. node repair.mjs scene-clip.json [step] [from:to;from:to in the clip's
// own time, to look only there]
import fs from 'node:fs'; import { readClip, readScene, writeTrack, at, smooth, Cloth, SCENE_QUANTUM, P, RACK0, HEIGHT, NEEDLE, PLY } from '../../../knitting-machines-yarn.js'; import { measure } from './measure.mjs'; import { R as RY } from './rig.mjs'; import { World, Strand } from './solve.mjs';
const D = new URL('.', import.meta.url).pathname;
export function clothFor(clip, knit, pad = 1) {
  // (a scene on bare needles is the whole of the page's bed, with the row's edges)
  if (clip.bare) return new Cloth({ knit, n: clip.n, bare: clip.bare !== 'whole', edged: true, courses: clip.bare === 'whole' ? clip.n + 5 : 7, back: [...new Set(clip.needles.filter(q => q.bed !== 'F').map(q => q.k))], old: clip.old, windows: [{ clip, k: 0 }], passes: clip.passes.map(({ d, yarn, xb, rack, by, from, to, off, plus, op }) => ({ d, yarn, xb, rack, by, from, to, off, plus, op: Object.fromEntries(Object.entries(op).filter(([id, v]) => v !== (id[0] === 'F' && yarn ? 'K' : '-'))) })) });
  const up = clip.needles.some(q => q.bed === 'U'), n = clip.n + 2 * pad, on = q => q == null ? undefined : q + pad, op = (q, yarn) => {
    const o = {}; for (const [id, v] of Object.entries(q.op)) if (v !== (id[0] === 'F' && yarn ? 'K' : '-')) o[id[0] + (+id.slice(1) + pad)] = v;
    for (let k = 0; k < pad; k++) { if (q.op.F0 === 'H') o['F' + k] = 'H'; if (q.op['F' + (clip.n - 1)] === 'H') o['F' + (n - 1 - k)] = 'H'; } return o; };
  return new Cloth({ knit, n, courses: 7, upper: up, back: Array.from({ length: n }, (_, k) => k), windows: [{ clip, k: pad }], passes: clip.passes.map(({ d, yarn, xb, rack, by, from, to, sag, ...q }) => ({ d, yarn, xb, rack, by, from: on(from), to: on(to), sag: sag && { ...sag, from: sag.from + pad, to: sag.to + pad }, op: op(q, yarn) })) });
}
// (the back lower bed of a four-bed machine is there too, its needles at rest)
export const bedsOf = f => f.upper ? 'FBU' : 'FB', rest = f => f.upper ? Array.from({ length: f.n }, (_, k) => ({ id: 'B' + k, bed: 'B', k, x: k * P + RACK0, u: HEIGHT.REST, th: NEEDLE.SHUT + 0.05, leaf: 0 })) : [];
const frame = (f, t) => { const m = f.when(t); return { t, needles: f.needles(m).concat(rest(f)), yarns: f.yarns(m).map(y => ({ id: 'c' + y.c, q: smooth(y.pts), ends: (y.joins || [y.c - 1, y.c + 1]).map(c => 'c' + c) })) }; };
// (a little stricter than the page's own check, which looks at other moments than these. YS=0.48: stricter still, for a place where the
// page finds a yarn a hair too close to a part this solver knows only roughly, the bent end of a leaf spring)
// (FEATHER=0.1: a push at one moment fades out over the kept moments within that time either side, so that it does not show as a jump)
const FEATHER = +(process.env.FEATHER || 0);
const BARS = { yy: 0.81, ys: +(process.env.YS || 0.43), bend: +(process.env.BEND || 0.4), latch: -1.5 };
export function scan(f, times) { const out = []; let low = null; for (let i = 0; i < times.length; i += 200) { const r = measure(times.slice(i, i + 200).map(t => frame(f, t)), { bed: bedsOf(f), bars: BARS }); out.push(...r.list); if (!low) low = r.low; else for (const k in r.low) if (r.low[k][0] < low[k][0]) low[k] = r.low[k]; } return { list: out, low }; }
// the yarns as they are drawn at a moment, each with the places where its points come from the window's own tracks
function lay(f, w, m) {
  const all = [], c1 = m.p.c0 + (m.p.yarn ? 1 : 0), cs = []; for (let c = c1; c > m.p.c0 + 1 - f.courses; c--) { cs.push(c); if (c > 0 && f.feedOf(c)) cs.push(c + PLY); }      // (and the second yarn of a row that has one)
  for (const c of cs) {
    const pts = f.course(c, m); if (!pts || pts.length < 3) continue; const from = [], q = smooth(pts, 0.42, from), s = new Strand('c' + c, q.flat()), mine = pts.marks.map(([id, a, b]) => { const [cc, n] = id.split('.'), name = cc + '.' + n[0] + (+n.slice(1) - w.k); return [name, a, b]; }).concat(pts.tail ? [pts.tail] : []).filter(([name]) => w.clip.t[name] && !(w.clip.bare === 'whole' && w.clip.t[name].k.length < 2));      // (the whole bed's clip has the fabric below too: what never moves there stays where it is)
    s.given = Uint8Array.from(from, v => mine.some(([, a, b]) => v > a + 1e-6 && v < b - 1e-6) || mine.some(([, , b], i) => Math.abs(v - b) < 1e-6 && mine.some(([, a]) => a === b)) ? 0 : 1); all.push({ s, from, mine, was: Float64Array.from(s.p) });
  }
  return all;
}
// how far each kept stretch's points moved, once the yarns have
function moved(all) {
  const move = new Map(); for (const { s, from, mine, was } of all) for (const [name, i0, i1] of mine) { const d = new Float64Array((i1 - i0 + 1) * 3); let far = 0, j = 0; for (let i = i0; i <= i1; i++) { while (j < from.length - 1 && from[j + 1] <= i) j++; const g = j < from.length - 1 ? (i - from[j]) / (from[j + 1] - from[j] || 1) : 0; for (let k = 0; k < 3; k++) { const u = s.p[j * 3 + k] - was[j * 3 + k], v = j < from.length - 1 ? s.p[j * 3 + 3 + k] - was[j * 3 + 3 + k] : u; d[(i - i0) * 3 + k] = u + (v - u) * g; far = Math.max(far, Math.abs(d[(i - i0) * 3 + k])); } } if (far > 0.002) move.set(name, d); }
  return move;
}
// at time t: the drawn yarns pushed clear of steel and of each other, by the solver (gently at first: in a crowded place a
// harder push moves everything round it)
function clear(f, w, t, { dYY = 0.86, dYS = 0.5, rho = 0.8 } = {}) {
  const m = f.when(t), W = new World({ bed: bedsOf(f), dYY, dYS }), all = lay(f, w, m); W.rho = rho; W.kB = 0.25; W.slack = 20; W.needles = f.needles(m).concat(rest(f)); W.strands = all.map(q => q.s); let a = 1, b = 1;
  for (let r = 0; r < 10 && (a > 0.004 || b > 0.004); r++) { W.gather(); W.pairs(0.25); W.steelList(0.25); a = b = 1; for (let i = 0; i < 40 && (a > 0.004 || b > 0.004); i++) { if (i % 3 === 2) { W.smooth(); W.lengths(); } W.bends(); a = W.yarnYarn(); b = W.yarnSteel(); } W.scatter(); }
  return { move: moved(all) };
}
// a near miss between two yarns: the two places that are too close move apart, by a hair, and the yarn on either side with
// them, less and less within a few millimetres
function nudge(f, w, t, who, want, where = null) {
  // (where: the place the measurement found. Two rows of one yarn run close by design where one turns into the next at the fabric's edge;
  // looking only near the place found keeps the push off that turn)
  const W = where && (typeof where === 'string' ? where.split(',').map(Number) : where), there = (P, i) => !W || Math.hypot(P[i * 3] - W[0], P[i * 3 + 1] - W[1], P[i * 3 + 2] - W[2]) < 2;
  const all = lay(f, w, f.when(t)), [A, B] = who.split('/').map(id => all.find(q => q.s.id === id || q.s.name === id)); if (!A || !B || A === B) return null; const p = A.s.p, q = B.s.p, na = p.length / 3, nb = q.length / 3;
  for (let r = 0; r < 12; r++) {
    // (two yarns that are one, joined end to end: close to the joint they are meant to be close, as the measurement has it)
    const far = (P, i, Q, j) => Math.hypot(P[i * 3] - Q[j * 3], P[i * 3 + 1] - Q[j * 3 + 1], P[i * 3 + 2] - Q[j * 3 + 2]), joints = []; for (const e of [0, na - 1]) for (const g of [0, nb - 1]) if (far(p, e, q, g) < 0.05) joints.push([e, g]);
    const joined = (i, j) => joints.some(([e, g]) => far(p, i, p, e) + far(q, j, q, g) < 3.5 * RY + 0.9);
    let best = [9]; for (let i = 0; i < na; i++) if (there(p, i)) for (let j = 0; j < nb; j++) { const x = q[j * 3] - p[i * 3], y = q[j * 3 + 1] - p[i * 3 + 1], z = q[j * 3 + 2] - p[i * 3 + 2], d = x * x + y * y + z * z; if (d < best[0] && !(joints.length && joined(i, j))) best = [d, i, j]; }
    // (between the points: the nearest place on the stretch either side)
    let near = [9]; for (let u = -8; u <= 8; u++) for (let v = -8; v <= 8; v++) { const P = on(p, na, best[1] + u / 8), Q = on(q, nb, best[2] + v / 8), d = Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]); if (d < near[0]) near = [d, best[1] + u / 8, best[2] + v / 8, [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]]; }
    const [d, i, j, n] = near; if (d >= want) break; const ga = A.s.given[Math.round(i)], gb = B.s.given[Math.round(j)], need = (want - d) * 1.03, sa = ga ? 0 : gb ? 1 : 0.5, sb = gb ? 0 : 1 - sa;
    for (const [P, N, S, at, k] of [[p, na, A.s, i, -sa * need / d], [q, nb, B.s, j, sb * need / d]]) for (let e = 0; e < N; e++) { if (S.given[e] || !k) continue; const g = Math.exp(-(((e - at) * 0.42 / 1.3) ** 2)); if (g < 0.002) continue; for (let c = 0; c < 3; c++) P[e * 3 + c] += n[c] * k * g; }
  }
  return { move: moved(all) };
}
// a yarn that is a hair too close to steel: the place nearest to it moves straight away from it, the yarn on either side with it.
// (between two pieces of steel, a latch and a stem, it comes to rest in the middle)
function press(f, w, t, who, want) {
  const m = f.when(t), all = lay(f, w, m), A = all.find(q => q.s.id === who || q.s.name === who); if (!A) return null; const W = new World({ bed: bedsOf(f) }), p = A.s.p, n = p.length / 3, e = 0.01; W.needles = f.needles(m).concat(rest(f)); let best = null;
  for (let r = 0; r < 40; r++) {
    let near = [9]; for (let i = 0; i < n; i++) for (const u of [0, 0.5]) { const q = on(p, n, i + u), d = W.steel(...q); if (d < near[0]) near = [d, i + u, q]; } const [d, at, q] = near; if (!best || d > best[0]) best = [d, Float64Array.from(p)]; if (d >= want) break;
    const g = [0, 1, 2].map(k => { const a = q.slice(), b = q.slice(); a[k] += e; b[k] -= e; return W.steel(...a) - W.steel(...b); }), l = Math.hypot(...g) || 1, by = Math.min(0.03, (want - d) * 0.7 + 0.002);
    for (let i = 0; i < n; i++) { if (A.s.given[i]) continue; const f = Math.exp(-(((i - at) * 0.42 / 1.3) ** 2)); if (f > 0.002) for (let k = 0; k < 3; k++) p[i * 3 + k] += g[k] / l * by * f; }
  }
  p.set(best[1]); return { move: moved(all) };
}
// a yarn that turns a hair too sharply: that place comes in towards the line between its neighbours, the yarn on either side with it
function unbend(f, w, t, who, want) {
  const all = lay(f, w, f.when(t)), A = all.find(q => q.s.id === who || q.s.name === who); if (!A) return null; const p = A.s.p, n = p.length / 3, d = (i, j) => [0, 1, 2].map(k => p[j * 3 + k] - p[i * 3 + k]);
  const radius = i => { const u = d(i - 1, i), v = d(i, i + 1), a = Math.hypot(...u), b = Math.hypot(...v); return (a + b) / 2 / (2 * Math.tan(Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / a / b))) / 2) || 1e-9); };
  for (let r = 0; r < 80; r++) {
    let at = 0, low = 9; for (let i = 1; i < n - 1; i++) { const q = radius(i); if (q < low) { low = q; at = i; } } if (low >= want || A.s.given[at]) break;
    const by = [-2, -1, 0, 1, 2].filter(e => at + e > 0 && at + e < n - 1 && !A.s.given[at + e]).map(e => { const u = d(at + e, at + e - 1), v = d(at + e, at + e + 1); return [at + e, u.map((x, k) => (x + v[k]) / 2 * 0.3 * Math.exp(-((e / 1.2) ** 2)))]; }); for (const [i, m] of by) for (let k = 0; k < 3; k++) p[i * 3 + k] += m[k];
  }
  return { move: moved(all) };
}
const on = (p, n, v) => { const i = Math.max(0, Math.min(n - 2, Math.floor(v))), g = Math.max(0, Math.min(1, v - i)); return [0, 1, 2].map(k => p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * g); };
// near: [[a, b], ...] in the clip's own time: look only there (a moment the page's check found between two of these)
export function repair(clip, knit, { step = 0.02, from = 0, rounds = 14, log = null, near: only = null } = {}) {
  const f = clothFor(clip, knit), w = f.windows[0], all = [], here = t => { const l = f.local(w, f.when(t)); return only.some(([a, b]) => l >= a && l <= b); }; for (let t = from; t <= f.length; t += step) if (!only || here(t)) all.push(+t.toFixed(5)); let { list, low } = scan(f, all), bad = [...new Set(list.map(q => q[2]))]; const first = bad.length; let kept = 0; log?.(`${all.length} moments, ${first} to put right`, summary(list));
  for (let r = 0; r < rounds && bad.length; r++) {
    for (const t of bad) {
      const m = f.when(t), tl = f.local(w, m), mine = list.filter(q => q[2] === t), one = mine.length === 1 && mine[0], near = one => one[0] === 'yy' && one[1] > 0.7 ? nudge(f, w, t, one[3], 0.822 + 0.003 * r, one[4]) : one[0] === 'ys' && one[1] > 0.3 ? press(f, w, t, one[3], BARS.ys + 0.015) : one[0] === 'bend' && one[1] > 0.15 && unbend(f, w, t, one[3], BARS.bend + 0.02 + 0.004 * r), close = one && near(one);
      // (the whole bed's clip: the fabric below is its own too, and nothing holds it while everything is pushed clear at once. Near misses are
      // put right one by one, each where it is)
      const moves = w.clip.bare === 'whole' ? [...new Map(mine.map(q => [q[0] + q[3], q])).values()].map(q => near(q)).filter(Boolean).map(q => q.move) : [(close || clear(f, w, t, { rho: 0.8 + 0.05 * r, dYY: 0.825 + 0.01 * r, dYS: 0.47 + 0.007 * r })).move];
      for (const move of moves) for (const [name, d] of move) { const tr = clip.t[name]; if (tl < tr.k[0]) continue; const v = at(tr, tl); if (v.length !== d.length) throw new Error('points do not match: ' + name); for (let i = 0; i < v.length; i++) v[i] += d[i]; const k = Array.from(tr.k), j = k.findIndex(x => x >= tl - 5e-4), n = tr.w, V = Array.from(tr.v); if (j >= 0 && Math.abs(k[j] - tl) < 5e-4) V.splice(j * n, n, ...v); else { const i = j < 0 ? k.length : j; k.splice(i, 0, tl); V.splice(i * n, 0, ...v); kept++; } if (FEATHER) { const i0 = k.findIndex(x => Math.abs(x - tl) < 5e-4); for (let q = 0; q < k.length; q++) { const g = 1 - Math.abs(k[q] - tl) / FEATHER; if (q === i0 || g <= 0) continue; const h = g * g * (3 - 2 * g); for (let i = 0; i < n; i++) V[q * n + i] += d[i] * h; } }
        tr.k = Float32Array.from(k); tr.v = Float32Array.from(V); }
    }
    const near = new Set(); for (const t of bad) for (let e = -6; e <= 6; e++) near.add(+(t + e * step / 2).toFixed(4)); const s = scan(f, [...near].filter(t => t >= 0 && t <= f.length).sort((a, b) => a - b)); list = s.list; bad = [...new Set(list.map(q => q[2]))]; log?.(`round ${r + 1}: ${bad.length} left`, summary(list));
  }
  return { first, left: bad.length, kept, low };
}
const summary = l => { const by = {}; for (const [k, v, t, who, at] of l) { const q = by[k + ' ' + who] ||= [0, 9]; q[0]++; if (v < q[1]) { q[1] = v; q[2] = t; q[3] = at; } } return Object.entries(by).map(([k, q]) => `${k} x${q[0]} ${q[1].toFixed(3)} at ${q[2].toFixed(2)} (${q[3]})`).slice(0, 8).join(' | '); };
if (process.argv[1] === new URL(import.meta.url).pathname) {
  // over and over, each time at other moments, until two rounds running find nothing
  const [, , file, step = 0.02, spots] = process.argv, near = spots ? spots.split(';').map(q => q.split(':').map(Number)) : null, raw = JSON.parse(fs.readFileSync(file)), knit = readClip(JSON.parse(fs.readFileSync(D + 'clip-knit.json'))), T0 = Date.now(), { gzipSync } = await import('node:zlib'); let clean = 0, r;
  for (let g = 0; g < 9 && clean < 2; g++) {
    const clip = readScene(raw); r = repair(clip, knit, { near, step: +step, from: +step * [0, 0.5, 0.25, 0.75, 0.125, 0.625, 0.375, 0.875, 0.06][g], log: console.log }); if (!r.first) { clean++; continue; } clean = 0;
    for (const name in clip.t) { const { k, v, w, off } = clip.t[name], M = w / 3; raw.t[name] = { ...writeTrack(Array.from(k), Array.from(v), M, SCENE_QUANTUM), M, ...(off ? { off } : {}) }; }
  }
  if (clean < 2) { file.endsWith('.json') && fs.writeFileSync(file.replace(/\.json$/, '.tried.json'), JSON.stringify(raw)); } else fs.writeFileSync(file, JSON.stringify(raw)); console.log(clean < 2 ? 'NOT CLEAN (the clip is left as it was; the attempt is beside it, .tried.json)' : 'clean', gzipSync(JSON.stringify(raw)).length, 'bytes gzipped', Object.entries(r.low).map(([k, q]) => `${k} ${q[0].toFixed(3)}`).join(' '), ((Date.now() - T0) / 1000).toFixed(0) + 's');
}
