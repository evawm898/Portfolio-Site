// Field Notes No. 05, "Needle by Needle": the animations' common frame.
//
// Every animation of needles and yarn is one of these: a program (what each needle does in each pass, Cloth in
// knitting-machines-yarn.js), a list of steps, and two or three drawings of the same moment:
//   the 3D view(s)   what it looks like (knitting-machines-3d.js, loaded when the animation comes near the screen)
//   the loop map     which needle has which loop, on which bed, at what height (knitting-machines-map.js)
//   the readout      the same in words, for the needles to follow (knitting-machines-words.js)
//   the caption      what is done in this step, and why
// All of them are drawn from one moment of the program, so they cannot disagree. The captions are the page's own text:
// the ordered list in the markup, one item per step.
import { readClip, readScene } from './knitting-machines-yarn.js';
import { LoopMap, BedStrip, el } from './knitting-machines-map.js';
import { Readout } from './knitting-machines-words.js';
import { makePlayer, bindPlay, REDUCE } from './knitting-machines.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, f) => a + (b - a) * f;
// one yarn: rows already knitted, the newest row, the loop to follow. Several yarns: one, two, three
export const HUE = { passive: '#2fa3a3', active: '#5ff0dc', follow: '#A98CC8', one: '#2fa3a3', two: '#7880D8', three: '#B3DBB4' };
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
// THE FRAME: mountScene(el, def) sets an animation up. def: {
//   name, map (options for LoopMap; with `follow`, the needles to follow, there is a readout too), strip (options for BedStrip, where the
//   whole bed is shown too; map and strip can also be functions that make another drawing: (host, cloth) => { draw(m) }),
//   key: what the colours stand for, views(K, S, host): { views, draw(m, now, D) }, still: the moment shown at first, each(now): called when a step begins,
//   and either one program or, under `variants`, several to choose from (the page has one list of steps for each):
//   { cloth, steps, data: clip names, attach(cloth, clips), drawing(K, cloth) }
// }
// ------------------------------------------------------------------------------------------------
export function mountScene(root, def) {
  const variants = def.variants || { '': def }, keys = Object.keys(variants), lists = keys.map(k => root.querySelector(k ? `.km-an__steps[data-variant="${k}"]` : '.km-an__steps')), grid = root.querySelector('.km-an__grid'), mapHost = root.querySelector('.km-an__map'), stripHost = root.querySelector('.km-an__strip');
  const words = document.createElement('div'), told = document.createElement('div'), say = document.createElement('p'); words.className = 'km-an__words'; say.className = 'km-an__say'; words.append(told, say); grid ? grid.append(words) : lists[0].before(words); root.classList.add('is-live');
  // the key: [[a disc or a line, its colour, what it stands for], ...]
  if (def.key) { const p = document.createElement('p'); p.className = 'km-an__key'; for (const [kind, colour, text] of def.key) { const q = document.createElement('span'), b = el('svg', { viewBox: '0 0 22 14', width: 22, height: 14, 'aria-hidden': 'true' }, q); if (kind === 'disc') { el('ellipse', { cx: 11, cy: 7, rx: 8, ry: 7, fill: colour }, b); el('text', { x: 11, y: 10.9, 'text-anchor': 'middle' }, b, 'A'); } else el('path', { d: 'M2,7 H20', stroke: colour, 'stroke-width': 4, 'stroke-linecap': 'round' }, b); q.append(' ' + text); p.append(q); } (root.querySelector('.km-an__h') || root.firstElementChild).after(p); }
  const S = { root, def, i: -1, key: null, clips: {}, drawn: {} };
  keys.forEach((k, v) => { const q = variants[k]; q.time = new Steps(q.steps); q.items = [...lists[v].children]; q.btns = q.items.map((li, i) => { const b = document.createElement('button'), n = li.querySelector('b'); b.type = 'button'; b.className = 'km-an__step'; b.textContent = n.textContent.replace(/[.:]\s*$/, ''); b.addEventListener('click', () => { hold(); player.seek(q.time.start(i)); }); li.prepend(b); return b; }); });
  const bar = document.createElement('div'); bar.className = 'km-controls km-an__bar'; bar.innerHTML = '<button type="button" class="km-btn" data-km-play aria-pressed="false">Play</button><label class="km-label km-label--inline km-an__scrub"><span>Scrub</span><input class="km-range km-range--wide" type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the animation"></label>'; lists[lists.length - 1].after(bar);
  const scrub = bar.querySelector('input'), hold = () => { player.userPaused = true; player.pause(); };
  const draw = T => {
    const V = S.now_, q = V.time.at(T), m = V.cloth.when(q.t); S.now = { ...q, T, m, key: S.key };
    if (q.i !== S.i) { S.i = q.i; V.btns.forEach((b, i) => { if (i === q.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); const c = V.items[q.i].cloneNode(true); c.querySelector('button').remove(); say.innerHTML = c.innerHTML; def.each && def.each(S.now); }
    S.map && S.map.draw(m); S.told && S.told.draw(m); S.strip && S.strip.draw(m); if (S.api && S.drawn[S.key]) S.api.draw(m, S.now, S.drawn[S.key]); scrub.value = Math.round(T * 1000);
  };
  // choose a program
  const use = (key, first) => {
    S.key = key; S.now_ = variants[key]; S.cloth = S.now_.cloth; S.i = -1; lists.forEach((l, i) => { l.hidden = keys[i] !== key; }); const o = { ...def.map, ...S.now_.map }; if (mapHost) S.map = typeof def.map === 'function' ? def.map(mapHost, S.cloth) : new LoopMap(mapHost, S.cloth, o); S.told = o.follow || o.extra ? new Readout(told, S.cloth, o) : null; if (stripHost) S.strip = typeof def.strip === 'function' ? def.strip(stripHost, S.cloth) : new BedStrip(stripHost, S.cloth, def.strip); if (first) return;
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
