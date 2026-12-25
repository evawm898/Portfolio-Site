/* draper/page-trace.js — the "trace" panel of /draper: a photo of a paper pattern piece lying on a gridded cutting mat becomes a
   piece (draper/trace.js has the arithmetic; this file is the hands).

   1. choose a photo. It is read on this device, redrawn at 2000 px at most (which leaves behind where and when it was taken),
      and held only while the page is open: it is not kept with the project, and nothing is sent anywhere.
   2. mark four crossings of the mat's lines that make a rectangle, and say how large it is.
   3. tap more crossings: each is taken to the nearest line, and the fit is said in mm.
   4. the photo is flattened: drawn as the mat lies, with a cm grid over it, so the mat's own lines can be SEEN to land on it.
   5. trace the outline. 6. name it and add the piece.

   The panel has a canvas of its own. Fingers move and zoom the picture; only the pencil (or a mouse) places and moves points.
   While the pencil is down a magnified patch is shown in a corner, because the tip hides what it points at. */
import * as G from './geom.js';
import * as M from './model.js';
import * as T from './steps.js';
import * as X from './trace.js';
import { shrink } from './page-project.js';

const GRAB = 18, MOST = 1600, AREA = 2.2e6;                        // px to pick up a point; the flattened picture's long side and size
const St = { stage: 'photo', photo: null, corners: [], extra: [], w: '', h: '', step: '1', flat: null, pts: [], curve: new Set(), closed: false, bend: false, grain: [], mode: 'outline', name: 'Traced piece', inset: '', said: '', busy: false };
const V = { s: 1, o: [0, 0], fresh: true, ptr: new Map(), gest: null, pen: null, drag: null, at: null };
let cv = null, ctx = null, sayNode = null;

/* ------------------------------------------------------------ what is marked */
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
function rectOf(extra = false) { try { const base = X.rectify({ corners: St.corners, width_cm: num(St.w), height_cm: num(St.h) }); return extra && St.extra.length ? X.rectify({ corners: St.corners, width_cm: num(St.w), height_cm: num(St.h), extra: crossings(base) }) : base; } catch (e) { if (!(e instanceof M.DraperError)) throw e; return null; } }
const stepCm = () => { const s = num(St.step); return s > 0 ? s : 1; };
const crossings = (rect) => St.extra.map((px) => X.snapCrossing(rect, px, stepCm()));
const picture = () => (St.stage === 'trace' ? St.flat.canvas : St.photo && St.photo.bmp);
const size = () => (St.stage === 'trace' ? [St.flat.canvas.width, St.flat.canvas.height] : [St.photo.w, St.photo.h]);
/* the flattened picture's px and the mat's cm */
const toCm = (p) => [St.flat.x0 + p[0] / St.flat.ppc, St.flat.y0 + p[1] / St.flat.ppc], toFlat = (q) => [(q[0] - St.flat.x0) * St.flat.ppc, (q[1] - St.flat.y0) * St.flat.ppc];
const r2 = (q) => [M.round(q[0], 2), M.round(q[1], 2)];
/* the points the pencil can pick up, as places in the picture on show */
function handles() {
  if (St.stage === 'mark') return [...St.corners.map((_, i) => ({ get: () => St.corners[i], set: (p) => { St.corners[i] = p; } })), ...St.extra.map((_, i) => ({ get: () => St.extra[i], set: (p) => { St.extra[i] = p; } }))];
  if (St.stage !== 'trace') return [];
  const list = St.mode === 'grain' ? St.grain : St.pts; return list.map((_, i) => ({ get: () => toFlat(list[i]), set: (p) => { list[i] = r2(toCm(p)); } }));
}
function line() {
  if (St.busy) return 'Reading the photo…';
  if (St.stage === 'photo') return 'Lay the paper piece flat on a cutting mat with a grid. Photograph it from above, as straight down as is comfortable, with the whole piece and the mat\'s lines around it in the picture.';
  if (St.stage === 'mark') {
    const n = St.corners.length;
    if (n < 4) return `With the pencil, tap four crossings of the mat's lines that make a rectangle around the piece, going round it. ${n} of 4. Two fingers zoom; zoom in before tapping.`;
    const rect = rectOf(); if (!rect) return 'Type how large the marked rectangle is: the side between taps 1 and 2 is its width, the side between taps 2 and 3 its height.';
    return `${X.checkGrid(rect, crossings(rect)).say}${St.extra.length ? '' : ' A tap is taken to the nearest line.'}`;
  }
  if (St.mode === 'grain') return St.grain.length < 2 ? `Tap the two ends of the paper's grainline. ${St.grain.length} of 2.` : 'The grainline is drawn. Drag an end to move it.';
  if (!St.closed) return St.pts.length ? `${St.pts.length} point${St.pts.length > 1 ? 's' : ''}. The next stretch is ${St.bend ? 'a curve: tap several points along it' : 'straight: tap its far corner'}.${St.pts.length >= 3 ? ' Tap the first point to close the outline.' : ''}` : 'The grid drawn over the picture should lie on the mat\'s own lines. If it does, tap along the outline of the paper with the pencil: every corner, and several points along every curve.';
  return `The outline is closed: ${St.pts.length} points. Drag a point to move it.`;
}

