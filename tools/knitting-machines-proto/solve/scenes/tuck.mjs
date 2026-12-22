// one needle tucks (or misses), then the whole row knits twice: node scenes/tuck.mjs T|M out.json
import { Scene, save } from '../scene.mjs';
const [, , what = 'T', out] = process.argv, D = new URL('..', import.meta.url).pathname;
const sc = new Scene({ clip: D + 'clip-knit.json', n: 5, passes: [{ d: 1, op: id => id === 'F2' ? what : 'K' }, { d: -1 }, { d: 1 }].slice(0, +(process.env.PASSES || 2)), guide: (c, id, side) => id === 'F2' ? (c > 1 ? 0.6 : c === 0 ? 0 : 0.25) : (id === 'F1') === (side < 0) ? 2 : 0.4 });
sc.want = m => m.op !== 'K' ? null : m.id === 'F2' && m.c === 2 ? 20.6 : sc.L0;
const f = sc.run({ log: console.log }); save(out, f, sc); console.log(f.length, 'moments', f[f.length - 1].yarns.map(y => y.id + ':' + y.marks.filter(m => m.k > 0 && m.k < 4).map(m => (m.L || 0).toFixed(1)).join('/')).join(' '));
