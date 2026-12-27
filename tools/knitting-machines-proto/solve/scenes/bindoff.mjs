// binding off: the edge loop goes to the back bed, the back bed shifts one pitch, and the loop comes down on the next front needle, which
// has a loop of its own; that needle knits through both, and its new loop is the next to move. The whole bed with the fabric's edges (the
// page's own fabric at rest); the carrier waits beside the edge, its yarn on the edge loop: node scenes/bindoff.mjs out.json
import fs from 'node:fs'; import { Scene, save, ease } from '../scene.mjs'; import { evenN } from '../knit.mjs'; import { SEG } from '../sim.mjs';
import { NEEDLE as N, readClip, Cloth, XA } from '../../../../knitting-machines-yarn.js'; import { onBed, offBed, BEDS } from '../rig.mjs';
const UNDER = -(process.env.UNDER || 1.1), SINKMAX = +(process.env.SINKMAX || 1.5), GFADE = +(process.env.GFADE || 1.5), FLEX = +(process.env.FLEX || 0.8), CLEARX = +(process.env.CLEARX || 2.8), PINB = -(process.env.PINB || 1), LOW = +(process.env.LOW || 1.3), DOWN = -(process.env.DOWN || 0.8), SHO = +(process.env.SHO || 16.4);
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, n = +(process.env.N || 5), E = process.env;
const needles = Array.from({ length: n }, (_, k) => ({ id: 'F' + k, bed: 'F', k })).concat(Array.from({ length: n - 1 }, (_, k) => ({ id: 'B' + k, bed: 'B', k })));
// the passes, as the page has them
const passes = [], only = q => id => id[0] !== 'F' ? '-' : id === 'F' + q ? 'K' : 'M'; { let d = -1; const turn = () => (d = -d);
  for (let k = 0; k < n - 1; k++) { passes.push({ d: turn(), yarn: false, xb: 7.3, op: id => ({ ['F' + k]: 'GIVE', ['B' + k]: 'TAKE' })[id] }, { rack: [0, 1] }, { d: turn(), yarn: false, xb: 7.3, op: id => ({ ['B' + k]: 'GIVE', ['F' + (k + 1)]: 'TAKE' })[id] }, { rack: [1, 0] });
    const q = k + 1, to = turn(); passes.push({ d: to, op: only(q), ...(to > 0 ? { from: q - 2, to: Math.min(q + 3.5, n + 0.75) } : { from: Math.min(q + 2.5, n + 0.75), to: q - 1 }) }); } }