/* ------------------------------------------------------------ the canvas */
const dpr = () => Math.min(3, globalThis.devicePixelRatio || 1);
const where = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const toPic = (p) => [(p[0] - V.o[0]) / V.s, (p[1] - V.o[1]) / V.s], toScr = (q) => [q[0] * V.s + V.o[0], q[1] * V.s + V.o[1]];
function fit() { const [iw, ih] = size(), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; V.s = Math.min(w / iw, h / ih); V.o = [(w - iw * V.s) / 2, (h - ih * V.s) / 2]; V.fresh = false; }
function zoomAt(p, f) { const [iw, ih] = size(), least = Math.min(cv.clientWidth / iw, cv.clientHeight / ih) * 0.5, s = Math.max(least, Math.min(24, V.s * f)), q = toPic(p); V.s = s; V.o = [p[0] - q[0] * s, p[1] - q[1] * s]; }
function paint() {
  if (!cv || !cv.isConnected) return; const w = cv.clientWidth, h = cv.clientHeight, k = dpr(); if (!w || !h) return;
  if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
  const g = cv.getContext('2d'), img = picture(), css = getComputedStyle(cv), tint = css.getPropertyValue('--color-petrol').trim() || '#3BA7A0', ground = css.getPropertyValue('--color-raised').trim() || '#111';
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = ground; g.fillRect(0, 0, cv.width, cv.height);
  cv.dataset.stage = St.stage; if (!img) return;
  if (V.fresh) fit();
  cv.dataset.s = String(V.s); cv.dataset.ox = String(V.o[0]); cv.dataset.oy = String(V.o[1]); if (St.stage === 'trace') { cv.dataset.x0 = String(St.flat.x0); cv.dataset.y0 = String(St.flat.y0); cv.dataset.ppc = String(St.flat.ppc); }
  g.imageSmoothingEnabled = V.s < 3; g.setTransform(k * V.s, 0, 0, k * V.s, k * V.o[0], k * V.o[1]); g.drawImage(img, 0, 0); g.setTransform(k, 0, 0, k, 0, 0);
  /* a line that shows on any photo: dark underneath, the colour on top */
  const stroke = (pts, colour, wide = 1.5, shut = false) => { if (pts.length < 2) return; for (const [c, lw] of [['rgba(0,0,0,0.55)', wide + 2], [colour, wide]]) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (shut) g.closePath(); g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } };
  const dot = (p, colour, text) => { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 4; g.stroke(); g.strokeStyle = colour; g.lineWidth = 2; g.stroke(); g.beginPath(); g.arc(p[0], p[1], 1.2, 0, 7); g.fillStyle = colour; g.fill(); if (text) { g.font = '600 12px ui-monospace, monospace'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(text, p[0] + 9, p[1] - 7); g.fillStyle = '#fff'; g.fillText(text, p[0] + 9, p[1] - 7); } };
  if (St.stage === 'mark') {
    stroke(St.corners.map(toScr), tint, 1.5, St.corners.length === 4); St.corners.forEach((p, i) => dot(toScr(p), tint, String(i + 1)));
    const rect = rectOf(); St.extra.forEach((p, i) => { const c = rect && crossings(rect)[i]; dot(toScr(p), !c || c.off_mm <= X.LIMIT_MM ? '#fff' : '#ff8a6b', c ? `${c.off_mm.toFixed(1)} mm` : ''); });
  } else {
    const F = St.flat, st = stepCm(), every = st * F.ppc * V.s < 7 ? 5 : 1, x0 = Math.ceil(F.x0 / st) * st, y0 = Math.ceil(F.y0 / st) * st;
    for (let i = 0, x = x0; x <= F.x0 + F.wcm + 1e-9; i++, x = x0 + i * st) { const n = Math.round(x / st), big = n % 5 === 0; if (every > 1 && !big) continue; const a = toScr(toFlat([x, F.y0])), b = toScr(toFlat([x, F.y0 + F.hcm])); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = big ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.4)'; g.lineWidth = big ? 1 : 0.6; g.stroke(); }
    for (let i = 0, y = y0; y <= F.y0 + F.hcm + 1e-9; i++, y = y0 + i * st) { const n = Math.round(y / st), big = n % 5 === 0; if (every > 1 && !big) continue; const a = toScr(toFlat([F.x0, y])), b = toScr(toFlat([F.x0 + F.wcm, y])); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = big ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.4)'; g.lineWidth = big ? 1 : 0.6; g.stroke(); }
    stroke(F.rect.corners_cm.map((q) => toScr(toFlat(q))), 'rgba(255,255,255,0.9)', 1, true);
    if (St.pts.length) {
      let path = St.pts; const n = St.pts.length;
      try { if (n >= 3) { const segs = X.outline(St.pts, [...St.curve].filter((i) => St.closed || i < n - 1)); path = G.chainFlatten(St.closed ? segs : segs.slice(0, n - 1), 0.02); } } catch (e) { if (!(e instanceof M.DraperError)) throw e; }
      stroke(path.map((q) => toScr(toFlat(q))), tint, 2); St.pts.forEach((q, i) => dot(toScr(toFlat(q)), St.curve.has(i) || St.curve.has((i + n - 1) % n) ? '#ffd27a' : tint, i === 0 && !St.closed && n >= 3 ? 'close' : ''));
    }
    if (St.grain.length) { stroke(St.grain.map((q) => toScr(toFlat(q))), '#fff', 1.5); St.grain.forEach((q) => dot(toScr(toFlat(q)), '#fff', 'grain')); }
  }
  /* the patch under the pencil's tip, four times as large as it is drawn (and never smaller than 1.5 screen px to a picture px) */
  if (V.drag && V.at) {
    const B = Math.min(104, h - 12), z = Math.max(V.s * 4, 1.5), q = V.drag.get(), left = V.at[0] > w / 2, bx = left ? 6 : w - B - 6, by = V.at[1] > h / 2 ? 6 : h - B - 6;
    g.save(); g.beginPath(); g.rect(bx, by, B, B); g.clip(); g.fillStyle = ground; g.fillRect(bx, by, B, B); g.imageSmoothingEnabled = z < 3;
    g.setTransform(k * z, 0, 0, k * z, k * (bx + B / 2 - q[0] * z), k * (by + B / 2 - q[1] * z)); g.drawImage(img, 0, 0); g.setTransform(k, 0, 0, k, 0, 0);
    for (const [c, lw] of [['rgba(0,0,0,0.6)', 3], ['#fff', 1]]) { g.beginPath(); g.moveTo(bx, by + B / 2); g.lineTo(bx + B / 2 - 5, by + B / 2); g.moveTo(bx + B / 2 + 5, by + B / 2); g.lineTo(bx + B, by + B / 2); g.moveTo(bx + B / 2, by); g.lineTo(bx + B / 2, by + B / 2 - 5); g.moveTo(bx + B / 2, by + B / 2 + 5); g.lineTo(bx + B / 2, by + B); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); }
    g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(bx + 0.5, by + 0.5, B, B);
  }
}
const soft = () => { if (sayNode) sayNode.textContent = line(); paint(); };

