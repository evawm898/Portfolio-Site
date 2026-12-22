// knitting-machines.js — the drawings and animations of Field Notes No. 05, "Needle by Needle"
// (/knitting-machines.html): sections 01–05. Sections 06–12 are knitting-machines-families.js, which
// imports the needle, the player and the drawing helpers from here.
//
// ONE NEEDLE. needleMarkup() draws a latch (or compound) needle in its own frame, hook at the
// top of a vertical stem; every drawing on the page places that same markup with a transform, so
// the needle in the anatomy diagram is the needle that knits, tucks, transfers and takes yarn.
// cycleState() is the one model of what a needle and its loops do through a cycle; Animation 1
// (one needle) and Animation 2 (four needles, one carrier pass) both draw it.
//
// COLOUR. Interface marks (the cam-path dot, a station number, a highlight frame) are petrol.
// Yarns are ink, plum, indigo and mint — never text — and each yarn also carries a dash pattern
// and a letter, so no two are told apart by colour alone (DESIGN.md rule 6).
//
// PLAYBACK. A player (makePlayer) owns one requestAnimationFrame loop for one drawing. It runs only
// while its drawing is on screen (IntersectionObserver), stops when scrolled away, and does not
// start on its own under prefers-reduced-motion: the drawing then shows one representative still
// frame and its controls still work. Every frame is a pure function of the player's time, so a
// scrubber can set any moment exactly.
import { weftCourse, loopPoint, notchPath, latticeCrossings, toPath, slice, JERSEY_REST } from './textile-knit-loops.js';

// ------------------------------------------------------------------------------------------------
// shared vocabulary
// ------------------------------------------------------------------------------------------------
export const COL = {
  ink: 'var(--ink)', ink2: 'var(--color-ink-2)', dim: 'var(--ink-dim)', faint: 'var(--ink-faint)',
  line: 'var(--line)', lineStrong: 'var(--line-strong)', bg: 'var(--black)', raised: 'var(--color-raised)',
  petrol: 'var(--petrol-bright)', deep: 'var(--color-deep)',
  plum: 'var(--color-plum)', indigo: 'var(--color-indigo)', mint: 'var(--color-mint)',
};
// the four yarns a diagram may carry: colour + dash + letter, always together
export const YARNS = [
  { id: 'A', color: COL.ink, dash: '', name: 'ink, solid' },
  { id: 'B', color: COL.plum, dash: '7 3', name: 'plum, dashed' },
  { id: 'C', color: COL.indigo, dash: '2 3', name: 'indigo, dotted' },
  { id: 'D', color: COL.mint, dash: '10 3 2 3', name: 'mint, dash-dot' },
];
export const f1 = v => Math.round(v * 10) / 10;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
export const seg = (t, a, b) => clamp((t - a) / (b - a));
const NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const txt = (x, y, s, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" fill="${o.fill || COL.dim}" font-family="var(--mono)" font-size="${o.size || 10}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.weight ? ` font-weight="${o.weight}"` : ''}${o.ls ? ` letter-spacing="${o.ls}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}>${s}</text>`;
export const dashAttr = d => d ? ` stroke-dasharray="${d}"` : '';
let uid = 0; export const nextId = p => `${p}${++uid}`;

// ------------------------------------------------------------------------------------------------
// THE NEEDLE (local frame: stem centre x = 0, hook crown at y = 0, y down; length 150)
// ------------------------------------------------------------------------------------------------
export const NEEDLE = {
  len: 150, stemW: 3.2,
  hookTip: { x: 12, y: 9 },          // where the hook's point is
  inHook: { x: 6, y: 5 },            // where a loop or a yarn sits inside the hook
  pivot: { x: 3, y: 30 },            // the latch rivet
  latchLen: 22.1,
  angClosed: Math.atan2(9 - 30 + 1, 12.5 - 3),   // ≈ -64° — the spoon over the hook's point
  angOpen: Math.atan2(22, 4),                    // ≈ 80° — hanging down along the stem
  latchEnd: 52,                      // the open latch's lowest point along the stem
  spring: [62, 94],                  // the transfer spring (spread) along the stem
  butt: [118, 129],                  // the butt, along the stem
};
// openness 0 = closed (spoon on the hook), 1 = open (lying along the stem)
export function latchEnd(openness) {
  const a = lerp(NEEDLE.angClosed, NEEDLE.angOpen, clamp(openness));
  return { x: NEEDLE.pivot.x + NEEDLE.latchLen * Math.cos(a), y: NEEDLE.pivot.y + NEEDLE.latchLen * Math.sin(a), a };
}
// opts: type 'latch' | 'compound'; latch openness; slider extension (compound: 1 = closing the hook);
// stroke colour; hide the butt or the spring.
export function needleMarkup(o = {}) {
  const type = o.type || 'latch', S = o.stroke || COL.ink2, W = NEEDLE.stemW;
  let s = '';
  // stem
  s += `<path d="M0,8 V${NEEDLE.len}" stroke="${S}" stroke-width="${W}" stroke-linecap="round" fill="none"/>`;
  // hook: up from the stem, over, and down to its point
  s += `<path d="M0,10 V5 Q0,-1 6,-1 Q12,-1 12,5 L12,${NEEDLE.hookTip.y}" stroke="${S}" stroke-width="${W * 0.82}" stroke-linecap="round" fill="none"/>`;
  if (o.spring !== false) s += `<path d="M-1.6,${NEEDLE.spring[0]} Q-6.4,${(NEEDLE.spring[0] + NEEDLE.spring[1]) / 2} -1.6,${NEEDLE.spring[1]}" stroke="${S}" stroke-width="1.1" fill="none"/>`;
  if (o.butt !== false) s += `<rect x="1.4" y="${NEEDLE.butt[0]}" width="10" height="${NEEDLE.butt[1] - NEEDLE.butt[0]}" rx="1" fill="${COL.raised}" stroke="${S}" stroke-width="1.1"/>`;
  if (type === 'latch') {
    const e = latchEnd(o.latch ?? 0), P = NEEDLE.pivot;
    s += `<path d="M${f1(P.x)},${f1(P.y)} L${f1(e.x)},${f1(e.y)}" stroke="${S}" stroke-width="1.9" stroke-linecap="round"/>`;
    s += `<ellipse cx="${f1(e.x)}" cy="${f1(e.y)}" rx="3.1" ry="1.8" transform="rotate(${f1(e.a * 180 / Math.PI)} ${f1(e.x)} ${f1(e.y)})" fill="${S}"/>`;
    s += `<circle cx="${P.x}" cy="${P.y}" r="1.5" fill="${COL.bg}" stroke="${S}" stroke-width="0.9"/>`;
  } else {
    // the slider: a thin blade in a groove along the hook side of the stem; its tip closes the hook
    const tipY = lerp(64, NEEDLE.hookTip.y + 1, clamp(o.slider ?? 0));
    s += `<path d="M3.4,${f1(tipY + 82)} V${f1(tipY + 3)} Q3.4,${f1(tipY)} 7,${f1(tipY - 1.5)} L12.4,${f1(tipY - 2.2)}" stroke="${S}" stroke-width="1.7" stroke-linecap="round" fill="none"/>`;
  }
  return s;
}
export const placeNeedle = (x, y, sc, o = {}, rot = 0) => `<g transform="translate(${f1(x)},${f1(y)})${rot ? ` rotate(${rot})` : ''} scale(${sc})">${needleMarkup(o)}</g>`;

// ------------------------------------------------------------------------------------------------
// shared player
// ------------------------------------------------------------------------------------------------
export const REDUCE = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// numbered notes (Eva, Dec 9: "understandable as possible for the masses"): the page cites its sources as
// small numbers that point to its Notes list. A card's text written with an inline "(source)" shows the
// same number as that source's note, found by the note's data-cite.
let NOTES = null;
export function cite(html) {
  if (typeof document === 'undefined') return html;
  if (!NOTES) { NOTES = new Map(); document.querySelectorAll('.km-notes li[data-cite]').forEach(li => NOTES.set(li.dataset.cite, li.id.slice(2))); }
  return html.replace(/ ?\(([^()]{2,220})\)/g, (m, t) => (NOTES.has(t) ? `<sup class="km-fn"><a href="#n-${NOTES.get(t)}">${NOTES.get(t)}</a></sup>` : m));
}
export const registry = {};
export function makePlayer(name, el, { duration, render, loop = true, still = 0, onState } = {}) {
  const p = { name, t: still, playing: false, visible: false, userPaused: false, duration, rate: 1, raf: 0, frames: 0 };
  let last = 0;
  const draw = () => { render(p.t); p.frames++; onState && onState(p); };
  const step = now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    p.t += dt * p.rate / (p.duration || duration);
    if (p.t >= 1) { if (loop) p.t %= 1; else { p.t = 1; p.playing = false; } }
    draw();
    if (p.playing) p.raf = requestAnimationFrame(step);
  };
  p.play = () => { if (p.playing) return; p.playing = true; last = performance.now(); p.raf = requestAnimationFrame(step); onState && onState(p); };
  p.pause = () => { p.playing = false; cancelAnimationFrame(p.raf); onState && onState(p); };
  p.toggle = () => { if (p.playing) { p.userPaused = true; p.pause(); } else { p.userPaused = false; if (p.t >= 1 && !loop) p.t = 0; p.play(); } };
  p.seek = t => { p.t = clamp(t); draw(); };
  p.redraw = draw;
  draw();
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(es => {
      for (const e of es) {
        p.visible = e.isIntersecting;
        if (!p.visible) { if (p.playing) p.pause(); }
        else if (!REDUCE && !p.userPaused) p.play();
      }
    }, { threshold: 0.15 }).observe(el);
  }
  registry[name] = p;
  return p;
}
// the 3D drawings (knitting-machines-3d.js) load on demand; null when WebGL is not available,
// and the 2D drawing stays in place
let K3 = null;
export function load3D() {
  if (!K3) K3 = Promise.resolve(null) // (TEMP while the scenes are rebuilt) import('./knitting-machines-3d.js').then(m => (m.webglOK() ? m : null))
   .catch(e => { console.warn('3D drawings unavailable:', e && e.message); return null; });
  return K3;
}
// show a figure's 3D hosts and controls, hide its 2D fallback
export function reveal3D(el, hide = [], m = null) {
  el.classList.add('is-3d');
  el.querySelectorAll('[data-km3d], [data-km3d-cut], [data-km3d-legend], [data-km3d-ctl]').forEach(n => { n.hidden = false; });
  hide.forEach(n => { if (n) n.hidden = true; });
  el.querySelectorAll('[data-km3d-sw]').forEach(n => { if (m) n.style.background = m.PAL[n.dataset.km3dSw]; });
}
// one Play / Pause button for one or more players (Animation 3 plays two panels together)
export function bindPlay(btn, players) {
  players = [].concat(players);
  const sync = () => { const on = players.some(p => p.playing); if (btn) { btn.textContent = on ? 'Pause' : 'Play'; btn.setAttribute('aria-pressed', String(on)); } };
  players.forEach(p => { const a = p.play, b = p.pause; p.play = () => { a(); sync(); }; p.pause = () => { b(); sync(); }; });
  btn && btn.addEventListener('click', () => {
    const on = players.some(p => p.playing);
    players.forEach(p => { p.userPaused = on; if (on) p.pause(); else { if (p.t >= 1) p.t = 0; p.play(); } });
  });
  sync();
  if (btn) btn.after(speedControl(players));
}
// a speed slider beside every Play button (Eva, Dec 9): it scales the player's clock only, so
// every frame stays the same pure function of time and a scrubber still lands on the same moment
export const SPEEDS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2];
const speedText = v => `${v}\u00d7`;
function speedControl(players) {
  const lab = document.createElement('label');
  lab.className = 'km-label km-label--inline km-speed';
  lab.innerHTML = `Speed <input type="range" class="km-range" min="0" max="${SPEEDS.length - 1}" step="1" value="${SPEEDS.indexOf(1)}" data-km-speed> <output class="km-speed__v">${speedText(1)}</output>`;
  const inp = lab.querySelector('input'), out = lab.querySelector('output');
  const set = () => {
    const v = SPEEDS[+inp.value];
    players.forEach(p => { p.rate = v; });
    out.textContent = speedText(v);
    inp.setAttribute('aria-valuetext', `${v} times normal speed`);
  };
  inp.addEventListener('input', set);
  set();
  return lab;
}

