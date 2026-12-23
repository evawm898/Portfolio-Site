/* bug.js — the /bug page. The panel is GENERATED from PARAM_SPEC / SECTIONS /
   WING_FIELDS in bug-geometry.js (one declaration of every control); this file
   only draws it. The preview, the SVG inset, both downloads and the wing-outline
   editor all read ONE model built by buildBug() — there is no second geometry
   path here. The editor's drag / add / delete go through the geometry module's
   own moveControlPoint / insertControlPoint / deleteControlPoint, which BLOCK
   any edit that would make the outline cross or pinch itself. */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  PARAM_SPEC, SECTIONS, WING_FIELDS, defaultParams, randomParams, normalizeParams,
  buildBug, exportStl, exportSvg, mirrorDiff, sampleOutline, resolveWingPairs,
  moveControlPoint, insertControlPoint, deleteControlPoint, controlPointsFromDense,
  designFromParams, paramsFromDesign, MAX_WING_PAIRS,
  composeOutline, moveComposed, insertComposed, deleteComposed, FloorError, specimenPose,
  editorFrame, contourLoops, CR_SAMPLES,
  WING_LIBRARY, applyWingShape, randomWingBlend, randomParamsWithBlend, shapePairs, isMultiShape,
  wingAngleOf, setWingAngle, WING_ANGLE_RANGE,
  applyBodyType, fitBody, captureBody, setLimb, bodyLengthMm, wingspanOf, BODY_PRESETS, LIMB_IDS, BODY_LENGTH_IDS, BODY_WIDTH_IDS,
} from './bug-geometry.js';
import { imageToBug, segment, traceOuter, WORK_MAX, IMPORT_DEFAULTS } from './bug-image.js';

/* ---------------- state ---------------- */
let params = defaultParams();
let model = null;
let editPair = 0;                 // which wing pair the editor and the pair sliders show
let selectedPoint = -1;
let designName = '';

/* ---------------- three ---------------- */
const canvas = document.getElementById('bug-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0a0c);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 5000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = false;
/* Light: a key from the upper left that casts a soft shadow (so the body and one wing
   shade the next), a weak sky, a cool fill from below and behind. */
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
scene.add(new THREE.HemisphereLight(0xf4f7ff, 0x1c2426, 0.95));
const key = new THREE.DirectionalLight(0xfff6e8, 2.3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; scene.add(key, key.target);
const KEY_DIR = new THREE.Vector3(-1.1, 1.5, -0.7).normalize();
const under = new THREE.DirectionalLight(0x8fc4c4, 0.7); under.position.set(0.9, -1, 0.8); scene.add(under);
const back = new THREE.DirectionalLight(0xbfe0e0, 0.5); back.position.set(1.4, 0.35, 0.9); scene.add(back);
function aimKey(c, r) {
  key.target.position.copy(c); key.position.copy(c).addScaledVector(KEY_DIR, 3 * r);
  const q = key.shadow.camera; q.left = q.bottom = -r; q.right = q.top = r; q.near = r; q.far = 5 * r; q.updateProjectionMatrix();
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03 * (r / 40);
}

// The model is Z-up (x right, y = head). One rotation lays it into three's Y-up.
const root = new THREE.Group();
root.rotation.x = -Math.PI / 2;
scene.add(root);
const MAT = {
  body: new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.7, metalness: 0 }),
  wing: new THREE.MeshStandardMaterial({ color: 0xb4c9c6, roughness: 0.62, metalness: 0, flatShading: true, side: THREE.FrontSide }),
};
let viewName = 'top';               // the page opens looking straight down (edges pass, §10)
const WING_KINDS = ['tail', ...Array.from({ length: MAX_WING_PAIRS }, (_, k) => `wing${k + 1}`), 'vein'];   // 'vein': Phase 2 ridge strips and stigma plates

function partGeometry(kinds, flat) {
  const P = model.positions, I = model.indices;
  const parts = model.parts.filter((q) => kinds.includes(q.kind));
  const geoms = [];
  for (const q of parts) {
    const nv = q.v1 - q.v0;
    const pos = new Float32Array(3 * nv);
    for (let i = 0; i < 3 * nv; i++) pos[i] = P[3 * q.v0 + i];
    const idx = new Uint32Array(3 * (q.t1 - q.t0));
    for (let i = 0; i < idx.length; i++) idx[i] = I[3 * q.t0 + i] - q.v0;
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (flat) g = g.toNonIndexed();
    g.computeVertexNormals();
    geoms.push(g);
  }
  return geoms;
}

// A pair whose drawn outline is narrower than the floor shows red in the VIEW
// too, whichever pair the editor has open: its wings take a red tint and the
// narrow runs (model.wingPairs[k].thinSegments, the builder's own) are drawn
// on top. Both are view chrome — nothing here reaches either export.
MAT.thinWing = new THREE.MeshStandardMaterial({ color: 0xe0a3a3, roughness: 0.5, metalness: 0, flatShading: true, side: THREE.FrontSide });
MAT.wingSmooth = new THREE.MeshStandardMaterial({ color: 0xb4c9c6, roughness: 0.62, metalness: 0, side: THREE.FrontSide });
MAT.thinWingSmooth = new THREE.MeshStandardMaterial({ color: 0xe0a3a3, roughness: 0.5, metalness: 0, side: THREE.FrontSide });
MAT.thinLine = new THREE.LineBasicMaterial({ color: 0xe5484d, depthTest: false, transparent: true });
function rebuildMesh() {
  for (const c of [...root.children]) { root.remove(c); c.geometry.dispose(); }
  for (const k of ['body', 'leg', 'antenna']) for (const g of partGeometry([k], false)) { const m = new THREE.Mesh(g, MAT.body); m.userData.noShadow = k === 'antenna'; root.add(m); }
  const thinKinds = new Set(model.floorViolations.filter((v) => v.kind !== 'vein').map((v) => `wing${v.pair + 1}`));
  const thinVeinPairs = new Set(model.floorViolations.filter((v) => v.kind === 'vein').map((v) => v.pair));
  for (const kind of WING_KINDS) {
    const parts = model.parts.filter((q) => q.kind === kind);
    parts.forEach((q, i) => {
      // a rounded edge is drawn SMOOTH (its bead is tangent to the skins, so
      // vertex normals are honest); a square-walled slab keeps flat facets
      const g = partGeometry([kind], !(params.wingEdgeRound > 0))[i];
      const red = kind === 'vein' ? thinVeinPairs.has(q.meta.pair) : thinKinds.has(kind);
      const smooth = params.wingEdgeRound > 0;
      root.add(new THREE.Mesh(g, red ? (smooth ? MAT.thinWingSmooth : MAT.thinWing) : smooth ? MAT.wingSmooth : MAT.wing));
    });
  }
  const seg = model.wingPairs.flatMap((w) => w.thinSegments || []);
  if (seg.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(seg.flat()), 3));
    const lines = new THREE.LineSegments(g, MAT.thinLine); lines.renderOrder = 10;
    root.add(lines);
  }
  for (const c of root.children) if (c.isMesh) { c.receiveShadow = true; c.castShadow = !c.userData.noShadow; }   // an antenna's shadow on the wing beside it reads as a dent
  const b = modelBox(); aimKey(new THREE.Vector3((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, -(b.y0 + b.y1) / 2), 0.52 * Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0));
  renderer.shadowMap.needsUpdate = true;
}

function modelBox() {
  const P = model.positions;
  const b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
  for (let i = 0; i < P.length; i += 3) {
    b.x0 = Math.min(b.x0, P[i]); b.x1 = Math.max(b.x1, P[i]);
    b.y0 = Math.min(b.y0, P[i + 1]); b.y1 = Math.max(b.y1, P[i + 1]);
    b.z0 = Math.min(b.z0, P[i + 2]); b.z1 = Math.max(b.z1, P[i + 2]);
  }
  return b;
}

/* The part of the window the bug may fill, in CSS px: left of the control panel (or
   above it on a phone), below the title, clear of the view bar and the outline editor. */
function freeArea() {
  const W = window.innerWidth, H = window.innerHeight, box = (q) => document.querySelector(q).getBoundingClientRect();
  const P = box('.bg-panel'), T = box('.bg-header'), V = box('.bg-viewbar'), E = document.getElementById('edBar').hidden ? null : box('.bg-edbar');
  if (W <= 760) return { l: 8, r: W - 8, t: Math.min(T.bottom + 4, V.top - 80), b: V.top - 6 };
  const a = { l: 16, r: P.left - 16, t: Math.max(V.bottom, H > 640 ? T.bottom : 0) + 10, b: H - 16 };
  if (E && E.width) { if (E.top > H / 2) a.b = E.top - 10; else a.l = E.right + 10; }
  return a;
}
/* Views are fitted to the bug's own vertices, seen along `dir`, inside freeArea().
   Model (x, y, z) -> three (x, z, -y). */
