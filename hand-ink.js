/* hand-ink.js — /hand's ink capture, raw polyline renderer and ruled surface.

   THE ONE HARD CONSTRAINT: this module never beautifies the hand. There is no
   curve between samples (no quadratic, bezier, spline or arc), no point is
   dropped, merged or moved, and the line width never reads pressure or speed.
   Every sample the Pencil reports is stored as it came and drawn as a vertex:
   moveTo the first, lineTo every other, round join and cap, one constant width.
   A shaky stroke looks shaky. tools/verify-hand.mjs counts the canvas calls this
   file makes against the samples it captured, and fails on any difference.

   CAPTURE. Pointer Events only. pointerType 'pen' is ink; 'touch' is ignored
   entirely (that IS the palm rejection) unless the page's test toggle allows
   it. Every pointermove is unpacked through getCoalescedEvents(), which carries
   the pen's full rate where the event itself arrives at the display's. What
   that rate is on the target device (the iPhone Duo) is NOT assumed: nobody has
   measured it. hand-device.js measures it from the stored samples, every
   attempt records it, and /hand#/diag shows it. getPredictedEvents() is
   deliberately NOT used: predicted points are guesses, not ink.

   A sample is [x, y, t, pressure, tiltX, tiltY, twist]: CSS px from the
   surface's top-left, y down, t = the event's own timeStamp (ms since
   performance.timeOrigin).

   A FOLD MID-STROKE (the iPhone Duo folds; any screen can rotate). Samples are
   relative to the surface's rect as it stood at pointerdown. If the surface
   moves or resizes while a stroke is open, every later sample would be measured
   from the wrong origin — so the stroke is ENDED at its last real sample (kept,
   untouched) and that pointer writes nothing more until it lifts. A
   pointercancel (what a browser sends when the screen changes under the pen)
   ends a stroke the same way: its coordinates are not a place the pen was, so
   it adds no sample. */

export const FIELDS = ['x', 'y', 't', 'pressure', 'tiltX', 'tiltY', 'twist'];

/* Ruled-line geometry, in x-heights. A row: room for an ascender above the
   dashed x-line, the body, room for a descender below the baseline, a gap. */
export const RULE = { top: 0.7, asc: 1.0, desc: 1.0, gap: 0.6 };

export function ruledRows(heightPx, xh) {
  const pitch = (RULE.asc + 1 + RULE.desc + RULE.gap) * xh;
  const first = (RULE.top + RULE.asc + 1) * xh;
  const baselines = [];
  for (let b = first; b + (RULE.desc + 0.25) * xh <= heightPx; b += pitch) baselines.push(b);
  return baselines;
}

/* The renderer. This IS the whole thing: moveTo, lineTo, lineTo, … A stroke of
   one sample (a tap) is a zero-length segment, which a round cap draws as a dot.
   Returns the number of vertices issued, so a caller can check it against the
   samples. */
export function traceStroke(ctx, samples, from = 0) {
  if (!samples.length) return 0;
  const start = Math.max(0, from - 1);
  ctx.moveTo(samples[start][0], samples[start][1]);
  if (samples.length === 1) { ctx.lineTo(samples[0][0], samples[0][1]); return 1; }
  for (let i = start + 1; i < samples.length; i++) ctx.lineTo(samples[i][0], samples[i][1]);
  return samples.length - start;
}

export function inkStyle(ctx, color, widthPx) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = widthPx;   // constant: never pressure, never velocity
  ctx.strokeStyle = color;
}

/* The ruled surface: solid baseline, dashed x-line (the TOP OF THE LOWERCASE
   BODY), dotted descender line. Drawn on its own canvas under the ink. */
export function drawRules(ctx, widthPx, baselines, xh, colors, unit = 1) {
  ctx.save();
  ctx.lineCap = 'butt';
  for (const b of baselines) {
    // baseline, solid
    ctx.setLineDash([]); ctx.strokeStyle = colors.baseline; ctx.lineWidth = 1.25 * unit;
    ctx.beginPath(); ctx.moveTo(0, b); ctx.lineTo(widthPx, b); ctx.stroke();
    // x-line, dashed
    ctx.setLineDash([6 * unit, 5 * unit]); ctx.strokeStyle = colors.xline; ctx.lineWidth = 1 * unit;
    ctx.beginPath(); ctx.moveTo(0, b - xh); ctx.lineTo(widthPx, b - xh); ctx.stroke();
    // descender line, dotted and faint
    ctx.setLineDash([1.5 * unit, 4.5 * unit]); ctx.strokeStyle = colors.desc; ctx.lineWidth = 1 * unit;
    ctx.beginPath(); ctx.moveTo(0, b + RULE.desc * xh); ctx.lineTo(widthPx, b + RULE.desc * xh); ctx.stroke();
  }
  ctx.restore();
}

