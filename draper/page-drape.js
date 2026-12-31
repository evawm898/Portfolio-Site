/* draper/page-drape.js — the "drape" tab of /draper: the pattern on the table sewn up and hung on a body (draper/drape.js), solved
   by the cloth engine in a worker (draper/sim/worker.js), drawn with three.js, with an approximate map of where it stretches.
   Each piece is cut from its own fabric card. Nothing here leaves the device: the body is made from the measurements kept in
   this browser, or from PLACEHOLDER ones, and materials tuned here are kept in this browser (draper/sim/library.js).

   The page measures how long a frame of cloth takes on this device. If it can keep up, the cloth is shown as it falls. If not,
   it is solved off-screen and shown when it rests. The tab says which, and the numbers it went by. */
import * as M from './model.js';
import { cardFor } from './project.js';
import { drapeScene, garmentBody, readStrain, scaleTop, between, pickMaterial, DRAPE } from './drape.js';
import { bodyNow as bodyInHand, keyOf, stamp } from './body-now.js';
import { CARDS, cardKey, firstGuess } from './sim/card.js';

const MESHES = [['0.02', '20 mm, fastest'], ['0.015', '15 mm'], ['0.01', '10 mm, finest']];
const D = { h: 0.02, map: 'strain', force: '', turn: 0, state: 'idle', say: 'Nothing is draped yet.', pat: null, report: null, cloth: null, paced: null, last: null, progress: null, start: null, body: '', cards: [], tuning: '', error: '' };
let ctx = null, view = null, wrap = null, canvas = null, perfEl = null, worker = null, tuner = null, mods = null, drawing = false, els = {};

