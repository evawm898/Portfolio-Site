// a loop goes from the front bed to the back bed, and the next two rows knit it there: node scenes/transfer.mjs out.json
import { Scene, save } from '../scene.mjs'; import { NEEDLE as N } from '../../../../knitting-machines-yarn.js';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, needles = [0, 1, 2, 3, 4].map(k => ({ id: 'F' + k, bed: 'F', k })).concat([{ id: 'B2', bed: 'B', k: 2 }]);
const row = { op: id => ({ F2: '-', B2: 'K' })[id] };
const sc = new Scene({ clip: D + 'clip-knit.json', n: 5, needles, passes: [{ d: 1, yarn: false, xb: 7.3, op: id => ({ F2: 'GIVE', B2: 'TAKE' })[id] }, { d: -1, ...row }, { d: 1, ...row }].slice(0, +(process.env.PASSES || 3)), guide: (c, id, side) => id === 'F2' ? 0 : (id === 'F1') === (side < 0) ? 2 : 0.3, hang: 0.015 });
const B2 = sc.needles.find(q => q.id === 'B2'); B2.th = N.OPEN; sc.each = (t, p) => { B2.free = p.yarn === false ? N.OPEN : null; };     // (an empty hook is kept open by a brush)
sc.long(0, 'F2', +(process.env.LONG || 21.5));
const F2 = sc.needles[2]; sc.tug = (t, g) => { const { p, X } = sc.now, xi = sc.xi(F2, p, X); if (p.yarn === false && xi > 1 && xi < 5.6) sc.hold(g, 0, 'F2', F2, { min: 4.2 }, 8);
  if (p.yarn !== false) { const x = sc.xi(B2, p, X); if (x > -3.6 && x < 0.2) for (const [c, id] of p.c0 ? [[p.c0, 'B2']] : [[0, 'F2']]) sc.hold(g, c, id, B2, { max: 0.4 }, 6, [-1.6, 1.6]); } };
// the slack evens out once the loop is over
const each = sc.each; sc.each = (t, p, X) => { each(t, p, X); if (t > 12 && t < 15) { const y = sc.sim.yarns.find(v => v.c === 0), m = y.marks.find(v => v.id === 'F2'), f = (t - 12) / 3; y.span(m.a, m.b, 21.5 + (19.9 - 21.5) * f); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments');
