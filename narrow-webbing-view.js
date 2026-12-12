// narrow-webbing-view.js — the viewing tools every drawing on Field Notes No. 11 (/narrow-webbing.html)
// shares: SLOW IT DOWN, ZOOM IN, NAME WHAT YOU ARE LOOKING AT. Nothing here draws a yarn; it wraps the
// drawings the page already makes.
//  · speed and step: next to every Play button, ¼× ½× 1× (the player's own duration, scaled) and a step
//    back / forward of one twelfth of a second of the animation at full speed. A step pauses, so a frame
//    can be held and read. On Animation 1 and Animation 4 the 3D views follow, since they draw the
//    same state.
//  · zoom: every 2D drawing can be zoomed and moved. Buttons (Zoom in, Zoom out, Fit) on each figure;
//    on the drawing itself, double-click (or double-tap) zooms in where you point, pinch zooms, and a
//    drag moves the zoomed drawing. The zoom is a crop of the drawing's own viewBox, kept on top of
//    whatever viewBox the drawing sets for itself (Diagram B's stations, the edge views), so both work.
//  · names: pointing at a yarn or a part in any drawing names it in a small tip (on a phone, a tap).
//    The name comes from the drawing's own data (warp end, pick, chain link, needle ...) or, failing
//    that, from the key colour, which the page never uses for anything else.
import { clamp, registry } from './knitting-machines.js';

const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const RATES = [[0.25, '¼×'], [0.5, '½×'], [1, '1×']];

// ------------------------------------------------------------------------------------------------
// SPEED AND STEP
// ------------------------------------------------------------------------------------------------
export function mountPlayback(root, figs) {
  for (const [name, sel] of Object.entries(figs)) {
    const el = $(root, sel), p = registry[name]; if (!el || !p) continue;
    const play = $(el, '[data-nw-play]'); if (!play) continue;
    p.baseDuration ??= p.duration;
    const wrap = document.createElement('span'); wrap.className = 'nw-speed';
    wrap.innerHTML = `<span class="km-seg" role="group" aria-label="Speed">${RATES.map(([r, t]) => `<button type="button" class="km-btn" data-nw-speed="${r}" aria-pressed="${r === 1}" aria-label="Speed ${t}">${t}</button>`).join('')}</span>`
      + `<button type="button" class="km-btn" data-nw-step="-1" aria-label="Step back">&#9664;&#xFE0E; step</button><button type="button" class="km-btn" data-nw-step="1" aria-label="Step forward">step &#9654;&#xFE0E;</button>`;
    play.after(wrap);
    // the 3D view's own Pause / Play, right on its bar, so it can be paused without scrolling down to the
    // drawings' controls: it mirrors the figure's Play button, which stays the one owner of playback
    const bar = $(el, '.nw3d__bar');
    if (bar && !$(bar, '[data-nw-play3d]')) {
      const b3 = document.createElement('button');
      b3.type = 'button'; b3.className = 'km-btn nw3d__play'; b3.setAttribute('data-nw-play3d', '');
      const sync = () => { b3.textContent = play.textContent; b3.setAttribute('aria-pressed', play.getAttribute('aria-pressed') || 'false'); };
      b3.addEventListener('click', () => play.click());
      new MutationObserver(sync).observe(play, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      sync(); bar.prepend(b3);
    }
    const rateBtns = $$(wrap, '[data-nw-speed]');
    wrap.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.nwSpeed) {
        const r = +b.dataset.nwSpeed; p.rate = r; p.duration = p.baseDuration / r;
        rateBtns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      } else if (b.dataset.nwStep) {
        p.userPaused = true; if (p.playing) p.pause();
        const dt = 1 / (12 * p.baseDuration);
        let t = p.t + (+b.dataset.nwStep) * dt;
        if (t < 0) t += 1; if (t > 1) t -= 1;
        p.seek(t);
        const scrub = $(el, '[data-nw-scrub]'); if (scrub) scrub.value = String(Math.round(p.t * 1000));
      }
    });
  }
}

