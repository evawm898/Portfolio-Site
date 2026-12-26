// casting on: eight bare needles. Pass 1 tucks every other needle, pass 2 the ones between, pass 3 knits them all.
// The yarn's end is held in a gripper beside the bed: node scenes/caston.mjs out.json
import { P, N, onBed, offBed } from '../rig.mjs'; import { Scene, save, ease } from '../scene.mjs';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, n = 8, PARK = 1.6, L = -PARK, Rr = n - 1 + PARK;
const some = odd => id => +id.slice(1) % 2 === odd ? 'T' : 'M';      // (page needles 2, 4, 6, 8 first: a row has to end on a needle that took the yarn, or the yarn has nothing to turn round)
const G = +(process.env.G || 1.5), GE = +(process.env.GE || 0.6), GR = +(process.env.GR || 1.5);      // (the last stitch of the row keeps up with the others: once its needle stands still, nothing else may move)
const sc = new Scene({ clip: D + 'clip-knit.json', n, bare: 2, turn: +(process.env.TURN || 1.2),      // (a row's last stretch runs on round the hook and well into the way back: the yarn slides through the hook a little as the next rows pull on it, and what lies in the hook stays that row's)
  guide: (c, id, side) => c < 3 ? 0 : id === 'F0' ? (side > 0 ? G : GE) : id === 'F7' ? (side < 0 ? G : GR) : G, clamp: () => [(L - 0.9) * P, -1.2, -2.5],
  passes: [{ d: 1, op: some(1), from: L, to: Rr }, { d: -1, op: some(0), from: Rr, to: L }, { d: 1, from: L, to: Rr }].slice(0, +(process.env.PASSES || 3)), hang: 0 });
// (a brush opens the latches of empty needles)
for (const q of sc.needles) { q.th = N.OPEN; q.free = N.OPEN; }
// a carrier's tip lays the yarn against the stem, under the hook. Here the eyelet stands a hair above the hooks, and on a needle whose
// neighbour is empty nothing else holds the yarn low: so while the hook comes down past it, the yarn is kept below the hook's point
const LOW = +(process.env.LOW || 1.3);
sc.tug = (t, g) => { const { p, X } = sc.now, y = p.y; if (!y || !y.eye) return; for (const q of sc.needles) { const xi = sc.xi(q, p, X); if (sc.op(q, p) === '-' || sc.op(q, p) === 'M' || xi < 0.1 || xi > 1.5) continue;
  for (const c of sc.sim.crossings(q)) { if (c.y !== y || c.i < y.lock - 2 || c.a > 0 || c.b < LOW) continue; const [, Y, Z] = onBed('F', q.x, q.u + c.a, LOW); for (const i of [c.i, c.i + 1]) g.push([y, i, 6, null, Y, Z]); } } };
// nothing draws the first loops down yet. Holding-down sinkers keep them at the edge of the bed while their needle rises through them
const low = sc.tug, HOLD = +(process.env.HOLD || 0.4); sc.tug = (t, g) => { low(t, g); const { p, X } = sc.now; if (p.i < 2) return; for (const q of sc.needles) { const xi = sc.xi(q, p, X); if (xi > -3.6 && xi < 0.3) for (const c of [1, 2]) sc.hold(g, c, q.id, q, { max: HOLD }, 6, [-1.6, 1.6]); } };
// (the yarn that turned at the edge needle is not a loop yet. The sinker beside that needle keeps it at the edge of the bed until the needle
// has drawn its first stitch through the turn)
const F1 = sc.needles[0], EDGE = onBed('F', F1.x - P / 2, +(process.env.EU || 0.2), 0.7); let pinned = null;
sc.each = (t, p, X) => { const y = sc.sim.yarns[0]; if (!y || p.i !== 2) return; const xi = sc.xi(F1, p, X);
  if (xi > 1.7) { if (pinned != null) { y.pin.delete(pinned.i); pinned = null; } return; } if (pinned === null) pinned = { i: y.lock, from: y.at(y.lock), t };
  const f = Math.min(1, (t - pinned.t) / 1.2), e = f * f * (3 - 2 * f); y.pin.set(pinned.i, pinned.from.map((v, k) => v + (EDGE[k] - v) * e)); };