const VIEW_DIRS = {
  three: [0.2, 1.05, 0.8],      // 3/4: from above and behind the tail, a little to the right, so the body stands upright
  top: [0, 1, 0.0001], front: [0, 0.05, -1], side: [1, 0.05, 0],
};
const VIEW_FILL = 0.94;
let orbited = false;             // the reader has turned the view: a resize keeps their angle
function fitCamera(name) {
  const w = window.innerWidth, h = window.innerHeight, A = freeArea(), fw = VIEW_FILL * (A.r - A.l), fh = VIEW_FILL * (A.b - A.t);
  const dir = new THREE.Vector3(...VIEW_DIRS[name]).normalize(), up = name === 'top' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3().crossVectors(up, dir).normalize(), Y = new THREE.Vector3().crossVectors(dir, X);
  const P = model.positions, f = h / 2 / Math.tan((camera.fov * Math.PI) / 360), b = modelBox();
  const c = new THREE.Vector3((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, -(b.y0 + b.y1) / 2), r = 0.5 * Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
  let d = 4 * r;
  const step = 3 * Math.max(1, Math.floor(P.length / 3 / 12000));
  for (let it = 0; it < 7; it++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += step) {
      const px = P[i] - c.x, py = P[i + 2] - c.y, pz = -P[i + 1] - c.z, k = f / (d - (px * dir.x + py * dir.y + pz * dir.z));
      const sx = k * (px * X.x + py * X.y + pz * X.z), sy = k * (px * Y.x + py * Y.y + pz * Y.z);
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    c.addScaledVector(X, ((x0 + x1) / 2) * (d / f)).addScaledVector(Y, ((y0 + y1) / 2) * (d / f));
    d = Math.max(1.3 * r, d * Math.max((x1 - x0) / fw, (y1 - y0) / fh));
  }
  camera.position.copy(c).addScaledVector(dir, d); camera.up.copy(up);
  camera.setViewOffset(w, h, w / 2 - (A.l + A.r) / 2, h / 2 - (A.t + A.b) / 2, w, h);
  camera.near = d / 50; camera.far = d * 10; camera.updateProjectionMatrix();
  controls.target.copy(c); controls.update(); orbited = false;
}
function setView(name) {
  viewName = name;
  if (name !== 'top' && editing) { editing = false; selectedPoint = -1; edStatus = ''; viewModel = model; }
  drawViewBar();
  fitCamera(name);
  render();
  drawMain();
}
/* One bar: 3/4, Top, Front, Side, SVG. SVG is the Top view drawn as the file. */
function drawViewBar() {
  document.querySelectorAll('#viewButtons button').forEach((b) => b.classList.toggle('is-on', b.dataset.view === viewName && !svgMode()));
  document.querySelector('#viewToggle [data-main="svg"]').classList.toggle('is-on', svgMode());
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (model && !orbited) fitCamera(viewName);
  else { const A = freeArea(); camera.setViewOffset(w, h, w / 2 - (A.l + A.r) / 2, h / 2 - (A.t + A.b) / 2, w, h); camera.updateProjectionMatrix(); }
  render();
  if (model) { vbox = null; drawMain(); }
}
function render() { renderer.render(scene, camera); }
controls.addEventListener('change', render);
controls.addEventListener('start', () => { orbited = true; });
window.addEventListener('resize', resize);

/* ---------------- panel (generated) ---------------- */
const host = document.getElementById('controls');
const secEl = {};
const ctrlEl = {};
for (const s of SECTIONS) {
  const d = document.createElement('details');
  d.className = 'bg-sec'; d.dataset.sec = s.id;
  if (s.open) d.open = true;
  d.innerHTML = `<summary>${s.label}</summary><div class="bg-sec-body"></div>`;
  (s.parent ? secEl[s.parent].querySelector('.bg-sec-body') : host).appendChild(d);
  secEl[s.id] = d;
}
const fmtVal = (s, v) => (s.kind === 'range' ? `${(+v).toFixed(s.step < 0.1 ? 2 : s.step < 1 ? 1 : 0)}${s.unit && s.unit !== '°' ? ' ' + s.unit : s.unit}` : '');
function makeCtrl(s, id, onInput) {
  const w = document.createElement('div');
  w.className = 'bg-ctrl' + (s.kind === 'bool' ? ' bg-bool' : '');
  if (s.kind === 'range') {
    w.innerHTML = `<label for="${id}"><span>${s.label}</span><output id="${id}-out"></output></label><input type="range" id="${id}" min="${s.min}" max="${s.max}" step="${s.step}">`;
  } else if (s.kind === 'choice') {
    w.innerHTML = `<label for="${id}"><span>${s.label}</span></label><select id="${id}">${s.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
  } else {
    w.innerHTML = `<label><input type="checkbox" id="${id}"> ${s.label}</label>`;
  }
  const input = w.querySelector('input,select');
  input.addEventListener('input', () => onInput(s.kind === 'range' ? +input.value : s.kind === 'bool' ? input.checked : input.value));
  return w;
}
for (const s of PARAM_SPEC) {
  const w = makeCtrl(s, s.id, (v) => {
    if (s.id === 'bodyType') return chooseBodyType(v);
    if (s.id === 'bodySize' || s.id === 'bodyWidth') {
      // SIZE / WIDTH act on PROPORTIONS: a body that has none (Custom as
      // loaded or edited) has its own captured first, so the sliders scale it
      if (!params.bodyRatios) params = captureBody(params);
      params[s.id] = v;
    } else if (s.section === 'bodyFine') {
      // any fine body control makes the body CUSTOM: its fields are the body,
      // exactly as set, and nothing re-derives them
      params[s.id] = v; params.bodyType = 'custom'; params.bodyRatios = null;
      ctrlEl.bodyType.querySelector('select').value = 'custom';
    } else if (LIMB_IDS.includes(s.id)) params = setLimb(params, s.id, v);   // the leg / antenna keeps its new length through SIZE
    else params[s.id] = v;
    if (s.id === 'wingPairs') editPair = Math.min(editPair, Math.max(0, v - 1));
    writeOutputs(); applyVisibility(); drawPairUi(); scheduleBuild();   // drawPairUi re-reads each pair field's visibleWhen(spec, params)
  });
  const body = secEl[s.section].querySelector('.bg-sec-body');
  const sub = [...body.children].find((c) => c.tagName === 'DETAILS');   // (a section's own controls come before its drop-downs)
  if (sub) body.insertBefore(w, sub); else body.appendChild(w);
  ctrlEl[s.id] = w;
}
/* BODY TYPE (§17): the type's proportions, SIZE and WIDTH, applied and fitted;
   undoable (Spider also sets the wing pairs to 0). The fit and its notes are
   told under the two sliders. */
const bodyNote = document.createElement('p');
bodyNote.className = 'bg-note'; bodyNote.id = 'bodyNote';
secEl.plan.querySelector('.bg-sec-body').insertBefore(bodyNote, secEl.bodyFine);
let bodyFitNotes = [];
let pairsBeforeWingless = null;   // the pair count a Spider took away, given back by a winged type
function chooseBodyType(v) {
  if (v === 'custom' || !BODY_PRESETS[v]) { writeControls(); return; }
  pushUndo();
  const before = params.wingPairs;
  if (before > 0) pairsBeforeWingless = before;
  const r = applyBodyType(params, v, { wingPairs: pairsBeforeWingless });
  params = normalizeParams(r.params); bodyFitNotes = r.notes;
  editPair = Math.min(editPair, Math.max(0, params.wingPairs - 1));
  writeControls(); scheduleBuild();
  const name = ctrlEl.bodyType.querySelector(`option[value="${v}"]`).textContent;
  wlMsg(before === params.wingPairs ? `${name} body. The wings did not change.`
    : params.wingPairs ? `${name} body. The ${params.wingPairs} wing pair${params.wingPairs > 1 ? 's are' : ' is'} back.`
    : `${name} body, without wings. Another type brings them back.`);
}
/* The body follows the wingspan while it has proportions: every build first
   fits the body (one owner, fitBody) and writes back only the body fields. */
function syncBody() {
  if (!params.bodyRatios) { bodyFitNotes = []; return; }
  const r = fitBody(params);
  bodyFitNotes = r.notes;
  for (const id of [...BODY_LENGTH_IDS, ...BODY_WIDTH_IDS, ...LIMB_IDS]) {
    if (params[id] === r.params[id]) continue;
    params[id] = r.params[id];
    const i = ctrlEl[id].querySelector('input'); i.value = params[id];
    document.getElementById(`${id}-out`).textContent = fmtVal(PARAM_SPEC.find((q) => q.id === id), params[id]);
  }
}
function writeBodyNote() {
  const B = bodyLengthMm(params), S = wingspanOf(params), wingless = !(params.wingPairs > 0);
  bodyNote.textContent = `Body ${B.toFixed(1)} mm long${wingless ? '' : `, ${(B / S).toFixed(2)} of the ${S.toFixed(1)} mm wingspan`}.${params.bodyRatios ? '' : ' Its size is fixed until Body length or Body width moves.'}`
    + (bodyFitNotes.length ? ` ${bodyFitNotes.join(' ')}` : '');
}

/* The per-pair block: tabs, link state, and WING_FIELDS for the selected pair. */
const pairBlock = document.createElement('div');
pairBlock.className = 'bg-pairs';
pairBlock.innerHTML = `<div class="bg-row bg-tabs" id="pairTabs"></div><p class="bg-note" id="pairNote"></p>
  <div class="bg-row" id="linkRow"><button class="bg-btn" id="linkBtn"></button></div>
  <div class="bg-ctrl bg-bool" id="tailRow"><label><input type="checkbox" id="tailToggle"> Tail</label></div>
  <div class="bg-ctrl" id="angleRow"><label for="wingAngle"><span>Wing angle</span><output id="wingAngle-out"></output></label><input type="range" id="wingAngle" step="0.5"></div>
  <div id="pairFields"></div>`;
secEl.pairs.querySelector('.bg-sec-body').appendChild(pairBlock);
/* The sections written in the page itself take their places among the generated ones:
   Wings (shapes first) · Body · Legs · Antennae · From a picture · Print · My designs. */
secEl.wings.querySelector('.bg-sec-body').prepend(document.getElementById('wlSec'));
host.insertBefore(document.getElementById('imSec'), secEl.print);
secEl.print.querySelector('.bg-sec-body').append(document.getElementById('printExtra'));
host.appendChild(document.getElementById('designSec'));
const pairFieldEl = {};
for (const f of WING_FIELDS) {
  const w = makeCtrl(f, `wf-${f.id}`, (v) => {
    const spec = editableSpec(editPair);
    if (!spec) return;
    spec[f.id] = v; writePairFields(); scheduleBuild();
  });
  pairBlock.querySelector('#pairFields').appendChild(w);
  pairFieldEl[f.id] = w;
}

/* WING ANGLE (design doc §14): Eva's "tilt" — the wing's blade turned in the
   top-down plane about its hinge (setWingAngle: an ordinary outline comes back,
   the root anchors untouched, so the builder sees nothing new). The value is the
   outline's own measured angle (wingAngleOf, + backward); the slider runs
   WING_ANGLE_RANGE about the angle the outline was LOADED at (a library shape's
   found angle, or what a design or a hand drawing had) — the range the gate
   holds valid. A turn the outline rule refuses is told and not made. */
const angleRef = {}, angleRange = {};   // per pair key: the angle it was loaded at, and the range measured for it (a library shape's), else WING_ANGLE_RANGE, unmeasured
const angleKey = (k) => (roleOf(k) === 'mid' ? `mid${k}` : roleOf(k));
let angleUndoArmed = true;
function writeAngleRow() {
  const row = document.getElementById('angleRow'), own = params.wingPairs ? editableSpec(editPair) : null;
  row.hidden = !own;
  if (!own) return;
  const a = wingAngleOf(own.points, own.stretch), key = angleKey(editPair);
  if (!(key in angleRef)) angleRef[key] = a;
  const ref = angleRef[key], R = angleRange[key] || WING_ANGLE_RANGE, input = document.getElementById('wingAngle');
  input.min = (ref + R[0]).toFixed(1); input.max = (ref + R[1]).toFixed(1); input.value = a.toFixed(1);
  const off = a - ref;
  document.getElementById('wingAngle-out').textContent = `${a.toFixed(1)}° ${Math.abs(off) < 0.05 ? '' : `(${off > 0 ? '+' : ''}${off.toFixed(1)}°)`}`.trim();
  row.title = 'Turns the wing about its root.';
}
document.getElementById('wingAngle').addEventListener('pointerdown', () => { angleUndoArmed = true; });
document.getElementById('wingAngle').addEventListener('keydown', () => { angleUndoArmed = true; });
document.getElementById('wingAngle').addEventListener('input', (e) => {
  const own = editableSpec(editPair); if (!own) return;
  const bottom = editPair === params.wingPairs - 1, tail = bottom && params.wings.tail && params.wings.tail.points.length ? params.wings.tail : null;
  const r = setWingAngle(own.points, own.stretch, +e.target.value, tail);
  if (!r.ok) { edStatus = `Wing angle: ${r.reason}`; writeAngleRow(); drawMain(); return; }
  if (angleUndoArmed) { pushUndo(); angleUndoArmed = false; }
  own.points = r.points; own.stretch = r.stretch; if (tail && r.tail) params.wings.tail = { ...r.tail, on: params.wings.tail.on };
  edStatus = ''; selectedPoint = -1; writeAngleRow(); writePairFields(); drawMain(); scheduleBuild();
});

function roleOf(k) { const N = params.wingPairs; return k === 0 ? 'first' : k === N - 1 ? 'last' : 'mid'; }
/* The stored spec a pair edits, or null if the pair is LINKED (interpolated). */
function editableSpec(k) {
  const role = roleOf(k);
  if (role !== 'mid') return params.wings[role];
  return params.wings.unlinked[k] || null;
}
function resolvedPair(k) { return resolveWingPairs(params)[k]; }

function drawPairUi() {
  const N = params.wingPairs;
  const tabs = document.getElementById('pairTabs');
  tabs.innerHTML = '';
  pairBlock.hidden = N === 0;
  if (N === 0) return;
  editPair = Math.min(editPair, N - 1);
  for (let k = 0; k < N; k++) {
    const b = document.createElement('button');
    const role = roleOf(k);
    const linked = role === 'mid' && !params.wings.unlinked[k];
    b.className = 'bg-btn' + (k === editPair ? ' is-on' : '') + (linked ? ' bg-linked' : '');
    b.textContent = N === 1 ? 'Pair 1' : `${k + 1} ${role === 'first' ? 'front' : role === 'last' ? 'back' : linked ? 'blended' : 'own'}`;
    b.addEventListener('click', () => { if (editing) startEditing(k); else { editPair = k; selectedPoint = -1; drawPairUi(); drawMain(); } });
    tabs.appendChild(b);
  }
  const role = roleOf(editPair);
  const linked = role === 'mid' && !params.wings.unlinked[editPair];
  const note = document.getElementById('pairNote');
  const lb = document.getElementById('linkBtn');
  document.getElementById('linkRow').hidden = role !== 'mid';
  // TAIL: only on the BOTTOM pair (the last, or the only pair of one)
  document.getElementById('tailRow').hidden = editPair !== N - 1;
  document.getElementById('tailToggle').checked = !!params.wings.tail.on;
  if (role === 'mid') {
    note.textContent = linked ? 'This pair is a blend of the front and back pairs.' : 'This pair has its own outline.';
    lb.textContent = linked ? 'Give it its own outline' : 'Blend it again';
    lb.title = linked ? '' : 'Its own outline is discarded.';
  } else note.textContent = 'Draw its outline in the SVG view: click the wing.';
  writePairFields(); writeAngleRow();
}
document.getElementById('tailToggle').addEventListener('input', (e) => {
  // OFF drops exactly the tail group from the drawn outline; ON brings back the
  // group as last edited (it is stored, never deleted) — see composeOutline.
  params.wings.tail.on = e.target.checked;
  selectedPoint = -1; edStatus = ''; drawPairUi(); drawMain(); scheduleBuild();
});
/* Unlink a middle pair: it starts from exactly what was on screen — its
   interpolated values and curve — and is drawn by hand from then on. */
function unlinkPair(k) {
  if (params.wings.unlinked[k]) return;
  const r = resolvedPair(k);
  const K = Math.max(params.wings.first.points.length, params.wings.last.points.length);
  const spec = {}; for (const f of WING_FIELDS) spec[f.id] = r[f.id];
  spec.points = r.ctrl ? r.ctrl.map((q) => q.slice()) : controlPointsFromDense(r.dense, K);   // the linked pair IS drawn through these (§13.3)
  params.wings.unlinked[k] = spec;
}
document.getElementById('linkBtn').addEventListener('click', () => {
  const k = editPair;
  if (params.wings.unlinked[k]) delete params.wings.unlinked[k];
  else unlinkPair(k);
  selectedPoint = -1; drawPairUi(); drawMain(); scheduleBuild();
});

function writePairFields() {
  if (!params.wingPairs) return;
  const own = editableSpec(editPair);
  const shown = own || resolvedPair(editPair);
  for (const f of WING_FIELDS) {
    const w = pairFieldEl[f.id], input = w.querySelector('input');
    input.value = shown[f.id]; input.disabled = !own;
    document.getElementById(`wf-${f.id}-out`).textContent = fmtVal(f, shown[f.id]);
    w.hidden = !!(f.visibleWhen && !f.visibleWhen(shown, params));
    w.classList.toggle('is-linked', !own);
  }
}

/* SIZE on a body with no proportions shows what the bug IS (its own length
   over the span), not a stored value nothing reads. */
const shownValue = (s) => (s.id === 'bodySize' && !params.bodyRatios ? bodyLengthMm(params) / wingspanOf(params) : params[s.id]);
function writeControls() {
  for (const s of PARAM_SPEC) {
    const input = ctrlEl[s.id].querySelector('input,select');
    if (s.kind === 'bool') input.checked = !!params[s.id]; else input.value = shownValue(s);
  }
  // the CUSTOM entry is offered only once the body is custom
  ctrlEl.bodyType.querySelector('option[value="custom"]').hidden = params.bodyType !== 'custom';
  writeOutputs(); applyVisibility(); drawPairUi();
}
function writeOutputs() {
  for (const s of PARAM_SPEC) if (s.kind === 'range') document.getElementById(`${s.id}-out`).textContent = fmtVal(s, shownValue(s));
  ctrlEl.bodyType.querySelector('option[value="custom"]').hidden = params.bodyType !== 'custom';
  writeBodyNote();
}
function applyVisibility() {
  for (const s of PARAM_SPEC) ctrlEl[s.id].hidden = !!(s.visibleWhen && !s.visibleWhen(params));
  for (const s of [...SECTIONS].reverse()) {
    const d = secEl[s.id];
    const own = s.id === 'pairs' ? params.wingPairs > 0 : PARAM_SPEC.filter((p) => p.section === s.id).some((p) => !ctrlEl[p.id].hidden);
    const kids = SECTIONS.filter((c) => c.parent === s.id).some((c) => !secEl[c.id].hidden);
    d.hidden = !(own || kids);
  }
}

/* ---------------- randomize / reset / designs ---------------- */
let randomSeed = 1;
document.getElementById('randomBtn').addEventListener('click', () => {
  designName = '';
  const r = randomParamsWithBlend((Date.now() ^ (randomSeed++ * 2654435761)) >>> 0);
  pushUndo(); loadParams(r.params); wlApplied = r.blend ? { id: null, label: r.label } : null; drawLibrary();
  wlMsg(r.blend ? `Wings: ${r.label}.` : 'This bug has no wings.');
});
document.getElementById('resetBtn').addEventListener('click', () => { designName = ''; loadParams(defaultParams()); });
/* SET SPECIMEN: one click writes the pose's slider values (forewing sweep from
   its own inner margin, every wing flat, legs tucked, antennae a V) and
   rebuilds; every value stays editable after. The pair being edited is kept. */
function setSpecimen() {
  const r = specimenPose(params), k = editPair;
  loadParams(r.params); editPair = Math.min(k, Math.max(0, params.wingPairs - 1)); drawPairUi(); drawMain();
  wlMsg(r.notes.length ? `Pinned pose. ${r.notes.join('; ')}.` : 'Pinned pose: wings flat, legs tucked under.', r.notes.length > 0);
  return r;
}
document.getElementById('specimenBtn').addEventListener('click', setSpecimen);

/* ---------------- the wing-shape library (design doc §13) ---------------- */
/* A click applies a library shape's OUTLINES (applyWingShape — the one function
   that knows what applying may write); RANDOMIZE WINGS blends two of them
   (randomWingBlend, which re-rolls a blend that crosses or is under the floor).
   Both are undoable: the params before each are kept on a stack (Undo, or
   Ctrl/⌘ Z outside a text field). Shapes are unlabeled; a name typed for one is
   kept in this browser only. */
const undoStack = [];
const UNDO_MAX = 40;
let wlApplied = null;              // { id, label } of the last library action, for the panel
const WL_NAMES = 'parametric-bug-wing-names-v1';
const readNames = () => { try { return JSON.parse(localStorage.getItem(WL_NAMES) || '{}'); } catch { return {}; } };
const wlMsg = (t, bad = false) => { const e = document.getElementById('wlMsg'); e.textContent = t; e.classList.toggle('is-bad', bad); };
function pushUndo() {
  undoStack.push(JSON.parse(JSON.stringify(params)));
  if (undoStack.length > UNDO_MAX) undoStack.shift();
  document.getElementById('wlUndo').disabled = false;
}
function undo() {
  if (!undoStack.length) return false;
  const p = undoStack.pop(), k = editPair;
  loadParams(p); editPair = Math.min(k, Math.max(0, params.wingPairs - 1)); drawPairUi(); drawMain();
  document.getElementById('wlUndo').disabled = !undoStack.length;
  drawLibrary(); wlMsg('Undone.');
  return true;
}
function applyShapeId(id) {
  const s = WING_LIBRARY.find((x) => x.id === id);
  if (!s) return false;
  pushUndo();
  const k = editPair, hadPairs = params.wingPairs, multi = isMultiShape(s);
  loadParams(applyWingShape(params, s));
  // the angle control: centred on the angle each wing was FOUND at, over its
  // measured range (§14) — on a three-pair shape every pair's own (§18)
  const pairs = shapePairs(s), N = pairs.length;
  pairs.forEach((w, i) => { const key = i === 0 ? 'first' : i === N - 1 ? 'last' : `mid${i}`; angleRef[key] = w.sweep; if (w.range) angleRange[key] = w.range; else delete angleRange[key]; });
  editPair = Math.min(k, Math.max(0, params.wingPairs - 1)); drawPairUi(); drawMain();
  wlApplied = { id, label: `#${id}` };
  drawLibrary();
  const count = multi && hadPairs !== params.wingPairs ? ` Wing pairs set to ${params.wingPairs}.` : '';
  wlMsg(params.wingPairs ? `Shape #${id}.${count}` : `Shape #${id} is stored. This bug has no wings.`, !params.wingPairs);
  return true;
}
function randomizeWings(seed) {
  const r = randomWingBlend(params, seed ?? ((Date.now() ^ (randomSeed++ * 2654435761)) >>> 0));
  if (!r.blend) { wlMsg(`Wings not changed: ${r.label}.`, true); return r; }
  pushUndo();
  const k = editPair;
  loadParams(r.params); editPair = Math.min(k, Math.max(0, params.wingPairs - 1)); drawPairUi(); drawMain();
  wlApplied = { id: null, label: r.label };
  drawLibrary();
  wlMsg(`Wings: ${r.label}.${params.wingPairs ? '' : ' This bug has no wings.'}`);
  return r;
}
/* A thumbnail is the shape's two right wings and their mirror, placed as on the
   default bug (editorFrame — the editor's own planform -> world map), filled. */
function shapeSilhouette(s) {
  const base = applyWingShape(defaultParams(), s), loops = [], N = base.wingPairs;   // every pair the shape has (three on a three-pair entry, §18)
  for (let k = 0; k < N; k++) {
    const fr = editorFrame(base, k);
    const pts = k === N - 1 ? composeOutline(base.wings.last.points, base.wings.tail).points : k === 0 ? base.wings.first.points : base.wings.unlinked[k].points;
    const L = sampleOutline(pts).map(([u, w]) => fr.toWorld(u, w));
    loops.push(L, L.map(([x, y]) => [-x, y]));
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const L of loops) for (const [x, y] of L) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const m = 0.04 * Math.max(x1 - x0, y1 - y0), d = loops.map((L) => 'M' + L.map(([x, y]) => `${(x - x0 + m).toFixed(2)} ${(y1 - y + m).toFixed(2)}`).join('L') + 'Z').join('');
  return `<svg viewBox="0 0 ${(x1 - x0 + 2 * m).toFixed(2)} ${(y1 - y0 + 2 * m).toFixed(2)}" aria-hidden="true"><path d="${d}"/></svg>`;
}
const thumbCache = {};
/* The gallery opens on eight unlike shapes; Show all opens the rest. */
const WL_SHORT = [1, 9, 15, 24, 29, 43, 47, 58];
let wlAll = false;
document.getElementById('wlAll').addEventListener('click', () => { wlAll = !wlAll; drawLibrary(); });
function drawLibrary() {
  const grid = document.getElementById('wlGrid'), names = readNames();
  if (!grid.children.length) {
    for (const s of WING_LIBRARY) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.id = s.id;
      b.innerHTML = (thumbCache[s.id] ||= shapeSilhouette(s)) + `<span class="bg-wl-name"></span>`;
      b.classList.toggle('is-three', isMultiShape(s));
      b.addEventListener('click', () => applyShapeId(s.id));
      grid.appendChild(b);
    }
  }
  for (const b of grid.children) {
    const id = +b.dataset.id, nm = names[id] || '';
    b.querySelector('.bg-wl-name').textContent = nm ? `#${id} ${nm}` : `#${id}`;
    b.title = (nm ? `#${id} ${nm}` : `Shape #${id}`) + (b.classList.contains('is-three') ? ', three wing pairs' : '');
    b.classList.toggle('is-on', !!(wlApplied && wlApplied.id === id));
    b.hidden = !(wlAll || WL_SHORT.includes(id) || (wlApplied && wlApplied.id === id));
  }
  const nameEl = document.getElementById('wlName'), id = wlApplied && wlApplied.id;
  nameEl.disabled = !id; nameEl.value = id ? names[id] || '' : '';
  nameEl.placeholder = `Name shape #${id || ''}`; nameEl.hidden = !id;
  document.getElementById('wlAll').textContent = wlAll ? 'Show fewer' : `Show all ${WING_LIBRARY.length}`;
}
document.getElementById('wlName').addEventListener('input', (e) => {
  const id = wlApplied && wlApplied.id; if (!id) return;
  const names = readNames(), v = e.target.value.trim();
  if (v) names[id] = v; else delete names[id];
  try { localStorage.setItem(WL_NAMES, JSON.stringify(names)); } catch {}
  drawLibrary(); e.target.focus();
});
document.getElementById('wlRandom').addEventListener('click', () => randomizeWings());
document.getElementById('wlUndo').addEventListener('click', undo);
window.addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { if (undo()) ev.preventDefault(); }
});

