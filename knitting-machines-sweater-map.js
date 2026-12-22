// Field Notes No. 05, Animation 8: the sweater's two flat drawings, both from one moment of the program in
// knitting-machines-sweater.js. BedMap: every bed as a row of needles, each loop on the needle that has it, the carriage and
// the carriers. SoFar: the sweater itself, filled in as it is knitted.
import { N, LEAD, ROUNDS, isBack, column } from './knitting-machines-sweater.js';

const NS = 'http://www.w3.org/2000/svg', el = (tag, at = {}, parent = null, text = null) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (text != null) n.textContent = text; parent && parent.appendChild(n); return n; }, set = (n, at) => { for (const k in at) { const v = String(at[k]); if (n.getAttribute(k) !== v) n.setAttribute(k, v); } };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, f) => a + (b - a) * f, f1 = v => v.toFixed(1), num = id => +id.slice(1);
const NAMES = { F: 'front lower bed', B: 'back lower bed', U: 'back upper bed', O: 'front upper bed' };
let CLIP = 0; const RAIL = 15;                               // between two carrier rails: their markers never cover each other
// draw again when the page gives the drawing another width
const watch = (host, map) => { if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(host.clientWidth - map.W) > 1) { map.build(); map.last && map.draw(map.last); } }).observe(host); };

