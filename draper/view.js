/* draper/view.js — the canvas: draws the pattern and reads the hands on it.

   PENCIL (and mouse): drags corners, dart points and curve handles. On empty paper it pans.
   FINGERS: one pans, two pan and zoom, a tap selects. A finger never moves a point, and while the pencil is down, or was a
   moment ago, touches are taken to be the resting palm and ignored.

   World coordinates are cm on the table: a piece's own points plus its `place`. The view knows nothing about the page
   around it; it reports through `hooks`. */
import * as G from './geom.js';
import * as M from './model.js';
import { cutLine, dartCap } from './ops.js';

const PALM_MS = 600, TAP_PX = 9, TAP_MS = 450;
export const ZOOM = [3, 240];             // px per cm

export class View {
  constructor(canvas, hooks) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.h = hooks; this.s = 12; this.o = [40, 40]; this.touched = false; this.w = 0; this.hgt = 0;
    this.pat = null; this.sel = {}; this.marks = []; this.ghost = null; this.handles = true; this.bad = new Set(); this.focusSeam = null; this.dirty = false; this.cuts = new Map();
    this.ptr = new Map(); this.drag = null; this.penAt = -1e9; this.gest = null; this.penId = null;
    const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(`--color-${n}`).trim();
    this.col = Object.fromEntries(['ground', 'raised', 'line', 'line-strong', 'faint', 'dim', 'ink-2', 'ink', 'deep', 'petrol', 'seafoam', 'plum', 'mint'].map((n) => [n, c(n)])); this.font = css.getPropertyValue('--type-mono') || 'monospace';
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement); this.resize();
    const on = (t, f, o) => canvas.addEventListener(t, f, o);
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => this.up(e, true));
    on('wheel', (e) => { e.preventDefault(); const p = this.at(e); if (e.ctrlKey || !e.shiftKey) this.zoomAt(p, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); else { this.o = [this.o[0] - e.deltaX - e.deltaY, this.o[1]]; this.touched = true; this.paint(); } }, { passive: false });
    for (const t of ['contextmenu', 'gesturestart', 'touchstart', 'selectstart']) on(t, (e) => e.preventDefault(), { passive: false });
  }

  /* ---------------------------------------------------------- the window onto the table */
  resize() {
    const box = this.cv.parentElement.getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height); if (!w || !h || (w === this.w && h === this.hgt && this.dpr === window.devicePixelRatio)) return;
    const mid = this.w ? this.world([this.w / 2, this.hgt / 2]) : null; this.dpr = window.devicePixelRatio || 1; const k = Math.min(this.dpr, 3); this.k = k;
    this.w = w; this.hgt = h; this.cv.width = Math.round(w * k); this.cv.height = Math.round(h * k); this.cv.style.width = `${w}px`; this.cv.style.height = `${h}px`;
    // folding, unfolding or turning the phone keeps the same place in the middle; an untouched view fits itself again
    if (mid && this.touched) this.o = [w / 2 - mid[0] * this.s, h / 2 - mid[1] * this.s]; else if (this.pat) this.fit(false);
    this.draw();
  }
  world(p) { return [(p[0] - this.o[0]) / this.s, (p[1] - this.o[1]) / this.s]; }
  px(p) { return [p[0] * this.s + this.o[0], p[1] * this.s + this.o[1]]; }
  at(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  zoomAt(p, f) { const s = Math.max(ZOOM[0], Math.min(ZOOM[1], this.s * f)), w = this.world(p); this.s = s; this.o = [p[0] - w[0] * s, p[1] - w[1] * s]; this.touched = true; this.paint(); }
  place(id) { return this.pat.pieces[id].place || [0, 0]; }
  fit(user = true, only = null) {
    const pts = []; for (const [id, pc] of Object.entries(this.pat.pieces)) if (!only || only === id) { const pl = this.place(id); for (const q of this.cutOf(id, pc)) pts.push(G.add(q, pl)); }
    if (!pts.length) return; const b = G.bounds(pts), m = 22, foot = 40; this.s = Math.max(ZOOM[0], Math.min(ZOOM[1], Math.min((this.w - 2 * m) / Math.max(b.w, 1), (this.hgt - m - foot) / Math.max(b.h, 1))));   // foot: the line of words along the bottom
    this.o = [this.w / 2 - ((b.x0 + b.x1) / 2) * this.s, (this.hgt + m - foot) / 2 - ((b.y0 + b.y1) / 2) * this.s]; if (user) this.touched = false; this.paint();
  }
  cutOf(id, pc) { const key = JSON.stringify([pc.points, pc.edges, pc.sa, pc.fold, pc.darts]); const c = this.cuts.get(id); if (c && c.key === key) return c.v; const v = cutLine(pc, 0.02); this.cuts.set(id, { key, v }); return v; }

  /* ---------------------------------------------------------- finding things */
  /* The nearest thing the pencil can move, within r px. */
  grab(p, r) {
    let best = null; const see = (kind, id, q, o) => { const d = G.dist(this.px(G.add(q, this.place(id))), p) + (kind === 'handle' ? 0.01 : 0); if (d <= r && (!best || d < best.d)) best = { kind, piece: id, d, ...o }; };
    for (const [id, pc] of Object.entries(this.pat.pieces)) {
      for (const [n, q] of Object.entries(pc.points)) see('point', id, q, { point: n, from: q });
      if (this.handles && this.sel.piece === id) for (const e of pc.edges) if (e.curve) e.curve.forEach((q, i) => see('handle', id, q, { edge: e.id, i, from: q }));
    }
    return best;
  }
  /* What a tap lands on: an edge within r px, else a piece. */
  hit(p, r) {
    const w = this.world(p); let best = null;
    for (const [id, pc] of Object.entries(this.pat.pieces)) { const q = G.sub(w, this.place(id)); for (const e of pc.edges) { const n = G.chainNearest(M.edgeChain(pc, e), q), d = n.d * this.s; if (d <= r && (!best || d < best.d)) best = { piece: id, edge: e.id, at: n.at, d, xy: q }; } }
    if (best) return best;
    for (const [id, pc] of Object.entries(this.pat.pieces).reverse()) { const q = G.sub(w, this.place(id)); if (G.inPoly(M.outlinePoly(pc, 0.05), q)) return { piece: id, xy: q }; }
    return { xy: null };
  }

  /* ---------------------------------------------------------- the hands */
  down(e) {
    e.preventDefault(); if (!this.pat) return; const p = this.at(e), pen = e.pointerType !== 'touch', now = performance.now();
    if (!pen && (this.penId !== null || now - this.penAt < PALM_MS)) return;                       // the resting palm
    if (pen) { if (this.penId !== null || (e.pointerType === 'mouse' && e.button > 1)) return; this.ptr.clear(); this.gest = null; this.penId = e.pointerId; this.penAt = now; }
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has nothing to capture */ }
    this.ptr.set(e.pointerId, { p, p0: p, t0: now, moved: false });
    if (pen) {
      const g = this.h.canEdit() ? this.grab(p, e.pointerType === 'pen' ? 20 : 11) : null;
      if (g) { this.drag = { ...g, off: G.sub(this.world(p), G.add(g.from, this.place(g.piece))), moved: false }; this.h.dragStart(this.drag); this.paint(); }
    } else if (this.ptr.size === 2) this.startPinch();
    else if (this.ptr.size > 2) this.gest = null;
  }
  startPinch() { const [a, b] = [...this.ptr.values()]; a.moved = b.moved = true; this.gest = { d: Math.max(10, G.dist(a.p, b.p)), s: this.s, w: this.world(G.lerp(a.p, b.p, 0.5)) }; }
  move(e) {
    const q = this.ptr.get(e.pointerId); if (!q) return; e.preventDefault(); const p = this.at(e), last = q.p; q.p = p; if (G.dist(p, q.p0) > TAP_PX) q.moved = true;
    if (e.pointerId === this.penId) this.penAt = performance.now();
    if (this.drag && e.pointerId === this.penId) { if (!this.drag.moved && G.dist(p, q.p0) < 3) return; this.drag.moved = true; const to = G.sub(G.sub(this.world(p), this.drag.off), this.place(this.drag.piece)); this.h.dragTo(this.drag, to); this.paint(); return; }
    if (this.gest && this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], m = G.lerp(a.p, b.p, 0.5), s = Math.max(ZOOM[0], Math.min(ZOOM[1], (this.gest.s * G.dist(a.p, b.p)) / this.gest.d)); this.s = s; this.o = [m[0] - this.gest.w[0] * s, m[1] - this.gest.w[1] * s]; this.touched = true; this.paint(); return; }
    if (this.ptr.size === 1 && q.moved) { this.o = G.add(this.o, G.sub(p, last)); this.touched = true; this.paint(); }
  }
  up(e, cancelled = false) {
    const q = this.ptr.get(e.pointerId); if (!q) return; this.ptr.delete(e.pointerId); const pen = e.pointerId === this.penId;
    if (pen) { this.penId = null; this.penAt = performance.now(); }
    if (pen && this.drag) { const d = this.drag; this.drag = null; if (d.moved) this.h.dragEnd(d, cancelled); else { this.h.dragEnd(d, true); if (!cancelled) this.h.tapPoint(d); } this.paint(); return; }
    if (this.gest) { this.gest = null; for (const r of this.ptr.values()) { r.p0 = r.p; r.moved = true; } return; }
    if (!cancelled && !q.moved && performance.now() - q.t0 < TAP_MS) this.h.tap(this.hit(q.p, pen ? 14 : 22));
  }

  /* ---------------------------------------------------------- drawing */
  set(o) { Object.assign(this, o); this.paint(); }
  paint() { if (this.dirty) return; this.dirty = true; requestAnimationFrame(() => { this.dirty = false; this.draw(); }); }
  path(pts, close) { const c = this.ctx; c.beginPath(); pts.forEach((q, i) => { const [x, y] = this.px(q); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); if (close) c.closePath(); }
  chain(ch, pl) { const c = this.ctx; c.beginPath(); ch.forEach((s, i) => { const q = s.map((k) => this.px(G.add(k, pl))); if (!i) c.moveTo(...q[0]); if (q.length === 2) c.lineTo(...q[1]); else c.bezierCurveTo(...q[1], ...q[2], ...q[3]); }); }
  text(t, p, o = {}) { const c = this.ctx; c.font = `${o.size || 12}px ${this.font}`; c.textAlign = o.align || 'left'; c.textBaseline = 'middle'; const w = c.measureText(t).width; if (o.box) { c.fillStyle = this.col.ground; c.globalAlpha = 0.82; c.fillRect(p[0] - (o.align === 'center' ? w / 2 : 0) - 4, p[1] - 9, w + 8, 18); c.globalAlpha = 1; } c.fillStyle = o.color || this.col.ink; c.fillText(t, p[0], p[1]); }

  draw() {
    const c = this.ctx, C = this.col; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, this.w, this.hgt); c.fillStyle = C.ground; c.fillRect(0, 0, this.w, this.hgt); if (!this.pat) return;
    this.grid(); c.lineJoin = 'round'; c.lineCap = 'round';
    const seams = new Map(); for (const s of this.pat.seams || []) for (const side of [s.a, s.b]) if (Array.isArray(side)) for (const r of side) for (const e of r.edges) seams.set(`${r.piece}/${e}`, s.id);
    for (const [id, pc] of Object.entries(this.pat.pieces)) this.piece(id, pc, seams);
    if (this.ghost) for (const g of this.ghost) { this.path(g.map((q) => q), true); c.setLineDash([6, 4]); c.strokeStyle = C.seafoam; c.lineWidth = 1.6; c.stroke(); c.setLineDash([]); }
    this.marks.forEach((m) => { const p = this.px(G.add(m.xy, this.place(m.piece))); c.strokeStyle = C.ink; c.fillStyle = C.ground; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], 7, 0, 7); c.fill(); c.stroke(); this.text(m.label, [p[0] + 13, p[1]], { box: true }); });
    if (this.marks.length === 2 && this.marks[0].piece === this.marks[1].piece && this.marks[0].join) { this.path(this.marks.map((m) => G.add(m.xy, this.place(m.piece)))); c.setLineDash([2, 5]); c.strokeStyle = C.ink; c.lineWidth = 1.4; c.stroke(); c.setLineDash([]); }
  }
  /* 1 cm squares when they are far enough apart to help, 5 and 10 cm otherwise. */
  grid() {
    const c = this.ctx; for (const [step, col] of [[1, 'raised'], [10, 'line']]) {
      if (step * this.s < 9) continue; const a = this.world([0, 0]), b = this.world([this.w, this.hgt]); c.beginPath();
      for (let x = Math.ceil(a[0] / step) * step; x <= b[0]; x += step) { const X = Math.round(x * this.s + this.o[0]) + 0.5; c.moveTo(X, 0); c.lineTo(X, this.hgt); }
      for (let y = Math.ceil(a[1] / step) * step; y <= b[1]; y += step) { const Y = Math.round(y * this.s + this.o[1]) + 0.5; c.moveTo(0, Y); c.lineTo(this.w, Y); }
      c.strokeStyle = this.col[col]; c.lineWidth = 1; c.stroke();
    }
  }
  piece(id, pc, seams) {
    const c = this.ctx, C = this.col, pl = this.place(id), P = (q) => this.px(G.add(q, pl)), on = this.sel.piece === id, line = (a, b) => { c.beginPath(); c.moveTo(...P(a)); c.lineTo(...P(b)); c.stroke(); };
    this.path(this.cutOf(id, pc).map((q) => G.add(q, pl)), true); c.globalAlpha = on ? 0.1 : 0.05; c.fillStyle = C.ink; c.fill(); c.globalAlpha = 1; c.strokeStyle = C.faint; c.lineWidth = 1; c.stroke();
    for (const e of pc.edges) {
      const ch = M.edgeChain(pc, e), sid = seams.get(`${id}/${e.id}`), bad = sid && this.bad.has(sid), mouth = M.isMouth(pc, e.id), sel = on && this.sel.edge === e.id, foc = this.focusSeam && sid === this.focusSeam;
      this.chain(ch, pl); c.setLineDash(mouth ? [3, 4] : bad ? [9, 4] : M.foldEdges(pc).includes(e.id) ? [12, 3, 2, 3] : []); c.strokeStyle = sel ? C.petrol : bad ? C.plum : foc ? C.seafoam : mouth ? C.faint : C.ink; c.lineWidth = sel || foc ? 3.4 : bad ? 2.6 : mouth ? 1 : 1.5; c.stroke(); c.setLineDash([]);
      const o = M.orientation(pc); for (const n of e.notches || []) { const k = G.chainAt(ch, n.at), out = G.mul(G.perp(k.tangent), -o * Math.max(0.5, M.allowanceOf(pc, e))); c.strokeStyle = bad ? C.plum : C.ink; c.lineWidth = 1.6; line(k.point, G.add(k.point, out)); }
      if (sel || (foc && this.s > 5)) { const m = G.chainAt(ch, G.chainLength(ch) / 2), a = P(m.point); this.text(`${M.label(e.id)} ${G.chainLength(ch).toFixed(1)}`, [a[0] + 10, a[1] - 12], { box: true }); }
    }
    for (const d of pc.darts || []) { const f = M.dartInfo(pc, d); c.strokeStyle = C.dim; c.lineWidth = 1.2; line(f.from, f.apex); line(f.apex, f.to); c.setLineDash([3, 4]); line(f.apex, dartCap(pc, d)); c.setLineDash([]); }
    if (pc.grain) { const [a, b] = pc.grain; c.strokeStyle = C.dim; c.lineWidth = 1.2; line(a, b); for (const [p, q] of [[a, b], [b, a]]) { const u = G.unit(G.sub(p, q)), n = G.perp(u), k = 9 / this.s; line(p, G.add(p, G.add(G.mul(u, -k), G.mul(n, k * 0.4)))); line(p, G.add(p, G.add(G.mul(u, -k), G.mul(n, -k * 0.4)))); } if (G.dist(a, b) * this.s > 90) { const m = P(a[1] < b[1] ? a : b); this.text('grain', [m[0], m[1] - 10], { size: 11, align: 'center', color: C.dim }); } }
    for (const m of pc.marks || []) { const k = 5 / this.s; c.strokeStyle = C.dim; line(G.add(m.at, [-k, 0]), G.add(m.at, [k, 0])); line(G.add(m.at, [0, -k]), G.add(m.at, [0, k])); }
    const f = M.foldEdges(pc)[0]; if (f && this.s > 6) { const ch = M.edgeChain(pc, M.edgeOf(pc, f)), m = P(G.chainAt(ch, G.chainLength(ch) * 0.1).point); this.text('fold', [m[0] + 7, m[1]], { size: 11, color: C.dim }); }
    const mid = P(G.polyCentroid(M.outlinePoly(pc, 0.1))); this.text(M.pieceName(this.pat, id), mid, { size: 14, align: 'center', color: on ? C.ink : C['ink-2'] });
    if (this.handles && on) for (const e of pc.edges) if (e.curve) { const all = [pc.points[e.from], ...e.curve, pc.points[e.to]]; c.strokeStyle = C.seafoam; c.lineWidth = 1; for (let i = 0; i + 3 < all.length; i += 3) { line(all[i], all[i + 1]); line(all[i + 3], all[i + 2]); } e.curve.forEach((q, i) => { const p = P(q); c.beginPath(); if (i % 3 === 2) c.rect(p[0] - 4, p[1] - 4, 8, 8); else c.arc(p[0], p[1], 5, 0, 7); c.fillStyle = C.ground; c.fill(); c.strokeStyle = C.seafoam; c.lineWidth = 1.6; c.stroke(); }); }
    const r = on ? 4 : 2.5; for (const [n, q] of Object.entries(pc.points)) { const p = P(q), hot = this.drag && this.drag.piece === id && this.drag.point === n, s = this.sel.point === n && on; c.fillStyle = hot || s ? C.petrol : on ? C.ink : C.dim; c.beginPath(); c.arc(p[0], p[1], hot ? 8 : s ? 6 : r, 0, 7); c.fill(); if (s && !this.drag) this.text(M.label(n), [p[0] + 10, p[1] + 14], { size: 11, box: true }); }
  }
}