function loadParams(p) {
  params = normalizeParams(p);
  editPair = 0; selectedPoint = -1; editing = false; edStatus = ''; vbox = null;
  wlApplied = null;                // any load ends "this is library shape #n" until the caller says otherwise
  for (const k of Object.keys(angleRef)) delete angleRef[k];   // the angle range re-centres on what was loaded
  for (const k of Object.keys(angleRange)) delete angleRange[k];
  writeControls(); buildNow(true); drawLibrary();
}

const STORE = 'parametric-bug-designs-v1';
const readStore = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } };
const writeStore = (o) => { try { localStorage.setItem(STORE, JSON.stringify(o)); return true; } catch { return false; } };
const designMsg = (t, bad = false) => { const e = document.getElementById('designMsg'); e.textContent = t; e.classList.toggle('is-bad', bad); };
function refreshDesignList() {
  const sel = document.getElementById('designList');
  const names = Object.keys(readStore()).sort();
  sel.innerHTML = names.length ? names.map((n) => `<option>${n.replace(/</g, '&lt;')}</option>`).join('') : '<option value="">— no saved designs —</option>';
}
document.getElementById('saveDesign').addEventListener('click', () => {
  const name = document.getElementById('designName').value.trim();
  if (!name) return designMsg('Name the design first.', true);
  const st = readStore(); st[name] = designFromParams(params, name);
  if (!writeStore(st)) return designMsg('Not saved: browser storage is full or blocked. Use Export file.', true);
  designName = name; refreshDesignList(); document.getElementById('designList').value = name;
  designMsg(`Saved “${name}” in this browser.`);
});
function applyDesign(doc, from) {
  const r = paramsFromDesign(doc);
  if (!r.ok) return designMsg(`Not loaded: ${r.reason}.`, true);
  designName = doc.name || '';
  document.getElementById('designName').value = designName;
  loadParams(r.params);
  designMsg(r.notes.length ? `Loaded ${from}. ${r.notes.join('; ')}.` : `Loaded ${from}.`, r.notes.length > 0);
}
document.getElementById('loadDesign').addEventListener('click', () => {
  const name = document.getElementById('designList').value; const doc = readStore()[name];
  if (!doc) return designMsg('Nothing to load.', true);
  applyDesign(doc, `“${name}”`);
});
document.getElementById('deleteDesign').addEventListener('click', () => {
  const name = document.getElementById('designList').value; const st = readStore();
  if (!st[name]) return;
  delete st[name]; writeStore(st); refreshDesignList(); designMsg(`Deleted “${name}”.`);
});
document.getElementById('exportDesign').addEventListener('click', () => {
  const name = document.getElementById('designName').value.trim() || designName || 'bug-design';
  download(`${name.replace(/[^\w-]+/g, '-')}.bug.json`, JSON.stringify(designFromParams(params, name), null, 1), 'application/json');
});
document.getElementById('importDesign').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { applyDesign(JSON.parse(await f.text()), `“${f.name}”`); } catch { designMsg('Not loaded: the file is not JSON.', true); }
});

