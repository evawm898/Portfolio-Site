// a short row: needles 0 to 3 hold their loops while 4 to 7 knit a row and turn back; then all of them knit. The fabric is
// two rows longer on one side of the border than on the other: every course below gives a little, so all of them but the
// lowest are solved: node scenes/hold.mjs out.json
import { Scene, save, ease } from '../scene.mjs';
const [, , out] = process.argv, D = new URL('..', import.meta.url).pathname, held = id => +id.slice(1) < 4, part = { op: id => held(id) ? 'H' : 'K', sag: { from: 1, to: 6, by: 0.4, low: -5 } };
const sc = new Scene({ clip: D + 'clip-knit.json', n: 8, below: 5, free: 5, passes: [{ d: -1, ...part, to: 2.4 }, { d: 1, ...part, from: 2.4 }, { d: -1 }].slice(0, +(process.env.PASSES || 3)),
  guide: (c, id, side) => { const k = +id.slice(1); if (k === 1) return side < 0 ? 2 : 0.4; if (k === 6) return side > 0 ? 2 : 0.4; if (c < 0) return c === -1 && (k === 3 || k === 4) ? 0.8 : 1.6; if (c === 0) return k === 3 ? (side < 0 ? 0.2 : 0.06) : k === 4 ? (side < 0 ? 0.06 : 0.2) : 0.3; return c < 3 && k === 4 && side < 0 ? 0 : 0.25; },
  // needle 4, the last to knit, starts to rise at 3.4; the loop beside it gives it a little yarn, and only when the row has gone down on
  // that side (from 9.8 on) is the rest of the fabric drawn after it
  still: (c, id, t, side) => c > 0 ? 0 : c < 0 ? 1 - ease((t - 8) / 5) : id > 'F3' ? 1 - ease((t - 3.7) / 1.5) : id === 'F3' ? 1 - ease((t - 3.7) / (side > 0 ? 1.5 : 6)) : 1 - ease((t - 8) / 6) });
sc.sim.hangs = () => sc.sim.yarns.flatMap(y => y.hold ? [] : [[y, 0, Math.min(y.lock, y.n - 1), y.c === 0 ? 0.004 : 0.01]]);      // (yarn slides freely here: a steady pull on the topmost row would draw its floats out)
sc.want = m => m.op !== 'K' ? null : m.id === 'F4' && m.c === 2 ? sc.L0 + 2.4 : sc.L0;
// the held loops beside the border are drawn longer: they take a little yarn from their neighbours
const more = [[0, 'F3', 2.4], [-1, 'F3', 1.4], [0, 'F2', 0.9], [-2, 'F3', 0.7], [-1, 'F2', 0.4]]; sc.each = t => { for (const [c, id, d] of more) { const [y, m] = sc.loop(c, id); if (m) y.span(m.a, m.b, sc.L0 + d * ease((t - 4) / 24)); } };
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 7).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