// ------------------------------------------------------------------------------------------------
// JERSEY: the Textile 101 loop (textile-knit-loops.js), drawn with the same crossing masks as the
// baked #weft-warp-knit panel, but split into one path per loop so a loop can be picked.
// course 0 is the oldest, at the bottom; a wale grows upward.
// ------------------------------------------------------------------------------------------------
const SAMPLES = 30;
export function jersey({ x0, yBase, W, C, wales, courses, sw = 4.2, halo = 1.6, back = false, prefix = nextId('kj') }) {
  const L = JERSEY_REST.loopPerCourse * C;
  const strands = Array.from({ length: courses }, (_, c) => weftCourse({ x0, cy: yBase - c * C, W, L, n: wales }));
  const cell = latticeCrossings(W, C, L);
  const notches = strands.map(() => []);
  for (let c = 0; c < courses; c++) for (let k = 0; k < wales; k++) for (const x of cell) {
    const c2 = c + x.dc, k2 = k + x.dw;
    if (c2 >= courses || k2 < 0 || k2 >= wales) continue;
    let front = x.front; if (back) front = front === 'a' ? 'b' : 'a';     // the technical back: depth inverted
    if (front === 'b') notches[c].push(notchPath(strands[c2], k2 * SAMPLES + x.sb, sw / 2 + halo));
    else notches[c2].push(notchPath(strands[c], k * SAMPLES + x.sa, sw / 2 + halo));
  }
  const box = { x: x0 - W, y: yBase - (courses - 1) * C - L, w: (wales + 2) * W, h: (courses + 1) * C + 2 * L };
  const defs = strands.map((_, c) => `<mask id="${prefix}-m${c}" maskUnits="userSpaceOnUse" x="${f1(box.x)}" y="${f1(box.y)}" width="${f1(box.w)}" height="${f1(box.h)}"><rect x="${f1(box.x)}" y="${f1(box.y)}" width="${f1(box.w)}" height="${f1(box.h)}" fill="#fff"/><g fill="none" stroke="#000" stroke-width="${sw + 2 * halo}" stroke-linecap="round">${notches[c].map(d => `<path d="${d}"/>`).join('')}</g></mask>`).join('');
  const loops = [];
  strands.forEach((pts, c) => { for (let k = 0; k < wales; k++) loops.push({ c, k, d: toPath(slice(pts, k * SAMPLES, (k + 1) * SAMPLES)) }); });
  return { defs, loops, strands, prefix, L };
}

// ------------------------------------------------------------------------------------------------
// §1 · DIAGRAM A — anatomy of knit fabric. Hover / tap / arrow keys pick a loop; its course and
// its wale light up.
// ------------------------------------------------------------------------------------------------
function mountAnatomy(root) {
  const el = root.querySelector('[data-km="anatomy"]'); if (!el) return;
  const svg = el.querySelector('svg.km-face'), backSvg = el.querySelector('svg.km-back'), out = el.querySelector('[data-km-out]');
  const WALES = 6, COURSES = 5, W = 54, C = 40, x0 = 78, yBase = 296;
  const J = jersey({ x0, yBase, W, C, wales: WALES, courses: COURSES, sw: 5, halo: 2, prefix: 'kma' });
  const loopEls = J.loops.map(l => `<path class="km-loop" data-c="${l.c}" data-k="${l.k}" d="${l.d}" mask="url(#kma-m${l.c})"/>`).join('');
  const hits = J.loops.map(l => `<path class="km-hit" data-c="${l.c}" data-k="${l.k}" d="${l.d}"/>`).join('');
  // callouts: one needle loop (head) and one sinker loop (the arc joining two neighbours, at the bottom)
  const head = { x: x0 + 3 * W, y: yBase - 4 * C - J.L / 2 };        // top course, wale 3 head
  const sink = { x: x0 + 1.5 * W, y: yBase + J.L / 2 };              // bottom course, between wales 1 and 2
  const right = x0 + WALES * W - W / 2 + 12, top = yBase - (COURSES - 1) * C - J.L / 2 - 16;
  const call = (x1, y1, x2, y2, label, anchor) => `<path d="M${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)}" stroke="${COL.dim}" stroke-width="0.8" fill="none"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="2" fill="${COL.petrol}"/>` + txt(x2 + (anchor === 'end' ? -4 : 4), y2 + 3.5, label, { anchor, fill: COL.ink, size: 10.5 });
  svg.setAttribute('viewBox', '0 0 560 400');
  svg.innerHTML = `<defs>${J.defs}</defs>
    <g class="km-loops" fill="none" stroke-linecap="round" stroke-width="5">${loopEls}</g>
    <g class="km-hits" fill="none" stroke="transparent" stroke-width="16">${hits}</g>
    ${call(head.x, head.y + 2, head.x + 60, top - 8, 'needle loop (head)', 'start')}
    ${call(sink.x, sink.y - 2, sink.x - 12, sink.y + 40, 'sinker loop', 'end')}
    <g class="km-counts">${Array.from({ length: WALES }, (_, k) => `<g data-wn="${k}">${txt(x0 + k * W, yBase + J.L / 2 + 16, String(k + 1), { anchor: 'middle', fill: COL.dim, size: 10 })}</g>`).join('')}${Array.from({ length: COURSES }, (_, c) => `<g data-cn="${c}">${txt(x0 - W / 2 - 14, yBase - c * C + 3.5, String(COURSES - c), { anchor: 'middle', fill: COL.dim, size: 10 })}</g>`).join('')}</g>
    <g class="km-bracket" data-bracket="course"></g><g class="km-bracket" data-bracket="wale"></g>
    ${txt(right + 8, yBase - 2 * C + 4, 'COURSE &rarr;', { fill: COL.dim, size: 10, ls: '0.12em' })}
    ${txt(x0 - 30, top - 6, 'WALE &uarr;', { fill: COL.dim, size: 10, ls: '0.12em' })}
    ${txt(280, 392, 'technical face &middot; the V&rsquo;s', { anchor: 'middle', fill: COL.dim, size: 10 })}`;
  // the technical back: the same loops with their depth inverted (heads and sinkers in front)
  if (backSvg) {
    const B = jersey({ x0: 30, yBase: 150, W: 34, C: 26, wales: 4, courses: 4, sw: 3.6, halo: 1.5, back: true, prefix: 'kmb' });
    backSvg.setAttribute('viewBox', '0 0 196 196');
    backSvg.innerHTML = `<defs>${B.defs}</defs><g fill="none" stroke-linecap="round" stroke-width="3.6" stroke="${COL.ink2}">${B.loops.map(l => `<path d="${l.d}" mask="url(#kmb-m${l.c})"/>`).join('')}</g>` + txt(98, 190, 'technical back &middot; bumps', { anchor: 'middle', size: 10 });
  }
  let sel = null;
  const paint = () => {
    svg.querySelectorAll('.km-loop').forEach(p => {
      const c = +p.dataset.c, k = +p.dataset.k;
      const cls = !sel ? '' : c === sel.c && k === sel.k ? 'is-both' : c === sel.c ? 'is-course' : k === sel.k ? 'is-wale' : 'is-other';
      p.setAttribute('class', 'km-loop ' + cls);
    });
    const bc = svg.querySelector('[data-bracket="course"]'), bw = svg.querySelector('[data-bracket="wale"]');
    // the count along each edge: the picked loop's wale and course numbers in petrol
    svg.querySelectorAll('[data-wn] text').forEach(t => t.setAttribute('fill', sel && +t.parentNode.dataset.wn === sel.k ? COL.petrol : COL.dim));
    svg.querySelectorAll('[data-cn] text').forEach(t => t.setAttribute('fill', sel && +t.parentNode.dataset.cn === sel.c ? COL.petrol : COL.dim));
    if (!sel) { bc.innerHTML = bw.innerHTML = ''; out.innerHTML = 'Hover or tap any loop (or use the arrow keys). Its <b>course</b> (the row one pass of yarn made) and its <b>wale</b> (the column of loops pulled through each other) light up, and its place is counted out here.'; return; }
    const cy = yBase - sel.c * C, cx = x0 + sel.k * W;
    bc.innerHTML = `<path d="M${right},${f1(cy - J.L / 2)} h6 V${f1(cy + J.L / 2)} h-6" fill="none" stroke="${COL.petrol}" stroke-width="1.4" stroke-dasharray="2 2.5"/>`;
    // (the wale's mark sits under its number, clear of the head callout at the top)
    bw.innerHTML = `<path class="km-wale-mark" d="M${f1(cx - 9)},${f1(yBase + J.L / 2 + 22)} H${f1(cx + 9)}" fill="none" stroke-width="1.6" stroke-dasharray="4 2"/>`;
    const cn = COURSES - sel.c, wn = sel.k + 1, nth = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
    out.innerHTML = `<span class="km-count"><i class="km-swatch km-swatch--loop"></i>This loop sits at <b>wale ${wn}, course ${cn}</b>. ` +
      `<i class="km-swatch km-swatch--wale"></i>Count wales across, from the left: each column of V&rsquo;s is one wale, so it is the ${nth(wn)} column. ` +
      `<i class="km-swatch km-swatch--course"></i>Count courses down, from the top (the newest row, still on the needles): each row of heads is one course, so it is the ${nth(cn)} row. ` +
      `A course follows the thread across; a wale follows each loop through the one below it.</span>`;
  };
  const pick = (c, k) => { sel = c == null ? null : { c, k }; paint(); };
  svg.addEventListener('pointerover', e => { const h = e.target.closest('.km-hit'); if (h) pick(+h.dataset.c, +h.dataset.k); });
  svg.addEventListener('pointerleave', () => pick(null));
  svg.addEventListener('click', e => { const h = e.target.closest('.km-hit'); if (h) pick(+h.dataset.c, +h.dataset.k); });
  svg.addEventListener('keydown', e => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key]; if (!d) return;
    e.preventDefault(); const s = sel || { c: COURSES - 1, k: 0 };
    pick(clamp(s.c + d[0], 0, COURSES - 1), clamp(s.k + d[1], 0, WALES - 1));
  });
  svg.addEventListener('blur', () => pick(null));
  paint();
  registry.anatomy = { pick: (c, k) => pick(c, k), get selected() { return sel; } };
}

// gauge: three one-inch strips of needles
function mountGauge(root) {
  const svg = root.querySelector('[data-km="gauge"] svg'); if (!svg) return;
  const INCH = 168, rows = [[5, 'E5 · coarse'], [12, 'E12'], [18, 'E18 · fine']];
  let s = '';
  rows.forEach(([n, label], i) => {
    const y = 34 + i * 40, p = INCH / n;
    s += `<path d="M24,${y} H${24 + INCH}" stroke="${COL.lineStrong}" stroke-width="1"/>`;
    for (let k = 0; k < n; k++) { const x = 24 + p * (k + 0.5); s += `<path d="M${f1(x)},${y} v-14" stroke="${COL.ink2}" stroke-width="${f1(Math.max(1, 2.6 * 5 / n))}" stroke-linecap="round"/><path d="M${f1(x - 1.2)},${y - 14} q${f1(1.2)},-2.4 ${f1(2.6)},0" stroke="${COL.ink2}" stroke-width="1" fill="none"/>`; }
    s += txt(24 + INCH + 14, y - 3, `${label} &middot; ${n} needles`, { fill: COL.ink, size: 10.5 });
  });
  s += `<path d="M24,146 v6 H${24 + INCH} v-6" fill="none" stroke="${COL.dim}" stroke-width="0.8"/>` + txt(24 + INCH / 2, 166, '1 inch (25.4 mm) of needle bed', { anchor: 'middle', size: 10 });
  svg.setAttribute('viewBox', '0 0 400 176'); svg.innerHTML = s;
}

// ------------------------------------------------------------------------------------------------
// §2a · DIAGRAM B — the latch needle, labelled, and the trick it slides in
// ------------------------------------------------------------------------------------------------
function mountNeedleAnatomy(root) {
  const svg = root.querySelector('[data-km="needle-b"] svg'); if (!svg) return;
  // the needle lies on its side at 2.6x, hook to the right: rotate(90) maps local (x, y) to (-y, x)
  const S = 2.6, ox = 540, oy = 128;                          // the hook crown sits at (ox, oy)
  const n = `<g transform="translate(${ox},${oy}) rotate(90) scale(${S})">${needleMarkup({ latch: 1, stroke: COL.ink })}</g>`;
  const lab = (pt, dx, dy, text, anchor = 'middle') => {
    const ex = pt.x + dx, ey = pt.y + dy;
    return `<path d="M${f1(pt.x)},${f1(pt.y)} L${f1(ex)},${f1(ey)}" stroke="${COL.dim}" stroke-width="0.8"/><circle cx="${f1(pt.x)}" cy="${f1(pt.y)}" r="2.2" fill="${COL.petrol}"/>` + txt(ex, ey + (dy < 0 ? -6 : 13), text, { anchor, fill: COL.ink, size: 11 });
  };
  const R = (lx, ly) => ({ x: ox - ly * S, y: oy + lx * S });
  const e = latchEnd(1);
  svg.setAttribute('viewBox', '0 0 620 250');
  svg.innerHTML = n
    + lab(R(6, -1), 0, -46, 'hook')
    + lab(R((NEEDLE.pivot.x + e.x) / 2, (NEEDLE.pivot.y + e.y) / 2), 6, 54, 'latch')
    + lab(R(e.x, e.y), -10, -50, 'latch spoon')
    + lab(R(NEEDLE.pivot.x, NEEDLE.pivot.y), 0, -76, 'rivet (latch pivot)')
    + lab(R(-3.8, (NEEDLE.spring[0] + NEEDLE.spring[1]) / 2), 30, -78, 'transfer spring (spread)')
    + lab(R(0, 104), 0, -46, 'stem')
    + lab(R(11, (NEEDLE.butt[0] + NEEDLE.butt[1]) / 2), 0, 44, 'butt: the cam pushes here')
    + txt(310, 238, 'latch needle, side view, hook to the right &middot; the latch drawn open', { anchor: 'middle', size: 10 });
  // the trick: the needle bed in section, grooves with needles in them
  const t = root.querySelector('[data-km="trick"] svg');
  if (t) {
    let s = `<path d="M20,40 H300 V120 H20 Z" fill="${COL.raised}" stroke="${COL.lineStrong}" stroke-width="1"/>`;
    for (let k = 0; k < 7; k++) {
      const x = 44 + k * 38;
      s += `<rect x="${x - 6}" y="40" width="12" height="44" fill="${COL.bg}" stroke="${COL.lineStrong}" stroke-width="1"/>`;
      s += `<circle cx="${x}" cy="48" r="3" fill="${COL.ink2}"/>`;
    }
    s += `<circle cx="158" cy="62" r="2.2" fill="${COL.petrol}"/><path d="M158,62 L130,140" stroke="${COL.dim}" stroke-width="0.8"/>`;
    s += txt(130, 154, 'trick: the groove a needle slides in', { anchor: 'middle', fill: COL.ink, size: 10.5 });
    s += txt(160, 24, 'needle bed, cut across (needles seen end-on)', { anchor: 'middle', size: 10 });
    t.setAttribute('viewBox', '0 0 320 164'); t.innerHTML = s;
  }
}

