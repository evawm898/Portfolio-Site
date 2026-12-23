// Field Notes No. 05, "Needle by Needle": the flat drawings beside the 3D views.
//
// LoopMap: the beds as rows, the needles as columns under the ones in the 3D view, each loop where it is. BedStrip: the whole
// bed, small. Both are drawn from one moment of the program (Cloth or Ring, knitting-machines-yarn.js), like everything else.
//
// HOW A LOOP IS DRAWN. In a hook it is a small ring on the hook; round a needle's stem it is an open ring that the needle goes
// through. A loop to follow has a disc with its letter: on the ring while it is in the hook, beside it while the ring is open.
import { P, HEIGHT, STAGE, lift, heightAt } from './knitting-machines-yarn.js';

const NS = 'http://www.w3.org/2000/svg', clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, f) => a + (b - a) * f;
const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, f1 = v => v.toFixed(1), pt = q => f1(q[0]) + ',' + f1(q[1]);
export const el = (tag, at = {}, parent = null, text = null) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (text != null) n.textContent = text; parent && parent.appendChild(n); return n; };
export const set = (n, at) => { for (const k in at) { const v = String(at[k]); if (n.getAttribute(k) !== v) n.setAttribute(k, v); } };
const show = (n, on) => { n.style.display = on ? '' : 'none'; };
// draw again when the page gives the drawing another width
export const watch = (host, map) => { if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(host.clientWidth - map.W) > 1) { map.build(); map.last && map.draw(map.last); } }).observe(host); };