/* a new point where the pencil came down, if this stage takes one: the handle to go on dragging, or null */
function place(p) {
  if (St.stage === 'mark') {
    if (St.corners.length < 4) { St.corners.push(p); return handles()[St.corners.length - 1]; }
    if (!rectOf()) { ctx.status('! Type the width and height of the marked rectangle first.'); return null; }
    St.extra.push(p); return handles()[3 + St.extra.length];
  }
  if (St.mode === 'grain') { if (St.grain.length >= 2) return null; St.grain.push(r2(toCm(p))); return handles()[St.grain.length - 1]; }
  if (St.closed) return null;
  if (St.bend && St.pts.length) St.curve.add(St.pts.length - 1);
  St.pts.push(r2(toCm(p))); return handles()[St.pts.length - 1];
}
function down(e) {
  e.preventDefault(); if (!picture()) return; const p = where(e);
  if (e.pointerType === 'touch') {                                   // fingers move and zoom, and never place a point
    if (V.pen) return; V.ptr.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    if (V.ptr.size === 2) { const [a, b] = [...V.ptr.values()], m = G.lerp(a, b, 0.5); V.gest = { d: Math.max(1, G.dist(a, b)), s: V.s, q: toPic(m) }; }
    return;
  }
  if (V.pen || (e.pointerType === 'mouse' && e.button !== 0)) return;
  V.ptr.clear(); V.gest = null; V.pen = e.pointerId; V.at = p; try { cv.setPointerCapture(e.pointerId); } catch { /* gone already */ }
  const hs = handles(); let best = -1, bd = GRAB; hs.forEach((x, i) => { const d = G.dist(toScr(x.get()), p); if (d < bd) { bd = d; best = i; } });
  if (St.stage === 'trace' && St.mode === 'outline' && !St.closed && best === 0 && St.pts.length >= 3) { St.closed = true; if (St.bend) St.curve.add(St.pts.length - 1); V.drag = null; paint(); return; }
  V.drag = best >= 0 ? hs[best] : place(toPic(p)); paint();
}
function move(e) {
  if (e.pointerType === 'touch') {
    if (!V.ptr.has(e.pointerId)) return; const p = where(e), last = V.ptr.get(e.pointerId); V.ptr.set(e.pointerId, p);
    if (V.gest && V.ptr.size === 2) { const [a, b] = [...V.ptr.values()], m = G.lerp(a, b, 0.5); const [iw, ih] = size(), least = Math.min(cv.clientWidth / iw, cv.clientHeight / ih) * 0.5; V.s = Math.max(least, Math.min(24, (V.gest.s * G.dist(a, b)) / V.gest.d)); V.o = [m[0] - V.gest.q[0] * V.s, m[1] - V.gest.q[1] * V.s]; } else if (V.ptr.size === 1) V.o = G.add(V.o, G.sub(p, last));
    paint(); return;
  }
  if (e.pointerId !== V.pen || !V.drag) return; V.at = where(e); V.drag.set(toPic(V.at)); paint();
}
function up(e) {
  if (e.pointerType === 'touch') { V.ptr.delete(e.pointerId); V.gest = null; return; }
  if (e.pointerId !== V.pen) return; V.pen = null; V.drag = null; V.at = null; ctx.panel();
}
function canvas() {
  if (cv) return cv;
  cv = ctx.h('canvas', { id: 'traceCanvas', 'aria-label': 'The photo. Two fingers move and zoom it; the pencil places points.' });
  cv.style.display = 'block'; cv.style.width = '100%'; cv.style.touchAction = 'none'; cv.style.userSelect = 'none'; cv.style.webkitUserSelect = 'none'; cv.style.webkitTouchCallout = 'none';
  const on = (t, f, o) => cv.addEventListener(t, f, o);
  on('pointerdown', down); on('pointermove', move); on('pointerup', up); on('pointercancel', up);
  on('wheel', (e) => { e.preventDefault(); if (!picture()) return; zoomAt(where(e), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); paint(); }, { passive: false });
  for (const t of ['contextmenu', 'gesturestart', 'touchstart', 'touchmove', 'dblclick', 'selectstart']) on(t, (e) => e.preventDefault(), { passive: false });
  new ResizeObserver(() => paint()).observe(cv);
  return cv;
}

