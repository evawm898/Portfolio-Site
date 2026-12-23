/* draper-sim.js — the page: cloth to drape, fabric cards and what the simulation makes of them, and the benchmark. The
   simulation itself is in draper/sim/cpu.js and draper/sim/gpu.js; everything it needs to know about cloth is in
   draper/sim/model.js. Whatever is entered here stays on the device (draper/sim/library.js). */
import { CARDS, readCard, bundle, unbundle } from './draper/sim/card.js';
import { CALIBRATED, ENGINE } from './draper/sim/calibrated.js';
import { mixedDemo, circleScene, flounceScene, DEMO } from './draper/sim/scenes.js';
import { CpuCloth, strainOf, tensionOf } from './draper/sim/cpu.js';
import { GpuCloth, checkGpu, gpuDevice } from './draper/sim/gpu.js';
import { ClothView, rampCss, hasWebGL } from './draper/sim/view.js';
import { runBench, benchText, finest, NAMES, BENCH } from './draper/sim/bench.js';
import { Pace, PACE } from './draper/sim/pace.js';
import { Library } from './draper/sim/library.js';
import { Fitter } from './draper/sim/fit.js';

const $ = (id) => document.getElementById(id), pick = (name) => [...document.querySelectorAll(`[data-${name}]`)];
const press = (name, value) => { for (const b of pick(name)) b.setAttribute('aria-pressed', String(b.dataset[name] === value)); };
const DAMPING = 5, SUBSTEPS = 2, LONGEST = 30 * 60;      // frames after a drop: large light cloth goes on settling for minutes, too little to see

const view = hasWebGL() ? new ClothView($('view'), $('tags')) : null;
if (!view) { $('notice').hidden = false; $('notice').textContent = '! This browser has no WebGL, so the cloth cannot be drawn. The numbers still run.'; $('scale').classList.add('is-off'); }
$('ramp').style.background = rampCss();

const state = { mode: 'demo', scene: 'mixed', layout: 'end', first: 'ex-0', second: 'ex-1', fabric: 'ex-1', card: 'ex-0', h: DEMO.h, map: 'strain', hem: 0.6, solver: 'cpu', self: true, gpu: null, gpuNote: '' };
let demo = null, sim = null, run = 0, still = 0, frames = 0, top = 0;           // run: which scene the loop belongs to

/* ---------- fabrics: the examples and the user's own ---------- */
const EXAMPLES = CARDS.map((card, i) => ({ id: `ex-${i}`, card })), YARDSTICK = [0, 1].map((k) => CALIBRATED.find((r) => r.name === CARDS[k].name && r.h === DEMO.h).material);      // what the solvers are compared and timed on, always the same
const library = await Library.open(ENGINE), fitter = new Fitter(library), mm = (h) => `${+(1000 * h).toFixed(1)} mm`;
const cardOf = (id) => ([...EXAMPLES, ...library.cards].find((e) => e.id === id) ?? EXAMPLES[0]).card, sides = () => (state.scene === 'mixed' ? [state.first, state.second] : [state.fabric]).map(cardOf);
function fillSelects() {
  const group = (label, list) => { const g = document.createElement('optgroup'); g.label = label; for (const { id, card } of list) g.append(new Option(card.name, id)); return g; };
  for (const [name, more] of [['first'], ['second'], ['fabric'], ['card', new Option('New card…', 'new')]]) {
    if (state[name] !== 'new' && ![...EXAMPLES, ...library.cards].some((e) => e.id === state[name])) state[name] = 'ex-0';
    $(name).replaceChildren(group('Examples, invented', EXAMPLES), ...(library.cards.length ? [group('My cards', library.cards)] : []), ...(more ? [more] : [])); $(name).value = state[name];
  }
}
/* Whatever in the scene is not tuned for this mesh is tuned now, beside the cloth, which then falls again with the result. */
const trials = new Map();
async function fit(mine) {
  const h = state.h, open = sides().filter((c) => !fitter.known(c, h)); fitter.only(open.map((c) => [c, h])); trials.clear(); tellFit(); if (!open.length) return;
  try { await Promise.all(open.map((c) => fitter.ask(c, h, (step) => { trials.set(c.name, step); if (mine === run) tellFit(); }))); } catch (e) { if (mine === run && e.message !== 'stopped') $('fitNote').textContent = `! ${e.message}`; return; }
  if (mine === run) startDemo(); if (state.card !== 'new') showCard();
}
function tellFit() {
  $('fitNote').textContent = [...new Set(sides())].map((c) => {
    const r = fitter.known(c, state.h), step = trials.get(c.name); if (!r) return `Tuning ${c.name} for a ${mm(state.h)} mesh${step ? `: ${SAY[step.test].toLowerCase()} reads ${step.reads.toFixed(1)}, the card says ${step.wants}` : ''}. Until then the cloth here is ${fitter.near(c, state.h) ? 'close to it' : 'a first guess'}.`;
    const d = r.residuals.find((q) => q.name === 'Drape coefficient'); return r.converged ? `${c.name} drapes to ${d.reads.toFixed(1)} % on this mesh. Its card says ${d.wants}.` : `! ${c.name} does not match its card on this mesh.${short(r)}`;
  }).join(' ');
}