// what a needle skips lies in front of its hook and below it, not on it (the sinkers see to that): then the needle rises over it, and the
// yarn of the two tuck rows ends up woven through the first knitted row, over one needle's stitch and under the next one's. That is what holds
// (where the yarn turns at the end of a row it goes through the last needle's hook, round the hook's side and back in front of it: that stretch too)
const FU = +(process.env.FU || 0.9), FB = +(process.env.FB || 0.2), sink = sc.tug; sc.tug = (t, g) => { sink(t, g); const { p, X } = sc.now, front = (y, i, q) => { const [x, Y, Z] = y.at(i), dx = Math.abs(x - q.x); if (dx > 1.3) return; const [u, b] = offBed('F', Y, Z); if (b < -0.3 || (u >= FU && b <= FB)) return; const [, Y1, Z1] = onBed('F', x, Math.max(u, FU), Math.min(b, FB)); g.push([y, i, 8 * (1 - dx / 1.3), null, Y1, Z1]); };
  for (const y of sc.sim.yarns) { for (const m of y.marks) { const q = sc.needles.find(q => q.id === m.id); if (q.u >= 2) continue; if (m.op === 'M') for (let i = m.a; i <= m.b; i++) front(y, i, q);
      // (the yarn that has turned at the end of row 1: past the hook it has gone through)
      else if (m.c === 1 && m.id === 'F7' && p.i > 0) { const c = sc.sim.crossings(q).filter(c => c.y === y && c.i >= m.a && c.i < m.b && c.a < 1.3 && c.b > 0.2).sort((a, b) => a.i - b.i)[0]; if (c) for (let i = c.i + 7; i <= m.b; i++) front(y, i, q); } }
    if (y.eye && p.y === y) for (const q of y.todo || []) if (sc.op(q, p) === 'M' && sc.xi(q, p, X) > 0.2) for (let i = y.lock; i < y.n - 1; i++) front(y, i, q); } };
// once a needle has knitted, the comb draws its stitch down a little
// (only while that needle goes back to rest: once the last needle stands still, so does the yarn)
sc.sim.hangs = () => { const { p, X } = sc.now, y = sc.sim.yarns[0], out = []; if (!y || p.i < 2) return out; for (const m of y.marks) { const xi = X - m.k; if (m.c < 3 && xi > 2.2 && xi < 3.3) out.push([y, Math.max(1, m.a), m.b, +(process.env.DOWN || 0.012) * ease((xi - 2.2) / 0.3) * ease((3.3 - xi) / 0.5)]); } return out; };
// (the next needles draw a loop's slack in while they knit: the last two have no such neighbours, and keep what they drew)
sc.want = m => m.op !== 'K' || m.k > 5 ? null : sc.L0;
// the row's last stitch: its needle is the last thing to move. From then on the half of it that runs on to the carrier stays as it lies
let stay = null; const last = sc.tug; sc.tug = (t, g) => { last(t, g); const { p, X } = sc.now, q = sc.needles[7]; if (p.i !== 2 || sc.xi(q, p, X) < 3.45) return; const [y, m] = sc.loop(3, 'F7'); if (!m) return;
  if (!stay) { const c = sc.sim.crossings(q).filter(c => c.y === y && c.i >= m.a && c.i < m.b && c.b > 0.2).sort((a, b) => b.a - a.a)[0]; if (!c) return; stay = { a: c.i + 1, p: Float64Array.from(y.p.subarray((c.i + 1) * 3, (y.lock + 1) * 3)) }; }
  for (let i = stay.a; i <= y.lock; i++) { const o = (i - stay.a) * 3; g.push([y, i, 20, stay.p[o], stay.p[o + 1], stay.p[o + 2]]); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
if (process.env.DEBUG) for (const q of sc.needles) console.log(q.id, 'u', q.u.toFixed(1), sc.sim.crossings(q).map(c => c.y.id + ':' + c.a.toFixed(2) + ',' + c.b.toFixed(2)).join('  '));
