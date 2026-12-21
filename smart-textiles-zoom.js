// smart-textiles-zoom.js — the Enlarge button and dialog for No. 09's drawings, shared by
// /smart-textiles.html and its part 00, /smart-textiles-atoms.html. One owner, so the two pages cannot drift.
//
// The diagrams scale to fit the column, so on a phone their labels can render well under 10 px (No. 09's tiers
// and conductivity ladder at about 3). A diagram whose smallest label is under MIN_TEXT_PX at the width it is
// shown gets an Enlarge button: it opens the same live drawing in a dialog, drawn at the size that puts its
// smallest label at MIN_TEXT_PX, which pans where it is wider than the screen.
//
// opts.raw is for a page mounted with textFloor (part 00). There the player has already lifted every label to
// MIN_TEXT_PX, so the rendered size never reads under it; what crowds the drawing is that lift. So `raw` judges
// the scene's OWN label sizes at the scale it is shown, and the dialog draws the scene's own markup over its
// whole viewBox (core writes it when p.mirrorRaw is set), not the floored or panelled copy on the page.
import { MIN_TEXT_PX, NARROW_W } from './smart-textiles-core.js';

const SIZE_RE = /font-size="([\d.]+)"/g;
const minOf = markup => { let m = Infinity; for (const [, v] of markup.matchAll(SIZE_RE)) m = Math.min(m, +v); return m; };

export function enlarge(players, opts = {}) {
  const raw = !!opts.raw;
  const zoom = document.createElement('dialog');
  zoom.className = 'st-zoom';
  zoom.setAttribute('aria-label', 'Enlarged diagram');
  zoom.innerHTML = '<div class="st-zoom__bar"><span class="st-zoom__title"></span><button type="button" class="st-btn" data-zoom-close>Close</button></div><div class="st-zoom__body"></div>';
  document.body.append(zoom);
  let zoomed = null;
  // the figure's own label, else the sub-heading just above it, else its section's heading (never a cut caption)
  const figName = p => {
    const own = p.host.querySelector('.label'), prev = p.host.previousElementSibling, h2 = p.host.closest('section')?.querySelector('h2');
    return (own || (prev?.classList.contains('st-sub') ? prev : null) || h2)?.textContent.trim() || 'Diagram';
  };
  const sceneMarkup = p => p.scene.draw(p.lastT ?? p.scene.still ?? 0.55, { ...p.state, _narrow: false });
  const minUnits = p => raw ? minOf(sceneMarkup(p)) : Math.min(...[...p.svg.querySelectorAll('text')].map(t => +t.getAttribute('font-size') || Infinity));
  // rendered px per unit of the scene's own viewBox: a narrow layout shows each panel NARROW_W wide
  const unitPx = p => {
    const m = p.svg.getScreenCTM(); if (!m) return 0;
    if (raw && p.narrow && p.scene.narrow?.panels) return m.a * NARROW_W / p.scene.narrow.panels[0][2];
    return m.a;
  };
  const minPx = p => { const k = unitPx(p); return k ? minUnits(p) * k : Infinity; };
  function closeZoom() {
    if (!zoomed) return;
    zoomed.mirror = null; zoomed.mirrorRaw = false;
    const b = zoomed.zoomBtn; zoomed = null;
    zoom.querySelector('.st-zoom__body').innerHTML = '';
    if (zoom.open) zoom.close();
    b?.focus({ preventScroll: true });
  }
  function openZoom(p) {
    closeZoom();
    const [, , vw] = p.scene.vb.split(/\s+/).map(Number), k = MIN_TEXT_PX * 1.02 / minUnits(p);
    const body = zoom.querySelector('.st-zoom__body'), big = p.svg.cloneNode(true);
    big.removeAttribute('class'); big.style.width = `${Math.ceil(vw * k)}px`; big.style.height = 'auto';
    if (raw) { big.setAttribute('viewBox', p.scene.vb); big.removeAttribute('data-narrow'); big.innerHTML = sceneMarkup(p); }
    body.append(big); body.scrollLeft = 0;
    zoom.querySelector('.st-zoom__title').textContent = figName(p);
    zoomed = p; p.mirror = big; p.mirrorRaw = raw; zoom.showModal();
  }
  zoom.addEventListener('close', closeZoom);
  zoom.querySelector('[data-zoom-close]').addEventListener('click', closeZoom);
  for (const p of players) {
    const holder = p.host.querySelector('.st-anim') || p.host;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'st-btn st-zoom-btn'; btn.dataset.zoomFor = p.name; btn.hidden = true;
    btn.innerHTML = 'Enlarge <span aria-hidden="true">&#x2922;</span>';
    btn.setAttribute('aria-label', `Enlarge: ${figName(p)}`);
    btn.addEventListener('click', () => openZoom(p));
    holder.after(btn); p.zoomBtn = btn;
    const fit = () => { btn.hidden = !(minPx(p) < MIN_TEXT_PX); };
    if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(holder); else fit();
  }
  return { zoom, open: openZoom, close: closeZoom };
}
