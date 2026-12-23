// Field Notes No. 05, "Needle by Needle": the state of the machine in words, beside each loop map.
//
// One line for every needle to follow: how high it stands or what it is doing, and under it each loop it has: where on the needle
// that loop is. The words come from the same moment of the program as the drawings (Cloth or Ring, knitting-machines-yarn.js);
// tools/knitting-machines-proto/check-logic.mjs holds them against what is drawn.
import { STAGE as S } from './knitting-machines-yarn.js';
import { el } from './knitting-machines-map.js';

// what a needle does, by its stage: up to which stage, and the words for it
const until = (x, list) => list.find(q => x < q[0])[1], END = 1e9;
const DOES = {
  K: [[-3.3, 'at rest'], [-1.3, 'rising to clearing height'], [-0.1, 'at clearing height'], [1.95, 'going down'], [2.8, 'at its lowest: knock-over'], [3.4, 'coming back to rest'], [END, 'at rest']],
  T: [[-3.3, 'at rest'], [-1.3, 'rising to tuck height'], [-0.1, 'at tuck height'], [2.2, 'going down'], [3.4, 'coming back to rest'], [END, 'at rest']],
  M: [[-3.3, 'at rest'], [3.4, 'stays at rest: a miss'], [END, 'at rest']],
  H: [[END, 'held, at rest']], '-': [[END, 'at rest']],
  GIVE: [[-3.3, 'at rest'], [-1, 'rising to transfer height'], [1.1, 'at transfer height'], [4.7, 'going down'], [END, 'at rest']],
  TAKE: [[-0.5, 'at rest'], [0.75, 'coming up into the loop'], [S.FREE, 'waiting inside the loop'], [4.75, 'has the loop'], [6.2, 'going down'], [END, 'at rest']],
};
export const does = (cloth, q, m) => until(cloth.stage(q.x / 5.08, m), DOES[q.op]);
// where on needle q loop l is
export function where(cloth, l, q, m) {
  const x = cloth.stage(q.x / 5.08, m), { op } = q; if (l.gone !== undefined) return 'off the needle, in the fabric';
  if (cloth.fresh(l, m)) return op === 'T' ? (x < S.LOW ? 'the new yarn, in the hook' : 'in the hook') : x < S.OFF ? 'the new yarn, in the hook' : 'the new loop, in the hook';
  if (l.shared) return cloth.stage(cloth.place(cloth.opposite(q.id, m.p), m), m) > 0.75 ? 'held wide, both needles inside it' : 'held wide by the spring'; if (l.at === 'hook') return 'in the hook'; if (l.at === 'stem') return op === 'TAKE' ? 'lying across the stem' : 'on the stem, behind the latch';
  if (l.at === 'spread') return 'held wide by the spring'; if (l.at === 'over') return 'slipping off over the hook'; return op === 'K' && x > 0 ? 'pushing the latch shut' : op === 'T' || op === 'TAKE' ? 'on the open latch' : 'sliding down over the latch';
}

export class Readout {
  // o.follow: the needles, as ids ('F3'), in the order of the lines, or a function that gives them for a moment; o.look: as for the loop map;
  // o.count(k): the number a needle has on the page; o.away(m): what to say of a needle that is out of the picture, [what, loops]; o.extra(m):
  // more lines, [[name, what, loops], ...]; loops: [[letter, colour, where], ...], or none
  constructor(host, cloth, o) {
    Object.assign(this, { host, cloth, o }); host.innerHTML = ''; host.classList.add('km-now'); this.rows = [];
    // (as many lines as there are ever loops, so that the page does not move while it plays)
    const most = []; for (let i = 0; i <= 160; i++) this.lines(cloth.when(cloth.length * i / 160.01)).forEach((r, j) => { most[j] = Math.max(most[j] || 0, r[2] ? Math.max(1, r[2].length) : 0); });
    for (const n of most) { const r = document.createElement('div'), name = document.createElement('span'), what = document.createElement('span'); r.className = 'km-now__row'; name.className = 'km-now__n'; r.append(name, ' ', what); const loops = Array.from({ length: n }, () => { const p = document.createElement('span'), b = el('svg', { viewBox: '-8.5 -7.5 17 15', width: 17, height: 15, 'aria-hidden': 'true' }), disc = el('ellipse', { rx: 8, ry: 7 }, b), t = el('text', { y: 3.9, 'text-anchor': 'middle' }, b), w = document.createElement('span'); p.className = 'km-now__l'; p.append(b, w); r.append(p); return { p, b, disc, t, w }; }); host.append(r); this.rows.push({ r, name, what, loops }); }
  }
  name(id) { const { two, upper } = this.cloth.back.length ? { two: true, upper: this.cloth.upper } : {}, k = +id.slice(1), bed = !two ? '' : id[0] === 'F' ? (upper ? 'lower ' : 'front ') : upper ? 'upper ' : 'back '; return `${bed}needle ${this.o.count ? this.o.count(k) : k + 1}`; }
  lines(m) {
    const { cloth, o } = this, needles = cloth.needles(m), on = cloth.loops(m), out = o.extra ? o.extra(m) : [];
    for (const id of typeof o.follow === 'function' ? o.follow(m) : o.follow || []) {
      const q = needles.find(q => q.id === id); if (!q || q.out) { out.push([this.name(id), ...o.away(m)]); continue; } const own = (on[id] || []).filter(l => !(l.shared && l.from)), gone = on.off.filter(l => l.on === id), rack = cloth.back.length && id[0] !== 'F' && m.p.rack;
      out.push([this.name(id), rack ? 'moving along with its bed' : does(cloth, q, m), [...gone, ...own].map(l => { const k = o.look(l, m); return [k.tag || '', k.c, where(cloth, l, q, m)]; })]);
    }
    return out;
  }
  draw(m) {
    const say = (n, t) => { if (n.textContent !== t) n.textContent = t; };
    this.lines(m).forEach(([name, what, loops], i) => {
      const r = this.rows[i]; if (!r) return; say(r.name, name); say(r.what, what); r.r.classList.toggle('is-busy', !/^(at rest|held|waits|on its way)/.test(what)); if (!loops) return;
      r.loops.forEach((l, j) => { const q = loops[j]; l.p.style.visibility = q || !j ? '' : 'hidden'; if (!q) { say(l.w, j ? '' : /inside the loop|into the loop/.test(what) ? 'not its loop yet' : 'no loop'); l.b.style.display = 'none'; return; } l.b.style.display = ''; l.disc.setAttribute('fill', q[0] ? q[1] : 'none'); l.disc.setAttribute('stroke', q[0] ? 'none' : q[1]); say(l.t, q[0]); say(l.w, q[2]); });
    });
  }
}