/* ---------------- the on-wing outline editor (edges pass, §10) ---------------- */
/* In the TOP view the main viewport can show the SVG projection — exactly what
   Get SVG exports — instead of the 3D render. There, a click on a wing selects
   its pair for editing and the outline editor is drawn ON that wing: the RIGHT
   wing's control points, edited in place; the left wing is the model's mirror
   (its curve is drawn mirrored live while the model rebuilds). While a pair is
   edited it is DISPLAYED FLAT (buildBug's flatPair — dihedral and pitch 0 for
   the picture only), so a screen drag maps exactly onto its outline through
   editorFrame(); the parameters never change from this, and both exports are
   built from the real, tilted model. Drag / add / delete go through the
   geometry module's own move / insert / delete (tail-aware on the bottom
   pair), which BLOCK an edit that would make the outline cross or pinch. */
const stage = document.getElementById('svgStage'), msvg = document.getElementById('mainSvg');
const edBar = document.getElementById('edBar');
const backdrop = { href: null, opacity: 0.6, scale: 1, dx: 0, dy: 0, w: 0, h: 0, cx: 0, cy: 0, aspect: 1 };
let mainMode = 'render';          // 'render' | 'svg' — the TOP view's main viewport
let editing = false;              // a pair is being edited on the wing (svg mode only)
let edStatus = '';
let viewModel = null;             // what the SVG view shows: the model, or (editing a tilted pair) its flat display twin
let vbox = null;                  // the SVG view's frame in world mm {x0, y0, x1, y1}: held while editing so the picture does not jump
const NS = 'http://www.w3.org/2000/svg';
const svgMode = () => viewName === 'top' && mainMode === 'svg';
const isBottom = () => editPair === params.wingPairs - 1;
function shownOutline() {
  const own = editableSpec(editPair);
  if (!own) return null;
  return composeOutline(own.points, isBottom() ? params.wings.tail : null);
}
const editedIsTilted = () => { const r = params.wingPairs ? resolvedPair(editPair) : null; return !!(r && (r.dihedral || r.pitch)); };
/* world mm <-> the view's own units (mm, y down) */
const toV = (x, y) => [x - vbox.x0, vbox.y1 - y];
const fromV = (X, Y) => [X + vbox.x0, vbox.y1 - Y];
function screenToWorld(ev) {
  const pt = msvg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const q = pt.matrixTransform(msvg.getScreenCTM().inverse());
  return fromV(q.x, q.y);
}
function worldToScreen(x, y) {
  const pt = msvg.createSVGPoint(); [pt.x, pt.y] = toV(x, y);
  const q = pt.matrixTransform(msvg.getScreenCTM());
  return [q.x, q.y];
}
const pxPerMm = () => { const m = msvg.getScreenCTM(); return m ? Math.hypot(m.a, m.b) : 1; };
/* The view's frame: the model's projected box with a margin, fitted into the
   free area left of the control panel. Recomputed when not editing; frozen
   while a pair is edited, so the point under the pointer stays put. */
