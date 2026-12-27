// a polished scene -> the page's clip: node pack-scene.mjs scene-f.json out.json [tol] [skip]
// one track for each course at each needle it was made on ('course.needle'), one for the yarn on its way to the eyelet
// ('course~how many needles have theirs'), and each needle's latch. Stretches that never leave the plain clip by more
// than `skip` are left out: the page draws those from the plain clip.
import fs from 'node:fs'; import { read, base } from './scene.mjs'; import { P } from './rig.mjs'; import { evenN } from './knit.mjs'; import { track, curve } from './pack.mjs'; import { readClip, readScene, Cloth, evenly, SCENE_QUANTUM } from '../../../knitting-machines-yarn.js';
const [, , src, dst, tol = 0.03, skip = 0.06] = process.argv, { meta, frames } = read(src), D = new URL('.', import.meta.url).pathname, plain = new Cloth({ knit: readClip(JSON.parse(fs.readFileSync(D + 'clip-knit.json'))), n: meta.n, passes: meta.passes.map(({ d, yarn, xb, rack, span, op, sag, from, to }) => ({ d, yarn, xb, rack, span, sag, from, to, op: Object.fromEntries(Object.entries(op).filter(([id, o]) => id[0] === 'F' && o === 'H')) })) });
const TIGHT = (process.env.TIGHT || '').split(',').filter(Boolean), tolFor = name => TIGHT.some(q => name.startsWith(q)) ? +(process.env.FINE || 0.02) : +tol;     // (courses to keep closer: TIGHT=2.,2~)
const MMK = +(process.env.MMK || (meta.bare === 'whole' ? 52 : 34)),      // (the whole bed's loops are long, and lie in tight turns on a back needle: more points to each)
      MM = op => op === 'M' ? 14 : op === 'T' ? 22 : MMK, n = meta.n, last = n - 1, tr = new Map(), rows = {}, put = (name, t, q, M) => { let g = tr.get(name); if (!g) tr.set(name, g = { M, t: [], q: [] }); g.t.push(t); g.q.push(evenN(q, g.M - 1)); };
const cut = (y, i0, xb) => { for (let j = Math.floor(i0[0]); j < y.n - 1; j++) { const a = y.p[j * 3] - xb, b = y.p[j * 3 + 3] - xb; if (a * b <= 0 && j >= i0[0]) return [j, a / (a - b || 1)]; } return null; };
const part = (y, a, b) => { const q = [], pt = ([i, f]) => [0, 1, 2].map(c => y.p[i * 3 + c] + (f ? (y.p[i * 3 + 3 + c] - y.p[i * 3 + c]) * f : 0)); q.push(...pt(a)); for (let i = a[0] + 1; i <= b[0]; i++) if (i < b[0] || b[1] > 0) q.push(y.p[i * 3], y.p[i * 3 + 1], y.p[i * 3 + 2]); q.push(...pt(b)); return q; };
const rev = q => { const o = []; for (let i = q.length / 3 - 1; i >= 0; i--) o.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); return o; };
// the yarn on its way to the eyelet is one stretch until the next needle's part of it can be told apart; both names are
// kept for the moment at which that happens, so there is no jump from one to the other
const G = n - 1, before = new Map(), tails = [], inn = id => !!meta.bare || !(id === 'F0' || id === 'F' + last);      // (on bare needles the scene is the whole bed: its edge needles are its own)
for (const f of frames) for (const y of f.yarns) {
  if (y.fixed) continue; const c = y.c, back = (meta.passes[f.pass.p].yarn ? f.pass.d : y.d) < 0, turn = q => back ? rev(q) : q;
  for (const m of y.marks) if (inn(m.id)) { const q = part(y, [m.a, 0], [m.b, 0]); put(m.c + '.' + m.id, f.t, m.back ? rev(q) : q, MM(m.op)); }
  if (!y.todo) { if (before.has(y.id)) { const [j, a] = before.get(y.id), m = y.marks.find(m => m.c === c && m.a >= a - 1 && inn(m.id)); if (m) tails.push([c + '~' + j, f, part(y, [m.a, 0], [y.marks.filter(q => q.c === c && inn(q.id)).reduce((s, q) => Math.max(s, q.b), 0), 0]), true, y.d]); before.delete(y.id); } continue; }
  const cuts = [[y.lock, 0]]; let j = y.marks.filter(m => m.c === c && inn(m.id)).length; const j0 = j;
  for (let i = 0; i < y.todo.length; i++) { const a = cuts[cuts.length - 1], q = y.todo[i], nx = y.todo[i + 1], b = nx ? cut(y, a[1] ? [a[0] + 1, 0] : a, (q.x + nx.x) / 2) : y.cut ? [y.n - 1, 0] : null; if (!b) break; put(c + '.' + q.id, f.t, turn(part(y, a, b)), MM(q.op)); cuts.push(b); j++; }
  const end = [y.n - 1, 0], was = before.get(y.id), from = k => cuts[Math.max(0, k - j0)] || null;
  if (was && was[0] < j) { const k = was[0], m = y.marks.filter(m => m.c === c && inn(m.id))[k], a = k >= j0 ? from(k) : m && [m.a, 0]; if (a) tails.push([c + '~' + k, f, part(y, a, end), y.cut, y.d]); }
  const done = y.cut && cuts[cuts.length - 1][0] === y.n - 1; if (!done) { tails.push([c + '~' + j, f, part(y, cuts[cuts.length - 1], end), false, y.d]); before.set(y.id, [j, cuts[cuts.length - 1][0]]); } else before.delete(y.id);
}
// plain knitting there at that moment, as the page would draw it
// (where a carrier stops, the last needle's whole loop is on that stretch until it is made)
const long = name => { const [c, j] = name.split('~').map(Number), p = meta.passes.find(p => p.yarn && p.c0 === base(c) - 1); return !p || p.to != null && j === Object.entries(p.op).filter(([id, o]) => inn(id) && (o === 'K' || o === 'T')).length - 1; };
const given = (c, k, t, M) => { const m = plain.when(t), q = plain.hang(c, k, m); return q && evenly(q, M).flat(); };
// (a yarn whose carrier waits while another one knits keeps its own row's direction)
for (const [name, f, q, cutOff, yd] of tails) { const c = +name.split('~')[0], own = meta.passes.findIndex(p => p.yarn && p.c0 === base(c) - 1), back = (meta.passes[f.pass.p].yarn && (own < 0 || own === f.pass.p || !meta.passes[own].by) ? f.pass.d : yd) < 0; if (cutOff) { const g = given(c, back ? 0 : G, f.t, 40); if (g) q.push(...(back ? rev(g) : g).slice(3)); } put(name, f.t, back ? rev(q) : q, meta.bare === 'whole' ? 48 : long(name) ? 40 : 12); }      // (the whole bed's yarn waits on the last loop it made, round the hook: that stretch needs its points)
// CALM=0.06:33:33.7: the film smoothed over time from one moment to another, by that many needle pitches of the carriage's way: a yarn that
// swings on after its needle has stopped comes to rest with it. (While needles run, it would be drawn into them. Towards the beginning
// and the end of a stretch less and less, so that the next one still fits on)
const [CALM, T0, T1] = (process.env.CALM || '0:0:0').split(':').map(Number), calm = (t, q) => CALM ? q.map((v, i) => {
  if (t[i] < T0 || t[i] > T1) return v; let w = 1; const o = Float64Array.from(v); for (let h = 1; i - h >= 0 && i + h < q.length; h++) { const d = (t[i + h] - t[i - h]) / 2; if (d > 3 * CALM) break; const g = Math.exp(-0.5 * (d / CALM) ** 2); w += 2 * g; for (let j = 0; j < o.length; j++) o[j] += g * (q[i - h][j] + q[i + h][j]); } return o.map(x => x / w); }) : q;