passes.length = Math.min(passes.length, +(E.PASSES || 99));
// the fabric at rest, from the page
const raw = JSON.parse(fs.readFileSync(D + '../../../knitting-machines-data/plain.json')), page = new Cloth({ n, edged: true, courses: 8, passes: [{ d: 1, from: -1, to: 3 }] }); page.knit = readClip(raw.knit); page.edge = readClip(raw.edge);
const rest = {}; for (const y of page.yarns(page.when(0))) for (const [id, a, b] of y.pts.marks) rest[id] = evenN(y.pts.slice(a, b + 1).flat(), SEG);
const P = i => passes[i] || { t0: 1e9 }, T = (k, j) => P(5 * k + j).t0, src = k => [k, 'F' + k], num = id => +id.slice(1);
// when needle j, in the pass in which it knits, is at stage xi (j >= 1)
const st = (i, j, xi) => { const p = P(i); return p.t0 - XA + (p.d > 0 ? j : n - 1 - j) + xi; }, when = (j, xi) => st(5 * (j - 1) + 4, j, xi);      // (st: front needle j at stage xi in pass i)
const sc = new Scene({ clip: D + 'clip-knit.json', n, needles, passes, below: 4, free: +(E.FREE || 1), start: (c, k) => rest[c + '.F' + k], carrier: { by: 'A', at: -1 }, turn: 1,
  // (a loop of the top row keeps its place until the stitch beside it begins; once it is knitted through, it hangs free)
  // (the edge loop's own place in the fabric keeps a hold on it: its feet stay there, and so does the end of it the chain starts from)
  guide: (c, id, side, t) => c > 0 ? 0 : c < 0 ? 0.3 : 0.3 * (1 - ease((t - (num(id) ? when(num(id), -1.5) : st(0, 0, +(E.G0 || -3.4))) + GFADE) / GFADE)),      // (it lets go by degrees: let go at once, the edge springs to where the solver would have it)
  still: (c, id, t, side) => { if (c > 0) return 0; const j = num(id); if (c < 0) return j && j < n - 1 ? 1 - ease((t - when(j, 0.5)) / 1.5) : 1;      // (the row below gives only when the loop above it is knitted through)
    return 1 - ease((t - (j === 0 ? st(0, 0, -3) : side < 0 ? st(5 * (j - 1), j - 1, -3) : st(5 * (j - 1) + 2, j, -3))) / 1.5); },
  // (the loop that moves lies in the back needle's hook, then in the next front needle's)
  shapes: (c, id, t) => { const k = num(id); if (c !== k || id[0] !== 'F') return null;
    // (a new loop sits in the hook that made it, as the take-down would have it, until it starts on its way)
    const own = k ? [[0.5 * ease((t - when(k, 2)) / 0.5) * (k < n - 1 ? 1 - ease((t - st(5 * k, k, -4.5)) / 1.5) : 1), id, 0, 9]] : []; if (k >= n - 1) return own; if (t < st(5 * k, k, -3)) return own; const tb = st(5 * k, k, 4.7), over = T(k, 2), tf = st(5 * k + 2, k + 1, 4.7), gone = 1 - ease(t - when(k + 1, -1.5));
    return t < over + 1 ? [[+(E.BW || 0.5) * ease((t - tb) / 1.6) * (1 - ease(t - over)), 'B' + k, 0, 12]] : gone > 0 ? [[0.2 * gone * ease((t - tf) / 1.6), 'F' + (k + 1), 0, 9]] : null; },
  hang: +(E.HANG || 0.015) });