function fitBox(m, keep) {
  const P = m.positions; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  const pad = 0.03 * Math.max(x1 - x0, y1 - y0, 10);
  const b = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  // while a pair is edited the frame is FROZEN: a frame that grew with the
  // wing would rescale the picture under the pointer mid-drag, and the drag
  // would run away from the hand (measured: a 16 px drag moved the apex 7.7 mm)
  if ((keep || splitDrag || eraseDrag) && vbox) return vbox;
  return b;
}
function layoutStage() {
  const area = freeArea();
  msvg.style.left = area.l + 'px'; msvg.style.top = area.t + 'px';
  msvg.style.width = (area.r - area.l) + 'px'; msvg.style.height = (area.b - area.t) + 'px';
}
function drawMain() {
  if (!svgMode()) { stage.hidden = true; edBar.hidden = true; document.body.classList.remove('is-svg'); return; }
  stage.hidden = false; edBar.hidden = false; document.body.classList.add('is-svg');
  document.getElementById('bdCtrls').hidden = !backdrop.href;   // the picture's sliders, once there is one
  layoutStage();
  const m = viewModel || model;
  vbox = fitBox(m, editing);
  const W = vbox.x1 - vbox.x0, H = vbox.y1 - vbox.y0;
  msvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  msvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const out = exportSvg(m, { cutSafe: cutSafeEl.checked && cutReady });
  const fr = out.frame;
  let inner = withThinPreview(out).replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const ox = fr.x0 - fr.margin - vbox.x0, oy = vbox.y1 - (fr.y1 + fr.margin);
  let h = '';
  if (backdrop.href && backdrop.M) {
    // a picture placed by the IMAGE -> BUG fit: its own pixels -> world mm
    // (rotation, scale, offset as fitted), then the toolbar's scale / offset
    h += `<image class="backdrop" href="${backdrop.href}" x="0" y="0" width="${backdrop.nw}" height="${backdrop.nh}" opacity="${backdrop.opacity}" preserveAspectRatio="none" transform="matrix(${viewMatrix(backdrop.M).join(' ')})"/>`;
  } else if (backdrop.href) {
    const bw = backdrop.w * backdrop.scale, bh = bw * backdrop.aspect;
    const cx = backdrop.cx + backdrop.dx * backdrop.w, cy = backdrop.cy + backdrop.dy * backdrop.w;
    const [X, Y] = toV(cx - bw / 2, cy + bh / 2);
    h += `<image class="backdrop" href="${backdrop.href}" x="${X}" y="${Y}" width="${bw}" height="${bh}" opacity="${backdrop.opacity}" preserveAspectRatio="none"/>`;
  }
  h += importOverlay();
  h += `<svg class="bug${backdrop.href ? ' is-traced' : ''}" x="${ox}" y="${oy}" width="${out.widthMm}" height="${out.heightMm}" viewBox="0 0 ${out.widthMm} ${out.heightMm}" overflow="visible">${inner}</svg>`;
  // click targets: every wing's projected contour (right and left), front pair on top
  for (const part of [...m.parts].filter((q) => /^wing\d$|^tail$/.test(q.kind)).sort((a, b) => wingRank(b) - wingRank(a))) {
    const loops = contourLoopsOf(m, part);
    const d = loops.map((L) => 'M' + L.map(([x, y]) => toV(x, y).map((v) => v.toFixed(3)).join(' ')).join('L') + 'Z').join('');
    h += `<path class="wing-hit" data-pair="${part.kind === 'tail' ? params.wingPairs - 1 : +part.kind.slice(4) - 1}" d="${d}"/>`;
  }
  if (editing && params.wingPairs) h += editorMarkup();
  h += splitMarkup();
  msvg.innerHTML = h;
  msvg.classList.toggle('is-erasing', !!(imp && imp.erasing));
  drawEdBar();
}
const wingRank = (q) => (q.kind === 'tail' ? params.wingPairs - 0.5 : +q.kind.slice(4));   // pair 1 is drawn last (on top) in the SVG
function contourLoopsOf(m, part) { return contourLoops(m, part); }
function editorMarkup() {
  const own = editableSpec(editPair);
  const F = editorFrame(params, editPair);
  if (!F) return '';
  const shown = shownOutline();
  const dense = own ? sampleOutline(shown.points) : resolvedPair(editPair).dense;
  const r = pxPerMm(), rad = 5.5 / r, sq = 5 / r;
  const path = (mirror) => 'M' + dense.map(([u, w]) => { const [x, y] = F.toWorld(u, w); return toV(mirror ? -x : x, y).map((v) => v.toFixed(3)).join(' '); }).join('L');
  const [ax, ay] = F.toWorld(...dense[dense.length - 1]), [bx, by] = F.toWorld(...dense[0]);
  const chord = `M${toV(ax, ay).join(' ')}L${toV(bx, by).join(' ')}`;
  let h = `<path class="ed-sel" d="${path(false)}Z"/>`;
  h += `<path class="ed-curve mirror" d="${path(true)}"/><path class="ed-curve${own ? '' : ' is-linked'}" d="${path(false)}"/><path class="ed-chord" d="${chord}"/>`;
  if (own) h += `<path class="ed-curve hit" id="edHit" d="${path(false)}"/>`;
  if (own) shown.points.forEach(([u, w], i) => {
    const [X, Y] = toV(...F.toWorld(u, w));
    const isRoot = i === 0 || i === shown.points.length - 1, tail = shown.tags[i][0] === 'tail';
    h += isRoot
      ? `<rect class="pt root${i === selectedPoint ? ' is-sel' : ''}" data-i="${i}" x="${X - sq}" y="${Y - sq}" width="${2 * sq}" height="${2 * sq}"/>`
      : `<circle class="pt${tail ? ' tail' : ''}${i === selectedPoint ? ' is-sel' : ''}" data-i="${i}" cx="${X}" cy="${Y}" r="${rad}"/>`;
  });
  return h;
}
function drawEdBar() {
  const N = params.wingPairs;
  const title = document.getElementById('edTitle'), unl = document.getElementById('unlinkPair');
  const own = editing && N ? editableSpec(editPair) : null;
  const linked = editing && N && !own;
  unl.hidden = !linked;
  for (const id of ['delPoint', 'edDone']) document.getElementById(id).hidden = !editing;
  document.getElementById('edTailWrap').hidden = !(editing && own && isBottom());
  document.getElementById('edTail').checked = !!(params.wings.tail && params.wings.tail.on);
  document.getElementById('edHelp').hidden = !own;
  document.getElementById('delPoint').disabled = !(own && selectedPoint > 0 && selectedPoint < shownOutline().points.length - 1);
  if (!N) title.textContent = 'No wings to edit';
  else if (!editing) title.textContent = 'Click a wing to edit its outline';
  else {
    const wp = viewModel && viewModel.wingPairs[editPair], thin = wp && wp.thin && wp.thin.thin;
    title.textContent = linked ? `Pair ${editPair + 1} is a blend of pairs 1 and ${N}`
      : `Pair ${editPair + 1}${editedIsTilted() ? ', shown flat' : ''}${thin ? '. The red parts are too thin to print' : ''}`;
  }
  document.getElementById('edStatus').textContent = edStatus;
}
function startEditing(k) {
  editPair = k; selectedPoint = -1; edStatus = ''; editing = true;
  drawPairUi(); buildNow(false);
}
function stopEditing() {
  if (!editing) return;
  editing = false; selectedPoint = -1; edStatus = '';
  buildNow(false);      // the pose comes back: the view shows the real model again
}
/* One edit path for every pair: the bottom pair's edits go through the
   composed (tail-aware) operations, the rest through the plain ones. */
function applyEdit(op, ...args) {
  const own = editableSpec(editPair);
  if (isBottom()) {
    const f = { move: moveComposed, insert: insertComposed, del: deleteComposed }[op];
    const r = f(own.points, params.wings.tail, ...args);
    if (r.ok) { own.points = r.base; params.wings.tail = r.tail; }
    return r;
  }
  const f = { move: moveControlPoint, insert: insertControlPoint, del: deleteControlPoint }[op];
  const r = f(own.points, ...args);
  if (r.ok) own.points = r.points;
  return r;
}
const outlinePointAt = (ev) => editorFrame(params, editPair).fromWorld(...screenToWorld(ev));
function committed() { drawMain(); scheduleBuild(); }
let drag = null;
msvg.addEventListener('pointerdown', (ev) => {
  if (importPointerDown(ev)) return;
  const i = ev.target.dataset?.i;
  if (editing && i !== undefined && editableSpec(editPair)) {
    selectedPoint = +i; drag = { i: +i, id: ev.pointerId };
    msvg.setPointerCapture(ev.pointerId);
    edStatus = ''; drawMain(); return;
  }
  if (editing && ev.target.id === 'edHit') return;          // a double-click on the curve adds a point
  const pair = ev.target.dataset?.pair;
  if (pair !== undefined) { if (!editing || +pair !== editPair) startEditing(+pair); return; }
  if (editing) stopEditing();                                // a click on bare paper ends the edit
});
msvg.addEventListener('pointermove', (ev) => {
  if (importPointerMove(ev)) return;
  if (!drag || ev.pointerId !== drag.id) return;
  const r = applyEdit('move', drag.i, outlinePointAt(ev));
  if (r.ok) { edStatus = ''; committed(); }
  else { edStatus = `Not changed: ${r.reason}.`; stats.blocked++; drawEdBar(); }
});
const endDrag = (ev) => { importPointerUp(ev); if (drag && ev.pointerId === drag.id) drag = null; };
msvg.addEventListener('pointerup', endDrag); msvg.addEventListener('pointercancel', endDrag);
msvg.addEventListener('dblclick', (ev) => {
  if (!editing) return;
  const own = editableSpec(editPair); if (!own) return;
  const r = applyEdit('insert', outlinePointAt(ev));
  if (r.ok) { selectedPoint = r.index; edStatus = ''; committed(); }
  else { edStatus = `Not changed: ${r.reason}.`; drawEdBar(); }
});
function deleteSelected() {
  const own = editableSpec(editPair); if (!editing || !own || selectedPoint < 0) return;
  const r = applyEdit('del', selectedPoint);
  if (r.ok) { selectedPoint = -1; edStatus = ''; committed(); }
  else { edStatus = `Not changed: ${r.reason}.`; drawEdBar(); }
}
msvg.addEventListener('contextmenu', (ev) => { const i = ev.target.dataset?.i; if (i === undefined || !editing) return; ev.preventDefault(); selectedPoint = +i; deleteSelected(); });
document.getElementById('delPoint').addEventListener('click', deleteSelected);
document.getElementById('edDone').addEventListener('click', stopEditing);
document.getElementById('unlinkPair').addEventListener('click', () => { unlinkPair(editPair); startEditing(editPair); });
document.getElementById('edTail').addEventListener('input', (e) => { params.wings.tail.on = e.target.checked; selectedPoint = -1; edStatus = ''; drawPairUi(); scheduleBuild(); });
window.addEventListener('keydown', (ev) => {
  if (document.activeElement?.tagName === 'INPUT') return;
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedPoint > 0) deleteSelected();
  if (ev.key === 'Escape') stopEditing();
});
document.getElementById('viewToggle').addEventListener('click', (e) => {
  const v = e.target.dataset?.main; if (!v) return;
  mainMode = v;
  if (v !== 'svg') stopEditing();
  if (v === 'svg' && viewName !== 'top') setView('top'); else drawViewBar();
  vbox = null; buildNow(false);
});

/* The REFERENCE BACKDROP: an image behind the whole bug in the SVG view, to
   trace over. It is placed in WORLD millimetres (centred on the bug, as wide as
   the bug when loaded), so it stays put while the outline is edited; scale and
   offset are relative to that size. It is a tracing aid: never saved, never
   exported. */
for (const [id, k] of [['bdOpacity', 'opacity'], ['bdScale', 'scale'], ['bdX', 'dx'], ['bdY', 'dy']]) {
  document.getElementById(id).addEventListener('input', (e) => { backdrop[k] = +e.target.value; drawMain(); });
}
function placeBackdrop(href, aspect) {
  const P = model.positions; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  Object.assign(backdrop, { href, aspect, w: x1 - x0, cx: 0, cy: (y0 + y1) / 2, M: null });
  drawMain();
}
document.getElementById('bdFile').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => { const img = new Image(); img.onload = () => placeBackdrop(rd.result, img.naturalHeight / img.naturalWidth || 1); img.src = rd.result; };
  rd.readAsDataURL(f);
});
document.getElementById('bdClear').addEventListener('click', () => { backdrop.href = null; backdrop.M = null; drawMain(); });

/* ---------------- IMAGE -> BUG (design doc §11) ---------------- */
/* A top-down picture, pasted, dropped or loaded, is drawn to a canvas at most
   WORK_MAX px on its long side and handed to bug-image.js's imageToBug, which
   returns ORDINARY params (control points, sliders) — loaded like a design. The
   bug the picture is fitted onto is the one on screen when it arrived (its legs,
   antennae, venation, floor and edges are kept; the body and wings come from the
   picture), and every refit starts again from that snapshot, so moving a slider
   twice does not compound. The picture becomes the reference backdrop, placed in
   world mm by the fit's own transform (rotation, scale, offset), so the fit and
   the source can be compared in Top -> SVG. A refit REPLACES the wings and body
   — editing after a fit is ordinary editing, and the next refit discards it. */
