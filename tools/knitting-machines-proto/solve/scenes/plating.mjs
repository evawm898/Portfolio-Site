// plating: two yarns go into every hook at once, from one carrier with two eyelets. The whole bed with the fabric's edges (the page's
// own plain fabric at rest), yarn A on its edge loop, yarn B new, its end held in a gripper beside the bed. Two rows:
// node scenes/plating.mjs out.json
import fs from 'node:fs'; import { Scene, save, ease, PLY, base } from '../scene.mjs'; import { evenN } from '../knit.mjs'; import { SEG } from '../sim.mjs';
import { readClip, Cloth, XA } from '../../../../knitting-machines-yarn.js'; import { P, BEDS } from '../rig.mjs';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, E = process.env, n = +(E.N || 5), PARK = 1.6, L = -PARK, R = n - 1 + PARK;
// (the second eyelet stands behind the first and a little higher: the two yarns come to the hook at two angles)
const OFF = (E.OFF || '0,0.7,-1').split(',').map(Number), plus = (from, to) => [{ by: 'B', from, to, off: OFF }];
const passes = [{ d: 1, by: 'A', from: L, to: R, plus: plus(L, R) }, { d: -1, by: 'A', from: R, to: L, plus: plus(R, L) }].slice(0, +(E.PASSES || 2));
// plain fabric as the page draws it, at every moment: the rows that hang from the start go down with the take-down
const raw = JSON.parse(fs.readFileSync(D + '../../../knitting-machines-data/plain.json')), page = new Cloth({ n, edged: true, courses: 12, passes: passes.map(({ d }) => ({ d })) }); page.knit = readClip(raw.knit); page.edge = readClip(raw.edge);
let seen = { t: -1, q: {} }; const old = t => { if (seen.t !== t) { seen = { t, q: {} }; for (const y of page.yarns(page.when(t))) if (y.c <= 0) for (const [id, a, b] of y.pts.marks) seen.q[id] = evenN(y.pts.slice(a, b + 1).flat(), SEG); } return seen.q; };
const G0 = +(E.G0 || 0.4), G1 = +(E.G1 || 0.3), GB = +(E.GB || 0.3), GE = +(E.GE || 0);
// (a new row's edge loop: its half towards the turn is not plain knitting, and is left to the solver)
const sc = new Scene({ clip: D + 'clip-knit.json', n, passes, below: 4, free: +(E.FREE || 2), start: (c, k) => old(0)[c + '.F' + k], carrier: { by: 'A', at: L }, turn: 1, clamp: () => [(L - 0.9) * P, -1.2, -2.5],
  guide: (c, id, side) => { const k = +id.slice(1), g = c <= 0 ? G0 : c >= PLY / 2 ? GB : G1; return c > 0 && (k === 0 ? side < 0 : k === n - 1 ? side > 0 : false) ? GE : g; }, hang: +(E.HANG || 0.015) });
// (plain fabric at any moment: the old rows from the page, edges and all; a new row, as plain knitting has it at that needle)
sc.given = (c, k, t) => { if (c <= 0) return old(t)[c + '.F' + k] || null; const p = sc.pass(t), y = p.yarn !== false, age = p.c0 + 1 - base(c); if (age < 0) return null; const q = sc.plain.piece(age, y ? p.d * (sc.X(p, t) - k) : XA, y ? p.d : 1); if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i] += k * P; return o; };
// the rows that are not solved stay plain fabric, and go down with it
sc.each = t => { for (const y of sc.sim.yarns) for (const m of y.marks) { if (m.c > -sc.freeRows) continue; const q = sc.given(m.c, m.k, t); if (!q) continue; const N = m.b - m.a; for (let i = 0; i <= N; i++) { if (!y.given[m.a + i]) continue; const j = m.back ? N - i : i; y.put(m.a + i, [q[j * 3], q[j * 3 + 1], q[j * 3 + 2]]); } } };
sc.freeRows = +(E.FREE || 2);
// (yarn B's first stretch runs from the gripper to its first loop: it keeps the length it was laid with)
sc.want = m => m.op !== 'K' || (m.c >= PLY / 2 && m.a === 0) ? null : sc.L0;
// (the take-down draws on the fabric, not on the end that runs to the gripper)
// (nor on the row's last stitch beyond its needle: that half runs up to the carrier until the next row turns it into the edge)
const top = y => { const m = y.marks[y.marks.length - 1]; return m && m.c > 0 && m.k === (m.back ? 0 : n - 1) ? m.a + Math.round((m.b - m.a) / 2) : Math.min(y.lock, y.n - 1); };
// (and on the rows that hung from the start more than on the new ones, which slide freely through their hooks: a steady pull there draws yarn from the carrier into the edge)
const NEW = +(E.NEW || 0.004), first = y => y.marks.find(m => m.c > 0)?.a ?? y.n;
sc.sim.hangs = () => sc.sim.yarns.flatMap(y => y.id === 'yB' ? [[y, y.marks[1]?.a ?? y.n, top(y), NEW]] : [[y, 0, Math.min(first(y), top(y)), sc.hang], [y, first(y) + 1, top(y), NEW]]).filter(h => h[1] <= h[2]);
// THE ORDER IN THE HOOK. A plating carrier's two eyelets, and the tension on each yarn, see to it that the two yarns come into every hook in
// the same order. In the hook they lie one above the other: here yarn B on top, under the hook's arm (nearer the needle's head), yarn A
// below it, against the stem. (Left to themselves, two yarns that reach the hook a millimetre apart ride over each other one way on one
// row and the other way on the next.) Wherever, in the hook, B is not a yarn's thickness above A, they are drawn apart
const APART = +(E.APART || 0.86), ORDER = +(E.ORDER || 5), NB = BEDS.F.n;
sc.tug = (t, g) => { const yA = sc.sim.yarns.find(y => y.id === 'yA'), yB = sc.sim.yarns.find(y => y.id === 'yB'); if (!yA || !yB || E.NOORDER) return;
  for (const q of sc.needles) { const on = sc.sim.crossings(q).filter(c => c.a > -2 && c.a < 1.6 && c.b > -0.2 && c.b < 3), newest = y => on.filter(c => c.y === y).sort((a, b) => b.i - a.i)[0], a = newest(yA), b = newest(yB); if (!a || !b || a.i < yA.start - 2) continue;
    const d = a.b + APART - b.b; if (d <= 0) continue; for (const [y, c, s] of [[yA, a, -0.5], [yB, b, 0.5]]) for (let i = Math.max(0, c.i - 7); i <= Math.min(y.n - 1, c.i + 8); i++) { const [x, Y, Z] = y.at(i), dx = Math.abs(x - q.x); if (dx < 1.5) g.push([y, i, ORDER * (1 - dx / 2), null, Y + s * d * NB[0], Z + s * d * NB[1]]); } } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
