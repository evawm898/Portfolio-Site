/* draper/page-capture.js — the "fabric" tab: a fabric card from tests done at the table (draper/capture.js).

   PRIVATE. A photo or a video chosen here is opened on this device only, as a picture in this page's memory. It is not kept, not
   put in the project and sent nowhere; the only thing read from it is where the user taps. The numbers typed are kept in this
   browser under 'draper.capture', and the cards made under 'draper.cards', so that a reload loses nothing. */
import * as M from './model.js';
import * as K from './capture.js';
import { ROLES } from './project.js';
import { bundle } from './sim/card.js';

const KEY = 'draper.capture', CARDS_KEY = 'draper.cards', MOST = 2000;
const EMPTY = { name: '', kind: 'woven', role: 'main', grams: '', len: '', wid: '', method: 'hand', loadGrams: '', strip: '', marked: '', warpPulled: '', warpAfter: '', weftPulled: '', weftAfter: '', bendWarp: '', bendWeft: '', bendHow: { warp: 'typed', weft: 'typed' }, overhang: '', refLen: '', drape: '', drapeHow: 'typed', sample: '', disc: '', friction: '', thickness: '', flags: {} };
/* What the tab remembers while the page is open. taps are in the picture's own pixels. */
const C = { form: null, pic: null, video: null, test: 'bend', dir: 'warp', taps: {}, outline: [], finger: false, made: null, error: '', read: null };
const BEND_TAPS = [['table', 'T', 'a point on the table top, back from the edge'], ['edge', 'E', 'the table edge, where the strip leaves it'], ['tip', 'P', 'the tip of the strip'], ['refA', '1', 'one end of the known length'], ['refB', '2', 'its other end']];
const DRAPE_TAPS = [['refA', '1', 'one end of the known length'], ['refB', '2', 'its other end']];
let ctx = null, cv = null, down = null, sayNode = null, soft = () => {};
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1), safe = (fn) => { try { return fn(); } catch (e) { if (!(e instanceof M.DraperError)) throw e; return { error: e.message }; } };

