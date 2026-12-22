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
// a drawing laid out for the width it has, one unit a pixel, so its words keep their size on a phone: draw(W) gives { h, b, done }
export function fit(svg, draw) {
  if (!svg) return () => {}; let W = 0;
  const go = again => { const w = Math.round(svg.clientWidth); if (w < 60 || (w === W && !again)) return; W = w; const r = draw(w); svg.setAttribute('viewBox', `0 0 ${w} ${Math.round(r.h)}`); svg.innerHTML = r.b; r.done && r.done(); };
  go(); if (typeof ResizeObserver === 'function') new ResizeObserver(() => go()).observe(svg); return () => go(true);
}
// words centred on x, but never past the edges of a drawing W wide (font size z; a letter is 0.6 of it)
export const inside = (x, y, t, W, o = {}) => { const half = String(t).replace(/&[a-z#0-9]+;/gi, '-').length * (o.size || 10) * 0.3 + 4; return txt(Math.max(half, Math.min(W - half, x)), y, t, { anchor: 'middle', ...o }); };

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
  // the transfer spring: a thin leaf on the side of the stem that is turned to us, and behind it the shoulder that stops a loop
  if (o.spring !== false) { const [a, b] = NEEDLE.spring; s += `<path d="M0,${b + 3} V${NEEDLE.len}" stroke="${S}" stroke-width="${W * 1.7}" stroke-linecap="butt" fill="none"/><path d="M0,${a} C4.4,${a + 7} 4.4,${b - 7} 0,${b} C-4.4,${b - 7} -4.4,${a + 7} 0,${a} Z" fill="${COL.bg}" stroke="${S}" stroke-width="1.1"/>`; }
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
// one Play / Pause button for one or more players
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
  const WALES = 6, COURSES = 5; let G = null, sel = null;
  const layout = w => {
    const small = w < 480, left = 30, W = Math.min(64, (w - left - (small ? 6 : 104)) / WALES), C = W * 0.74, sw = W * 0.092, L = JERSEY_REST.loopPerCourse * C, x0 = left + W / 2, yBase = 34 + 4 * C + L / 2, low = yBase + L / 2, z = { size: 10.5 };
    const J = jersey({ x0, yBase, W, C, wales: WALES, courses: COURSES, sw, halo: sw * 0.4, prefix: 'kma' });
    G = { W, C, L, x0, yBase, low, right: x0 + (WALES - 0.5) * W + 4, sw };
    // callouts: one needle loop (its head) and one sinker loop (the arc joining two neighbours, at the bottom)
    const hx = x0 + 3 * W, sx = x0 + 1.5 * W, call = (x1, y1, x2, y2) => `<path d="M${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)}" stroke="${COL.dim}" stroke-width="0.8" fill="none"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="2.4" fill="${COL.petrol}"/>`;
    const b = `<defs>${J.defs}</defs>
    <g class="km-loops" fill="none" stroke-linecap="round" stroke-width="${f1(sw)}" style="--sw:${f1(sw)}">${J.loops.map(l => `<path class="km-loop" data-c="${l.c}" data-k="${l.k}" d="${l.d}" mask="url(#kma-m${l.c})"/>`).join('')}</g>
    <g class="km-hits" fill="none" stroke="transparent" stroke-width="16">${J.loops.map(l => `<path class="km-hit" data-c="${l.c}" data-k="${l.k}" d="${l.d}"/>`).join('')}</g>
    ${call(hx, 34 + sw / 2, hx + 14, 18)}${inside(hx + 20, 13, 'needle loop (head)', w, { ...z, fill: COL.ink })}
    ${call(sx, low - sw / 2, sx + 6, low + 34)}${inside(sx + 10, low + 46, 'sinker loop', w, { ...z, fill: COL.ink })}
    <g class="km-counts">${Array.from({ length: WALES }, (_, k) => `<g data-wn="${k}">${txt(x0 + k * W, low + 17, String(k + 1), { anchor: 'middle', ...z })}</g>`).join('')}${Array.from({ length: COURSES }, (_, c) => `<g data-cn="${c}">${txt(8, yBase - c * C + 3.5, String(COURSES - c), { anchor: 'middle', ...z })}</g>`).join('')}</g>
    <g class="km-bracket" data-bracket="course"></g><g class="km-bracket" data-bracket="wale"></g>
    ${txt(0, 13, 'WALE &uarr;', { ...z, ls: '0.1em' })}
    ${small ? txt(w - 2, low + 46, 'COURSE &rarr;', { ...z, anchor: 'end', ls: '0.1em' }) : txt(G.right + 14, yBase - 2 * C + 4, 'COURSE &rarr;', { ...z, ls: '0.1em' })}
    ${txt(Math.min(w / 2, x0 + 2.5 * W), low + 70, 'technical face &middot; the V&rsquo;s', { anchor: 'middle', ...z })}`;
    return { h: low + 78, b, done: () => paint() };
  };
  // the technical back: the same loops with their depth inverted (heads and sinkers in front)
  if (backSvg) {
    const B = jersey({ x0: 30, yBase: 150, W: 34, C: 26, wales: 4, courses: 4, sw: 3.6, halo: 1.5, back: true, prefix: 'kmb' });
    backSvg.setAttribute('viewBox', '0 0 196 196');
    backSvg.innerHTML = `<defs>${B.defs}</defs><g fill="none" stroke-linecap="round" stroke-width="3.6" stroke="${COL.ink2}">${B.loops.map(l => `<path d="${l.d}" mask="url(#kmb-m${l.c})"/>`).join('')}</g>` + txt(98, 190, 'technical back &middot; bumps', { anchor: 'middle', size: 10 });
  }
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
    const cy = G.yBase - sel.c * G.C, cx = G.x0 + sel.k * G.W;
    bc.innerHTML = `<path d="M${f1(G.right)},${f1(cy - G.L / 2)} h5 V${f1(cy + G.L / 2)} h-5" fill="none" stroke="${COL.petrol}" stroke-width="1.4" stroke-dasharray="2 2.5"/>`;
    // (the wale's mark sits under its number, clear of the head callout at the top)
    bw.innerHTML = `<path class="km-wale-mark" d="M${f1(cx - 9)},${f1(G.low + 23)} H${f1(cx + 9)}" fill="none" stroke-width="1.6" stroke-dasharray="4 2"/>`;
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
  fit(svg, layout);
  registry.anatomy = { pick: (c, k) => pick(c, k), get selected() { return sel; } };
}

// gauge: three one-inch strips of needles
function mountGauge(root) {
  fit(root.querySelector('[data-km="gauge"] svg'), W => {
    const inch = W < 400 ? 140 : 200, x0 = 6, z = { size: 10.5 }; let b = '';
    [[5, 'E5, coarse: 5 needles'], [12, 'E12: 12 needles'], [18, 'E18, fine: 18 needles']].forEach(([n, label], i) => {
      const y = 34 + i * 44, p = inch / n; b += `<path d="M${x0},${y} H${x0 + inch}" stroke="${COL.lineStrong}"/>`;
      for (let k = 0; k < n; k++) b += `<path d="M${f1(x0 + p * (k + 0.5))},${y} v-15 q0,-3 2.6,-3 t2,2.6" fill="none" stroke="${COL.ink2}" stroke-width="${f1(Math.max(1.1, 13 / n))}"/>`;
      b += txt(x0 + inch + 14, y - 4, label, { ...z, fill: COL.ink });
    });
    return { h: 172, b: b + `<path d="M${x0},142 v6 H${x0 + inch} v-6" fill="none" stroke="${COL.dim}" stroke-width="0.8"/>` + txt(x0, 164, '1 inch (25.4 mm) of needle bed', z) };
  });
}

// ------------------------------------------------------------------------------------------------
// §2a · DIAGRAM B — the latch needle, labelled, and the trick it slides in
// ------------------------------------------------------------------------------------------------
function mountNeedleAnatomy(root) {
  const svg = root.querySelector('[data-km="needle-b"] svg'); if (!svg) return;
  // the needle lies on its side as it does in a bed: hook to the right, and the hook, the latch and the butt on its upper side
  fit(svg, W => {
    const small = W < 560, S = Math.min(3.4, (W - 24) / (NEEDLE.len + 4)), ox = (W + NEEDLE.len * S) / 2, up = 17 * S, oy = 62 + up, z = small ? 10.5 : 12, e = latchEnd(1), R = (x, y) => [ox - y * S, oy - x * S];
    let b = `<g transform="matrix(0,${f1(-S)},${f1(-S)},0,${f1(ox)},${oy})">${needleMarkup({ latch: 1, stroke: COL.ink })}</g>`;
    // (a label stands above or below its part, on a line of its own)
    const lab = ([x, y], line, text, dx = 0) => { const Y = line > 0 ? oy + 5 * S + 8 + line * 18 : oy - up + line * 19, X = x + dx; b += `<path d="M${f1(x)},${f1(y)} L${f1(X)},${Y + (line > 0 ? -11 : 5)}" stroke="${COL.dim}" stroke-width="0.8"/><circle cx="${f1(x)}" cy="${f1(y)}" r="2.2" fill="${COL.petrol}"/>` + inside(X, Y, text, W, { size: z, fill: COL.ink }); };
    lab(R(11, 6), 0, 'hook'); lab(R(NEEDLE.pivot.x, NEEDLE.pivot.y), -1, 'rivet'); lab(R((NEEDLE.pivot.x + e.x) / 2, (NEEDLE.pivot.y + e.y) / 2), 0, 'latch'); lab(R(e.x, e.y), -2, 'spoon');
    lab(R(11, (NEEDLE.butt[0] + NEEDLE.butt[1]) / 2), 0, 'butt: the cam pushes here', 10);
    lab(R(0, (NEEDLE.spring[0] + NEEDLE.spring[1]) / 2), 1, 'transfer spring'); lab(R(0, NEEDLE.spring[1] + 4), 2, 'shoulder', -10); lab(R(0, 40), 1, 'stem', 10);
    return { h: oy + 5 * S + 54, b };
  });
  // the trick: the needle bed in section, grooves with needles in them
  fit(root.querySelector('[data-km="trick"] svg'), W => {
    const w = Math.min(W, 340) - 4, p = (w - 20) / 7, z = { size: 10.5, fill: COL.ink }; let b = `<path d="M2,30 H${f1(w)} V104 H2 Z" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    // (the needle's stem lies on the floor of its groove and slides along it, toward you and away)
    for (let k = 0; k < 7; k++) { const x = 12 + p * (k + 0.5); b += `<path d="M${f1(x - 6)},30 V76 H${f1(x + 6)} V30" fill="${COL.bg}" stroke="${COL.lineStrong}"/><rect x="${f1(x - 3.4)}" y="52" width="6.8" height="23" rx="1" fill="${COL.ink2}"/>`; }
    const at = k => 12 + p * (k + 0.5), lab = (x, y, X, Y, t) => `<circle cx="${f1(x)}" cy="${y}" r="2.4" fill="${COL.petrol}"/><path d="M${f1(x)},${y} L${f1(X)},${Y > y ? Y - 11 : Y + 5}" stroke="${COL.dim}" stroke-width="0.8"/>` + inside(X, Y, t, W, z);
    return { h: 134, b: b + lab(at(1), 41, at(1), 14, 'trick, the groove') + lab(at(5), 63, at(5), 126, 'needle, end-on') + txt(2, 126, 'needle bed, cut across', { size: 10.5 }) };
  });
}

// a loop seen side-on around a vertical axis: a ring; legs join it to the ring below
export const ring = (x, y, rx, color, o = {}) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${rx}" ry="${f1(rx * 0.32)}" fill="none" stroke="${color}" stroke-width="${o.w || 2.4}"${dashAttr(o.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;

// ------------------------------------------------------------------------------------------------
// a loop, small, on a needle
// ------------------------------------------------------------------------------------------------
export function miniLoop(cx, cy, w, h, color, o = {}) {
  // one jersey loop (the Textile 101 curve, one stitch) as a small mark
  const pts = []; for (let i = 0; i <= 24; i++) pts.push(loopPoint(i / 24, cx, cy, w, h));
  return `<path d="${toPath(pts)}" fill="none" stroke="${color}" stroke-width="${o.w || 1.8}" stroke-linecap="round"${dashAttr(o.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
}

// ------------------------------------------------------------------------------------------------
// §5 · DIAGRAMS D and D2 — the yarn path, station by station. A station button (or its number in
// the drawing) zooms the drawing to it and opens its card.
// ------------------------------------------------------------------------------------------------
// plan(W): { vb, draw(t), at: [each station's mark], zoom: [the piece of the drawing each station shows] }, for a drawing W px wide
function mountPath(root, key, { plan, stations, player }) {
  const el = root.querySelector(`[data-km="${key}"]`); if (!el) return;
  const svg = el.querySelector('svg.km-path__svg'), card = el.querySelector('[data-km-card]'), list = el.querySelector('[data-km-stations]');
  let now = plan(svg.clientWidth || 640), W = svg.clientWidth, cur = now.vb.slice(), target = cur.slice(), raf = 0, sel = -1;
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
    if (i < 0) { go(now.vb); card.innerHTML = el.dataset.intro || ''; }
    else { const st = stations[i]; go(now.zoom[i]); card.innerHTML = `<p class="km-card__h"><span class="n">${i + 1}</span>${st.name}</p><p>${cite(st.text)}</p>`; }
    if (player) player.redraw();
  };
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); });
  svg.addEventListener('click', e => { const g = e.target.closest('[data-st]'); if (g) choose(+g.dataset.st); });
  setVB(cur);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const w = svg.clientWidth; if (!w || Math.abs(w - W) < 2) return; W = w; now = plan(w); cancelAnimationFrame(raf); cur = (sel < 0 ? now.vb : now.zoom[sel]).slice(); setVB(cur); if (player) player.redraw(); }).observe(svg);
  const render = t => { svg.innerHTML = now.draw(t) + stations.map((st, i) => `<g data-st="${i}" class="km-st${i === sel ? ' is-on' : ''}" style="cursor:pointer"><circle cx="${f1(now.at[i][0])}" cy="${f1(now.at[i][1])}" r="9" fill="${i === sel ? COL.ink : COL.bg}" stroke="${COL.ink2}" stroke-width="1.4"/>${txt(now.at[i][0], now.at[i][1] + 3.5, String(i + 1), { anchor: 'middle', size: 10, fill: i === sel ? COL.bg : COL.ink, weight: 500 })}</g>`).join(''); };
  card.innerHTML = el.dataset.intro || '';
  return { render, el, svg, choose };
}

