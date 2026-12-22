// Field Notes No. 05, "Needle by Needle": the animations' common frame.
//
// Every animation of needles and yarn is one of these: a program (what each needle does in each pass, Cloth in
// knitting-machines-yarn.js), a list of steps, and two or three drawings of the same moment:
//   the 3D view(s)   what it looks like (knitting-machines-3d.js, loaded when the animation comes near the screen)
//   the loop map     which needle has which loop, on which bed, at what height
//   the caption      what is happening and why
// All of them are drawn from one moment of the program, so they cannot disagree. The captions are the page's own text:
// the ordered list in the markup, one item per step.
import { Cloth, readClip, readScene, P, HEIGHT, lift } from './knitting-machines-yarn.js';
import { makePlayer, bindPlay, registry, REDUCE } from './knitting-machines.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, f) => a + (b - a) * f;
export const HUE = { passive: '#2fa3a3', active: '#5ff0dc', follow: '#A98CC8', steel: '#cfd5d6' };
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
  start(i) { return Math.min(0.9999, this.at0[i] + 1e-6); }
}

// ------------------------------------------------------------------------------------------------
// THE LOOP MAP: the beds as rows, needles as columns under (and over) the ones in the 3D view, each loop where it is
// ------------------------------------------------------------------------------------------------
const NS = 'http://www.w3.org/2000/svg', el = (tag, at = {}, parent = null, text = null) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (text != null) n.textContent = text; parent && parent.appendChild(n); return n; }, set = (n, at) => { for (const k in at) { const v = String(at[k]); if (n.getAttribute(k) !== v) n.setAttribute(k, v); } };
const LEVELS = { transfer: ['transfer height', HEIGHT.TRANSFER], clear: ['clearing height', HEIGHT.CLEAR], tuck: ['tuck height', HEIGHT.TUCK], rest: ['rest', HEIGHT.REST], knock: ['knock-over', HEIGHT.KNOCK] };
export class LoopMap {
  // o.span: [x0, x1] in mm, the same stretch as the 3D view above it; o.levels: names from LEVELS; o.look(loop): { c, tag };
  // o.count(k): the number a needle carries on the page
  constructor(host, cloth, o) { Object.assign(this, { host, cloth, o }); this.two = cloth.back.length > 0; host.innerHTML = ''; this.svg = el('svg', { 'aria-hidden': 'true' }, host); this.build(); if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (Math.abs(host.clientWidth - this.W) > 1) { this.build(); this.last && this.draw(this.last); } }).observe(host); }
  build() {
    const { svg, cloth, o, two } = this, W = this.W = this.host.clientWidth || 640, small = W < 480, s = this.s = small ? 3 : 3.7; svg.innerHTML = '';
    const top = Math.max(...o.levels.map(l => LEVELS[l][1])), low = Math.min(...o.levels.map(l => LEVELS[l][1])), gap = two ? top + 2 : 0, num = 16, head = 24;
    // from the top: (the back bed's numbers and needles,) the gap, the front bed's needles, their numbers
    const yB = two ? num + (-low + 5) * s : 0; this.yB = yB; this.yF = two ? yB + gap * s : head + (top + 1.5) * s; const H = this.H = this.yF + (-low + 4) * s + num; set(svg, { viewBox: `0 0 ${W} ${H}`, width: W, height: H }); this.x = mm => (mm - o.span[0]) / (o.span[1] - o.span[0]) * W;
    const g = this.g = { lines: el('g', {}, svg), cam: el('path', { class: 'km-map__cam' }, svg), beds: el('g', {}, svg), yarn: el('path', { class: 'km-map__yarn' }, svg), needles: el('g', {}, svg), loops: el('g', {}, svg), carrier: el('g', { class: 'km-map__carrier' }, svg) };
    const x0 = this.x(-P * 0.62), x1 = this.x((cloth.n - 1) * P + P * 0.62), most = Math.max(0, ...cloth.passes.map(p => p.rack ? Math.max(...p.rack) : 0)), room = W - x1 - 8;
    for (const l of o.levels) { const y = this.yF - LEVELS[l][1] * s; el('line', { x1: x0, x2: x1, y1: y, y2: y, class: 'km-map__level' }, g.lines); const t = el('text', { x: x0 - 6, y: y + 3.5, class: 'km-map__t' + (small ? ' km-map__t--s' : ''), 'text-anchor': 'end' }, g.lines, small ? LEVELS[l][0].replace(' height', '') : LEVELS[l][0]); if (t.getComputedTextLength && t.getComputedTextLength() > x0 - 8) t.textContent = LEVELS[l][0].replace(' height', ''); }
    // a bed's name stands beside it, on as many lines as it needs
    const bed = (y, up, name) => {
      const q = el('g', {}, g.beds); el('rect', { x: x0, y: up ? y : 0, width: x1 - x0, height: up ? H - y : y, class: 'km-map__bed' }, q); el('line', { x1: x0, x2: x1, y1: y, y2: y, class: 'km-map__edge' }, q); if (!two) return; if (!up) g.back = q;
      const lines = [], fits = n => n.length * 6.35 <= room; for (const word of name.split(' ')) { const l = lines.length - 1; if (l >= 0 && fits(lines[l] + ' ' + word)) lines[l] += ' ' + word; else lines.push(word); } const left = !up && most > 0; lines.forEach((t, i) => el('text', { x: left ? x0 - 6 : x1 + 6, y: up ? y + 14 + i * 13 : left ? 12 + i * 13 : y - 6 - (lines.length - 1 - i) * 13, class: 'km-map__t', ...(left ? { 'text-anchor': 'end' } : {}) }, g.beds, t));
    };
    bed(this.yF, true, cloth.upper ? 'front lower bed' : 'front bed'); if (two) bed(yB, false, cloth.upper ? 'back upper bed' : 'back bed');
    this.N = {}; for (const [bedId, ks] of [['F', [...Array(cloth.n).keys()]], [cloth.bb, cloth.back]]) for (const k of ks) { const n = el('g', { class: 'km-map__needle' }, g.needles); this.N[bedId + k] = { g: n, stem: el('line', {}, n), hook: el('path', {}, n), num: el('text', { class: 'km-map__n', 'text-anchor': 'middle', y: bedId === 'F' ? H - 4 : 12 }, g.beds, o.count ? o.count(k) : k + 1) }; }
    this.L = new Map(); el('path', { d: 'M-5,-7 L5,-7 L0,0 Z' }, g.carrier); this.word = el('text', { class: 'km-map__t', 'text-anchor': 'middle', y: -10 }, g.carrier, 'carrier');
  }
  draw(m) {
    this.last = m; if (this.g.back) set(this.g.back, { transform: `translate(${(this.x(this.cloth.rack(m) * P) - this.x(0)).toFixed(1)},0)` }); const { cloth, o, s, yF, yB, H } = this, needles = cloth.needles(m), on = cloth.loops(m), eye = cloth.eye(m), at = {}; const live = new Set(), dots = [];
    for (const q of needles) { const n = this.N[q.id]; if (!n) continue; const x = this.x(q.x), F = q.bed === 'F', y = F ? yF - q.u * s : yB + q.u * s, d = F ? 1 : -1; at[q.id] = { x, y, q }; set(n.stem, { x1: x, x2: x, y1: F ? H - 18 : 18, y2: y + 4 * d }); set(n.hook, { d: `M${x},${y + 5 * d} V${y} a3.2,3.2 0 0 ${F ? 1 : 0} 6.4,0 v${2.5 * d}` }); set(n.num, { x }); n.g.classList.toggle('is-busy', Math.abs(q.u - HEIGHT.REST) > 0.4); }
    // where a loop sits on its needle: in the hook, moving with it, or held at the bed's edge while the needle slides through it
    const spot = (id, l) => { const { x, y, q } = at[id], F = q.bed === 'F', e = F ? yF : yB, d = F ? 1 : -1, held = e - d * Math.max(1.2, q.u - 17.2) * s, hook = y + d * 6; let yy = l.at === 'hook' ? hook : l.at === 'over' ? e - d * 0.4 * s : held; if (l.shared && l.at === 'stem') yy = null; return [x, yy]; };
    for (const id in on) { if (!at[id]) continue; const l = on[id].map(q => [q, spot(id, q)]).filter(q => q[1][1] !== null).sort((a, b) => a[1][1] - b[1][1]); for (let i = 1; i < l.length; i++) { const o = l[i - 1][1][1] + 13 - l[i][1][1]; if (o > 0) { for (let j = 0; j < i; j++) l[j][1][1] -= o / 2; for (let j = i; j < l.length; j++) l[j][1][1] += o / 2; } } for (const q of l) { live.add(q[0].id); dots.push(q); } }
    for (const [q, [x, y]] of dots) { let n = this.L.get(q.id); if (!n) { const g = el('g', { class: 'km-map__loop' }, this.g.loops); n = { g, ring: el('ellipse', { rx: 7.5, ry: 5.2 }, g), t: el('text', { 'text-anchor': 'middle', y: 3.6 }, g) }; this.L.set(q.id, n); } const k = o.look(q, m); n.g.style.display = ''; set(n.g, { transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }); n.g.classList.toggle('is-tagged', !!k.tag); set(n.ring, { stroke: k.c, fill: k.tag ? k.c : 'none', rx: k.tag ? 8 : 7, ry: k.tag ? 7 : 4.6 }); if (n.t.textContent !== (k.tag || '')) n.t.textContent = k.tag || ''; }
    for (const [id, n] of this.L) if (!live.has(id)) n.g.style.display = 'none';
    // the cam track: the height the knitting cams give each needle when the carriage is here; not drawn at needles that do
    // something else in this row
    if (m.p.yarn) { let d = '', pen = false; const a = -0.6, b = cloth.n - 0.4; for (let i = 0; i <= 90; i++) { const k = a + (b - a) * i / 90, on = cloth.op('F' + clamp(Math.round(k), 0, cloth.n - 1), m) === 'K'; if (on) d += (pen ? 'L' : 'M') + this.x(k * P).toFixed(1) + ',' + (yF - lift(m.d * (m.X - k)) * s).toFixed(1); pen = on; } set(this.g.cam, { d }); this.g.cam.style.display = ''; } else this.g.cam.style.display = 'none';
    // the carrier, and its yarn as far as the last needle that has it
    const c = this.g.carrier; if (eye) { const x = clamp(this.x(eye[0]), 10, this.W - 10), y = this.two ? yB + 24 : 20; c.style.display = ''; set(c, { transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }); set(this.word, { x: clamp(0, 26 - x, this.W - 26 - x) }); const mine = Object.keys(on).filter(id => on[id].some(l => l.c === m.p.c0 + 1) && at[id]), last = mine.sort((a, b) => m.d * (at[b].x - at[a].x))[0]; set(this.g.yarn, { d: last ? `M${at[last].x},${at[last].y + (last[0] === 'F' ? 6 : -6)} L${x},${y}` : '', stroke: o.look({ c: m.p.c0 + 1, id: '' }, m).c }); } else { c.style.display = 'none'; set(this.g.yarn, { d: '' }); }
  }
}

