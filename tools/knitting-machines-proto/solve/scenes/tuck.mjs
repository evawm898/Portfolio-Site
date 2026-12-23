// one needle tucks (or misses), then the whole row knits twice: node scenes/tuck.mjs T|M out.json
import { BEDS } from '../rig.mjs'; import { Scene, save, ease } from '../scene.mjs';
const [, , what = 'T', out] = process.argv, D = new URL('..', import.meta.url).pathname;
const sc = new Scene({ clip: D + 'clip-knit.json', n: 5, passes: [{ d: 1, op: id => id === 'F2' ? what : 'K' }, { d: -1 }, { d: 1 }].slice(0, +(process.env.PASSES || 2)), guide: (c, id, side) => id === 'F2' ? (c > 1 ? 0.6 : c === 0 ? 0 : 0.25) : (id === 'F1') === (side < 0) ? 2 : 0.4,
  still: (c, id, t) => c > 0 ? 0 : 1 - ease((t - 2.7) / 1.5) });      // (F2 starts to rise at 2.4 and is out at 4.4)
sc.want = m => m.op !== 'K' ? null : m.id === 'F2' && m.c === 2 ? 20.6 : sc.L0;
// two loops on one needle stay in the order they came onto it, like rings on a rod: the held loop nearer the bed, the tuck
// loop nearer the hook. (The hook has room for one to climb over the other, and nothing in the solver minds; then the tuck
// loop's head would end up on the wrong side of the held one's.) So wherever they come closer, along the needle, than they are thick, they are drawn apart
const q = sc.needles.find(q => q.id === 'F2'), APART = 0.86, U = BEDS.F.u, W = +(process.env.ORDER || 5);
if (what === 'T') sc.tug = (t, g) => {
  const [y0, held] = sc.loop(0, 'F2'), [y1, tuck] = sc.loop(1, 'F2'); if (!tuck) return; const on = sc.sim.crossings(q), at = (y, m) => on.filter(c => c.y === y && c.i >= m.a - 1 && c.i <= m.b).sort((a, b) => b.b - a.b)[0], a = at(y0, held), b = at(y1, tuck); if (!a || !b || a.a > 1.4) return;
  const d = a.a + APART - b.a; if (d <= 0) return; for (const [y, m, s] of [[y0, held, -0.5], [y1, tuck, 0.5]]) for (let i = m.a; i <= m.b; i++) { const [x, Y, Z] = y.at(i), dx = Math.abs(x - q.x); if (dx < 1.5) g.push([y, i, W * (1 - dx / 2), null, Y + s * d * U[0], Z + s * d * U[1]]); }
};
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 4).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