// ------------------------------------------------------------------------------------------------
// ZOOM AND PAN — on each drawing's own viewBox
// ------------------------------------------------------------------------------------------------
const MAX_K = 10;
function zoomable(svg) {
  if (svg.__nwZoom) return svg.__nwZoom;
  const set = Element.prototype.setAttribute.bind(svg);
  const z = { k: 1, cx: 0.5, cy: 0.5, base: null, raw: svg.getAttribute('viewBox') };
  const parse = v => { const a = (v || '').trim().split(/[\s,]+/).map(Number); return a.length === 4 && a.every(Number.isFinite) && a[2] > 0 && a[3] > 0 ? a : null; };
  z.base = parse(z.raw);
  z.apply = () => {
    if (!z.base) return;
    if (z.k <= 1.0001) { z.k = 1; set('viewBox', z.raw); svg.classList.remove('nw-zoomed'); svg.style.touchAction = ''; return; }
    const [x, y, w, h] = z.base, w2 = w / z.k, h2 = h / z.k;
    z.cx = clamp(z.cx, w2 / w / 2, 1 - w2 / w / 2); z.cy = clamp(z.cy, h2 / h / 2, 1 - h2 / h / 2);
    set('viewBox', `${(x + z.cx * w - w2 / 2).toFixed(2)} ${(y + z.cy * h - h2 / 2).toFixed(2)} ${w2.toFixed(2)} ${h2.toFixed(2)}`);
    svg.classList.add('nw-zoomed'); svg.style.touchAction = 'none';
  };
  // the drawing may set its own viewBox at any time; that becomes the base the zoom crops
  svg.setAttribute = (n, v) => { if (n === 'viewBox') { z.raw = v; z.base = parse(v); z.apply(); } else set(n, v); };
  // a screen point -> a fraction of the base viewBox
  z.frac = (cx, cy) => {
    const [, , w, h] = z.base;
    // through the screen CTM, so preserveAspectRatio and the current crop are both honoured
    const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
    const m = svg.getScreenCTM(); if (!m) return [0.5, 0.5];
    const q = pt.matrixTransform(m.inverse());
    return [clamp((q.x - z.base[0]) / w), clamp((q.y - z.base[1]) / h)];
  };
  z.zoomAt = (f, fx = 0.5, fy = 0.5) => {
    if (!z.base) return;
    const k0 = z.k, k1 = clamp(k0 * f, 1, MAX_K); if (k1 === k0) return;
    // keep the pointed-at point under the pointer: (px, py) is where it sits in the box on screen
    const px = (fx - (z.cx - 0.5 / k0)) * k0, py = (fy - (z.cy - 0.5 / k0)) * k0;
    z.k = k1; z.cx = fx - (px - 0.5) / k1; z.cy = fy - (py - 0.5) / k1;
    z.apply();
  };
  z.reset = () => { z.k = 1; z.cx = z.cy = 0.5; z.apply(); };
  // gestures
  const pts = new Map(); let pan = null, pinch = null, dragged = false;
  svg.addEventListener('wheel', e => {
    if (!e.ctrlKey || !z.base) return;            // a trackpad pinch arrives as ctrl + wheel; a plain wheel scrolls the page
    e.preventDefault(); const [fx, fy] = z.frac(e.clientX, e.clientY);
    z.zoomAt(Math.exp(-e.deltaY * 0.01), fx, fy);
  }, { passive: false });
  svg.addEventListener('dblclick', e => { if (!z.base) return; e.preventDefault(); const [fx, fy] = z.frac(e.clientX, e.clientY); z.zoomAt(e.shiftKey ? 0.5 : 2, fx, fy); });
  svg.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragged = false;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: z.k }; pan = null; }
    else if (z.k > 1 && e.button === 0) pan = { x: e.clientX, y: e.clientY, cx: z.cx, cy: z.cy, id: e.pointerId };
  });
  svg.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch.d < 10) return;
      const [fx, fy] = z.frac((a.x + b.x) / 2, (a.y + b.y) / 2);
      z.zoomAt((pinch.k * d / pinch.d) / z.k, fx, fy); dragged = true; return;
    }
    if (pan && e.pointerId === pan.id) {
      const r = svg.getBoundingClientRect(), dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (!dragged && Math.hypot(dx, dy) < 4) return;
      dragged = true; svg.setPointerCapture?.(e.pointerId);
      z.cx = pan.cx - dx / r.width / z.k; z.cy = pan.cy - dy / r.height / z.k; z.apply();
    }
  });
  const end = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pan && e.pointerId === pan.id) pan = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  // a drag that moved the drawing is not a click on what lies under it
  svg.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
  svg.__nwZoom = z; return z;
}
export function mountZoom(root, sel) {
  for (const fig of $$(root, sel)) {
    const svgs = $$(fig, 'svg').filter(s => !s.closest('.nw3d') && s.getAttribute('viewBox'));
    if (!svgs.length) continue;
    const zs = svgs.map(zoomable);
    const bar = document.createElement('div'); bar.className = 'nw-zoombar';
    bar.innerHTML = `<span class="km-seg" role="group" aria-label="Zoom the drawing"><button type="button" class="km-btn" data-nw-zoom="in" aria-label="Zoom in">Zoom +</button><button type="button" class="km-btn" data-nw-zoom="out" aria-label="Zoom out">&minus;</button><button type="button" class="km-btn" data-nw-zoom="fit">Fit</button></span><span class="nw-zoombar__how">double-click to zoom where you point &middot; drag to move &middot; point at a yarn to name it</span>`;
    const cap = $(fig, ':scope > .km-figcap'); if (cap) cap.after(bar); else fig.prepend(bar);
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-nw-zoom]'); if (!b) return;
      const m = b.dataset.nwZoom;
      for (const z of zs) { if (m === 'fit') z.reset(); else z.zoomAt(m === 'in' ? 1.6 : 1 / 1.6, z.cx, z.cy); }
    });
  }
}

