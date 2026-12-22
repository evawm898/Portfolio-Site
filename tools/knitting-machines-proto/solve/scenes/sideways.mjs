// a loop moves one needle to the right: front needle 2 hands it to the back bed, the back bed shifts one pitch, the back
// needle hands it on to front needle 3, which has a loop of its own; the bed goes home and a row is knitted. Needle 2 is
// empty and starts again, needle 3 knits both its loops: node scenes/sideways.mjs out.json
import { Scene, save } from '../scene.mjs'; import { NEEDLE as N } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, needles = [0, 1, 2, 3, 4, 5].map(k => ({ id: 'F' + k, bed: 'F', k })).concat([{ id: 'B2', bed: 'B', k: 2 }]);
const sc = new Scene({ clip: D + 'clip-knit.json', n: 6, needles, passes: [
  { d: 1, yarn: false, xb: 7.3, op: id => ({ F2: 'GIVE', B2: 'TAKE' })[id] }, { rack: [0, 1] },
  { d: -1, yarn: false, xb: 7.3, op: id => ({ B2: 'GIVE', F3: 'TAKE' })[id] }, { rack: [1, 0] }, { d: 1 }].slice(0, +(process.env.PASSES || 5)),
guide: (c, id, side) => id === 'F2' || id === 'F3' ? (c > 0 ? 0.3 : 0.1) : id === 'F1' ? (side < 0 ? 2 : 0.3) : side > 0 ? 2 : 0.3, hang: 0.015 });
const B2 = sc.needles.find(q => q.id === 'B2'), F2 = sc.needles[2], F3 = sc.needles[3]; B2.th = N.OPEN; sc.long(0, 'F2', +(process.env.LONG || 21.5));
// (empty hooks are kept open by a brush)
sc.each = (t, p) => { B2.free = p.i === 0 ? N.OPEN : null; F2.free = p.i >= 1 ? N.OPEN : null; };
sc.want = m => m.op !== 'K' ? null : m.id === 'F3' ? 20.6 : sc.L0;
sc.tug = (t, g) => { const { p, X } = sc.now; if (p.i === 0) { const x = sc.xi(F2, p, X); if (x > 1 && x < 5.6) sc.hold(g, 0, 'F2', F2, { min: 4.2 }, 8); }
  if (p.i === 2) { const x = sc.xi(B2, p, X); if (x > -3.6 && x < 0.2) sc.hold(g, 0, 'F2', B2, { max: 0.4 }, 6, [-1.6, 1.6]); if (x > 1 && x < 5.6) sc.hold(g, 0, 'F2', B2, { min: 4.2 }, 8); if (x > -1 && x < 6) sc.hold(g, 0, 'F3', F3, { max: 0.6 }, 6, [-1.6, 1.6]); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 5).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