/* The writing surface: two canvases (rules under, ink over) filling `host`.
   opts.settings() → { pxPerMm, xHeightMm, inkWidthMm, allowFinger }
   opts.colors     → { ink, baseline, xline, desc }
   opts.onStale() lays the page out again when a pen lands on a surface whose
     box has moved under its lines (default: size this surface).
   opts.onChange(strokes) after every stroke ends or is removed.
   opts.rows(height, xh), opts.rules(…) → another ruling than ruledRows and
     drawRules (hand-page.js: wider rows, faint or none). Never the ink. */
export function createSurface(host, opts) {
  const rules = document.createElement('canvas');
  const ink = document.createElement('canvas');
  rules.className = 'hd-rules'; ink.className = 'hd-ink';
  rules.setAttribute('aria-hidden', 'true');
  ink.setAttribute('aria-label', 'Writing surface');
  host.append(rules, ink);
  const rctx = rules.getContext('2d');
  const ictx = ink.getContext('2d');

  const state = {
    strokes: [],          // [{ pointerType, pointerId, samples: [[...]] }]
    active: null,         // the stroke being written
    rect: null,
    css: { w: 0, h: 0 }, dpr: 1,
    xh: 20, baselines: [],
    stats: { moves: 0, coalesced: 0, maxCoalesced: 0, coalescedSupported: null, ignored: { touch: 0, mouse: 0, other: 0 }, cut: 0 },
  };

  function geometry() {
    const s = opts.settings();
    const xh = s.xHeightMm * s.pxPerMm;
    const width = Math.max(1, s.inkWidthMm * s.pxPerMm);
    return { xh, width };
  }

  /* End the open stroke where it is: its samples kept exactly, none added. */
  function cutActive() {
    const a = state.active;
    if (!a) return;
    state.active = null;
    state.stats.cut++;
    state.strokes.push(a);
    if (opts.onChange) opts.onChange(state.strokes);
  }

  function size() {
    const r = host.getBoundingClientRect();
    // the surface moved or resized under an open stroke: end it (see the header)
    if (state.active && state.rect && (Math.abs(r.left - state.rect.left) > 0.01 || Math.abs(r.top - state.rect.top) > 0.01 ||
      Math.abs(r.width - state.rect.width) > 0.01 || Math.abs(r.height - state.rect.height) > 0.01)) cutActive();
    const dpr = window.devicePixelRatio || 1;
    state.css = { w: r.width, h: r.height };
    state.dpr = dpr;
    for (const c of [rules, ink]) {
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
      c.style.width = `${r.width}px`;
      c.style.height = `${r.height}px`;
    }
    const g = geometry();
    state.xh = g.xh;
    state.baselines = (opts.rows || ruledRows)(r.height, g.xh);
    redrawRules();
    redraw();
  }

  function redrawRules() {
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.clearRect(0, 0, rules.width, rules.height);
    rctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    (opts.rules || drawRules)(rctx, state.css.w, state.baselines, state.xh, opts.colors());
  }

  /* Full redraw: every stored stroke, every sample a vertex. */
  function redraw() {
    ictx.setTransform(1, 0, 0, 1, 0, 0);
    ictx.clearRect(0, 0, ink.width, ink.height);
    ictx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    inkStyle(ictx, opts.colors().ink, geometry().width);
    let vertices = 0;
    for (const s of state.strokes) {
      ictx.beginPath();
      vertices += traceStroke(ictx, s.samples);
      ictx.stroke();
    }
    if (state.active) { ictx.beginPath(); vertices += traceStroke(ictx, state.active.samples); ictx.stroke(); }
    state.lastRedrawVertices = vertices;
    return vertices;
  }

  function accepts(e) {
    if (e.pointerType === 'pen') return true;
    if (opts.settings().allowFinger && (e.pointerType === 'touch' || e.pointerType === 'mouse')) return true;
    const k = e.pointerType === 'touch' || e.pointerType === 'mouse' ? e.pointerType : 'other';
    state.stats.ignored[k]++;
    return false;
  }

  function sampleOf(e) {
    return [
      e.clientX - state.rect.left,
      e.clientY - state.rect.top,
      e.timeStamp,
      e.pressure,
      e.tiltX || 0,
      e.tiltY || 0,
      e.twist || 0,
    ];
  }

  /* Draw the samples from index i0 on, joined to the one before: live ink, the
     same lineTo-per-sample as a redraw. */
  function drawLive(stroke, i0) {
    ictx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    inkStyle(ictx, opts.colors().ink, geometry().width);
    ictx.beginPath();
    traceStroke(ictx, stroke.samples, i0);
    ictx.stroke();
  }

  /* The canvas is exactly the host's box, at this pixel ratio, right now? */
  function fresh() {
    const h = host.getBoundingClientRect(), c = ink.getBoundingClientRect();
    return Math.abs(h.width - state.css.w) < 0.5 && Math.abs(h.height - state.css.h) < 0.5 && Math.abs(h.left - c.left) < 0.5 && Math.abs(h.top - c.top) < 0.5 && (window.devicePixelRatio || 1) === state.dpr;
  }

  function onDown(e) {
    if (!accepts(e)) return;
    /* A stroke still open when a pen lands is one whose lift never arrived (a
       screen change can swallow it): there is one pencil. End it where it is,
       or every later stroke would be ignored. */
    if (state.active) { if (e.pointerType === 'pen' || e.pointerId === state.active.pointerId) cutActive(); else return; }
    e.preventDefault();
    // never write on a surface that is not where its lines are drawn
    if (!fresh()) { if (opts.onStale) opts.onStale(); else size(); }
    try { ink.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    state.rect = ink.getBoundingClientRect();
    state.active = { pointerType: e.pointerType, pointerId: e.pointerId, samples: [sampleOf(e)] };
    drawLive(state.active, 0);
  }

  function onMove(e) {
    const a = state.active;
    if (!a || e.pointerId !== a.pointerId) return;
    e.preventDefault();
    let list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    if (state.stats.coalescedSupported === null) state.stats.coalescedSupported = typeof e.getCoalescedEvents === 'function';
    if (!list || list.length === 0) list = [e];
    state.stats.moves++;
    state.stats.coalesced += list.length;
    if (list.length > state.stats.maxCoalesced) state.stats.maxCoalesced = list.length;
    const i0 = a.samples.length;
    for (const c of list) a.samples.push(sampleOf(c));
    drawLive(a, i0);
  }

  function onUp(e) {
    const a = state.active;
    if (!a || e.pointerId !== a.pointerId) return;
    e.preventDefault();
    const s = sampleOf(e);
    const last = a.samples[a.samples.length - 1];
    if (s[0] !== last[0] || s[1] !== last[1]) { const i0 = a.samples.length; a.samples.push(s); drawLive(a, i0); }
    state.active = null;
    state.strokes.push(a);
    if (opts.onChange) opts.onChange(state.strokes);
  }

  ink.addEventListener('pointerdown', onDown);
  ink.addEventListener('pointermove', onMove);
  ink.addEventListener('pointerup', onUp);
  ink.addEventListener('pointercancel', (e) => { const a = state.active; if (a && e.pointerId === a.pointerId) { e.preventDefault(); cutActive(); } });
  // iOS: no long-press callout, no double-tap zoom, no scroll on the surface
  ink.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  ink.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  ink.addEventListener('dblclick', (e) => e.preventDefault());
  ink.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    get strokes() { return state.strokes; },
    get writing() { return !!state.active; },
    get xh() { return state.xh; },
    get baselines() { return state.baselines; },
    get css() { return state.css; },
    get dpr() { return state.dpr; },
    get stats() { return state.stats; },
    get lastRedrawVertices() { return state.lastRedrawVertices; },
    ink, rules,
    size, fresh, redraw, redrawRules,
    undo() { state.strokes.pop(); redraw(); if (opts.onChange) opts.onChange(state.strokes); },
    // a clear starts a new attempt: the per-attempt move counters start again
    clear() { state.strokes = []; state.active = null; Object.assign(state.stats, { moves: 0, coalesced: 0, maxCoalesced: 0 }); redraw(); if (opts.onChange) opts.onChange(state.strokes); },
    load(strokes) { state.strokes = strokes; redraw(); },
  };
}
