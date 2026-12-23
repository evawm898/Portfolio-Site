// a loop moves one needle to the right: front needle 2 hands it to the back bed, the back bed shifts one pitch, the back
// needle hands it on to front needle 3, which has a loop of its own; the bed goes home and a row is knitted. Needle 2 is
// empty and starts again, needle 3 knits both its loops: node scenes/sideways.mjs out.json
import { Scene, save, ease } from '../scene.mjs'; import { NEEDLE as N } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, needles = [0, 1, 2, 3, 4, 5].map(k => ({ id: 'F' + k, bed: 'F', k })).concat([{ id: 'B2', bed: 'B', k: 2 }]);
const OVER = 5 + 7.3 + 3.7 + 2.4, LATE = OVER + 2.7, sc = new Scene({ clip: D + 'clip-knit.json', n: 6, needles, passes: [
  { d: 1, yarn: false, xb: 7.3, op: id => ({ F2: 'GIVE', B2: 'TAKE' })[id] }, { rack: [0, 1] },
  { d: -1, yarn: false, xb: 7.3, op: id => ({ B2: 'GIVE', F3: 'TAKE' })[id] }, { rack: [1, 0] }, { d: 1 }].slice(0, +(process.env.PASSES || 5)),
// (the loop that is handed over is free; needle 3's holds its own while that happens, or the yarn runs from one to the other)
guide: (c, id, side, t) => c < 0 ? 2 : id === 'F2' ? (c > 0 ? 0.3 : 0) : id === 'F3' ? (c > 0 || side < 0 || t > OVER ? 0.3 : 2) : id === 'F1' ? (side < 0 ? 2 : 0.3) : side > 0 ? 2 : 0.3,
// (it lies in the back needle's hook from 11.5 until that needle rises again, and in front needle 3's from 30 on)
shapes: (c, id, t) => c === 0 && id === 'F2' ? (t < OVER + 1 ? [[0.3 * ease((t - 11.5) / 1.5) * (1 - ease(t - OVER)), 'B2', 0, 10]] : [[0.2 * ease((t - 30) / 1.5), 'F3', 0, 9]]) : null,
// (needle 3's half of its loop away from needle 2 keeps its shape until the back bed comes with the other loop)
still: (c, id, t, side) => c > 0 ? 0 : 1 - ease((t - (id === 'F4' || id === 'F3' && side > 0 ? LATE : 2.7)) / 1.5), hang: 0.015 });
const B2 = sc.needles.find(q => q.id === 'B2'), F2 = sc.needles[2], F3 = sc.needles[3]; B2.th = N.OPEN; sc.long(0, 'F2', 21.5, 3, 5);
// (empty hooks are kept open by a brush)
sc.each = (t, p) => { B2.free = p.i === 0 ? N.OPEN : null; F2.free = p.i >= 1 ? N.OPEN : null; };
sc.want = m => m.op !== 'K' ? null : m.id === 'F3' ? 20.6 : sc.L0;
sc.tug = (t, g) => { const { p, X } = sc.now; if (p.i === 0) { const x = sc.xi(F2, p, X); if (x > 1 && x < 5.6) sc.hold(g, 0, 'F2', F2, { min: 4.2 }, 8); }
  if (p.i === 2) { const x = sc.xi(B2, p, X); if (x > -3.6 && x < 0.2) sc.hold(g, 0, 'F2', B2, { max: 0.4 }, 6, [-1.6, 1.6]); if (x > 1 && x < 5.6) sc.hold(g, 0, 'F2', B2, { min: 4.2 }, 8); if (x > -1 && x < 6) sc.hold(g, 0, 'F3', F3, { max: 0.6 }, 6, [-1.6, 1.6]); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 5).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
