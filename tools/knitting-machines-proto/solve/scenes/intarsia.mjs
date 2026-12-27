// intarsia: two blocks of needles, each with its own carrier. The whole bed with the fabric's edges (the page's own plain fabric at rest,
// knitted by yarn A, which waits at the right). Yarn A keeps the right-hand block; yarn B is new, its end held in a gripper at the left, and
// takes the left-hand one. Each carrier knits its own needles, tucks on the first needle of the other block, and stops just past it:
// node scenes/intarsia.mjs out.json
import fs from 'node:fs'; import { Scene, save, ease } from '../scene.mjs'; import { evenN } from '../knit.mjs'; import { SEG } from '../sim.mjs';
import { readClip, Cloth, XA, HC, drop } from '../../../../knitting-machines-yarn.js'; import { P, EYE, onBed, offBed, BEDS } from '../rig.mjs'; import { Yarn } from '../sim.mjs'; import { H0 } from '../solve.mjs';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, E = process.env, n = +(E.N || 6), H = n / 2, PARK = 1.6, L = -PARK, R = n - 1 + PARK, STOP = +(E.STOP || 0.5), LOW = +(E.LOW || 1.3);
// (the two carriers run on two rails, either side of the middle of the gap and B's a little higher: far enough apart that neither eyelet
// touches the other's yarn where they pass)
const OFF = (E.OFF || '0,0.7,-1.15').split(',').map(Number), OFFA = (E.OFFA || '0,0,1.15').split(',').map(Number), sa = H - 1 - STOP, sb = H + STOP;      // (where A stops and waits, just past the needle it tucks on, and B: the tuck then has a leg on either side of its needle, like a loop at the fabric's edge. Stepped back to its own side, the carrier would lift the tuck off the needle the next time that needle rises)
const blockA = id => +id.slice(1) >= H, opA = id => id[0] !== 'F' ? '-' : blockA(id) ? 'K' : id === 'F' + (H - 1) ? 'T' : 'H', opB = id => id[0] !== 'F' ? '-' : !blockA(id) ? 'K' : id === 'F' + H ? 'T' : 'H';
// (the order is a machine's: the other yarn knits its first needle while this yarn's carrier still stands past that needle, so the tuck has a
// leg on either side of the needle and is cast off with the old loop. A tuck whose two legs both ran back into its own block would not be
// round the needle at all, and would fall off it as it rose)
const hold = op => id => op(id) === 'T' ? 'H' : op(id);
const passes = [{ d: -1, by: 'A', op: opA, from: R, to: sa, off: OFFA }, { d: 1, by: 'B', op: opB, from: L, to: sb, off: OFF },
  { d: 1, by: 'A', op: hold(opA), from: sa, to: R, off: OFFA }, { d: -1, by: 'B', op: hold(opB), from: sb, to: L, off: OFF }].slice(0, +(E.PASSES || 4));
// the page's plain fabric at rest
const raw = JSON.parse(fs.readFileSync(D + '../../../knitting-machines-data/plain.json')), page = new Cloth({ n, edged: true, courses: 12, passes: [{ d: -1 }] }); page.knit = readClip(raw.knit); page.edge = readClip(raw.edge);
const rest = {}; for (const y of page.yarns(page.when(0))) for (const [id, a, b] of y.pts.marks) rest[id] = evenN(y.pts.slice(a, b + 1).flat(), SEG);
const G0 = +(E.G0 || 0.4), G1 = +(E.G1 || 0.3), FREE = +(E.FREE || 3), tucked = new Set(passes.flatMap((p, i) => Array.from({ length: n }, (_, k) => 'F' + k).filter(id => p.op(id) === 'T').map(id => (i + 1) + '.' + id)));
// (a row's half towards the place where its yarn turns is not plain knitting: at the bed's edge, and at the edge of its block)
const sc = new Scene({ clip: D + 'clip-knit.json', n, passes, below: 5, free: FREE, start: (c, k) => rest[c + '.F' + k], carrier: { by: 'A', at: R, off: OFFA }, turn: +(E.TURN || 0.3), clamp: () => [(L - 0.9) * P, -1.2, -2.5],
  guide: (c, id, side) => { const k = +id.slice(1); if (c <= 0) return G0; if (tucked.has(c + '.' + id)) return 0; return (k === 0 && side < 0) || (k === n - 1 && side > 0) || (k === H - 1 && side > 0) || (k === H && side < 0) ? 0 : G1; }, hang: +(E.HANG || 0.015) });
