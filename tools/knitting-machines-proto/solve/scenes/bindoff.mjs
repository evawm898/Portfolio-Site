// binding off: the edge loop goes to the back bed, the back bed shifts one pitch, and the loop comes down on the next front needle, which
// has a loop of its own; that needle knits through both, and its new loop is the next to move. The whole bed with the fabric's edges (the
// page's own fabric at rest); the carrier waits beside the edge, its yarn on the edge loop: node scenes/bindoff.mjs out.json
import fs from 'node:fs'; import { Scene, save, ease } from '../scene.mjs'; import { evenN } from '../knit.mjs'; import { SEG } from '../sim.mjs';
import { NEEDLE as N, readClip, Cloth, XA } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, n = +(process.env.N || 5), E = process.env;
const needles = Array.from({ length: n }, (_, k) => ({ id: 'F' + k, bed: 'F', k })).concat(Array.from({ length: n - 1 }, (_, k) => ({ id: 'B' + k, bed: 'B', k })));
// the passes, as the page has them
const passes = [], only = q => id => id[0] !== 'F' ? '-' : id === 'F' + q ? 'K' : 'M'; { let d = -1; const turn = () => (d = -d);
  for (let k = 0; k < n - 1; k++) { passes.push({ d: turn(), yarn: false, xb: 7.3, op: id => ({ ['F' + k]: 'GIVE', ['B' + k]: 'TAKE' })[id] }, { rack: [0, 1] }, { d: turn(), yarn: false, xb: 7.3, op: id => ({ ['B' + k]: 'GIVE', ['F' + (k + 1)]: 'TAKE' })[id] }, { rack: [1, 0] });
    const q = k + 1, to = turn(); passes.push({ d: to, op: only(q), ...(to > 0 ? { from: q - 2, to: q + 2 } : { from: q + 1, to: q - 1 }) }); } }
passes.length = Math.min(passes.length, +(E.PASSES || 99));
// the fabric at rest, from the page
const raw = JSON.parse(fs.readFileSync(D + '../../../knitting-machines-data/plain.json')), page = new Cloth({ n, edged: true, courses: 8, passes: [{ d: 1, from: -1, to: 3 }] }); page.knit = readClip(raw.knit); page.edge = readClip(raw.edge);
const rest = {}; for (const y of page.yarns(page.when(0))) for (const [id, a, b] of y.pts.marks) rest[id] = evenN(y.pts.slice(a, b + 1).flat(), SEG);
const P = i => passes[i] || { t0: 1e9 }, T = (k, j) => P(5 * k + j).t0, src = k => [k, 'F' + k], num = id => +id.slice(1);
// when needle j, in the pass in which it knits, is at stage xi (j >= 1)
const when = (j, xi) => { const p = P(5 * (j - 1) + 4); return p.t0 - XA + (p.d > 0 ? j : n - 1 - j) + xi; };
const sc = new Scene({ clip: D + 'clip-knit.json', n, needles, passes, below: 4, free: +(E.FREE || 1), start: (c, k) => rest[c + '.F' + k], carrier: { by: 'A', at: -1 }, turn: 1,
  // (a loop of the top row keeps its place until the stitch beside it begins; once it is knitted through, it hangs free)
  // (the edge loop's own place in the fabric keeps a hold on it: its feet stay there, and so does the end of it the chain starts from)
  guide: (c, id, side, t) => c > 0 ? 0 : c < 0 || !num(id) || t < when(num(id), -1.5) ? 0.3 : 0,
  still: (c, id, t, side) => { if (c > 0) return 0; const j = num(id); if (c < 0) return j && j < n - 1 ? 1 - ease((t - when(j, 0.5)) / 1.5) : 1;      // (the row below gives only when the loop above it is knitted through)
    return 1 - ease((t - (j === 0 ? 2.7 : side < 0 ? T(j - 1, 0) + 2.7 : T(j - 1, 2) + 2.7)) / 1.5); },
  // (the loop that moves lies in the back needle's hook, then in the next front needle's)
  shapes: (c, id, t) => { const k = num(id); if (c !== k || id[0] !== 'F' || k >= n - 1) return null; const tb = T(k, 0) + 3.7 + k + 5.8, over = T(k, 2), tf = over - XA + (n - 2 - k) + 5.9, gone = 1 - ease(t - when(k + 1, -1.5));
    return t < over + 1 ? [[0.3 * ease((t - tb) / 1.5) * (1 - ease(t - over)), 'B' + k, 0, 10]] : gone > 0 ? [[0.2 * gone * ease((t - tf) / 1.5), 'F' + (k + 1), 0, 9]] : null; },
  hang: +(E.HANG || 0.015) });