const tone = (n) => { const v = getComputedStyle(document.documentElement).getPropertyValue(`--color-${n}`).trim() || '#888888', k = parseInt(v.slice(1), 16); return [(k >> 16) / 255, ((k >> 8) & 255) / 255, (k & 255) / 255].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); };      // a token as linear red, green, blue
/* the scale: nothing stretched is the deep petrol, half way petrol, the top of the scale plum */
const ramp = (t, stops) => (t < 0.5 ? between(stops[0], stops[1], 2 * t) : between(stops[1], stops[2], 2 * t - 1));
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${n}`).trim();
const spawn = () => new Worker(new URL('./sim/worker.js', import.meta.url), { type: 'module' });
const pct = (v) => `${v < 10 ? v.toFixed(1) : v.toFixed(0)} %`, many = (n) => n.toLocaleString('en');

/* three.js, the view and the stored tunings: loaded when something is first draped, from this site */
async function tools() {
  if (mods) return mods; const [V, C, L] = await Promise.all([import('./sim/view.js'), import('./sim/calibrated.js'), import('./sim/library.js')]);
  mods = { V, C, library: await L.Library.open(C.ENGINE) }; return mods;
}
const results = () => [...mods.library.tuned.values(), ...mods.C.CALIBRATED];

/* The body is the one in hand (draper/body-now.js): the body the block is laid on and the style lines are drawn on. The drape
   never makes a body of its own. */
function bodyNow() {
  const now = bodyInHand(ctx.S.pr.block.pattern), values = now.values || {}, body = garmentBody(now.body, { values }); D.shown = garmentBody(now.body, { values, inset: 0.004 }).parts; D.bodyKey = now.key;
  const all = [...now.body.inputs, ...body.inputs], n = (k) => all.filter((i) => i.kind === k).length, held = n('placeholder'), guessed = n('assumed');
  D.body = `${body.source} It is the body shown on the body tab.${now.said ? ` ${now.said.replace(/^! /, '')}` : ''}${held && !now.body.placeholder ? ` ${held} of its measurements ${held === 1 ? 'is a PLACEHOLDER value' : 'are PLACEHOLDER values'}.` : ''}${guessed ? ` ${guessed} thing${guessed === 1 ? '' : 's'} about it ${guessed === 1 ? 'was' : 'were'} not measured and ${guessed === 1 ? 'is' : 'are'} assumed, the arms among them: the body tab lists them.` : ''}`; return body;
}
/* one material for each piece, from its card; without a card, an invented example and a line that says so */
function materialsNow(pat) {
  const seen = new Map(), stand = CARDS[0];
  const out = (id, pc) => { const own = cardFor(ctx.S.pr, pc), card = own || stand, key = cardKey(card); if (!seen.has(key)) seen.set(key, { card, own: !!own, pieces: [], ...pickMaterial(key, D.h, results(), () => firstGuess(card)) }); const e = seen.get(key); e.pieces.push(M.pieceName(pat, id)); return e.material; };
  return { of: out, list: () => [...seen.values()] };
}

/* ------------------------------------------------------------ drawing */
function show(msg) {
  D.cloth = msg; const sizes = D.scene.pieces.map((p) => p.mesh.n), starts = []; let at = 0; for (const n of sizes) { starts.push(at); at += n; }
  const pieceOf = new Uint8Array(msg.spots); D.scene.pieces.forEach((p, k) => pieceOf.fill(k, starts[k], starts[k] + sizes[k])); const second = D.scene.pieces.map((p) => (p.role === D.scene.pieces[0].role ? 0 : 1));
  const area = new Float32Array(msg.spots); for (let q = 0; q < msg.tA.length; q++) for (let e = 0; e < 3; e++) area[msg.faces[3 * q + e]] += msg.tA[q]; D.area = area; D.sum = new Float32Array(msg.spots);
  const body = { positions: D.shown.flatMap((b) => Array.from(b.positions)), indices: [] }; let from = 0; for (const b of D.shown) { for (const i of b.indices) body.indices.push(i + from); from += b.positions.length / 3; }
  view.set({ spots: msg.spots, point: msg.point, index: Array.from(msg.faces), pieceOf: (v) => second[pieceOf[v]], body });
  let lo = Infinity, hi = -Infinity, wide = 0; for (const p of D.scene.pieces) for (let i = 0; i < p.mesh.n; i++) { lo = Math.min(lo, p.at[3 * i + 1]); hi = Math.max(hi, p.at[3 * i + 1]); wide = Math.max(wide, Math.abs(p.at[3 * i])); }
  const x0 = new Float64Array(3 * msg.n); D.scene.pieces.forEach((p, k) => { for (let i = 0; i < p.mesh.n; i++) { const q = 3 * msg.point[starts[k] + i]; x0[q] = p.at[3 * i]; x0[q + 1] = p.at[3 * i + 1]; x0[q + 2] = p.at[3 * i + 2]; } });
  view.move(x0); view.look([0, (lo + hi) / 2 + 0.03, 0], Math.max((hi - lo) / 2 + 0.06, 0.8 * wide), [0.55, 0.22, 1.2]); view.draw(true);
}
function paint(strain) {
  if (!view || !D.cloth) return; const r = readStrain(strain, D.cloth.tk, D.cloth.tA, D.scene.pieces.length); D.read = r; D.top = scaleTop(r.most.pct);
  if (D.map !== 'strain') { view.paint(null); return; }
  const { faces, tA } = D.cloth, sum = D.sum.fill(0), stops = ['deep', 'petrol', 'plum'].map(tone); for (let q = 0; q < tA.length; q++) { const v = r.per[q] * tA[q]; sum[faces[3 * q]] += v; sum[faces[3 * q + 1]] += v; sum[faces[3 * q + 2]] += v; }
  view.paint(sum); const col = view.cloth.geometry.attributes.color; for (let v = 0; v < sum.length; v++) { const c = ramp(Math.min(1, (100 * sum[v]) / (D.area[v] || 1) / D.top), stops); col.array[3 * v] = c[0]; col.array[3 * v + 1] = c[1]; col.array[3 * v + 2] = c[2]; } col.needsUpdate = true;
}
function frame(msg) { D.last = msg; timed(msg, true); if (view) { view.move(msg.x); paint(msg.strain); } tell(); }
/* The readout on the picture: how long a step of cloth takes on this device and how many pictures a second arrive, now and over
   the run, so the numbers can be read off at a glance. `perfLine` is the text; it stays when the cloth rests. */
const timed = (msg, shown) => { D.perf = timing(D.perf, msg.ms, shown, performance.now()); };
export function timing(p, ms, shown, now) {
  p ??= { n: 0, sum: 0, worst: 0, at: [], shown: 0 }; if (!(ms >= 0)) return p; p.n++; p.sum += ms; p.worst = Math.max(p.worst, ms); p.ms = ms;
  if (shown) { p.shown++; p.at.push(now); while (p.at.length > 31) p.at.shift(); if (p.at.length > 1) { p.fps = (1000 * (p.at.length - 1)) / (now - p.at[0]); p.lowest = Math.min(p.lowest ?? Infinity, p.fps); p.fpsSum = (p.fpsSum || 0) + p.fps; p.fpsN = (p.fpsN || 0) + 1; } }
  return p;
}
export function perfLine(p, o = {}) {
  if (!p || !p.n) return ''; const mean = p.sum / p.n, live = (o.live ?? true) && p.fpsN > 0, size = o.points ? ` · ${many(o.points)} points at ${o.mm} mm` : '';
  if (o.rest) return `average ${mean.toFixed(1)} ms a frame, worst ${p.worst.toFixed(1)}${live ? ` · ${(p.fpsSum / p.fpsN).toFixed(0)} fps, lowest ${p.lowest.toFixed(0)}` : ' · solved off-screen'}${size}`;
  return `${p.ms.toFixed(1)} ms a frame${live ? ` · ${p.fps.toFixed(0)} fps` : o.live === false || !p.shown ? ' · off-screen' : ''}${size}`;
}
function loop() { if (drawing) return; drawing = true; const tick = () => { if (!canvas || !canvas.isConnected) { drawing = false; return; } view?.draw(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }

/* ------------------------------------------------------------ what the tab says */
const modeLine = () => {
  const p = D.paced; if (!p) return D.state === 'building' || D.state === 'running' ? 'Timing this device…' : '';
  const went = `A frame of this cloth (${many(p.points)} points, ${p.iterations} iterations) took ${p.ms.toFixed(1)} ms here`, bar = `${DRAPE.slowest} ms, which is 20 pictures a second`;
  if (p.asked) return p.live ? `Shown as it falls, because that was asked for. ${went}.` : `Solved off-screen, because that was asked for. ${went}.`;
  return p.live ? `Shown as it falls: ${went}, within the ${bar}.` : `Solved off-screen and shown at rest: ${went}, over the ${bar}. This device cannot follow it live at this mesh.`;
};
const crossLine = () => { const c = D.cloth, l = D.last || D.progress; if (!c) return ''; const most = l ? l.most : c.start; return most === 0 ? `No part of the cloth passes through another: 0 crossings at the start${l ? ' and 0 since' : ''}.` : `! The cloth passes through itself: ${many(c.start)} places at the start, ${many(most)} at the worst, ${many(l ? l.crossings : c.start)} now.`; };
const strainLine = () => { const r = D.read; if (!r) return ''; const p = D.scene.pieces[r.most.piece]; return `Approximate. Most stretch: ${pct(r.most.pct)} in ${p.name}${p.side < 0 ? ' (mirrored)' : ''}, along the ${r.most.along === 'weft' ? 'cross grain' : 'grain'}, leaving out the tightest hundredth of the cloth. One triangle reaches ${pct(r.most.peak_pct)}.`; };
function sayNow() {
  const l = D.last, g = D.progress;
  if (D.state === 'failed') return `! ${D.error}`; if (D.state === 'building') return 'Meshing the pieces and placing them round the body…';
  if (D.state === 'running') return D.paced && !D.paced.live ? `Solving off-screen: ${g ? `${g.time.toFixed(1)} s of cloth time done, the fastest point at ${(100 * g.speed).toFixed(1)} cm/s.` : 'started.'}` : `Falling: ${l ? `${l.time.toFixed(1)} s, the fastest point at ${(100 * l.speed).toFixed(1)} cm/s.` : 'started.'}`;
  if (D.state === 'rest') return l.rest ? `At rest after ${l.time.toFixed(1)} s of cloth time.` : `Stopped after ${l.time.toFixed(0)} s of cloth time, still moving at ${(100 * l.speed).toFixed(1)} cm/s.`;
  if (D.state === 'stopped') return 'Stopped.'; return D.say;
}
function tell() {
  const set = (k, t, a = {}) => { const e = els[k]; if (!e) return; e.textContent = t; e.hidden = !t; for (const [n, v] of Object.entries(a)) e.dataset[n] = v; };
  const l = D.last || D.progress;
  if (perfEl) { const t = perfLine(D.perf, { live: D.paced ? D.paced.live : undefined, rest: D.state === 'rest' || D.state === 'stopped', points: D.cloth && D.cloth.n, mm: 1000 * D.h }); perfEl.textContent = t; perfEl.hidden = !t; perfEl.dataset.steps = D.perf ? D.perf.n : 0; }
  set('say', sayNow(), { state: D.state }); set('mode', modeLine(), { mode: D.paced ? (D.paced.live ? 'live' : 'still') : '' }); set('cross', crossLine(), D.cloth ? { start: D.cloth.start, most: l ? l.most : D.cloth.start, now: l ? l.crossings : D.cloth.start } : {});
  set('strain', D.map === 'strain' ? strainLine() : ''); if (els.top && D.top) els.top.textContent = `${D.top} % or more`; if (els.scale) els.scale.hidden = D.map !== 'strain' || !D.read;
}

/* ------------------------------------------------------------ draping */
function hear({ data }) {
  if (data.turn !== D.turn) return;
  if (data.type === 'failed') { D.state = 'failed'; D.error = data.message; tell(); } else if (data.type === 'cloth') { D.state = 'running'; show(data); tell(); }
  else if (data.type === 'paced') { D.paced = data; tell(); } else if (data.type === 'progress') { D.progress = data; timed(data, false); tell(); }
  else if (data.type === 'frame') frame(data); else if (data.type === 'rest') { D.state = 'rest'; frame(data); ctx.panel(); }
}
async function go() {
  const turn = ++D.turn; worker?.postMessage({ type: 'stop' }); Object.assign(D, { state: 'building', error: '', cloth: null, paced: null, last: null, progress: null, read: null, report: null, perf: null, pat: ctx.S.pat }); ctx.panel();
  try {
    await tools(); if (turn !== D.turn) return; if (!view && mods.V.hasWebGL()) view = new mods.V.ClothView(canvas, wrap);
    const pat = ctx.S.pat, stuff = materialsNow(pat), { scene, report } = drapeScene(pat, { h: D.h, body: bodyNow(), material: stuff.of });
    D.scene = scene; D.report = report; D.cards = stuff.list(); scene.pieces.forEach((p) => { p.role = pat.pieces[p.piece].fabric || 'main'; });
    worker ??= spawn(); worker.onmessage = hear; worker.onerror = (e) => { D.state = 'failed'; D.error = e.message || 'the solver could not start'; ctx.panel(); };
    worker.postMessage({ type: 'drape', turn, scene: { pieces: scene.pieces.map(({ mesh, material, grain, at }) => ({ mesh, material, grain, at })), seams: scene.seams, body: scene.body }, trial: DRAPE.trial, slowest: DRAPE.slowest, longest: DRAPE.longest, mode: D.force || null });
  } catch (e) { if (turn !== D.turn) return; D.state = 'failed'; D.error = e instanceof M.DraperError ? e.message : `The drape could not be made: ${e.message}`; if (!(e instanceof M.DraperError)) console.error(e); }
  ctx.panel();
}
function stop() { D.turn++; worker?.postMessage({ type: 'stop' }); if (D.state === 'running' || D.state === 'building') D.state = 'stopped'; ctx.panel(); }
/* Tunes every card that is not tuned for this mesh, one after another, in a worker of its own; then drapes again. */
async function tune() {
  const open = D.cards.filter((c) => c.from !== 'tuned'); if (!open.length || tuner) return; tuner = spawn();
  try {
    for (const [i, c] of open.entries()) {
      D.tuning = `Tuning ${c.card.name} for a ${1000 * D.h} mm mesh (${i + 1} of ${open.length})…`; ctx.panel(); const near = results().filter((r) => r.key === cardKey(c.card)).sort((a, b) => Math.abs(a.h - D.h) - Math.abs(b.h - D.h))[0];
      const result = await new Promise((yes, no) => { tuner.onmessage = ({ data }) => { if (data.type === 'done') yes(data.result); else if (data.type === 'failed') no(new Error(data.message)); else if (data.type === 'step' && els.tuning) els.tuning.textContent = `${D.tuning} Trial ${data.step.trial ?? ''}`.trim(); }; tuner.onerror = (e) => no(new Error(e.message || 'the tuning could not start')); tuner.postMessage({ type: 'calibrate', card: c.card, h: D.h, start: near?.material, from: near?.dial, show: false }); });
      await mods.library.keep(result);
    }
    D.tuning = ''; go();
  } catch (e) { D.tuning = `! ${e.message}`; ctx.panel(); } finally { tuner.terminate(); tuner = null; }
}

export default {
  id: 'drape', title: 'drape',
  panel(c) {
    ctx = c; const { S, h, button, pick } = c, pat = S.pat, out = [];
    if (!pat || !Object.keys(pat.pieces).length) return [h('p', { class: 'dp-note' }, 'There is no pattern to drape.')];
    if (!wrap) { canvas = h('canvas', { id: 'drapeView', 'aria-label': 'The garment on the body. Drag with a finger to turn it, pinch to zoom.' }); canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'; perfEl = h('p', { id: 'drapePerf', role: 'status', 'aria-label': 'Speed of the drape on this device', hidden: '' }); perfEl.style.cssText = 'position:absolute;left:6px;top:6px;margin:0;padding:3px 6px;font:12px/1.3 var(--type-mono);color:var(--color-ink);background:var(--color-ground);border:1px solid var(--color-line);pointer-events:none;max-width:calc(100% - 12px)'; wrap = h('div', { id: 'drapeStage' }, canvas, perfEl); wrap.style.cssText = 'position:relative;width:100%;height:min(56vh,440px);min-height:240px;margin:8px 0;border:1px solid var(--color-line)'; }
    const busy = D.state === 'building' || D.state === 'running', stale = D.pat && D.pat !== pat && !busy, otherBody = !!D.cloth && !busy && D.bodyKey !== keyOf(S.pr.block.pattern);
    els = { say: h('p', { class: 'dp-lead', id: 'drapeSay', role: 'status' }), mode: h('p', { class: 'dp-note', id: 'drapeMode' }), cross: h('p', { class: 'dp-say', id: 'drapeCross' }), strain: h('p', { class: 'dp-note', id: 'drapeStrain' }), top: h('span', {}), tuning: h('p', { class: 'dp-note', id: 'drapeTuning' }, D.tuning) };
    const bar = h('div', { 'aria-hidden': 'true' }); bar.style.cssText = `height:10px;margin:2px 0;background:linear-gradient(90deg, ${css('deep')}, ${css('petrol')}, ${css('plum')})`;
    els.scale = h('div', { id: 'drapeScale', class: 'dp-note' }, 'Stretch against the cut size, approximate', bar, h('div', {}, '0 %', h('span', {}, ' … '), els.top)); els.tuning.hidden = !D.tuning;
    out.push(els.say, h('div', { class: 'dp-row' }, button(D.cloth ? 'drape again' : 'drape', () => go(), { id: 'drapeGo', go: true, off: busy }), button('stop', () => stop(), { id: 'drapeStop', off: !busy })));
    if (stale) out.push(h('p', { class: 'dp-note', id: 'drapeStale' }, 'The pattern has changed since this was draped.'));
    if (otherBody) out.push(h('p', { class: 'dp-say', id: 'drapeOtherBody' }, 'The body has changed since this was draped. Drape again to see the garment on the body in hand.'));
    out.push(wrap, els.mode, els.cross, els.scale, els.strain);
    out.push(pick('Mesh', MESHES, String(D.h), (v) => { D.h = Number(v); c.panel(); }, 'drapeMesh'), pick('Colour', [['strain', 'where it stretches (approximate)'], ['cloth', 'plain cloth']], D.map, (v) => { D.map = v; if (D.last) paint(D.last.strain); tell(); }, 'drapeMap'),
      pick('Follow', [['', 'live if this device can, else off-screen'], ['still', 'always off-screen'], ['live', 'always live']], D.force, (v) => { D.force = v; }, 'drapeFollow'));
    if (D.report) {
      const R = D.report;
      out.push(h('h2', {}, 'What is draped'), h('p', { class: 'dp-note', id: 'drapePieces' }, `${R.pieces.map((p) => `${p.name}${p.copies > 1 ? ' ×2' : ''}`).join(', ')}. ${many(D.cloth ? D.cloth.n : R.spots)} points, ${many(R.triangles)} triangles, a ${1000 * R.h} mm mesh along each piece's grain. ${R.seams.length} seams, folds and darts sewn${D.cloth && D.cloth.moved ? `; ${D.cloth.moved} points that began inside the body were moved out` : ''}.`));
      if (R.left.length) out.push(h('p', { class: 'dp-note', id: 'drapeLeft' }, `Left out: ${R.left.map((l) => `${l.name} (${l.why})`).join('; ')}.`));
      if (R.notes.length) out.push(h('p', { class: 'dp-note', id: 'drapeNotes' }, R.notes.join('\n')));
      out.push(h('h2', {}, 'Fabrics'), h('ul', { class: 'dp-list', id: 'drapeCards' }, D.cards.map((k) => h('li', { style: 'padding:6px 2px' }, `${k.card.name}${k.own ? '' : ' (no card in the project for this cloth: an invented example stands in)'}: ${k.pieces.join(', ')}. `,
        h('small', { style: `display:block;color:${css('dim')}` }, k.from === 'tuned' ? `Tuned to its card at this mesh.` : k.from === 'near' ? `Tuned at ${1000 * k.h} mm, not at this mesh: close to its card.` : 'Not tuned: a first guess from the card. Stretch and weight are right; how it folds is rough.')))));
      if (D.cards.some((k) => k.from !== 'tuned')) out.push(h('div', { class: 'dp-row' }, button('tune these for this mesh', () => tune(), { id: 'drapeTune', off: busy || !!tuner })), els.tuning);
    }
    out.push(h('p', { class: 'dp-note', id: 'drapeBody', 'data-body': D.bodyKey ? stamp(D.bodyKey) : '', 'data-now': stamp(keyOf(S.pr.block.pattern)) }, D.body || 'The garment is draped on the body shown on the body tab: the one the block is laid on and the style lines are drawn on.'),
      h('p', { class: 'dp-note' }, 'Approximate throughout: seams have no bulk, allowances, facings, linings and overlays are left out, and every cloth is 2 mm thick to itself. It shows where a pattern pulls and roughly how it hangs. It is not a fitting.'));
    tell(); if (view) { loop(); view.resize(); }
    return out;
  },
};
