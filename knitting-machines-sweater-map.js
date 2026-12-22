// Field Notes No. 05, Animation 8: the sweater's two flat drawings, both from one moment of the program in
// knitting-machines-sweater.js. BedMap: every bed as a row of needles, each loop on the needle that has it, the carriage and
// the carriers. SoFar: the sweater itself, filled in as it is knitted.
import { N, LEAD, ROUNDS, isBack } from './knitting-machines-sweater.js';

const NS = 'http://www.w3.org/2000/svg', el = (tag, at = {}, parent = null, text = null) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (text != null) n.textContent = text; parent && parent.appendChild(n); return n; }, set = (n, at) => { for (const k in at) { const v = String(at[k]); if (n.getAttribute(k) !== v) n.setAttribute(k, v); } };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, f) => a + (b - a) * f, f1 = v => v.toFixed(1), num = id => +id.slice(1);
const NAMES = { F: 'front lower bed', B: 'back lower bed', U: 'back upper bed', O: 'front upper bed' };
const RAIL = 15;                               // between two carrier rails: their markers never cover each other
// draw again when the page gives the drawing another width
const watch = (host, map) => { if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(host.clientWidth - map.W) > 1) { map.build(); map.last && map.draw(map.last); } }).observe(host); };

export class BedMap {
  // hue: the colour of each tube's yarn
  constructor(host, sweater, { hue }) { Object.assign(this, { host, sweater, hue }); host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); watch(host, this); }
  build() {
    const { svg, sweater } = this, { four } = sweater, W = this.W = this.host.clientWidth || 640, small = this.small = W < 620, left = small ? 6 : 128, u = this.u = (W - left - (small ? 6 : 14)) / N, bed = small ? 22 : 26, gap = this.gap = four ? (small ? 38 : 46) : 74, lane = 64, name = small ? 15 : 0; svg.innerHTML = '';
    this.x = q => left + (q + 0.5) * u; this.rx = Math.min(6.5, u * 0.42); this.ry = Math.min(5, u * 0.4);
    // from the top: the carriage's systems, then the beds in pairs that face each other. With four beds the front of the
    // sweater has one pair and the back the other, and the carriers run between the two; with two beds everything shares one pair
    let y = 40; const row = this.row = {}, text = (x, y, t, a = 'start', c = '') => el('text', { x, y, class: 'km-map__t' + c, 'text-anchor': a }, g.names, t), g = this.g = {}; for (const k of ['beds', 'names', 'rails', 'band', 'needles', 'yarn', 'loops', 'carriers', 'say']) g[k] = el('g', {}, svg);
    const pair = (title, top, low) => { text(small ? 6 : left, y + 9, title); y += 18; const put = (id, up) => { const edge = up ? y : y + bed; row[id] = { edge, d: up ? 1 : -1 }; const r = el('g', {}, g.beds); el('rect', { x: left, y: up ? y : y, width: W - left - (small ? 6 : 14), height: bed, class: 'km-map__bed' }, r); el('line', { x1: left, x2: W - (small ? 6 : 14), y1: edge, y2: edge, class: 'km-map__edge' }, r); row[id].g = r; const n = four ? NAMES[id] : NAMES[id].replace(' lower', ''); small ? up ? text(6, y + bed + 11, n, 'start', ' km-map__t--s') : text(W - 6, y - 9, n, 'end', ' km-map__t--s') : text(left - 8, y + bed / 2 + 4, n, 'end'); y += bed; }; put(top, false); y += gap; put(low, true); y += name; };
    if (four) { pair('Front of the sweater', 'U', 'F'); this.lane = y + lane / 2 + 2; y += lane + 6; pair('Back of the sweater', 'B', 'O'); } else { pair(small ? 'Front and back of the sweater' : 'Front and back of the sweater, every other needle each', 'B', 'F'); this.lane = (row.B.edge + row.F.edge) / 2; }
    const H = this.H = y + 6; set(svg, { viewBox: `0 0 ${W} ${H}`, width: W, height: H }); this.top = 40;
    for (const k of [-RAIL, 0, RAIL]) el('line', { x1: left, x2: W - (small ? 6 : 14), y1: this.lane + k, y2: this.lane + k, class: 'km-strip__rail' }, g.rails); if (!small) text(left - 8, this.lane + 4, 'yarn carriers', 'end');
    // needles
    this.n = {}; for (const id in row) for (let k = 0; k < N; k++) this.n[id + k] = el('path', { class: 'km-beds__needle' }, g.needles);
    // the carriage: a band over all the beds, with its three systems
    const b = this.band = el('g', {}, g.band), w = (LEAD * 2 + 3) * u, h = H - this.top - 4; el('rect', { x: -w / 2, y: this.top - 3, width: w, height: h, rx: 3, class: 'km-beds__band' }, b); this.sys = {}; for (const [s, at] of [['lead', 1], ['knit', 0], ['trail', -1]]) { const q = this.sys[s] = el('g', { class: 'km-beds__sys' }, b); q.at = at * LEAD * u; el('rect', { x: -1.5 * u, y: this.top - 17, width: 3 * u, height: 14, rx: 2 }, q); el('text', { y: this.top - 6.5, 'text-anchor': 'middle' }, q, s === 'knit' ? 'knit' : small ? '\u21c5' : 'transfer'); }
    this.arrow = el('path', { class: 'km-beds__arrow', 'data-mark': '' }, b); this.note = el('text', { class: 'km-beds__note', x: small ? 6 : left, y: 13 }, g.say);
    this.C = {}; for (const c of [1, 2, 3]) { const q = el('g', {}, g.carriers), col = this.hue[{ 1: 'b', 2: 'a', 3: 'c' }[c]]; el('path', { d: 'M-6.5,-5 H6.5 V3 L0,9 L-6.5,3 Z', fill: col }, q); el('text', { y: 3.4, class: 'km-strip__letter', 'text-anchor': 'middle' }, q, c); this.C[c] = q; }
    this.yarn = el('path', { class: 'km-strip__yarn' }, g.yarn); this.dots = [];
  }
  // where a needle's hook is: at rest just out of its bed, further out while it works
  hook(id, m) { const { edge, d } = this.row[id[0]], out = m.busy[id] || 0; return [this.x(this.sweater.place(id, m)), edge - d * (4 + out * (this.gap * 0.5 - 6))]; }
  dot(i) { let q = this.dots[i]; if (!q) { q = this.dots[i] = el('ellipse', { class: 'km-beds__loop' }, this.g.loops); } return q; }
  draw(m) {
    this.last = m; const { sweater, u, row, hue, four, rx, ry } = this, { p } = m; let i = 0;
    const put = (l, x, y) => { const q = this.dot(i++), f = sweater.follows(l, m), c = hue[l.part]; q.style.display = ''; set(q, { cx: f1(x), cy: f1(y), rx: f1(f ? rx + 0.6 : rx), ry: f1(f ? ry + 0.6 : ry), stroke: f ? '#ffffff' : c, fill: f ? c : 'none' }); };
    for (const id in this.n) { const { edge, d } = row[id[0]], [x, y] = this.hook(id, m), n = this.n[id], busy = m.busy[id] > 0.02; set(n, { d: `M${f1(x)},${f1(edge + d * 18)} V${f1(y + d * 2)}` }); n.classList.toggle('is-busy', busy); }
    for (const id in row) if (isBack(id)) set(row[id].g, { transform: `translate(${f1(m.rack * u)},0)` });
    // loops, the newest nearest the hook's point; and the ones on their way over
    for (const id in m.on) { const [x, y] = this.hook(id, m), { d } = row[id[0]], l = m.on[id]; l.forEach((q, j) => put(q, x, y + d * (l.length - 1 - j) * (2 * ry + 2))); }
    for (const g of m.going) { const [x0, y0] = this.hook(g.from, m), [x1, y1] = this.hook(g.to, m), e = g.u * g.u * (3 - 2 * g.u); g.loops.forEach((q, j) => put(q, lerp(x0, x1, e), lerp(y0, y1, e) + j * 3)); }
    for (let k = i; k < this.dots.length; k++) this.dots[k].style.display = 'none';
    // the carriage and what its systems do in this stroke
    const live = p.kind === 'stroke'; this.band.style.display = live ? '' : 'none'; if (live) { set(this.band, { transform: `translate(${f1(this.x(m.X))},0)` }); const used = new Set(p.ops.map(o => o.sys)); for (const s in this.sys) { const q = this.sys[s]; set(q, { transform: `translate(${f1(q.at * p.d)},0)` }); q.classList.toggle('is-used', used.has(s)); const at = this.x(m.X) + q.at * p.d, t = q.lastChild; t.style.display = at < 1.5 * u || at > this.W - 1.5 * u ? 'none' : ''; } const w = (LEAD + 2.3) * u * p.d, y = this.top - 10; set(this.arrow, { d: `M${f1(w)},${y - 5} L${f1(w + 8 * p.d)},${y} L${f1(w)},${y + 5}` }); }
    const by = Math.abs(m.rack), say = p.kind === 'rack' ? `Racking: the back bed${sweater.four ? 's' : ''} ${p.after.rack ? `move${sweater.four ? '' : 's'} ${Math.abs(p.after.rack) === 1 ? 'one needle' : 'two needles'} to the ${p.after.rack > 0 ? 'right' : 'left'}` : `go${sweater.four ? '' : 'es'} back into line`}` : p.kind === 'again' ? `The same again, ${p.times} ${p.times === 1 ? 'time' : 'times'}` : by > 0.01 ? `The back bed${sweater.four ? 's are' : ' is'} racked ${by < 1.5 ? 'one needle' : 'two needles'} to the ${m.rack > 0 ? 'right' : 'left'}` : ''; if (this.note.textContent !== say) this.note.textContent = say;
    // the carriers, each on its own rail, and the yarn of the one that feeds
    for (const c in this.C) set(this.C[c], { transform: `translate(${f1(this.x(m.at[c]))},${this.lane + (c - 2) * RAIL})` });
    if (m.by && m.fed) { const [x, y] = this.hook(m.fed, m); set(this.yarn, { d: `M${f1(this.x(m.at[m.by]))},${this.lane + (m.by - 2) * RAIL} L${f1(x)},${f1(y)}`, stroke: hue[{ 1: 'b', 2: 'a', 3: 'c' }[m.by]] }); this.yarn.style.display = ''; } else this.yarn.style.display = 'none';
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
