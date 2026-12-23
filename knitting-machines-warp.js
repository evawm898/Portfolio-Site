// Field Notes No. 05: warp knitting, on the same needles as everywhere else on the page.
//
// Every needle has a yarn of its own, from its own guide, and all of them knit at once. The guide of yarn j hangs between
// needles j and j + 1. In one row it lays its yarn round needle j, in the next round needle j + 1, and so on: single
// tricot, closed laps. Each row is the mirror image of the one before, and each yarn does what its neighbour does, so one
// yarn in one row was solved (tools/knitting-machines-proto/solve/warp.mjs) and all the others are copies of it.
import { P, HC, S45, HEIGHT, NEEDLE, slope, at, num } from './knitting-machines-yarn.js';

// ------------------------------------------------------------------------------------------------
// THE MACHINE, s: 0..1 over one row
// ------------------------------------------------------------------------------------------------
// a guide: a ring at the end of a rod. up: its height on the needles' scale; back, front: how far behind and in front of the
// needles it goes. The yarn comes through the ring from behind, turns round its lower edge and hangs free from `free` on
export const GUIDE = { up: 13.2, back: -5, front: 4.6, r: 1.05, w: 0.2, rod: 0.28, free: { u: -2.8, n: 0 }, path: [[-2.8, 0], [-2.3, 0.12], [-1.8, 0.5], [-1.25, 0.84], [-0.65, 0.84], [-0.15, 0.5], [0.25, 0], [0.6, -0.5], [1.1, -0.85], [2, -0.95]] };
export const WHEN = { up: [0, 0.2], in: [0.2, 0.31], over: [0.31, 0.42], out: [0.42, 0.53], down: [0.53, 0.77], back: [0.77, 0.91], under: [0.66, 0.9], pull: [0.79, 0.98] };
export const LOW = -5.6;                       // the needles draw less far than in a weft row: part of each yarn is its way over to the next needle
const part = (s, [a, b], e = 0.3) => slope((s - a) / (b - a), e);
export const barAt = s => s < WHEN.down[0] ? HEIGHT.REST + (HEIGHT.CLEAR - HEIGHT.REST) * part(s, WHEN.up) : s < WHEN.back[0] ? HEIGHT.CLEAR + (LOW - HEIGHT.CLEAR) * part(s, WHEN.down) : LOW + (HEIGHT.REST - LOW) * part(s, WHEN.back);
export const guideAt = s => ({ x: P / 2 - P * part(s, WHEN.over) + P * part(s, WHEN.under), u: GUIDE.up, n: GUIDE.back + (GUIDE.front - GUIDE.back) * (part(s, WHEN.in) - part(s, WHEN.out)) });
export const pullAt = s => HC * part(s, WHEN.pull);
export const at3 = (x, u, n) => [x, (u + n) * S45, (n - u) * S45];

// ------------------------------------------------------------------------------------------------
// THE FABRIC: n needles and the yarns that reach them, `courses` rows deep
// ------------------------------------------------------------------------------------------------
export class WarpKnit {
  constructor({ n = 7, courses = 6 } = {}) { Object.assign(this, { n, courses }); }       // (.warp: the clip, read with readScene)
  // t: how many rows have been made; the fraction is the row being made
  when(t) { const row = Math.floor(t + 1e-9), s = Math.max(0, t - row); return { t, row, s, u: barAt(s), odd: row % 2 !== 0 }; }
  // the needle that yarn j is on in row c
  needle(j, c) { return j + (c & 1); }
  needles(m) { const th = this.warp ? num(this.warp.th, m.s) : NEEDLE.SHUT; return Array.from({ length: this.n }, (_, k) => ({ id: 'F' + k, bed: 'F', x: k * P, u: m.u, th })); }
  guides(m) { const g = guideAt(m.s); return Array.from({ length: this.n + 1 }, (_, i) => ({ j: i - 1, x: (m.odd ? P - g.x : g.x) + (i - 1) * P, u: g.u, n: g.n })); }
  // which loops each needle has: { F0: [{ id, j (its yarn), c (its row), at }] }. (when they change place was read off the solved
  // yarn: solve/warp-pack.mjs)
  loops(m) {
    const on = {}, s = m.s, W = this.warp.stage; for (let k = 0; k < this.n; k++) { const l = on['F' + k] = []; if (s < W.off) l.push({ id: `${m.row - 1}.F${k}`, c: m.row - 1, j: k - (m.row - 1 & 1), at: s < W.leave ? 'hook' : s < W.behind ? 'latch' : s < W.back ? 'stem' : s < W.shut ? 'latch' : 'over' }); if (s >= W.laid) l.push({ id: `${m.row}.F${k}`, c: m.row, j: k - (m.row & 1), at: 'hook' }); } return on;
  }
  // yarn 0 in an even row, as a list of points from the oldest row up to its guide. marks: [row, from, to]
  one(m) {
    if (this.last && this.last.s === m.s) return this.last; const { t } = this.warp, pts = [], marks = [], dy = pullAt(m.s), put = (tr, s, row, f = null) => { const v = at(tr, s), a = Math.max(0, pts.length - 1); for (let i = pts.length ? 3 : 0; i < v.length; i += 3) pts.push(f ? f(v[i], v[i + 1], v[i + 2]) : [v[i], v[i + 1], v[i + 2]]); if (row != null) marks.push([row, a, pts.length - 1]); };
    for (let c = this.courses; c >= 4; c--) put(t.rest, 0, -c, (x, y, z) => [c % 2 ? P - x : x, y - (c - 4) * HC - dy, z]); for (const c of [3, 2, 1]) put(t['r' + c], m.s, -c);
    if (m.s < t.f1.k[0]) put(t.f0, m.s, 0); else { put(t.r0, m.s, 0); put(t.f1, m.s, 1); }
    const g = guideAt(m.s); for (let i = 1; i < GUIDE.path.length; i++) pts.push(at3(g.x, g.u + GUIDE.path[i][0], g.n + GUIDE.path[i][1])); for (let u = 3; u <= 7; u++) pts.push(at3(g.x, g.u + u, g.n - 0.95));
    return this.last = { s: m.s, pts, marks };
  }
  yarns(m) { const o = this.one(m); return Array.from({ length: this.n + 1 }, (_, i) => { const j = i - 1, pts = o.pts.map(([x, y, z]) => [(m.odd ? P - x : x) + j * P, y, z]); pts.marks = o.marks.map(([c, a, b]) => [`${m.row + c}.F${this.needle(j, m.row + c)}`, a, b]); return { j, pts }; }); }
}