// ------------------------------------------------------------------------------------------------
// THE FRAME: mountScene(el, def) sets an animation up. def: {
//   name, map (options for LoopMap), views(K, S, host): { views, draw(m, now, D) }, still: the moment shown at first,
//   and either one program or, under `variants`, several to choose from (the page has one list of steps for each):
//   { cloth, steps, data: clip names, attach(cloth, clips), drawing(K, cloth) }
// }
// ------------------------------------------------------------------------------------------------
export function mountScene(root, def) {
  const variants = def.variants || { '': def }, keys = Object.keys(variants), lists = keys.map(k => root.querySelector(k ? `.km-an__steps[data-variant="${k}"]` : '.km-an__steps')), grid = root.querySelector('.km-an__grid'), mapHost = root.querySelector('.km-an__map');
  const say = document.createElement('p'); say.className = 'km-an__say'; grid ? grid.append(say) : lists[0].before(say); root.classList.add('is-live');
  const S = { root, def, i: -1, key: null, clips: {}, drawn: {} };
  keys.forEach((k, v) => { const q = variants[k]; q.time = new Steps(q.steps); q.items = [...lists[v].children]; q.btns = q.items.map((li, i) => { const b = document.createElement('button'), n = li.querySelector('b'); b.type = 'button'; b.className = 'km-an__step'; b.textContent = n.textContent.replace(/[.:]\s*$/, ''); b.addEventListener('click', () => { hold(); player.seek(q.time.start(i)); }); li.prepend(b); return b; }); });
  const bar = document.createElement('div'); bar.className = 'km-controls km-an__bar'; bar.innerHTML = '<button type="button" class="km-btn" data-km-play aria-pressed="false">Play</button><label class="km-label km-label--inline km-an__scrub"><span>Scrub</span><input class="km-range km-range--wide" type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the animation"></label>'; lists[lists.length - 1].after(bar);
  const scrub = bar.querySelector('input'), hold = () => { player.userPaused = true; player.pause(); };
  const draw = T => {
    const V = S.now_, q = V.time.at(T), m = V.cloth.when(q.t); S.now = { ...q, T, m, key: S.key };
    if (q.i !== S.i) { S.i = q.i; V.btns.forEach((b, i) => { if (i === q.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); const c = V.items[q.i].cloneNode(true); c.querySelector('button').remove(); say.innerHTML = c.innerHTML; }
    S.map && S.map.draw(m); if (S.api && S.drawn[S.key]) S.api.draw(m, S.now, S.drawn[S.key]); scrub.value = Math.round(T * 1000);
  };
  // choose a program
  const use = (key, first) => {
    S.key = key; S.now_ = variants[key]; S.cloth = S.now_.cloth; S.i = -1; lists.forEach((l, i) => { l.hidden = keys[i] !== key; }); if (mapHost) S.map = new LoopMap(mapHost, S.cloth, { ...def.map, ...S.now_.map }); if (first) return;
    player.duration = S.now_.time.total; pick && [...pick.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.variant === key))); S.K && prepare(); player.seek(0); if (!player.userPaused && !REDUCE) player.play();
  };
  const pick = root.querySelector('.km-an__pick'); pick && pick.addEventListener('click', e => { const b = e.target.closest('button[data-variant]'); if (b && b.dataset.variant !== S.key) use(b.dataset.variant); });
  use(keys[0], true); pick && [...pick.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.variant === S.key)));
  const player = S.player = makePlayer(def.name, root, { duration: S.now_.time.total, render: draw, still: def.still ?? 0 });
  bindPlay(bar.querySelector('[data-km-play]'), player); scrub.addEventListener('input', () => { hold(); player.seek(scrub.value / 1000); });
  player.scene = S; player.step = i => player.seek(S.now_.time.start(i)); player.use = use;
  // the 3D part: when the animation is a screen away
  const hosts = [...root.querySelectorAll('[data-km3d]')]; if (!hosts.length) return player;
  const prepare = () => { const key = S.key, V = S.now_; return (V.ready ||= Promise.all(V.data.map(clip)).then(c => { V.attach(V.cloth, c); S.drawn[key] = V.drawing(S.K, V.cloth); })).then(() => { if (S.key === key) player.redraw(); }); };
  const go = () => (S.loading ||= kit().then(K => { S.K = K; S.api = def.views(K, S, name => hosts.find(h => h.dataset.km3d === name)); return prepare(); }).then(() => { hosts.forEach(h => h.classList.add('is-on')); return S; }).catch(e => { console.error('3D drawing:', e); root.classList.add('is-flat'); }));
  player.load = () => go().then(() => prepare()); if (typeof IntersectionObserver === 'function') { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '100% 0px' }); io.observe(root); } else go();
  const home = document.createElement('button'); home.type = 'button'; home.className = 'km-btn km-an__home'; home.textContent = 'Reset view'; home.hidden = true; home.addEventListener('click', () => { S.api.views.forEach(v => v.home()); home.hidden = true; player.redraw(); }); bar.append(home); S.turned = () => { home.hidden = false; if (!player.playing) player.redraw(); };
  return player;
}