// the take-down: each block's fabric goes down a course with every row that block knits; between them the fabric gives
const knits = (q, k) => q.op('F' + k) === 'K', wA = x => ease((x / P - (H - 1.5)) / 2), down = (t, x) => { const p = sc.pass(t); let a = 0, b = 0; for (const q of passes) { if (q.i > p.i) break; const g = q === p ? drop(q.d * (sc.X(p, t) - x / P)) : HC; if (q.by === 'A') a += g; else b += g; } const w = wA(x); return w * a + (1 - w) * b; };
// plain fabric at any moment: the rows from the start as they hung, lowered; a new row, as plain knitting has it at that needle
const EDGE = +(E.EDGE || 2);
sc.given = (c, k, t) => { const p = sc.pass(t);
  if (c <= 0) { const q = rest[c + '.F' + k]; if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i + 1] -= down(t, Math.max(EDGE, Math.min((n - 1) * P - EDGE, o[i]))); return o; }      // (the fabric's edge, with the turn from row to row, goes down in one piece)
  if (c > p.c0 + 1) return null; const now = c === p.c0 + 1; let age = 1; for (const q of passes) if (q.i >= c && q.i < p.i && knits(q, k)) age++;
  const on = now || knits(p, k), q = sc.plain.piece(now ? 0 : age, on ? p.d * (sc.X(p, t) - k) : XA, on ? p.d : 1); if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i] += k * P; return o; };
// the rows that are not solved stay as they were, and go down with the fabric
// (yarn B's held end gives as its block's fabric goes down: held where it was, it would keep the corner stitch from being drawn down at all)
const GIVE = +(E.GIVE || 1), tail = t => { const y = sc.open.B, a = sc.clamp(); if (y && y.id === 'yB') y.pin.set(0, [a[0], a[1] - GIVE * down(t, 0), a[2]]); };
sc.each = t => { tail(t); for (const y of sc.sim.yarns) for (const m of y.marks) { if (m.c > -FREE) continue; const q = sc.given(m.c, m.k, t); if (!q) continue; const N = m.b - m.a; for (let i = 0; i <= N; i++) { if (!y.given[m.a + i]) continue; const j = m.back ? N - i : i; y.put(m.a + i, [q[j * 3], q[j * 3 + 1], q[j * 3 + 2]]); } } };
// (yarn B's first stretch runs from the gripper to its first loop)
// (a tuck keeps the length it was laid with: it runs on up to its carrier, which stands still)
sc.want = m => m.op !== 'K' || (m.a === 0 && m.c === 2) ? null : sc.L0;
// (the take-down draws on the fabric: not on the end that runs to the gripper, nor on a row's last stretch beyond its needle, which runs up to the carrier)
// (nor on a tuck: in its hook it has nothing to do with the fabric, and once it is cast off the stitch that holds it takes it down. Drawn on,
// it would go on drawing yarn out of its carrier, which stands still)
const top = y => { const m = y.marks[y.marks.length - 1], k = m && m.op === 'T' ? y.marks[y.marks.length - 2] : null; return k && k.c > 0 ? k.b : m && m.c > 0 && m.op && !(y.todo || []).length ? m.a + Math.round((m.b - m.a) / 2) : Math.min(y.lock, y.n - 1); };
// (and on the rows that hung from the start more than on the new ones, which slide freely through their hooks: a steady pull there draws yarn from the carrier into the block's edge)
const NEW = +(E.NEW || 0.004), first = y => y.marks.find(m => m.c > 0)?.a ?? y.n;
// (and on the stitch at the fabric's corner as on old fabric: no neighbour beyond it draws it up into its hook)
const corner = y => y.marks.filter(m => m.c > 0 && m.k === 0 && m.op === 'K' && m.b <= top(y)).map(m => [y, m.a, m.b, sc.hang]);
sc.sim.hangs = () => sc.sim.yarns.flatMap(y => y.id === 'yB' ? [[y, y.marks[1]?.a ?? y.n, top(y), NEW], ...corner(y)] : [[y, 0, Math.min(first(y), top(y)), sc.hang], [y, first(y) + 1, top(y), NEW]]).filter(h => h[1] <= h[2]);
// yarn B is there from the start: from the gripper to its carrier, which waits at the left
{ const a = sc.clamp(), e = [L * P + OFF[0], EYE.y + OFF[1], EYE.z + OFF[2]], m = Math.max(2, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / H0)), q = []; for (let i = 0; i <= m; i++) for (let k = 0; k < 3; k++) q.push(a[k] + (e[k] - a[k]) * i / m);
  const y = new Yarn('yB', q, { lock: 0 }); y.rest.fill(-1); y.pin.set(0, a); y.marks = []; y.eye = e; y.todo = []; y.c = 2; y.d = 1; sc.sim.yarns.push(y); sc.open.B = y; }
