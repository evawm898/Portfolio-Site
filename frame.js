/* frame.js — the /frame page. The panel is GENERATED from frame-registry.js
   (one declaration of every control); this file only draws it, hosts the
   profile editor, and hands buildFrame()'s model to the stage and the
   download. There is no second geometry path: the drawing on screen IS
   exportSvg(model), the same string the button saves. */

import { PARAM_SPEC, SECTIONS, DEFAULTS, PROFILE_PRESETS, HATCH_WEIGHT_RANGE, MIN_FEATURE_MM } from './frame-registry.js';
import { buildFrame, exportSvg, toneAcross, profileFor, rinceauBandFloor } from './frame-geometry.js';
import { buildRelief, exportStl } from './frame-relief.js';
import { ProfileEditor } from './frame-profile-editor.js';
import { withOrnament } from './frame-filigree.js';
import { meyerKind } from './frame-tracery.js';
import { withPattern } from './frame-pattern.js';
import { measurePrint } from './frame-print.js';

/* ---------------- state ---------------- */
let params = { ...DEFAULTS };
// a link may open the page on a compass window: ?tracery=compass
if (new URLSearchParams(location.search).get('tracery') === 'compass') params.tracery = 'compass';
let profile = PROFILE_PRESETS[DEFAULTS.profilePreset].map((p) => [...p]);  // the editor's points
let model = null;
let relief = null;       // buildRelief(model): what Get STL writes and the Relief view draws
let view = 'svg';        // 'svg' (the engraving) | '3d' (the relief); view chrome, never saved
let viewer = null;       // frame-view3d.js, loaded on the first switch to '3d'
let viewerLoading = null;
let fixedView = null;    // test chrome: a pinned viewBox, so a pixel diff has one camera
let advanced = false;    // the panel's tier: Advanced controls (registry `tier`) show only when this is on