/* ---------- the cloth ---------- */
const BUILD = { mixed: (materials, h) => mixedDemo({ materials, h, layout: state.layout, hem: state.hem, names: sides().map((c) => c.name) }), circle: ([material], h) => circleScene({ material, h }), flounce: ([material], h) => flounceScene({ material, h }) };
const make = (kind, scene, opt) => (kind === 'gpu' ? GpuCloth.create(scene.cloth, opt) : new CpuCloth(scene.cloth, { ...opt, self: kind === 'self' }));
const done = () => still > 20 || frames >= LONGEST;
async function startDemo() {
  const mine = ++run; state.mode = 'demo'; if (sim?.destroy) sim.destroy(); sim = null; still = frames = 0; top = 0;
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(state.scene); press('self', state.self ? 'on' : 'off'); press('solver', state.solver); press('mesh', String(state.h));
  const bare = state.scene !== 'mixed'; $('scale').hidden = bare; $('scale').parentElement.classList.toggle('is-bare', bare);      // no colours, so no room kept for their scale
  const scene = BUILD[state.scene](sides().map((c) => fitter.material(c, state.h)), state.h); let next;
  try { next = await make(state.solver === 'gpu' ? 'gpu' : state.self ? 'self' : 'cpu', scene, { iterations: PACE.start, damping: DAMPING, collider: scene.body }); } catch (e) { if (mine !== run) return; if (state.solver === 'gpu') return fallBack(e); throw e; }
  if (mine !== run) return next.destroy?.();
  demo = scene; sim = next; if (scene.setHem) { scene.setHem(state.hem); sim.setMass(); } spread = scene.read ? spreader(scene.cloth) : null;            // the weight may have moved while the solver was starting
  if (view) { showCloth(scene); view.move(sim.x); view.look(...LOOK[state.scene === 'mixed' ? state.layout : state.scene]); }
  if (scene.names) scene.names.forEach((n, k) => { $(`n${k}`).textContent = n; }); judge.watch(scene.cloth); colour(); report(); loop(mine); fit(mine);
}
/* what to look at: centre, half its size, and from which side. Sewn end to end, both hanging sides have to show. */
const LOOK = { end: [[0, -0.11, 0], 0.255, [1.4, 0.5, 0.9]], beside: [[0, -0.11, 0], 0.255, [0.5, 0.42, 1.2]], circle: [[0, -0.075, 0], 0.235, [1, 0.6, 1.15]], flounce: [[0, 0.03, 0], 0.17, [0.9, 0.5, 1.2]] };
function showCloth({ cloth, body, seams, names }) {
  const { spots, point, start, pieces } = cloth, index = pieces.flatMap((p, k) => Array.from(p.mesh.tris, (i) => start[k] + i)), shade = sides()[0].kind === 'knit' ? 1 : 0, pieceOf = names ? (v) => (v >= start[1] ? 1 : 0) : () => shade;
  const lines = seams.map(({ a }) => Array.from(a.ids, (i) => point[start[a.piece] + i])), hem = (k) => pieces[k].mesh.sides[state.layout === 'end' && k === 0 ? 0 : 2].map((i) => start[k] + i);
  view.set({ spots, point, index, pieceOf, seams: lines, body, names: names ? names.map((text, k) => ({ text, spots: hem(k) })) : [] });
}
const wait = () => new Promise((r) => requestAnimationFrame(r));
let shown = [], counted = 0;                                      // times of the last frames, for the frame rate
async function loop(mine) {
  let last = 0; const pace = new Pace();
  while (mine === run) {
    const now = await wait(); if (mine !== run) return; if (now - last < 14) { view?.draw(); continue; }      // 120 Hz screens: still 60 steps a second
    last = now; if (done() || document.hidden) { view?.draw(); shown = []; continue; }
    const from = performance.now(); try { await sim.step(1 / 60, SUBSTEPS); } catch (e) { if (mine === run) fallBack(e); return; }
    if (mine !== run) return; if (sim.lost) return fallBack(new Error('the GPU was reset')); const speed = sim.speed(); sim.iterations = pace.after(performance.now() - from, speed);
    still = speed < 2e-3 ? still + 1 : 0; frames++; shown.push(now); if (shown.length > 40) shown.shift(); counted++;
    if (view) { view.move(sim.x); colour(); view.draw(); } if (counted % 6 === 0 || done()) judge.ask(sim.x); if (counted % 8 === 0 || done()) report();
  }
}
/* How often the cloth passes through itself, counted by code the solver has no part in, in a worker: it takes as long as a
   frame. `most` is the worst since the drop. A count is asked for only when the last one is back; the last shape is always counted. */