const nd = id => sc.needles.find(q => q.id === id); for (let k = 0; k < n - 1; k++) nd('B' + k).th = N.OPEN;
// (empty hooks are kept open by a brush)
// (while no yarn is laid the carrier's tensioner holds its yarn: the stretch from the last loop to the eyelet keeps its length, a little slack,
// or the loop that moves would draw yarn in from the carrier and run off its needle)
// (and once a stitch is made: the take-down draws the old loops down over the new one, and the new one into its hook, not more yarn through the hook)
const held = (t, p) => p.i % 5 !== 4 || t > when(Math.floor(p.i / 5) + 1, +(E.MADE || 99)), SLACK = +(E.SLACK || 3), TAUT = +(E.TAUT || 1);      // (mm of slack over its whole length)
// (taut while the stitch it has just made settles; with a little slack once the loop starts on its way to the next needle)
const wait = (y, key, f) => { if (!y.waits) { y.waits = y.respace; y.respace = () => {}; } if (y.key === key) return; y.key = key; let L = 0; for (let i = y.lock; i < y.n - 1; i++) L += y.seg(i); const k = 1 + f / L; if (E.DEBUG) { let R = 0; for (let i = y.lock; i < y.n - 1; i++) R += y.rest[i]; const e = y.at(y.n - 1), b = y.at(y.lock); console.log('wait', key, 'len', L.toFixed(1), 'rest before', R.toFixed(1), 'straight', Math.hypot(e[0] - b[0], e[1] - b[1], e[2] - b[2]).toFixed(1), 'eye', e.map(v => v.toFixed(1)).join(',')); } for (let i = y.lock; i < y.n - 1; i++) y.rest[i] = Math.max(y.rest[i], y.seg(i) * k); }, go = y => { if (!y.waits) return; y.respace = y.waits; y.waits = null; y.key = null; for (let i = y.lock; i < y.n - 1; i++) y.rest[i] = -1; };
sc.each = (t, p) => { for (let k = 0; k < n - 1; k++) { { const B = nd('B' + k), x = p.i === 5 * k + 2 ? sc.xi(B, p, sc.now.X) : 0; B.free = p.i === 5 * k ? N.OPEN : !E.SHUT || p.i < 5 * k + 2 ? null : p.i > 5 * k + 2 ? N.SHUT : N.OPEN + (N.SHUT - N.OPEN) * ease((x + 0.6) / 1.4); } /* the back needle's latch is shut before it goes down with the loop on its stem: left to the yarn to shut, it chatters */ nd('F' + k).free = p.i >= 5 * k + 1 ? N.OPEN : null; }
  const y = sc.open.A; if (held(t, p)) { if (p.i % 5 === 4) wait(y, 'made' + p.i, TAUT); else wait(y, 'move' + Math.floor(p.i / 5), SLACK); y.tight = y.n - 1; } else go(y);
  // (and the foot of the last loop stays where it is, in the old loops it was drawn through: they grip the yarn. Without that the yarn that waits
  // runs into the loop as it is lifted, and what goes up the needle is a slack bight, not the loop)
  if (p.i % 5 !== 4 && !E.NOPIN) { if (y.foot !== y.lock) { let j = y.lock; while (j > y.lock - 45 && y.at(j - 1)[1] < y.at(j)[1] - 0.05) j--; y.foot = y.lock; const q = y.at(j).slice(0, 3); y.pin.set(j, q); let Y = q[1]; if (!E.NOSINK) while (Math.max(offBed('F', Y, q[2])[1], offBed('B', Y, q[2])[1]) > PINB && Y > q[1] - SINKMAX) Y -= 0.02; let X1 = q[0]; if (!E.NOSIDE) for (const f of sc.needles) if (f.bed === 'F' && q[0] - f.x > 0 && q[0] - f.x < CLEARX) X1 = f.x + CLEARX; (y.sinks ||= []).push({ q, j, x0: q[0], x1: X1, z: q[2], y0: q[1], y1: Y, t0: t }); } }
  // (a held foot is drawn down under both beds' needles by degrees, as the take-down does: left where the loop was made, it is in the way of the
  // needle that comes up beside it)
  // (and clear of the leaf of the needle beside it; and it gives a little towards the pull, as the loops that hold it do: held dead still, the yarn
  // kinks over it when its loop is drawn aside)
  for (const k of y.sinks || []) { const e = ease((t - k.t0) / 1.5), base = [k.x0 + (k.x1 - k.x0) * e, k.y0 + (k.y1 - k.y0) * e, k.z], a = y.at(k.j - 1), b = y.at(k.j + 1); let d = [0, 1, 2].map(c => ((a[c] + b[c]) / 2 - base[c]) * 0.7); const l = Math.hypot(...d); if (l > FLEX) d = d.map(v => v * FLEX / l);
    for (let c = 0; c < 3; c++) k.q[c] += (base[c] + d[c] - k.q[c]) * 0.2; } };      // (it stays held while the next stitch is made: that one takes its yarn from the carrier)      // (the foot: where the yarn that comes down from the carrier turns up into the loop)
{ const before = sc.sim.before; sc.sim.before = t => { before(t); if (held(t, sc.now.p)) sc.open.A.tight = sc.open.A.n - 1; }; }
const LONG = +(E.LONG || 21.5);
sc.long(0, 'F0', LONG, st(0, 0, -2.7), st(0, 0, -0.7), 17.3);
// (a new loop is one leg up from the loop before it and over the hook; the carrier's tensioner draws the rest back. It gets the length to
// reach the next needle when it moves)
// (a new loop's stretch of yarn starts at the foot of the loop before it, one needle away: that bar is part of its length)
const SHORT = +(E.SHORT || 19.5), SHORT2 = +(E.SHORT2 || 19.5), LONGK = +(E.LONGK || 26.5); sc.want = m => m.op !== 'K' ? null : m.c === 1 ? SHORT : SHORT2; for (let k = 1; k < n - 1; k++) { sc.long(k, 'F' + k, LONGK, st(5 * k, k, -3.4), st(5 * k, k, -0.7), k === 1 ? SHORT : SHORT2); sc.long(k, 'F' + k, +(E.LONGR || LONGK), T(k, 1), T(k, 2), LONGK); }      // (and what the shift of the back bed takes: the loop is drawn a needle to the side, its feet stay)
// (the take-down pulls on the fabric, not on the yarn that runs from it to the carrier)
// (and only on loops still on a needle: one that has been knitted through hangs from the new loop. A steady pull on it would fold it down
// over the row below and draw the chain after it)
sc.sim.hangs = t => { const y = sc.open.A, out = []; for (const m of y.marks) if (m.c === 0 ? t < when(Math.max(1, m.k), 2.2) : m.c > 0 && m.k < n - 1 && t > st(5 * m.k, m.k, -3.4) && t < when(m.k + 1, 2.2) && (E.RACKHANG || t < T(m.k, 1) - 0.5 || t > T(m.k, 2) + 0.5)) out.push([y, m.c ? Math.max(m.a, m.b - 48) : m.a, m.b, sc.hang]); return out; };      // (of a new loop, the loop itself: not the bar that leads to it)
sc.tug = (t, g) => { const { p, X } = sc.now, k = Math.floor(p.i / 5), j = p.i % 5, [c, id] = src(k), B = nd('B' + k), F = nd('F' + k), G = nd('F' + (k + 1));
  // (a hold comes on and goes off by degrees, while a needle moves: yarn does not move by itself)
  // (a loop that has been knitted through is off the needles: the take-down has drawn it down into the gap, under the plane of the front
  // needles and under that of the back ones. Nothing pulls on it here; it is only kept from lying on a needle)
  { const y = sc.open.A; for (const m of y.marks) { if (m.c < 0) continue; const q = m.c ? m.k + 1 : Math.max(1, m.k); if (q > n - 1) continue; const w = 3 * ease((t - when(q, 2.2)) / 1.2); if (w <= 0) continue;
    for (let i = m.a; i <= m.b; i++) { const [, Y, Z] = y.at(i); for (const bed of 'FB') { const [, b] = offBed(bed, Y, Z); if (b > DOWN) { const d = DOWN - b, B = BEDS[bed]; g.push([y, i, w, null, Y + d * B.n[0], Z + d * B.n[1]]); } } } } }
  // (the needle that gives goes all the way up: its shoulder takes the loop up with it, on the leaf, past where the other needle's line crosses
  // its own, so that the other needle's hook comes up under the loop's head and into the loop. Left at the bed's edge by the take-down, the
  // loop would be under that line, and the other needle would pass over it)
  const top = x => !E.NOSHO && x < 0.8 ? [-0.6, +(E.WIDE || 2.3)] : [-1.4, 0.9], lift = (q, x) => !E.NOSHO ? Math.max(q.u - SHO, x > 0.8 ? 4.2 : -99) : x > 0.8 ? 4.2 : -99, up = x => (x < 0.8 ? 16 : 8) * (!E.NOSHO ? 1 : ease((x - 0.8) / 1.2)) * (1 - ease((x - 4.6) / 1.2));
  // (and the leaf holds it wide: a loop knitted with the carrier going left has both its legs leaning left, and without this it sits on the
  // narrow end of the leaf, where the other needle's hook would come up outside it)
  const OPENX = +(E.OPENX || 2.1), wide = (q, x) => { const w = 10 * ease((x + 2) / 1) * (1 - ease((x - 2.2) / 1.2)); if (w <= 0 || E.NOWIDE) return; const [y, m] = sc.loop(c, id); if (!m) return; const sd = BEDS[q.bed].side;
    for (let i = m.a; i <= m.b; i++) { const [Xn, Y, Z] = y.at(i), dx = (Xn - q.x) * sd, [u, b] = offBed(q.bed, Y, Z); if (dx > 0.5 && dx < OPENX && b > -0.3 && u - q.u > -17 && u - q.u < -15) g.push([y, i, w, q.x + sd * OPENX, null, null]); } };
  /* the loop on the back needle has both its feet to one side, so one of its legs crosses the line of the front needle that comes up to take it: that leg is kept under the needle's path until the needle is up */
  const under = (q, x) => { const w = 8 * ease((x + 2.6) / 0.8) * (1 - ease((x - 0.5) / 0.5)); if (w <= 0 || E.NOUNDER) return; const [y, m] = sc.loop(c, id); if (!m) return; const Bd = BEDS[q.bed];
    for (let i = m.a; i <= m.b; i++) { const [Xn, Y, Z] = y.at(i), [u, b] = offBed(q.bed, Y, Z); if (Math.abs(Xn - q.x) > 0.8 || u > 10.6 || b < UNDER || b > 1.6) continue; const d = UNDER - b; g.push([y, i, w, null, Y + d * Bd.n[0], Z + d * Bd.n[1]]); } };
  /* as the needle that gave goes down, its shut hook passes under the loop, and the loop comes down behind the hook's tip by degrees, as over a long nose: let fall at once, it drops the hook's whole height in a moment */
  const NOSE = +(E.NOSE || 3), NOSEH = +(E.NOSEH || 3), nose = (q, x) => { const w = 8 * ease((x - 0.8) / 0.6) * (1 - ease((x - 5.2) / 0.7)); if (w <= 0 || !E.LETDOWN) return; const [y, m] = sc.loop(c, id); if (!m) return; const Bd = BEDS[q.bed], sd = Bd.side;
    for (let i = m.a; i <= m.b; i++) { const [Xn, Y, Z] = y.at(i), dx = (Xn - q.x) * sd, [u, b] = offBed(q.bed, Y, Z), r = u - q.u; if (dx < -0.7 || dx > 0.7 || r < -0.5 || r > NOSE + 0.5 || b < -0.2) continue; const want = 0.5 + (NOSEH - 0.5) * (1 - ease((r - 0.3) / NOSE)); if (b < want) { const d = want - b; g.push([y, i, w, null, Y + d * Bd.n[0], Z + d * Bd.n[1]]); } } };
  if (j === 0) { const x = sc.xi(F, p, X); if (x > -2.4 && x < 5.9) sc.hold(g, c, id, F, { min: lift(F, x) }, up(x), top(x)); wide(F, x); nose(F, x); }
  if (j === 2) { const x = sc.xi(B, p, X); if (x > -3.6 && x < -1.4) sc.hold(g, c, id, B, { max: 0.4 }, 6 * (1 - ease((x + 2.2) / 0.8)), [-1.6, 1.6]); if (x > -2.4 && x < 5.9) sc.hold(g, c, id, B, { min: lift(B, x) }, up(x), top(x)); wide(B, x); nose(B, x); under(G, sc.xi(G, p, X)); if (x > -1 && x < 6.2) sc.hold(g, 0, G.id, G, { max: 0.6 }, 6 * (1 - ease((x - 4.8) / 1.4)), [-1.6, 1.6]); }
  // (the needle comes up through both its loops: the take-down keeps them from riding up with it)
  // (a carrier's tip lays the yarn against the stem, under the hook: here it comes up from the last loop, and nothing else holds it low. While
  // the hook comes down past it, it is kept below the hook's point)
  if (j === 4) { const x = sc.xi(G, p, X), y = p.y; if (y && y.eye && x > 0.1 && x < 1.5) for (const c of sc.sim.crossings(G)) { if (c.y !== y || c.i < y.lock - 2 || c.a > 0 || c.b < LOW) continue; const [, Y, Z] = onBed('F', G.x, G.u + c.a, LOW); for (const i of [c.i, c.i + 1]) g.push([y, i, 6, null, Y, Z]); } }
  if (j === 4) { const x = sc.xi(G, p, X); if (x > -1.2 && x < 1.9) { const w = 6 * (1 - ease((x - 1.1) / 0.8)); sc.hold(g, 0, G.id, G, { max: 0.5 }, w, [-1.6, 1.6]); sc.hold(g, c, id, G, { max: 0.5 }, w, [-1.6, 1.6]); } } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
if (E.DEBUG) for (const q of sc.needles) { const c = sc.sim.crossings(q); if (c.length) console.log(q.id, 'u', q.u.toFixed(1), c.map(c => { const m = c.y.marks.find(m => c.i >= m.a && c.i < m.b); return (m ? m.c + '.' + m.id : c.y.id + '~') + ':' + c.a.toFixed(2) + ',' + c.b.toFixed(2); }).join(' ')); }