const nd = id => sc.needles.find(q => q.id === id); for (let k = 0; k < n - 1; k++) nd('B' + k).th = N.OPEN;
// (empty hooks are kept open by a brush)
// (while no yarn is laid the carrier's tensioner holds its yarn: the stretch from the last loop to the eyelet keeps its length, a little slack,
// or the loop that moves would draw yarn in from the carrier and run off its needle)
// (and once a stitch is made: the take-down draws the old loops down over the new one, and the new one into its hook, not more yarn through the hook)
const held = (t, p) => p.yarn === false || t > when(Math.floor(p.i / 5) + 1, +(E.MADE || 99)), SLACK = +(E.SLACK || 1.3), TAUT = +(E.TAUT || 1.05);
// (taut while the stitch it has just made settles; with a little slack once the loop starts on its way to the next needle)
const wait = (y, key, f) => { if (!y.waits) { y.waits = y.respace; y.respace = () => {}; } if (y.key === key) return; y.key = key; for (let i = y.lock; i < y.n - 1; i++) y.rest[i] = Math.max(y.rest[i], y.seg(i) * f); }, go = y => { if (!y.waits) return; y.respace = y.waits; y.waits = null; y.key = null; for (let i = y.lock; i < y.n - 1; i++) y.rest[i] = -1; };
sc.each = (t, p) => { for (let k = 0; k < n - 1; k++) { nd('B' + k).free = p.i === 5 * k ? N.OPEN : null; nd('F' + k).free = p.i >= 5 * k + 1 ? N.OPEN : null; }
  const y = sc.open.A; if (held(t, p)) { if (p.yarn !== false) wait(y, 'made' + p.i, TAUT); else if (p.i % 5 === 0) wait(y, 'move' + p.i, SLACK); y.tight = y.n - 1; } else go(y); };
{ const before = sc.sim.before; sc.sim.before = t => { before(t); if (held(t, sc.now.p)) sc.open.A.tight = sc.open.A.n - 1; }; }
sc.long(0, 'F0', 21.5, 3, 5, 17.3);
// (a new loop is one leg up from the loop before it and over the hook; the carrier's tensioner draws the rest back. It gets the length to
// reach the next needle when it moves)
const SHORT = +(E.SHORT || 14), SHORT2 = +(E.SHORT2 || 17), LONG = +(E.LONG || 21.5); sc.want = m => m.op !== 'K' ? null : m.c === 1 ? SHORT : SHORT2; for (let k = 1; k < n - 1; k++) sc.long(k, 'F' + k, LONG, T(k, 0) + 3, T(k, 0) + 5, k === 1 ? SHORT : SHORT2);
// (the take-down pulls on the fabric, not on the yarn that runs from it to the carrier)
sc.sim.hangs = () => [[sc.open.A, sc.top[0], sc.top[1], sc.hang]];
sc.tug = (t, g) => { const { p, X } = sc.now, k = Math.floor(p.i / 5), j = p.i % 5, [c, id] = src(k), B = nd('B' + k), F = nd('F' + k), G = nd('F' + (k + 1));
  if (j === 0) { const x = sc.xi(F, p, X); if (x > 1 && x < 5.6) sc.hold(g, c, id, F, { min: 4.2 }, 8); }
  if (j === 2) { const x = sc.xi(B, p, X); if (x > -3.6 && x < 0.2) sc.hold(g, c, id, B, { max: 0.4 }, 6, [-1.6, 1.6]); if (x > 1 && x < 5.6) sc.hold(g, c, id, B, { min: 4.2 }, 8); if (x > -1 && x < 6) sc.hold(g, 0, G.id, G, { max: 0.6 }, 6, [-1.6, 1.6]); }
  // (the needle comes up through both its loops: the take-down keeps them from riding up with it)
  if (j === 4) { const x = sc.xi(G, p, X); if (x > -1.2 && x < 1.9) { sc.hold(g, 0, G.id, G, { max: 0.5 }, 6, [-1.6, 1.6]); sc.hold(g, c, id, G, { max: 0.5 }, 6, [-1.6, 1.6]); } } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
if (E.DEBUG) for (const q of sc.needles) { const c = sc.sim.crossings(q); if (c.length) console.log(q.id, 'u', q.u.toFixed(1), c.map(c => { const m = c.y.marks.find(m => c.i >= m.a && c.i < m.b); return (m ? m.c + '.' + m.id : c.y.id + '~') + ':' + c.a.toFixed(2) + ',' + c.b.toFixed(2); }).join(' ')); }