let imp = null;                  // { work: ImageData, href, nw, nh, f, base, erase, opts, result, Mwork, erasing, flip }
let splitDrag = null, eraseDrag = null;
const imEl = (id) => document.getElementById(id);
function viewMatrix(M) {
  const sc = backdrop.scale, w = backdrop.w || 1, cx = backdrop.cx, cy = backdrop.cy;
  return [sc * M[0], -sc * M[1], sc * M[2], -sc * M[3],
    sc * M[4] + (1 - sc) * cx + backdrop.dx * w - vbox.x0,
    vbox.y1 - sc * M[5] - (1 - sc) * cy - backdrop.dy * w];
}
const invAffine = (M) => { const d = M[0] * M[3] - M[2] * M[1]; return (x, y) => { const X = x - M[4], Y = y - M[5]; return [(M[3] * X - M[2] * Y) / d, (-M[1] * X + M[0] * Y) / d]; }; };
const applyAffine = (M, px, py) => [M[0] * px + M[2] * py + M[4], M[1] * px + M[3] * py + M[5]];
/* the toolbar's scale / offset applied to a world point (the backdrop's own) */
const bdWorld = ([x, y]) => [backdrop.scale * x + (1 - backdrop.scale) * backdrop.cx + backdrop.dx * (backdrop.w || 1), backdrop.scale * y + (1 - backdrop.scale) * backdrop.cy + backdrop.dy * (backdrop.w || 1)];
function bugWingspan() {
  if (!model) return 72;
  let x = 0; for (const q of model.parts.filter((p) => /^wing\d$/.test(p.kind) && p.side === 'R')) for (let v = q.v0; v < q.v1; v++) x = Math.max(x, model.positions[3 * v]);
  return x > 0 ? 2 * x : 72;
}
function importOpts() {
  return {
    threshold: imEl('imThrAuto').checked ? null : +imEl('imThr').value,
    lightOnDark: imp && imp.polarityTouched ? imEl('imInvert').checked : null,
    wingspanMm: +imEl('imSpan').value, toleranceMm: +imEl('imTol').value,
    pairs: imEl('imPairs').value, tail: imEl('imTail').checked, flip: !!(imp && imp.flip),
    erase: imp && imp.erase, split: imp && imp.split, splits: imp && imp.splits,
  };
}
async function loadPicture(file) {
  if (!file || !/^image\//.test(file.type)) { imMsg('That file is not a picture.', true); return; }
  const href = await new Promise((res, rej) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = rej; rd.readAsDataURL(file); });
  const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('unreadable')); im.src = href; }).catch(() => null);
  if (!img) { imMsg('That picture could not be read.', true); return; }
  const nw = img.naturalWidth, nh = img.naturalHeight, f = Math.min(1, WORK_MAX / Math.max(nw, nh));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(nw * f)); c.height = Math.max(1, Math.round(nh * f));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // a transparent PNG reads as white paper
  g.drawImage(img, 0, 0, c.width, c.height);
  const work = g.getImageData(0, 0, c.width, c.height);
  const base = JSON.parse(JSON.stringify(params));
  imp = { work, href, nw, nh, f: c.width / nw, base, erase: new Uint8Array(c.width * c.height), split: null, splits: null, flip: false, polarityTouched: false, erasing: false, name: file.name || 'pasted picture' };
  imEl('imSpan').value = Math.min(130, Math.max(20, bugWingspan()));
  imEl('imThrAuto').checked = true;
  imEl('imCtrls').hidden = false; imEl('imClose').hidden = false; imEl('imSec').open = true;
  // the picture is seen in the TOP view's SVG mode
  if (viewName !== 'top') setView('top');
  if (mainMode !== 'svg') document.querySelector('#viewToggle button[data-main="svg"]').click();
  refit({ reframe: true });
}
function imMsg(t, bad = false) { const e = imEl('imMsg'); e.textContent = t; e.classList.toggle('is-bad', bad); e.classList.toggle('is-ok', !bad && !!t); }
/* Run the fit on the picture and, if it worked, load its params. A refused fit
   changes nothing about the bug (never a broken bug) and says why. */
function refit({ reframe = false, live = false } = {}) {
  if (!imp) return null;
  const t = performance.now();
  const r = imageToBug(imp.work, imp.base, importOpts());
  r.ms = performance.now() - t;
  imp.result = r;
  // the threshold slider shows what was used
  imEl('imThr').value = Math.round(r.seg.stats.threshold);
  if (!imp.polarityTouched) imEl('imInvert').checked = r.seg.stats.lightOnDark;
  writeImportOutputs();
  if (r.ok) {
    imp.Mwork = r.transform.matrix;
    imp.split = r.split && r.mode === 'split' ? { outer: r.split.outer.slice(), root: r.split.root.slice() } : null;
    imp.splits = r.mode === 'split3' && r.splits ? r.splits.map((q) => ({ outer: q.outer.slice(), root: q.root.slice() })) : null;   // the two lines of a three-pair split (§18), front first
    imp.lastGood = r;
    const keepFrame = live && vbox;
    params = normalizeParams(r.params);
    editPair = 0; selectedPoint = -1; editing = false; edStatus = '';
    if (!keepFrame) vbox = null;
    writeControls();
    placeImportBackdrop();
    buildNow(reframe && !live);
    imMsg(importSummary(r));
  } else {
    if (!imp.Mwork) {
      // nothing fitted yet: show the picture upright, 80 mm wide at the origin, so the brush has something to erase against
      const W = imp.work.width, H = imp.work.height, sc = 80 / W;
      imp.Mwork = [sc, 0, 0, -sc, -40, (sc * H) / 2];
    }
    placeImportBackdrop();
    // a refusal turns "show what was found" ON: the outline of the shape the
    // fit was working on, and what it dropped as clutter, is what to erase against
    imEl('imSeg').checked = true;
    writeImportOutputs();
    drawMain();
    imMsg(`Not fitted: ${r.reason}.${imp.lastGood ? ' The last good fit is on screen.' : ' The bug did not change.'}`, true);
  }
  return r;
}
function placeImportBackdrop() {
  const M = imp.Mwork, f = imp.f;
  Object.assign(backdrop, { href: imp.href, M: [M[0] * f, M[1] * f, M[2] * f, M[3] * f, M[4], M[5]], nw: imp.nw, nh: imp.nh, w: bugWingspan(), cx: 0, cy: 0, scale: 1, dx: 0, dy: 0 });
  imEl('bdScale').value = 1; imEl('bdX').value = 0; imEl('bdY').value = 0;
}
function importSummary(r) {
  const n = r.pairs.length, b = r.body, st = r.seg.stats, op = st.otherPolarity || {};
  const out = [`Fitted ${n} wing pair${n > 1 ? 's' : ''}, within ${Math.max(...r.pairs.map((q) => q.maxDevMm)).toFixed(1)} mm of the picture.`];
  if (r.mode === 'split') out.push('The wings are one shape in the picture. Drag the pink line in the SVG view to set where they divide.');
  if (r.mode === 'split3') out.push(`The wings are one shape in the picture. Drag the two pink lines in the SVG view to set where they divide.${r.splits && r.splits.some((q) => !q.confident) ? ' Not every line has a notch behind it.' : ''}`);
  if (r.pairs.some((q) => q.tail && !q.tail.inline)) out.push('A tail was found.');
  out.push(b.source === 'measured' ? `Body measured: ${b.bodyLengthMm.toFixed(1)} mm long.` : `Body estimated from the wingspan: ${b.bodyLengthMm.toFixed(1)} mm long.`);
  const left = st.marksIgnored + st.groundDropped + (op.groundDropped || 0) + st.framesDropped + (op.framesDropped || 0);
  if (left) out.push(`${left} other shape${left > 1 ? 's' : ''} left out, amber in the SVG view.`);
  if (model && model.floorViolations.length) out.push('The red parts are too thin to print. Widen them, or lower Thinnest part under Print.');
  return out.join(' ');
}
function writeImportOutputs() {
  imEl('imThr-out').textContent = imEl('imThr').value;
  // the slider IS the fit's wingspan (tip to tip); the readout also says when
  // the bug on screen is not that wide — a refused refit leaves the last good
  // fit on screen, and editing the wings afterwards changes the span
  const asked = +imEl('imSpan').value, shown = model ? bugWingspan() : asked;
  imEl('imSpan-out').textContent = Math.abs(shown - asked) > 0.5 ? `${asked.toFixed(1)} mm (now ${shown.toFixed(1)})` : `${asked.toFixed(1)} mm`;
  imEl('imTol-out').textContent = `${(+imEl('imTol').value).toFixed(2)} mm`;
  imEl('imBrush-out').textContent = `${imEl('imBrush').value} px`;
}
/* the teal outline of what was found and the red of what was erased, in the
   picture's own pixels placed by the same transform as the backdrop */
function importOverlay() {
  if (!imp || !imp.Mwork || !imEl('imSeg').checked) return '';
  const r = imp.result, M = imp.Mwork, W = imp.work.width;
  let h = '';
  const seg = r && r.seg;
  if (seg && seg.mask) {
    const loop = traceOuter(seg.mask, W, imp.work.height);
    if (loop.length) h += `<path class="im-seg" d="M${loop.map(([i, j]) => toV(...bdWorld(applyAffine(M, i, j))).map((v) => v.toFixed(2)).join(' ')).join('L')}Z"/>`;
  }
  // what was dropped as CLUTTER (the ground, a sheet, detached marks): amber
  if (seg && seg.clutter) {
    if (imp.clutterOf !== seg.clutter) {
      const c = document.createElement('canvas'); c.width = W; c.height = imp.work.height;
      const g = c.getContext('2d'), id = g.createImageData(W, imp.work.height);
      for (let k = 0; k < seg.clutter.length; k++) if (seg.clutter[k]) { id.data[4 * k] = 230; id.data[4 * k + 1] = 160; id.data[4 * k + 2] = 40; id.data[4 * k + 3] = 120; }
      g.putImageData(id, 0, 0); imp.clutterHref = c.toDataURL(); imp.clutterOf = seg.clutter;
    }
    const sc = backdrop.scale;
    const m = [sc * M[0], -sc * M[1], sc * M[2], -sc * M[3], sc * M[4] + (1 - sc) * backdrop.cx + backdrop.dx * (backdrop.w || 1) - vbox.x0, vbox.y1 - sc * M[5] - (1 - sc) * backdrop.cy - backdrop.dy * (backdrop.w || 1)];
    h += `<image class="im-clutter" href="${imp.clutterHref}" x="0" y="0" width="${W}" height="${imp.work.height}" transform="matrix(${m.join(' ')})" preserveAspectRatio="none" style="pointer-events:none"/>`;
  }
  let any = false; for (const e of imp.erase) if (e) { any = true; break; }
  if (any) {
    if (!imp.eraseHref || imp.eraseDirty) {
      const c = document.createElement('canvas'); c.width = W; c.height = imp.work.height;
      const g = c.getContext('2d'), id = g.createImageData(W, imp.work.height);
      for (let k = 0; k < imp.erase.length; k++) if (imp.erase[k]) { id.data[4 * k] = 229; id.data[4 * k + 1] = 72; id.data[4 * k + 2] = 77; id.data[4 * k + 3] = 140; }
      g.putImageData(id, 0, 0); imp.eraseHref = c.toDataURL(); imp.eraseDirty = false;
    }
    const sc = backdrop.scale;
    const m = [sc * M[0], -sc * M[1], sc * M[2], -sc * M[3], sc * M[4] + (1 - sc) * backdrop.cx + backdrop.dx * (backdrop.w || 1) - vbox.x0, vbox.y1 - sc * M[5] - (1 - sc) * backdrop.cy - backdrop.dy * (backdrop.w || 1)];
    h += `<image href="${imp.eraseHref}" x="0" y="0" width="${W}" height="${imp.work.height}" transform="matrix(${m.join(' ')})" preserveAspectRatio="none" style="pointer-events:none"/>`;
  }
  return h;
}
/* the SPLIT LINE between the two pairs of one wing mass: right wing solid with
   two handles, left mirrored dashed */