// ------------------------------------------------------------------------------------------------
// THE CYCLE MODEL — one needle, one cycle, as a pure function of τ in [0, 1].
// World frame: the knock-over line (top of the sinkers) is at y = K; the needle's tip height is
// tipY; a held loop sits in the hook at tipY + inHook.y·s. Returns everything a drawing needs.
// action: 'knit' | 'tuck' | 'miss' | 'transfer'. stitch: how far below K the stitch cam pulls the
// tip (world units). takedown: false = the fabric is not held down and rides up with the needle.
// ------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------
// WEFT AND WARP, one timeline for Animation 8's two panels (2D and 3D both draw from it). Three courses
// per loop, after two already knitted. Weft: one carrier crosses six needles, alternating direction,
// and each needle knits as it passes. Warp: a guide for every needle; each course the needles all push
// through the loops they hold, the guides swing in between them, shog one needle over behind the hooks
// (the overlap: each yarn wrapped round its needle's hook), swing back out, the needles all
// draw back together and pull the new yarn through the old loops (knock-over), and the guides shog back
// (the underlap). Tricot lapping: yarn j laps needle j on even courses and needle j + 1 on odd ones.
// ------------------------------------------------------------------------------------------------
export const WW = { N: 6, C0: 2, NC: 3 };
export function weftWarpAt(t) {
  const { N, C0, NC } = WW;
  const cyc = Math.min(NC - 1e-6, clamp(t) * NC), i = Math.floor(cyc), u = cyc - i, c = C0 + i;
  // weft: the carrier at p (needle index units), needles past it knit
  const dir = c % 2 === 0 ? 1 : -1;
  // (it runs on past the last needle far enough for that needle's loop to be drawn right down before the
  // course ends: else the last loop jumps into place as the next course starts)
  const along = lerp(-1.75, N + 0.75, ease(seg(u, 0.03, 0.9)));
  const p = dir > 0 ? along : N - 1 - along;
  const rel = k => (dir > 0 ? p - k : k - p);
  const weft = {
    c, dir, p,
    g: k => ease(clamp((rel(k) - 0.15) / 1.4)),
    rise: k => 1.3 * Math.sin(Math.PI * clamp((rel(k) + 1.1) / 2.7)),
    fed: k => rel(k) > 0.1,
  };
  // warp
  const out = ease(seg(u, 0.24, 0.40)), back = ease(seg(u, 0.80, 0.95));
  const swing = ease(seg(u, 0.12, 0.24)) - ease(seg(u, 0.40, 0.50));
  const guides = [];
  for (let j = -1; j < N; j++) { const home = j + 0.5, to = c % 2 === 0 ? j - 0.5 : j + 1.5; guides.push(home + (to - home) * (out - back)); }
  // (reach: how far the needles are pushed through their old loops, 0..1; while they draw the new yarn
  // through, the 3D panel takes their depth from the fabric, whose hooks carry it)
  const reach = u < 0.5 ? ease(seg(u, 0, 0.12)) : 1 - ease(seg(u, 0.5, 0.8));
  const warp = {
    c, swing, guides, shog: out - back, reach,
    fab: u < 0.24 ? { n: c, under: 1, reach: ease(seg(u, 0, 0.12)) } : u < 0.8 ? { n: c, lap: seg(u, 0.24, 0.40), g: ease(seg(u, 0.5, 0.8)) } : { n: c + 1, under: back, reach: 0 },
    step: u < 0.12 ? 0 : u < 0.24 ? 1 : u < 0.40 ? 2 : u < 0.50 ? 3 : u < 0.80 ? 4 : u < 0.95 ? 5 : 6,
  };
  return { i, u, c, weft, warp };
}
export const WARP_STEPS = [
  'All the needles push through the loops they already hold.',
  'Every guide swings in between the needles, behind their hooks.',
  'The overlap: the guide bar shogs one needle sideways, wrapping each yarn round its needle\u2019s hook.',
  'The guides swing back out.',
  'Knock-over: all the needles draw back at once. Each hook pulls its new yarn through the old loop, which slips off the needle.',
  'The underlap: the guide bar shogs back. Each yarn crosses behind the fabric, ready for the needle on its other side.',
  'One course made, on every needle at once.',
];

export const STAGES = [
  { n: 1, name: 'Rest', a: 0.00, b: 0.10 },
  { n: 2, name: 'Clearing', a: 0.10, b: 0.32 },
  { n: 3, name: 'Yarn feeding', a: 0.32, b: 0.48 },
  { n: 4, name: 'Latch closing', a: 0.48, b: 0.62 },
  { n: 5, name: 'Knock-over', a: 0.62, b: 0.74 },
  { n: 6, name: 'Stitch formation', a: 0.74, b: 1.00 },
];
export const stageAt = t => STAGES.find(s => t < s.b) || STAGES[5];
export function cycleState(action, tau, { K, s, stitch = 26, takedown = true, pitch = 22 }) {
  const H = NEEDLE.inHook.y * s;                 // hook-to-loop offset
  const rest = K - 6 - H;                        // tip at rest: the loop in the hook sits at K - 6
  const held = K - 6;                            // where the sinkers hold a loop
  const clear = held - 66 * s;                   // tip at clearing: the loop is 66 units down the stem
  const tuckH = held - 24 * s;                   // tip for a tuck: the loop stays on the latch
  const xfer = held - 80 * s;                    // tip at transfer height: the loop on the spring
  const low = K + stitch;                        // lowest point: set by the stitch cam
  const t = tau;
  let tipY = rest;
  const T = { tuck: tuckH, transfer: xfer, knit: clear, miss: rest }[action];
  // needle height profile
  if (action === 'transfer') {
    tipY = t < 0.10 ? rest : t < 0.35 ? lerp(rest, xfer, ease(seg(t, 0.10, 0.35))) : t < 0.50 ? xfer : t < 0.72 ? lerp(xfer, rest, ease(seg(t, 0.50, 0.72))) : rest;
  } else if (action !== 'miss') {
    if (t < 0.10) tipY = rest;
    else if (t < 0.32) tipY = lerp(rest, T, ease(seg(t, 0.10, 0.32)));
    else if (t < 0.48) tipY = T;
    else if (action === 'tuck') tipY = t < 0.70 ? lerp(T, rest, ease(seg(t, 0.48, 0.70))) : rest;
    else if (t < 0.62) tipY = lerp(T, held - 30 * s, seg(t, 0.48, 0.62));
    else if (t < 0.74) tipY = lerp(held - 30 * s, K + 8, seg(t, 0.62, 0.74));
    else if (t < 0.86) tipY = lerp(K + 8, low, ease(seg(t, 0.74, 0.86)));
    else tipY = lerp(low, rest, ease(seg(t, 0.86, 1)));
  }
  // the old loop (on the needle at t = 0)
  let oldY = held, oldOn = 'needle', latch = 0, fed = false, newY = null, missedYarn = false, failed = false;
  if (action === 'knit' && !takedown) {
    // nothing holds the fabric down: the loop rides up in the hook, the latch never opens
    oldY = tipY + H; latch = 0; failed = t > 0.30; missedYarn = t > 0.36;
  } else if (action === 'knit') {
    const u = (held - tipY) / s;                 // how far down the stem the loop sits
    if (t < 0.48) latch = clamp((u - 10) / 20);
    else if (t < 0.74) latch = clamp((u - 30) / 22);
    else latch = 0;
    fed = t >= 0.40;
    if (fed) newY = tipY + H;
    if (t >= 0.86) oldY = lerp(held, K + pitch, ease(seg(t, 0.86, 1)));
    oldOn = t < 0.70 ? 'needle' : 'fabric';
  } else if (action === 'tuck') {
    const u = (held - tipY) / s;
    latch = clamp((u - 10) / 14);
    oldY = Math.min(held, tipY + H);             // back into the hook as the needle comes down
    fed = t >= 0.40;
    if (fed) newY = tipY + H - 1.6 * s;
  } else if (action === 'transfer') {
    const u = (held - tipY) / s;
    latch = t < 0.5 ? clamp((u - 10) / 20) : 1;
    if (t >= 0.72) latch = 1;
    oldOn = t < 0.56 ? 'needle' : 'back';
  }
  return { tipY, latch, oldY, oldOn, fed, newY, rest, held, clear: T, low, failed, missedYarn, K };
}

