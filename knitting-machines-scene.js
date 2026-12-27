// Field Notes No. 05, "Needle by Needle": the animations' common frame.
//
// Every animation of needles and yarn is one of these: a program (what each needle does in each pass, Cloth in
// knitting-machines-yarn.js), a list of steps, and two or three drawings of the same moment:
//   the 3D view(s)   what it looks like (knitting-machines-3d.js, loaded when the animation comes near the screen)
//   the loop map     which needle has which loop, on which bed, at what height
//   the caption      what is happening and why
// All of them are drawn from one moment of the program, so they cannot disagree. The captions are the page's own text:
// the ordered list in the markup, one item per step.
import { readClip, readScene, P, HEIGHT, STAGE, lift, heightAt } from './knitting-machines-yarn.js';
import { makePlayer, bindPlay, REDUCE } from './knitting-machines.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, f) => a + (b - a) * f;
export const HUE = { passive: '#2fa3a3', active: '#5ff0dc', follow: '#A98CC8', a: '#2fa3a3', b: '#A98CC8', c: '#7880D8', d: '#B3DBB4' };
const DATA = new Map();
export function clip(name) { let q = DATA.get(name); if (!q) DATA.set(name, q = fetch(new URL(`./knitting-machines-data/${name}.json`, import.meta.url)).then(r => { if (!r.ok) throw new Error(name + ': ' + r.status); return r.json(); }).then(j => j.knit ? { knit: readClip(j.knit), edge: j.edge && readClip(j.edge) } : readScene(j))); return q; }
let KIT = null; export const kit = () => (KIT ||= import('./knitting-machines-3d.js').then(async K => { await K.ready(); return K; }));

// ------------------------------------------------------------------------------------------------
// TIME: steps, one after another: { t: [from, to] in the program's time, s: seconds on the screen }. Where part of a step
// should pass quicker (the carriage running on to the end of the bed), t: [from, a, ..., to] and s: [seconds for each part]
// ------------------------------------------------------------------------------------------------
export class Steps {
  constructor(list) {
    this.list = list.map(q => { const s = [q.s].flat(), sum = s.reduce((a, b) => a + b, 0); let a = 0; return { t: q.t, sum, at: [0, ...s.map(v => (a += v) / sum)] }; });
    this.total = this.list.reduce((a, q) => a + q.sum, 0); let a = 0; this.at0 = this.list.map(q => { const b = a; a += q.sum / this.total; return b; });
  }
  // T: 0..1, the player's own time
  at(T) { const { list, at0, total } = this; let i = list.length - 1; while (i > 0 && T < at0[i]) i--; const q = list[i], f = clamp((T - at0[i]) * total / q.sum); let j = 0; while (j < q.t.length - 2 && f >= q.at[j + 1]) j++; return { i, f, t: lerp(q.t[j], q.t[j + 1], clamp((f - q.at[j]) / (q.at[j + 1] - q.at[j]))) }; }
  // the player's time at which step i begins, or f (0..1) of the way through it
  start(i, f = 0) { return Math.min(0.9999, this.at0[i] + 1e-6 + f * this.list[i].sum / this.total); }
}