function splitMarkup() {
  if (!imp || !imp.result || !imp.result.ok) return '';
  const lines = imp.result.mode === 'split' && imp.split ? [imp.split] : imp.result.mode === 'split3' && imp.splits ? imp.splits : [];
  if (!lines.length) return '';
  const r = 6 / pxPerMm();
  const L = (a, b, cls) => `<line class="im-split${cls}" x1="${toV(...a)[0]}" y1="${toV(...a)[1]}" x2="${toV(...b)[0]}" y2="${toV(...b)[1]}"/>`;
  let h = '';
  lines.forEach(({ outer, root }, n) => {
    h += L(root, outer, '') + L([-root[0], root[1]], [-outer[0], outer[1]], ' mirror');
    for (const [k, q] of [['outer', outer], ['root', root]]) { const [X, Y] = toV(...q); h += `<circle class="im-h" data-split="${k}" data-line="${n}" cx="${X}" cy="${Y}" r="${r}"/>`; }
  });
  return h;
}
function eraseAt(ev) {
  const [x, y] = screenToWorld(ev);
  // the backdrop's world -> picture px (undo the toolbar's scale / offset first)
  const sc = backdrop.scale, w = backdrop.w || 1;
  const wx = (x - (1 - sc) * backdrop.cx - backdrop.dx * w) / sc, wy = (y - (1 - sc) * backdrop.cy - backdrop.dy * w) / sc;
  const [px, py] = invAffine(imp.Mwork)(wx, wy);
  const R = +imEl('imBrush').value, W = imp.work.width, H = imp.work.height;
  for (let j = Math.max(0, Math.floor(py - R)); j <= Math.min(H - 1, Math.ceil(py + R)); j++) for (let i = Math.max(0, Math.floor(px - R)); i <= Math.min(W - 1, Math.ceil(px + R)); i++) if ((i + 0.5 - px) ** 2 + (j + 0.5 - py) ** 2 <= R * R) imp.erase[j * W + i] = 1;
  imp.eraseDirty = true;
}
let splitFrame = 0;
function importPointerDown(ev) {
  if (!imp) return false;
  const k = ev.target.dataset?.split;
  if (k) { splitDrag = { k, line: +(ev.target.dataset.line || 0), id: ev.pointerId }; msvg.setPointerCapture(ev.pointerId); return true; }
  if (imp.erasing) { eraseDrag = { id: ev.pointerId }; msvg.setPointerCapture(ev.pointerId); eraseAt(ev); drawMain(); return true; }
  return false;
}
function importPointerMove(ev) {
  if (splitDrag && ev.pointerId === splitDrag.id) {
    if (imp.splits) imp.splits[splitDrag.line][splitDrag.k] = screenToWorld(ev); else imp.split[splitDrag.k] = screenToWorld(ev);
    // a refit per animation frame: both pairs refit live from the moved line
    if (!splitFrame) splitFrame = requestAnimationFrame(() => { splitFrame = 0; refit({ live: true }); });
    else drawMain();
    return true;
  }
  if (eraseDrag && ev.pointerId === eraseDrag.id) { eraseAt(ev); drawMain(); return true; }
  return false;
}
function importPointerUp(ev) {
  if (splitDrag && ev.pointerId === splitDrag.id) { splitDrag = null; if (splitFrame) { cancelAnimationFrame(splitFrame); splitFrame = 0; } refit({ live: true }); }
  if (eraseDrag && ev.pointerId === eraseDrag.id) { eraseDrag = null; refit({ live: true }); }
}
imEl('imFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadPicture(f); });
document.addEventListener('paste', (e) => {
  if (document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type === 'text') return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (item) { e.preventDefault(); loadPicture(item.getAsFile()); }
});
window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) { e.preventDefault(); document.body.classList.add('is-dropping'); } });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('is-dropping'); });
window.addEventListener('drop', (e) => {
  document.body.classList.remove('is-dropping');
  const f = [...(e.dataTransfer?.files || [])].find((x) => /^image\//.test(x.type));
  if (f) { e.preventDefault(); loadPicture(f); }
});
let refitTimer = 0;
const refitSoon = () => { clearTimeout(refitTimer); refitTimer = setTimeout(() => refit({ live: true }), 60); };
for (const id of ['imThr', 'imSpan', 'imTol', 'imBrush']) imEl(id).addEventListener('input', () => { writeImportOutputs(); if (id === 'imThr') imEl('imThrAuto').checked = false; if (id === 'imSpan') imp && (imp.split = null, imp.splits = null); if (id !== 'imBrush') refitSoon(); });
imEl('imThrAuto').addEventListener('change', () => refit({ live: true }));
imEl('imInvert').addEventListener('change', () => { if (imp) imp.polarityTouched = true; imEl('imThrAuto').checked = true; refit({ live: true }); });
imEl('imPairs').addEventListener('change', () => { if (imp) { imp.split = null; imp.splits = null; } refit({ live: true }); });
imEl('imTail').addEventListener('change', () => refit({ live: true }));
imEl('imFlip').addEventListener('click', () => { if (!imp) return; imp.flip = !imp.flip; imp.split = null; imp.splits = null; refit({ reframe: true }); });
imEl('imErase').addEventListener('click', () => { if (!imp) return; imp.erasing = !imp.erasing; imEl('imErase').classList.toggle('is-on', imp.erasing); imEl('imBrushRow').hidden = !imp.erasing; if (imp.erasing && editing) stopEditing(); drawMain(); });
imEl('imEraseClear').addEventListener('click', () => { if (!imp) return; imp.erase.fill(0); imp.eraseDirty = true; refit({ live: true }); });
imEl('imSeg').addEventListener('change', () => drawMain());
imEl('imClose').addEventListener('click', () => {
  imp = null; backdrop.href = null; backdrop.M = null;
  imEl('imCtrls').hidden = true; imEl('imClose').hidden = true; imEl('imErase').classList.remove('is-on'); imMsg('');
  drawMain();
});
writeImportOutputs();

/* ---------------- build ---------------- */
let pending = 0, idleTimer = 0;
const stats = { buildMs: 0, mirror: null, cutRegions: null, blocked: 0 };
function scheduleBuild() {
  syncBody();
  if (pending) return;
  pending = requestAnimationFrame(() => { pending = 0; buildNow(false); });
}
/* ONE model for the 3D view, the readout and both exports. While a TILTED pair
   is edited on the SVG view, the view shows its flat display twin (built with
   buildBug's flatPair) and the real model is rebuilt when the hand rests — and
   always before an export (realModel()). */
let modelStale = false;
function realModel() { if (modelStale) { const shown = viewModel === model; model = buildBug(params); if (shown) viewModel = model; modelStale = false; rebuildMesh(); } return model; }
/* While a slider or an outline point is HELD, a bug with cutouts is built as a draft (buildBug's
   opts.draft: square edges, a coarser cut); the full model follows on release. */
let sliding = false;
addEventListener('pointerdown', (e) => { sliding = !!(e.target.matches && e.target.matches('input[type=range]')); }, true);
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, (e) => { if (t === 'blur' && e.target !== window) return; sliding = false; setTimeout(() => { if (model && model.draft) scheduleBuild(); }); }, true);
function buildNow(reframe) {
  syncBody(); writeBodyNote();
  const t = performance.now();
  const flat = editing && svgMode() && editedIsTilted(), draft = (sliding || !!drag) && params.venation === 'cutouts' && !reframe;
  if (flat) { viewModel = buildBug(params, { flatPair: editPair }); modelStale = true; if (!model) model = viewModel; }
  else { model = buildBug(params, { draft }); viewModel = model; modelStale = draft; }
  stats.buildMs = performance.now() - t;
  // a refusal message describes the model it was shown for; once that model is
  // gone, so is the message (the readout's STL BLOCKED line stays live)
  if (!flat && !model.floorViolations.length) document.getElementById('exportMsg').textContent = '';
  stats.mirror = null; cutReady = false;
  if (!flat) rebuildMesh();
  if (reframe) setView(viewName); else { render(); drawMain(); }
  writeSvgNote();
  writeReadout();
  if (imp) writeImportOutputs();   // the wingspan readout names the bug on screen
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (modelStale) { const draft = model.draft; realModel(); render(); if (draft) drawMain(); }
    stats.mirror = mirrorDiff(model);
    if (cutSafeEl.checked) { cutReady = true; drawMain(); }
    writeSvgNote(); writeReadout();
  }, 350);
}

const cutSafeEl = document.getElementById('cutSafe');
let cutReady = false;     // the cut-safe union is a raster pass: computed when the hand rests
cutSafeEl.addEventListener('change', () => { cutReady = cutSafeEl.checked; drawMain(); writeSvgNote(); writeReadout(); });
/* The VIEW (never the downloaded file) also carries the floor's red runs,
   projected with the export's own frame, so a thin pair shows red there too. */
function withThinPreview(out) {
  const m = viewModel || model;
  const seg = m.wingPairs.flatMap((w) => w.thinSegments || []);
  let svg = out.svg;
  if (seg.length && out.frame) {
    const { x0, y1, margin } = out.frame, X = (x) => (x - x0 + margin).toFixed(3), Y = (y) => (y1 - y + margin).toFixed(3);
    let d = ''; for (let i = 0; i + 1 < seg.length; i += 2) d += `M${X(seg[i][0])} ${Y(seg[i][1])}L${X(seg[i + 1][0])} ${Y(seg[i + 1][1])}`;
    svg = svg.replace('</svg>', `<path class="thin-preview" d="${d}" fill="none" stroke="#e5484d" stroke-width="0.9" stroke-linecap="round"/></svg>`);
  }
  return svg;
}
function writeSvgNote() {
  const out = exportSvg(model, { cutSafe: false });
  if (cutSafeEl.checked && cutReady) stats.cutRegions = exportSvg(model, { cutSafe: true }).regions;
  document.getElementById('svgNote').textContent = `SVG ${out.widthMm.toFixed(1)} × ${out.heightMm.toFixed(1)} mm.${cutSafeEl.checked && cutReady ? ` ${stats.cutRegions} piece${stats.cutRegions === 1 ? '' : 's'}.` : ''}`;
}