// a yarn led through points, round each corner
const through = (pts, r = 5) => pts.map((p, i) => { if (!i) return `M${f1(p[0])},${f1(p[1])}`; const q = pts[i + 1]; if (!q) return `L${f1(p[0])},${f1(p[1])}`; const o = pts[i - 1], cut = e => { const l = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1, k = Math.min(r, l / 2) / l; return `${f1(p[0] + (e[0] - p[0]) * k)},${f1(p[1] + (e[1] - p[1]) * k)}`; }; return `L${cut(o)} Q${f1(p[0])},${f1(p[1])} ${cut(q)}`; }).join(' ');
const YARN = '#5ff0dc';                        // yarn on its way to the needles, as in the animations
// The flat machine from the front, where the operator stands: the cones on top, at the back; the yarn over the top tension unit,
// down to the arm at the end of the bed, along to the carrier, into the hooks. The carrier knits to and fro, going a little past
// the fabric's edge before it turns.
function flatPlan(W) {
  const small = W < 520, H = small ? 420 : 430, b0 = small ? 78 : 112, b1 = W - (small ? 14 : 24), over = small ? 20 : 30, f0 = b0 + over, f1x = b1 - over;
  const top = 34, shelf = 126, rail = 206, bed = 262, n = Math.round((b1 - b0) / 12), cones = [0.62, 0.77, 0.92].map(k => k * W), unit = small ? 92 : 170, disc = unit + (small ? 58 : 84), knot = unit + (small ? 30 : 46), px = small ? 30 : 46, py = 296, arm = 74;
  // what the yarn has to give, all along one round (there and back, twice): the way from the arm to the carrier, and what the needles
  // take, three widths of yarn for one of fabric. Where it needs less than before, the arm has taken the rest
  const N = 480, P = []; { let store = 0, used = 0, before = null; for (let r = 0; r < 2; r++) for (let i = 0; i <= N; i++) { const u = (i / N) * 2, d = u < 1 ? 1 : -1, x = d > 0 ? lerp(b0, b1, ease(u)) : lerp(b1, b0, ease(u - 1)), knits = x > f0 && x < f1x, dx = before == null ? 0 : x - before; before = x; const need = dx + (knits ? 3 * Math.abs(dx) : 0); store -= need; if (store < 0) { used -= store; store = 0; } P[i] = { x, d, knits, store, used }; } }
  const at = t => { const u = ((t * 2) % 1) * N, i = Math.min(N - 1, Math.floor(u)), f = u - i, a = P[i], b = P[i + 1]; return { x: lerp(a.x, b.x, f), d: a.d, knits: a.knits, store: lerp(a.store, b.store, f), used: lerp(a.used, b.used, f) }; };
  const back = (b, o, c, fill = 'none') => `<path d="${b}" fill="${fill}" stroke="${c}" stroke-width="${o}"/>`, label = (x, y, t, a = 'middle', fill) => txt(x, y, t, { anchor: a, size: small ? 9.5 : 10.5, ...(fill && { fill }) });
  const still = (() => {
    let s = back(`M${f1(cones[0] - 26)},${shelf} H${W - 8} M${f1(cones[0] - 14)},${shelf} V${bed} M${W - 20},${shelf} V${bed}`, 1.6, COL.lineStrong) + back(`M${unit - 26},${top - 8} H${W - 8} M${unit - 26},${top - 8} V${bed}`, 1.6, COL.lineStrong);
    cones.forEach((x, i) => { s += back(`M${f1(x - 12)},${shelf - 1} L${f1(x - 5)},${shelf - 46} H${f1(x + 5)} L${f1(x + 12)},${shelf - 1} Z`, 1.2, COL.ink2, i ? COL.raised : '#14403d'); });
    for (const x of [cones[0], (cones[0] + disc) / 2]) s += `<circle cx="${f1(x)}" cy="${top}" r="4" fill="${COL.bg}" stroke="${COL.ink2}" stroke-width="1.6"/>`;
    s += back(`M${disc - 4},${top - 9} V${top + 9} M${disc + 4},${top - 9} V${top + 9}`, 2.4, COL.ink2) + back(`M${knot - 6},${top - 8} h12 M${knot - 6},${top + 8} h12 M${knot},${top - 8} v6 M${knot},${top + 8} v-6`, 1.6, COL.ink2);
    s += back(`M${px},${py} V${py + 40}`, 2, COL.lineStrong) + back(`M${b0 - 8},${rail} H${b1 + 8}`, 3, COL.lineStrong);
    s += `<rect x="${b0 - 8}" y="${bed}" width="${b1 - b0 + 16}" height="50" fill="${COL.raised}" stroke="${COL.lineStrong}"/><rect x="${f0}" y="${bed + 50}" width="${f1x - f0}" height="40" fill="#1c6464"/><rect x="${b0}" y="${bed + 90}" width="${b1 - b0}" height="12" rx="6" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.4"/>`;
    s += label((cones[0] + W - 34) / 2, shelf + 16, 'cones on a stand') + label((cones[0] + cones[2]) / 2 + 8, top - 16, 'yarn guides') + label(knot, top - 16, 'top tension unit') + label(small ? 4 : px, py + 56, 'side tension', small ? 'start' : 'middle') + label(W - 30, rail - 20, 'carrier rail', 'end') + label((b0 + b1) / 2, bed + 40, small ? 'front bed' : 'front bed; the back bed stands behind it') + label((b0 + b1) / 2, bed + 74, 'fabric', 'middle', COL.ink) + label((b0 + b1) / 2, bed + 118, 'take-down rollers');
    return s;
  })();
  const draw = t => {
    const m = at(t), k = clamp(m.store / (over * 0.9)), a = lerp(-1.02, -1.86, k), tip = [px + arm * Math.cos(a), py + arm * Math.sin(a)], spring = 0.12 * Math.sin(m.used * 0.05), ta = [unit + 6, top + 30], te = [ta[0] - 34 * Math.cos(0.5 + spring), ta[1] - 34 * Math.sin(0.5 + spring)]; let s = still;
    for (let i = 0; i < n; i++) { const x = b0 + (i + 0.5) * (b1 - b0) / n, q = (m.x - x) * m.d, up = m.knits || Math.abs(q) < 60 ? 13 * clamp(1.5 - Math.abs(q + 14) / 26) : 0, inside = x > f0 && x < f1x; s += `<path d="M${f1(x)},${bed + 14} V${f1(bed - 2 - (inside ? up : 0))} q0,-4 3,-4 t3,3" fill="none" stroke="${COL.ink2}" stroke-width="1.3"/>`; }
    s += back(`M${ta[0]},${ta[1]} L${f1(te[0])},${f1(te[1])} M${px},${py} L${f1(tip[0])},${f1(tip[1])}`, 2.2, COL.ink2) + [te, tip].map(q => `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="3.4" fill="${COL.bg}" stroke="${COL.ink2}" stroke-width="1.4"/>`).join('');
    s += `<path d="M${f1(m.x - 8)},${rail - 7} h16 v12 h-5 l-1.4,30 h-3.2 l-1.4,-30 h-5 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.3"/>`;
    // (the slack hangs a little before the arm has it)
    s += `<path d="${through([[cones[0], shelf - 48], [cones[0], top], [te[0], top], te, tip, [m.x, rail], [m.x, rail + 36]])}" fill="none" stroke="${YARN}" stroke-width="1.8" stroke-dasharray="9 3" stroke-dashoffset="${f1(-(m.used % 12))}"/>`;
    s += `<path d="M${f1(clamp(m.x, f0, f1x))},${bed - 4} L${f1(m.x)},${rail + 36}" fill="none" stroke="${YARN}" stroke-width="1.8"/>`;
    return s + txt(W / 2, H - 8, m.knits ? (m.d > 0 ? 'Away from the arm: yarn comes off the cone' : 'Back towards the arm: less yarn is needed') : 'The turn: the arm takes up the slack', { anchor: 'middle', size: small ? 10 : 11, fill: COL.ink });
  };
  const z = (x, y, k) => [x - W / k / 2, y - H / k / 2, W / k, H / k];
  return { vb: [0, 0, W, H], draw, at: [[cones[0] - 26, shelf - 26], [(cones[0] + disc) / 2, top + 24], [knot, top + 28], [px + (small ? 30 : 44), py + 6], [(f0 + f1x) / 2, rail - 22], [b1 - 8, bed + 34], [f0 - 14, bed + 70]], zoom: [z(cones[0] + 14, shelf - 30, 2.4), z((cones[0] + disc) / 2, top + 30, 2.2), z(knot, top + 30, 2.4), z(px + 40, py - 40, 2.2), z((b0 + b1) / 2, rail + 20, 1.5), z((b0 + b1) / 2, bed, 1.5), z((b0 + b1) / 2, bed + 60, 1.5)] };
}
const FLAT_STATIONS = [
  { name: 'Cone on the stand', text: 'Cones sit on a stand at the back or the top of the machine, and the yarn pays off over the end of the cone (US 5,544,503). The cone should stand so the yarn unwinds without tangling (Kniterate manual).' },
  { name: 'Yarn guides', text: 'Ceramic or wire eyelets set the yarn&rsquo;s path and the angle it arrives at each device (US 5,544,503).' },
  { name: 'Top tension unit', text: 'In order: <b>brake discs</b>, two spring-loaded plates the yarn runs between, whose friction adds steady tension (US 4,535,609; Kniterate); a <b>knot catcher</b>, a narrow slot or sensor that stops the machine when a knot or slub comes through, before it jams in a hook (Kniterate manual); and the <b>take-up arm</b>, a spring-loaded lever with an eyelet that absorbs small slack. If the yarn breaks or runs out, tension is lost, the arm swings, and a sensor on it stops the machine (US 5,544,503; Kniterate).' },
  { name: 'Side tension', text: 'A second spring arm at the end of the needle bed (US 5,544,503; Kniterate). This is the one that matters for flat knitting: every time the carriage reverses, the carrier turns round and suddenly needs <em>less</em> yarn. The side tension pulls the extra back so it cannot loop up into the needles. Press Play: the arm swings back at every turn.' },
  { name: 'Carrier rail &rarr; carrier', text: 'The yarn runs through the carrier, riding on its rail above the gap between the beds, and out of the carrier tip just above the hooks (section 06).' },
  { name: 'Needle hook', text: 'The carrier lays the yarn into each hook that has just risen to clear (section 02).' },
  { name: 'Fabric, sinkers, take-down', text: 'The fabric hangs down between the beds. Sinkers hold it at the knock-over line and the take-down rollers pull it down and away from the hooks (Kniterate).' },
];
// The circular machine: a creel of cones, the yarn over the top to a driven drum, down to a feeder that stands still, into the hooks
// of a cylinder that turns; the fabric comes out below as a tube.
function circPlan(W) {
  const H = 340, cx = W * 0.67, rx = Math.min(100, W * 0.27), ry = 17, cy = 218, cr = 14, cw = Math.max(72, W * 0.23), dx = cx + 6, dy = 62, fx = cx + rx * 0.5, fy = cy + ry * 0.87, n = 24, laps = Math.round(3 * Math.PI * rx / 12);
  const back = (b, o, c, fill = 'none') => `<path d="${b}" fill="${fill}" stroke="${c}" stroke-width="${o}"/>`, label = (x, y, t, a = 'middle', fill) => txt(x, y, t, { anchor: a, size: 9.5, ...(fill && { fill }) }), c1 = cr + cw * 0.74;
  const still = (() => {
    let s = back(`M${cr},96 H${f1(cr + cw)} M${cr},162 H${f1(cr + cw)} M${cr},228 H${f1(cr + cw)} M${cr},84 V256 M${f1(cr + cw)},84 V256`, 1.6, COL.lineStrong);
    for (const y of [95, 161, 227]) for (const x of [cr + cw * 0.26, c1]) s += back(`M${f1(x - 10)},${y} L${f1(x - 4)},${y - 34} H${f1(x + 4)} L${f1(x + 10)},${y} Z`, 1.2, COL.ink2, y === 95 && x === c1 ? '#14403d' : COL.raised);
    s += label(cr + cw / 2, 274, 'creel');
    for (const x of [c1, (c1 + dx) / 2]) s += `<circle cx="${f1(x)}" cy="26" r="4" fill="${COL.bg}" stroke="${COL.ink2}" stroke-width="1.6"/>`;
    s += label((c1 + dx) / 2, 14, 'guide tube') + label(dx + 24, dy + 6, 'positive', 'start') + label(dx + 24, dy + 18, 'feeder', 'start');
    // the tube of fabric below the cylinder, and the cylinder's far edge
    s += `<path d="M${f1(cx - rx + 9)},${cy + 40} V${H - 34} A${f1(rx - 9)},${ry - 2} 0 0 0 ${f1(cx + rx - 9)},${H - 34} V${cy + 40} Z" fill="#1c6464"/>`;
    s += `<path d="M${f1(cx - rx)},${cy} V${cy + 48} A${f1(rx)},${ry} 0 0 0 ${f1(cx + rx)},${cy + 48} V${cy} A${f1(rx)},${ry} 0 0 1 ${f1(cx - rx)},${cy} Z" fill="${COL.raised}" stroke="${COL.lineStrong}" stroke-width="1.6"/>`;
    s += label(cx, cy + 46, 'cylinder') + label(cx, H - 32, 'tube of fabric', 'middle', COL.ink);
    return s;
  })();
  const ring = (t, front) => { let s = ''; for (let k = 0; k < n; k++) { const q = (k + 0.5) / n * Math.PI * 2 - t * Math.PI, y = Math.sin(q); if ((y > 0) !== front) continue; const a = ((q - Math.PI / 3) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI, up = 9 * clamp(1.5 - Math.abs(a - 0.16) / 0.34), x = cx + rx * Math.cos(q), y0 = cy + ry * y; s += `<path d="M${f1(x)},${f1(y0 + 10)} V${f1(y0 - 9 - up)} q0,-4 ${x < cx ? 3 : -3},-4 t${x < cx ? 3 : -3},3" fill="none" stroke="${front ? COL.ink2 : COL.dim}" stroke-width="1.3"${front ? '' : ' opacity="0.6"'}/>`; } return s; };
  const draw = t => {
    let s = still + ring(t, false);
    s += `<ellipse cx="${f1(cx)}" cy="${cy - 26}" rx="${f1(rx * 0.56)}" ry="9" fill="${COL.bg}" stroke="${COL.ink2}" stroke-width="1.2"/>` + label(cx, cy - 22, 'dial') + ring(t, true);
    // the drum: a wheel on top, driven by the machine's belt, and the yarn wound round below it
    s += `<rect x="${f1(dx - 13)}" y="${dy}" width="26" height="30" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/><ellipse cx="${f1(dx)}" cy="${dy - 2}" rx="18" ry="6" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.4"/>`;
    for (let k = 0; k < 6; k++) { const q = k * Math.PI / 3 + t * Math.PI * 10; s += `<path d="M${f1(dx)},${dy - 2} L${f1(dx + 18 * Math.cos(q))},${f1(dy - 2 + 6 * Math.sin(q))}" stroke="${COL.dim}" stroke-width="1"/>`; }
    const yarn = d => `<path d="${d}" fill="none" stroke="${YARN}" stroke-width="1.8" stroke-dasharray="9 3" stroke-dashoffset="${f1(-((t * laps * 12) % 12))}"/>`;
    s += yarn(through([[c1, 60], [c1, 26], [dx - 26, 26], [dx - 26, dy + 8], [dx - 13, dy + 8]]));
    for (let k = 0; k < 4; k++) s += `<path d="M${f1(dx - 13)},${dy + 8 + k * 5} q13,4 26,1" fill="none" stroke="${YARN}" stroke-width="1.6"/>`;
    s += yarn(`M${f1(dx + 13)},${dy + 24} C${f1(dx + 22)},${dy + 60} ${f1(fx + 22)},${f1(fy - 76)} ${f1(fx + 12)},${f1(fy - 40)} L${f1(fx)},${f1(fy - 18)}`);
    s += `<path d="M${f1(fx + 17)},${f1(fy - 50)} l9,5 l-15,28 l-9,-5 Z" fill="${COL.raised}" fill-opacity="0.55" stroke="${COL.ink2}" stroke-width="1.2"/>`;
    return s;
  };
  const z = (x, y, k) => [x - W / k / 2, y - H / k / 2, W / k, H / k];
  return { vb: [0, 0, W, H], draw, at: [[cr + cw + 14, 140], [(c1 + dx) / 2, 48], [dx - 40, dy + 26], [W - 14, fy - 54], [cx - rx - 14, cy + 20]], zoom: [z(cr + cw * 0.6, 120, 1.6), z((c1 + dx) / 2, 74, 1.7), z(dx, dy + 24, 1.9), z(fx, fy - 20, 1.9), z(cx, cy + 26, 1.4)] };
}
const CIRC_STATIONS = [
  { name: 'Creel', text: 'A rack holding one cone per feeder. A large machine has dozens.' },
  { name: 'Guide tubes', text: 'Tubes and eyelets carry each yarn from the creel to its feeder.' },
  { name: 'Positive feeder', text: 'A driven drum winds a few turns of yarn and pays it out at a fixed speed, synced to the machine. Every revolution of the cylinder uses the same length of yarn, which keeps stitch length and pattern repeat even (Memminger-IRO MPF; US 3,709,444). It carries a stop-motion sensor too.' },
  { name: 'Feeder', text: 'A yarn-guide plate at a fixed station on the ring. The needles travel past it; it does not move.' },
  { name: 'Needles in the cylinder (and dial)', text: 'The needles stand in grooves round the cylinder (and, on a double-jersey machine, lie in a dial above it). More in section 08.' },
];

function mountYarnPaths(root) {
  const flatEl = root.querySelector('[data-km="path-flat"]');
  if (flatEl) {
    let api;
    const pl = makePlayer('pathFlat', flatEl, { duration: 12, render: t => api && api.render(t), still: 0 });
    api = mountPath(root, 'path-flat', { plan: flatPlan, stations: FLAT_STATIONS, player: pl });
    bindPlay(flatEl.querySelector('[data-km-play]'), pl); pl.redraw();
  }
  const circEl = root.querySelector('[data-km="path-circ"]');
  if (circEl) {
    let api;
    const pl = makePlayer('pathCirc', circEl, { duration: 10, render: t => api && api.render(t), still: 0 });
    api = mountPath(root, 'path-circ', { plan: circPlan, stations: CIRC_STATIONS, player: pl });
    bindPlay(circEl.querySelector('[data-km-play]'), pl); pl.redraw();
  }
}

// ------------------------------------------------------------------------------------------------
export function mountKnittingMachines(root = document) {
  mountAnatomy(root);
  mountGauge(root);
  mountNeedleAnatomy(root);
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
export const _test = { latchEnd, NEEDLE, REDUCE, esc, NS };
