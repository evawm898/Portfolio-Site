/* draper/view.js — the canvas: draws the pattern and reads the hands on it.

   PENCIL (and the mouse, which stands in for it at a desk)
     drag a corner, dart point or curve handle     moves it
     hold still on a corner for HOLD_MS, then drag  pulls a new curve handle out of it
     three taps on a corner, dart point or handle   delete it
     two taps on an edge                            add a corner there
     tap                                            selects, or answers a form that is waiting for a place
   Two taps and three taps have different targets: a tap within reach of a point is about the point, and only a tap on an edge
   away from every point can become the two that add one. So the second tap acts at once, and no tap waits to see if another follows.
   The pencil never pans or zooms. (The mouse does, on empty paper.)
   FINGERS: one pans, two pan and zoom, a tap selects or answers a form. A finger never moves, pulls or deletes anything, and
   while the pencil is down, or was a moment ago, touches are taken to be the resting palm and ignored.

   WORDS. Nothing is written while a piece is drawn: every word is asked for (say), and when all pieces are drawn placeLabels
   (draper/print.js) gives each a place where it lies on no other word. A name stays inside its own piece, moves along it, gets
   smaller, goes beside the piece or is cut short; "grain", "fold" and "lengthen / shorten" are left out when there is no room.
   `labels` is what was written last ({ key, text, size, box } in px) and `left` the keys left out; tests read them.

   World coordinates are cm on the table: a piece's own points plus its `place`. The view knows nothing about the page
   around it; it reports through `hooks`. */
import * as G from './geom.js';
import * as M from './model.js';
import { cutLine, dartCap } from './ops.js';
import { drillHoles } from './make.js';
import { placeLabels, insideSpots } from './print.js';

const PALM_MS = 600, TAP_PX = 9, TAP_MS = 450;
export const HOLD_MS = 350, HOLD_PX = 4;                 // a hold: this long, moving no further than this
const RING_MS = 90;                                      // the ring that shows a hold starts after this, so a tap does not flash
const FLICK_MS = 220, FLICK_PX = 6;                      // shorter than both is a tap whose pen slid, not a drag
const TRIPLE_MS = 380, TRIPLE_PX = 16;                   // from one tap to the next
export const ZOOM = [1.2, 240];             // px per cm

/* A handle lying on its own end point: there, but not to be seen or caught. Holding the corner pulls it out. */
export function tucked(pc, e, i) { if (i % 3 === 2) return false; const all = [pc.points[e.from], ...e.curve, pc.points[e.to]]; return G.dist(all[i + 1], all[i % 3 === 0 ? i : i + 2]) < 1e-6; }

