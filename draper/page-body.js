/* draper/page-body.js — the "body" tab: a body to draw a style line on, and the line turned into steps on the pattern.

   The body is drawn from the block's measurements (draper/body.js; the PLACEHOLDER body when the block has none), or it is a
   scan opened from a file on this device. The block is laid on it by height and girth: approximate, and the tab says so.
   PENCIL: draws the line on the body. FINGERS (and the mouse): turn and zoom the body; they never draw.
   The line is shown as the pieces it will make (the dashed outlines on the pattern, and in words); "use this line" does the
   steps through the page, so undo takes them back. Reference pictures are shown beside the body from the device's own
   memory: they are not stored with the project and go nowhere. With no 3D on the device the body is drawn flat, from the
   front, the back or the side, and the line is drawn on that. */
import * as G from './geom.js';
import * as M from './model.js';
import * as B from './body.js';
import * as L from './styleline.js';
import { cutLine } from './ops.js';

const FLAT = 'draper.body.flat', LOOKS = ['front', 'back', 'side'], STEP = 0.4;         // cm between two points of the line
const K = { body: null, key: '', maps: null, marks: [], scan: null, units: '', up: '', turned: false, levels: {}, look: 'front', line: [], plan: null, planFor: null, pics: [], said: '', no3d: false, cache: null };
let ctx, pad, cv3, cv2, three = null, loading = null, pen = null, sayNode = null;
const dpr = () => Math.min(2, globalThis.devicePixelRatio || 1);
const flatWanted = () => !!ctx.local.get(FLAT, false), in3d = () => !!three && !flatWanted() && !K.no3d, cvNow = () => (in3d() ? cv3 : cv2);
const colours = () => { const css = getComputedStyle(pad), c = (n, d) => css.getPropertyValue(`--color-${n}`).trim() || d; return { ground: c('raised', '#0c0e0e'), body: c('dim', '#8b9494'), shade: c('line', '#232727'), mark: c('ink', '#e9ecec'), soft: c('faint', '#565f5f'), draw: c('petrol', '#2fa3a3'), bad: c('plum', '#a98cc8'), point: c('seafoam', '#6fb7ae') }; };
const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); const n = m ? parseInt(m[1], 16) : 0x808080; return [n >> 16, (n >> 8) & 255, n & 255]; };

/* ------------------------------------------------------------ the body in hand */
function measurements() { const m = ctx.S.pr.block.pattern.measurements || {}; return ['bust', 'waist'].every((k) => Number(m[k]) > 0) ? { units: 'cm', values: m, source: 'the block' } : B.PLACEHOLDER; }
function ensureBody() {
  const block = ctx.S.pr.block.pattern, key = K.scan ? JSON.stringify(['scan', K.scan.name, K.scan.mesh.index.length, K.units, K.up, K.turned, K.levels]) : JSON.stringify(measurements());
  if (key !== K.key || !K.body) {
    K.key = key; K.cache = null; K.line = []; K.plan = null;
    try { K.body = K.scan && K.units && K.up ? B.fromScan(K.scan.mesh, { units: K.units, up: K.up, turned: K.turned, levels: K.levels }) : B.fromMeasurements(measurements()); if (K.scan && !(K.units && K.up) && !K.said) K.said = 'Say the units of the scan and which way is up; until then the body from the measurements is shown.'; }
    catch (e) { if (!(e instanceof M.DraperError)) throw e; K.said = `! ${e.message}`; K.body = B.fromMeasurements(B.PLACEHOLDER); }
    if (three) three.setBody(K.body.mesh);
  }
  K.maps = B.blockMap(K.body, block); K.marks = B.landmarks(K.body, block, K.maps);
  if (K.line.length > 1 && K.planFor !== ctx.S.pat) replan();
}
function replan() { K.planFor = ctx.S.pat; K.plan = K.line.length > 1 ? L.plan(ctx.S.pat, K.body, K.line, { block: ctx.S.pr.block.pattern }) : null; }
/* a point of a line, lifted a little off the body so the body does not hide it */
const lift = (P, by = 0.25) => { const c = K.body.axis(P[1]), d = G.unit([P[0] - c[0], P[2] - c[1]]); return [P[0] + d[0] * by, P[1], P[2] + d[1] * by]; };