const clip = { n, ...(meta.bare ? { bare: meta.bare } : {}), ...(meta.old ? { old: meta.old } : {}), needles: meta.needles, passes: meta.passes, t: {}, rows: {}, th: {} }; let bytes = 0; const left = [];
for (const [name, g] of tr) {
  // only from when it is there for good
  let from = 0; for (let i = 1; i < g.t.length; i++) if (frames.findIndex(f => f.t === g.t[i]) - frames.findIndex(f => f.t === g.t[i - 1]) > 1) from = i; const t = g.t.slice(from), q = calm(t, g.q.slice(from).map(v => Float64Array.from(v)));
  let best = track(t, q, tolFor(name), SCENE_QUANTUM), off = 0;
  if (name.includes('.')) {
    const [c, id] = name.split('.'); (clip.rows[c] ||= []).push(id); const k = +id.slice(1), op = +c > 0 ? meta.passes.find(p => p.yarn && p.c0 === base(+c) - 1).op[id] : 'K';
    if (id[0] === 'F' && op === 'K' && !meta.bare) {      // (on bare needles there is no plain fabric to keep a stretch as its difference from)
      const w = q.map((v, i) => { const b = given(+c, k, t[i], g.M); return b && v.map((x, h) => x - b[h]); });
      if (w.every(Boolean)) {
        // the runtime spreads its points evenly along the whole stretch: so does this
        if (+c <= 0 && w.every(v => { for (let h = 0; h < v.length; h += 3) if (Math.hypot(v[h], v[h + 1], v[h + 2]) > +skip) return false; return true; })) { left.push(name); continue; }
        const o = track(t, w, tolFor(name), SCENE_QUANTUM); if (o.d.length < best.d.length) { best = o; off = k; }
      }
    }
  }
  clip.t[name] = off ? { ...best, M: g.M, off } : { ...best, M: g.M };
}
const X = id => +id.slice(1) + (id[0] === 'F' ? 0 : 0.25); for (const c in clip.rows) clip.rows[c].sort((a, b) => X(a) - X(b));
for (const q of frames[0].needles) if (!q.given) clip.th[q.id] = curve(frames.map(f => f.t), frames.map(f => f.needles.find(v => v.id === q.id).th), 0.006);
fs.writeFileSync(dst, JSON.stringify(clip)); readScene(JSON.parse(fs.readFileSync(dst))); const { gzipSync } = await import('node:zlib'), z = fs.readFileSync(dst);
console.log(Object.keys(clip.t).length, 'tracks,', Object.values(clip.t).reduce((s, q) => s + q.k.length, 0), 'moments;', z.length, 'bytes,', gzipSync(z).length, 'gzipped;', Object.values(clip.t).filter(q => q.off).length, 'kept as differences; plain:', left.join(' ') || 'none', '| rows', JSON.stringify(clip.rows));