export class View {
  constructor(canvas, hooks) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.h = hooks; this.s = 12; this.o = [40, 40]; this.touched = false; this.w = 0; this.hgt = 0;
    this.pat = null; this.sel = {}; this.notes = null; this.marks = []; this.ghost = null; this.handles = true; this.bad = new Set(); this.focusSeam = null; this.dirty = false; this.cuts = new Map(); this.words = []; this.labels = []; this.left = []; this.spots = new Map();
    this.ptr = new Map(); this.drag = null; this.penAt = -1e9; this.gest = null; this.penId = null; this.hold = null; this.taps = null; this.pull = null;
    const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(`--color-${n}`).trim();
    this.col = Object.fromEntries(['ground', 'raised', 'line', 'line-strong', 'faint', 'dim', 'ink-2', 'ink', 'deep', 'petrol', 'seafoam', 'plum', 'mint'].map((n) => [n, c(n)])); this.font = css.getPropertyValue('--type-mono') || 'monospace';
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement); this.resize();
    const on = (t, f, o) => canvas.addEventListener(t, f, o);
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => this.up(e, true));
    // a stroke whose end never came (the phone turned, folded, or another app took the screen) must not block the next one
    on('lostpointercapture', (e) => this.up(e, true)); addEventListener('blur', () => this.letGo()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); });
    for (const t of ['resize', 'orientationchange']) addEventListener(t, () => this.resize());
    on('wheel', (e) => { e.preventDefault(); const p = this.at(e); if (e.ctrlKey || !e.shiftKey) this.zoomAt(p, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); else { this.o = [this.o[0] - e.deltaX - e.deltaY, this.o[1]]; this.touched = true; this.paint(); } }, { passive: false });
    // touchmove as well as touchstart: without it iOS takes some pencil strokes for handwriting (Scribble) and the page never sees them
    for (const t of ['contextmenu', 'gesturestart', 'touchstart', 'touchmove', 'dblclick', 'selectstart']) on(t, (e) => e.preventDefault(), { passive: false });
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
      if (this.handles && this.sel.piece === id) for (const e of pc.edges) if (e.curve) e.curve.forEach((q, i) => !tucked(pc, e, i) && see('handle', id, q, { edge: e.id, i, from: q }));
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
    if (pen) { if (e.pointerType === 'mouse' && (this.penId !== null || e.button > 1)) return; this.letGo(); this.penId = e.pointerId; this.penAt = now; }
    const typing = document.activeElement; if (typing && typing !== document.body && typing.blur) typing.blur();
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has nothing to capture */ }
    this.ptr.set(e.pointerId, { p, p0: p, t0: now, moved: false, far: 0 });
    if (pen) {
      const t = this.taps; if (t && (now - t.at > TRIPLE_MS || G.dist(p, t.p) > TRIPLE_PX)) this.taps = null;
      // a second or third tap is about the first one's thing, whatever is nearest now
      const g = !this.h.canEdit() ? null : this.taps && !this.taps.done ? this.taps.g && { ...this.taps.g, from: this.where(this.taps.g) } : this.grab(p, e.pointerType === 'pen' ? 20 : 11); this.penMouse = e.pointerType === 'mouse';
      if (g) {
        this.drag = { ...g, off: G.sub(this.world(p), G.add(g.from, this.place(g.piece))), moved: false }; this.h.dragStart(this.drag);
        if (g.kind === 'point' || g.i % 3 === 2) { this.hold = { t0: now, ready: false, timer: setTimeout(() => { if (!this.hold) return; if (this.h.holdReady(this.drag) === false) this.hold.no = true; else this.hold.ready = true; this.paint(); }, HOLD_MS) }; }
        this.paint();
      }
    } else if (this.ptr.size === 2) this.startPinch();
    else if (this.ptr.size > 2) this.gest = null;
  }
  where(g) { const pc = this.pat.pieces[g.piece]; return (g.kind === 'point' ? pc.points[g.point] : M.edgeOf(pc, g.edge).curve[g.i]).slice(); }
  /* Forget every hand that is down. A drag that was under way goes back to where it began. */
  letGo() { this.ptr.clear(); this.gest = null; this.penId = null; this.unhold(); const d = this.drag; this.drag = null; this.want = null; if (d) { this.h.dragEnd(d, true); this.paint(); } }
  unhold() { if (this.hold) clearTimeout(this.hold.timer); this.hold = null; }
  startPinch() { const [a, b] = [...this.ptr.values()]; a.moved = b.moved = true; this.gest = { d: Math.max(10, G.dist(a.p, b.p)), s: this.s, w: this.world(G.lerp(a.p, b.p, 0.5)) }; }
  move(e) {
    const q = this.ptr.get(e.pointerId); if (!q) return; e.preventDefault(); const p = this.at(e), last = q.p; q.p = p;
    // the Pencil reports several places per event: the furthest one says whether this is still a tap or a hold, the last one is where the point goes
    for (const c of (e.getCoalescedEvents && e.getCoalescedEvents()) || []) q.far = Math.max(q.far, G.dist(this.at(c), q.p0)); q.far = Math.max(q.far, G.dist(p, q.p0)); if (q.far > TAP_PX) q.moved = true;
    if (e.pointerId === this.penId) {
      this.penAt = performance.now();
      if (this.drag) { const d = this.drag; if (!d.moved) { if (q.far < (this.hold ? HOLD_PX : 1)) return; if (this.hold && this.hold.ready) d.pull = true; this.unhold(); d.moved = true; } this.want = p; this.paint(); return; }
      if (!this.penMouse) return;                                                                   // the pencil on empty paper does nothing until it lifts
    }
    if (this.gest && this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], m = G.lerp(a.p, b.p, 0.5), s = Math.max(ZOOM[0], Math.min(ZOOM[1], (this.gest.s * G.dist(a.p, b.p)) / this.gest.d)); this.s = s; this.o = [m[0] - this.gest.w[0] * s, m[1] - this.gest.w[1] * s]; this.touched = true; this.paint(); return; }
    if (this.ptr.size === 1 && q.moved) { this.o = G.add(this.o, G.sub(p, last)); this.touched = true; this.paint(); }
  }
  /* The pen may report 240 places a second; the pattern is changed and walked once per drawn frame, for the newest one. */
  follow() { const p = this.want, d = this.drag; this.want = null; if (!p || !d) return; this.h.dragTo(d, G.sub(G.sub(this.world(p), d.off), this.place(d.piece))); }
  up(e, cancelled = false) {
    const q = this.ptr.get(e.pointerId); if (!q) return; this.ptr.delete(e.pointerId); const pen = e.pointerId === this.penId, now = performance.now(), held = this.hold && this.hold.ready;
    if (pen) { this.penId = null; this.penAt = now; this.unhold(); }
    if (pen && !cancelled) {
      const slid = now - q.t0 < FLICK_MS && q.far <= FLICK_PX;
      if (this.drag && this.drag.moved && !slid) { this.follow(); const d = this.drag; this.drag = null; this.taps = null; this.h.dragEnd(d, false); this.paint(); return; }
      const d = this.drag; this.drag = null; this.want = null; if (d) { this.h.dragEnd(d, true); this.paint(); } if (q.moved || held) { this.taps = null; return; }
      const t = this.taps; if (t && t.done) { t.at = now; return; }                                   // more taps where a corner was just added do nothing
      if (t && t.g) { t.n++; t.at = now; if (t.n === 3) { this.taps = null; this.h.tapThrice(t.g); } this.paint(); return; }
      if (t && t.edge) { this.taps = { done: true, p: t.p, at: now }; this.h.tapTwice(t.edge); this.paint(); return; }
      if (d) { this.taps = { g: d, n: 1, p: q.p0, at: now }; this.h.tapPoint(d); this.paint(); return; }
      const hit = this.hit(q.p, 14), used = this.h.tap(hit); this.taps = hit.edge && !used && this.h.canEdit() ? { g: null, edge: hit, n: 1, p: q.p0, at: now } : null; this.paint(); return;
    }
    if (pen) { const d = this.drag; this.drag = null; this.want = null; if (d) { this.h.dragEnd(d, true); this.paint(); } return; }
    if (this.gest) { this.gest = null; for (const r of this.ptr.values()) { r.p0 = r.p; r.moved = true; } return; }
    if (!cancelled && !q.moved && now - q.t0 < TAP_MS) this.h.tap(this.hit(q.p, 22));
  }

  /* ---------------------------------------------------------- drawing */
  set(o) { Object.assign(this, o); this.paint(); }
  paint() { if (this.dirty) return; this.dirty = true; requestAnimationFrame(() => { this.dirty = false; this.follow(); this.draw(); }); }
  path(pts, close) { const c = this.ctx; c.beginPath(); pts.forEach((q, i) => { const [x, y] = this.px(q); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); if (close) c.closePath(); }
  chain(ch, pl) { const c = this.ctx; c.beginPath(); ch.forEach((s, i) => { const q = s.map((k) => this.px(G.add(k, pl))); if (!i) c.moveTo(...q[0]); if (q.length === 2) c.lineTo(...q[1]); else c.bezierCurveTo(...q[1], ...q[2], ...q[3]); }); }
  text(t, p, o = {}) { const c = this.ctx; c.font = `${o.size || 12}px ${this.font}`; c.textAlign = o.align || 'left'; c.textBaseline = 'middle'; const w = c.measureText(t).width; if (o.box) { c.fillStyle = this.col.ground; c.globalAlpha = 0.82; c.fillRect(p[0] - (o.align === 'center' ? w / 2 : 0) - 4, p[1] - 9, w + 8, 18); c.globalAlpha = 1; } c.fillStyle = o.color || this.col.ink; c.fillText(t, p[0], p[1]); }

  draw() {
    const c = this.ctx, C = this.col; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, this.w, this.hgt); c.fillStyle = C.ground; c.fillRect(0, 0, this.w, this.hgt); if (!this.pat) return;
    this.grid(); c.lineJoin = 'round'; c.lineCap = 'round';
    const seams = new Map(); for (const s of this.pat.seams || []) for (const side of [s.a, s.b]) if (Array.isArray(side)) for (const r of side) for (const e of r.edges) seams.set(`${r.piece}/${e}`, s.id);
    this.words = []; this.homes = new Map(Object.entries(this.pat.pieces).map(([id, pc]) => { const pl = this.place(id), b = G.bounds(this.cutOf(id, pc).map((q) => this.px(G.add(q, pl)))); return [id, b]; }));
    for (const [id, pc] of Object.entries(this.pat.pieces)) this.piece(id, pc, seams);
    if (this.ghost) for (const g of this.ghost) { this.path(g.map((q) => q), true); c.setLineDash([6, 4]); c.strokeStyle = C.seafoam; c.lineWidth = 1.6; c.stroke(); c.setLineDash([]); }
    this.marks.forEach((m) => { const p = this.px(G.add(m.xy, this.place(m.piece))); c.strokeStyle = C.ink; c.fillStyle = C.ground; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], 7, 0, 7); c.fill(); c.stroke(); });
    if (this.marks.length === 2 && this.marks[0].piece === this.marks[1].piece && this.marks[0].join) { this.path(this.marks.map((m) => G.add(m.xy, this.place(m.piece)))); c.setLineDash([2, 5]); c.strokeStyle = C.ink; c.lineWidth = 1.4; c.stroke(); c.setLineDash([]); }
    this.marks.forEach((m, i) => { const p = this.px(G.add(m.xy, this.place(m.piece))); this.say(`mark/${i}`, m.label, [[p[0] + 13, p[1]], [p[0] + 13, p[1] + 20], [p[0] + 13, p[1] - 20]], { rank: 0, box: true, align: 'left', nudge: true }); });
    this.write(); this.holdRing();
  }
  /* A word to be written once every piece is drawn. `at`: places for its middle (its left end, for align 'left'), best first. */
  say(key, text, at, o = {}) { this.words.push({ key, text: String(text), at, size: o.size || 12, pad: o.box ? 4 : 0, ...o }); }
  width(t, size) { const c = this.ctx; c.font = `${size}px ${this.font}`; return c.measureText(t).width; }
  write() {
    const by = new Map(this.words.map((w) => [w.key, w])), r = placeLabels(this.words, (t, size) => this.width(t, size), { line: 1.25, gap: 1, within: { x0: 2, y0: 2, x1: this.w - 2, y1: this.hgt - 2 } }), c = this.ctx;
    for (const l of r.placed) { const w = by.get(l.key), q = l.lines[0]; if (w.box) { c.fillStyle = this.col.ground; c.globalAlpha = 0.82; c.fillRect(l.box.x0, l.box.y0, l.box.x1 - l.box.x0, l.box.y1 - l.box.y0); c.globalAlpha = 1; } this.text(q.text, q.at, { size: q.size, align: w.align === 'left' ? 'left' : 'center', color: w.color }); }
    this.labels = r.placed.map((l) => ({ key: l.key, text: l.text, size: l.size, box: l.box, how: l.how })); this.left = r.dropped;
  }
  /* Where a piece's name can go, in the piece's own cm: its outline and the places inside it, deepest first. Kept until the piece changes. */
  spotsOf(id, pc) { const key = JSON.stringify([pc.points, pc.edges, pc.darts]), k = this.spots.get(id); if (k && k.key === key) return k.v; const poly = M.outlinePoly(pc, 0.1), c = G.polyCentroid(poly), v = { poly, at: [...(G.inPoly(poly, c) ? [c] : []), ...insideSpots(poly, 30)] }; this.spots.set(id, { key, v }); return v; }
  /* The hold, seen: a ring that closes round the corner while the pencil waits, then a heavier one when a handle can be pulled. */
  holdRing() {
    const d = this.drag, c = this.ctx, P = (q) => this.px(G.add(q, this.place(d.piece))); if (!d) return;
    if (d.pull && d.root && d.tip) { const a = P(d.root), b = P(d.tip); c.strokeStyle = this.col.petrol; c.lineWidth = 2; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.beginPath(); c.arc(b[0], b[1], 7, 0, 7); c.fillStyle = this.col.petrol; c.fill(); return; }
    if (!this.hold || this.hold.no) return; const p = P(d.from), t = performance.now() - this.hold.t0 - RING_MS, ready = this.hold.ready; if (t < 0) { this.paint(); return; }
    c.strokeStyle = this.col.petrol; c.lineWidth = ready ? 5 : 3; c.beginPath(); c.arc(p[0], p[1], ready ? 27 : 24, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (ready ? 1 : Math.min(1, t / (HOLD_MS - RING_MS)))); c.stroke(); if (!ready) this.paint();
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
    /* for the words: the piece's outline in px, the lines words keep off, and the places beside a line a word of that line can take */
    const sp = this.spotsOf(id, pc), home = sp.poly.map(P), shy = [...(pc.grain ? [pc.grain.map(P)] : []), ...(pc.lines || []).map((l) => [P(l.a), P(l.b)]), ...(pc.darts || []).map((d) => { const k = M.dartInfo(pc, d); return [P(k.from), P(k.apex), P(k.to)]; })];
    const beside = (a, b, t, size, along = [0.5, 0.25, 0.75]) => { const A = P(a), B = P(b), n = G.perp(G.unit(G.sub(B, A))), far = Math.abs(n[0]) * (this.width(t, size) / 2) + Math.abs(n[1]) * size * 0.65 + 4, up = n[1] > 0 || (n[1] === 0 && n[0] > 0) ? G.mul(n, -far) : G.mul(n, far); return [...along.map((k) => G.add(G.lerp(A, B, k), up)), ...along.map((k) => G.sub(G.lerp(A, B, k), up))]; };
    this.path(this.cutOf(id, pc).map((q) => G.add(q, pl)), true); c.globalAlpha = on ? 0.1 : 0.05; c.fillStyle = C.ink; c.fill(); c.globalAlpha = 1; c.strokeStyle = C.faint; c.lineWidth = 1; c.stroke();
    for (const e of pc.edges) {
      const ch = M.edgeChain(pc, e), sid = seams.get(`${id}/${e.id}`), bad = sid && this.bad.has(sid), mouth = M.isMouth(pc, e.id), sel = on && this.sel.edge === e.id, foc = this.focusSeam && sid === this.focusSeam;
      this.chain(ch, pl); c.setLineDash(mouth ? [3, 4] : bad ? [9, 4] : M.foldEdges(pc).includes(e.id) ? [12, 3, 2, 3] : []); c.strokeStyle = sel ? C.petrol : bad ? C.plum : foc ? C.seafoam : mouth ? C.faint : C.ink; c.lineWidth = sel || foc ? 3.4 : bad ? 2.6 : mouth ? 1 : 1.5; c.stroke(); c.setLineDash([]);
      const o = M.orientation(pc); for (const n of e.notches || []) { const k = G.chainAt(ch, n.at), out = G.mul(G.perp(k.tangent), -o * Math.max(0.5, M.allowanceOf(pc, e))); c.strokeStyle = bad ? C.plum : C.ink; c.lineWidth = 1.6; line(k.point, G.add(k.point, out)); if (M.isMatch(n) && this.s > 5) { const q = P(G.add(k.point, G.mul(G.unit(out), -12 / this.s))); this.say(`${id}/match/${e.id}/${n.id}`, n.id, [q], { rank: 1 }); } }
      const note = this.notes && this.notes.get(`${id}/${e.id}`);                                  // a seam being walked: its length and what it is out by, on both of its edges
      if (note) { const m = G.chainAt(ch, G.chainLength(ch) / 2), a = P(m.point); const wide = this.width(note, 12), x0 = Math.max(6, Math.min(this.w - wide - 6, a[0] - wide / 2)); this.say(`${id}/edge/${e.id}`, note, [[x0, a[1] - 16], [x0, a[1] + 18], [a[0] + 10, a[1] - 12], [a[0] - 10 - wide, a[1] - 12]], { rank: 0, box: true, align: 'left', nudge: true }); }
      else if (sel || (foc && this.s > 5)) { const m = G.chainAt(ch, G.chainLength(ch) / 2), a = P(m.point); this.say(`${id}/edge/${e.id}`, `${M.label(e.id)} ${G.chainLength(ch).toFixed(1)}`, [[a[0] + 10, a[1] - 12], [a[0] + 10, a[1] + 14]], { rank: 0, box: true, align: 'left', nudge: true }); }
    }
    for (const d of pc.darts || []) { const f = M.dartInfo(pc, d); c.strokeStyle = C.dim; c.lineWidth = 1.2; line(f.from, f.apex); line(f.apex, f.to); c.setLineDash([3, 4]); line(f.apex, dartCap(pc, d)); c.setLineDash([]); }
    if (pc.grain) { const [a, b] = pc.grain; c.strokeStyle = C.dim; c.lineWidth = 1.2; line(a, b); for (const [p, q] of [[a, b], [b, a]]) { const u = G.unit(G.sub(p, q)), n = G.perp(u), k = 9 / this.s; line(p, G.add(p, G.add(G.mul(u, -k), G.mul(n, k * 0.4)))); line(p, G.add(p, G.add(G.mul(u, -k), G.mul(n, -k * 0.4)))); } if (G.dist(a, b) * this.s > 90) { const m = P(a[1] < b[1] ? a : b); this.say(`${id}/grain`, 'grain', [[m[0], m[1] - 10], ...beside(a, b, 'grain', 11).slice(1)], { size: 11, color: C.dim, rank: 4, poly: home, shy: shy.slice(1) }); } }
    for (const m of (pc.marks || []).filter((k) => k.kind !== 'drill')) { const k = 5 / this.s; c.strokeStyle = C.dim; line(G.add(m.at, [-k, 0]), G.add(m.at, [k, 0])); line(G.add(m.at, [0, -k]), G.add(m.at, [0, k])); }
    for (const m of drillHoles(pc)) { const q = P(m.at); c.strokeStyle = C.dim; c.lineWidth = 1.2; c.beginPath(); c.arc(q[0], q[1], 4, 0, 7); c.stroke(); c.beginPath(); c.moveTo(q[0] - 7, q[1]); c.lineTo(q[0] + 7, q[1]); c.moveTo(q[0], q[1] - 7); c.lineTo(q[0], q[1] + 7); c.stroke(); if (m.label && this.s > 6) this.say(`${id}/drill/${m.label}/${q.map(Math.round).join()}`, m.label, [[q[0] + 9, q[1] - 6], [q[0] + 9, q[1] + 8]], { size: 11, color: C.dim, align: 'left', rank: 3 }); }
    (pc.lines || []).forEach((l, li) => { const n = G.mul(G.perp(G.unit(G.sub(l.b, l.a))), 2.2 / this.s); c.strokeStyle = C.dim; c.lineWidth = 1; if (l.kind === 'lengthen') { line(G.add(l.a, n), G.add(l.b, n)); line(G.sub(l.a, n), G.sub(l.b, n)); } else { c.setLineDash([10, 4]); line(l.a, l.b); c.setLineDash([]); } if (this.s > 6) { const t = l.kind === 'lengthen' ? 'lengthen / shorten' : 'fold line'; this.say(`${id}/line/${l.id || li}`, t, beside(l.a, l.b, t, 11), { size: 11, color: C.dim, rank: l.kind === 'lengthen' ? 5 : 4, poly: home, shy }); } });
    const f = M.foldEdges(pc)[0]; if (f && this.s > 6) { const ch = M.edgeChain(pc, M.edgeOf(pc, f)), m = P(G.chainAt(ch, G.chainLength(ch) * 0.1).point); this.say(`${id}/fold`, 'fold', [[m[0] + 7, m[1]]], { size: 11, color: C.dim, align: 'left', rank: 4 }); }
    { const name = M.pieceName(this.pat, id), b = this.homes.get(id), at = sp.at.map(P), along = pc.grain ? beside(pc.grain[0], pc.grain[1], name, 14, [0.5, 0.3, 0.7]) : [], cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      this.say(`${id}/name`, name, [at[0] || [cx, cy], ...along, ...at.slice(1)], { size: 14, sizes: [14, 12, 10], color: on ? C.ink : C['ink-2'], rank: 2, poly: home, shy, strict: true, short: 3, near: [[cx, b.y1 + 12], [cx, b.y0 - 12], [b.x1 + 8, cy, 'from'], [b.x0 - 8, cy, 'to']], clear: [...this.homes].filter(([k]) => k !== id).map(([, v]) => v) }); }
    if (this.handles && on) for (const e of pc.edges) if (e.curve) { const all = [pc.points[e.from], ...e.curve, pc.points[e.to]]; c.strokeStyle = C.seafoam; c.lineWidth = 1; for (let i = 0; i + 3 < all.length; i += 3) { line(all[i], all[i + 1]); line(all[i + 3], all[i + 2]); } e.curve.forEach((q, i) => { if (tucked(pc, e, i)) return; const p = P(q); c.beginPath(); if (i % 3 === 2) c.rect(p[0] - 4, p[1] - 4, 8, 8); else c.arc(p[0], p[1], 5, 0, 7); c.fillStyle = C.ground; c.fill(); c.strokeStyle = C.seafoam; c.lineWidth = 1.6; c.stroke(); }); }
    const r = on ? 4 : 2.5; for (const [n, q] of Object.entries(pc.points)) { const p = P(q), hot = this.drag && this.drag.piece === id && this.drag.point === n, s = this.sel.point === n && on; c.fillStyle = hot || s ? C.petrol : on ? C.ink : C.dim; c.beginPath(); c.arc(p[0], p[1], hot ? 8 : s ? 6 : r, 0, 7); c.fill(); if (s && !this.drag) this.say(`${id}/point/${n}`, M.label(n), [[p[0] + 10, p[1] + 14], [p[0] + 10, p[1] - 14]], { size: 11, rank: 0, box: true, align: 'left', nudge: true }); }
  }
}
