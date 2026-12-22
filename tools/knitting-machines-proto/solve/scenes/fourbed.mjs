// one reverse stitch on a four-bed machine: a front needle hands its loop to the back upper bed, the row is knitted (that
// stitch by the upper needle), and the new loop comes back down: node scenes/fourbed.mjs out.json
import { Scene, save, ease } from '../scene.mjs'; import { NEEDLE as N } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, needles = [0, 1, 2, 3, 4].map(k => ({ id: 'F' + k, bed: 'F', k })).concat([{ id: 'U2', bed: 'U', k: 2 }], [1, 2, 3].map(k => ({ id: 'B' + k, bed: 'B', k })));
const LONG = +(process.env.LONG || 24.5), sc = new Scene({ clip: D + 'clip-knit.json', n: 5, needles, passes: [
  { d: 1, yarn: false, xb: 7.3, op: id => ({ F2: 'GIVE', U2: 'TAKE' })[id] }, { d: 1, op: id => ({ F2: '-', U2: 'K' })[id] },
  { d: 1, yarn: false, xb: 7.3, op: id => ({ U2: 'GIVE', F2: 'TAKE' })[id] }].slice(0, +(process.env.PASSES || 3)),
guide: (c, id, side) => id === 'F2' ? 0 : (id === 'F1') === (side < 0) ? 2 : 0.3, hang: 0.012 });
const F2 = sc.needles[2], U2 = sc.needles[5]; U2.th = N.OPEN; sc.long(0, 'F2', LONG);
sc.want = m => m.op !== 'K' ? null : m.id === 'U2' ? 24 : sc.L0;
sc.each = (t, p) => { U2.free = p.i === 0 ? N.OPEN : null; F2.free = p.i ? N.OPEN : null; };     // (an empty hook is kept open by a brush)
sc.tug = (t, g) => { const { p, X } = sc.now, a = sc.xi(F2, p, X), b = sc.xi(U2, p, X);
  if (p.i === 0 && a > 1 && a < 5.6) sc.hold(g, 0, 'F2', F2, { min: 5 }, 8);
  if (p.i === 1 && b > -3.6 && b < 1.15) sc.hold(g, 0, 'F2', U2, { max: 0.5 }, 40, [-1.9, 1.9]);     // (the old loop is held back at the bed's edge, as a sinker does)
  if (p.i === 2) { if (b > -3.6 && b < 0.2) sc.hold(g, 1, 'U2', U2, { max: 0.4 }, 6, [-1.6, 1.6]); if (b > 1 && b < 5.6) sc.hold(g, 1, 'U2', U2, { min: 4.2 }, 8); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 4).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
