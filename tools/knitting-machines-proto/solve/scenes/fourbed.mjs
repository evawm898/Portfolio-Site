// one reverse stitch on a four-bed machine: a front needle hands its loop to the back upper bed, the row is knitted (that
// stitch by the upper needle), and the new loop comes back down: node scenes/fourbed.mjs out.json
import { Scene, save, ease } from '../scene.mjs'; import { NEEDLE as N } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, needles = [0, 1, 2, 3, 4].map(k => ({ id: 'F' + k, bed: 'F', k })).concat([{ id: 'U2', bed: 'U', k: 2 }], [1, 2, 3].map(k => ({ id: 'B' + k, bed: 'B', k })));
const sc = new Scene({ clip: D + 'clip-knit.json', n: 5, needles, passes: [
  { d: 1, yarn: false, xb: 7.3, op: id => ({ F2: 'GIVE', U2: 'TAKE' })[id] }, { d: 1, op: id => ({ F2: '-', U2: 'K' })[id] },
  { d: 1, yarn: false, xb: 7.3, op: id => ({ U2: 'GIVE', F2: 'TAKE' })[id] }].slice(0, +(process.env.PASSES || 3)),
guide: (c, id, side) => c < 0 ? 2 : id === 'F2' ? 0 : (id === 'F1') === (side < 0) ? 2 : 0.3, still: (c, id, t) => c > 0 ? 0 : 1 - ease((t - 2.7) / 1.5), hang: 0.012,
  // (the upper needle knocks the old loop over at 22.8; the new one lies in the front needle's hook at 39.9)
  shapes: (c, id, t) => c === 0 && id === 'F2' ? [[ease((t - 22.8) / 1.5), 'F2*', 0, 10]] : id === 'U2' ? [[0.3 * ease((t - 39.9) / 1.5), 'F2']] : null });
const F2 = sc.needles[2], U2 = sc.needles[5]; U2.th = N.OPEN; sc.long(0, 'F2', 24.5, 2.7, 4.7); sc.long(0, 'F2', 19.6, 22.6, 25, 24.5);        // (that much to reach up there; back in the fabric it evens out)
sc.long(1, 'U2', 25.2, 30.8, 32.4, 24); sc.long(1, 'U2', 21.5, 35, 37.5, 25.2); sc.long(1, 'U2', 19.6, 39.5, 42, 21.5);
sc.want = m => m.op !== 'K' ? null : m.id === 'U2' ? 24 : sc.L0;
sc.each = (t, p) => { U2.free = p.i === 0 ? N.OPEN : null; F2.free = p.i ? N.OPEN : null; };     // (an empty hook is kept open by a brush)
sc.tug = (t, g) => { const { p, X } = sc.now, a = sc.xi(F2, p, X), b = sc.xi(U2, p, X);
  if (p.i === 0 && a > 1 && a < 5.6) sc.hold(g, 0, 'F2', F2, { min: 5 }, 8);
  if (p.i === 1 && b > -3.6 && b < 1.15) sc.hold(g, 0, 'F2', U2, { max: 0.5 }, 40, [-1.9, 1.9]);     // (the old loop is held back at the bed's edge, as a sinker does)
  if (p.i === 2) { if (b > -3.6 && b < 0.2) sc.hold(g, 1, 'U2', U2, { max: 0.4 }, 6, [-1.6, 1.6]); if (b > 1 && b < 5.6) sc.hold(g, 1, 'U2', U2, { min: 4.2 }, 8); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 4).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