let CLIP = 0;
const LEVELS = { transfer: ['transfer height', HEIGHT.TRANSFER], clear: ['clearing height', HEIGHT.CLEAR], tuck: ['tuck height', HEIGHT.TUCK], rest: ['rest', HEIGHT.REST], knock: ['knock-over', HEIGHT.KNOCK] };
const NEXT = 17;                               // two loops with letters side by side: from middle to middle, in pixels
export class LoopMap {
  // o.span: [x0, x1] in mm, the same stretch as the 3D view above it; o.levels: names from LEVELS; o.look(loop, m): { c: its colour, tag: its
  // letter }; o.count(k): the number a needle has on the page; o.bed: what the front bed is called; o.eye(m): what the carrier is called;
  // o.float: the needle beside which the float is named; o.follow: the needles whose numbers stand out
  constructor(host, cloth, o) { Object.assign(this, { host, cloth, o, two: cloth.back.length > 0 }); host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); watch(host, this); }

  build() {
    const { svg, cloth, o, two } = this, W = this.W = this.host.clientWidth || 640, small = this.small = W < 480, s = this.s = small ? 3 : 3.7, high = l => l === 'transfer' && cloth.upper ? HEIGHT.UP : LEVELS[l][1]; svg.innerHTML = '';
    const top = Math.max(...o.levels.map(high)), low = Math.min(...o.levels.map(high)), num = 16, head = 24;
    // from the top: (the back bed's numbers and needles,) the gap, the front bed's needles, their numbers
    const yB = this.yB = two ? num + (-low + 5) * s : 0, yF = this.yF = two ? yB + (top + 2) * s : head + (top + 1.5) * s, H = this.H = yF + (-low + 4.6) * s + num + 1; set(svg, { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    this.x = mm => (mm - o.span[0]) / (o.span[1] - o.span[0]) * W; this.pitch = this.x(P) - this.x(0);
    // (where the bed is a piece of a longer one, what goes on beyond the piece is cut off)
    const [e0, e1] = cloth.ends(), x0 = this.x(e0 * P), x1 = this.x(e1 * P), whole = cloth.edged; this.ends = [x0, x1]; this.clipId ||= 'km-clip-' + CLIP++; const cut = { 'clip-path': `url(#${this.clipId})` }, piece = cloth.slots ? cut : {};
    const g = this.g = {}; for (const [k, at] of Object.entries({ lines: {}, beds: {}, marks: { 'data-mark': '' }, nums: piece, yarn: { ...cut, 'data-yarn': '' }, needles: piece, loops: { ...piece, 'data-yarn': '' }, carrier: { class: 'km-map__carrier' }, words: {} })) g[k] = el('g', at, svg);
    { const more = whole ? 9 : 0; el('rect', { x: x0 - more, y: 0, width: x1 - x0 + 2 * more, height: H }, el('clipPath', { id: this.clipId }, svg)); }
    // the names of the heights, left of the bed (a word that is too long for the space there goes on two lines)
    const beside = (y, name) => { const t = el('text', { x: x0 - 6, y: y + 3.5, class: 'km-map__t' + (small ? ' km-map__t--s' : ''), 'text-anchor': 'end' }, g.lines, name), wide = () => t.getComputedTextLength && t.getComputedTextLength() > x0 - 6.5; if (wide()) t.textContent = name = name.replace(' height', ''); if (!wide()) return t; const l = name.split(/ |(?<=-)/); if (l.length < 2) { set(t, { textLength: f1(x0 - 8), lengthAdjust: 'spacingAndGlyphs' }); return t; } t.textContent = ''; l.forEach((w, i) => el('tspan', { x: x0 - 6, dy: i ? 9 : (1 - l.length) * 4.5 }, t, w)); return t; };
    for (const l of o.levels) { const y = yF - high(l) * s; el('line', { x1: x0, x2: x1, y1: y, y2: y, class: 'km-map__level' }, g.lines); beside(y, LEVELS[l][0]); }
    // the beds, each with its name beside it, on as many lines as it needs
    const most = Math.max(0, ...cloth.passes.map(p => p.rack ? Math.max(...p.rack) : 0)), room = W - x1 - 8;
    const bed = (y, front, name) => {
      const q = el('g', {}, g.beds); el('rect', { x: x0, y: front ? y : 0, width: x1 - x0, height: front ? H - y : y, class: 'km-map__bed' }, q); el('line', { x1: x0, x2: x1, y1: y, y2: y, class: 'km-map__edge' }, q); if (!front) g.back = q;
      const lines = [], fits = n => n.length * 6.35 <= room; for (const word of name.split(' ')) { const l = lines.length - 1; if (l >= 0 && fits(lines[l] + ' ' + word)) lines[l] += ' ' + word; else lines.push(word); } const left = !front && most > 0; lines.forEach((t, i) => el('text', { x: left ? x0 - 6 : x1 + 6, y: front ? y + 14 + i * 13 : left ? 12 + i * 13 : y - 6 - (lines.length - 1 - i) * 13, class: 'km-map__t', ...(left ? { 'text-anchor': 'end' } : {}) }, g.beds, t));
    };
    bed(yF, true, o.bed || (cloth.upper ? 'front lower bed' : 'front bed')); if (two) bed(yB, false, cloth.upper ? 'back upper bed' : 'back bed');
    this.N = {}; for (const [bedId, ks] of [['F', cloth.slots || [...Array(cloth.n).keys()]], [cloth.bb, cloth.back]]) for (const k of ks) { const n = el('g', { class: 'km-map__needle' }, g.needles); this.N[bedId + k] = { g: n, stem: el('line', {}, n), hook: el('path', {}, n), num: el('text', { class: 'km-map__n', 'text-anchor': 'middle', y: bedId === 'F' ? H - 4 : 12 }, g.nums, o.count ? o.count(k) : k + 1) }; }
    this.L = new Map(); const line = () => el('path', { class: 'km-map__yarn' }, g.yarn); this.link = line(); this.tail = line(); this.past = line(); this.grip = el('rect', { x: x0 + 1, y: yF - HEIGHT.REST * s + 1, width: 6, height: 10, class: 'km-map__grip' }, g.yarn);
    const word = (t, at = {}) => el('text', { class: 'km-map__t km-map__t--w' + (small ? ' km-map__t--s' : ''), ...at }, g.words, t), mark = (c = '') => el('path', { class: 'km-map__mark' + c }, g.marks);
    this.gripName = word('gripper', { x: x0 - 6, y: yF - HEIGHT.REST * s + 17, 'text-anchor': 'end' }); this.floatName = word('float', { 'text-anchor': 'middle' }); this.heldName = word('held', { 'text-anchor': 'middle' }); this.held = mark(' km-map__mark--thin'); this.eyeName = word(''); this.shiftName = word('', { 'text-anchor': 'middle' }); this.shift = mark(' km-map__mark--thin'); this.way = [0, 1, 2].map(() => mark(' km-map__mark--way'));
    this.mark = el('path', { d: 'M-5,-7 L5,-7 L0,0 Z' }, g.carrier); this.yC = two ? yB + 24 : 13;
  }

  // ----------------------------------------------------------------------------------------------
  // where the loops are: [{ l, x, y, rx, ry: its ring; k: 0 in the hook .. 1 open, round the stem; q: the needle that goes through it; tag, c }]
  // ----------------------------------------------------------------------------------------------
  rings(m, at, on) {
    const { cloth, o, s, yF, yB } = this, out = [], S = STAGE, xi = q => cloth.stage(q.x / P, m), edge = q => q.bed === 'F' ? yF : yB, dir = q => q.bed === 'F' ? 1 : -1;
    // is a needle's loop in its hook (0), or round its stem (1)?
    const back = q => { const x = xi(q); return q.op === 'K' ? ramp(x, S.LEAVE, S.BEHIND) : q.op === 'T' ? ramp(x, S.LEAVE, S.BEHIND) * (1 - ramp(x, S.SHUT, S.LOW)) : q.op === 'GIVE' ? ramp(x, S.LEAVE - 0.45, S.BEHIND - 0.45) : q.op === 'TAKE' ? ramp(x, -0.6, 0.6) * (1 - ramp(x, 4.7, 6)) : 0; };
    // a loop on needle q, the i-th of n (0: the oldest). It goes up with the hook as far as the bed's edge, where the fabric holds it, and the
    // needle slides on through it; a needle that goes on to transfer height lifts it off the edge. Loops that share a needle stand side by
    // side in the hook, one behind the other on the stem. A new one goes with the hook
    const lies = (l, q, i = 0, n = 1) => {
      const { tag, c } = o.look(l, m), d = dir(q), r = tag ? 8 : 6, x = xi(q), fresh = cloth.fresh(l, m) && !l.tuck, k = fresh || l.tuck && cloth.fresh(l, m) ? 0 : l.gone !== undefined ? 1 : back(q), up = Math.max(r + 1, (q.u - 17.2) * s), held = edge(q) - d * ((q.op === 'T' ? Math.min(up, heightAt('T', q.id, S.LAID) * s - r - NEXT) : up) + i * NEXT * k), hook = q.y + d * r;
      const y = fresh ? hook : l.gone !== undefined || q.op === 'K' && x > 0 ? held : d > 0 ? Math.max(hook, held) : Math.min(hook, held);
      return { l, x: q.X + (fresh ? 0 : (1 - k) * (i - (n - 1) / 2) * NEXT), y, rx: tag ? lerp(8, 11.5, k) : lerp(7, 9.5, k), ry: tag ? lerp(7, 7.8, k) : lerp(4.6, 6.2, k), k, q, tag, c };
    };
    // (a tucked yarn is in the hook as soon as the carrier has passed. Here it is still on its way there, leaning on the hook, until a knitted one would be laid)
    const late = (l, q) => l.tuck && cloth.fresh(l, m) && xi(q) < S.LAID, blend = (a, b, f) => ({ ...b, ...Object.fromEntries(['x', 'y', 'rx', 'ry', 'k'].map(v => [v, lerp(a[v], b[v], f)])) });
    for (const id in on) {
      const q = at[id]; if (!q) continue; const own = on[id].filter(l => !l.from && !late(l, q)), old = own.filter(l => !cloth.fresh(l, m) || l.tuck), gone = on.off.filter(l => l.on === id);
      gone.forEach((l, i) => out.push(lies(l, q, i, gone.length)));
      if (q.op !== 'GIVE') { for (const l of own) { const i = old.indexOf(l); out.push(i < 0 ? lies(l, q) : lies(l, q, i, old.length)); } continue; }
      // a loop that changes needle: the needle that has it holds it wide, reaching over to where the other one will come up; the other needle comes into
      // it; the first goes down and out of it; then it is the other one's
      const to = at[cloth.opposite(id, m.p)], x = xi(q), list = x < S.FREE ? own : on[to.id].filter(l => l.from === id), there = on[to.id].filter(l => l.from !== id && !cloth.fresh(l, m)).length; if (!to) continue;
      list.forEach((l, i) => {
        const a = lies(l, { ...q }, i, list.length), b = lies(l, to, there + i, there + list.length), d = dir(q), far = edge(to) + d * (HEIGHT.RECEIVE * s - 14), near = edge(q) - d * ((heightAt('GIVE', id, 0, cloth.upper) - 17.2) * s - 8), wide = { ...a, x: (q.X + to.X) / 2, y: (far + near) / 2, rx: Math.abs(q.X - to.X) / 2 + 9, ry: Math.abs(far - near) / 2, k: 1, q: x < S.FREE ? q : to };
        out.push(x < S.FREE ? blend(a, wide, ramp(x, -2, -0.9)) : blend(wide, b, ramp(x, S.FREE, S.FREE + 0.9)));
      });
    }
    return out;
  }

  draw(m) {
    this.last = m; const { cloth, o, s, yF, yB, H, g } = this, follow = typeof o.follow === 'function' ? o.follow(m) : o.follow, [x0, x1] = this.ends, needles = cloth.needles(m), on = cloth.loops(m), eye = cloth.eye(m) || (cloth.edged ? cloth.parked(m) : null), at = {}, rack = this.x(cloth.rack(m) * P) - this.x(0), seen = x => !cloth.slots || x > x0 + 9 && x < x1 - 9; if (g.back) set(g.back, { transform: `translate(${f1(rack)},0)` });
    for (const q of needles) {
      const n = this.N[q.slot ?? q.id]; if (!n) continue; const x = this.x(q.x), F = q.bed === 'F', d = F ? 1 : -1, y = F ? yF - q.u * s : yB + q.u * s; at[q.id] = { ...q, X: x, y };
      if (q.slot) { show(n.num, seen(x)); if (n.no !== q.no) n.num.textContent = n.no = q.no; } set(n.stem, { x1: x, x2: x, y1: F ? H - 18 : 18, y2: y + 4 * d }); set(n.hook, { d: `M${x},${y + 5 * d} V${y} a3.2,3.2 0 0 ${F ? 1 : 0} 6.4,0 v${2.5 * d}` }); set(n.num, { x }); n.g.classList.toggle('is-busy', Math.abs(q.u - HEIGHT.REST) > 0.4); n.num.classList.toggle('is-followed', !!follow && follow.includes(q.id));
    }
    const dots = this.rings(m, at, on), live = new Set(dots.map(q => q.l.id));
    for (const q of dots) {
      let n = this.L.get(q.l.id); if (!n) { const e = el('g', { class: 'km-map__loop', 'data-loop': q.l.id }, g.loops), fade = el('g', {}, e), ring = el('ellipse', { fill: 'none' }, fade), stem = el('line', { class: 'km-map__through', 'data-steel': '' }, fade), disc = el('g', {}, fade); n = { g: e, fade, ring, stem, disc, plate: el('ellipse', { rx: 8, ry: 7 }, disc), t: el('text', { 'text-anchor': 'middle', y: 3.9 }, disc) }; this.L.set(q.l.id, n); }
      show(n.g, true); set(n.g, { transform: `translate(${pt([q.x, q.y])})` }); n.fade.style.opacity = q.l.gone ? (1 - q.l.gone).toFixed(2) : ''; set(n.ring, { rx: f1(q.rx), ry: f1(q.ry), stroke: q.c });
      // (the needle goes through the ring: over its far side)
      const d = q.q.bed === 'F' ? 1 : -1, dx = q.q.X - q.x, rim = -d * q.ry * Math.sqrt(Math.max(0, 1 - (dx / q.rx) ** 2)), tip = d * Math.max(d * (rim - 4.5 * d), d * (q.q.y + 4 * d - q.y)); show(n.stem, q.k > 0.05 && d * (rim - tip) > 1.5); set(n.stem, { x1: f1(dx), x2: f1(dx), y1: f1(rim + 4.5 * d), y2: f1(tip), opacity: q.k.toFixed(2) });
      const tag = q.tag && seen(q.x) ? q.tag : ''; show(n.disc, !!q.tag); set(n.plate, { fill: q.c }); set(n.disc, { transform: `translate(${f1(q.k * (q.rx + 7.8) * m.d)},0)` }); if (n.t.textContent !== tag) n.t.textContent = tag;
    }
    for (const [id, n] of this.L) if (!live.has(id)) show(n.g, false);
    this.marks(m, at); this.yarn(m, at, dots, eye, needles);
  }

  // ----------------------------------------------------------------------------------------------
  // what is going on: the way a loop is taken, which needles are held, how far the back bed has shifted
  // ----------------------------------------------------------------------------------------------
  marks(m, at) {
    const { cloth, o, yF, yB, small } = this, [x0] = this.ends, head = (x, y, dx, dy) => `M${pt([x - 5 * dx + 4 * dy, y - 5 * dy + 4 * dx])} L${pt([x, y])} L${pt([x - 5 * dx - 4 * dy, y - 5 * dy - 4 * dx])}`;
    const trip = cloth.trips && cloth.trips().find(q => m.p.i >= q.first && m.p.i <= q.last), way = this.way, off = small ? 13 : 17; way.forEach(w => show(w, false));
    if (trip) {
      const X = (id, r) => this.x((cloth.home(id) + (id[0] === 'F' ? 0 : r)) * P), legs = [], lo = yF - 5, hi = yB + (small ? 12 : 15), { c } = o.look({ id: trip.loop, c: +trip.loop.split('.')[0] }, m), [a, b] = trip.moves, up = q => q.a[0] === 'F';
      if (!b) { const x = m.d > 0 ? Math.min(X(a.a, a.r), X(a.b, a.r)) - off : Math.max(X(a.a, a.r), X(a.b, a.r)) + off; legs.push([a.i, up(a) ? `M${f1(x)},${lo} V${hi} ${head(x, hi, 0, -1)}` : `M${f1(x)},${hi} V${lo} ${head(x, lo, 0, 1)}`]); }
      else { const d = Math.sign(b.r - a.r), xa = X(a.a, 0) - d * off + (d < 0 ? X(a.b, a.r) - X(a.a, 0) : 0), xb = X(b.b, 0) + d * off + (d > 0 ? X(b.a, b.r) - X(b.b, 0) : 0); legs.push([a.i, `M${f1(xa)},${lo} V${hi} ${head(xa, hi, 0, -1)}`], [a.i + 1, `M${f1(xa + 9 * d)},${hi} H${f1(xb - 5 * d)} ${head(xb - 5 * d, hi, d, 0)}`], [b.i, `M${f1(xb)},${hi} V${lo} ${head(xb, lo, 0, 1)}`]); }
      legs.forEach(([i, d], j) => { show(way[j], true); set(way[j], { d, stroke: c, opacity: m.p.i === i ? 1 : 0.5 }); way[j].classList.toggle('is-now', m.p.i === i); });
    }
    // the needles that are held in this row
    const held = Object.values(at).filter(q => q.op === 'H').map(q => q.X), a = Math.min(...held) - 9, b = Math.max(...held) + 9, y = yF - 9; show(this.held, held.length); show(this.heldName, held.length); if (held.length) { set(this.held, { d: `M${f1(a)},${y + 5} V${y} H${f1(b)} V${y + 5}` }); set(this.heldName, { x: f1((a + b) / 2), y: y - 5 }); }
    // how far the back bed stands to one side: in the space it has left
    const r = cloth.rack(m), w = r * this.pitch, far = Math.abs(r) > 0.12; show(this.shift, far); show(this.shiftName, far && w > (small ? 30 : 44)); if (far) { const y = yB - 12; set(this.shift, { d: `M${f1(x0 + 4)},${y} H${f1(x0 + w - 5)} ${w > 14 ? head(x0 + w - 5, y, 1, 0) : ''}` }); if (this.shiftName.textContent !== '1 needle') { this.shiftName.textContent = ''; const l = small ? ['1', 'needle'] : ['1 needle']; l.forEach((t, i) => el('tspan', { x: 0, dy: i ? 10 : (1 - l.length) * 10 }, this.shiftName, t)); } for (const t of this.shiftName.children) set(t, { x: f1(x0 + w / 2) }); set(this.shiftName, { y: y - 9 }); }
  }

  // ----------------------------------------------------------------------------------------------
  // the carrier, and the yarn of this row: through every loop it has made so far, and on to the carrier
  // ----------------------------------------------------------------------------------------------
  yarn(m, at, dots, eye, needles) {
    const { cloth, o, s, yF, g, small } = this, [x0, x1] = this.ends, n = cloth.n, { d } = m, y = this.yC, free = cloth.edged; show(this.gripName, false);
    const at0 = eye ? this.x(eye[0]) : 0, here = !!eye && (free || cloth.slots || at0 > x0 - 4 && at0 < x1 + 4), x = free ? clamp(at0, x0 - 6, x1 + 6) : at0; show(g.carrier, here); show(g.yarn, !!eye); set(g.carrier, { transform: `translate(${pt([x, y])})` });
    // its name goes along in front of it, where no yarn is; at the end of the bed, behind it
    const called = here && m.p.yarn && at0 > x0 - 4 && at0 < x1 + 4 ? cloth.slots ? o.eye(m) : d > 0 ? `${o.eye ? o.eye(m) : 'carrier'} \u2192` : `\u2190 ${o.eye ? o.eye(m) : 'carrier'}` : ''; if (this.eyeName.textContent !== called) this.eyeName.textContent = called; if (called) { const w = called.length * (small ? 5.5 : 6.4) + 9, left = d > 0 ? x + w > this.W - 4 : x - w > 4; set(this.eyeName, { x: f1(left ? x - 9 : x + 9), y: y - 0.5, 'text-anchor': left ? 'end' : 'start' }); }
    this.float(m, at, dots); if (!eye) return;
    const made = p => needles.filter(q => ['K', 'T'].includes(cloth.op(q.id, { p }))).sort((a, b) => p.d * (a.x - b.x)).map(q => q.id), of = id => dots.find(q => q.l.id === id), spot = q => q && [q.x, q.y];
    const row = dots.filter(q => cloth.fresh(q.l, m)).map(q => [q.x, q.y, q.q.id]), runsOn = !cloth.slots && !free, there = k => (m.p.from == null || d * (k - m.p.from) > 0) && (m.p.to == null || d * (m.p.to - k) > 0);
    // (this is the middle of a wider bed: the needles beside the picture knit as the last ones in it do)
    if (runsOn) for (let i = 1; i <= 8; i++) for (const k of [-i, n - 1 + i]) { const xi = d * (m.X - k); if (xi >= STAGE.LAID && there(k) && cloth.op('F' + clamp(k, 0, n - 1), m) === 'K') row.push([this.x(k * P), yF - lift(xi) * s + 6]); }
    // where the row begins: at the last loop of the row before, wherever that is by now (null: outside the picture), or, with
    // nothing on the needles yet, at the gripper that holds the yarn's end beside the bed
    const prev = cloth.passes.filter(p => p.yarn && p.i < m.p.i).pop(), k0 = prev && made(prev).pop(), first = cloth.slots ? null : k0 ? (free || cloth.start(m)) && of(m.p.c0 + '.' + k0) : of('0.' + (cloth.start(m) || free && 'F' + (eye[0] < 0 ? 0 : n - 1))), old = first ? spot(first) : cloth.bare && !m.p.c0 ? [x0 + 5, yF - HEIGHT.REST * s + 6] : null; show(this.grip, old && !first); show(this.gripName, old && !first);
    row.sort((a, b) => d * (a[0] - b[0])); const last = row[row.length - 1] || old, to = [x, y], colour = o.look({ c: m.p.c0 + 1, id: '' }, m).c;
    // (it leans on the next hook, more and more, until that has it)
    const big = id => o.look({ c: m.p.c0 + 1, id: `${m.p.c0 + 1}.${id}` }, m).tag ? 8 : 6; let via = null; if (last && m.p.yarn) for (const [X, Y, op] of needles.filter(q => at[q.id]).map(q => [q.x / P, at[q.id].y + (q.bed === 'F' ? 1 : -1) * big(q.id), q.op]).concat(runsOn ? [-3, -2, -1, n, n + 1, n + 2].map(k => [k, yF - lift(d * (m.X - k)) * s + 6, there(k) ? cloth.op('F' + clamp(k, 0, n - 1), m) : '-']) : [])) { const xi = d * (m.X - X), w = xi / STAGE.LAID; if (w <= 0 || w >= 1 || op !== 'K' && op !== 'T') continue; const x = this.x(X * P); if (Math.abs(x - to[0]) < 3) continue; const f = clamp((x - last[0]) / (to[0] - last[0] || 1)); via = [x, lerp(lerp(last[1], to[1], f), Y, w * w * (3 - 2 * w))]; }
    // (round a corner: a wide one is cut off; where the yarn turns back it runs straight on to a small circle about the hook, round it, and
    // straight off it)
    const round = (a, b, c) => {
      const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, along = (e, l, f) => [b[0] + e[0] / l * f, b[1] + e[1] / l * f]; if (u[0] * v[0] <= 0) return ` L${pt(along(u, lu, Math.min(7, lu / 2)))} Q${pt(b)} ${pt(along(v, lv, Math.min(7, lv / 2)))}`;
      const R = clamp(lv / 2.5, 1.6, 4), way = u[1] * v[0] - u[0] * v[1] >= 0 ? 1 : -1, on = (e, l, side) => Math.atan2(e[1], e[0]) + side * way * Math.acos(Math.min(1, R / l)), A = on(u, lu, 1), B = on(v, lv, -1), turn = ((B - A) * way % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), at = f => [b[0] + R * Math.cos(f), b[1] + R * Math.sin(f)];
      return ` L${pt(at(A))} A${R.toFixed(1)},${R.toFixed(1)} 0 ${turn > Math.PI ? 1 : 0} ${way > 0 ? 1 : 0} ${pt(at(B))}`;
    };
    let link = ''; if (old && row.length) { const g = first && first.l.gone || 0, [X, Y] = row[0], u = lerp(old[0], X, g), b = lerp(old[1], Y, g), side = Math.abs(X - u) > 16 ? Math.sign(X - u) : 0, up = side ? 0 : Math.sign(b - Y); if (side || Math.abs(b - Y) > 10) link += `M${pt([u + (first ? 7 * side : 0), b - 5 * up])} L${pt([X - (side === d ? 7 * side : 0), Y + (side === d ? 0 : side ? 5 : 5 * up)])}`; }
    for (let i = 1; i < row.length; i++) link += this.over(row[i - 1], row[i], at, d); const done = cloth.slots ? 0 : clamp((d * (m.X - (d > 0 ? n - 1 : 0)) - Math.min(2.6, m.p.xb - 2)) / 1.6);
    set(this.link, { d: link, stroke: colour, opacity: (1 - done).toFixed(2) }); set(this.tail, { d: last ? `M${pt(last)}${via ? round(last, via, to) : ''} L${pt(to)}` : '', stroke: colour });
  }
  // the yarn from one new loop to the next, d: which way the row goes. Where it passes a needle that takes none it runs above that needle's hook
  over(a, b, at, d) {
    const A = [a[0] + 7 * d, a[1]], B = [b[0] - 7 * d, b[1]], by = Object.values(at).filter(q => q.bed === 'F' && q.id !== a[2] && q.id !== b[2] && d * (q.X - a[0]) > 1 && d * (b[0] - q.X) > 1); if (!by.length || !a[2] || !b[2]) return `M${pt(A)} L${pt(B)}`;
    const top = Math.min(...by.map(q => q.y)) - 9, l = by.map(q => q.X).sort((p, q) => d * (p - q)), p = l[0], q = l[l.length - 1], u = (p - A[0]) / 2, v = (B[0] - q) / 2; return `M${pt(A)} C${pt([A[0] + u, A[1]])} ${pt([p - u, top])} ${pt([p, top])} L${pt([q, top])} C${pt([q + v, top])} ${pt([B[0] - v, B[1]])} ${pt(B)}`;
  }
  // a float stays where it is until its needle knits again: drawn from the loops on either side of it, with its name
  float(m, at, dots) {
    const { cloth, o } = this, k = o.float, p = k && cloth.passes.filter(p => p.yarn && p.i <= m.p.i && cloth.op(k, { p }) === 'M').pop(), q = k && at[k], side = p && [-1, 1].map(i => dots.find(e => e.l.id === `${p.c0 + 1}.F${+k.slice(1) + i}`)), shown = !!p && side[0] && side[1] && (p === m.p || m.d * (m.X - cloth.home(k)) < STAGE.LEAVE), f = p && p !== m.p;
    show(this.past, shown && f); show(this.floatName, shown); if (!shown) return; if (f) set(this.past, { d: this.over([side[0].x, side[0].y, side[0].q.id], [side[1].x, side[1].y, side[1].q.id], at, 1), stroke: o.look(side[0].l, m).c }); set(this.floatName, { x: f1(q.X), y: f1(q.y - 15) });
  }
}

// ------------------------------------------------------------------------------------------------
// THE WHOLE BED, small: the carriage, the carriers on their rails and the rows so far. The 3D views show the needles in the
// dashed frame; needle 0 of the program is needle o.at of the bed's o.n
// ------------------------------------------------------------------------------------------------
export class BedStrip {
  // o.n: needles; o.at; o.carriers: { a: { name, colour, park } } (park: where it waits, in the bed's needles); o.yarn(c): whose
  // row c is; o.rows: how many finished rows are shown
  constructor(host, cloth, o) { Object.assign(this, { host, cloth, o }); host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); watch(host, this); }
  build() {
    const { svg, o, cloth } = this, W = this.W = this.host.clientWidth || 640, ids = Object.keys(o.carriers), side = 6.4, u = this.u = W / (o.n - 1 + 2 * side), rail = 15, top = 28; svg.innerHTML = ''; this.x = k => (k + side) * u;
    this.yN = top + rail * ids.length + 44; this.rowH = 6; const H = this.yN + 12 + this.rowH * (o.rows + 1) + 6; set(svg, { viewBox: `0 0 ${W} ${H}`, width: W, height: H }); const text = (x, y, t, a = 'start', c = 'km-map__t') => el('text', { x, y, class: c, 'text-anchor': a }, svg, t);
    this.C = {}; ids.forEach((id, i) => { const y = top + rail * i; el('line', { x1: 0, x2: W, y1: y, y2: y, class: 'km-strip__rail' }, svg); this.C[id] = { y }; });
    const g = this.g = { frame: el('rect', { x: this.x(o.at - 0.6), y: top + rail * ids.length - 4, width: this.x(o.at + cloth.n - 0.4) - this.x(o.at - 0.6), height: H - top - rail * ids.length, class: 'km-strip__frame' }, svg), rows: el('g', {}, svg), carriage: el('g', {}, svg), needles: el('path', { class: 'km-strip__needles' }, svg), yarn: el('g', {}, svg), carriers: el('g', {}, svg) };
    el('rect', { x: -4.5 * u, y: 4, width: 9 * u, height: this.yN - 14, rx: 4, class: 'km-strip__carriage' }, g.carriage); this.name = el('text', { x: -4.5 * u + 7, y: 17, class: 'km-map__t' }, g.carriage, W > 520 ? 'carriage' : '');
    for (const id of ids) { const c = o.carriers[id], q = el('g', {}, g.carriers), len = this.yN - 18 - this.C[id].y; el('path', { d: `M-7,-6.5 H7 V5.5 H2.5 L1.2,${len} H-1.2 L-2.5,5.5 H-7 Z`, fill: c.colour }, q); el('text', { x: 0, y: 3.6, class: 'km-strip__letter', 'text-anchor': 'middle' }, q, c.name); Object.assign(this.C[id], { g: q, line: el('path', { stroke: c.colour, class: 'km-strip__yarn', 'data-yarn': id }, g.yarn) }); }
    this.R = Array.from({ length: o.rows + 1 }, () => el('rect', { height: this.rowH - 1.2, y: 0 }, g.rows)); text(this.x(o.n - 0.55) + 8, this.yN + 32, W > 520 ? 'fabric' : '');
  }
  draw(m) {
    this.last = m; const { o, x, yN, rowH } = this, X = m.X + o.at, last = o.n - 1, d = m.d, now = m.p.yarn && m.p.by, park = {}; set(this.g.carriage, { transform: `translate(${x(X).toFixed(1)},0)` }); this.name.style.display = x(X - 4.5) < 0 || x(X - 4.5) + 66 > this.W ? 'none' : '';
    let path = ''; for (let k = 0; k <= last; k++) path += `M${x(k).toFixed(1)},${yN + 9} V${(yN - lift(d * (X - k)) * 1.15).toFixed(1)}`; set(this.g.needles, { d: path });
    // where each carrier is: taken along by the carriage, or left where it was put down last
    for (const id in o.carriers) { let at = o.carriers[id].park; for (const p of this.cloth.passes) { if (p.i > m.p.i) break; if (p.by !== id) continue; const l = Math.min(p.from, p.to) + o.at, r = Math.max(p.from, p.to) + o.at; at = p === m.p ? clamp(X, l, r) : p.to + o.at; } park[id] = at; set(this.C[id].g, { transform: `translate(${x(at).toFixed(1)},${this.C[id].y})` }); }
    // the rows: the one being made on top, from the side it started at as far as the carriage has got; the others move
    // down as it is made
    const c0 = m.p.c0 + 1, made = clamp(d > 0 ? (X - 2) / last : (last - X - 2) / last), f = clamp(made); this.R.forEach((r, i) => { const c = c0 - i, colour = o.carriers[o.yarn(c)].colour, a = i || d > 0 ? 0 : last * (1 - f), b = i || d < 0 ? last : last * f; set(r, { x: x(a - 0.45), width: Math.max(0, x(b + 0.45) - x(a - 0.45)) * (i || f > 0 ? 1 : 0), fill: colour, transform: `translate(0,${(yN + 13 + rowH * (i ? i - 1 + f : 0)).toFixed(1)})`, opacity: i === o.rows ? 1 - f : 1 }); });
    // each yarn, from its carrier to the needle or the edge it goes to
    const rowY = i => yN + 13 + rowH * (i ? i - 1 + f : 0) + rowH / 2, gone = d > 0 ? X : last - X;
    for (const id in o.carriers) { const busy = now === id, c = [...Array(o.rows).keys()].map(i => c0 - 1 - i).find(c => o.yarn(c) === id), tx = busy ? clamp(X - d * 1.4, 0, last) : 0, ty = !busy ? rowY(c0 - c) : gone < 1.4 ? lerp(rowY(c0 - c), yN + 4, clamp(gone / 1.4)) : lerp(yN + 4, rowY(0), clamp((gone - last - 1.4) / 1.4)); set(this.C[id].line, { d: `M${x(park[id]).toFixed(1)},${yN - 18} L${x(tx).toFixed(1)},${ty.toFixed(1)}` }); }
  }
}