/* ------------------------------------------------------------ the photo, and the photo flattened */
async function choose(file) {
  if (!file) return; St.busy = true; ctx.panel();
  try {
    const small = await shrink(file, 2000), bmp = await createImageBitmap(new Blob([small.bytes], { type: small.type }));
    if (St.photo) St.photo.bmp.close();
    Object.assign(St, { photo: { bmp, w: bmp.width, h: bmp.height }, stage: 'mark', corners: [], extra: [], flat: null, pts: [], curve: new Set(), closed: false, grain: [], mode: 'outline', said: '' }); V.fresh = true;
    ctx.status('The photo is on this device only, and is not kept with the project.');
  } catch { ctx.status('! That file could not be read as a picture.'); } finally { St.busy = false; ctx.panel(); }
}
/* The mat as it lies: every px of the new picture is looked up in the photo (between its four nearest px). */
function flatten() {
  const base = rectOf(); if (!base) return ctx.status('! Mark four crossings and type the size of the rectangle they make.');
  const check = X.checkGrid(base, crossings(base)), rect = check.ok ? rectOf(true) : base, { w, h } = St.photo, big = Math.max(rect.width_cm, rect.height_cm);
  /* how much of the mat: all of the photo that is in front of the camera, but no further than 1.5 rectangles from the marked one */
  const mid = rect.toPx([rect.width_cm / 2, rect.height_cm / 2]), sign = Math.sign(rect.H[6] * mid[0] + rect.H[7] * mid[1] + rect.H[8]), rim = []; let all = true;
  for (let i = 0; i <= 8; i++) for (const p of [[(w * i) / 8, 0], [(w * i) / 8, h], [0, (h * i) / 8], [w, (h * i) / 8]]) { if (Math.sign(rect.H[6] * p[0] + rect.H[7] * p[1] + rect.H[8]) === sign) rim.push(rect.toCm(p)); else all = false; }
  const lim = { x0: -1.5 * big, y0: -1.5 * big, x1: rect.width_cm + 1.5 * big, y1: rect.height_cm + 1.5 * big }, b = all && rim.length ? G.bounds(rim) : lim;
  const x0 = Math.floor(Math.max(lim.x0, Math.min(b.x0, 0))), y0 = Math.floor(Math.max(lim.y0, Math.min(b.y0, 0))), x1 = Math.ceil(Math.min(lim.x1, Math.max(b.x1, rect.width_cm))), y1 = Math.ceil(Math.min(lim.y1, Math.max(b.y1, rect.height_cm))), wcm = x1 - x0, hcm = y1 - y0;
  const c = [rect.width_cm / 2, rect.height_cm / 2], own = Math.max(G.dist(rect.toPx(c), rect.toPx([c[0] + 1, c[1]])), G.dist(rect.toPx(c), rect.toPx([c[0], c[1] + 1])));   // the photo's px to a cm, in the middle
  const ppc = Math.min(own, MOST / Math.max(wcm, hcm), Math.sqrt(AREA / (wcm * hcm))), W = Math.max(2, Math.round(wcm * ppc)), Hh = Math.max(2, Math.round(hcm * ppc));
  const src = document.createElement('canvas'); src.width = w; src.height = h; const sg = src.getContext('2d', { willReadFrequently: true }); sg.drawImage(St.photo.bmp, 0, 0); const S = sg.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = W; out.height = Hh; const og = out.getContext('2d'), img = og.createImageData(W, Hh), D = img.data, B = rect.back;
  for (let y = 0, k = 0; y < Hh; y++) {
    const cy = y0 + (y + 0.5) / ppc;
    for (let x = 0; x < W; x++, k += 4) {
      const cx = x0 + (x + 0.5) / ppc, ww = B[6] * cx + B[7] * cy + B[8], u = (B[0] * cx + B[1] * cy + B[2]) / ww - 0.5, v = (B[3] * cx + B[4] * cy + B[5]) / ww - 0.5;
      if (!(u >= 0 && v >= 0 && u < w - 1 && v < h - 1)) { D[k] = D[k + 1] = D[k + 2] = 38; D[k + 3] = 255; continue; }
      const ix = u | 0, iy = v | 0, fx = u - ix, fy = v - iy, a = (iy * w + ix) * 4, bb = a + 4, cc = a + w * 4, dd = cc + 4, wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      D[k] = S[a] * wa + S[bb] * wb + S[cc] * wc + S[dd] * wd; D[k + 1] = S[a + 1] * wa + S[bb + 1] * wb + S[cc + 1] * wc + S[dd + 1] * wd; D[k + 2] = S[a + 2] * wa + S[bb + 2] * wb + S[cc + 2] * wc + S[dd + 2] * wd; D[k + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  Object.assign(St, { flat: { canvas: out, ppc: W / wcm, x0, y0, wcm, hcm, rect, check }, stage: 'trace', pts: [], curve: new Set(), closed: false, grain: [], mode: 'outline', said: '' }); V.fresh = true;
  ctx.status(check.checked ? check.say : 'The fit was not checked. Look at the grid drawn over the picture: it should lie on the mat\'s lines everywhere.'); ctx.panel(); return null;
}

/* ------------------------------------------------------------ the piece */
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'traced';
async function addPiece() {
  const S = ctx.S, name = St.name.trim() || 'Traced piece', inside = St.inset === '' ? 0 : num(St.inset);
  if (!St.closed) return ctx.status('! Close the outline first: tap its first point again.');
  if (!(inside >= 0)) return ctx.status('! The seam allowance the paper includes is a number of cm, or empty.');
  const live = !!T.OPS['traced-piece'], pat = live ? S.pat : M.emptyPattern(name), id = M.freePiece(pat, slug(name));
  const step = { op: 'traced-piece', piece: id, points: St.pts.map(r2), ...(St.curve.size ? { curve: [...St.curve].sort((a, b) => a - b).map(String) } : {}), name, ...(St.grain.length === 2 ? { grain: St.grain.map(r2) } : { long: St.flat.rect.long }), ...(inside > 0 ? { inset: inside } : {}) };
  const { op, ...args } = step, done = ctx.attempt(() => X.tracedPiece(pat, args)); if (!done) return null;
  const said = `${name} is in the pattern. ${done.report.notes.join(' ')}`;
  Object.assign(St, { pts: [], curve: new Set(), closed: false, grain: [], mode: 'outline', said });
  if (live) ctx.act(step, said, done); else await ctx.start(done.pattern, said);
  ctx.panel(); return op;
}

export default {
  id: 'trace', title: 'trace',
  panel(c) {
    ctx = c; const { h, button, field } = c, out = [h('h2', {}, 'Trace a paper piece from a photo')];
    const file = h('label', { class: 'dp-file' }, St.photo ? 'another photo' : 'choose a photo', h('input', { type: 'file', id: 'tracePhoto', accept: 'image/*', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; choose(f); } }));
    const number = (label, id, key, hint) => field(label, h('input', { type: 'number', inputmode: 'decimal', step: '0.1', min: 0, id, value: St[key], placeholder: hint, oninput: (e) => { St[key] = e.target.value; soft(); } }));
    sayNode = h('p', { class: 'dp-say', id: 'traceSay' }, line()); out.push(sayNode);
    if (St.stage === 'photo') { out.push(h('div', { class: 'dp-row' }, file), h('p', { class: 'dp-note' }, 'The photo stays on this device. It is redrawn smaller, which leaves behind where and when it was taken, and it is not kept with the project: only the traced piece is.')); return out; }
    const pad = canvas(); pad.style.height = `${Math.round(Math.max(180, Math.min(440, globalThis.innerHeight * 0.3)))}px`; out.push(pad); requestAnimationFrame(paint);
    const whole = button('whole picture', () => { V.fresh = true; paint(); }, { id: 'traceFit' });
    if (St.stage === 'mark') {
      out.push(h('div', { class: 'dp-row' }, button('undo point', () => { if (St.extra.length) St.extra.pop(); else St.corners.pop(); c.panel(); }, { id: 'traceUndo', off: !St.corners.length }), whole, file));
      out.push(h('div', { class: 'dp-pair' }, number('Width of the rectangle, cm (taps 1 to 2)', 'traceW', 'w', '30'), number('Height, cm', 'traceH', 'h', '45')), number('The mat has a line every … cm', 'traceStep', 'step', '1'));
      out.push(h('div', { class: 'dp-row' }, button('flatten the photo', () => flatten(), { go: true, id: 'traceFlatten', off: St.corners.length < 4 })));
      out.push(h('p', { class: 'dp-note' }, 'Mark a rectangle that goes round the whole piece if the mat allows it: a point outside the rectangle is less sure than one inside. After the four corners, tap a few more crossings anywhere on the mat; each says how far the grid is off there, and all of them are used.'));
      return out;
    }
    const outlineMode = St.mode === 'outline';
    out.push(h('div', { class: 'dp-row' },
      outlineMode && !St.closed && button(St.bend ? 'next: curve' : 'next: straight', () => { St.bend = !St.bend; c.panel(); }, { id: 'traceBend' }),
      button('undo point', () => { if (St.mode === 'grain') St.grain.pop(); else if (St.closed) { St.closed = false; St.curve.delete(St.pts.length - 1); } else { St.pts.pop(); St.curve.delete(St.pts.length - 1); St.curve.delete(St.pts.length); } c.panel(); }, { id: 'traceUndo', off: !(St.mode === 'grain' ? St.grain.length : St.pts.length) }),
      outlineMode && !St.closed && button('close the outline', () => { St.closed = true; if (St.bend) St.curve.add(St.pts.length - 1); c.panel(); }, { id: 'traceClose', off: St.pts.length < 3 }),
      button(outlineMode ? 'draw the grainline' : 'back to the outline', () => { St.mode = outlineMode ? 'grain' : 'outline'; c.panel(); }, { id: 'traceGrain' }), whole));
    out.push(field('Name of the piece', h('input', { type: 'text', id: 'traceName', value: St.name, oninput: (e) => { St.name = e.target.value; } })), number('The paper includes a seam allowance of … cm (empty: none, the traced line is the stitching line)', 'traceInset', 'inset', ''));
    out.push(h('p', { class: 'dp-note', id: 'traceGrainNote' }, St.grain.length === 2 ? 'The grainline is the one drawn.' : `No grainline is drawn: it will be ASSUMED to run along the ${St.flat.rect.long === 'y' ? 'height' : 'width'} of the marked rectangle, and the piece says so.`));
    out.push(h('div', { class: 'dp-row' }, button('add the piece', () => addPiece(), { go: true, id: 'traceAdd', off: !St.closed }), button('back to the corners', () => { St.stage = 'mark'; V.fresh = true; c.panel(); }, { id: 'traceBack' }), file));
    if (St.said) out.push(h('p', { class: 'dp-say', id: 'traceSaid' }, St.said));
    return out;
  },
};