/* The builder's notes, said plainly. A note with no line here is shown as it is. */
const NOTES = [
  [/^pair (\d+): scallop depth reduced/, (k) => `Scallops on wing pair ${k} are shallower than asked: deeper ones would cross`],
  [/^pair (\d+): the cutouts could not be cut/, (k) => `Wing pair ${k} is solid: its cutouts could not be made`],
  [/^pair (\d+): (?:the junction blend could not|the blended root would|the rounded edge could not)/, (k) => `Wing pair ${k} keeps its drawn root`],
  [/^pair (\d+): the TAIL does not fit/, (k) => `The tail does not fit wing pair ${k} and is not drawn`],
  [/^pair (\d+): the interpolated outline crossed/, (k) => `Wing pair ${k} is blended a little nearer to its neighbour, so it does not cross itself`],
  [/^pair (\d+): its drawn root is narrow/, (k) => `The root of wing pair ${k} is already narrow, so the pinch is smaller`],
];
const plainNote = (t) => { for (const [re, f] of NOTES) { const m = re.exec(t); if (m) return f(m[1]); } return t[0].toUpperCase() + t.slice(1); };
const thinText = () => [...new Set(model.floorViolations.map((v) => v.pair + 1))].map((k) => `Wing pair ${k} is thinner than ${params.minDiameter.toFixed(1)} mm.`).join(' ');
/* Under the export buttons: size, triangles, and anything wrong. (mirrorDiff, part
   counts and build times stay in __bug.stats, for the tools.) */
function writeReadout() {
  const b = modelBox(), n = model.triangleCount, bad = [];
  if (stats.mirror) bad.push('The two sides are not mirror images');
  if (model.floorViolations.length) bad.push(`${thinText()} It cannot be saved as an STL`);
  for (const t of new Set(model.notes.map(plainNote))) bad.push(t);
  const el = document.getElementById('readout');
  el.innerHTML = `<b>${(b.x1 - b.x0).toFixed(1)} × ${(b.y1 - b.y0).toFixed(1)} × ${(b.z1 - b.z0).toFixed(1)} mm</b> · ${n.toLocaleString('en')} triangles · ${((84 + 50 * n) / 1048576).toFixed(1)} MB STL`;
  for (const t of bad) { const p = document.createElement('p'); p.className = 'bg-bad'; p.textContent = `${t}.`; el.appendChild(p); }
}

/* ---------------- exports ---------------- */
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const stem = () => `bug-${(designName || 'custom').replace(/[^\w-]+/g, '-')}`;
function tryExportStl() {
  try { return { ok: true, bytes: exportStl(realModel()) }; }
  catch (e) { if (e instanceof FloorError) return { ok: false, reason: e.message }; throw e; }
}
document.getElementById('exportStl').addEventListener('click', () => {
  const r = tryExportStl();
  const msg = document.getElementById('exportMsg');
  if (r.ok) { msg.textContent = ''; download(`${stem()}.stl`, r.bytes, 'model/stl'); }
  else msg.textContent = `STL not saved. ${thinText()} Widen the red parts, or lower Thinnest part.`;
});
document.getElementById('exportSvg').addEventListener('click', () => download(`${stem()}${cutSafeEl.checked ? '-cutsafe' : ''}.svg`, exportSvg(realModel(), { cutSafe: cutSafeEl.checked }).svg, 'image/svg+xml'));
document.getElementById('viewButtons').addEventListener('click', (e) => { const v = e.target.dataset?.view; if (!v) return; if (v === 'top' && mainMode === 'svg') document.querySelector('#viewToggle [data-main="render"]').click(); setView(v); });

/* ---------------- test chrome (read by tools/shot-bug-sheet.mjs) ---------------- */
window.__bug = {
  setParams: (p) => loadParams(p),
  specimen: () => setSpecimen().notes,
  getParams: () => JSON.parse(JSON.stringify(params)),
  setView: (v) => setView(v),
  // a close-up for the contact sheet: target and direction in MODEL mm (x right, y head, z up)
  lookAt: (t, d, dist) => {
    const c = new THREE.Vector3(t[0], t[2], -t[1]), dir = new THREE.Vector3(d[0], d[2], -d[1]).normalize();
    camera.position.copy(c).addScaledVector(dir, dist); camera.up.set(0, 1, 0); controls.target.copy(c);
    camera.near = dist / 50; camera.far = dist * 20; camera.updateProjectionMatrix(); controls.update(); render();
  },
  svg: (cutSafe = false) => exportSvg(model, { cutSafe }),
  stl: () => Array.from(exportStl(model, { allowBelowFloor: true })),   // the sheet compares bytes; the page's own button refuses
  tryStl: () => { const r = tryExportStl(); return r.ok ? { ok: true, bytes: r.bytes.length } : r; },
  modelInfo: () => { let h = 0; for (const x of model.positions) h = (Math.imul(h, 31) + Math.round(x * 1e6)) | 0; return { triangles: model.triangleCount, draft: !!model.draft, hash: h }; },
  thinView: () => ({ svgRed: document.querySelectorAll('#mainSvg .thin-preview').length, tinted: root.children.filter((c) => c.material === MAT.thinWing || c.material === MAT.thinWingSmooth).length, redSegments: root.children.filter((c) => c.isLineSegments).reduce((n, c) => n + c.geometry.attributes.position.count / 2, 0) }),
  floor: () => ({ violations: model.floorViolations.map((v) => ({ ...v })), pairs: model.wingPairs.map((w) => ({ hasTail: w.hasTail, thin: w.thin })) }),
  venation: () => model.wingPairs.map((w) => (w.venation ? { stats: w.venation.stats, veinFloor: w.veinFloor } : null)),
  tailPoints: () => { const s = window.__bug.getParams(); return s.wings.tail; },
  triangleCount: () => model.triangleCount,
  notes: () => model.notes.slice(),
  editPair: (k) => { editPair = k; selectedPoint = -1; drawPairUi(); drawMain(); },
  // the wing-angle control of the edited pair (§14): its state, and a REAL input event
  angle: () => { const i = document.getElementById('wingAngle'); return { hidden: document.getElementById('angleRow').hidden, value: +i.value, min: +i.min, max: +i.max, out: document.getElementById('wingAngle-out').textContent }; },
  setAngle: (v) => { const i = document.getElementById('wingAngle'); i.value = v; i.dispatchEvent(new Event('input')); return +i.value; },
  // the on-wing editor (Top view, SVG mode)
  setMain: (v) => document.querySelector(`#viewToggle button[data-main="${v}"]`).click(),
  mainMode: () => mainMode,
  editing: () => (editing ? editPair : -1),
  startEditing: (k) => startEditing(k),
  stopEditing: () => stopEditing(),
  // the screen position of control point i of the edited pair (for REAL
  // drags), on the wing in the SVG view; index i is into the outline AS DRAWN
  // (the tail's points included on the bottom pair)
  pointScreen: (i) => { const p = shownOutline().points[i]; return worldToScreen(...editorFrame(params, editPair).toWorld(p[0], p[1])); },
  uvScreen: (u, w) => worldToScreen(...editorFrame(params, editPair).toWorld(u, w)),
  worldScreen: (x, y) => worldToScreen(x, y),
  screenWorld: (cx, cy) => screenToWorld({ clientX: cx, clientY: cy }),
  shownTags: () => shownOutline().tags.map((t) => t.slice()),
  shownPoints: () => shownOutline().points.map((p) => p.slice()),
  // the EMITTED bead apex of control point i of the edited pair, in the view
  // model (the flat display while editing): where the wing actually is
  apexWorld: (i) => {
    const m = viewModel || model, part = m.parts.find((q) => q.kind === `wing${editPair + 1}` && q.side === 'R');
    // (the builder's own map from a dense sample to its planform point; a point
    // the junction blend swallowed — inside the body — has no emitted apex)
    const idx = part.meta.denseAtPlanform[i * CR_SAMPLES], r = part.meta.bead ? part.meta.bead.rings.find((x) => x.i === idx) : null;
    if (idx < 0) return null;
    const v = r ? r.ids[part.meta.bead.K / 2] : part.v0 + idx; return [m.positions[3 * v], m.positions[3 * v + 1]];
  },
  wingScreen: (k, side = 'R') => { const m = viewModel || model, part = m.parts.find((q) => q.kind === `wing${k + 1}` && q.side === side); const L = contourLoops(m, part).reduce((a, l) => (l.length > a.length ? l : a)); let cx = 0, cy = 0; for (const [x, y] of L) { cx += x; cy += y; } return worldToScreen(cx / L.length, cy / L.length); },
  viewIsFlat: () => !!(viewModel && viewModel !== model),
  editorStatus: () => edStatus,
  editorTitle: () => document.getElementById('edTitle').textContent,
  blockedCount: () => stats.blocked,
  setBackdrop: (o) => { Object.assign(backdrop, o); drawMain(); },
  backdrop: () => ({ ...backdrop, href: !!backdrop.href }),
  flushBuild: () => { if (pending) { cancelAnimationFrame(pending); pending = 0; } buildNow(false); },
  // IMAGE -> BUG
  importState: () => (imp ? { ok: !!(imp.result && imp.result.ok), reason: imp.result && imp.result.reason, mode: imp.result && imp.result.mode, pairs: imp.result && imp.result.ok ? imp.result.pairs.map((q) => ({ points: q.points, maxDevMm: q.maxDevMm, tail: q.tail })) : null, split: imp.split, splits: imp.splits, threshold: imp.result && imp.result.seg.stats.threshold, lightOnDark: imp.result && imp.result.seg.stats.lightOnDark, message: imEl('imMsg').textContent, erasing: imp.erasing, step: imp.result && imp.result.step, body: imp.result && imp.result.ok ? { source: imp.result.body.source, why: imp.result.body.why } : null, segShown: imEl('imSeg').checked, spanSlider: +imEl('imSpan').value, spanOut: imEl('imSpan-out').textContent, bugSpan: bugWingspan(), svgNote: document.getElementById('svgNote').textContent, clutterDrawn: !!document.querySelector('#mainSvg .im-clutter') } : null),
  splitScreen: (k, line = null) => (imp && line !== null && imp.splits ? worldToScreen(...imp.splits[line][k]) : imp && imp.split ? worldToScreen(...imp.split[k]) : null),
  pictureScreen: (px, py) => (imp && imp.Mwork ? worldToScreen(...bdWorld(applyAffine(imp.Mwork, px * imp.f, py * imp.f))) : null),
  pointCounts: () => (params.wingPairs ? resolveWingPairs(params).map((w) => (w.drawn || w.points || []).length) : []),
  refitNow: () => { clearTimeout(refitTimer); return !!refit({ live: true }); },
  // the wing-shape library
  applyShape: (id) => applyShapeId(id),
  randomWings: (seed) => { const r = randomizeWings(seed); return { label: r.label, blend: r.blend }; },
  undo: () => undo(),
  library: () => ({ thumbs: document.querySelectorAll('#wlGrid button svg path').length, ids: [...document.querySelectorAll('#wlGrid button')].map((b) => +b.dataset.id), selected: [...document.querySelectorAll('#wlGrid button.is-on')].map((b) => +b.dataset.id), message: document.getElementById('wlMsg').textContent, undoDepth: undoStack.length, undoDisabled: document.getElementById('wlUndo').disabled }),
  libraryScreen: (id) => { const b = document.querySelector(`#wlGrid button[data-id="${id}"]`); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; },
  render,
};

refreshDesignList();
resize();
loadParams(params);
