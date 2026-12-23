// a loop goes from the front bed to the back bed, and the next two rows knit it there: node scenes/transfer.mjs out.json
import { Scene, save, ease } from '../scene.mjs'; import { NEEDLE as N, RACK0 } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, needles = [0, 1, 2, 3, 4].map(k => ({ id: 'F' + k, bed: 'F', k })).concat([{ id: 'B2', bed: 'B', k: 2 }]);
const DONE = [23, 37, 99];          // (when the loops of a course have been knocked over)
const row = { op: id => ({ F2: '-', B2: 'K' })[id] };
const sc = new Scene({ clip: D + 'clip-knit.json', n: 5, needles, passes: [{ d: 1, yarn: false, xb: 7.3, op: id => ({ F2: 'GIVE', B2: 'TAKE' })[id] }, { d: -1, ...row }, { d: 1, ...row }].slice(0, +(process.env.PASSES || 3)), guide: (c, id, side, t) => c < 0 ? 2 : id === 'F2' ? 0 : (id === 'F1') === (side < 0) || t > DONE[c] ? 2 : 0.3, still: (c, id, t) => c > 0 ? 0 : 1 - ease((t - 2.7) / 1.5), hang: 0.015,
  // (it lies in the back needle's hook at 11.5; knocked over, at 22, it hangs half way between the stitch below it and that needle)
  shapes: (c, id, t) => id === 'B2' ? [[t > DONE[c] ? 1 : 0.3, 'B2']] : c === 0 && id === 'F2' ? [[(t < 21.5 ? 0.3 : 1) * ease((t - 11.5) / 1.5), 'B2', -RACK0 / 2 * ease((t - 21.5) / 1.5), 10]] : null });
const B2 = sc.needles.find(q => q.id === 'B2'); B2.th = N.OPEN; sc.each = (t, p) => { B2.free = p.yarn === false ? N.OPEN : null; };     // (an empty hook is kept open by a brush)
sc.long(0, 'F2', 21.5, 3, 5);
const F2 = sc.needles[2]; sc.tug = (t, g) => { const { p, X } = sc.now, xi = sc.xi(F2, p, X); if (p.yarn === false && xi > 1 && xi < 5.6) sc.hold(g, 0, 'F2', F2, { min: 4.2 }, 8);
  if (p.yarn !== false) { const x = sc.xi(B2, p, X); if (x > -3.6 && x < 0.2) for (const [c, id] of p.c0 ? [[p.c0, 'B2']] : [[0, 'F2']]) sc.hold(g, c, id, B2, { max: 0.4 }, 6, [-1.6, 1.6]); } };
// the slack evens out once the loop is over; and the back needle stands nearer to its neighbour on the right
sc.long(0, 'F2', 19.6, 12, 15, 21.5); sc.long(0, 'F2', 18.6, 21.5, 23.5, 19.6); sc.want = m => m.op !== 'K' ? null : sc.L0 + (m.id === 'F1' ? 0.45 : m.id === 'F3' ? -0.45 : 0);
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