// the needle that tucks is the last to take the yarn, and the carrier stops just past it: nothing else holds the yarn low there. While the hook
// comes down past it, the yarn is kept below the hook's point (a carrier's tip lays it against the stem)
sc.tug = (t, g) => { const { p, X } = sc.now, y = p.y; if (!y || !y.eye) return; for (const q of sc.needles) { const xi = sc.xi(q, p, X); if (sc.op(q, p) !== 'T' || xi < 0.1 || xi > 1.5) continue;
  for (const c of sc.sim.crossings(q)) { if (c.y !== y || c.i < y.lock - 2 || c.a > 0 || c.b < LOW) continue; const [, Y, Z] = onBed('F', q.x, q.u + c.a, LOW); for (const i of [c.i, c.i + 1]) g.push([y, i, 6, null, Y, Z]); } } };
// one leg of a tuck runs up to its carrier, which stands just past the needle: nothing draws it down, and it lies across the hook's way like
// a yarn being fed. Holding-down sinkers keep the tuck, and that leg where it passes the needle, at the edge of the bed while the needle rises
// through them and comes down again
{ const low = sc.tug, HOLD = +(E.HOLD || 0.4), HOLDW = +(E.HOLDW || 40), LEG = +(E.LEG || 30); sc.tug = (t, g) => { low(t, g); const { p, X } = sc.now; for (const q of sc.needles) { if (sc.op(q, p) !== 'K') continue; const xi = sc.xi(q, p, X); if (xi < -3.6 || xi > 0.3) continue;
  for (const name of tucked) { const [c, id] = name.split('.'); if (id === q.id && +c <= p.c0) { sc.hold(g, +c, id, q, { max: HOLD }, HOLDW, [-1.6, 1.6]);
    // (and the strand that runs on from the tuck up to its carrier, where it passes the needle: left to itself it lies across the hook's way like a yarn being fed)
    const [y, m] = sc.loop(+c, id); if (m) for (let i = Math.max(0, m.a - LEG); i <= Math.min(y.n - 1, m.b + LEG); i++) { if (i >= m.a && i <= m.b) continue; const [x, Y, Z] = y.at(i), dx = x - q.x, [a, b] = offBed('F', Y, Z); if (dx < -1.6 || dx > 1.6 || b < -0.2 || a <= HOLD) continue; const d = HOLD - a; g.push([y, i, HOLDW, null, Y + d * BEDS.F.u[0], Z + d * BEDS.F.u[1]]); } } } } }; }
// a needle that holds a tuck stands at rest with its hook inside the edge of the bed: the tuck cannot lift out of the open hook. Here it is
// kept up in the bend of the hook for the rest of its pass
{ const was = sc.tug, IN = +(E.IN || 0.3), HOLDT = +(E.HOLDT || 40); sc.tug = (t, g) => { was(t, g); const { p, X } = sc.now, y = p.y; if (!y) return; for (const q of sc.needles) {
  if (sc.op(q, p) !== 'T' || sc.xi(q, p, X) < 1.5) continue;
  for (const c of sc.sim.crossings(q)) { if (c.y !== y || c.a < -1.2 || c.a > 1.2 || c.b > 2.6) continue; const [, Y, Z] = onBed('F', q.x, q.u + IN, Math.min(c.b, 1.4)); for (const i of [c.i - 1, c.i, c.i + 1, c.i + 2]) if (i >= 0 && i < y.n) g.push([y, i, HOLDT, null, Y, Z]); } } }; }
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
