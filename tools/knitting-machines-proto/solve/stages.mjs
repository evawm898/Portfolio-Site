// when things happen to the loops on a needle, read off the page's own yarn, beside what the page says (STAGE in
// knitting-machines-yarn.js): node stages.mjs [clip=file.json]
// (to try a clip that is not in the page's folder yet). The page's loop maps change at those moments. LAID: the new yarn lies across the
// needle between its hook and the latch's rivet, so it cannot get out any more; CAUGHT: the same at a needle that tucks, which stands lower
import fs from 'node:fs'; import { Cloth, readClip, readScene, STAGE as S, NEEDLE as N, P, offBed } from '../../../knitting-machines-yarn.js';
const D = new URL('../../../knitting-machines-data/', import.meta.url), OTHER = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), rd = f => JSON.parse(fs.readFileSync(OTHER[f] || new URL(f + '.json', D))), pj = rd('plain'), PLAIN = { knit: readClip(pj.knit), edge: readClip(pj.edge) }, back = [...Array(7).keys()];
const cloth = (passes, clip = null, o = {}) => { const c = new Cloth({ n: 7, back, edged: true, courses: 6, passes, ...o }); Object.assign(c, PLAIN); if (clip) c.lay([{ clip: readScene(rd(clip)), k: 1 }]); return c; };
// where a loop's yarn crosses the plane of a needle: a, along the needle from the middle of its hook, b, out of the bed
const cross = (q, pts) => { const r = []; for (let i = 0; i < pts.length - 1; i++) { const u = pts[i][0] - q.x, v = pts[i + 1][0] - q.x; if ((u <= 0) === (v <= 0)) continue; const f = u / (u - v), [a, b] = offBed(q.bed, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * f); r.push({ a: a - q.u, b }); } return r; };
const loop = (ys, id) => { for (const y of ys) { const m = y.pts.marks.find(m => m[0] === id); if (m) return y.pts.slice(m[1], m[2] + 1); } return null; };
// step through a pass, x: the stage of the needle it is about; the first stage from `from` on at which `when` holds
const scan = (c, pass, id, when, from = -3.7, to = 7) => { const p = c.passes[pass], k = c.place(id, c.when(p.t0 + 1e-6)); for (let x = from; x <= to; x += 0.02) { const m = c.when(p.t0 + (p.d > 0 ? k + x - p.xa : c.n - 1 - p.xa - k + x)); if (m.p !== p) break; if (when({ m, q: Object.fromEntries(c.needles(m).map(q => [q.id, q])), ys: c.yarns(m) })) return +x.toFixed(2); } return null; };
// (above the stem; the loop's own legs hang below it)
const over = (q, pts) => cross(q, pts).filter(c => c.b > -0.8), gone = (q, pts) => over(q, pts).every(c => c.a > N.RO), last = l => l.sort((a, b) => b.b - a.b)[0], spoon = N.PIV.a - N.L - 0.4, inHook = l => l.some(c => Math.hypot(c.a, c.b - N.HB) < N.RI + 0.15), rows = [], say = (name, page, l) => rows.push([name, page, l]);
const knit = (label, c, pass, id, old, fresh) => {
  const at = f => scan(c, pass, id, ...f), o = s => loop(s.ys, old), n = s => loop(s.ys, fresh), top = -0.6;
  return { LEAVE: at([s => { const w = last(cross(s.q[id], o(s))); return w && w.a < -1.3; }]), BEHIND: at([s => { const w = last(cross(s.q[id], o(s))); return w && w.a < spoon; }]), LAID: at([s => cross(s.q[id], n(s) || s.ys[0].pts).some(c => c.a > N.PIV.a), top]), BACK: at([s => { const w = last(cross(s.q[id], o(s))); return w && w.a > spoon; }, top]), SHUT: at([s => s.q[id].th < N.SHUT + 0.12, top]), OFF: at([s => gone(s.q[id], o(s)), 0.9]) };
};
const plain = knit('knit', cloth([{ d: 1 }]), 0, 'F3', '0.F3', '1.F3'), edge = knit('edge', cloth([{ d: 1 }]), 0, 'F6', '0.F6', '1.F6'); for (const k of Object.keys(plain)) say(k, S[k], [['knit', plain[k]], ['at the edge', edge[k]]]);
// a hand-over, a -> b in pass i: each moment by the stage of the needle it is about. And at the end the loop has to lie in the
// new needle's hook, and nowhere on the old one: a loop that has slipped past the hook is a dropped stitch, however clear of everything it hangs
const T = { d: 1, yarn: false, xb: 7.3 }, hand = [], lost = [], give = (label, c, i, a, b, id) => {
  const at = (n, ...f) => scan(c, i, n, ...f), p = c.passes[i], m = c.when(p.t0 + p.span - 1e-6), q = Object.fromEntries(c.needles(m).map(q => [q.id, q])), l = loop(c.yarns(m), id);
  hand.push([label, { INSIDE: at(b, s => over(s.q[b], loop(s.ys, id)).some(c => c.a < 0), -1), FREE: at(a, s => gone(s.q[a], loop(s.ys, id)), 0.9), HOOKED: at(b, s => inHook(cross(s.q[b], loop(s.ys, id))), 2) }]); if (!inHook(cross(q[b], l)) || inHook(cross(q[a], l))) lost.push(`${label}: loop ${id} is not in the hook of ${b}`);
};
give('across', cloth([{ ...T, op: { F3: 'GIVE', B3: 'TAKE' } }, { d: -1, op: { F3: '-', B3: 'K' } }, { d: 1, op: { F3: '-', B3: 'K' } }], 'transfer'), 0, 'F3', 'B3', '0.F3');
{ const c = cloth([{ ...T, op: { F3: 'GIVE', B3: 'TAKE' } }, { rack: [0, 1] }, { ...T, d: -1, op: { B3: 'GIVE', F4: 'TAKE' } }, { rack: [1, 0] }, { d: 1 }], 'sideways'); give('one aside, across', c, 0, 'F3', 'B3', '0.F3'); give('one aside, back', c, 2, 'B3', 'F4', '0.F3'); }
{ const c = cloth([{ ...T, op: { F3: 'GIVE', U3: 'TAKE' } }, { d: 1, op: { F3: '-', U3: 'K' } }, { ...T, op: { U3: 'GIVE', F3: 'TAKE' } }], 'fourbed', { upper: true }); give('four beds, up', c, 0, 'F3', 'U3', '0.F3'); give('four beds, down', c, 2, 'U3', 'F3', '1.U3'); }
let caught = null;
{ const c = cloth([{ d: 1, op: { F3: 'T' } }, { d: -1 }], 'tuck'), m = c.when(c.passes[0].span - 1e-6); caught = scan(c, 0, 'F3', s => cross(s.q.F3, loop(s.ys, '1.F3') || s.ys[0].pts).some(c => c.a > N.PIV.a), -0.6); const q = c.needles(m).find(q => q.id === 'F3'), ys = c.yarns(m); for (const id of ['0.F3', '1.F3']) if (!inHook(cross(q, loop(ys, id)))) lost.push(`tuck: loop ${id} is not in the hook`); }
say('CAUGHT', S.CAUGHT, [['tuck', caught]]); for (const k of ['INSIDE', 'FREE', 'HOOKED']) say(k, S[k], hand.map(([n, o]) => [n, o[k]]));
let bad = 0; const TOL = 0.25;
for (const [k, page, l] of rows) { const off = l.filter(([, v]) => v == null || Math.abs(v - page) > TOL); bad += off.length; console.log(k.padEnd(7), String(page).padStart(6), ' ', l.map(([n, v]) => `${n} ${v}`).join(', '), off.length ? '  <- ' + off.map(q => q[0]).join(', ') : ''); }
for (const l of lost) console.log('LOST  ', l); console.log(bad || lost.length ? `${bad} moments are not where the page has them, ${lost.length} loops are not where they belong` : 'every moment is where the page has it, every loop on its needle'); process.exitCode = lost.length ? 2 : bad ? 1 : 0;