/* ---------------- panel (generated) ---------------- */
const host = document.getElementById('controls');
const secEl = {}, ctrlEl = {};
for (const s of SECTIONS) {
  const d = document.createElement('details');
  d.className = 'fr-sec'; d.dataset.sec = s.id;
  if (s.open) d.open = true;
  d.innerHTML = `<summary>${s.label}</summary><div class="fr-sec-body"></div>`;
  (s.parent ? secEl[s.parent].querySelector('.fr-sec-body') : host).appendChild(d);
  secEl[s.id] = d;
}
const fmtVal = (s, v) => (s.kind === 'range' ? `${(+v).toFixed(s.step < 0.1 ? 2 : s.step < 1 ? 1 : 0)}${s.unit && s.unit !== '°' ? ' ' + s.unit : s.unit}` : '');
let editor = null;
for (const s of PARAM_SPEC) {
  const w = document.createElement('div');
  w.className = 'fr-ctrl';
  if (s.kind === 'range') {
    w.innerHTML = `<label for="${s.id}"><span>${s.label}</span><output id="${s.id}-out"></output></label><input type="range" id="${s.id}" min="${s.min}" max="${s.max}" step="${s.step}">`;
  } else {
    w.innerHTML = `<label for="${s.id}"><span>${s.label}</span></label><select id="${s.id}">${s.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
  }
  secEl[s.section].querySelector('.fr-sec-body').appendChild(w);
  ctrlEl[s.id] = w;
  const input = w.querySelector('input,select');
  input.addEventListener('input', () => {
    params[s.id] = s.kind === 'range' ? +input.value : input.value;
    if (s.id === 'profilePreset' && params.profilePreset !== 'custom') {
      profile = PROFILE_PRESETS[params.profilePreset].map((p) => [...p]);
      editor.setPoints(profile);
    }
    if (s.id === 'ornBottom') bottomByPage = false;
    if (s.id === 'meyer') composeBottom();
    writeOutputs(); applyVisibility(); scheduleBuild();
  });
  // the profile editor sits directly under the preset select
  if (s.id === 'profilePreset') {
    const ed = document.createElement('div');
    ed.className = 'fr-editor';
    ed.innerHTML = `<canvas id="profileEditor" aria-label="Molding profile editor"></canvas><p class="fr-editor-note">Drag a point. Double-click to add one, right-click to remove. Left is the outer edge, up is toward you.</p>`;
    w.after(ed);
    editor = new ProfileEditor(ed.querySelector('canvas'), profile, {
      onChange: (pts) => { profile = pts; markCustom(); scheduleBuild(); },
      onCommit: (pts) => { profile = pts; markCustom(); scheduleBuild(); },
    });
  }
}
/* Meyer's frames carry ornament at the bottom too, and Bottom centre starts
   off: choosing a Composition turns it on (the panel shows it), and going back
   to Standard undoes that, unless a hand has set it since. */
let bottomByPage = false;
function composeBottom() {
  const on = params.meyer !== 'off';
  if (on && params.ornBottom === 'off') { params.ornBottom = 'on'; bottomByPage = true; } else if (!on && bottomByPage) { params.ornBottom = 'off'; bottomByPage = false; }
  ctrlEl.ornBottom.querySelector('select').value = params.ornBottom;
}
function markCustom() {
  if (params.profilePreset === 'custom') return;
  params.profilePreset = 'custom';
  ctrlEl.profilePreset.querySelector('select').value = 'custom';
}
function writeControls() {
  for (const s of PARAM_SPEC) ctrlEl[s.id].querySelector('input,select').value = params[s.id];
  writeOutputs(); applyVisibility();
}
function writeOutputs() {
  for (const s of PARAM_SPEC) if (s.kind === 'range') document.getElementById(`${s.id}-out`).textContent = fmtVal(s, params[s.id]);
}
function applyVisibility() {
  for (const s of PARAM_SPEC) ctrlEl[s.id].hidden = (s.tier === 'advanced' && !advanced) || !!(s.visibleWhen && !s.visibleWhen(params));
}
function setAdvanced(on) {
  advanced = !!on;
  document.getElementById('advBtn').classList.toggle('is-on', advanced);
  applyVisibility();
}
document.getElementById('resetBtn').addEventListener('click', () => loadParams({ ...DEFAULTS }, null));
document.getElementById('advBtn').addEventListener('click', () => setAdvanced(!advanced));

function loadParams(p, prof) {
  params = { ...DEFAULTS, ...p };
  bottomByPage = false;
  profile = prof ? prof.map((q) => [...q]) : profileFor(params, profile).map((q) => [...q]);
  if (prof) params.profilePreset = 'custom';
  editor.setPoints(profile);
  writeControls(); buildNow();
}

/* ---------------- build ---------------- */
let pending = 0;
const stats = { buildMs: 0 };
// the hand-drawn filigree's drawing (ornFlow 'drawn'): null is the template's placeholders; set by the test hook
let drawing = null;
function scheduleBuild() { if (!pending) pending = requestAnimationFrame(() => { pending = 0; buildNow(); }); }
function buildNow() {
  const t = performance.now();
  model = withPattern(withOrnament(buildFrame(params, profile), drawing ? { drawing } : {}));
  stats.buildMs = performance.now() - t;
  const t2 = performance.now();
  relief = buildRelief(model);
  stats.reliefMs = performance.now() - t2;
  document.getElementById('paper').innerHTML = exportSvg(model, fixedView ? { view: fixedView } : {}).svg;
  if (viewer) { viewer.setMesh(relief); if (!pinnedCamera) viewer.frame(); viewer.render(); }
  applyDead();
  writeReadout();
  writePrintLine();
}
/* PRINT READINESS beside the STL button (charter §19): the cheap half on
   every build — the box, the height over the back and the plate, the
   triangles and the file — and the ray-measured half (frame-print.js, the
   same code and the same 0.1 mm rays the charter's numbers come from) on
   Measure print, marked stale the moment the frame changes. */
let printStale = null;
function writePrintLine() {
  const P = relief.positions, n = relief.indices.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = Math.fround(P[i + k]); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  document.getElementById('printLine').innerHTML =
    `print <b>${(hi[0] - lo[0]).toFixed(1)} × ${(hi[1] - lo[1]).toFixed(1)} × ${(hi[2] - lo[2]).toFixed(2)} mm</b> (millimetres, as the STL says) · relief <b>${(hi[2] - relief.plateT).toFixed(2)} mm</b> over a <b>${relief.plateT.toFixed(2)} mm</b> back plate · back at z = <b>${lo[2]}</b>`
    + `
<b>${n.toLocaleString('en-US')}</b> triangles · STL <b>${((84 + 50 * n) / 1048576).toFixed(2)} MiB</b> · ${relief.parts.length} closed shells, overlapping (the slicer unions them)`
    + `
the ${MIN_FEATURE_MM.toFixed(1)} mm floor is ASSUMED — the print process is undecided, and every wall, gap and floor here is read against it`;
  const out = document.getElementById('printMeasure');
  if (printStale !== null && printStale !== relief) out.innerHTML = out.innerHTML ? `<span class="warn">stale — the frame changed since it was measured</span>` : '';
}
function measureNow() {
  const r = measurePrint(relief, { cell: 0.1 });
  printStale = relief;
  const F = MIN_FEATURE_MM, under = (v) => (v < F ? ` <span class="warn">under the ${F.toFixed(1)} mm floor</span>` : '');
  document.getElementById('printMeasure').innerHTML =
    `volume <b>${(r.volumeMm3 / 1000).toFixed(2)} cm³</b> (the union, 0.1 mm rays) · narrowest feature <b>${r.feature.mm.toFixed(2)} mm</b>${under(r.feature.mm)} · narrowest gap <b>${Number.isFinite(r.gap.mm) ? r.gap.mm.toFixed(2) + ' mm' : 'none enclosed'}</b>${Number.isFinite(r.gap.mm) ? under(r.gap.mm) : ''}`
    + `
thinnest <b>${r.thinMm.toFixed(2)} mm</b> above the back${under(r.thinMm)} · <b>${(100 * r.rest).toFixed(2)} %</b> of the footprint rests on z = 0${r.overhangRays ? ` · <span class="warn">${r.overhangRays} rays meet material over an empty space</span>` : ' · nothing overhangs'}`
    + `
measured in plan off the vertical rays (frame-print.js: a feature or gap leaning off the vertical reads its larger thickness)`;
  return r;
}
document.getElementById('measureBtn').addEventListener('click', () => measureNow());
/* THE PROFILE WIDTH's DEAD TRAVEL, marked on the control (Eva's ruling (d),
   Nov 11): with the rinceau on, every value at or under the width the band is
   widened to builds the same 16 mm band — the track is hatched from its left
   end to a tick at that width and the read-out says so. The range is not
   narrowed: the whole travel stays reachable, it is only told. */
let deadFloor = null;
function applyDead() {
  const spec = PARAM_SPEC.find((s) => s.id === 'moldingWidth'), wrap = ctrlEl.moldingWidth;
  deadFloor = rinceauBandFloor(params, profile);
  const out = document.getElementById('moldingWidth-out');
  if (deadFloor == null || !(deadFloor > spec.min)) {
    wrap.classList.remove('fr-ctrl--dead'); wrap.style.removeProperty('--fr-dead'); delete wrap.dataset.dead;
    out.textContent = fmtVal(spec, params.moldingWidth);
    return;
  }
  const frac = Math.min(1, (deadFloor - spec.min) / (spec.max - spec.min));
  wrap.classList.add('fr-ctrl--dead'); wrap.style.setProperty('--fr-dead', frac.toFixed(4)); wrap.dataset.dead = deadFloor.toFixed(2);
  out.textContent = `${fmtVal(spec, params.moldingWidth)} · ${params.moldingWidth <= deadFloor ? 'held at' : 'dead under'} ${deadFloor.toFixed(1)} (16 mm band)`;
}

/* ---------------- the relief view ---------------- */
let pinnedCamera = false;   // test chrome: a camera the sheet pinned stays put across rebuilds
let raf3d = 0;
function loop3d() { raf3d = 0; if (view !== '3d' || !viewer) return; viewer.render(); raf3d = requestAnimationFrame(loop3d); }
async function ensureViewer() {
  if (viewer) return viewer;
  if (!viewerLoading) viewerLoading = import('./frame-view3d.js').then((m) => {
    viewer = m.createViewer(document.getElementById('stage3d'));
    window.addEventListener('resize', () => { viewer.resize(); viewer.render(); });
    return viewer;
  });
  return viewerLoading;
}
async function setView(name) {
  view = name === '3d' ? '3d' : 'svg';
  document.querySelectorAll('#viewToggle button').forEach((b) => b.classList.toggle('is-on', b.dataset.view === view));
  const paper = document.getElementById('paper'), canvas = document.getElementById('stage3d');
  paper.hidden = view === '3d'; canvas.hidden = view !== '3d';
  if (view === '3d') {
    await ensureViewer();
    viewer.resize(); viewer.setMesh(relief); if (!pinnedCamera) viewer.frame(); viewer.render();
    if (!raf3d) raf3d = requestAnimationFrame(loop3d);
  }
}
document.querySelectorAll('#viewToggle button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

function writeReadout() {
  const { info, box, params: p } = model;
  const tone = toneAcross(model.prof, p);
  let tmin = Infinity, tmax = -Infinity; for (const v of tone) { tmin = Math.min(tmin, v); tmax = Math.max(tmax, v); }
  // the skeleton's own lines: the arch's spring line and lights, or a
  // closed frame's centreline, corners and seam
  let skelLines;
  if (info.kind === 'arch') {
    const lights = info.lights.length ? `${info.lights.length} lights, sub-arches spring at <b>${info.subSpringY.toFixed(1)} mm</b>` : 'one light, no mullions';
    skelLines = `spring line <b>${info.springY.toFixed(1)} mm</b>, apex <b>${info.apexY.toFixed(1)} mm</b>, arc radius <b>${info.R.toFixed(1)} mm</b>\n${lights}`;
    const t = model.tracery;
    if (p.tracery === 'compass') skelLines = `spring line <b>${info.springY.toFixed(1)} mm</b>, apex <b>${info.apexY.toFixed(1)} mm</b>\ntracery by compass: <b>${p.tracFamily}</b> arch, <b>${p.tracLights}</b> light${+p.tracLights > 1 ? 's' : ''}, seed <b>${p.tracSeed}</b>`
      + (t ? ` — ${t.picks.map((q) => `${q.at}: <b>${q.fill}</b>`).join(', ')}\nthinnest bar <b>${t.leastBar.toFixed(2)} mm</b>, smallest opening left open <b>${t.leastOpening == null ? '—' : t.leastOpening.toFixed(2) + ' mm'}</b>`
        + t.refused.slice(0, 6).map((q) => `\n<span class="warn">NOT BUILT — ${q.at}: ${q.fill}, ${q.what} would be ${q.mm.toFixed(2)} mm</span>`).join('') + (t.refused.length > 6 ? `\n<span class="warn">and ${t.refused.length - 6} more tries under the floor</span>` : '') : '');
  } else if (info.kind === 'rect') {
    skelLines = `rectangle, centreline <b>${(2 * info.a).toFixed(1)} × ${(2 * info.b).toFixed(1)} mm</b>, corners <b>${p.cornerTreatment}</b>${p.cornerTreatment !== 'mitre' ? ` <b>${info.cornerSize.toFixed(1)} mm</b>` : ''}\nclosed loop, <b>${model.spines[0].pts.length}</b> vertices, seam at the bottom centre`;
  } else {
    skelLines = `${Math.abs(info.aspect - 1) < 1e-12 ? 'circle' : 'oval'}, centreline <b>${(2 * info.A).toFixed(1)} × ${(2 * info.B).toFixed(1)} mm</b> (aspect <b>${info.aspect.toFixed(2)}</b>), least centreline radius <b>${info.minRadius.toFixed(1)} mm</b>\nclosed loop, <b>${model.spines[0].pts.length}</b> vertices at ${1.5}° of turning, seam at the bottom centre`;
  }
  skelLines += `\nanchors: ${Object.keys(info.anchors).join(', ')}`;
  const warn = info.clamped.map((c) => `<span class="warn">CLAMPED — ${c}</span>`).join('\n');
  let wmin = Infinity, wmax = -Infinity, nHatch = 0, nCross = 0, crossBands = 0;
  for (const b of model.bands) {
    for (const h of b.hatch) { wmin = Math.min(wmin, h.weight); wmax = Math.max(wmax, h.weight); nHatch++; }
    nCross += b.cross.length; if (b.cross.length) crossBands++;
  }
  const weightLine = nHatch
    ? `line weight <b>${wmin.toFixed(2)}–${wmax.toFixed(2)} mm</b> over ${nHatch} hatch runs (${p.lineWeight.toFixed(2)} nominal × ${HATCH_WEIGHT_RANGE[0]}–${HATCH_WEIGHT_RANGE[1]}, thicker in shade)`
    : 'no hatch drawn';
  const crossLine = nCross
    ? `cross-hatch <b>${nCross}</b> lines on ${crossBands} of ${model.bands.length} bands where darkness exceeds <b>${p.crossHatchThreshold.toFixed(2)}</b>`
    : `no cross-hatch — no band's darkness exceeds <b>${p.crossHatchThreshold.toFixed(2)}</b>`;
  const r = relief.info;
  const floorWarn = [
    ...r.told.map((t) => `<span class="warn">FLOOR — ${t}</span>`),
    ...(r.underFloor.length ? [`<span class="warn">UNDER THE ${MIN_FEATURE_MM.toFixed(1)} mm ASSUMED FLOOR — ${r.underFloor.join('; ')} (print process undecided; the STL is written as asked)</span>`] : []),
  ].join('\n');
  const reliefLine =
    `relief <b>${r.widthMm.toFixed(1)} × ${r.heightMm.toFixed(1)} × ${r.depthMm.toFixed(1)} mm</b> (scale ${r.scale.toFixed(3)}), <b>${r.triangles}</b> triangles · `
    + `band <b>${r.bandW.toFixed(2)} mm</b>${info.kind === 'arch' && !model.tracery && p.mullions > 0 ? `, mullion <b>${r.mullW.toFixed(2)} mm</b>` : ''}, plate <b>${r.plateT.toFixed(2)} mm</b>, relief depth <b>${r.reliefDepth.toFixed(2)} mm</b> · interior <b>${p.lights}</b>${r.panelT != null ? ` (${r.panelT.toFixed(2)} mm plate)` : ''}\n`
    + `floor: ${r.floorNote}${floorWarn ? '\n' + floorWarn : ''}`;
  const o = model.ornament;
  const ornLine = o && o.layout === 'flow' && o.mode === 'drawn'
    ? `ornament <b>the hand-drawn filigree (study)</b> — ${o.drawnStats.placed.length} drawn pieces a side (mirrored), each a drawing bent along its placement (${[...new Set(o.drawnStats.placed.map((q) => q.drawing))].join(', ')}) · ${o.drawnStats.holes} holes · relief ≤ <b>${o.tris.bound.toLocaleString('en-US')}</b> triangles`
      + o.told.map((t) => `\n<span class="warn">ORNAMENT — ${t}</span>`).join('')
    : o && o.layout === 'flow' && o.mode === 'forms'
    ? `ornament <b>the measured forms (study, round 4)</b> — ${o.formsStats.elements.map((e) => e.role || e.kind).join(', ')} a side (mirrored), each outline built from the bronze's measured profiles · ${o.formsStats.holes} pierced eyes and hollows · relief ≤ <b>${o.tris.bound.toLocaleString('en-US')}</b> triangles`
      + o.told.map((t) => `\n<span class="warn">ORNAMENT — ${t}</span>`).join('')
    : o && o.layout === 'flow' && o.mode === 'mass'
    ? `ornament <b>the composed contour as carved mass (study, round 3)</b> — ${o.flow.scrolls.length} scrolls a side, filled, unioned and inflated (${o.massStats.flames} flames, ${o.massStats.groundLeaves} ground leaves a side; raster ${o.massStats.cell.toFixed(2)} mm) · motifs <b>${o.motifs.map((m) => `${m.kind} at ${m.anchor}`).join(', ') || 'none'}</b> · relief ≤ <b>${o.tris.bound.toLocaleString('en-US')}</b> triangles`
      + o.told.map((t) => `\n<span class="warn">ORNAMENT — ${t}</span>`).join('')
    : o && o.layout === 'flow' && o.mode === 'composed'
    ? `ornament <b>the composed contour (study)</b> — ${o.flow.scrolls.length} scrolls a side along the envelope (${o.flow.scrolls.map((x) => `${x.type}${x.built ? '' : ' (not built)'}`).join(' → ')}, mirrored), ${o.flow.handoffs.filter((h) => !h.fill).length} hand-offs · motifs <b>${o.motifs.map((m) => `${m.kind} at ${m.anchor}`).join(', ') || 'none'}</b> · relief ≤ <b>${o.tris.bound.toLocaleString('en-US')}</b> triangles`
      + o.told.map((t) => `\n<span class="warn">ORNAMENT — ${t}</span>`).join('')
    : o && o.layout === 'flow'
    ? `ornament <b>the flow study (${o.mode === 'contour' ? 'outer contour' : 'on the band'})</b> — ${o.flow.flows.map((f) => `${f.from} ${f.dir > 0 ? '→' : '←'} ${f.kept} element${f.kept === 1 ? '' : 's'}`).join(', ')} (mirrored) · motifs <b>${o.motifs.map((m) => `${m.kind} at ${m.anchor}`).join(', ') || 'none'}</b> · relief ≤ <b>${o.tris.bound.toLocaleString('en-US')}</b> triangles`
      + o.told.map((t) => `\n<span class="warn">ORNAMENT — ${t}</span>`).join('')
    : o
    ? (o.layout === 'rinceau'
      ? `ornament <b>a rinceau</b> — one stem per run (${o.weight.runs.map((r) => `${r.from}→${r.to}`).join(', ')}, mirrored), seated on the molding${info.kind !== 'arch' && p.meyer !== 'off' ? ` · composition <b>${meyerKind(p, model.box) === 'mon' ? 'one axis' : 'two axes'}</b>${p.ornBottom === 'off' ? ' (its bottom ornament is switched off)' : ''}` : ''} · hierarchy <b>${o.weight.h.toFixed(2)}</b>: `
        + `junction motifs <b>${o.motifs.map((m) => `${m.kind} at ${m.anchor}`).join(', ') || 'none'}</b> · <b>${o.items.length}</b> volutes per side, turns drawn <b>${o.items.length ? `${Math.min(...o.items.map((it) => it.curves[0].info.turnsDrawn)).toFixed(2)}–${Math.max(...o.items.map((it) => it.curves[0].info.turnsDrawn)).toFixed(2)}` : '—'}</b>, <b>${o.items.reduce((n, it) => n + it.curves.length - 1, 0)}</b> acanthus leaves · `
      : `ornament <b>${o.groups.length}</b> groups (${o.groups.map((g) => g.anchor).join(', ')}, mirrored), `)
      + `<b>${o.curves.filter((c) => c.kind !== 'leaf').length}</b> scrolls, <b>${o.curves.filter((c) => c.kind === 'leaf').length}</b> leaves · lead <b>${o.length.toFixed(1)} mm</b>, `
      + (o.style === 'carved' ? `stroke <b>carved</b> (${o.shape}): <b>${o.groups.length ? o.groups[0].curves[0].info.wire.toFixed(2) : '—'} mm</b> body, width 0.7 × the local radius, thinning to <b>${o.tip.toFixed(2)} mm</b> at the eye` : `wire <b>${o.wire.toFixed(2)} mm</b> (${o.shape}, <b>${o.style}</b>${o.style === 'tapered' ? `, thinning to <b>${o.tip.toFixed(2)} mm</b> at the eye` : ''})`)
      + ` — print mm; ${o.layout === 'rinceau' ? 'held inside the band, the crest alone past its edge' : 'it may stand past the frame (overall height is the frame\'s)'} · relief ≤ <b>${o.tris.bound.toLocaleString('en-US')}</b> of ${o.tris.budget.toLocaleString('en-US')} triangles`
      + o.told.map((t) => `\n<span class="warn">ORNAMENT — ${t}</span>`).join('')
    : 'ornament: none';
  const pt = model.pattern;
  const patLine = pt
    ? `band pattern <b>${pt.kind}</b> on the ${pt.edges.join(' and ')} edge${pt.edges.length > 1 ? 's' : ''}: <b>${pt.beads.length || pt.leaves.length}</b> ${pt.kind === 'beading' ? `beads of ${pt.size.toFixed(1)} mm` : `leaves of ${pt.size.toFixed(1)} mm`} at a pitch of <b>${(pt.beads[0] || pt.leaves[0] || { step: NaN }).step.toFixed(2)} mm</b> (${pt.runs} runs, mirrored, seated on the profile) — print mm; the engraving does not draw it · relief ≤ <b>${pt.tris.bound.toLocaleString('en-US')}</b> of ${pt.tris.budget.toLocaleString('en-US')} triangles`
      + pt.told.map((t) => `\n<span class="warn">PATTERN — ${t}</span>`).join('')
    : 'band pattern: none';
  document.getElementById('readout').innerHTML =
    `${reliefLine}\n${ornLine}\n${patLine}\n`
    + `drawing <b>${(box.x1 - box.x0).toFixed(1)} × ${(box.y1 - box.y0).toFixed(1)} mm</b>, <b>${model.strokes}</b> strokes\n`
    + `${skelLines}\n`
    + `shade across the band <b>${tmin.toFixed(2)}–${tmax.toFixed(2)}</b> darkness (${tmax - tmin < 1e-9 ? 'uniform — a flat face' : 'graded — the profile turns'})\n`
    + `${weightLine}\n${crossLine}\n`
    + `profile <b>${p.profilePreset}</b>, ${model.profile.length} points · build <b>${stats.buildMs.toFixed(1)} ms</b> + relief <b>${stats.reliefMs.toFixed(1)} ms</b>`
    + (warn ? '\n' + warn : '');
}

/* ---------------- export ---------------- */
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
document.getElementById('exportSvg').addEventListener('click', () => download(`frame-${params.skeleton}-${params.profilePreset}.svg`, exportSvg(model).svg, 'image/svg+xml'));
document.getElementById('exportStl').addEventListener('click', () => download(`frame-${params.skeleton}-${params.profilePreset}.stl`, exportStl(relief), 'model/stl'));

/* ---------------- test chrome (read by tools/verify-frame.mjs, tools/verify-frame-relief.mjs, the sheets) ---------------- */
window.__frame = {
  setParams: (p, prof = null) => loadParams(p, prof),
  getParams: () => ({ ...params }),
  getProfile: () => profile.map((q) => [...q]),
  setFixedView: (v) => { fixedView = v; if (model) buildNow(); },
  // the hand-drawn filigree: build ornFlow 'drawn' from this SVG's drawings (null: the template's placeholders)
  setDrawing: (svg) => { drawing = svg || null; if (model) buildNow(); },
  svg: () => exportSvg(model).svg,
  // the STL as the button writes it, plus a digest the gate compares across
  // control writes (the print controls move this and never the paper)
  stl: () => { const b = exportStl(relief); let h = 0; for (let i = 0; i < b.length; i++) h = (h * 31 + b[i]) >>> 0; return { bytes: b.length, triangles: relief.indices.length / 3, hash: h, info: relief.info }; },
  stlBytes: () => Array.from(exportStl(relief)),
  // the SHA-256 of the very bytes Get STL saves, hex — the parity gate
  // (tools/verify-frame-stl-parity.mjs) compares it with Node's build
  stlDigest: async () => { const b = exportStl(relief); const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b)); return { sha256: Array.from(h, (x) => x.toString(16).padStart(2, '0')).join(''), bytes: b.length, triangles: relief.indices.length / 3 }; },
  view: () => view,
  setView: (name) => setView(name),
  view3dInk: () => (viewer ? viewer.ink() : null),
  pinCamera: (v) => { pinnedCamera = !!v; if (viewer && v) { viewer.frame(v); viewer.render(); } },
  pattern: () => (model.pattern ? { kind: model.pattern.kind, beads: model.pattern.beads.length, leaves: model.pattern.leaves.length, told: model.pattern.told } : null),
  ornament: () => (model.ornament ? { groups: model.ornament.groups.map((g) => ({ group: g.group, anchor: g.anchor, push: g.push, wires: g.curves.length * 2 })), wires: model.ornament.curves.length, told: model.ornament.told } : null),
  model: () => ({ info: { ...model.info, anchors: Object.fromEntries(Object.entries(model.info.anchors).map(([k, a]) => [k, { spine: a.spine, index: a.index, pt: a.pt }])) }, box: model.box, strokes: model.strokes, bands: model.bands.map((b) => ({ id: b.id, hatch: b.hatch.length, cross: b.cross.length, creases: b.creases.length, tone: b.tone, weights: b.hatch.map((h) => h.weight) })) }),
  tracery: () => (model.tracery ? { picks: model.tracery.picks, refused: model.tracery.refused.length, webs: model.tracery.webs.length, bars: model.tracery.spines.length, leastBar: model.tracery.leastBar, leastOpening: model.tracery.leastOpening } : null),
  setAdvanced: (on) => setAdvanced(on),
  readout: () => document.getElementById('readout').textContent,
  controls: () => Object.fromEntries(PARAM_SPEC.map((s) => [s.id, !ctrlEl[s.id].hidden])),
  measurePrint: () => { const r = measureNow(); return { ...r, feature: r.feature.mm, gap: r.gap.mm }; },
  printReport: () => document.getElementById('printReport').textContent,
  dead: () => ({ floor: deadFloor, mark: ctrlEl.moldingWidth.classList.contains('fr-ctrl--dead') ? +ctrlEl.moldingWidth.style.getPropertyValue('--fr-dead') : null, out: document.getElementById('moldingWidth-out').textContent }),
};

loadParams(params, null);