/* ------------------------------------------------------------ the picture */
const nextTap = () => { const list = C.test === 'bend' ? BEND_TAPS : DRAPE_TAPS; return list.find(([k]) => !C.taps[k]) || null; };
function tapLine() {
  if (!C.pic) return C.video ? 'Move the video to a frame where the strip hangs still, then use that frame.' : 'Choose a photo or a video of the test. It is opened on this device only.';
  const n = nextTap(); if (n) return `Tap ${n[2]}. Hold and slide to place it under the magnifier.`;
  return C.test === 'bend' ? 'All five points are placed. Drag one to move it.' : `Now tap round the edge of the shadow: every fold out and every fold in. ${C.outline.length} point${C.outline.length === 1 ? '' : 's'}.`;
}
/* how the picture lies in the canvas: scale and offset, in CSS pixels */
function lay() { const w = cv.clientWidth, h = cv.clientHeight, s = Math.min(w / C.pic.w, h / C.pic.h); return { s, ox: (w - C.pic.w * s) / 2, oy: (h - C.pic.h * s) / 2 }; }
const points = () => [...(C.test === 'bend' ? BEND_TAPS : DRAPE_TAPS).filter(([k]) => C.taps[k]).map(([k, mark]) => ({ k, mark, q: C.taps[k] })), ...(C.test === 'drape' ? C.outline.map((q, i) => ({ k: i, mark: '', q })) : [])];
function paint() {
  if (!cv || !cv.isConnected) return; const w = cv.clientWidth, h = cv.clientHeight, k = Math.min(3, globalThis.devicePixelRatio || 1); if (!w || !h) return;
  if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
  const g = cv.getContext('2d'), css = getComputedStyle(cv), tint = css.getPropertyValue('--color-petrol').trim() || '#3BA7A0', ink = css.getPropertyValue('--color-ink').trim() || '#eee', ground = css.getPropertyValue('--color-raised').trim() || '#111';
  g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = ground; g.fillRect(0, 0, w, h); if (!C.pic) return;
  const L = lay(), at = (q) => [L.ox + q[0] * L.s, L.oy + q[1] * L.s]; cv.dataset.s = String(L.s); cv.dataset.ox = String(L.ox); cv.dataset.oy = String(L.oy);
  g.drawImage(C.pic.canvas, L.ox, L.oy, C.pic.w * L.s, C.pic.h * L.s);
  const seg = (a, b, dash) => { if (!a || !b) return; g.beginPath(); g.setLineDash(dash || []); g.moveTo(...at(a)); g.lineTo(...at(b)); g.stroke(); g.setLineDash([]); };
  g.strokeStyle = tint; g.lineWidth = 2; const t = C.taps;
  if (C.test === 'bend') { seg(t.table, t.edge); seg(t.edge, t.tip); if (t.table && t.edge) { const d = [t.edge[0] - t.table[0], t.edge[1] - t.table[1]], n = Math.hypot(...d) || 1, far = t.tip ? Math.hypot(t.tip[0] - t.edge[0], t.tip[1] - t.edge[1]) : n; seg(t.edge, [t.edge[0] + (d[0] / n) * far, t.edge[1] + (d[1] / n) * far], [4, 4]); } }
  else if (C.outline.length > 1) { g.beginPath(); C.outline.forEach((q, i) => { const p = at(q); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.closePath(); g.stroke(); }
  seg(t.refA, t.refB, [2, 3]);
  g.font = '12px ui-monospace, monospace'; for (const p of points()) { const [x, y] = at(p.q); g.fillStyle = ground; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.strokeStyle = tint; g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke(); if (p.mark) { g.fillStyle = ink; g.fillText(p.mark, x + 8, y - 8); } }
  if (down) {   // the magnifier: the picture under the pencil, four times as large, in the corner away from it
    const B = Math.min(120, w * 0.4), z = L.s * 4, [x, y] = at(down.q), bx = x < w / 2 ? w - B - 6 : 6, by = 6;
    g.save(); g.beginPath(); g.rect(bx, by, B, B); g.clip(); g.fillStyle = ground; g.fillRect(bx, by, B, B); g.drawImage(C.pic.canvas, bx + B / 2 - down.q[0] * z, by + B / 2 - down.q[1] * z, C.pic.w * z, C.pic.h * z);
    g.strokeStyle = tint; g.lineWidth = 1; g.beginPath(); g.moveTo(bx + B / 2 - 10, by + B / 2); g.lineTo(bx + B / 2 + 10, by + B / 2); g.moveTo(bx + B / 2, by + B / 2 - 10); g.lineTo(bx + B / 2, by + B / 2 + 10); g.stroke(); g.restore(); g.strokeStyle = ink; g.strokeRect(bx, by, B, B);
  }
}
const where = (e) => { const r = cv.getBoundingClientRect(), L = lay(); return [Math.max(0, Math.min(C.pic.w, (e.clientX - r.left - L.ox) / L.s)), Math.max(0, Math.min(C.pic.h, (e.clientY - r.top - L.oy) / L.s))]; };
function pad() {
  cv = document.createElement('canvas'); cv.id = 'capturePad'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The picture of the test, with the tapped points');
  cv.style.cssText = `display:block;width:100%;height:${Math.round(Math.max(200, Math.min(440, globalThis.innerHeight * 0.42)))}px;margin:8px 0;touch-action:${C.finger ? 'none' : 'pan-y'}`;
  const mine = (e) => C.pic && (C.finger || e.pointerType !== 'touch');
  cv.addEventListener('pointerdown', (e) => {
    if (!mine(e)) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); const q = where(e), L = lay(), near = points().find((p) => Math.hypot((p.q[0] - q[0]) * L.s, (p.q[1] - q[1]) * L.s) < 18);
    if (near) down = { q: near.q, set: (v) => { if (typeof near.k === 'number') C.outline[near.k] = v; else C.taps[near.k] = v; } };
    else { const n = nextTap(); if (n) down = { q, set: (v) => { C.taps[n[0]] = v; } }; else if (C.test === 'drape') { const i = C.outline.length; down = { q, set: (v) => { C.outline[i] = v; } }; } else return; }
    down.set(down.q); paint();
  });
  cv.addEventListener('pointermove', (e) => { if (!down || !mine(e)) return; down.q = where(e); down.set(down.q); paint(); });
  const up = () => { if (!down) return; down = null; reading(); paint(); if (sayNode) sayNode.textContent = tapLine(); soft(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  requestAnimationFrame(paint); return cv;
}
/* A photo, or a frame of the video, drawn afresh and no larger than it needs to be. */
function take(source, w, h) { const k = Math.min(1, MOST / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(source, 0, 0, c.width, c.height); C.pic = { canvas: c, w: c.width, h: c.height }; C.taps = {}; C.outline = []; C.read = null; }
function dropVideo() { if (C.video) URL.revokeObjectURL(C.video.url); C.video = null; }
async function choose(file) {
  if (!file) return; dropVideo();
  if (/^video\//.test(file.type)) { const url = URL.createObjectURL(file); C.video = { url }; C.pic = null; C.taps = {}; C.outline = []; C.read = null; ctx.panel(); return; }
  try { const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); take(bmp, bmp.width, bmp.height); bmp.close(); } catch { ctx.status('! That file could not be read as a picture.'); return; }
  ctx.panel();
}
/* What the taps give, worked out again after every tap. */
function reading() {
  const t = C.taps, F = C.form;
  if (C.test === 'bend') { if (!t.edge || !t.tip) { C.read = null; return; } C.read = safe(() => K.overhang({ edge: t.edge, tip: t.tip, table: t.table || null, ref: t.refA && t.refB && F.refLen !== '' ? { a: t.refA, b: t.refB, length_cm: F.refLen } : null, overhang_cm: F.overhang === '' ? null : F.overhang })); }
  else { if (!t.refA || !t.refB || C.outline.length < 3) { C.read = null; return; } C.read = safe(() => { const a = K.outlineArea({ points: C.outline, ref: { a: t.refA, b: t.refB, length_cm: F.refLen } }), sample = F.sample === '' ? 30 : Number(F.sample), disc = F.disc === '' ? 18 : Number(F.disc); return { ...a, coefficient_pct: K.drapeCoefficient({ shadow_cm2: a.area_cm2, sample_cm: sample, disc_cm: disc }) }; }); }
}
function readLine() {
  const r = C.read; if (!r) return C.test === 'bend' ? 'Nothing read yet: the edge and the tip are needed, and the overhang typed or a known length tapped.' : 'Nothing read yet: the known length and at least six points round the shadow are needed.';
  if (r.error) return `! ${r.error}`;
  if (C.test === 'bend') return [`Droop ${f1(r.angle_deg)}° (± ${f1(r.pm_deg)}°). Overhang ${f1(r.overhang_cm)} cm, ${r.overhang_how === 'typed' ? 'typed' : 'from the picture'}.${r.chord_cm == null ? '' : ` In the picture: ${f1(r.chord_cm)} cm from edge to tip, ${f1(r.reach_cm)} out and ${f1(r.drop_cm)} down.`}`, `Bending length ${r.bending_length_cm.toFixed(2)} cm, ± ${r.pm_cm.toFixed(2)} cm (${f1(r.pm_pct)} %) from the taps alone. A camera not square to the strip adds to that.`, ...r.flags.map((x) => `! ${x}`)].join('\n');
  return `Shadow ${Math.round(r.area_cm2)} cm² from ${r.points} points (± ${f1(r.pm_pct)} % from the taps alone).\nDrape coefficient ${f1(r.coefficient_pct)} %.`;
}

/* ------------------------------------------------------------ the numbers */
const given = (v) => v !== '' && v != null;
/* What each part of the form gives so far: { fields, lines: { weight, load, warp, weft } } */
function numbers() {
  const F = C.form, fields = {}, lines = {}, typed = (k, v) => { if (given(v) && Number.isFinite(Number(v))) fields[k] = { value: Number(v), how: 'typed' }; };
  if (given(F.grams) || given(F.len) || given(F.wid)) { const r = safe(() => K.weightGsm({ grams: F.grams, length_cm: F.len, width_cm: F.wid })); if (typeof r === 'number') { fields.weight_gsm = { value: r, how: 'typed' }; lines.weight = `${f1(r)} g/m²`; } else lines.weight = `! ${r.error}`; }
  if (F.method === 'weight') { const r = safe(() => K.loadPerMetre({ grams: F.loadGrams, strip_cm: F.strip })); if (typeof r === 'number') { fields.load_N_per_m = { value: r, how: 'typed' }; lines.load = `${f1(r)} N per metre of width`; } else lines.load = given(F.loadGrams) || given(F.strip) ? `! ${r.error}` : 'Type the weight hung and the strip\'s width.'; }
  else lines.load = `Pulled by hand: the load is not known and is written as ${K.HAND_LOAD} N/m, flagged as assumed.`;
  for (const d of ['warp', 'weft']) {
    if (!given(F[`${d}Pulled`])) continue; const r = safe(() => K.stretch({ marked_cm: F.marked === '' ? 10 : F.marked, pulled_cm: F[`${d}Pulled`], after_cm: F[`${d}After`] === '' ? null : F[`${d}After`] }));
    if (r.error) { lines[d] = `! ${r.error}`; continue; }
    fields[`${d}_pct`] = r.below ? { value: r.stretch_pct, how: 'assumed', text: `The stretch ${d === 'warp' ? 'along the length' : 'across'} is under what a ruler reads (${K.READS_TO * 10} mm): written as ${f1(r.stretch_pct)} %.` } : { value: r.stretch_pct, how: 'typed' };
    if (r.recovery_pct != null) fields[`recovery_${d}`] = { value: r.recovery_pct, how: 'typed' };
    lines[d] = r.below ? `Under what a ruler reads: written as ${f1(r.stretch_pct)} %, flagged.` : `${f1(r.stretch_pct)} % stretch${r.recovery_pct == null ? '; no reading after letting go, so recovery will be assumed' : `, ${f1(r.recovery_pct)} % recovery`}`;
  }
  for (const d of ['warp', 'weft']) { const v = F[d === 'warp' ? 'bendWarp' : 'bendWeft']; if (given(v) && Number.isFinite(Number(v))) fields[`bend_${d}`] = { value: Number(v), how: F.bendHow[d] }; }
  if (given(F.drape) && Number.isFinite(Number(F.drape))) fields.drape_pct = { value: Number(F.drape), how: F.drapeHow };
  typed('friction', F.friction); typed('thickness_mm', F.thickness);
  return { fields, lines };
}

export default {
  id: 'fabric', title: 'fabric',
  panel(c) {
    ctx = c; const { h, button, field, pick, local } = c, out = [], redraw = () => c.panel();
    C.form ||= { ...EMPTY, ...local.get(KEY, {}), bendHow: { ...EMPTY.bendHow, ...(local.get(KEY, {}).bendHow || {}) }, flags: { ...(local.get(KEY, {}).flags || {}) } };
    const F = C.form, keep = () => local.set(KEY, F), live = {}, say = (id, t) => { live[id] = h('p', { class: 'dp-note', id }, t || ''); return live[id]; };
    const input = (label, key, o = {}) => field(label, h('input', { type: o.text ? 'text' : 'number', inputmode: o.text ? null : 'decimal', step: o.text ? null : 'any', min: o.text ? null : 0, id: `cap-${key}`, value: F[key], placeholder: o.hint, oninput: (e) => { F[key] = e.target.value.trim(); if (o.on) o.on(); keep(); soft(); } }));
    soft = () => { const n = numbers(); for (const k of ['weight', 'load', 'warp', 'weft']) if (live[`cap-say-${k}`]) live[`cap-say-${k}`].textContent = n.lines[k] || ''; reading(); if (live.captureRead) live.captureRead.textContent = readLine(); };

    out.push(h('h2', {}, 'A fabric card from the cloth on the table'), h('p', { class: 'dp-note' }, 'Five small tests. Every number can be typed; two can be measured on a photo or a video frame by tapping. Nothing leaves this device: a picture is opened here only, and only your taps are read from it. The card says how each number was got, and flags what was assumed.'));
    out.push(input('Name of the cloth', 'name', { text: true, hint: 'as you would know it again' }), pick('Kind', K.KINDS, F.kind, (v) => { F.kind = v; keep(); }, 'cap-kind'));

    const [P1, P2, P3, P4, P5] = K.PROTOCOL;
    out.push(h('h2', {}, `1. ${P1.title}`), h('p', { class: 'dp-note' }, P1.how), input('Weight of the piece, g', 'grams', { hint: '5.0' }), h('div', { class: 'dp-pair' }, input('Its length, cm', 'len', { hint: '25' }), input('Width, cm', 'wid', { hint: '20' })), say('cap-say-weight'));

    out.push(h('h2', {}, `2. ${P2.title}`), h('p', { class: 'dp-note' }, P2.how), pick('How it was pulled', [['hand', 'by hand, until it resists'], ['weight', 'a weight hung from a strip']], F.method, (v) => { F.method = v; keep(); redraw(); }, 'cap-method'));
    if (F.method === 'weight') out.push(h('div', { class: 'dp-pair' }, input('Weight hung, g, with the clamp', 'loadGrams', { hint: '500' }), input('Strip, cm', 'strip', { hint: '5' })));
    out.push(say('cap-say-load'), input('Distance between the marks, cm (10 when left empty)', 'marked', { hint: '10' }));
    for (const [d, name] of [['warp', 'Along the length'], ['weft', 'Across']]) out.push(h('div', { class: 'dp-pair' }, input(`${name}: pulled to, cm`, `${d}Pulled`, { hint: '10.4' }), input('After, cm', `${d}After`, { hint: '10' })), say(`cap-say-${d}`));

    out.push(h('h2', {}, `3. ${P3.title}`), h('p', { class: 'dp-note' }, P3.how));
    out.push(h('div', { class: 'dp-pair' }, input('Bending length along, cm', 'bendWarp', { hint: 'or measure below', on: () => { F.bendHow.warp = 'typed'; } }), h('p', { class: 'dp-note', id: 'cap-how-warp' }, F.bendWarp === '' ? '' : F.bendHow.warp === 'taps' ? 'by taps' : 'typed')),
      h('div', { class: 'dp-pair' }, input('Bending length across, cm', 'bendWeft', { hint: 'or measure below', on: () => { F.bendHow.weft = 'typed'; } }), h('p', { class: 'dp-note', id: 'cap-how-weft' }, F.bendWeft === '' ? '' : F.bendHow.weft === 'taps' ? 'by taps' : 'typed')),
      h('p', { class: 'dp-note' }, 'To type it without a picture: slide the strip out until its tip touches a 41.5° slope, and type half the overhang.'));

    out.push(h('h2', {}, `4. ${P4.title}`), h('p', { class: 'dp-note' }, P4.how), input('Drape coefficient, % (left empty: estimated and flagged)', 'drape', { hint: 'or measure below', on: () => { F.drapeHow = 'typed'; } }));

    /* the picture, for test 3 or test 4 */
    out.push(h('h2', {}, 'Measure on a picture'), pick('Which test is in the picture', [['bend', 'the strip over the table edge (3)'], ['drape', 'the circle on its disc, from above (4)']], C.test, (v) => { C.test = v; C.taps = {}; C.outline = []; C.read = null; redraw(); }, 'cap-test'));
    const file = h('label', { class: 'dp-file' }, C.pic || C.video ? 'another photo or video' : 'choose a photo or video', h('input', { type: 'file', id: 'capFile', accept: 'image/*,video/*', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; choose(f); } }));
    sayNode = h('p', { class: 'dp-say', id: 'captureSay' }, tapLine()); out.push(sayNode, h('div', { class: 'dp-row' }, file));
    if (C.video) {
      const url = C.video.url, vid = h('video', { src: url, controls: true, muted: true, playsinline: true, preload: 'auto', id: 'capVideo' }); vid.style.cssText = 'display:block;width:100%;max-height:320px;margin:8px 0;background:var(--color-raised)';
      out.push(vid, h('div', { class: 'dp-row' }, button('use this frame', () => { if (!vid.videoWidth) { c.status('! The video has not loaded a frame yet.'); return; } take(vid, vid.videoWidth, vid.videoHeight); redraw(); }, { go: true, id: 'capFrame' })), h('p', { class: 'dp-note' }, 'Pause where the strip hangs still. Only that one frame is used, and only for your taps.'));
    }
    if (C.pic) {
      out.push(pad(), h('div', { class: 'dp-row' }, button('undo point', () => { if (C.test === 'drape' && C.outline.length) C.outline.pop(); else { const list = (C.test === 'bend' ? BEND_TAPS : DRAPE_TAPS).filter(([k]) => C.taps[k]); if (list.length) delete C.taps[list[list.length - 1][0]]; } reading(); redraw(); }, { id: 'capUndo' }), button('clear points', () => { C.taps = {}; C.outline = []; C.read = null; redraw(); }, { id: 'capClear' })),
        h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', checked: C.finger, id: 'capFinger', onchange: (e) => { C.finger = e.target.checked; redraw(); } }), 'Tap with a finger (the picture then does not scroll the page)'));
      out.push(input(C.test === 'bend' ? 'Known length in the picture (points 1 to 2), cm' : 'Known length at the height of the hem (points 1 to 2), cm', 'refLen', { hint: '10' }));
      if (C.test === 'bend') out.push(input('How far the strip sticks out, cm, read off the ruler (better than from the picture)', 'overhang', { hint: '9.5' }), pick('The strip is cut', [['warp', 'along the length'], ['weft', 'across']], C.dir, (v) => { C.dir = v; }, 'cap-dir'));
      else out.push(h('div', { class: 'dp-pair' }, input('Circle of cloth, cm across (30 when empty)', 'sample', { hint: '30' }), input('Disc, cm', 'disc', { hint: '18' })));
      reading(); live.captureRead = h('p', { class: 'dp-say', id: 'captureRead' }, readLine()); out.push(live.captureRead);
      out.push(h('div', { class: 'dp-row' }, button(C.test === 'bend' ? 'use this bending length' : 'use this drape coefficient', () => {
        reading(); const r = C.read; if (!r || r.error) { c.status(`! ${r ? r.error : 'Nothing is read from the picture yet.'}`); return; }
        if (C.test === 'bend') { F[C.dir === 'warp' ? 'bendWarp' : 'bendWeft'] = r.bending_length_cm.toFixed(2); F.bendHow[C.dir] = 'taps'; c.status(`Bending length ${C.dir === 'warp' ? 'along' : 'across'}: ${r.bending_length_cm.toFixed(2)} cm, measured by taps.`); }
        else { F.drape = f1(r.coefficient_pct); F.drapeHow = 'taps'; c.status(`Drape coefficient ${f1(r.coefficient_pct)} %, measured by taps.`); }
        keep(); redraw();
      }, { go: true, id: 'capUse' })));
    }

    out.push(h('h2', {}, `5. ${P5.title}`), h('p', { class: 'dp-note' }, P5.how));
    for (const [k, question] of K.FLAGS) out.push(pick(question, [['', 'not checked'], ['yes', 'yes'], ['no', 'no']], F.flags[k] || '', (v) => { if (v) F.flags[k] = v; else delete F.flags[k]; keep(); }, `cap-flag-${k}`));
    out.push(h('div', { class: 'dp-pair' }, input('Thickness, mm (optional)', 'thickness', { hint: '0.3' }), input('Friction', 'friction', { hint: '0.35' })));

    /* the card */
    out.push(h('h2', {}, 'The card'), h('div', { class: 'dp-row' }, button('make the card', () => {
      C.error = ''; C.made = null; const n = numbers(), flags = Object.fromEntries(Object.entries(F.flags).map(([k, v]) => [k, v === 'yes']));
      const r = safe(() => K.buildCard({ name: F.name, kind: F.kind, fields: n.fields, flags, drape: { sample_cm: F.sample === '' ? null : F.sample, disc_cm: F.disc === '' ? null : F.disc }, date: new Date().toISOString().slice(0, 10) }));
      if (r.error) { C.error = r.error; redraw(); c.status('! No card yet. The reason is under the button.'); return; }
      C.made = r; const all = local.get(CARDS_KEY, []).filter((x) => x && x.name !== r.card.name); all.push(r.card); local.set(CARDS_KEY, all); redraw(); c.status(`${r.card.name}: the card is made and kept on this device.`);
    }, { go: true, id: 'capMake' }), button('clear the form', () => { if (!confirm('Clear every number typed here?')) return; local.drop(KEY); C.form = null; C.made = null; C.error = ''; redraw(); }, { id: 'capReset' })));
    if (C.error) out.push(h('p', { class: 'dp-say', id: 'capError' }, `! ${C.error}`));
    if (C.made) {
      const R = C.made, pr = c.S.pr, has = (role) => (pr.cards || []).find((k) => k.role === role);
      out.push(h('p', { class: 'dp-say', id: 'capCard' }, K.cardLines(R).map((l) => l.text).join('\n')));
      out.push(R.assumed.length ? h('p', { class: 'dp-say', id: 'capAssumed' }, `Assumed, not measured:\n${R.assumed.map((x) => `! ${x.text}`).join('\n')}`) : h('p', { class: 'dp-note', id: 'capAssumed' }, 'Nothing was assumed.'));
      if (R.notChecked.length) out.push(h('p', { class: 'dp-note', id: 'capUnchecked' }, `Not checked: ${K.FLAGS.filter(([k]) => R.notChecked.includes(k)).map(([, , t]) => t.toLowerCase()).join(', ')}. The review cannot warn about what the card does not say.`));
      out.push(pick('Used in this project for', ROLES.map((k) => [k, has(k) ? `${k} (replaces ${has(k).card.name})` : k]), F.role, (v) => { F.role = v; keep(); }, 'cap-role'), h('div', { class: 'dp-row' },
        button('add to this project', () => { if (c.S.ro) { c.status('! This tab is read-only: the project is open in another tab.'); return; } pr.cards = (pr.cards || []).filter((k) => k.role !== F.role); pr.cards.push({ role: F.role, card: M.clone(R.card) }); if (R.card.capture.flags.nap) { pr.stock ||= {}; (pr.stock[F.role] ||= {}).nap = true; } c.keep(); redraw(); c.status(`${R.card.name} is the ${F.role} cloth of "${pr.name}".${R.card.capture.flags.nap ? ' The layout is told it has a nap.' : ''}`); }, { go: true, id: 'capAdd' }),
        button('save the card as a file', () => c.give(bundle([R.card]), `${c.slug(R.card.name)}.fabric-card.json`, 'application/json'), { id: 'capSave' })));
    }
    requestAnimationFrame(soft);
    return out.flat().filter(Boolean);
  },
};