// ------------------------------------------------------------------------------------------------
// THE LOOP MAP: the beds as rows, needles as columns under (and over) the ones in the 3D view, each loop where it is
// ------------------------------------------------------------------------------------------------
let CLIP = 0;
const NS = 'http://www.w3.org/2000/svg', el = (tag, at = {}, parent = null, text = null) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (text != null) n.textContent = text; parent && parent.appendChild(n); return n; }, set = (n, at) => { for (const k in at) { const v = String(at[k]); if (n.getAttribute(k) !== v) n.setAttribute(k, v); } };
const LEVELS = { transfer: ['transfer height', HEIGHT.TRANSFER], clear: ['clearing height', HEIGHT.CLEAR], tuck: ['tuck height', HEIGHT.TUCK], rest: ['rest', HEIGHT.REST], knock: ['knock-over', HEIGHT.KNOCK] };
export class LoopMap {
  // o.span: [x0, x1] in mm, the same stretch as the 3D view above it; o.levels: names from LEVELS; o.look(loop): { c, tag };
  // o.count(k): the number a needle carries on the page
  constructor(host, cloth, o) { Object.assign(this, { host, cloth, o }); this.two = cloth.back.length > 0; host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(host.clientWidth - this.W) > 1) { this.build(); this.last && this.draw(this.last); } }).observe(host); }
  build() {
    const { svg, cloth, o, two } = this, W = this.W = this.host.clientWidth || 640, small = W < 480, s = this.s = small ? 3 : 3.7, high = l => l === 'transfer' && cloth.upper ? HEIGHT.UP : LEVELS[l][1]; svg.innerHTML = '';
    const top = Math.max(...o.levels.map(high)), low = Math.min(...o.levels.map(high)), gap = two ? top + 2 : 0, num = 16, head = 24;
    // from the top: (the back bed's numbers and needles,) the gap, the front bed's needles, their numbers
    const yB = two ? num + (-low + 5) * s : 0; this.yB = yB; this.yF = two ? yB + gap * s : head + (top + 1.5) * s; const H = this.H = this.yF + (-low + 4.6) * s + num + 1 + (!cloth.bare && cloth.passes.some(p => Object.values(p.op || {}).includes('T')) ? 14 : 0); set(svg, { viewBox: `0 0 ${W} ${H}`, width: W, height: H }); this.x = mm => (mm - o.span[0]) / (o.span[1] - o.span[0]) * W;
    this.clipId ||= 'km-clip-' + CLIP++; const clip = cloth.slots ? { 'clip-path': `url(#${this.clipId})` } : {}, g = this.g = { lines: el('g', {}, svg), cam: el('path', { class: 'km-map__cam' }, svg), beds: el('g', {}, svg), nums: el('g', clip, svg), yarn: el('g', { 'clip-path': `url(#${this.clipId})`, 'data-yarn': '' }, svg), needles: el('g', clip, svg), loops: el('g', { ...clip, 'data-yarn': '' }, svg), carrier: el('g', { class: 'km-map__carrier' }, svg) };
    { const c = el('clipPath', { id: this.clipId }, svg), [a, b] = cloth.ends(); el('rect', { x: this.x(a * P), y: 0, width: this.x(b * P) - this.x(a * P), height: H }, c); }
    const [e0, e1] = cloth.ends(), x0 = this.x(e0 * P), x1 = this.x(e1 * P), most = Math.max(0, ...cloth.passes.map(p => p.rack ? Math.max(...p.rack) : 0)), room = W - x1 - 8;
    // (a word that is too long for the space beside the bed goes on two lines)
    const beside = (y, name) => { const t = el('text', { x: x0 - 6, y: y + 3.5, class: 'km-map__t' + (small ? ' km-map__t--s' : ''), 'text-anchor': 'end' }, g.lines, name), wide = () => t.getComputedTextLength && t.getComputedTextLength() > x0 - 8; if (wide()) t.textContent = name = name.replace(' height', ''); if (!wide()) return; const l = name.split(/ |(?<=-)/); if (l.length < 2) return void set(t, { textLength: (x0 - 8).toFixed(1), lengthAdjust: 'spacingAndGlyphs' }); t.textContent = ''; l.forEach((w, i) => el('tspan', { x: x0 - 6, dy: i ? 9 : (1 - l.length) * 4.5 }, t, w)); };
    for (const l of o.levels) { const y = this.yF - high(l) * s; el('line', { x1: x0, x2: x1, y1: y, y2: y, class: 'km-map__level' }, g.lines); beside(y, LEVELS[l][0]); }
    // a bed's name stands beside it, on as many lines as it needs
    const bed = (y, up, name) => {
      const q = el('g', {}, g.beds); el('rect', { x: x0, y: up ? y : 0, width: x1 - x0, height: up ? H - y : y, class: 'km-map__bed' }, q); el('line', { x1: x0, x2: x1, y1: y, y2: y, class: 'km-map__edge' }, q); if (!two) return; if (!up) g.back = q;
      const lines = [], fits = n => n.length * 6.35 <= room; for (const word of name.split(' ')) { const l = lines.length - 1; if (l >= 0 && fits(lines[l] + ' ' + word)) lines[l] += ' ' + word; else lines.push(word); } const left = !up && most > 0; lines.forEach((t, i) => el('text', { x: left ? x0 - 6 : x1 + 6, y: up ? y + 14 + i * 13 : left ? 12 + i * 13 : y - 6 - (lines.length - 1 - i) * 13, class: 'km-map__t', ...(left ? { 'text-anchor': 'end' } : {}) }, g.beds, t));
    };
    bed(this.yF, true, cloth.upper ? 'front lower bed' : 'front bed'); if (two) bed(yB, false, cloth.upper ? 'back upper bed' : 'back bed');
    this.N = {}; for (const [bedId, ks] of [['F', cloth.slots || [...Array(cloth.n).keys()]], [cloth.bb, cloth.back]]) for (const k of ks) { const n = el('g', { class: 'km-map__needle' }, g.needles); this.N[bedId + k] = { g: n, stem: el('line', {}, n), hook: el('path', {}, n), num: el('text', { class: 'km-map__n', 'text-anchor': 'middle', y: bedId === 'F' ? H - 4 : 12 }, g.nums, o.count ? o.count(k) : k + 1) }; }
    this.L = new Map(); this.link = el('path', { class: 'km-map__yarn' }, g.yarn); this.tail = el('path', { class: 'km-map__yarn' }, g.yarn); this.grip = el('rect', { x: x0 + 1, y: this.yF - HEIGHT.REST * s + 1, width: 6, height: 10, class: 'km-map__grip' }, g.yarn); this.ends = [x0, x1]; this.mark = el('path', { d: 'M-5,-7 L5,-7 L0,0 Z' }, g.carrier); this.yC = two ? yB + 24 : 13; beside(this.yC - 3.5, o.eye || 'carrier');
  }
  draw(m) {
    this.last = m; if (this.g.back) set(this.g.back, { transform: `translate(${(this.x(this.cloth.rack(m) * P) - this.x(0)).toFixed(1)},0)` }); const { cloth, o, s, yF, yB, H } = this, needles = cloth.needles(m), on = cloth.loops(m), eye = cloth.eye(m) || (cloth.edged ? cloth.parked(m) : null), at = {}, live = new Set(), dots = [];
    for (const q of needles) { const n = this.N[q.slot ?? q.id]; if (!n) continue; const x = this.x(q.x); if (q.slot) { n.num.style.display = x < this.ends[0] + 9 || x > this.ends[1] - 9 ? 'none' : ''; if (n.no !== q.no) n.num.textContent = n.no = q.no; } const F = q.bed === 'F', y = F ? yF - q.u * s : yB + q.u * s, d = F ? 1 : -1; at[q.id] = { x, y, q }; set(n.stem, { x1: x, x2: x, y1: F ? H - 18 : 18, y2: y + 4 * d }); set(n.hook, { d: `M${x},${y + 5 * d} V${y} a3.2,3.2 0 0 ${F ? 1 : 0} 6.4,0 v${2.5 * d}` }); set(n.num, { x }); n.g.classList.toggle('is-busy', Math.abs(q.u - HEIGHT.REST) > 0.4); }
    // where a loop is: a new one goes with the hook. An old one goes up with it as far as the bed's edge, where the fabric
    // holds it, and the needle slides on through it. One that changes needle goes over from the one to the other
    const spot = (id, l, under = 0) => {
      const { x, y, q } = at[id], F = q.bed === 'F', e = F ? yF : yB, d = F ? 1 : -1, r = o.look(l, m).tag ? 8 : 6, held = e - d * (Math.min(Math.max(r + 1, (q.u - 17.2) * s), q.op === 'T' ? heightAt('T', id, STAGE.LAID) * s - r - 17 : 1e3) + under * 17), hook = y + d * r, rides = q.op === 'K' && m.d * (m.X - q.x / P) > 0 ? held : d > 0 ? Math.max(hook, held) : Math.min(hook, held);
      if (l.gone !== undefined) return [x, held]; if (l.from && at[l.from]) { const [a, b] = spot(l.from, { at: 'spread' }), w = l.way * l.way * (3 - 2 * l.way); return [lerp(a, x, w), lerp(b, rides, w)]; }
      return [x, l.shared ? null : cloth.fresh(l, m) ? hook : rides];
    };
    // (loops that stay together on a needle are drawn one above the other: the youngest in its place in the hook, each older one next to it,
    // nearer the bed. A stitch that is being knitted goes down through them)
    // (a tucked yarn is in the hook as soon as the carrier has passed. Here it is still on its way there, leaning on the hook, until a knitted one would be laid)
    const had = {}; for (const id in on) had[id] = on[id].filter(l => !(l.tuck && at[id] && cloth.fresh(l, m) && m.d * (m.X - at[id].q.x / P) < STAGE.LAID)); for (const q of on.off) (had[q.on] ||= []).push(q);
    for (const id in had) { if (!at[id]) continue; const d = id[0] === 'F' ? 1 : -1, stay = had[id].filter(q => !cloth.fresh(q, m) || q.tuck), all = had[id].map(q => [q, spot(id, q, Math.max(0, stay.indexOf(q)))]).filter(q => q[1][1] !== null), l = all.filter(([q]) => stay.includes(q)); for (let i = l.length - 2; i >= 0; i--) { const y = l[i + 1][1][1] + d * 17; l[i][1][1] = d > 0 ? Math.max(l[i][1][1], y) : Math.min(l[i][1][1], y); } const comes = all.some(([q]) => cloth.fresh(q, m) && !q.tuck); for (const q of all) { q.open = comes && !cloth.fresh(q[0], m); q.bare = q.open && d * (at[id].y - q[1][1]) > 7; live.add(q[0].id); dots.push(q); } }
    // (an old loop that a new one is being drawn through is an open ring, its letter beside it, and in it once the needle has gone)
    for (const { 0: q, 1: [x, y], open, bare } of dots) { let n = this.L.get(q.id); if (!n) { const g = el('g', { class: 'km-map__loop', 'data-loop': q.id }, this.g.loops), hole = el('ellipse', { rx: 11, ry: 7.8, class: 'km-map__plate' }, g), fade = el('g', {}, g); n = { g, hole, fade, ring: el('ellipse', { rx: 7.5, ry: 5.2 }, fade), plate: el('rect', { y: -7, width: 11, height: 14, rx: 3, class: 'km-map__plate', 'data-mark': '' }, fade), t: el('text', { 'text-anchor': 'middle', y: 3.9 }, fade) }; this.L.set(q.id, n); } const k = o.look(q, m); n.g.style.display = ''; n.fade.style.opacity = q.gone ? (1 - q.gone).toFixed(2) : ''; set(n.g, { transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }); n.g.classList.toggle('is-tagged', !!k.tag); const ring = k.tag && open, by = ring && !bare; n.g.classList.toggle('is-open', !!ring); set(n.ring, { stroke: k.c, fill: k.tag && !ring ? k.c : 'none', rx: ring ? 11 : k.tag ? 8 : 7, ry: ring ? 7.8 : k.tag ? 7 : 4.6 }); n.hole.style.display = k.tag && bare ? '' : 'none'; n.plate.style.display = by ? '' : 'none'; set(n.plate, { x: 17 * m.d - 5.5 }); set(n.t, { x: by ? 17 * m.d : 0, fill: ring ? k.c : '' }); const tag = k.tag && !(cloth.slots && (x < this.ends[0] + 9 || x > this.ends[1] - 9)) ? k.tag : ''; if (n.t.textContent !== tag) n.t.textContent = tag; }
    for (const [id, n] of this.L) if (!live.has(id)) n.g.style.display = 'none';
    // the cam track: the height the knitting cams give each needle when the carriage is here; not drawn at needles that do
    // something else in this row
    if (m.p.yarn) { let d = '', pen = false; const [a, b] = cloth.ends(); for (let i = 0; i <= 90; i++) { const k = a + (b - a) * i / 90, on = cloth.op('F' + clamp(Math.round(k), 0, cloth.n - 1), m) === 'K'; if (on) d += (pen ? 'L' : 'M') + this.x(k * P).toFixed(1) + ',' + (yF - lift(m.d * (m.X - k)) * s).toFixed(1); pen = on; } set(this.g.cam, { d }); this.g.cam.style.display = ''; } else this.g.cam.style.display = 'none';
    // the carrier, and the yarn of this row: through every loop it has made so far, and on to the carrier. Past the end of
    // the bed the carrier's mark stays at the edge, on its side
    const c = this.g.carrier, [x0, x1] = this.ends; c.dataset.by = m.p.by ?? '';       // (which carrier the mark stands for, where there are several)
    this.g.yarn.style.display = c.style.display = eye ? '' : 'none'; if (!eye) return;
    const at_ = p => needles.filter(q => ['K', 'T'].includes(cloth.op(q.id, { p }))).sort((a, b) => p.d * (a.x - b.x)).map(q => q.id);
    const { d } = m, at0 = this.x(eye[0]), x = clamp(at0, x0 + 4, x1 - 4), y = this.yC; set(c, { transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }); set(this.mark, { transform: at0 < x0 - 8 ? 'rotate(90,0,-4)' : at0 > x1 + 8 ? 'rotate(-90,0,-4)' : '' });
    const row = dots.filter(q => cloth.fresh(q[0], m)).map(q => q[1]), n = cloth.n, runsOn = !cloth.slots && !cloth.edged, there = k => (m.p.from == null || d * (k - m.p.from) > 0) && (m.p.to == null || d * (m.p.to - k) > 0);
    // (this is the middle of a wider bed: the needles beside the picture knit as the last ones in it do)
    if (runsOn) for (let i = 1; i <= 8; i++) for (const k of [-i, n - 1 + i]) { const xi = d * (m.X - k); if (xi >= STAGE.LAID && there(k) && cloth.op('F' + clamp(k, 0, n - 1), m) === 'K') row.push([this.x(k * P), yF - lift(xi) * s + 6]); }
    // where the row begins: at the last loop of the row before, wherever that is by now (null: outside the picture), or, with
    // nothing on the needles yet, at the gripper that holds the yarn's end beside the bed (a new yarn too. With several carriers, the row before is
    // the last one of this row's own yarn; where that was a tuck another yarn's stitch has cast off since, the yarn runs on from that stitch)
    const prev = cloth.passes.filter(p => p.yarn && p.i < m.p.i && (m.p.by == null || p.by === m.p.by)).pop(), k0 = prev && [...at_(prev)].pop(), fresh = !prev && m.p.by != null && cloth.old != null && m.p.by !== cloth.old, first = cloth.slots || fresh ? null : k0 ? (cloth.edged || cloth.start(m)) && (dots.find(q => q[0].id === (prev.c0 + 1) + '.' + k0) || (m.p.by != null && dots.filter(q => q[0].id.split('.')[1] === k0).pop())) : dots.find(q => q[0].id === '0.' + (cloth.start(m) || cloth.edged && 'F' + (eye[0] < 0 ? 0 : n - 1))), old = first ? first[1] : fresh || (cloth.bare && !m.p.c0) ? [x0 + 5, yF - HEIGHT.REST * s + 6] : null; this.grip.style.display = old && !first ? '' : 'none';
    row.sort((a, b) => d * (a[0] - b[0])); const p = q => q[0].toFixed(1) + ',' + q[1].toFixed(1), last = row[row.length - 1] || old, to = [cloth.edged ? x : at0, y], c1 = o.look({ c: m.p.c0 + 1, id: '' }, m).c;
    // (it leans on the next hook, more and more, until that has it)
    const lies = id => o.look({ c: m.p.c0 + 1, id: `${m.p.c0 + 1}.${id}` }, m).tag ? 8 : 6; let via = null; if (last && m.p.yarn) for (const [X, Y, op] of needles.filter(q => at[q.id]).map(q => [q.x / P, at[q.id].y + (q.bed === 'F' ? 1 : -1) * lies(q.id), q.op]).concat(runsOn ? [-3, -2, -1, n, n + 1, n + 2].map(k => [k, yF - lift(d * (m.X - k)) * s + 6, there(k) ? cloth.op('F' + clamp(k, 0, n - 1), m) : '-']) : [])) { const xi = d * (m.X - X), w = xi / STAGE.LAID; if (w <= 0 || w >= 1 || op !== 'K' && op !== 'T') continue; const x = this.x(X * P); if (Math.abs(x - to[0]) < 3) continue; const f = clamp((x - last[0]) / (to[0] - last[0] || 1)); via = [x, lerp(lerp(last[1], to[1], f), Y, w * w * (3 - 2 * w))]; }
    // (round a corner: a wide one is cut off; where the yarn turns back it runs straight on to a small circle about the hook, round it, and
    // straight off it)
    const round = (a, b, c) => {
      const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, along = (e, l, f) => [b[0] + e[0] / l * f, b[1] + e[1] / l * f]; if (u[0] * v[0] <= 0) return ` L${p(along(u, lu, Math.min(7, lu / 2)))} Q${p(b)} ${p(along(v, lv, Math.min(7, lv / 2)))}`;
      const R = clamp(lv / 2.5, 1.6, 4), way = u[1] * v[0] - u[0] * v[1] >= 0 ? 1 : -1, on = (e, l, side) => Math.atan2(e[1], e[0]) + side * way * Math.acos(Math.min(1, R / l)), A = on(u, lu, 1), B = on(v, lv, -1), turn = ((B - A) * way % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), at = f => [b[0] + R * Math.cos(f), b[1] + R * Math.sin(f)];
      return ` L${p(at(A))} A${R.toFixed(1)},${R.toFixed(1)} 0 ${turn > Math.PI ? 1 : 0} ${way > 0 ? 1 : 0} ${p(at(B))}`;
    };
    let link = ''; if (old && row.length) { const g = first && first[0].gone || 0, [X, Y] = row[0], u = lerp(old[0], X, g), b = lerp(old[1], Y, g), side = Math.abs(X - u) > 16 ? Math.sign(X - u) : 0, up = side ? 0 : Math.sign(b - Y); if (side || Math.abs(b - Y) > 10) link += `M${p([u + (first ? 7 * side : 0), b - 5 * up])} L${p([X - (side === d ? 7 * side : 0), Y + (side === d ? 0 : side ? 5 : 5 * up)])}`; }
    for (let i = 1; i < row.length; i++) link += `M${p([row[i - 1][0] + 7 * d, row[i - 1][1]])} L${p([row[i][0] - 7 * d, row[i][1]])}`; const done = cloth.slots ? 0 : clamp((d * (m.X - (d > 0 ? n - 1 : 0)) - Math.min(2.6, m.p.xb - 2)) / 1.6);
    set(this.link, { d: link, stroke: c1, opacity: (1 - done).toFixed(2) }); set(this.tail, { d: last ? `M${p(last)}${via ? round(last, via, to) : ''} L${p(to)}` : '', stroke: c1 });
  }
}