// ------------------------------------------------------------------------------------------------
// NAMES — whatever is under the pointer, in a tip
// ------------------------------------------------------------------------------------------------
const PART = { reed: 'Reed', 'weft-needle': 'Weft needle', 'latch-needle': 'Latch needle', 'slice-mark': 'Where the side slice is cut', 'needle-end': 'Weft needle, end-on', 'needle-1': 'Weft needle 1 (face)', 'needle-2': 'Weft needle 2 (back)' };
const SYS = { ground: 'Ground warp', face: 'Face warp', recessed: 'Recessed warp', figure: 'Figure warp', border: 'Border warp', loop: 'Loop warp', weft: 'Weft' };
export function nameOf(node) {
  for (let n = node; n && n.tagName && n.tagName.toLowerCase() !== 'svg'; n = n.parentNode) {
    const d = n.dataset || {};
    if (n.tagName.toLowerCase() === 'text') return null;
    if (d.end != null) return `Warp end ${+d.end + 1}`;
    if (d.hitEnd != null) return `Warp end ${+d.hitEnd + 1}`;
    if (d.warp != null) return d.warp === '' ? 'Warp end' : `Warp end ${isNaN(+d.warp) ? d.warp : +d.warp + 1}`;
    if (d.link != null) return d.link === 'new' ? 'New loop on the latch needle' : 'Knitted-edge loop (the chain)';
    if (d.linkLeft != null) return 'Knitted-edge loop, insertion side';
    if (d.weft != null) return d.weft === '1' ? 'Weft 1 pick, cut end-on (filled dot)' : d.weft === '2' ? 'Weft 2 pick, cut end-on (hollow dashed dot)' : 'Binder, cut end-on';
    if (d.pick != null || d.hitPick != null) return 'Weft pick (one leg of an insertion)';
    if (d.weftLine != null) return 'Weft legs in the shed';
    if (d.turnRight != null) return 'Weft turn at the far edge (shuttle loom)';
    if (d.part != null) return PART[d.part] || d.part.replace(/-/g, ' ');
    if (d.sysEnd != null) return SYS[d.sysEnd] || `${d.sysEnd} warp`;
    if (d.pill != null || d.pillH != null) return 'Pill (figure yarn standing up)';
    if (d.ruffle != null) return 'Ruffle at the taper';
    if (d.plane != null) return d.plane === 'B' ? 'Back plane of picks' : d.plane === 'F' ? 'Face plane of picks' : 'The plane of picks';
    if (d.st != null) { const t = n.textContent.trim(); return t ? `Station ${t}` : 'Station'; }
    // the key colours: the page uses them for yarns and nothing else
    const c = `${n.getAttribute?.('stroke') || ''} ${n.getAttribute?.('fill') || ''}`;
    if (/--petrol-bright/.test(c)) return 'Warp (petrol)';
    if (/--color-plum/.test(c)) return 'Weft 1 (plum)';
    if (/--color-indigo/.test(c)) return 'Weft 2 (indigo, dashed)';
    if (/--color-mint/.test(c)) return 'Binder (mint, dotted)';
  }
  return null;
}
export function mountNames(root, sel) {
  const tip = document.createElement('div'); tip.className = 'nw-tip'; tip.hidden = true; tip.setAttribute('role', 'status'); document.body.appendChild(tip);
  let hideT = 0;
  const show = (name, x, y, ms) => {
    clearTimeout(hideT);
    if (!name) { tip.hidden = true; return; }
    tip.textContent = name; tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${clamp(x + 14, 4, innerWidth - w - 4)}px`; tip.style.top = `${clamp(y + 16, 4, innerHeight - h - 4)}px`;
    if (ms) hideT = setTimeout(() => { tip.hidden = true; }, ms);
  };
  // the top-most named thing under the point: ground halos and labels drawn over a yarn do not hide it
  registry.nameAt = (x, y) => {
    for (const n of document.elementsFromPoint(x, y)) {
      if (!n.closest || !n.closest('svg') || n.closest('.nw3d')) { if (n.tagName && !n.closest?.('svg')) break; continue; }
      const nm = nameOf(n); if (nm) return nm;
    }
    return null;
  };
  for (const fig of $$(root, sel)) for (const svg of $$(fig, 'svg')) {
    if (svg.closest('.nw3d')) continue;
    let raf = 0;
    svg.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      cancelAnimationFrame(raf); const x = e.clientX, y = e.clientY;
      raf = requestAnimationFrame(() => show(registry.nameAt(x, y), x, y));
    });
    svg.addEventListener('pointerleave', () => show(null));
    let down = null;
    svg.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    svg.addEventListener('pointerup', e => {
      if (e.pointerType === 'mouse' || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      show(registry.nameAt(e.clientX, e.clientY), e.clientX, e.clientY, 2200);
    });
  }
  addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
}