// a loop seen side-on around a vertical axis: a ring; legs join it to the ring below
export const ring = (x, y, rx, color, o = {}) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${rx}" ry="${f1(rx * 0.32)}" fill="none" stroke="${color}" stroke-width="${o.w || 2.4}"${dashAttr(o.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
export const legs = (x, y1, y2, rx, color, o = {}) => `<path d="M${f1(x - rx)},${f1(y1)} L${f1(x - rx * 0.8)},${f1(y2)} M${f1(x + rx)},${f1(y1)} L${f1(x + rx * 0.8)},${f1(y2)}" stroke="${color}" stroke-width="${o.w || 2.2}" fill="none" stroke-linecap="round"${dashAttr(o.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;

// ------------------------------------------------------------------------------------------------
// §2b · ANIMATION 1 — one needle, one stitch, slowed down
// ------------------------------------------------------------------------------------------------
function mountKnitCycle(root) {
  const el = root.querySelector('[data-km="cycle"]'); if (!el) return;
  const svg = el.querySelector('svg.km-cycle__needle'), cam = el.querySelector('svg.km-cycle__cam'), sw = el.querySelector('svg.km-cycle__swatch');
  const scrub = el.querySelector('[data-km-scrub]'), stitchIn = el.querySelector('[data-km-stitch]'), stitchOut = el.querySelector('[data-km-stitch-out]');
  const tdBtn = el.querySelector('[data-km-takedown]'), steps = el.querySelectorAll('[data-km-stage]'), msg = el.querySelector('[data-km-cycle-msg]');
  // The section through a V-bed: the front bed slopes up to the gap at THETA from vertical and the
  // needle slides along its own axis; the fabric hangs straight down the gap. Everything on the
  // needle is drawn in the needle's frame (x across the needle, y along its axis, the knock-over
  // line at y = K) inside one rotated group; the fabric below the gap is drawn in the page frame.
  const VB = { w: 340, h: 460 }, G = { x: 128, y: 236 }, K = 0, s = 2.2, THETA = 40;
  const th = THETA * Math.PI / 180, ct = Math.cos(th), sn = Math.sin(th);
  const toWorld = (x, y) => ({ x: G.x + x * ct - (y - K) * sn, y: G.y + x * sn + (y - K) * ct });
  const FX = G.x + 9;                                             // the fabric's line down the gap
  const frame = inner => `<g transform="translate(${G.x},${G.y}) rotate(${THETA})">${inner}</g>`;
  const state = { stitch: 11, takedown: true };
  let three = null;
  const stitchDepth = v => 6 + 2.6 * v;                           // stitch value (6..16) -> units below K
  svg.setAttribute('viewBox', `0 0 ${VB.w} ${VB.h}`);
  cam.setAttribute('viewBox', '0 0 300 170');
  const render = t => {
    const depth = stitchDepth(state.stitch), pitch = 16 + depth * 0.4;
    const st = cycleState('knit', t, { K, s, stitch: depth, takedown: state.takedown, pitch });
    const td = state.takedown, sg = stageAt(t);
    let b = '';
    // the two beds: the front bed (cut away to show its trick) and the back bed, mirrored, dimmed
    const bed = `<path d="M-40,${K} H8 V${K + 520} H-40 Z" fill="${COL.raised}" stroke="${COL.lineStrong}" stroke-width="1"/><path d="M-5,${K + 14} V${K + 520} M5,${K + 14} V${K + 520}" stroke="${COL.line}" stroke-width="1"/>`;
    b += `<g transform="translate(${2 * FX + 6 - G.x},${G.y}) scale(-1,1) rotate(${THETA})" opacity="0.55">${bed}</g>`;
    b += frame(bed);
    // fabric: the wale under this needle hangs down the gap, a chain of loops taken down
    const k0 = td && t >= 0.86 && !st.failed ? ease(seg(t, 0.86, 1)) : 0;
    const fabY = k => G.y + 6 + pitch * (k + k0);
    const oldW = (() => {                                         // the old loop, in the page frame
      const onNeedle = toWorld(1.5, st.oldY);
      if (!(td && t >= 0.86 && !st.failed)) return onNeedle;
      const e = ease(seg(t, 0.86, 1)); return { x: lerp(onNeedle.x, FX, e), y: lerp(onNeedle.y, fabY(0), e) };
    })();
    let fab = '';
    for (let k = 1; k <= 6; k++) {
      const top = k === 1 ? oldW : { x: FX, y: fabY(k - 1) }, y = fabY(k), op = f1(Math.max(0.12, 1 - k * 0.15));
      fab += `<path d="M${f1(top.x - 9)},${f1(top.y)} L${f1(FX - 7.5)},${f1(y + 2)} M${f1(top.x + 9)},${f1(top.y)} L${f1(FX + 7.5)},${f1(y + 2)}" stroke="${COL.ink}" stroke-width="2.2" fill="none" opacity="${op}"/>` + ring(FX, y, 9, COL.ink, { op });
    }
    b += fab;
    // take-down rollers at the bottom of the gap
    const ry = VB.h - 22, dash = td ? '' : ' stroke-dasharray="3 3"';
    b += `<g opacity="${td ? 1 : 0.5}"><circle cx="${FX - 13}" cy="${ry}" r="11" fill="none" stroke="${COL.lineStrong}" stroke-width="2"${dash}/><circle cx="${FX + 13}" cy="${ry}" r="11" fill="none" stroke="${COL.lineStrong}" stroke-width="2"${dash}/></g>`;
    b += txt(FX + 30, ry + 4, td ? 'take-down rollers: pulling' : 'take-down: off', { size: 9.5 });
    if (td) b += `<path d="M${FX + 30},${ry - 30} v14 m-4,-5 l4,5 l4,-5" stroke="${COL.dim}" stroke-width="1" fill="none"/>`;
    // on the needle, in the needle's frame
    let n = '';
    n += `<path d="M8,${K} h14 v-7" stroke="${COL.dim}" stroke-width="2.4" fill="none"/>`;            // a sinker at the knock-over edge
    n += `<g transform="translate(0,${f1(st.tipY)}) scale(${s})">${needleMarkup({ latch: st.latch })}</g>`;
    const showOldRing = !(td && t >= 0.86 && !st.failed);
    if (showOldRing) n += ring(1.5, st.oldY, 11, COL.ink, { w: 2.6 });
    if (st.fed && !st.failed) {
      if (t < 0.62) n += `<circle cx="${f1(NEEDLE.inHook.x * s)}" cy="${f1(st.newY)}" r="3.6" fill="${COL.plum}"/>`;
      else {
        n += ring(1.5, st.newY, 10.5, COL.plum, { w: 2.6, dash: '7 3' });
        if (showOldRing) n += legs(1.5, st.newY, st.oldY + (st.newY < st.oldY ? 3 : -3), 10, COL.plum, { dash: '7 3' });
      }
    }
    b += frame(n);
    if (!showOldRing) {
      b += ring(oldW.x, oldW.y, 9.5, COL.ink, { w: 2.6 });
      const nw = toWorld(1.5, st.newY);
      b += `<path d="M${f1(nw.x - 9)},${f1(nw.y)} L${f1(oldW.x - 8)},${f1(oldW.y)} M${f1(nw.x + 9)},${f1(nw.y)} L${f1(oldW.x + 8)},${f1(oldW.y)}" stroke="${COL.plum}" stroke-width="2.2" stroke-dasharray="7 3" fill="none"/>`;
    }
    // the carrier: it runs ALONG the bed, through this section, so here it arrives, feeds and leaves
    const hookAtClear = toWorld(NEEDLE.inHook.x * s, st.clear + NEEDLE.inHook.y * s);
    const cop = Math.min(ease(seg(t, 0.28, 0.35)), 1 - ease(seg(t, 0.50, 0.57)));
    if (cop > 0.01) {
      const tip = { x: hookAtClear.x + 10, y: hookAtClear.y - 34 };
      const inHook = st.fed && !st.failed && t < 0.62 ? toWorld(NEEDLE.inHook.x * s, st.newY) : null;
      let yarn = `M${f1(tip.x)},${f1(tip.y)} `;
      if (inHook) yarn += `L${f1(inHook.x)},${f1(inHook.y)}`;
      else if (st.missedYarn) { const top = toWorld(NEEDLE.hookTip.x * s + 4, st.tipY + 2); yarn += `L${f1(top.x)},${f1(top.y)}`; }
      else yarn += `l0,10`;
      b += `<g opacity="${f1(cop)}"><path d="${yarn}" stroke="${COL.plum}" stroke-width="2" fill="none" stroke-dasharray="7 3"/>`;
      b += `<path d="M${f1(tip.x - 7)},${f1(tip.y - 30)} h14 l-4,30 h-6 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
      b += txt(tip.x - 12, tip.y - 18, 'carrier', { size: 9.5, anchor: 'end' }) + txt(tip.x - 12, tip.y - 6, 'passing along the bed', { size: 9, anchor: 'end' }) + '</g>';
    }
    // labels
    const ow = showOldRing ? toWorld(14, st.oldY) : { x: oldW.x + 12, y: oldW.y };
    b += txt(ow.x + 4, ow.y + 4, st.failed ? 'old loop: riding up' : 'old loop', { fill: COL.ink, size: 10 });
    let koOp = 1;   // the knock-over label fades while the new yarn's label passes through its line
    if (st.fed && !st.failed) { const nw = toWorld(-12, st.newY); b += txt(nw.x - 4, nw.y + 4, 'new yarn', { fill: COL.ink, size: 10, anchor: 'end' }); koOp = clamp((Math.abs(nw.y + 4 - (G.y - 16)) - 10) / 8); }
    b += txt(16, VB.h - 50, 'front bed', { size: 9.5 }) + txt(VB.w - 12, G.y + 150, 'back bed', { size: 9.5, anchor: 'end' }) + (koOp > 0 ? `<g opacity="${f1(koOp)}">${txt(G.x - 20, G.y - 16, 'knock-over line &rarr;', { size: 9, anchor: 'end' })}</g>` : '');
    b += txt(14, 22, `${sg.n} &middot; ${sg.name.toUpperCase()}`, { fill: COL.petrol, size: 11, ls: '0.1em' });
    if (st.failed) b += txt(14, 40, '&#x2715; no stitch', { fill: COL.ink, size: 11 });
    if (three) three.draw(t); else svg.innerHTML = b;
    // cam path panel: needle height against time, the butt riding it
    const yOf = y => 28 + (y - (K - 6 - 66 * s)) * 0.5, xOf = tt => 22 + 256 * tt;
    let path = '';
    for (let i = 0; i <= 120; i++) { const tt = i / 120, q = cycleState('knit', tt, { K, s, stitch: depth, takedown: true, pitch }); path += `${i ? 'L' : 'M'}${f1(xOf(tt))},${f1(yOf(q.tipY))}`; }
    let c = `<path d="M22,${f1(yOf(K))} H278" stroke="${COL.lineStrong}" stroke-width="1" stroke-dasharray="3 3"/>` + txt(24, yOf(K) + 12, 'knock-over line', { size: 9 });
    c += `<path d="${path}" fill="none" stroke="${COL.ink2}" stroke-width="5" stroke-linejoin="round" opacity="0.28"/><path d="${path}" fill="none" stroke="${COL.ink2}" stroke-width="1.4"/>`;
    STAGES.forEach(sgN => { const xa = xOf(sgN.a); c += `<path d="M${f1(xa)},150 v6" stroke="${COL.dim}" stroke-width="0.8"/>` + txt(xOf((sgN.a + sgN.b) / 2), 166, String(sgN.n), { anchor: 'middle', size: 9.5, fill: sgN === sg ? COL.petrol : COL.dim }); });
    const cur = cycleState('knit', t, { K, s, stitch: depth, takedown: true, pitch });
    c += `<rect x="${f1(xOf(t) - 5)}" y="${f1(yOf(cur.tipY) - 4)}" width="10" height="8" rx="1.5" fill="${COL.petrol}"/>`;
    c += txt(xOf(0.2) - 8, (yOf(cur.clear) + yOf(cur.rest)) / 2, 'raising cam', { anchor: 'end', size: 9 }) + txt(xOf(0.8), yOf(K + depth) + 14, 'stitch cam', { anchor: 'middle', size: 9 });
    c += txt(22, 11, 'THE CAM TRACK &middot; the butt rides it', { size: 9, ls: '0.08em' });
    cam.innerHTML = c;
    // UI
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    steps.forEach(b2 => b2.setAttribute('aria-current', String(+b2.dataset.kmStage === sg.n)));
    if (msg) msg.hidden = !st.failed;
  };
  const p = makePlayer('cycle', el, { duration: 14, render, still: 0.2 });
  bindPlay(el.querySelector('[data-km-play]'), p);
  scrub && scrub.addEventListener('input', () => { p.userPaused = true; p.pause(); p.seek(+scrub.value / 1000); });
  steps.forEach(b2 => b2.addEventListener('click', () => { p.userPaused = true; p.pause(); const sg = STAGES[+b2.dataset.kmStage - 1]; p.seek((sg.a + sg.b) / 2); }));
  // stitch length: the cam depth, and a swatch that loosens or tightens with it
  const drawSwatch = () => {
    if (!sw) return;
    const v = state.stitch, C = 9 + v * 1.25, W = 13 + v * 1.45;
    const J = jersey({ x0: 24, yBase: 120 - 0.5 * C, W, C, wales: 5, courses: 4, sw: 2.6, halo: 1.1, prefix: nextId('kms') });
    sw.setAttribute('viewBox', '0 0 180 150');
    sw.innerHTML = `<defs>${J.defs}</defs><g fill="none" stroke="${COL.ink2}" stroke-width="2.6" stroke-linecap="round">${J.loops.map(l => `<path d="${l.d}" mask="url(#${J.prefix}-m${l.c})"/>`).join('')}</g>`;
  };
  const onStitch = () => {
    state.stitch = +stitchIn.value;
    if (stitchOut) stitchOut.textContent = `${state.stitch} · ${state.stitch <= 8 ? 'tight' : state.stitch >= 14 ? 'loose' : 'medium'}`;
    drawSwatch(); p.redraw();
  };
  stitchIn && stitchIn.addEventListener('input', onStitch);
  tdBtn && tdBtn.addEventListener('click', () => { state.takedown = !state.takedown; tdBtn.setAttribute('aria-pressed', String(!state.takedown)); p.redraw(); });
  if (stitchIn) onStitch(); else drawSwatch();
  p.state = state;
  // the 3D views replace the 2D needle once they load
  load3D().then(m => {
    if (!m) return;
    three = m.mountCycle3D(el, { state, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [svg], m);
    const tog = (sel, fn) => { const b = el.querySelector(sel); b && b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); fn(on); p.redraw(); }); };
    tog('[data-km3d-wave]', on => three.wave(on));
    tog('[data-km3d-back]', on => three.back(on));
    tog('[data-km3d-side]', on => three.view(on ? 'side' : 'three'));
    const sideBtn = el.querySelector('[data-km3d-side]');
    const r = el.querySelector('[data-km3d-reset]'); r && r.addEventListener('click', () => { three.view('three'); sideBtn && sideBtn.setAttribute('aria-pressed', 'false'); p.redraw(); });
    el.querySelector('.km-cycle__grid').hidden = true;   // in 3D the side view replaces the 2D needle
    p.three = three;
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §2c · DIAGRAM C — latch needle beside compound (slide) needle
// ------------------------------------------------------------------------------------------------
function mountCompound(root) {
  const el = root.querySelector('[data-km="compound"]'); if (!el) return;
  const svg = el.querySelector('[data-km-compound-2d] svg') || el.querySelector('svg'); if (!svg) return;
  const s = 2.3, y0 = 44, H = NEEDLE.inHook.y * s;
  let b = '';
  const lab = (x1, y1, x2, y2, text) => `<path d="M${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)}" stroke="${COL.dim}" stroke-width="0.8"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="2.2" fill="${COL.petrol}"/>` + txt(x2 + 4, y2 + 4, text, { fill: COL.ink, size: 10.5 });
  // latch needle, latch closed, one loop in its hook
  const x1 = 80;
  b += placeNeedle(x1, y0, s, { latch: 0, spring: false });
  b += ring(x1 + 1.5, y0 + H, 11, COL.ink, { w: 2.6 });
  b += lab(x1 + 12, y0 + H + 2, x1 + 46, y0 + H + 34, 'A &middot; loop in the hook');
  b += lab(x1 + 9, y0 + 30 * s * 0.55, x1 + 46, y0 + 78, 'latch');
  b += lab(x1 + 8, y0 + NEEDLE.butt[0] * s + 10, x1 + 46, y0 + NEEDLE.butt[0] * s + 30, 'butt: the cam pushes it');
  b += txt(x1, 404, 'LATCH NEEDLE', { anchor: 'middle', size: 10, ls: '0.1em', fill: COL.ink }) + txt(x1, 420, 'one place for a loop', { anchor: 'middle', size: 10 });
  // compound needle: slider drawn back (hook open), a new loop in the hook, the old one parked on the slider
  const x2 = 330, sl = 0.22;
  b += placeNeedle(x2, y0, s, { type: 'compound', slider: sl, spring: false });
  const sliderTipY = y0 + lerp(64, NEEDLE.hookTip.y + 1, sl) * s;
  b += ring(x2 + 1.5, y0 + H, 11, COL.plum, { w: 2.6, dash: '7 3' });
  b += lab(x2 + 12, y0 + H + 2, x2 + 46, y0 + H + 34, 'B &middot; loop in the hook');
  b += ring(x2 + 8, sliderTipY + 22, 9.5, COL.ink, { w: 2.6 });
  b += lab(x2 + 17, sliderTipY + 23, x2 + 46, sliderTipY + 56, 'A &middot; parked on the slider');
  b += lab(x2 + 7, sliderTipY + 50, x2 + 46, sliderTipY + 100, 'slider') + txt(x2 + 50, sliderTipY + 118, 'slides up to close', { size: 9.5 }) + txt(x2 + 50, sliderTipY + 131, 'the hook', { size: 9.5 });
  b += txt(x2, 404, 'COMPOUND (SLIDE) NEEDLE', { anchor: 'middle', size: 10, ls: '0.1em', fill: COL.ink }) + txt(x2, 420, 'two places: hook and slider', { anchor: 'middle', size: 10 });
  svg.setAttribute('viewBox', '0 0 560 430');
  svg.innerHTML = b;
  // the 3D figure (when WebGL is there): the same two needles in three steps on one timeline
  const cap = el.querySelector('[data-km-compound-cap]'), steps = [...el.querySelectorAll('[data-km-cstep]')];
  const SAY = [
    'The parts. The latch needle closes its hook with a latch that pivots on a rivet. The compound needle has no latch: a separate slider, a thin blade on each face, rides along the stem on its own butt.',
    'Closing the hook. The latch swings shut on its rivet (on the machine, the old loop pushes it). The slider slides straight up the stem until its tip meets the hook\u2019s point.',
    'Where a loop can sit. The latch needle has one place: its hook. The compound needle has two: its hook (B) and its slider (A), so it can park one loop and still knit (MIT CBA).',
  ];
  let three = null, M3 = null;
  const p = makePlayer('compound', el, {
    duration: 14, still: 0.8,
    render: t => {
      if (!three) return;
      const S = three.draw(t);
      if (cap && cap.dataset.step !== String(S.step)) { cap.dataset.step = String(S.step); cap.innerHTML = cite(SAY[S.step]); }
      steps.forEach((b, i) => b.setAttribute('aria-current', String(i === S.step)));
    },
  });
  bindPlay(el.querySelector('[data-km-play]'), p);
  steps.forEach((b, i) => b.addEventListener('click', () => { p.userPaused = true; p.pause(); p.seek(M3 ? M3.COMPOUND_STEPS[i] + (i === 1 ? 0.16 : 0.1) : 0); }));
  load3D().then(m => {
    if (!m) return;
    three = m.mountCompound3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    M3 = m;
    reveal3D(el, [el.querySelector('[data-km-compound-2d]')], m);
    const rs = el.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => { three.home(); p.redraw(); });
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §3 · ANIMATION 2 — four needles, one carrier pass, four outcomes
// ------------------------------------------------------------------------------------------------
const ACTIONS = {
  knit: { label: 'Knit', result: 'plain stitch: the old loop is knocked over, the new yarn is the new loop' },
  tuck: { label: 'Tuck', result: 'tuck: old loop and new yarn share the hook, nothing knocked over' },
  miss: { label: 'Miss', result: 'miss: the yarn floats past behind the needle' },
  transfer: { label: 'Transfer', result: 'transfer: no yarn taken; the loop moved to the back bed' },
};
function mountActions(root) {
  const el = root.querySelector('[data-km="actions"]'); if (!el) return;
  const svg = el.querySelector('[data-km-actions-2d] svg') || el.querySelector('svg'), sels = [...el.querySelectorAll('select[data-km-action]')], out = el.querySelector('[data-km-actions-out]');
  const XS = [92, 232, 372, 512], K = 236, s = 1.15, VW = 600, VH = 400;
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  const acts = () => sels.map(x => x.value);
  // the carrier reaches needle i at T = 0.248 + 0.17 i (its local τ = 0.40)
  const local = (T, i) => clamp((T - 0.08 - 0.17 * i) / 0.42);
  const carrierX = T => XS[0] + (XS[1] - XS[0]) / 0.17 * (T - 0.248);
  // the fabric each action leaves, drawn under the bed once that needle's pass is done
  const result = (a, x, y, k) => {
    const op = f1(k), L = (cx, cy, c, d) => miniLoop(cx, cy, 26, 30, c, { dash: d, op });
    if (a === 'knit') return L(x, y - 16, COL.plum, '4 2.5') + L(x, y, COL.ink2);
    if (a === 'tuck') return L(x, y, COL.ink2) + `<path d="M${x - 11},${y - 22} Q${x},${y - 6} ${x + 11},${y - 22}" stroke="${COL.plum}" stroke-width="1.8" fill="none" stroke-dasharray="4 2.5" opacity="${op}"/>`;
    if (a === 'miss') return L(x, y, COL.ink2) + `<path d="M${x - 24},${y - 20} H${x + 24}" stroke="${COL.plum}" stroke-width="1.8" stroke-dasharray="4 2.5" opacity="${op}"/>`;
    return `<g opacity="${op}">${miniLoop(x, y, 26, 30, COL.faint, { dash: '2 2' })}${miniLoop(x + 7, y - 26, 22, 26, COL.ink2)}<path d="M${x},${y - 16} L${x + 6},${y - 34}" stroke="${COL.dim}" stroke-width="1"/></g>`;
  };
  const RESULT_WORD = { knit: 'stitch', tuck: 'tuck loop', miss: 'float', transfer: 'loop moved' };
  const render = T => {
    const A = acts();
    let b = '';
    const cx = carrierX(T), cy = K - 6 - 66 * s - 24;
    // the yarn: where the carrier has been, it lies in the hooks that took it and floats past the rest
    const pts = [];
    A.forEach((a, i) => {
      if (cx < XS[i]) return;
      const tau = local(T, i), st = cycleState(a, tau, { K, s, stitch: 20 });
      if ((a === 'knit' || a === 'tuck') && st.fed) pts.push({ x: XS[i] + NEEDLE.inHook.x * s, y: Math.min(st.newY, K - 4) });
      else pts.push({ x: XS[i] + 14, y: K - 10 });
    });
    const yarnD = `M-10,${f1(pts.length ? pts[0].y : cy + 14)} ` + pts.map(p => `L${f1(p.x)},${f1(p.y)}`).join(' ') + ` L${f1(cx)},${f1(cy + 14)}`;
    let front = '', back = '', under = '';
    A.forEach((a, i) => {
      const tau = local(T, i), st = cycleState(a, tau, { K, s, stitch: 20 }), x = XS[i];
      if (a === 'transfer') {
        // a back-bed needle leans in from above, dips into the spread loop and takes it away
        const dip = tau < 0.35 ? 0 : tau < 0.50 ? ease(seg(tau, 0.35, 0.50)) : tau < 0.72 ? 1 : 1 - ease(seg(tau, 0.72, 0.92));
        const bx = x + 14, bTip = lerp(70, st.held + 6, dip);
        back += `<g transform="translate(${f1(bx)},${f1(bTip)}) rotate(172) scale(${s})">${needleMarkup({ latch: 1, butt: false, spring: false, stroke: COL.dim })}</g>`;
        const onBack = st.oldOn === 'back';
        front += `<g transform="translate(${x},${f1(st.tipY)}) scale(${s})">${needleMarkup({ latch: st.latch })}</g>`;
        front += onBack ? ring(bx - 1, bTip - NEEDLE.inHook.y * s, 10, COL.ink, { w: 2.4 }) : ring(x + 1.5, st.held, 10, COL.ink, { w: 2.4 });
        if (tau > 0.15) front += txt(bx - 20, 64, onBack ? 'loop now on' : 'back-bed', { size: 9.5, anchor: 'end' }) + txt(bx - 20, 76, onBack ? 'the back bed' : 'needle', { size: 9.5, anchor: 'end' });
      } else {
        front += `<g transform="translate(${x},${f1(st.tipY)}) scale(${s})">${needleMarkup({ latch: st.latch })}</g>`;
        front += ring(x + 1.5, Math.min(st.oldY, K - 4), 10, COL.ink, { w: 2.4 });
        if (a === 'knit' && st.fed && tau >= 0.62) front += ring(x + 1.5, Math.min(st.newY, K - 4), 9.5, COL.plum, { w: 2.4, dash: '7 3' });
        if (a === 'tuck' && st.fed && tau >= 0.70) front += ring(x + 1.5, st.newY - 3, 9.5, COL.plum, { w: 2.4, dash: '7 3' });
      }
      under += txt(x, VH - 8, ACTIONS[a].label.toUpperCase(), { anchor: 'middle', fill: COL.ink, size: 10.5, ls: '0.1em' });
      const done = seg(tau, 0.80, 1);
      if (done > 0) under += result(a, x, K + 104, done) + txt(x, K + 138, RESULT_WORD[a], { anchor: 'middle', size: 9.5, fill: COL.dim });
    });
    // everything on the needles is clipped at the knock-over line: below it, the needles are in their tricks
    b += `<rect x="10" y="${K}" width="${VW - 20}" height="36" fill="${COL.raised}" stroke="${COL.lineStrong}"/><path d="M10,${K} H${VW - 10}" stroke="${COL.lineStrong}" stroke-width="3"/>`;
    b += txt(18, K + 22, 'front bed: below the knock-over line the needles are in their tricks', { size: 9 }) + txt(18, K + 54, 'FABRIC LEFT BEHIND', { size: 9, ls: '0.1em' });
    b += `<defs><clipPath id="km-act-clip"><rect x="0" y="0" width="${VW}" height="${K}"/></clipPath></defs>`;
    b += `<g clip-path="url(#km-act-clip)">${back}<path d="${yarnD}" stroke="${COL.plum}" stroke-width="2" fill="none" stroke-dasharray="7 3" stroke-linejoin="round"/>${front}</g>${under}`;

    b += `<path d="M${f1(cx - 7)},${f1(cy - 16)} h14 l-4,30 h-6 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>` + txt(cx, cy - 22, 'carrier &rarr;', { anchor: 'middle', size: 9.5 });
    if (three) three.draw(T); else svg.innerHTML = b;
    if (out) {
      const done = A.map((a, i) => local(T, i) >= 0.95);
      out.innerHTML = A.map((a, i) => `<li${done[i] ? ' class="is-done"' : ''}><b>Needle ${i + 1}</b> ${done[i] ? ACTIONS[a].result : '&hellip;'}</li>`).join('');
    }
  };
  let three = null;
  const p = makePlayer('actions', el, { duration: 16, render, still: 1, loop: true });
  sels.forEach(x => x.addEventListener('change', () => { if (REDUCE) { p.seek(1); return; } p.seek(0); p.userPaused = false; p.play(); }));
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountActions3D(el, { acts, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [el.querySelector('[data-km-actions-2d]')], m);
    const r = el.querySelector('[data-km3d-reset]'); r && r.addEventListener('click', () => { three.home(); p.redraw(); });
    p.three = three;
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §3a · ANIMATION 3 — hold vs transfer, eight needles
// The fabric is drawn in its own rows (cast-on at the bottom, the newest row on the needles).
// ------------------------------------------------------------------------------------------------
export function miniLoop(cx, cy, w, h, color, o = {}) {
  // one jersey loop (the Textile 101 curve, one stitch) as a small mark
  const pts = []; for (let i = 0; i <= 24; i++) pts.push(loopPoint(i / 24, cx, cy, w, h));
  return `<path d="${toPath(pts)}" fill="none" stroke="${color}" stroke-width="${o.w || 1.8}" stroke-linecap="round"${dashAttr(o.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
}
function mountHoldTransfer(root) {
  const el = root.querySelector('[data-km="hold"]'); if (!el) return;
  const hs = el.querySelector('svg.km-hold__hold'), xs = el.querySelector('svg.km-hold__xfer'), capH = el.querySelector('[data-km-cap-hold]'), capX = el.querySelector('[data-km-cap-xfer]');
  const P = 32, X0 = 28, Y0 = 232, RH = 22, ns = 0.34;
  hs.setAttribute('viewBox', '0 0 290 300'); xs.setAttribute('viewBox', '0 0 290 330');
  const needleRow = (y, heights, held, o = {}) => heights.map((hy, k) => `<g transform="translate(${X0 + k * P},${f1(hy)}) scale(${ns})">${needleMarkup({ latch: 0, butt: false, spring: false, stroke: held && held[k] ? COL.plum : (o.stroke || COL.ink2) })}</g>` + txt(X0 + k * P, y + 30, String(k + 1), { anchor: 'middle', size: 9, fill: held && held[k] ? COL.ink : COL.dim })).join('');
  const renderHold = T => {
    // 3 passes; in pass p (0..2) needles 5–8 knit one course while 1–4 hold
    const pass = Math.min(2, Math.floor(T * 3.6)), f = clamp(T * 3.6 - pass), done = T * 3.6 >= 3;
    const rowsFor = k => 3 + (k >= 4 ? (done ? 3 : pass + (f > 0.75 ? 1 : 0)) : 0);
    let b = '';
    const tops = [];
    for (let k = 0; k < 8; k++) {
      const n = rowsFor(k);
      for (let r = 0; r < n; r++) b += miniLoop(X0 + k * P, Y0 - r * RH, P, RH * 1.75, r >= 3 ? COL.indigo : COL.ink2, { dash: r >= 3 ? '2 2.4' : '' });
      tops.push(Y0 - (n - 1) * RH - RH * 0.9 - 50 * ns);
    }
    const held = [1, 1, 1, 1, 0, 0, 0, 0];
    b += needleRow(Y0, tops.map(y => y), held);
    // the carrier sweeping 5–8 during a pass
    if (!done) { const cxp = lerp(X0 + 3.6 * P, X0 + 7.6 * P, f); b += `<path d="M${f1(cxp - 5)},14 h10 l-3,18 h-4 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1"/>`; }
    b += txt(X0 + 1.5 * P, 292, 'held: 1&ndash;4', { anchor: 'middle', size: 9.5, fill: COL.ink }) + txt(X0 + 5.5 * P, 292, 'knitting: 5&ndash;8', { anchor: 'middle', size: 9.5, fill: COL.ink });
    hs.innerHTML = b;
    if (capH) capH.textContent = done ? 'After three passes: needles 5–8 have three more rows; 1–4 kept their loops and grew nothing. A short-row wedge.' : `Pass ${pass + 1} of 3: needles 1–4 hold their loops; 5–8 knit a row.`;
  };
  const renderXfer = T => {
    // steps: 0 knit state; 1 needle 4 -> back bed; 2 rack back bed +1; 3 back to front needle 5; 4 knit a row on 1–3, 5–8
    const k4 = 3, step = T * 5, st = Math.floor(step), f = clamp(step - st);
    const frontY = 120, backY = 40, Y0 = 282;
    let b = '';
    // fabric: 3 rows of 8, then (after step 4) a row of 7 with wale 4 merged onto 5
    for (let k = 0; k < 8; k++) for (let r = 0; r < 3; r++) b += miniLoop(X0 + k * P, Y0 - r * RH, P, RH * 1.75, COL.ink2);
    const newRow = st >= 4 ? 1 : 0;
    if (newRow) for (let k = 0; k < 8; k++) if (k !== k4) b += miniLoop(X0 + k * P, Y0 - 3 * RH, P, RH * 1.75, COL.indigo, { dash: '2 2.4', op: f1(ease(f * 2)) });
    if (newRow) b += `<path d="M${X0 + k4 * P},${Y0 - 2 * RH - 10} Q${X0 + (k4 + 0.6) * P},${Y0 - 3 * RH} ${X0 + (k4 + 1) * P - 4},${Y0 - 3 * RH - 6}" stroke="${COL.ink2}" stroke-width="1.8" fill="none" opacity="${f1(ease(f * 2))}"/>`;
    // the two beds of needles: front (points up), back (points down, above)
    const rack = st < 2 ? 0 : st === 2 ? ease(f) : 1;
    const frontNeedles = Array.from({ length: 8 }, (_, k) => k);
    b += frontNeedles.map(k => `<g transform="translate(${X0 + k * P},${frontY}) scale(${ns})">${needleMarkup({ latch: 0, butt: false, spring: false, stroke: k === k4 && st >= 3 ? COL.faint : COL.ink2 })}</g>`).join('');
    b += frontNeedles.map(k => `<g transform="translate(${f1(X0 + (k + rack) * P)},${backY + 52}) rotate(180) scale(${ns})">${needleMarkup({ latch: 0, butt: false, spring: false, stroke: COL.dim })}</g>`).join('');
    b += `<path d="M${X0 - 14},${backY - 4} H${X0 + 7 * P + 14 + rack * P}" stroke="${COL.lineStrong}" stroke-width="1"/>` + txt(X0 - 14, backY - 10, 'back bed', { size: 9 });
    b += txt(X0 - 14, frontY - 16, 'front bed', { size: 9 });
    // the travelling loop
    let lx = X0 + k4 * P, ly = frontY + 4;
    if (st === 1) { ly = lerp(frontY + 4, backY + 48, ease(f)); }
    else if (st === 2) { ly = backY + 48; lx = X0 + (k4 + rack) * P; }
    else if (st >= 3) { lx = X0 + (k4 + 1) * P; ly = st === 3 ? lerp(backY + 48, frontY + 8, ease(f)) : frontY + 8; }
    if (st < 4) b += ring(lx, ly, 7, COL.plum, { w: 2.2, dash: '4 2' });
    if (st >= 3) b += ring(X0 + (k4 + 1) * P, frontY + 4, 7, COL.ink2, { w: 2 });
    if (st >= 1 && st < 4) b += txt(lx + 10, ly + 3, 'loop of needle 4', { size: 9, fill: COL.ink });
    for (let k = 0; k < 8; k++) b += txt(X0 + k * P, frontY + 54, String(k + 1), { anchor: 'middle', size: 9 });
    xs.innerHTML = b;
    const caps = ['Eight wales on eight front needles.', 'Needle 4 hands its loop up to the back bed.', 'The back bed racks one needle to the right.', 'The loop goes back down, onto needle 5. Needle 5 now holds two loops.', 'The next row knits on 1–3 and 5–8: the two loops on needle 5 become one stitch. The fabric is one wale narrower.'];
    if (capX) capX.textContent = caps[Math.min(4, st)];
  };
  // the 3D panels (when WebGL is there) draw in place of the 2D ones; the captions stay
  let three = null;
  const pH = makePlayer('hold', hs.closest('figure'), { duration: 10, render: T => { renderHold(T); if (three) three.hold(T); }, still: 1 });
  const pX = makePlayer('transfer', xs.closest('figure'), { duration: 12, render: T => { renderXfer(T); if (three) three.xfer(T); }, still: 0.95 });
  bindPlay(el.querySelector('[data-km-play]'), [pH, pX]);
  load3D().then(m => {
    if (!m) return;
    three = m.mountHold3D(el, { redraw: () => { pH.redraw(); pX.redraw(); } });
    if (!three) return;
    reveal3D(el, [...el.querySelectorAll('[data-km-hold-2d]'), el.querySelector('[data-km-hold-note]')], m);
    const rs = el.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => three.home());
    pH.redraw(); pX.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §4 · ANIMATION 4 — the carriage drags a carrier across 24 needles
// Pure function of the pass number and the fraction of the pass done.
// ------------------------------------------------------------------------------------------------
function mountCarrier(root) {
  const el = root.querySelector('[data-km="carrier"]'); if (!el) return;
  const svg = el.querySelector('[data-km-carrier-2d] svg') || el.querySelector('svg'), nSel = el.querySelector('[data-km-carriers]'), modeBtns = [...el.querySelectorAll('[data-km-mode]')], out = el.querySelector('[data-km-carrier-out]');
  let three = null;
  const N = 24, X0 = 44, PITCH = 22, VW = 600, VH = 430, PASSES = 12;
  const state = { n: 2, mode: 'stripes' };
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  const needleX = i => X0 + i * PITCH;
  const blocks = n => Array.from({ length: n }, (_, j) => [Math.round(j * N / n), Math.round((j + 1) * N / n) - 1]);
  // what each pass knits: per needle, the yarn index (or for plating: [face, back])
  const passPlan = p => {
    const n = state.n;
    if (state.mode === 'stripes') return Array(N).fill(p % n);
    if (state.mode === 'intarsia') { const bl = blocks(n), r = Array(N); bl.forEach(([a, b], j) => { for (let i = a; i <= b; i++) r[i] = j; }); return r; }
    return Array(N).fill(0);
  };
  const render = T => {
    const total = T * PASSES, p = Math.floor(total), f = total - p, dir = p % 2 === 0 ? 1 : -1;
    const span = needleX(N - 1) - needleX(0) + 120, start = dir > 0 ? needleX(0) - 60 : needleX(N - 1) + 60;
    const carX = start + dir * span * f;
    const plan = passPlan(p), n = state.n, mode = state.mode;
    let b = '';
    // ---- top view ----
    const tvY = 20;
    b += txt(10, tvY + 2, 'TOP VIEW', { size: 9, ls: '0.1em' });
    b += `<rect x="${X0 - 16}" y="${tvY + 12}" width="${N * PITCH + 10}" height="18" fill="${COL.raised}" stroke="${COL.lineStrong}"/><rect x="${X0 - 16}" y="${tvY + 48}" width="${N * PITCH + 10}" height="18" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    for (let i = 0; i < N; i++) { const x = needleX(i); b += `<path d="M${x},${tvY + 18} v10 M${x},${tvY + 50} v10" stroke="${COL.dim}" stroke-width="1.2"/>`; }
    b += `<path d="M${X0 - 30},${tvY + 39} H${X0 + N * PITCH + 10}" stroke="${COL.lineStrong}" stroke-width="1" stroke-dasharray="3 2"/>`;
    b += txt(X0 + N * PITCH + 4, tvY + 26, 'back bed', { size: 8.5 }) + txt(X0 + N * PITCH + 4, tvY + 62, 'front bed', { size: 8.5 });
    b += `<rect x="${f1(carX - 46)}" y="${tvY + 6}" width="92" height="66" rx="4" fill="none" stroke="${COL.ink2}" stroke-width="1.4"/>` + txt(Math.max(carX, 150), tvY + 1, 'carriage (cams inside)', { anchor: 'middle', size: 8.5 });   // above the box: below it, the front view's carrier letter rises into it
    // carriers on the rail: which are coupled this pass and where the idle ones are parked
    const carriers = [];
    if (mode === 'stripes') {
      for (let j = 0; j < n; j++) {
        // last pass this carrier was used, and where it was left
        let x;
        if (j === p % n) x = carX - dir * 14;
        else { let q = p - 1; while (q >= 0 && q % n !== j) q--; x = q < 0 ? needleX(0) - 40 - j * 12 : (q % 2 === 0 ? needleX(N - 1) + 40 + j * 0 : needleX(0) - 40); if (q >= 0) x += (q % 2 === 0 ? 1 : -1) * j * 10; }
        carriers.push({ j, x, active: j === p % n });
      }
    } else if (mode === 'intarsia') {
      blocks(n).forEach(([a, bb], j) => {
        const lo = needleX(a) - 10, hi = needleX(bb) + 10;
        const startX = dir > 0 ? lo : hi, endX = dir > 0 ? hi : lo;
        const cx = carX - dir * 14;
        const x = (dir > 0 ? cx < lo : cx > hi) ? startX : (dir > 0 ? cx > hi : cx < lo) ? endX : cx;
        carriers.push({ j, x, active: x === cx });
      });
    } else {
      carriers.push({ j: 0, x: carX - dir * 14, active: true, plate: true });
    }
    carriers.forEach(c => {
      const Y = YARNS[c.j];
      const w = c.plate ? 26 : 14;
      b += `<rect x="${f1(c.x - w / 2)}" y="${tvY + 32}" width="${w}" height="14" rx="2" fill="${COL.bg}" stroke="${c.active ? COL.petrol : COL.ink2}" stroke-width="${c.active ? 1.6 : 1}"/>`;
      b += txt(c.x, tvY + 42.5, c.plate ? 'A+B' : Y.id, { anchor: 'middle', size: 9, fill: COL.ink });
    });
    // ---- front elevation: the front bed's needles rise in a wave as the cams pass ----
    const fy = 230, s = 0.42;
    b += txt(10, 132, 'FRONT VIEW OF THE FRONT BED', { size: 9, ls: '0.1em' });
    b += `<rect x="${X0 - 16}" y="${fy}" width="${N * PITCH + 10}" height="40" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    const rise = x => { const d = (x - (carX + dir * 6)) / 30; return Math.abs(d) < 1.6 ? Math.cos(d / 1.6 * Math.PI / 2) ** 2 : 0; };
    const passed = i => dir > 0 ? needleX(i) < carX - 10 : needleX(i) > carX + 10;
    const yarnPts = [];
    let nd = '';
    for (let i = 0; i < N; i++) {
      const x = needleX(i), r = rise(x), tip = fy - 26 - 44 * r;
      nd += `<g transform="translate(${x},${f1(tip)}) scale(${s})">${needleMarkup({ latch: r > 0.4 ? 1 : 0, butt: false, spring: false })}</g>`;
      if (passed(i)) yarnPts.push({ x, y: Math.min(tip + 3, fy - 10) });
    }
    const tipX = carX - dir * 14, tipY = fy - 92;
    // the course being laid by this pass, in its yarn (or both yarns when plating)
    const pathFrom = pts => { const ord = dir > 0 ? pts : pts.slice().reverse(); return ord.length ? `M${f1(ord[0].x)},${f1(ord[0].y)} ` + ord.slice(1).map(q => `L${f1(q.x)},${f1(q.y)}`).join(' ') + ` L${f1(tipX)},${f1(tipY)}` : ''; };
    const laid = j => { const Y = YARNS[j]; return `<path d="${pathFrom(yarnPts.filter(q => plan[Math.round((q.x - X0) / PITCH)] === j))}" stroke="${Y.color}" stroke-width="1.8" fill="none"${dashAttr(Y.dash)}/>`; };
    if (mode === 'intarsia') carriers.forEach(c => { const pts = yarnPts.filter(q => plan[Math.round((q.x - X0) / PITCH)] === c.j); if (pts.length) { const Y = YARNS[c.j]; const ord = dir > 0 ? pts : pts.slice().reverse(); b += `<path d="M${f1(ord[0].x)},${f1(ord[0].y)} ${ord.slice(1).map(q => `L${f1(q.x)},${f1(q.y)}`).join(' ')} L${f1(c.x)},${f1(tipY)}" stroke="${Y.color}" stroke-width="1.8" fill="none"${dashAttr(Y.dash)}/>`; } });
    else if (mode === 'plating') { b += laid(0); const pts = yarnPts.map(q => ({ x: q.x + 2.5, y: q.y + 3 })); const Y = YARNS[1]; if (pts.length) b += `<path d="${pathFrom(pts)}" stroke="${Y.color}" stroke-width="1.8" fill="none"${dashAttr(Y.dash)}/>`; }
    else b += laid(plan[0]);
    b += nd;
    // carrier tip(s) over the needle gap
    carriers.forEach(c => { if (mode === 'intarsia' || c.active) b += `<path d="M${f1(c.x - 5)},${tipY - 30} h10 l-3,30 h-4 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.1"/>` + txt(c.x, tipY - 36, c.plate ? 'A+B' : YARNS[c.j].id, { anchor: 'middle', size: 9, fill: COL.ink }); });
    // ---- the swatch: the last courses, newest on top ----
    const sy = 410, rowH = 13, show = Math.min(8, p);
    b += txt(10, 296, mode === 'plating' ? 'FABRIC &middot; FACE (left) AND BACK (right)' : 'FABRIC &middot; NEWEST COURSE ON TOP', { size: 9, ls: '0.1em' });
    const rowPath = (x1, x2, y, j, o = {}) => {
      const Y = YARNS[j]; let d = `M${f1(x1)},${f1(y)}`;
      for (let x = x1; x < x2 - 1; x += PITCH / 2) { const up = Math.round((x - x1) / (PITCH / 2)) % 2 === 0; d += ` L${f1(Math.min(x2, x + PITCH / 2))},${f1(y + (up ? -rowH * 0.42 : 0))}`; }
      return `<path d="${d}" stroke="${Y.color}" stroke-width="${o.w || 1.8}" fill="none" stroke-linejoin="round"${dashAttr(Y.dash)}/>`;
    };
    for (let r = 0; r < show; r++) {
      const q = p - 1 - r, yy = sy - r * rowH;
      const pl = passPlan(q);
      if (mode === 'plating') {
        const mid = X0 + (N / 2) * PITCH - 12;
        b += rowPath(X0 - 8, mid - 8, yy, 0) + rowPath(mid + 8, X0 + N * PITCH - 8, yy, 1);
      } else if (mode === 'intarsia') {
        blocks(n).forEach(([a, bb], j) => { b += rowPath(needleX(a) - 8, needleX(bb) + 8, yy, j); });
        blocks(n).slice(1).forEach(([a]) => { b += `<path d="M${f1(needleX(a) - 11)},${yy - 6} q3,5 6,0" stroke="${COL.ink2}" stroke-width="1" fill="none"/>`; });
      } else b += rowPath(X0 - 8, X0 + N * PITCH - 8, yy, pl[0]);
    }
    if (three) three.draw(T); else svg.innerHTML = b;
    if (out) {
      const who = mode === 'plating' ? 'A and B through one carrier: A lands in front, B behind it' : mode === 'intarsia' ? `${n} carriers, each knitting only its own block` : `carrier ${YARNS[p % n].id}`;
      out.innerHTML = `<b>Courses this pass: 1</b> &middot; pass ${p + 1}, ${dir > 0 ? 'left to right' : 'right to left'} &middot; ${who}`;
    }
  };
  const p = makePlayer('carrier', el, { duration: 30, render, still: 7.5 / PASSES });
  const sync = () => {
    modeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kmMode === state.mode)));
    if (nSel) nSel.disabled = state.mode === 'plating';
    const legend = el.querySelector('[data-km-carrier-legend]');
    if (legend) {
      const ys = state.mode === 'plating' ? YARNS.slice(0, 2) : YARNS.slice(0, state.n);
      if (three) legend.innerHTML = ys.map((Y, j) => { const Z = three.yarns[j]; return `<li><i class="km-sw" style="background:${Z.passive}"></i><span>yarn ${Y.id} &middot; ${Z.name} (lighter while it is being knitted)</span></li>`; }).join('');
      else legend.innerHTML = ys.map(Y => `<li><svg viewBox="0 0 34 10" aria-hidden="true"><path d="M2,5 H32" stroke="${Y.color}" stroke-width="2"${dashAttr(Y.dash)}/></svg><span>yarn ${Y.id} &middot; ${Y.name}</span></li>`).join('');
    }
    p.redraw();
  };
  nSel && nSel.addEventListener('change', () => { state.n = +nSel.value; sync(); });
  modeBtns.forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.kmMode; if (state.mode === 'intarsia' && state.n < 2) { state.n = 2; nSel.value = '2'; } sync(); }));
  bindPlay(el.querySelector('[data-km-play]'), p);
  p.state = state; sync();
  load3D().then(m => {
    if (!m) return;
    three = m.mountCarrier3D(el, { state, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [el.querySelector('[data-km-carrier-2d]')], m);
    sync();
  });
}

// ------------------------------------------------------------------------------------------------
// §5 · DIAGRAMS D and D2 — the yarn path, station by station. A station button (or its number in
// the drawing) zooms the drawing to it and opens its card.
// ------------------------------------------------------------------------------------------------
function mountPath(root, key, { draw, stations, vb, player }) {
  const el = root.querySelector(`[data-km="${key}"]`); if (!el) return;
  const svg = el.querySelector('svg.km-path__svg'), card = el.querySelector('[data-km-card]'), list = el.querySelector('[data-km-stations]');
  const full = vb.slice();
  let cur = full.slice(), target = full.slice(), raf = 0, sel = -1;
  const setVB = v => svg.setAttribute('viewBox', v.map(f1).join(' '));
  const go = to => {
    target = to; cancelAnimationFrame(raf);
    if (REDUCE) { cur = to.slice(); setVB(cur); return; }
    const from = cur.slice(), t0 = performance.now();
    const step = now => { const k = ease(clamp((now - t0) / 450)); cur = from.map((v, i) => lerp(v, target[i], k)); setVB(cur); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  list.innerHTML = stations.map((st, i) => `<li><button type="button" class="km-chip" data-i="${i}" aria-pressed="false"><span class="n">${i + 1}</span>${st.name}</button></li>`).join('') + `<li><button type="button" class="km-chip km-chip--all" data-i="-1">Whole path</button></li>`;
  const choose = i => {
    sel = i;
    list.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === i && i >= 0)));
    if (i < 0) { go(full); card.innerHTML = el.dataset.intro || ''; }
    else { const st = stations[i]; go(st.zoom); card.innerHTML = `<p class="km-card__h"><span class="n">${i + 1}</span>${st.name}</p><p>${cite(st.text)}</p>`; }
    if (player) player.redraw();
  };
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); });
  svg.addEventListener('click', e => { const g = e.target.closest('[data-st]'); if (g) choose(+g.dataset.st); });
  setVB(full);
  const render = t => { svg.innerHTML = draw(t, sel) + stations.map((st, i) => `<g data-st="${i}" class="km-st${i === sel ? ' is-on' : ''}" style="cursor:pointer"><circle cx="${st.at[0]}" cy="${st.at[1]}" r="9" fill="${i === sel ? COL.petrol : COL.bg}" stroke="${COL.petrol}" stroke-width="1.4"/>${txt(st.at[0], st.at[1] + 3.5, String(i + 1), { anchor: 'middle', size: 10, fill: i === sel ? COL.bg : COL.petrol, weight: 500 })}</g>`).join(''); };
  card.innerHTML = el.dataset.intro || '';
  return { render, el, svg, choose };
}

function flatPathDraw(t) {
  // side elevation (seen from the machine's end): beds in a V, the yarn from the cone at the back
  // over the top tension unit, down to the side tension, onto the carrier and into the hooks.
  const Y = COL.plum, D = '7 3';
  let b = '';
  // machine body and the V of the two beds
  b += `<path d="M300,250 L420,218 L540,250 V330 H300 Z" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
  b += `<path d="M330,252 L414,226 M510,252 L426,226" stroke="${COL.dim}" stroke-width="5" stroke-linecap="round"/>`;
  b += txt(330, 270, 'front bed', { size: 9 }) + txt(510, 270, 'back bed', { size: 9, anchor: 'end' });
  // cone stand at the back, with two cones
  b += `<path d="M60,120 H140 M70,120 V330 M130,120 V330" stroke="${COL.lineStrong}" stroke-width="2" fill="none"/>`;
  for (const cx of [84, 116]) b += `<path d="M${cx - 12},118 L${cx - 6},74 H${cx + 6} L${cx + 12},118 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  b += txt(100, 140, 'cone stand', { anchor: 'middle', size: 9 });
  // mast and top tension unit
  b += `<path d="M260,330 V36 H360" stroke="${COL.lineStrong}" stroke-width="2" fill="none"/>`;
  b += `<path d="M150,52 H260" stroke="${COL.lineStrong}" stroke-width="1"/>`;
  // brake discs, knot catcher, take-up arm (on the top unit)
  b += `<circle cx="196" cy="52" r="7" fill="none" stroke="${COL.ink2}" stroke-width="1.4"/><circle cx="196" cy="52" r="2" fill="${COL.ink2}"/>`;
  b += `<rect x="222" y="45" width="14" height="14" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/><path d="M229,45 v14" stroke="${COL.ink2}" stroke-width="0.8"/>`;
  const armA = -0.55 + 0.12 * Math.sin(t * Math.PI * 2 * 3);
  const ax = 300, ay = 36, al = 46, ex = ax + al * Math.cos(armA), ey = ay + al * Math.sin(armA);
  b += `<path d="M${ax},${ay} L${f1(ex)},${f1(ey)}" stroke="${COL.ink2}" stroke-width="2"/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="3" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  b += txt(250, 22, 'top tension unit', { anchor: 'middle', size: 9 });
  // side tension at the bed end
  const sA = -2.2 + 0.35 * Math.sin(t * Math.PI * 2);
  const sx = 560, sy2 = 200, sex = sx + 40 * Math.cos(sA), sey = sy2 + 40 * Math.sin(sA);
  b += `<path d="M560,330 V200" stroke="${COL.lineStrong}" stroke-width="2"/><path d="M${sx},${sy2} L${f1(sex)},${f1(sey)}" stroke="${COL.ink2}" stroke-width="2"/><circle cx="${f1(sex)}" cy="${f1(sey)}" r="3" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  b += txt(596, 214, 'side tension', { anchor: 'end', size: 9 });
  // carrier rail, carrier, sinkers, fabric, take-down rollers
  b += `<path d="M360,196 H500" stroke="${COL.lineStrong}" stroke-width="3"/>` + txt(360, 190, 'carrier rail', { size: 9 });
  b += `<path d="M414,190 h12 l-3,30 h-6 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  b += `<path d="M420,232 V300" stroke="${COL.ink}" stroke-width="5" opacity="0.5"/><path d="M420,232 V300" stroke="${COL.ink}" stroke-width="1.2"/>`;
  b += `<circle cx="408" cy="352" r="12" fill="none" stroke="${COL.lineStrong}" stroke-width="2"/><circle cx="432" cy="352" r="12" fill="none" stroke="${COL.lineStrong}" stroke-width="2"/>`;
  b += `<path d="M420,300 V352" stroke="${COL.ink}" stroke-width="1.2"/>` + txt(452, 356, 'take-down rollers', { size: 9 });
  // a hook at the gap (the needle, small)
  b += `<g transform="translate(414,226) rotate(-20) scale(0.32)">${needleMarkup({ latch: 1, butt: false, spring: false })}</g>`;
  // the yarn path
  const path = `M100,76 C100,58 140,52 150,52 H189 M203,52 H222 M236,52 H${f1(ex - 3)} L${f1(ex)},${f1(ey)} L${f1(sex)},${f1(sey)} L420,192 V230`;
  b += `<path d="${path}" stroke="${Y}" stroke-width="1.8" fill="none" stroke-dasharray="${D}" stroke-linejoin="round"/>`;
  return b;
}
const FLAT_STATIONS = [
  { name: 'Cone on the stand', at: [100, 96], zoom: [40, 40, 140, 120], text: 'Cones sit on a stand at the back or the top of the machine, and the yarn pays off over the end of the cone (US 5,544,503). The cone should stand so the yarn unwinds without tangling (Kniterate manual).' },
  { name: 'Yarn guides', at: [160, 40], zoom: [130, 20, 120, 70], text: 'Ceramic or wire eyelets set the yarn&rsquo;s path and the angle it arrives at each device (US 5,544,503).' },
  { name: 'Top tension unit', at: [214, 76], zoom: [170, 8, 200, 96], text: 'In order: <b>brake discs</b>, two spring-loaded plates the yarn runs between, whose friction adds steady tension (US 4,535,609; Kniterate); a <b>knot catcher</b>, a narrow slot or sensor that stops the machine when a knot or slub comes through, before it jams in a hook (Kniterate manual); and the <b>take-up arm</b>, a spring-loaded lever with an eyelet that absorbs small slack. If the yarn breaks or runs out, tension is lost, the arm swings, and a sensor on it stops the machine (US 5,544,503; Kniterate).' },
  { name: 'Side tension', at: [586, 176], zoom: [460, 120, 150, 120], text: 'A second spring arm at the end of the needle bed (US 5,544,503; Kniterate). This is the one that matters for flat knitting: every time the carriage reverses, the carrier turns round and suddenly needs <em>less</em> yarn. The side tension pulls the extra back so it cannot loop up into the needles. The front-view drawing below shows it swing at each reversal.' },
  { name: 'Carrier rail &rarr; carrier', at: [470, 178], zoom: [350, 150, 170, 100], text: 'The yarn runs through the carrier, riding on its rail above the gap between the beds, and out of the carrier tip just above the hooks (section 04).' },
  { name: 'Needle hook', at: [394, 228], zoom: [370, 200, 100, 70], text: 'The carrier lays the yarn into each hook that has just risen to clear (section 02).' },
  { name: 'Fabric, sinkers, take-down', at: [392, 300], zoom: [350, 220, 150, 150], text: 'The fabric hangs down between the beds. Sinkers hold it at the knock-over line and the take-down rollers pull it down and away from the hooks (Kniterate).' },
];
function circPathDraw(t) {
  const Y = COL.plum, D = '7 3';
  let b = '';
  // creel
  b += `<path d="M20,90 H90 M20,150 H90 M20,210 H90 M20,80 V250 M90,80 V250" stroke="${COL.lineStrong}" stroke-width="1.6" fill="none"/>`;
  for (const y of [86, 146, 206]) for (const x of [36, 70]) b += `<path d="M${x - 9},${y} L${x - 5},${y - 28} H${x + 5} L${x + 9},${y} Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1"/>`;
  b += txt(55, 268, 'creel', { anchor: 'middle', size: 9 });
  // positive feeder drum, turning
  const cx = 230, cy = 70, r = 18, a = t * Math.PI * 2 * 4;
  b += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.4"/>`;
  for (let k = 0; k < 6; k++) { const q = a + k * Math.PI / 3; b += `<path d="M${cx},${cy} L${f1(cx + r * Math.cos(q))},${f1(cy + r * Math.sin(q))}" stroke="${COL.dim}" stroke-width="1"/>`; }
  b += txt(cx - r - 6, cy + 4, 'positive feeder', { anchor: 'end', size: 9 });
  // the cylinder and dial, in a 3/4 view
  b += `<ellipse cx="230" cy="214" rx="74" ry="18" fill="none" stroke="${COL.lineStrong}" stroke-width="2"/><path d="M156,214 V270 M304,214 V270" stroke="${COL.lineStrong}" stroke-width="2"/><ellipse cx="230" cy="270" rx="74" ry="18" fill="none" stroke="${COL.lineStrong}" stroke-width="1" stroke-dasharray="3 3"/>`;
  for (let k = 0; k < 24; k++) { const q = k / 24 * Math.PI * 2 + t * Math.PI * 2; const x = 230 + 74 * Math.cos(q), y = 214 + 18 * Math.sin(q); if (Math.sin(q) > -0.2) b += `<path d="M${f1(x)},${f1(y)} v-9" stroke="${COL.ink2}" stroke-width="1.4"/>`; }
  b += `<ellipse cx="230" cy="188" rx="40" ry="9" fill="none" stroke="${COL.dim}" stroke-width="1.2"/>` + txt(186, 186, 'dial', { size: 9, anchor: 'end' }) + txt(312, 248, 'cylinder', { size: 9, anchor: 'end' });
  // feeder plate
  b += `<path d="M262,170 L284,196 L278,200 L256,174 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.1"/>`;
  // the yarn
  b += `<path d="M70,60 C120,20 180,40 ${cx - 6},${cy - r} M${cx + r},${cy + 2} C262,120 270,150 270,182 L281,206" stroke="${Y}" stroke-width="1.8" fill="none" stroke-dasharray="${D}"/>`;
  b += `<path d="M${cx - 6},${cy - r} A${r},${r} 0 1 1 ${cx + r},${cy + 2}" stroke="${Y}" stroke-width="1.8" fill="none" stroke-dasharray="${D}"/>`;
  return b;
}
const CIRC_STATIONS = [
  { name: 'Creel', at: [100, 118], zoom: [10, 50, 100, 220], text: 'A rack holding one cone per feeder. A large machine has dozens.' },
  { name: 'Guide tubes', at: [140, 40], zoom: [60, 10, 170, 90], text: 'Guide tubes and eyelets carry each yarn from the creel to its feeder.' },
  { name: 'Positive feeder', at: [262, 58], zoom: [190, 30, 110, 90], text: 'A driven drum winds a few turns of yarn and pays it out at a fixed speed, synced to the machine. Every revolution of the cylinder uses the same length of yarn, which keeps stitch length and pattern repeat even (Memminger-IRO MPF; US 3,709,444). It carries a stop-motion sensor too.' },
  { name: 'Feeder', at: [300, 176], zoom: [220, 150, 100, 80], text: 'A yarn-guide plate at a fixed station on the ring. The needles travel past it; it does not move.' },
  { name: 'Needles in the cylinder (and dial)', at: [140, 236], zoom: [140, 170, 180, 120], text: 'The needles stand in grooves round the cylinder (and, on a double-jersey machine, lie in a dial above it). More in section 06.' },
];
// the side tension at work, seen from the front: the carrier goes back and forth, the arm reels in slack
function sideTensionDraw(t) {
  const P = (t * 2) % 2, dir = P < 1 ? -1 : 1, f = P < 1 ? P : P - 1;
  const x = dir < 0 ? lerp(520, 80, ease(f)) : lerp(80, 520, ease(f));
  const v = dir * Math.sin(Math.PI * f);                           // carrier speed, signed (+ = toward the arm)
  const arm = -0.45 - 0.85 * clamp(v) + 0.25 * clamp(-v);         // toward the arm: slack -> the arm swings up to take it
  let b = `<rect x="60" y="96" width="480" height="20" fill="${COL.raised}" stroke="${COL.lineStrong}"/>` + txt(300, 132, 'needle bed (front view)', { anchor: 'middle', size: 9 });
  b += `<path d="M60,70 H540" stroke="${COL.lineStrong}" stroke-width="2"/>`;
  const ax = 572, ay = 64, ex = ax + 34 * Math.cos(Math.PI + arm), ey = ay + 34 * Math.sin(Math.PI + arm);
  b += `<path d="M${ax},${ay} V118" stroke="${COL.lineStrong}" stroke-width="2"/><path d="M${ax},${ay} L${f1(ex)},${f1(ey)}" stroke="${COL.ink2}" stroke-width="2.2"/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="3" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  b += `<path d="M${f1(x - 6)},62 h12 l-3,24 h-6 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  const sag = 4 + 10 * clamp(v);
  b += `<path d="M${ax},14 V${ay - 8} L${f1(ex)},${f1(ey)} Q${f1((ex + x) / 2)},${f1(Math.max(ey, 62) + sag)} ${f1(x)},64" stroke="${COL.plum}" stroke-width="1.8" fill="none" stroke-dasharray="7 3"/>`;
  b += txt(300, 152, v > 0.15 ? 'carrier coming back: the arm takes up the slack' : v < -0.15 ? 'carrier moving away: the arm pays yarn out' : 'reversal', { anchor: 'middle', size: 9.5, fill: COL.ink });
  b += txt(ax - 10, 30, 'side tension', { anchor: 'end', size: 9 });
  return b;
}

function mountYarnPaths(root) {
  const flatEl = root.querySelector('[data-km="path-flat"]');
  if (flatEl) {
    let api;
    const pl = makePlayer('pathFlat', flatEl, { duration: 12, render: t => api && api.render(t), still: 0 });
    api = mountPath(root, 'path-flat', { draw: flatPathDraw, stations: FLAT_STATIONS, vb: [0, 0, 620, 380], player: pl });
    bindPlay(flatEl.querySelector('[data-km-play]'), pl); pl.redraw();
  }
  const circEl = root.querySelector('[data-km="path-circ"]');
  if (circEl) {
    let api;
    const pl = makePlayer('pathCirc', circEl, { duration: 10, render: t => api && api.render(t), still: 0 });
    api = mountPath(root, 'path-circ', { draw: circPathDraw, stations: CIRC_STATIONS, vb: [0, 0, 330, 290], player: pl });
    bindPlay(circEl.querySelector('[data-km-play]'), pl); pl.redraw();
  }
  const sideEl = root.querySelector('[data-km="side-tension"]');
  if (sideEl) {
    const svg = sideEl.querySelector('svg'); svg.setAttribute('viewBox', '0 0 620 160');
    const pl = makePlayer('sideTension', sideEl, { duration: 6, render: t => { svg.innerHTML = sideTensionDraw(t); }, still: 0.38 });
    bindPlay(sideEl.querySelector('[data-km-play]'), pl);
  }
}

// ------------------------------------------------------------------------------------------------
export function mountKnittingMachines(root = document) {
  mountAnatomy(root);
  mountGauge(root);
  mountNeedleAnatomy(root);
  mountCompound(root);
  mountHoldTransfer(root);
  mountCarrier(root);
  mountYarnPaths(root);
  return registry;
}
// Sticky section index: mark the section being read and keep its link in view in the bar.
export function mountIndex(root = document) {
  const nav = root.querySelector('.km-index');
  if (!nav) return null;
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const secs = links.map(a => root.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
  const list = nav.querySelector('.km-index__list');
  let cur = null;
  const set = id => {
    if (id === cur) return;
    cur = id;
    links.forEach(a => {
      const on = a.getAttribute('href') === '#' + id;
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      if (on && list.scrollWidth > list.clientWidth) {
        const l = a.offsetLeft - list.offsetLeft, w = a.offsetWidth;
        if (l < list.scrollLeft || l + w > list.scrollLeft + list.clientWidth) list.scrollLeft = l - 24;
      }
    });
  };
  // The current section is the last one whose top is above a line a little under the bar
  // (a link jump lands a section's top just under the bar, scroll-padding-top).
  const pick = () => {
    // measured from where the bar's bottom is once it sticks, so the hero above it counts as no section
    const y = Math.min(nav.getBoundingClientRect().bottom, nav.offsetHeight) + Math.min(160, innerHeight * 0.25);
    let id = null;
    for (const s of secs) { if (s.getBoundingClientRect().top <= y) id = s.id; else break; }
    set(id);
  };
  let raf = 0;
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; pick(); }); }, { passive: true });
  addEventListener('resize', pick);
  pick();
  return { current: () => cur, pick };
}
export const _test = { cycleState, latchEnd, NEEDLE, REDUCE, esc, NS, ACTIONS };