/* ------------------------------------------------------------ flat views: the body from the front, the back or the side */
const LOOK = { front: { u: (P) => P[0], depth: (P) => P[2], ray: (u, y) => ({ o: [u, y, 1000], d: [0, 0, -1] }) }, back: { u: (P) => -P[0], depth: (P) => -P[2], ray: (u, y) => ({ o: [-u, y, -1000], d: [0, 0, 1] }) }, side: { u: (P) => -P[2], depth: (P) => P[0], ray: (u, y) => ({ o: [1000, y, -u], d: [-1, 0, 0] }) } };
function flatView() {
  const V = LOOK[K.look], P = K.body.mesh.positions, w = cv2.clientWidth, h = cv2.clientHeight; let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { const u = V.u([P[i], P[i + 1], P[i + 2]]); if (u < u0) u0 = u; if (u > u1) u1 = u; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; }
  const s = Math.min(w / (u1 - u0 + 6), h / (y1 - y0 + 6)), ox = w / 2 - ((u0 + u1) / 2) * s, oy = h / 2 + ((y0 + y1) / 2) * s;
  return { V, s, ox, oy, to: (Q) => [ox + V.u(Q) * s, oy - Q[1] * s], ray: (x, y) => V.ray((x - ox) / s, (oy - y) / s), seen: (Q) => V.depth(Q) - (K.look === 'side' ? 0 : K.body.axis(Q[1])[1] * (K.look === 'front' ? 1 : -1)) > -0.6 };
}
/* the triangles of the body as this view sees them, far ones first; a large scan is drawn from a share of its triangles */
function flatTriangles() {
  if (K.cache && K.cache.look === K.look && K.cache.body === K.body) return K.cache.tris;
  const V = LOOK[K.look], P = K.body.mesh.positions, I = K.body.mesh.index, T = I.length / 3, every = Math.max(1, Math.ceil(T / 40000)), tris = [], at = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  for (let t = 0; t < T; t += every) { const a = at(I[3 * t]), b = at(I[3 * t + 1]), c = at(I[3 * t + 2]), ua = [V.u(a), a[1], V.depth(a)], ub = [V.u(b), b[1], V.depth(b)], uc = [V.u(c), c[1], V.depth(c)], e1 = [ub[0] - ua[0], ub[1] - ua[1], ub[2] - ua[2]], e2 = [uc[0] - ua[0], uc[1] - ua[1], uc[2] - ua[2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], len = Math.hypot(...n) || 1; tris.push({ p: [ua, ub, uc], z: (ua[2] + ub[2] + uc[2]) / 3, lit: Math.abs(n[2] * 0.85 + n[1] * 0.3 - n[0] * 0.25) / len }); }
  tris.sort((p, q) => p.z - q.z); K.cache = { look: K.look, body: K.body, tris }; return tris;
}
function paintFlat() {
  if (!cv2 || !cv2.isConnected || !K.body) return; const w = cv2.clientWidth, h = cv2.clientHeight, k = dpr(); if (!w || !h) return;
  if (cv2.width !== Math.round(w * k) || cv2.height !== Math.round(h * k)) { cv2.width = Math.round(w * k); cv2.height = Math.round(h * k); }
  const g = cv2.getContext('2d'), C = colours(), F = flatView(), lo = rgb(C.shade), hi = rgb(C.body);
  g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = C.ground; g.fillRect(0, 0, w, h);
  for (const t of flatTriangles()) { const m = Math.min(1, 0.15 + t.lit), col = `rgb(${lo.map((c, i) => Math.round(c + (hi[i] - c) * m)).join(',')})`; g.beginPath(); t.p.forEach((q, i) => { const x = F.ox + q[0] * F.s, y = F.oy - q[1] * F.s; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.6; g.fill(); g.stroke(); }
  const stroke = (pts, colour, wide) => { g.beginPath(); let on = false; for (const Q of pts) { if (!F.seen(Q)) { on = false; continue; } const p = F.to(Q); if (on) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); on = true; } g.strokeStyle = colour; g.lineWidth = wide; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); };
  for (const m of K.marks) { if (m.pts.length === 1) { if (F.seen(m.pts[0])) { const p = F.to(m.pts[0]); g.beginPath(); g.arc(p[0], p[1], 3, 0, 7); g.fillStyle = C.point; g.fill(); } } else stroke(m.pts, C.mark, 1.2); }
  if (K.line.length > 1) stroke(K.line, K.plan && !K.plan.ok ? C.bad : C.draw, 2.6);
}
function show() {
  if (!K.body) return;
  if (in3d()) { const C = colours(); three.setLines([...K.marks.map((m) => ({ pts: m.pts.map((P) => lift(P)), colour: m.pts.length === 1 ? C.point : C.mark })), ...(K.line.length > 1 ? [{ pts: K.line.map((P) => lift(P, 0.4)), colour: K.plan && !K.plan.ok ? C.bad : C.draw }, { pts: K.line.map((P) => lift(P, 0.45)), colour: K.plan && !K.plan.ok ? C.bad : C.draw, dot: 4 }] : [])]); } else paintFlat();
}

/* ------------------------------------------------------------ the hands */
const where = (e) => { const r = cvNow().getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const rayAt = (p) => (in3d() ? three.ray(p[0], p[1]) : flatView().ray(p[0], p[1]));
function addPoint(e) { const r = rayAt(where(e)), at = B.hit(K.body, r.o, r.d); if (!at) return; const last = K.line[K.line.length - 1]; if (!last || Math.hypot(at.point[0] - last[0], at.point[1] - last[1], at.point[2] - last[2]) >= STEP) { K.line.push(at.point); show(); } }
/* The pencil draws; a finger or the mouse is left to turn the body (in 3D), and does nothing while the pencil is down. */
function down(e) {
  if (e.pointerType !== 'pen') { if (pen != null) e.stopImmediatePropagation(); return; }
  e.preventDefault(); e.stopImmediatePropagation(); if (pen != null || !K.body) return; pen = e.pointerId; try { e.currentTarget.setPointerCapture(pen); } catch { /* the pencil lifted already */ }
  K.line = []; K.plan = null; if (sayNode) sayNode.textContent = 'Drawing…'; addPoint(e);
}
function move(e) { if (e.pointerId !== pen) return; e.preventDefault(); e.stopImmediatePropagation(); for (const x of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) addPoint(x.clientX != null ? x : e); }
function up(e) { if (e.pointerId !== pen) return; e.stopImmediatePropagation(); pen = null; replan(); ctx.panel(); }
function canvas(id, label) {
  const c = ctx.h('canvas', { id, 'aria-label': label }); Object.assign(c.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', webkitTouchCallout: 'none' });
  const on = (t, f, o) => c.addEventListener(t, f, o); on('pointerdown', down); on('pointermove', move); on('pointerup', up); on('pointercancel', up);
  for (const t of ['contextmenu', 'gesturestart', 'dblclick', 'selectstart']) on(t, (e) => e.preventDefault(), { passive: false });
  return c;
}
function makePad() {
  if (pad) return pad;
  pad = ctx.h('div', { id: 'bodyPad' }); Object.assign(pad.style, { position: 'relative', flex: '1 1 240px', minWidth: '0' });
  cv2 = canvas('bodyFlat', 'The body, drawn flat. The pencil draws a style line on it.'); cv3 = canvas('body3d', 'The body. Fingers turn and zoom it; the pencil draws a style line on it.');
  new ResizeObserver(() => { if (in3d()) three.resize(); else paintFlat(); }).observe(pad);
  /* for the checks: where a point of the body is on the screen, and where a place on a block piece is on the body */
  pad.draperBody = { mode: () => (in3d() ? '3d' : 'flat'), screen: (P) => { const r = cvNow().getBoundingClientRect(), p = in3d() ? three.project(P) : flatView().to(P); return [r.left + p[0], r.top + p[1]]; }, onBody: (role, q, hand) => K.maps[role] && K.maps[role].toBody(q, hand), line: () => K.line.length, plan: () => K.plan && { ok: K.plan.ok, why: K.plan.why, lines: K.plan.lines, text: K.plan.text } };
  return pad;
}
/* three.js is asked for once, and only here. Without WebGL the flat drawing stays. */
function want3d() {
  if (three || loading || K.no3d || flatWanted()) return;
  loading = import('./body-view3d.js').then((m) => { three = m.make(cv3, colours()); three.setBody(K.body.mesh); }).catch(() => { K.no3d = true; }).finally(() => { loading = null; if (pad && pad.isConnected) ctx.panel(); });
}

/* ------------------------------------------------------------ files: a scan, and pictures to look at */
function readScan(file) {
  if (!file) return; const r = new FileReader();
  r.onerror = () => { K.said = '! That file could not be read.'; ctx.panel(); };
  r.onload = () => { try { const mesh = B.parseMesh(r.result, file.name); K.scan = { mesh, name: file.name }; K.units = ''; K.up = ''; K.turned = false; K.levels = {}; K.key = ''; K.said = `${file.name}: ${mesh.kind}, ${mesh.index.length / 3} triangles. It stays on this device. Say its units and which way is up.`; } catch (e) { if (!(e instanceof M.DraperError)) throw e; K.said = `! ${e.message}`; } ctx.panel(); };
  r.readAsArrayBuffer(file);
}
function addPictures(files) { for (const f of files) { if (!/^image\//.test(f.type)) continue; K.pics.push({ name: f.name, url: URL.createObjectURL(f) }); } ctx.panel(); }
function dropPicture(i) { const [p] = K.pics.splice(i, 1); if (p) URL.revokeObjectURL(p.url); ctx.panel(); }

function useLine() {
  const plan = K.plan; if (!plan || !plan.ok) return; if (ctx.S.ro) { ctx.status('! This tab is read-only: the line was not used.'); return; }
  K.line = []; K.plan = null; const ran = ctx.attempt(() => { for (const s of plan.steps) ctx.act(s, null); return true; });
  if (ran) { K.said = `Done: ${plan.cuts.map((c) => `${c.titles.join(' and ')}, seam "${M.label(c.seam)}"`).join('; ')}. Undo takes it back, one step at a time (${plan.steps.length} steps).`; ctx.status(`${plan.cuts.map((c) => c.titles.join(' and ')).join('; ')}. ${ctx.seamsPass()}`); } else K.said = '! The line could not be used; the pattern is as it was.';
  ctx.panel();
}

export default {
  id: 'body', title: 'body',
  panel(c) {
    ctx = c; const { h, button, field, pick } = c, out = [], redraw = () => c.panel();
    makePad(); ensureBody(); want3d();
    const body = K.body, rep = B.reportLines(body), three3 = in3d(), plan = K.plan;
    out.push(h('h2', {}, 'Draw a style line on the body'));
    out.push(h('p', { class: 'dp-note', id: 'bodySource' }, body.source === 'scan' ? `The body is the scan ${K.scan.name}. It stays on this device.` : body.placeholder ? 'PLACEHOLDER body: round numbers for testing, not anyone\'s. The block has no measurements of its own.' : `The body is drawn from the block's measurements${rep.placeholder.length ? `; ${rep.placeholder.length} it does not have are PLACEHOLDER values` : ''}. ${rep.assumed.length} things about it were not measured and are assumed (listed below).`));
    /* the body, and the pictures beside it */
    const tall = Math.round(Math.max(210, Math.min(480, globalThis.innerHeight * 0.38))), wrap = h('div', { id: 'bodyWrap' }); Object.assign(wrap.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-start' });
    pad.style.height = `${tall}px`; pad.replaceChildren(three3 ? cv3 : cv2); wrap.append(pad);
    if (K.pics.length) { const side = h('div', { id: 'bodyPics' }); Object.assign(side.style, { flex: '0 1 150px', display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: `${tall}px`, overflowY: 'auto' }); K.pics.forEach((p, i) => { const url = p.url, img = h('img', { src: url, alt: `Reference picture ${i + 1}: ${p.name}` }); Object.assign(img.style, { display: 'block', width: '100%', minWidth: '90px', flex: '1 1 90px', objectFit: 'contain' }); side.append(img); }); wrap.append(side); }
    out.push(wrap);
    out.push(h('div', { class: 'dp-row' }, ...LOOKS.map((k) => button(k, () => { K.look = k; if (in3d()) three.turn(k); else paintFlat(); redraw(); }, { id: `bodyLook-${k}` })),
      h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', id: 'bodyFlatOn', checked: !three3, disabled: K.no3d, onchange: (e) => { c.local.set(FLAT, e.target.checked); redraw(); } }), ' flat drawing')));
    const hint = three3 ? 'The pencil draws a line on the body. Fingers turn and zoom it.' : `${K.no3d ? 'This device gives no 3D, so the body is drawn flat. ' : ''}The body from the ${K.look}. The pencil draws a line on it.`;
    const text = plan ? (plan.ok ? plan.text : `! ${plan.why}`) : K.said || `${hint} Draw from one edge of a piece to another: from the shoulder or the armhole over the bust point down to the waist dart makes a princess seam. The block lies on the body by height and girth, which is approximate: check the pieces before using the line.`;
    sayNode = h('p', { class: `dp-say${plan && !plan.ok ? ' dp-say--bad' : ''}`, id: 'bodySay', role: 'status' }, text); out.push(sayNode);
    if (plan && plan.ok) out.push(h('p', { class: 'dp-note', id: 'bodySteps' }, `The dashed outlines on the pattern are the pieces it will make. Steps:\n${plan.lines.join('\n')}`));
    out.push(h('div', { class: 'dp-row' }, button('use this line', useLine, { go: true, id: 'bodyUse', off: !(plan && plan.ok) }), button('clear the line', () => { K.line = []; K.plan = null; K.said = ''; redraw(); }, { id: 'bodyClear', off: !K.line.length })));
    if (K.maps.notes.length > 1 || !(K.maps.front || K.maps.back)) out.push(h('p', { class: 'dp-note', id: 'bodyMapNotes' }, K.maps.notes.slice(1).join(' ')));

    /* what the body is made from */
    const bp = K.maps.front && ctx.S.pr.block.pattern.pieces[K.maps.front.piece].points.bust_point, at = bp && K.maps.front.toBody(bp), span = body.values && body.values.bust_span;
    const list = (title, lines) => (lines.length ? [h('p', { class: 'dp-lead' }, title), h('p', { class: 'dp-note' }, lines.join('\n'))] : []);
    out.push(h('h2', {}, 'What the body is made from'), h('div', { id: 'bodyReport' }, ...list('Measured, kept as given', rep.measured), ...list('PLACEHOLDER values', rep.placeholder), ...list('Not measured: assumed', rep.assumed), ...list('Worked out', rep.worked),
      at && span ? h('p', { class: 'dp-note', id: 'bodyBust' }, `The block's bust point lands ${Math.abs(at[0]).toFixed(1)} cm to the side of the centre front on this body; half the bust span is ${(span / 2).toFixed(1)} cm.`) : null));

    /* a scan */
    out.push(h('h2', {}, 'A scan of the body'), h('p', { class: 'dp-note' }, 'An OBJ or STL file. It is read on this device and is not stored with the project or sent anywhere.'));
    out.push(h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, K.scan ? 'another scan' : 'choose a scan', h('input', { type: 'file', id: 'bodyScan', accept: '.obj,.stl,model/obj,model/stl', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; readScan(f); } })), K.scan ? button('back to the measurements', () => { K.scan = null; K.key = ''; K.said = ''; redraw(); }, { id: 'bodyNoScan' }) : null));
    if (K.scan) {
      out.push(pick('Units of the scan', [['', 'choose'], ...Object.keys(B.UNITS).map((u) => [u, u])], K.units, (v) => { K.units = v; K.said = ''; redraw(); }, 'bodyUnits'), pick('Which axis points up', [['', 'choose'], ['y', 'y'], ['z', 'z']], K.up, (v) => { K.up = v; K.said = ''; redraw(); }, 'bodyUp'),
        h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', id: 'bodyTurned', checked: K.turned, onchange: (e) => { K.turned = e.target.checked; redraw(); } }), ' the scan faces away: turn it round'));
      if (body.source === 'scan') { out.push(h('p', { class: 'dp-note' }, 'Heights above the lowest point of the scan, cm. Each starts as a share of the scan\'s height, which is a guess: type the real ones.'));
        for (const k of ['waist', 'bust', 'underarm', 'shoulder_tip', 'cf_neck', 'cb_neck', 'neck_point']) out.push(field(`${M.label(k)}${K.levels[k] ? '' : ' (guessed)'}`, h('input', { type: 'number', inputmode: 'decimal', step: '0.5', id: `bodyLevel-${k}`, value: Math.round(body.levels[k] * 10) / 10, onchange: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) K.levels = { ...K.levels, [k]: v }; redraw(); } }))); }
    }

    /* pictures to look at */
    out.push(h('h2', {}, 'Reference pictures'), h('p', { class: 'dp-note' }, 'Shown beside the body while this page is open. They are not stored with the project and go nowhere.'));
    out.push(h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, 'add pictures', h('input', { type: 'file', id: 'bodyPicsIn', accept: 'image/*', multiple: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; addPictures(fs); } })), ...K.pics.map((p, i) => button(`remove ${i + 1}`, () => dropPicture(i), { id: `bodyPicDrop-${i}` }))));

    /* after the page has drawn: the canvas, and the pieces the line will make as dashed outlines on the pattern */
    requestAnimationFrame(() => { if (!pad.isConnected) return; if (in3d()) three.resize(); show(); const v = c.view(); if (v && plan && plan.ok) v.set({ ghost: plan.changed.map((id) => cutLine(plan.pattern.pieces[id], 0.03).map((q) => G.add(q, plan.pattern.pieces[id].place || [0, 0]))) }); });
    return out.flat().filter(Boolean);
  },
};