const judge = { worker: null, turn: 0, busy: false, next: null, now: null, most: 0,
  watch({ faces, point, S }) {
    this.worker ??= new Worker(new URL('./draper/sim/worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = ({ data }) => { if (data.turn !== this.turn) return; this.busy = false; this.now = data.count; this.most = Math.max(this.most, data.count); view?.mark(data.at); this.tell(); if (this.next) { const x = this.next; this.next = null; this.ask(x); } };
    this.turn++; this.busy = false; this.next = this.now = null; this.most = 0; this.worker.postMessage({ type: 'surface', turn: this.turn, faces, point, S }); this.tell();
  },
  ask(x) { if (this.busy) { if (done()) this.next = Float64Array.from(x); return; } this.busy = true; const copy = Float64Array.from(x); this.worker.postMessage({ type: 'count', turn: this.turn, x: copy }, [copy.buffer]); },
  tell() { $('crossNote').textContent = this.now === null ? 'Counting where the cloth passes through itself…' : this.most === 0 ? 'No part of the cloth passes through another, now or since the drop.' : `! ${this.now ? `The cloth passes through itself in ${this.now.toLocaleString('en')} places, marked on it.` : 'The cloth passed through itself on the way here.'} ${this.most.toLocaleString('en')} places at the worst moment.`; },
};
function fallBack(e) { state.gpu = false; state.solver = 'cpu'; state.self = true; press('solver', 'cpu'); for (const b of pick('solver')) if (b.dataset.solver === 'gpu') b.disabled = true; $('solverNote').textContent = `! WebGPU stopped (${e.message}). Running on JavaScript.`; startDemo(); }

/* a number per triangle to a number per spot: the average over the triangles round it, never across the seam */
let spread = null;
function spreader(c) {
  const spots = c.spots, sum = new Float32Array(spots), area = new Float32Array(spots), tri = c.pieces.flatMap((p, k) => Array.from(p.mesh.tris, (i) => c.start[k] + i)); for (let t = 0; t < c.nt; t++) for (let e = 0; e < 3; e++) area[tri[3 * t + e]] += c.tA[t];
  return (per, k, scale) => { sum.fill(0); for (let t = 0; t < c.nt; t++) { const v = per[3 * t + k] * c.tA[t]; sum[tri[3 * t]] += v; sum[tri[3 * t + 1]] += v; sum[tri[3 * t + 2]] += v; } for (let v = 0; v < spots; v++) sum[v] = (sum[v] / area[v]) * scale; return sum; };
}
const NICE = [0.1, 0.2, 0.3, 0.5, 0.8, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500];
let field = null;
function colour() {
  if (!demo || !sim || !view) return; const plain = state.map === 'cloth' || !demo.read; $('scale').classList.toggle('is-off', plain || state.mode !== 'demo'); if (plain) return view.paint(null);
  const strain = state.map === 'strain'; field = strain ? strainOf(demo.cloth, sim.x, field ?? undefined) : tensionOf(demo.cloth, sim.x, field ?? undefined); const v = spread(field, 1, strain ? 100 : 1);
  const sorted = Float32Array.from(v).sort(), want = NICE.find((n) => n >= sorted[Math.floor(0.985 * sorted.length)]) ?? 500; if (want > top || want < 0.7 * top) top = want;      // the scale ends where all but 1.5 % of the cloth is on it
  $('scaleName').textContent = strain ? 'Stretch along the length' : 'Load along the length'; $('scaleTop').textContent = strain ? `${top} %` : `${top} N/m`;
  for (let i = 0; i < v.length; i++) v[i] /= top; view.paint(v);
}
const pct = (v) => `${v.toFixed(Math.abs(v) < 1 ? 2 : 1)} %`.replace('-', '−');
function report() {
  const fps = shown.length > 10 ? Math.round((1000 * (shown.length - 1)) / (shown[shown.length - 1] - shown[0])) : null;
  $('status').textContent = `${demo.cloth.n.toLocaleString('en')} points · ${NAMES[sim.kind]}${still > 20 ? ' · at rest' : done() ? ' · stopped after 30 s' : fps ? ` · ${fps} fps` : ''}`;
  if (!demo.read) return; const [a, b] = demo.read(sim.x); [a, b].forEach((p, k) => { $(`s${k}`).textContent = pct(p.strain_pct); $(`l${k}`).textContent = p.load_N_per_m.toFixed(1).replace('-', '−'); $(`g${k}`).textContent = pct(p.longer_pct); });
  const [A, B] = demo.names, loads = a.load_N_per_m / b.load_N_per_m, far = b.strain_pct / a.strain_pct, carries = (one, other, times) => `${one} carries ${times.toFixed(1)} times the load ${other} does, because it stretches less.`;
  const more = loads > 1.2 ? carries(A, B, loads) : loads < 1 / 1.2 ? carries(B, A, 1 / loads) : `Both sides carry the same load.${far > 1.5 ? ` ${B} stretches ${far.toFixed(far < 10 ? 1 : 0)} times as far as ${A}.` : far < 1 / 1.5 ? ` ${A} stretches ${(1 / far).toFixed(1 / far < 10 ? 1 : 0)} times as far as ${B}.` : ''}`;
  $('reading').textContent = still > 20 && state.hem > 0 ? more : '';
}

for (const b of pick('scene')) b.onclick = () => { state.scene = b.dataset.scene; press('scene', state.scene); startDemo(); };
for (const name of ['first', 'second', 'fabric']) $(name).onchange = () => { state[name] = $(name).value; startDemo(); };
for (const b of pick('mesh')) b.onclick = () => { state.h = +b.dataset.mesh; startDemo(); if (state.card !== 'new') showCard(); };
for (const b of pick('self')) b.onclick = () => { state.self = b.dataset.self === 'on'; if (state.self) state.solver = 'cpu'; startDemo(); };
for (const b of pick('layout')) b.onclick = () => { state.layout = b.dataset.layout; press('layout', state.layout); startDemo(); };
for (const b of pick('map')) b.onclick = () => { state.map = b.dataset.map; top = 0; press('map', state.map); if (state.mode === 'demo') { colour(); view?.draw(); } };
for (const b of pick('solver')) b.onclick = () => { state.solver = b.dataset.solver; if (state.solver === 'gpu') state.self = false; startDemo(); };
$('hem').oninput = () => { state.hem = +$('hem').value; $('hemOut').textContent = `${state.hem.toFixed(1)} kg`; if (sim && state.mode === 'demo') { demo.setHem?.(state.hem); sim.setMass(); still = frames = 0; } };
$('drop').onclick = () => { if (state.mode !== 'demo' || !sim) return startDemo(); sim.reset(); still = frames = 0; top = 0; judge.watch(demo.cloth); };

/* ---------- which solver ---------- */
async function tryGpu() {
  try {
    const { name } = await gpuDevice(), r = await checkGpu(YARDSTICK); if (!r.ok) throw new Error(`its answers were ${(100 * r.worst).toFixed(1)} % away from the JavaScript solver's`);
    state.gpu = true; state.gpuNote = `WebGPU (${name}) agrees with the JavaScript solver to ${(100 * r.worst).toFixed(2)} %.`; for (const b of pick('solver')) b.disabled = false;
    $('solverNote').textContent = `${state.gpuNote} It runs without self-collision.`;
  } catch (e) { state.gpu = false; state.gpuNote = `WebGPU not used: ${e.message}.`; $('solverNote').textContent = `! ${state.gpuNote}`; }
}

/* ---------- fabric cards ---------- */
let worker = null;
const signed = (v, d) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`, SAY = { strip: 'Strip test', cantilever: 'Bending test', drape: 'Drape circle' };
function showResult(r, note) {
  $('calNote').textContent = note; $('calTable').hidden = !r; $('calTable').tBodies[0].replaceChildren(...(r?.residuals ?? []).map((q) => { const row = document.createElement('tr'), cells = [q.name, `${q.wants} ${q.unit}`, `${q.reads.toFixed(q.unit === 'cm' || q.wants < 10 ? 2 : 1)} ${q.unit}`, `${q.ok ? '' : '! '}${signed(q.off, 2)} ${q.offUnit === '%' ? '%' : 'pt'}`]; cells.forEach((t, i) => { const c = document.createElement(i ? 'td' : 'th'); if (!i) c.scope = 'row'; c.textContent = t; row.append(c); }); return row; }));
}
/* a card can ask for a drape that no setting of this model gives at that bending length: say how far it goes */
const short = (r) => { if (r.converged || !r.outOfReach) return ''; const d = r.residuals.find((q) => q.name === 'Drape coefficient'); return ` With these bending lengths the ${r.outOfReach > 0 ? 'lowest' : 'highest'} drape coefficient this model reaches is ${d.reads.toFixed(0)} %.`; };
function showCard() {
  const isNew = state.card === 'new', own = isNew || library.cards.some((c) => c.id === state.card); $('ownBox').hidden = !own; $('remove').hidden = isNew; $('calibrate').hidden = isNew;
  if (isNew) return showResult(null, 'Replace the example numbers with what you measured. docs/fabric-card.md says how to measure each one.');
  const card = cardOf(state.card), r = fitter.known(card, state.h); showResult(r, !r ? `Not tuned for a ${mm(state.h)} mesh yet. That starts by itself when the fabric is draped.` : `${r.converged ? 'Tuned' : '! Tuned as near as it gets'} for a ${mm(state.h)} mesh, ${library.find(r.key, r.h) ? 'on this device' : 'beforehand'}.${short(r)}`);
}
function openCard(id) { state.card = id; $('card').value = id; const own = library.cards.find((c) => c.id === id); if (id === 'new') $('own').value = JSON.stringify({ ...CARDS[2], name: 'My fabric', source: 'example numbers, to be replaced' }, null, 2); else if (own) $('own').value = JSON.stringify(own.card, null, 2); showCard(); }
$('card').onchange = () => openCard($('card').value);
const wear = (id) => { state[state.scene !== 'mixed' ? 'fabric' : cardOf(id).kind === 'woven' ? 'first' : 'second'] = id; };      // put a card into the scene that is up
$('save').onclick = async () => {
  let cards; try { cards = unbundle($('own').value); if (cards.length > 1) throw new Error('one card at a time here; a file of several goes through Import'); } catch (e) { $('calNote').textContent = `! ${e.message}`; return; }
  const { id } = await library.save(cards[0], state.card === 'new' ? undefined : state.card); wear(id); state.card = id; fillSelects(); openCard(id); tellKeep(); startDemo();
};
$('remove').onclick = async () => { await library.remove(state.card); state.card = 'ex-0'; fillSelects(); openCard('ex-0'); tellKeep(); startDemo(); };
$('export').onclick = () => { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bundle(library.cards.map((c) => c.card))], { type: 'application/json' })); a.href = url; a.download = 'fabric-cards.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const [file] = $('file').files; $('file').value = ''; if (!file) return; let cards; try { cards = unbundle(await file.text()); } catch (e) { $('keepNote').textContent = `! Nothing was added: ${e.message}`; return; }
  const have = new Set(library.cards.map((c) => JSON.stringify(c.card))), fresh = cards.filter((c) => !have.has(JSON.stringify(c))); let last = null; for (const c of fresh) last = await library.save(c);
  fillSelects(); if (last) openCard(last.id); tellKeep(); $('keepNote').textContent = `${fresh.length} card${fresh.length === 1 ? '' : 's'} added${cards.length > fresh.length ? `, ${cards.length - fresh.length} already here` : ''}. ${$('keepNote').textContent}`;
};
function tellKeep() { const n = library.cards.length; $('export').disabled = !n; $('keepNote').textContent = library.lasting ? 'Cards you add stay on this device, in this browser. Nothing you enter here is sent anywhere. Browsers sometimes clear what they keep, so export a copy.' : '! This browser keeps nothing once the page is closed, so export your cards before you leave. Nothing you enter here is sent anywhere.'; }

/* the tuning again from the textbook's guess, with the lab tests shown where the cloth was */
function calibrateNow() {
  const stop = (note) => { worker?.terminate(); worker = null; $('calibrate').textContent = 'Tune it again and watch'; if (note) $('calNote').textContent = note; startDemo(); }; if (worker) return stop('Stopped.');
  const card = cardOf(state.card); readCard(card); run++; fitter.only([]); state.mode = 'calibrate'; $('scale').classList.add('is-off'); $('calibrate').textContent = 'Stop'; const t0 = performance.now(); let framed = '', count = 0;
  worker = new Worker(new URL('./draper/sim/worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = async ({ data }) => {
    if (data.type === 'specimen') { framed = ''; view?.set({ spots: data.spots, point: data.point, index: data.faces, pieceOf: () => (card.kind === 'knit' ? 1 : 0) }); }
    else if (data.type === 'frame') { if (!view) return; view.move(data.x); if (framed !== data.info.test) { framed = data.info.test; view.look(...(framed === 'drape' ? [[0, -0.035, 0], 0.15, [0.35, 1, 0.75]] : framed === 'strip' ? [[0, 0, 0], 0.15, [0, 0, 1]] : [[0, -0.02, 0.02], 0.06, [1, 0.25, 0.2]])); } view.draw(); $('status').textContent = `${SAY[data.info.test]}${data.info.along ? `, ${data.info.along}` : ''}${data.info.seed ? `, placement ${data.info.seed}` : ''}`; }
    else if (data.type === 'step') { count++; const s = data.step; $('calNote').textContent = `Trial ${count}: ${SAY[s.test].toLowerCase()} reads ${s.reads.toFixed(2)}, the card says ${s.wants}.`; }
    else if (data.type === 'failed') stop(`! ${data.message}`);
    else { const r = data.result, seconds = (performance.now() - t0) / 1000; state.lastCalibration = { converged: r.converged, trials: r.trials, h: r.h, seconds }; await library.keep(r); stop(); showResult(r, `${r.converged ? 'Tuned' : '! Did not reach the card'} after ${r.trials} trials, ${seconds.toFixed(0)} s on this device.${short(r)}`); }
  };
  worker.onerror = (e) => stop(`! ${e.message || 'the calibration could not start'}`);
  worker.postMessage({ type: 'calibrate', card, h: state.h, show: true });
}
$('calibrate').onclick = calibrateNow;

/* ---------- benchmark ---------- */
let stopBench = null;
$('bench').onclick = async () => {
  if (stopBench) return stopBench(); let stopped = false; stopBench = () => { stopped = true; }; $('bench').textContent = 'Stop';
  if (state.gpu === null) { $('benchNote').textContent = 'Waiting for the WebGPU check to finish.'; await Promise.race([checked, new Promise((r) => setTimeout(r, 30000))]); }
  const mine = ++run; state.mode = 'bench'; fitter.only([]); $('scale').classList.add('is-off'); $('benchNote').textContent = ''; $('benchRows').replaceChildren(); $('benchScroll').hidden = false; $('copy').hidden = $('report').hidden = true; if (sim?.destroy) sim.destroy(); sim = null;
  const kinds = [...(state.gpu ? ['gpu'] : []), 'cpu', 'self'], rows = []; view?.mark(null); let framed = null, failed = [];
  const row = (r) => { rows.push(r); const t = document.createElement('tr'); for (const v of [r.what, `${r.edge_mm.toFixed(0)} mm`, r.points.toLocaleString('en'), NAMES[r.kind], `${r.solve_ms.toFixed(1)} ms`, `${r.draw_ms.toFixed(1)} ms`, r.fps.toFixed(0)]) { const c = document.createElement('td'); c.textContent = v; t.append(c); } $('benchRows').append(t); $('benchNote').textContent = `${r.what}, ${r.edge_mm.toFixed(0)} mm on ${NAMES[r.kind]}: ${r.fps.toFixed(0)} frames a second.`; };
  try {
    ({ failed } = await runBench({ materials: YARDSTICK, kinds, make, pause: wait, onRow: row, stop: () => stopped || mine !== run,
      show: (scene) => { if (!view) return; const small = scene.cloth.pieces.length > 2; showCloth(scene); if (framed !== small) view.look(...(small ? LOOK.flounce : [[0, -0.12, 0], 0.62, [1, 0.55, 1]])); framed = small; }, draw: (s) => { if (view) { view.move(s.x); view.draw(); } } }));
  } catch (e) { failed = [e.message]; }
  stopBench = null; $('bench').textContent = 'Run benchmark';
  if (rows.length) {
    const say = kinds.map((k) => { const f = finest(rows, k); return f ? `${NAMES[k]}: over ${BENCH.enough} fps up to ${f.points.toLocaleString('en')} points (${f.edge_mm.toFixed(0)} mm)` : `${NAMES[k]}: not over ${BENCH.enough} fps at any size`; });
    $('benchNote').textContent = `${failed.map((f) => `! ${f}. `).join('')}${say.join('. ')}.`; $('report').value = benchText(rows, about([...failed, ...say])); $('copy').hidden = $('report').hidden = false;
  } else $('benchNote').textContent = failed.length ? `! ${failed.join('. ')}.` : 'Stopped.';
  if (mine === run) startDemo();
};
const about = (say) => [`Draper benchmark, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, navigator.userAgent, `Screen ${screen.width} × ${screen.height}, window ${innerWidth} × ${innerHeight}, pixel ratio ${devicePixelRatio}, ${navigator.hardwareConcurrency ?? '?'} cores`, state.gpuNote || 'WebGPU not checked', ...(state.lastCalibration ? [`A calibration at ${mm(state.lastCalibration.h)}: ${state.lastCalibration.converged ? 'converged' : 'did not converge'}, ${state.lastCalibration.trials} trials, ${state.lastCalibration.seconds.toFixed(0)} s`] : []), ...say, ''];
$('copy').onclick = async () => { const t = $('report'); try { await navigator.clipboard.writeText(t.value); } catch { t.focus(); t.select(); document.execCommand('copy'); } $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy report'; }, 1600); };

/* for the page check in tools/draper */
window.draper = { state, get sim() { return sim; }, get demo() { return demo; }, get still() { return still > 20; }, get done() { return done(); }, judge, view, library, fitter };

fillSelects(); openCard(state.card); tellKeep(); const checked = startDemo().then(tryGpu);