// ------------------------------------------------------------------------------------------------
// THE WHOLE BED, small: the carriage, the carriers on their rails and the rows so far. The 3D views show the needles in the
// dashed frame; needle 0 of the program is needle o.at of the bed's o.n
// ------------------------------------------------------------------------------------------------
export class BedStrip {
  // o.n: needles; o.at; o.carriers: { a: { name, colour, park } } (park: where it waits, in the bed's needles); o.yarn(c): whose
  // row c is; o.rows: how many finished rows are shown
  constructor(host, cloth, o) { Object.assign(this, { host, cloth, o }); host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(host.clientWidth - this.W) > 1) { this.build(); this.last && this.draw(this.last); } }).observe(host); }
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

// ------------------------------------------------------------------------------------------------
// THE FRAME: mountScene(el, def) sets an animation up. def: {
//   name, map (options for LoopMap), strip (options for BedStrip, where the whole bed is shown too; map and strip can also be
//   functions that make another drawing: (host, cloth) => { draw(m) }), views(K, S, host): { views, draw(m, now, D) }, still: the moment shown at first,
//   each(now): called when a step begins,
//   and either one program or, under `variants`, several to choose from (the page has one list of steps for each):
//   { cloth, steps, data: clip names, attach(cloth, clips), drawing(K, cloth) }
// }
// ------------------------------------------------------------------------------------------------
export function mountScene(root, def) {
  const variants = def.variants || { '': def }, keys = Object.keys(variants), lists = keys.map(k => root.querySelector(k ? `.km-an__steps[data-variant="${k}"]` : '.km-an__steps')), grid = root.querySelector('.km-an__grid'), mapHost = root.querySelector('.km-an__map'), stripHost = root.querySelector('.km-an__strip');
  const say = document.createElement('p'); say.className = 'km-an__say'; grid ? grid.append(say) : lists[0].before(say); root.classList.add('is-live');
  const S = { root, def, i: -1, key: null, clips: {}, drawn: {} };
  keys.forEach((k, v) => { const q = variants[k]; q.time = new Steps(q.steps); q.items = [...lists[v].children]; q.btns = q.items.map((li, i) => { const b = document.createElement('button'), n = li.querySelector('b'); b.type = 'button'; b.className = 'km-an__step'; b.textContent = n.textContent.replace(/[.:]\s*$/, ''); b.addEventListener('click', () => { hold(); player.seek(q.time.start(i)); }); li.prepend(b); return b; }); });
  const bar = document.createElement('div'); bar.className = 'km-controls km-an__bar'; bar.innerHTML = '<button type="button" class="km-btn" data-km-play aria-pressed="false">Play</button><label class="km-label km-label--inline km-an__scrub"><span>Scrub</span><input class="km-range km-range--wide" type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the animation"></label>'; lists[lists.length - 1].after(bar);
  const scrub = bar.querySelector('input'), hold = () => { player.userPaused = true; player.pause(); };
  const draw = T => {
    const V = S.now_, q = V.time.at(T), m = V.cloth.when(q.t); S.now = { ...q, T, m, key: S.key };
    if (q.i !== S.i) { S.i = q.i; V.btns.forEach((b, i) => { if (i === q.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); const c = V.items[q.i].cloneNode(true); c.querySelector('button').remove(); say.innerHTML = c.innerHTML; def.each && def.each(S.now); }
    S.map && S.map.draw(m); S.strip && S.strip.draw(m); if (S.api && S.drawn[S.key]) S.api.draw(m, S.now, S.drawn[S.key]); scrub.value = Math.round(T * 1000);
  };
  // choose a program
  const use = (key, first) => {
    S.key = key; S.now_ = variants[key]; S.cloth = S.now_.cloth; S.i = -1; lists.forEach((l, i) => { l.hidden = keys[i] !== key; }); if (mapHost) S.map = typeof def.map === 'function' ? def.map(mapHost, S.cloth) : new LoopMap(mapHost, S.cloth, { ...def.map, ...S.now_.map }); if (stripHost) S.strip = typeof def.strip === 'function' ? def.strip(stripHost, S.cloth) : new BedStrip(stripHost, S.cloth, def.strip); if (first) return;
    player.duration = S.now_.time.total; pick && [...pick.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.variant === key))); S.K && prepare(); player.seek(0); if (!player.userPaused && !REDUCE) player.play();
  };
  const pick = root.querySelector('.km-an__pick'); pick && pick.addEventListener('click', e => { const b = e.target.closest('button[data-variant]'); if (b && b.dataset.variant !== S.key) use(b.dataset.variant); });
  use(keys[0], true); pick && [...pick.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.variant === S.key)));
  const player = S.player = makePlayer(def.name, root, { duration: S.now_.time.total, render: draw, still: def.still ?? 0 });
  bindPlay(bar.querySelector('[data-km-play]'), player); scrub.addEventListener('input', () => { hold(); player.seek(scrub.value / 1000); });
  player.scene = S; player.step = (i, f) => player.seek(S.now_.time.start(i, f)); player.use = use;
  // the 3D part: when the animation is a screen away
  const hosts = [...root.querySelectorAll('[data-km3d]')]; if (!hosts.length) return player;
  const prepare = () => { const key = S.key, V = S.now_; return (V.ready ||= Promise.all(V.data.map(clip)).then(c => { V.attach(V.cloth, c); S.drawn[key] = V.drawing(S.K, V.cloth); })).then(() => { if (S.key === key) player.redraw(); }); };
  const go = () => (S.loading ||= kit().then(K => { S.K = K; S.api = def.views(K, S, name => hosts.find(h => h.dataset.km3d === name)); return prepare(); }).then(() => { hosts.forEach(h => h.classList.add('is-on')); return S; }).catch(e => { console.error('3D drawing:', e); root.classList.add('is-flat'); }));
  player.load = () => go().then(() => prepare()); if (typeof IntersectionObserver === 'function') { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '100% 0px' }); io.observe(root); } else go();
  const home = document.createElement('button'); home.type = 'button'; home.className = 'km-btn km-an__home'; home.textContent = 'Reset view'; home.hidden = true; home.addEventListener('click', () => { S.api.views.forEach(v => v.home()); home.hidden = true; player.redraw(); }); bar.append(home); S.turned = () => { home.hidden = false; if (!player.playing) player.redraw(); };
  return player;
}
