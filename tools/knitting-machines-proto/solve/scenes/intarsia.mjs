// intarsia: two blocks of needles, each with its own carrier. The whole bed with the fabric's edges (the page's own plain fabric at rest,
// knitted by yarn A, which waits at the right). Yarn A keeps the right-hand block; yarn B is new, its end held in a gripper at the left, and
// takes the left-hand one. Each carrier knits its own needles, tucks on the first needle of the other block, and stops there:
// node scenes/intarsia.mjs out.json
import fs from 'node:fs'; import { Scene, save, ease } from '../scene.mjs'; import { evenN } from '../knit.mjs'; import { SEG } from '../sim.mjs';
import { readClip, Cloth, XA, HC, drop } from '../../../../knitting-machines-yarn.js'; import { P } from '../rig.mjs';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, E = process.env, n = +(E.N || 6), H = n / 2, PARK = 1.6, L = -PARK, R = n - 1 + PARK, STOP = +(E.STOP || 0.4);
// (the two carriers run on two rails: B's eyelet stands behind A's and a little higher, so one passes the other)
const OFF = (E.OFF || '0,0.7,-1').split(',').map(Number), sa = H - 1 - STOP, sb = H + STOP;      // (where A stops, left of the needle it tucks on; where B stops, right of the one it tucks on)
const blockA = id => +id.slice(1) >= H, opA = id => id[0] !== 'F' ? '-' : blockA(id) ? 'K' : id === 'F' + (H - 1) ? 'T' : 'H', opB = id => id[0] !== 'F' ? '-' : !blockA(id) ? 'K' : id === 'F' + H ? 'T' : 'H';
const passes = [{ d: -1, by: 'A', op: opA, from: R, to: sa }, { d: 1, by: 'B', op: opB, from: L, to: sb, off: OFF }, { d: 1, by: 'A', op: id => opA(id) === 'T' ? 'H' : opA(id), from: sa, to: R },
  { d: -1, by: 'A', op: opA, from: R, to: sa }, { d: -1, by: 'B', op: id => opB(id) === 'T' ? 'H' : opB(id), from: sb, to: L, off: OFF }].slice(0, +(E.PASSES || 5));
// the page's plain fabric at rest
const raw = JSON.parse(fs.readFileSync(D + '../../../knitting-machines-data/plain.json')), page = new Cloth({ n, edged: true, courses: 12, passes: [{ d: -1 }] }); page.knit = readClip(raw.knit); page.edge = readClip(raw.edge);
const rest = {}; for (const y of page.yarns(page.when(0))) for (const [id, a, b] of y.pts.marks) rest[id] = evenN(y.pts.slice(a, b + 1).flat(), SEG);
const G0 = +(E.G0 || 0.4), G1 = +(E.G1 || 0.3), FREE = +(E.FREE || 3), tucked = new Set(passes.flatMap((p, i) => Array.from({ length: n }, (_, k) => 'F' + k).filter(id => p.op(id) === 'T').map(id => (i + 1) + '.' + id)));
// (a row's half towards the place where its yarn turns is not plain knitting: at the bed's edge, and at the edge of its block)
const sc = new Scene({ clip: D + 'clip-knit.json', n, passes, below: 5, free: FREE, start: (c, k) => rest[c + '.F' + k], carrier: { by: 'A', at: R }, turn: +(E.TURN || 0.3), clamp: () => [(L - 0.9) * P, -1.2, -2.5],
  guide: (c, id, side) => { const k = +id.slice(1); if (c <= 0) return G0; if (tucked.has(c + '.' + id)) return 0; return (k === 0 && side < 0) || (k === n - 1 && side > 0) || (k === H - 1 && side > 0) || (k === H && side < 0) ? 0 : G1; }, hang: +(E.HANG || 0.015) });
// the take-down: each block's fabric goes down a course with every row that block knits; between them the fabric gives
const knits = (q, k) => q.op('F' + k) === 'K', wA = x => ease((x / P - (H - 1.5)) / 2), down = (t, x) => { const p = sc.pass(t); let a = 0, b = 0; for (const q of passes) { if (q.i > p.i) break; const g = q === p ? drop(q.d * (sc.X(p, t) - x / P)) : HC; if (q.by === 'A') a += g; else b += g; } const w = wA(x); return w * a + (1 - w) * b; };
// plain fabric at any moment: the rows from the start as they hung, lowered; a new row, as plain knitting has it at that needle
sc.given = (c, k, t) => { const p = sc.pass(t);
  if (c <= 0) { const q = rest[c + '.F' + k]; if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i + 1] -= down(t, o[i]); return o; }
  if (c > p.c0 + 1) return null; const now = c === p.c0 + 1; let age = 1; for (const q of passes) if (q.i >= c && q.i < p.i && knits(q, k)) age++;
  const on = now || knits(p, k), q = sc.plain.piece(now ? 0 : age, on ? p.d * (sc.X(p, t) - k) : XA, on ? p.d : 1); if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i] += k * P; return o; };
// the rows that are not solved stay as they were, and go down with the fabric
sc.each = t => { for (const y of sc.sim.yarns) for (const m of y.marks) { if (m.c > -FREE) continue; const q = sc.given(m.c, m.k, t); if (!q) continue; const N = m.b - m.a; for (let i = 0; i <= N; i++) { if (!y.given[m.a + i]) continue; const j = m.back ? N - i : i; y.put(m.a + i, [q[j * 3], q[j * 3 + 1], q[j * 3 + 2]]); } } };
// (yarn B's first stretch runs from the gripper to its first loop, and a tuck is as long as it was laid)
sc.want = m => m.op !== 'K' || (m.a === 0 && m.c === 2) ? null : sc.L0;
// (the take-down draws on the fabric: not on the end that runs to the gripper, nor on a row's last stretch beyond its needle, which runs up to the carrier)
const top = y => { const m = y.marks[y.marks.length - 1]; return m && m.c > 0 && m.op && !(y.todo || []).length ? m.a + Math.round((m.b - m.a) / 2) : Math.min(y.lock, y.n - 1); };
sc.sim.hangs = () => sc.sim.yarns.map(y => [y, y.id === 'yB' ? (y.marks[1]?.a ?? y.n) : 0, top(y), sc.hang]).filter(h => h[1] <= h[2]);
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