export class BedMap {
  // hue: the colour of each tube's yarn
  constructor(host, sweater, { hue }) { Object.assign(this, { host, sweater, hue }); host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); watch(host, this); }
  build() {
    const { svg, sweater } = this, { four } = sweater, W = this.W = this.host.clientWidth || 640, small = this.small = W < 620, play = four ? 1 : 2, side = small ? 6 : 14, names = small ? 53 : 128, u = this.u = (W - names - side) / (N + 2 * play), left = names + play * u, right = W - side - play * u, bed = small ? 22 : 26, gap = this.gap = four ? (small ? 38 : 46) : 74, lane = 64; svg.innerHTML = '';
    this.x = q => left + (q + 0.5) * u; this.rx = Math.min(6.5, u * 0.42); this.ry = Math.min(5, u * 0.4);
    // (play: how many needles the back beds are racked at most, either way: room for them on both sides)
    // from the top: which layer of the sweater this is and what the beds are doing, the carriage's systems, then the beds in
    // pairs that face each other. With four beds the front of the sweater has one pair and the back the other, and the
    // carriers run between the two; with two beds everything shares one pair. Names stand where no yarn goes
    const top = this.top = small ? 52 : 38; let y = top; const row = this.row = {}, g = this.g = {}; for (const k of ['beds', 'names', 'rails', 'band', 'needles', 'yarn', 'loops', 'carriers', 'say']) g[k] = el('g', k === 'loops' ? { 'data-yarn': '' } : {}, svg);
    const text = (x, y, t, a = 'start', c = '') => el('text', { x, y, class: 'km-map__t' + c, 'text-anchor': a }, g.names, t), beside = (y, t) => { if (!small) return text(names - 8, y + 4, t, 'end'); const l = t.split(' '), two = l.length > 2 ? [l[0], l[1]] : l; two.forEach((w, i) => text(names - 5, y + 3 + (i - (two.length - 1) / 2) * 10, w, 'end', ' km-map__t--s')); };
    const pair = (up, low) => { for (const [id, edge] of [[up, y + bed], [low, y + bed + gap]]) { const at = id === up ? y : y + bed + gap, r = el('g', {}, g.beds); row[id] = { edge, d: id === up ? -1 : 1, g: r }; el('rect', { x: left, y: at, width: right - left, height: bed, class: 'km-map__bed' }, r); el('line', { x1: left, x2: right, y1: edge, y2: edge, class: 'km-map__edge' }, r); beside(at + bed / 2, four ? NAMES[id] : NAMES[id].replace(' lower', '')); } y += 2 * bed + gap; };
    text(left, 13, four ? 'Front of the sweater' : small ? 'Front and back of the sweater' : 'Front and back of the sweater, every other needle each');
    if (four) { pair('U', 'F'); this.lane = y + lane / 2; y += lane; pair('B', 'O'); text(left, y + 17, 'Back of the sweater'); y += 18; } else { pair('B', 'F'); this.lane = (row.B.edge + row.F.edge) / 2; } this.low = four ? y - 18 : y;
    const H = this.H = y + 6; set(svg, { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    for (const k of [-RAIL, 0, RAIL]) el('line', { x1: left, x2: right, y1: this.lane + k, y2: this.lane + k, class: 'km-strip__rail' }, g.rails); beside(this.lane, 'yarn carriers');
    // needles
    this.n = {}; for (const id in row) for (let k = 0; k < N; k++) this.n[id + k] = el('path', { class: 'km-beds__needle' }, g.needles);
    // the carriage: a band over all the beds, with its three systems
    this.clip ||= 'km-beds-' + CLIP++; el('rect', { x: left, y: 0, width: right - left, height: H }, el('clipPath', { id: this.clip }, svg)); set(g.band, { 'clip-path': `url(#${this.clip})` });
    const w = (LEAD * 2 + 3) * u, wide = (small ? 3.9 : 3) * u; this.band = el('rect', { x: -w / 2, y: top - 1, width: w, height: this.low - top + 2, class: 'km-beds__band' }, g.band); const b = this.systems = el('g', {}, g.say); this.sys = {}; for (const [s, at] of [['lead', 1], ['knit', 0], ['trail', -1]]) { const q = this.sys[s] = el('g', { class: 'km-beds__sys' + (small ? ' km-beds__sys--s' : '') }, b); q.at = at * LEAD * u; el('rect', { x: -wide / 2, y: top - 16, width: wide, height: 14, rx: 2 }, q); el('text', { y: top - (small ? 6 : 5.5), 'text-anchor': 'middle' }, q, s === 'knit' ? 'knit' : small ? '\u21c5' : 'transfer'); }
    this.arrow = el('path', { class: 'km-beds__arrow', 'data-mark': '' }, b); this.note = el('text', { class: 'km-beds__note', x: small ? 6 : left + (four ? 170 : 400), y: small ? 29 : 13 }, g.say);
    this.C = {}; for (const c of [1, 2, 3]) { const q = el('g', {}, g.carriers), col = this.hue[{ 1: 'b', 2: 'a', 3: 'c' }[c]]; el('path', { d: 'M-7,-6.2 H7 V4 L0,8.5 L-7,4 Z', fill: col }, q); el('text', { y: 3.2, class: 'km-strip__letter', 'text-anchor': 'middle' }, q, c); q.yarn = el('path', { class: 'km-strip__yarn', 'data-yarn': c, stroke: col }, g.yarn); this.C[c] = q; }
    this.dots = new Map();
  }
  // where a needle's hook is: at rest just out of its bed, further out while it works
  hook(id, m) { const { edge, d } = this.row[id[0]], out = m.busy[id] || 0; return [this.x(this.sweater.place(id, m)), edge - d * (4 + out * (this.gap * 0.5 - 6))]; }
  dot(name) { let q = this.dots.get(name); if (!q) { q = el('ellipse', { class: 'km-beds__loop', 'data-loop': name }, this.g.loops); this.dots.set(name, q); } return q; }
  draw(m) {
    this.last = m; const { sweater, u, row, hue, four, rx, ry } = this, { p } = m, shown = new Set();
    const put = (l, x, y) => { const name = column(l), q = this.dot(name), f = sweater.follows(l, m), c = hue[l.part]; shown.add(name); q.style.display = ''; set(q, { cx: f1(x), cy: f1(y), rx: f1(f ? rx + 0.6 : rx), ry: f1(f ? ry + 0.6 : ry), stroke: f ? '#ffffff' : c, fill: f ? c : 'none' }); };
    for (const id in this.n) { const { edge, d } = row[id[0]], [x, y] = this.hook(id, m), n = this.n[id], busy = m.busy[id] > 0.02; set(n, { d: `M${f1(x)},${f1(edge + d * 18)} V${f1(y + d * 2)}` }); n.classList.toggle('is-busy', busy); }
    for (const id in row) if (isBack(id)) set(row[id].g, { transform: `translate(${f1(m.rack * u)},0)` });
    // loops, the newest nearest the hook's point; and the ones on their way over
    const room = 2 * ry + 2; for (const id in m.on) { const [x, y] = this.hook(id, m), { d } = row[id[0]], l = m.on[id]; l.forEach((q, j) => put(q, x, y + d * (l.length - 1 - j + (m.push[id] || 0)) * room)); }
    for (const g of m.going) { const [x0, y0] = this.hook(g.from, m), [x1, y1] = this.hook(g.to, m), e = g.u * g.u * (3 - 2 * g.u), n = g.loops.length - 1; g.loops.forEach((q, j) => put(q, lerp(x0, x1, e), lerp(y0 + row[g.from[0]].d * (n - j) * room, y1 + row[g.to[0]].d * (n - j) * room, e))); }
    for (const [name, q] of this.dots) if (!shown.has(name)) q.style.display = 'none';
    // the carriage and what its systems do in this stroke
    const live = p.kind === 'stroke'; this.band.style.display = this.systems.style.display = live ? '' : 'none'; if (live) { for (const q of [this.band, this.systems]) set(q, { transform: `translate(${f1(this.x(m.X))},0)` }); const used = new Set(p.ops.map(o => o.sys)); for (const s in this.sys) { const q = this.sys[s]; set(q, { transform: `translate(${f1(q.at * p.d)},0)` }); q.classList.toggle('is-used', used.has(s)); const at = this.x(m.X) + q.at * p.d, t = q.lastChild; t.style.display = at < 1.9 * u || at > this.W - 1.9 * u ? 'none' : ''; } const w = (LEAD + 2.3) * u * p.d, y = this.top - 9; set(this.arrow, { d: `M${f1(w)},${y - 5} L${f1(w + 8 * p.d)},${y} L${f1(w)},${y + 5}` }); }
    const by = Math.abs(m.rack), beds = `back bed${four ? 's' : ''}`, far = (n, way) => `${n < 1.5 ? 'one needle' : 'two needles'} to the ${way > 0 ? 'right' : 'left'}`, to = p.after && p.after.rack;
    const say = p.kind === 'rack' ? `Racking: ${this.small ? '' : 'the '}${beds} ${to ? (this.small ? '' : four ? 'move ' : 'moves ') + far(Math.abs(to), to) : this.small ? 'back into line' : `go${four ? '' : 'es'} back into line`}` : p.kind === 'again' ? `The same again, ${p.times} ${p.times === 1 ? 'time' : 'times'}` : by > 0.01 ? `The ${beds} ${four ? 'are' : 'is'} racked ${far(by, m.rack)}` : ''; if (this.note.textContent !== say) this.note.textContent = say;
    // the carriers, each on its own rail, and the yarn of the one that feeds
    for (const c in this.C) set(this.C[c], { transform: `translate(${f1(this.x(m.at[c]))},${this.lane + (c - 2) * RAIL})` });
    // and its yarn, from the last loop it made: a loop on its way to another needle takes it along
    const end = id => { const g = p.kind !== 'again' && m.going.find(g => g.from === id); if (!g) return this.hook(id, m); const a = this.hook(g.from, m), b = this.hook(g.to, m), e = g.u * g.u * (3 - 2 * g.u); return [lerp(a[0], b[0], e), lerp(a[1], b[1], e)]; };
    for (const c in this.C) { const X = this.x(m.at[c]), Y = this.lane + (c - 2) * RAIL, { a, b, w } = m.yarn[c], loose = [X, Y + 16], u = a ? end(a) : loose, v = b ? end(b) : loose; set(this.C[c].yarn, { d: `M${f1(X)},${f1(Y)} L${f1(lerp(u[0], v[0], w))},${f1(lerp(u[1], v[1], w))}` }); }
  }
}

// ------------------------------------------------------------------------------------------------
// THE SWEATER SO FAR: its outline, dashed, filled from the cuffs and the hem up
// ------------------------------------------------------------------------------------------------
export class SoFar {
  constructor(host, sweater, { hue }) {
    Object.assign(this, { host, sweater, hue }); host.innerHTML = ''; const svg = this.svg = el('svg', { viewBox: '0 0 260 196', 'aria-hidden': 'true' }, host), a = this.a = { x0: 92, x1: 168, hem: 184, under: 92, top: 56, neck: [111, 149], end: 42 }, t = 0.62;
    // a sleeve: from its cuff to the armhole's edge
    const sleeve = s => { const x = s < 0 ? a.x0 : a.x1, c = [x + s * 86 * Math.cos(t), (a.under + a.top) / 2 + 86 * Math.sin(t)], h = 12, q = [[c[0] + s * h * Math.sin(t), c[1] - h * Math.cos(t)], [c[0] - s * h * Math.sin(t), c[1] + h * Math.cos(t)]]; return { cuff: q, top: [[x, a.top], [x, a.under]] }; }; this.S = { b: sleeve(-1), c: sleeve(1) };
    const path = (d, at = {}, p = svg) => el('path', { d, ...at }, p), poly = l => 'M' + l.map(q => q.map(f1).join(',')).join('L') + 'Z', body = [[a.x0, a.hem], [a.x1, a.hem], [a.x1, a.top], [a.neck[1], a.end], [a.neck[0], a.end], [a.x0, a.top]]; this.poly = poly; this.G = { fill: el('g', {}, svg), line: el('g', {}, svg) };
    this.f = {}; for (const k of ['b', 'c', 'a']) this.f[k] = path('', { fill: hue[k], 'fill-opacity': 0.34 }, this.G.fill); for (const l of [this.whole('b', 1), this.whole('c', 1), body]) path(poly(l), { class: 'km-sofar__ghost' }, this.G.line);
    this.now = {}; for (const k of ['b', 'c', 'a']) this.now[k] = path('', { stroke: hue[k], class: 'km-sofar__now', 'data-mark': '' }, this.G.line); this.seam = path('', { class: 'km-sofar__seam', 'data-mark': '' }, this.G.line);
    const label = (x, y, t) => el('text', { x, y, class: 'km-map__t', 'text-anchor': 'middle' }, svg, t); label(130, 150, 'body'); label(27, 76, 'sleeve'); label(233, 76, 'sleeve');
  }
  // a sleeve's outline as far as g of its length, and the edge it has got to
  whole(k, g) { const { cuff, top } = this.S[k], at = i => [lerp(cuff[i][0], top[i][0], g), lerp(cuff[i][1], top[i][1], g)]; return [cuff[0], at(0), at(1), cuff[1]]; }
  draw(m) {
    const { a, poly } = this, all = ROUNDS.rib + ROUNDS.plain + 1, g = m.grown; for (const k of ['b', 'c']) { const f = clamp(g[k] / all), l = this.whole(k, f); set(this.f[k], { d: f > 0 ? poly(l) : '' }); set(this.now[k], { d: f > 0 && !g.join ? `M${l[1].map(f1)}L${l[2].map(f1)}` : '' }); }
    const f = clamp(Math.min(g.a, all) / all), y = f < 1 ? lerp(a.hem, a.under, f) : g.neck > 0 ? lerp(a.top, a.end, g.neck) : lerp(a.under, a.top, clamp(g.join)), inn = clamp(g.neck) * (a.neck[0] - a.x0), l = g.neck > 0 ? [[a.x0, a.hem], [a.x1, a.hem], [a.x1, a.top], [a.x1 - inn, y], [a.x0 + inn, y], [a.x0, a.top]] : [[a.x0, a.hem], [a.x1, a.hem], [a.x1, y], [a.x0, y]];
    set(this.f.a, { d: f > 0 ? poly(l) : '' }); set(this.now.a, { d: f > 0 && m.i < this.sweater.length ? `M${f1(a.x0 + inn)},${f1(y)}H${f1(a.x1 - inn)}` : '' }); const s = lerp(a.under, a.top, clamp(g.join)); set(this.seam, { d: g.join > 0 ? `M${a.x0},${a.under}V${f1(s)}M${a.x1},${a.under}V${f1(s)}` : '' });
  }
}
