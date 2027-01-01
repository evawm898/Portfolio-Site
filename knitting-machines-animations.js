// Field Notes No. 05, "Needle by Needle": the figures round the 3D animations — their players, controls and captions. The
// drawings themselves are knitting-machines-3d.js: the hand-built needles, beds, carriers and yarn, tuned with Eva on Dec 6 to 13
// and restored on Dec 31 after a rewrite that played back solved clips (tools/knitting-machines-proto/PLAN-restore.md).
// Fix that engine in place. Do not replace it.
import {
  COL, YARNS, NEEDLE, REDUCE, cite, clamp, dashAttr, ease, f1, jersey, lerp, makePlayer, bindPlay, nextId, seg, txt,
} from './knitting-machines.js';
import { loopPoint, toPath } from './textile-knit-loops.js';
import { NN as NN7, TUBES as TUBES7, STAGES as STAGES7, ROUNDS as ROUNDS7, JOIN as JOIN7, YOKE as YOKE7, NECK as NECK7, yokeSpan, follows, sweaterAt, sweaterProgram, stageStarts as stageStarts7 } from './knitting-machines-sweater.js';

const tri = (x, y, a, c = COL.dim, sz = 4) => `<path d="M${f1(x + sz * Math.cos(a))},${f1(y + sz * Math.sin(a))} L${f1(x + sz * Math.cos(a + 2.5))},${f1(y + sz * Math.sin(a + 2.5))} L${f1(x + sz * Math.cos(a - 2.5))},${f1(y + sz * Math.sin(a - 2.5))} Z" fill="${c}"/>`;
const stepsBar = (ol, labels, onPick) => {
  if (!ol) return () => {};
  ol.innerHTML = labels.map((l, i) => `<li><button type="button" data-step="${i}">${l}</button></li>`).join('');
  const bs = [...ol.querySelectorAll('button')];
  bs.forEach(b => b.addEventListener('click', () => onPick(+b.dataset.step)));
  return cur => bs.forEach((b, i) => b.setAttribute('aria-current', String(i === cur)));
};
export function miniLoop(cx, cy, w, h, color, o = {}) {
  // one jersey loop (the Textile 101 curve, one stitch) as a small mark
  const pts = []; for (let i = 0; i <= 24; i++) pts.push(loopPoint(i / 24, cx, cy, w, h));
  return `<path d="${toPath(pts)}" fill="none" stroke="${color}" stroke-width="${o.w || 1.8}" stroke-linecap="round"${dashAttr(o.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
}

// the 3D drawings (knitting-machines-3d.js) load on demand. Without WebGL the same scenes are drawn by
// knitting-machines-soft.js.
let K3 = null;
export function load3D() {
  if (!K3) K3 = import('./knitting-machines-3d.js').then(async m => { await m.ready(); return m; }).catch(e => { console.warn('3D drawings unavailable:', e && e.message); return null; });
  return K3;
}
// show a figure's 3D hosts and controls
export function reveal3D(el, hide = [], m = null) {
  el.classList.add('is-3d');
  el.querySelectorAll('[data-km3d], [data-km3d-cut], [data-km3d-legend], [data-km3d-ctl]').forEach(n => { n.hidden = false; });
  hide.forEach(n => { if (n) n.hidden = true; });
  el.querySelectorAll('[data-km3d-sw]').forEach(n => { if (m) n.style.background = m.PAL[n.dataset.km3dSw]; });
}
// one Play / Pause button for one or more players (Animation 3 plays two panels together)

// ------------------------------------------------------------------------------------------------
// THE CYCLE MODEL — one needle, one cycle, as a pure function of τ in [0, 1].
// World frame: the knock-over line (top of the sinkers) is at y = K; the needle's tip height is
// tipY; a held loop sits in the hook at tipY + inHook.y·s. Returns everything a drawing needs.
// action: 'knit' | 'tuck' | 'miss' | 'transfer'. stitch: how far below K the stitch cam pulls the
// tip (world units). takedown: false = the fabric is not held down and rides up with the needle.
// ------------------------------------------------------------------------------------------------
// ------------------------------------------------------------------------------------------------
// WEFT AND WARP, one timeline for Animation 8's two panels (2D and 3D both draw from it). Three courses
// per loop, after two already knitted. Weft: one carrier crosses six needles, alternating direction,
// and each needle knits as it passes. Warp: a guide for every needle; each course the needles all push
// through the loops they hold, the guides swing in between them, shog one needle over behind the hooks
// (the overlap: each yarn wrapped round its needle's hook), swing back out, the needles all
// draw back together and pull the new yarn through the old loops (knock-over), and the guides shog back
// (the underlap). Tricot lapping: yarn j laps needle j on even courses and needle j + 1 on odd ones.
// ------------------------------------------------------------------------------------------------
export const WW = { N: 6, C0: 2, NC: 3 };
export function weftWarpAt(t) {
  const { N, C0, NC } = WW;
  const cyc = Math.min(NC - 1e-6, clamp(t) * NC), i = Math.floor(cyc), u = cyc - i, c = C0 + i;
  // weft: the carrier at p (needle index units), needles past it knit
  const dir = c % 2 === 0 ? 1 : -1;
  // (it runs on past the last needle far enough for that needle's loop to be drawn right down before the
  // course ends: else the last loop jumps into place as the next course starts)
  const along = lerp(-1.75, N + 0.75, ease(seg(u, 0.03, 0.9)));
  const p = dir > 0 ? along : N - 1 - along;
  const rel = k => (dir > 0 ? p - k : k - p);
  const weft = {
    c, dir, p,
    g: k => ease(clamp((rel(k) - 0.15) / 1.4)),
    rise: k => 1.3 * Math.sin(Math.PI * clamp((rel(k) + 1.1) / 2.7)),
    fed: k => rel(k) > 0.1,
  };
  // warp
  const out = ease(seg(u, 0.24, 0.40)), back = ease(seg(u, 0.80, 0.95));
  const swing = ease(seg(u, 0.12, 0.24)) - ease(seg(u, 0.40, 0.50));
  const guides = [];
  for (let j = -1; j < N; j++) { const home = j + 0.5, to = c % 2 === 0 ? j - 0.5 : j + 1.5; guides.push(home + (to - home) * (out - back)); }
  // (reach: how far the needles are pushed through their old loops, 0..1; while they draw the new yarn
  // through, the 3D panel takes their depth from the fabric, whose hooks carry it)
  const reach = u < 0.5 ? ease(seg(u, 0, 0.12)) : 1 - ease(seg(u, 0.5, 0.8));
  const warp = {
    c, swing, guides, shog: out - back, reach,
    fab: u < 0.24 ? { n: c, under: 1, reach: ease(seg(u, 0, 0.12)) } : u < 0.8 ? { n: c, lap: seg(u, 0.24, 0.40), g: ease(seg(u, 0.5, 0.8)) } : { n: c + 1, under: back, reach: 0 },
    step: u < 0.12 ? 0 : u < 0.24 ? 1 : u < 0.40 ? 2 : u < 0.50 ? 3 : u < 0.80 ? 4 : u < 0.95 ? 5 : 6,
  };
  return { i, u, c, weft, warp };
}
export const WARP_STEPS = [
  'All the needles push through the loops they already hold.',
  'Every guide swings in between the needles, behind their hooks.',
  'The overlap: the guide bar shogs one needle sideways, wrapping each yarn round its needle\u2019s hook.',
  'The guides swing back out.',
  'Knock-over: all the needles draw back at once. Each hook pulls its new yarn through the old loop, which slips off the needle.',
  'The underlap: the guide bar shogs back. Each yarn crosses behind the fabric, ready for the needle on its other side.',
  'One course made, on every needle at once.',
];

export const STAGES = [
  { n: 1, name: 'Rest', a: 0.00, b: 0.08 },
  { n: 2, name: 'Clearing', a: 0.08, b: 0.28 },
  { n: 3, name: 'Yarn feeding', a: 0.28, b: 0.50 },
  { n: 4, name: 'Latch closing', a: 0.50, b: 0.64 },
  { n: 5, name: 'Knock-over', a: 0.64, b: 0.74 },
  { n: 6, name: 'Stitch formation', a: 0.74, b: 1.00 },
];
export const stageAt = t => STAGES.find(s => t < s.b) || STAGES[5];

export function cycleState(action, tau, { K, s, stitch = 26, takedown = true, pitch = 22 }) {
  const H = NEEDLE.inHook.y * s;                 // hook-to-loop offset
  const rest = K - 6 - H;                        // tip at rest: the loop in the hook sits at K - 6
  const held = K - 6;                            // where the sinkers hold a loop
  const clear = held - 66 * s;                   // tip at clearing: the loop is 66 units down the stem
  const tuckH = held - 24 * s;                   // tip for a tuck: the loop stays on the latch
  const xfer = held - 80 * s;                    // tip at transfer height: the loop on the spring
  const low = K + stitch;                        // lowest point: set by the stitch cam
  const t = tau;
  let tipY = rest;
  const T = { tuck: tuckH, transfer: xfer, knit: clear, miss: rest }[action];
  // needle height profile
  if (action === 'transfer') {
    tipY = t < 0.10 ? rest : t < 0.35 ? lerp(rest, xfer, ease(seg(t, 0.10, 0.35))) : t < 0.50 ? xfer : t < 0.72 ? lerp(xfer, rest, ease(seg(t, 0.50, 0.72))) : rest;
  } else if (action !== 'miss') {
    // (as needleE in knitting-machines-3d.js: a knitting needle takes its yarn on the way down)
    if (t < 0.08) tipY = rest;
    else if (action === 'tuck') tipY = t < 0.10 ? rest : t < 0.32 ? lerp(rest, T, ease(seg(t, 0.10, 0.32))) : t < 0.48 ? T : t < 0.70 ? lerp(T, rest, ease(seg(t, 0.48, 0.70))) : rest;
    else if (t < 0.26) tipY = lerp(rest, T, ease(seg(t, 0.08, 0.26)));
    else if (t < 0.28) tipY = T;
    else if (t < 0.52) tipY = lerp(T, held - 30 * s, seg(t, 0.28, 0.52));
    else if (t < 0.74) tipY = lerp(held - 30 * s, K + 8, ease(seg(t, 0.52, 0.74)));
    else if (t < 0.86) tipY = lerp(K + 8, low, ease(seg(t, 0.74, 0.86)));
    else tipY = lerp(low, rest, ease(seg(t, 0.86, 1)));
  }
  // the old loop (on the needle at t = 0)
  let oldY = held, oldOn = 'needle', latch = 0, fed = false, newY = null, missedYarn = false, failed = false;
  if (action === 'knit' && !takedown) {
    // nothing holds the fabric down: the loop rides up in the hook, the latch never opens
    oldY = tipY + H; latch = 0; failed = t > 0.30; missedYarn = t > 0.36;
  } else if (action === 'knit') {
    const u = (held - tipY) / s;                 // how far down the stem the loop sits
    if (t < 0.28) latch = clamp((u - 10) / 20);
    else if (t < 0.74) latch = clamp((u - 30) / 22);
    else latch = 0;
    fed = t >= 0.40;
    if (fed) newY = tipY + H;
    if (t >= 0.86) oldY = lerp(held, K + pitch, ease(seg(t, 0.86, 1)));
    oldOn = t < 0.70 ? 'needle' : 'fabric';
  } else if (action === 'tuck') {
    const u = (held - tipY) / s;
    latch = clamp((u - 10) / 14);
    oldY = Math.min(held, tipY + H);             // back into the hook as the needle comes down
    fed = t >= 0.40;
    if (fed) newY = tipY + H - 1.6 * s;
  } else if (action === 'transfer') {
    const u = (held - tipY) / s;
    latch = t < 0.5 ? clamp((u - 10) / 20) : 1;
    if (t >= 0.72) latch = 1;
    oldOn = t < 0.56 ? 'needle' : 'back';
  }
  return { tipY, latch, oldY, oldOn, fed, newY, rest, held, clear: T, low, failed, missedYarn, K };
}

// ------------------------------------------------------------------------------------------------
// §2b · ANIMATION 1 — one needle, one stitch, slowed down
// ------------------------------------------------------------------------------------------------
// what the middle needle is doing (shown under Animation 1)
const SAY1 = [
  '<b>Rest.</b> Every needle holds one loop, in its hook.',
  '<b>Clearing.</b> The needle rises. Its old loop stays where the fabric holds it, so it slides down the stem, past the open latch.',
  '<b>Feeding.</b> The needle starts down. The carrier passes, and the open hook takes the new yarn from it. The old loop is still on the stem.',
  '<b>Latch closing.</b> The needle goes on down. The old loop pushes the latch shut over the new yarn.',
  '<b>Knock-over.</b> The old loop rides over the shut hook and drops off. The needle now holds only the new yarn.',
  '<b>Stitch formation.</b> The needle draws the new yarn down through the old loop. That is the new loop, and the old one has joined the fabric.',
];
function mountKnitCycle(root) {
  const el = root.querySelector('[data-km="cycle"]'); if (!el) return;
  const cam = el.querySelector('svg.km-cycle__cam'), sw = el.querySelector('svg.km-cycle__swatch');
  const scrub = el.querySelector('[data-km-scrub]'), stitchIn = el.querySelector('[data-km-stitch]'), stitchOut = el.querySelector('[data-km-stitch-out]');
  const tdBtn = el.querySelector('[data-km-takedown]'), steps = el.querySelectorAll('[data-km-stage]'), msg = el.querySelector('[data-km-cycle-msg]');
  const K = 0, s = 2.2;
  // (the needles work one after another; the stages, and the words below, follow the middle one: its own cycle runs from .16 to .84 of the film)
  const state = { stitch: 11, takedown: true, wave: true };
  const ofMid = t => (state.takedown ? clamp((t - 0.16) / 0.68) : t), toFilm = u => (state.takedown ? 0.16 + 0.68 * u : u);
  let three = null;
  const stitchDepth = v => 6 + 2.6 * v;                           // stitch value (6..16) -> units below K
  cam.setAttribute('viewBox', '0 0 300 170');
  const render = t => {
    const depth = stitchDepth(state.stitch), pitch = 16 + depth * 0.4;
    const st = cycleState('knit', t, { K, s, stitch: depth, takedown: state.takedown, pitch });
    const td = state.takedown, sg = stageAt(ofMid(t));
    if (three) three.draw(t);
    // cam path panel: needle height against time, the butt riding it
    const yOf = y => 28 + (y - (K - 6 - 66 * s)) * 0.5, xOf = tt => 22 + 256 * tt;
    let path = '';
    for (let i = 0; i <= 120; i++) { const tt = i / 120, q = cycleState('knit', tt, { K, s, stitch: depth, takedown: true, pitch }); path += `${i ? 'L' : 'M'}${f1(xOf(tt))},${f1(yOf(q.tipY))}`; }
    let c = `<path d="M22,${f1(yOf(K))} H278" stroke="${COL.lineStrong}" stroke-width="1" stroke-dasharray="3 3"/>` + txt(24, yOf(K) + 12, 'knock-over line', { size: 9 });
    c += `<path d="${path}" fill="none" stroke="${COL.ink2}" stroke-width="5" stroke-linejoin="round" opacity="0.28"/><path d="${path}" fill="none" stroke="${COL.ink2}" stroke-width="1.4"/>`;
    STAGES.forEach(sgN => { const xa = xOf(sgN.a); c += `<path d="M${f1(xa)},150 v6" stroke="${COL.dim}" stroke-width="0.8"/>` + txt(xOf((sgN.a + sgN.b) / 2), 166, String(sgN.n), { anchor: 'middle', size: 9.5, fill: sgN === sg ? COL.petrol : COL.dim }); });
    const cur = cycleState('knit', t, { K, s, stitch: depth, takedown: true, pitch });
    c += `<rect x="${f1(xOf(t) - 5)}" y="${f1(yOf(cur.tipY) - 4)}" width="10" height="8" rx="1.5" fill="${COL.petrol}"/>`;
    c += txt(xOf(0.2) - 8, (yOf(cur.clear) + yOf(cur.rest)) / 2, 'raising cam', { anchor: 'end', size: 9 }) + txt(xOf(0.8), yOf(K + depth) + 14, 'stitch cam', { anchor: 'middle', size: 9 });
    c += txt(22, 11, 'THE CAM TRACK &middot; the butt rides it', { size: 9, ls: '0.08em' });
    cam.innerHTML = c;
    // UI
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    steps.forEach(b2 => b2.setAttribute('aria-current', String(+b2.dataset.kmStage === sg.n)));
    if (msg) msg.hidden = !st.failed;
    if (say) { say.hidden = st.failed; const w = SAY1[sg.n - 1]; if (say.dataset.at !== w) { say.dataset.at = w; say.innerHTML = w; } }
  };
  const say = el.querySelector('[data-km-cycle-cap]');
  const p = makePlayer('cycle', el, { duration: 14, render, still: 0.3 });
  bindPlay(el.querySelector('[data-km-play]'), p);
  scrub && scrub.addEventListener('input', () => { p.userPaused = true; p.pause(); p.seek(+scrub.value / 1000); });
  steps.forEach(b2 => b2.addEventListener('click', () => { p.userPaused = true; p.pause(); const sg = STAGES[+b2.dataset.kmStage - 1]; p.seek(toFilm((sg.a + sg.b) / 2)); }));
  // stitch length: the cam depth, and a swatch that loosens or tightens with it
  const drawSwatch = () => {
    if (!sw) return;
    const v = state.stitch, C = 9 + v * 1.25, W = 13 + v * 1.45;
    const J = jersey({ x0: 24, yBase: 120 - 0.5 * C, W, C, wales: 5, courses: 4, sw: 2.6, halo: 1.1, prefix: nextId('kms') });
    sw.setAttribute('viewBox', '0 0 180 150');
    sw.innerHTML = `<defs>${J.defs}</defs><g fill="none" stroke="${COL.ink2}" stroke-width="2.6" stroke-linecap="round">${J.loops.map(l => `<path d="${l.d}" mask="url(#${J.prefix}-m${l.c})"/>`).join('')}</g>`;
  };
  const onStitch = () => {
    state.stitch = +stitchIn.value;
    if (stitchOut) stitchOut.textContent = `${state.stitch} · ${state.stitch <= 8 ? 'tight' : state.stitch >= 14 ? 'loose' : 'medium'}`;
    drawSwatch(); p.redraw();
  };
  stitchIn && stitchIn.addEventListener('input', onStitch);
  tdBtn && tdBtn.addEventListener('click', () => { state.takedown = !state.takedown; tdBtn.setAttribute('aria-pressed', String(!state.takedown)); p.redraw(); });
  if (stitchIn) onStitch(); else drawSwatch();
  p.state = state;
  // the 3D views replace the 2D needle once they load
  load3D().then(m => {
    if (!m) return;
    three = m.mountCycle3D(el, { state, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [], m);
    const tog = (sel, fn) => { const b = el.querySelector(sel); b && b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); fn(on); p.redraw(); }); };
    tog('[data-km3d-back]', on => three.back(on));
    tog('[data-km3d-side]', on => three.view(on ? 'side' : 'three'));
    const sideBtn = el.querySelector('[data-km3d-side]');
    const r = el.querySelector('[data-km3d-reset]'); r && r.addEventListener('click', () => { three.view('three'); sideBtn && sideBtn.setAttribute('aria-pressed', 'false'); p.redraw(); });
    el.querySelector('.km-cycle__grid').hidden = true;   // in 3D the side view replaces the 2D needle
    p.three = three;
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §2c · DIAGRAM C — latch needle beside compound (slide) needle
// ------------------------------------------------------------------------------------------------
function mountCompound(root) {
  const el = root.querySelector('[data-km="compound"]'); if (!el) return;
  // the 3D figure (when WebGL is there): the same two needles in three steps on one timeline
  const cap = el.querySelector('[data-km-compound-cap]'), steps = [...el.querySelectorAll('[data-km-cstep]')];
  const SAY = [
    'The parts. The latch needle closes its hook with a latch that pivots on a rivet. The compound needle has no latch: a separate slider, a thin blade on each face, rides along the stem on its own butt.',
    'Closing the hook. The latch swings shut on its rivet (on the machine, the old loop pushes it). The slider slides straight up the stem, pushed by a cam of its own (US 4,555,917), until its tip meets the hook\u2019s point.',
    'Where a loop can sit. The latch needle has one place: its hook. The compound needle has two: its hook (B) and its slider (A), where a step holds the loop (US 5,992,183). So it can park one loop and still knit (MIT CBA).',
  ];
  let three = null, M3 = null;
  const p = makePlayer('compound', el, {
    duration: 14, still: 0.8,
    render: t => {
      if (!three) return;
      const S = three.draw(t);
      if (cap && cap.dataset.step !== String(S.step)) { cap.dataset.step = String(S.step); cap.innerHTML = cite(SAY[S.step]); }
      steps.forEach((b, i) => b.setAttribute('aria-current', String(i === S.step)));
    },
  });
  bindPlay(el.querySelector('[data-km-play]'), p);
  steps.forEach((b, i) => b.addEventListener('click', () => { p.userPaused = true; p.pause(); p.seek(M3 ? M3.COMPOUND_STEPS[i] + (i === 1 ? 0.16 : 0.1) : 0); }));
  load3D().then(m => {
    if (!m) return;
    three = m.mountCompound3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    M3 = m;
    reveal3D(el, [], m);
    const rs = el.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => { three.home(); p.redraw(); });
    p.redraw();
  });
}

const ACTIONS = {
  knit: { label: 'Knit', result: 'plain stitch: the old loop is knocked over, the new yarn is the new loop' },
  tuck: { label: 'Tuck', result: 'tuck: old loop and new yarn share the hook, nothing knocked over' },
  miss: { label: 'Miss', result: 'miss: the yarn floats past behind the needle' },
  transfer: { label: 'Transfer', result: 'transfer: no yarn taken; the loop moved to the back bed' },
};

function mountActions(root) {
  const el = root.querySelector('[data-km="actions"]'); if (!el) return;
  const sels = [...el.querySelectorAll('select[data-km-action]')], out = el.querySelector('[data-km-actions-out]');
  const acts = () => sels.map(x => x.value);
  // the carrier reaches needle i at T = 0.248 + 0.17 i (its local τ = 0.40)
  const local = (T, i) => clamp((T - 0.08 - 0.17 * i) / 0.42);
  const render = T => {
    const A = acts();
    if (three) three.draw(T);
    if (out) {
      const done = A.map((a, i) => local(T, i) >= 0.95);
      out.innerHTML = A.map((a, i) => `<li${done[i] ? ' class="is-done"' : ''}><b>Needle ${i + 1}</b> ${done[i] ? ACTIONS[a].result : '&hellip;'}</li>`).join('');
    }
  };
  let three = null;
  const p = makePlayer('actions', el, { duration: 16, render, still: 1, loop: true });
  sels.forEach(x => x.addEventListener('change', () => { if (REDUCE) { p.seek(1); return; } p.seek(0); p.userPaused = false; p.play(); }));
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountActions3D(el, { acts, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [], m);
    const r = el.querySelector('[data-km3d-reset]'); r && r.addEventListener('click', () => { three.home(); p.redraw(); });
    p.three = three;
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §3a · ANIMATION 3 — hold vs transfer, eight needles
// ------------------------------------------------------------------------------------------------
function mountHoldTransfer(root) {
  const el = root.querySelector('[data-km="hold"]'); if (!el) return;
  const [fH, fX] = el.querySelectorAll('.km-hold__grid > figure'), capH = el.querySelector('[data-km-cap-hold]'), capX = el.querySelector('[data-km-cap-xfer]');
  let three = null;
  const renderHold = T => {
    // 3 passes; in pass p (0..2) needles 5–8 knit one course while 1–4 hold
    const pass = Math.min(2, Math.floor(T * 3.3)), done = T * 3.3 >= 3;
    if (capH) capH.textContent = done ? 'After three passes: needles 5–8 have knitted three more rows. Needles 1–4 still hold the loops they started with, on the front bed: a short-row wedge. When they knit again, they knit through those loops.' : `Pass ${pass + 1} of 3. Needles 5–8 rise, take yarn and knit a row. Needles 1–4 stay down: each keeps its loop in its own hook and takes no yarn. No loop changes needle, so nothing is transferred.`;
    if (three) three.hold(T);
  };
  const renderXfer = T => {
    // steps: 0 at rest; 1 needle 4 -> back bed; 2 rack back bed +1; 3 back to front needle 5; 4 knit a row on 1–3, 5–8
    const caps = ['Needles 1–8 on the front bed hold one loop each. The fabric is to lose the column on needle 4, and its loop must not be dropped: it has to move onto needle 5. That takes a transfer.', 'Needle 4 rises and hands its loop to the back needle opposite. The loop is now on the back bed, and front needle 4 is empty.', 'The back bed racks one needle to the right, with the loop on it. A needle cannot leave its slot, so only a bed that moves can carry a loop sideways.', 'The back needle hands the loop to front needle 5, which now holds two loops: its own and the one from needle 4.', 'The next row knits on needles 1–3 and 5–8. Needle 5 knits its two loops together into one stitch: the fabric is one column narrower.'];
    if (capX) capX.textContent = caps[Math.min(4, Math.floor(T * 5))];
    if (three) three.xfer(T);
  };
  const pH = makePlayer('hold', fH, { duration: 10, render: renderHold, still: 1 });
  const pX = makePlayer('transfer', fX, { duration: 12, render: renderXfer, still: 0.95 });
  bindPlay(el.querySelector('[data-km-play]'), [pH, pX]);
  load3D().then(m => {
    if (!m) return;
    three = m.mountHold3D(el, { redraw: () => { pH.redraw(); pX.redraw(); } });
    if (!three) return;
    reveal3D(el, [], m);
    const rs = el.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => three.home());
    pH.redraw(); pX.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §4 · ANIMATION 4 — the carriage drags a carrier across 24 needles
// Pure function of the pass number and the fraction of the pass done.
// ------------------------------------------------------------------------------------------------
function mountCarrier(root) {
  const el = root.querySelector('[data-km="carrier"]'); if (!el) return;
  const nSel = el.querySelector('[data-km-carriers]'), modeBtns = [...el.querySelectorAll('[data-km-mode]')], out = el.querySelector('[data-km-carrier-out]');
  let three = null;
  const PASSES = 12;
  const state = { n: 2, mode: 'stripes' };
  const render = T => {
    const total = T * PASSES, p = Math.floor(total), f = total - p, dir = p % 2 === 0 ? 1 : -1;
    const n = state.n, mode = state.mode;
    if (three) three.draw(T);
    if (out) {
      const who = mode === 'plating' ? 'A and B through one carrier: A lands in front, B behind it' : mode === 'intarsia' ? `${n} carriers, each knitting only its own block` : `carrier ${YARNS[stripeYarn(p, n)].id}`;
      out.innerHTML = `<b>Courses this pass: 1</b> &middot; pass ${p + 1}, ${dir > 0 ? 'left to right' : 'right to left'} &middot; ${who}`;
    }
  };
  const p = makePlayer('carrier', el, { duration: 30, render, still: 7.5 / PASSES });
  const sync = () => {
    modeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kmMode === state.mode)));
    if (nSel) nSel.disabled = state.mode === 'plating';
    const legend = el.querySelector('[data-km-carrier-legend]');
    if (legend) {
      const ys = state.mode === 'plating' ? YARNS.slice(0, 2) : YARNS.slice(0, state.n);
      if (three) legend.innerHTML = ys.map((Y, j) => { const Z = three.yarns[j]; return `<li><i class="km-sw" style="background:${Z.passive}"></i><span>yarn ${Y.id} &middot; ${Z.name} (lighter while it is being knitted)</span></li>`; }).join('');
    }
    p.redraw();
  };
  nSel && nSel.addEventListener('change', () => { state.n = +nSel.value; sync(); });
  modeBtns.forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.kmMode; if (state.mode === 'intarsia' && state.n < 2) { state.n = 2; nSel.value = '2'; } sync(); }));
  bindPlay(el.querySelector('[data-km-play]'), p);
  p.state = state; sync();
  load3D().then(m => {
    if (!m) return;
    three = m.mountCarrier3D(el, { state, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [], m);
    sync();
  });
}

// ------------------------------------------------------------------------------------------------
// §6 · ANIMATION 5 — circular, from the top. 48 needles turn past four fixed feeders; the tube
// grows below in a three-quarter view, one course per feeder per revolution. "Seamless zones": for
// revolutions 3 to 6 every needle draws a shorter stitch, and those courses pull in.
// Miss, not tuck: a float pulls the wales together, while tuck fabrics come out wider (section 03).
// ------------------------------------------------------------------------------------------------
const CIRC = { N: 48, REVS: 10, FEED: [-Math.PI / 4, Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4], zone: [3, 6] };
export const circState = (t, zones) => {
  const rev = t * CIRC.REVS, revs = Math.floor(rev + 1e-9), courses = Math.floor(rev * 4 + 1e-9);
  const inZone = zones && rev >= CIRC.zone[0] && rev < CIRC.zone[1];
  return { rev, revs, courses, inZone };
};

function mountCirc(root) {
  const el = root.querySelector('[data-km="circ"]'); if (!el) return;
  const out = el.querySelector('[data-km-circ-out]'), cap = el.querySelector('[data-km-circ-cap]');
  let three = null;
  const zBtn = el.querySelector('[data-km-zones]'), leg = el.querySelector('[data-km-circ-legend]');
  const state = { zones: false };
  const legend = () => { if (leg && three) leg.innerHTML = three.yarns.map(y => `<li><i class="km-sw" style="background:${y.passive}"></i>Feeder ${y.id}: yarn ${y.id} (${y.name}; lighter where it runs from the feeder into the hooks)</li>`).join(''); };
  const render = t => {
    const S = circState(t, state.zones);
    if (three) three.draw(t);
    if (out) out.innerHTML = `revolutions: <b>${S.revs}</b> &middot; courses: <b>${4 * S.revs}</b>`;
    if (cap) cap.textContent = S.inZone
      ? 'Zone: every needle draws a shorter stitch here, so these courses are narrower and the tube pulls in. Same needles, same machine.'
      : state.zones ? 'Zone on: for revolutions 3 to 6 the stitch cams draw shorter stitches.'
        : 'The needles turn; the four feeders stand still. Every needle passes every feeder once a revolution: one revolution, four courses.';
  };
  const p = makePlayer('circ', el, { duration: 26, render, still: 0.48 });
  p.state = state;
  zBtn && zBtn.addEventListener('click', () => { state.zones = !state.zones; zBtn.setAttribute('aria-pressed', String(state.zones)); p.redraw(); });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountCirc3D(el, { state, redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [], m);
    legend(); p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §7 · ANIMATION 6 — transfer, rack, transfer back, then a fully fashioned edge.
// Left: the V-bed in section (bedSection), one needle per bed. Right: the same eight needles from
// above, the travelling loop marked. t in [0, 0.6]: the five steps once, slowly; [0.60, 1]: the same
// move four more times at the edge, quickly, while the edge of the fabric steps in.
// ------------------------------------------------------------------------------------------------
export const TWOBED_STEPS = [
  { b: 0.12, label: '1 Front rises', say: 'Front needle 4 rises to transfer height. Its loop slides down the stem and spreads open over the transfer spring. The loop is to go to needle 5, and only the back bed can carry it sideways.' },
  { b: 0.24, label: '2 Back enters', say: 'The back needle opposite slides out, into the spread loop. For a moment both needles hold it.' },
  { b: 0.36, label: '3 Front withdraws', say: 'Front needle 4 withdraws, empty. The loop stays behind, on the back needle.' },
  { b: 0.48, label: '4 Rack', say: 'The back bed racks one needle to the right, until the back needle with the loop stands opposite front needle 5.' },
  { b: 0.60, label: '5 Transfer back', say: 'The back needle hands the loop to front needle 5, which now holds two loops: its own and needle 4’s. The next row knits them together, one stitch fewer.' },
  { b: 1.01, label: 'Fully fashioned edge', say: 'The same move with the loop on the edge needle: it goes in by one needle, then a row is knitted. Each row is one needle narrower, and nothing is cut away.' },
];
const stepOf = t => TWOBED_STEPS.findIndex(s => t < s.b);

function mountTwoBed(root) {
  const el = root.querySelector('[data-km="twobed"]'); if (!el) return;
  const scrub = el.querySelector('[data-km-twobed-scrub]'), out = el.querySelector('[data-km-twobed-out]');
  let three = null;
  let p;
  const setCur = stepsBar(el.querySelector('[data-km-twobed-steps]'), TWOBED_STEPS.map(s => s.label), i => { p.pause(); p.userPaused = true; p.seek(i === 0 ? 0.001 : TWOBED_STEPS[i - 1].b + 0.004); });
  const render = t => {
    const si = stepOf(t);
    if (three) three.draw(t);
    setCur(si);
    if (out) out.innerHTML = `<b>${TWOBED_STEPS[si].label.replace(/^\d /, '')}.</b> ${TWOBED_STEPS[si].say}`;
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
  };
  p = makePlayer('twobed', el, { duration: 28, render, still: 0.3 });
  scrub && scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountTwoBed3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [], m);
    p.three = three; p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §8 · ANIMATION 7 — a sweater, pass by pass (Eva, Dec 10: "if somebody can't tell what each needle
// is doing, then it's sort of a mystery").
// The knitting program is knitting-machines-sweater.js; every view draws sweaterAt(t, beds).
// THE NEEDLE MAP (always shown): the beds seen from above, one row per bed, back beds at the top,
// all hooks pointing into the gap in the middle, where the carriers ride on their rails. Each needle
// shows the loops it holds (colour = which tube) and what it does in this pass: k knit, t tuck,
// an arrow for a transfer across the gap, b bind off; no mark means it misses. The carriage is the
// band sweeping across; the back rows slide when the back beds rack.
// THE SWEATER SO FAR (under it, lined up with the needles): the whole sweater as a faint ghost, the
// part already knit filled in, cuffs and hem first.
// The 3D hero (mountGarment3D) shows the same state as a machine: beds, carriage, carriers, loops
// and the fabric hanging down through the gap.
// ------------------------------------------------------------------------------------------------
export const GARMENT_STAGES = STAGES7;
// (the 3D drawing's yarn colours, so the needle map and the machine agree: A teal, B plum, C indigo)
// the tubes' yarn colours, the same as the 3D view's (set in the CSS, so no drawing names a hex colour)
const TCOL = { A: 'var(--km-tube-a)', B: 'var(--km-tube-b)', C: 'var(--km-tube-c)' };
const CARCOL = { 1: TCOL.B, 2: TCOL.A, 3: TCOL.C };
const CARTUBE = { 1: 'B', 2: 'A', 3: 'C' };
export function garmentState(t, beds) { return sweaterAt(t, beds); }
function mountGarment(root) {
  const el = root.querySelector('[data-km="garment"]'); if (!el) return;
  const map = el.querySelector('svg.km-garment__map'), lens = el.querySelector('svg.km-garment__fabric');
  const scrub = el.querySelector('[data-km-garment-scrub]'), out = el.querySelector('[data-km-garment-out]'), meta = el.querySelector('[data-km-garment-meta]'), lensCap = el.querySelector('[data-km-lens-cap]');
  const bedBtns = [...el.querySelectorAll('[data-km-beds]')];
  const P = 14, X0 = 152, LX = X0 - 40, X = n => X0 + n * P, W = X(NN7 + 11.4);
  const ROW = { bu: 58, bl: 98, lane: 128, fl: 158, fu: 198 };
  const GT = 250, RH = 3.1, TOTAL = ROUNDS7.rib + ROUNDS7.body + ROUNDS7.yoke, YB = GT + 30 + TOTAL * RH;
  map.setAttribute('viewBox', `0 0 ${W} ${f1(YB + 26)}`);
  if (lens) lens.setAttribute('viewBox', '0 0 170 170');
  const state = { beds: 4 };
  let p;
  const setCur = stepsBar(el.querySelector('[data-km-garment-steps]'), GARMENT_STAGES, i => { p.pause(); p.userPaused = true; p.seek(stageStarts7(state.beds)[i] + 0.0005); });
  const isFront = k => k[0] === 'f';
  const toward = k => (isFront(k) ? -1 : 1);       // which way the hooks point: into the gap
  const bx = (k, n, R) => X(isFront(k) ? n : n + R);

  const drawMap = S => {
    const four = S.four, rows = four ? ['bu', 'bl', 'fl', 'fu'] : ['bl', 'fl'];
    const st = S.step;
    let b = '';
    // ---- heading
    const passWord = { knit: 'knitting pass', tuck: 'cast-on pass', xfer: 'transfer pass: no yarn', rack: 'between passes: racking', park: 'between passes: a carrier is set down', bind: 'bind-off pass', ff: 'repeating', off: 'done' }[S.kind];
    b += txt(8, 16, 'WHAT EACH NEEDLE IS DOING', { size: 9.5, ls: '0.08em', fill: COL.ink });
    b += txt(W - 8, 16, `${passWord}${st.car ? ' &middot; carrier ' + st.car : ''}`, { anchor: 'end', size: 9.5, fill: S.kind === 'xfer' || S.kind === 'rack' ? COL.petrol : COL.dim });
    // ---- the carriage: a band across every bed, with its direction
    const top = four ? ROW.bu - 22 : ROW.bl - 22, bot = four ? ROW.fu + 22 : ROW.fl + 22;
    if (S.kind !== 'off') {
      const cxp = X(S.cx), live = st.ops.length && S.g > 0;
      b += `<rect x="${f1(Math.max(LX + 4, cxp - 1.5 * P))}" y="${top}" width="${f1(cxp + 1.5 * P - Math.max(LX + 4, cxp - 1.5 * P))}" height="${bot - top}" rx="4" fill="${COL.petrol}" fill-opacity="${live ? 0.1 : 0.05}" stroke="${COL.petrol}" stroke-opacity="${live ? 0.55 : 0.25}" stroke-dasharray="3 3"/>`;
      if (st.dir && S.kind !== 'rack') b += `<path d="M${f1(cxp - 8 * st.dir)},${top - 6} h${16 * st.dir}" stroke="${COL.petrol}" stroke-width="1.4"/>` + tri(cxp + 9 * st.dir, top - 6, st.dir > 0 ? 0 : Math.PI, COL.petrol);
      b += txt(cxp, top - 12, 'carriage', { anchor: 'middle', size: 8.5, fill: COL.petrol });
    }
    // ---- the gap and the carrier rails
    b += `<path d="M${X(-2.5)},${ROW.lane - 4} H${X(NN7 + 11)} M${X(-2.5)},${ROW.lane + 4} H${X(NN7 + 11)}" stroke="${COL.line}" stroke-width="1"/>`;
    b += txt(LX, ROW.lane - 1, 'the gap:', { anchor: 'end', size: 8.5 }) + txt(LX, ROW.lane + 9, 'carrier rails', { anchor: 'end', size: 8.5 });
    b += txt(X(NN7 + 7.4), ROW.lane + 20, '4&ndash;12 parked', { anchor: 'middle', size: 8.5 });
    // ---- each bed: its needles, the loops they hold, what they do this pass
    const opAt = {};
    // (a needle can have more to do than one thing in a pass: what it is doing now, or else that it knits)
    for (const op of [...st.ops.filter(o => o.op === 'x'), ...st.ops.filter(o => o.op !== 'x'), ...S.now]) opAt[op.bed + op.n] = op;
    const nowSet = new Set(S.now.map(o => o.bed + o.n)), doneSet = new Set(S.done.map(o => o.bed + o.n));
    const labelOf = { bu: 'back upper', bl: four ? 'back lower' : 'back bed', fl: four ? 'front lower' : 'front bed', fu: 'front upper' };
    let feedTo = null;
    if (!four) for (const k of ['bu', 'fu']) b += txt(LX, ROW[k] + 3, 'no upper bed', { anchor: 'end', size: 8.5, fill: COL.dim }) + `<path d="M${X(-1)},${ROW[k]} H${X(NN7)}" stroke="${COL.faint}" stroke-width="0.8" stroke-dasharray="1 5"/>`;
    for (const k of rows) {
      const y = ROW[k], tw = toward(k), R = isFront(k) ? 0 : S.rack;
      const held = S.kind === 'off' ? S.bed[k].map(() => []) : S.bed[k], count = held.reduce((a, L) => a + L.length, 0);
      const tubesHere = ['B', 'A', 'C'].filter(id => held.some(L => L.some(l => l.t === id)));
      b += txt(LX, y - 2, labelOf[k], { anchor: 'end', size: 9, fill: k[1] === 'u' ? COL.petrol : COL.ink });
      b += txt(LX, y + 10, count ? `${count} loop${count > 1 ? 's' : ''} ${tubesHere.join(' ')}` : 'empty', { anchor: 'end', size: 8.5 });
      b += `<path d="M${f1(bx(k, -1, R))},${y - tw * 12} H${f1(bx(k, NN7, R))}" stroke="${k[1] === 'u' ? COL.petrol : COL.lineStrong}" stroke-width="1"${k[1] === 'u' ? ' stroke-dasharray="4 3" stroke-opacity="0.7"' : ''}/>`;
      for (let n = 0; n < NN7; n++) {
        const x = bx(k, n, R), id = k + n, op = opAt[id], now = nowSet.has(id), done = doneSet.has(id);
        const reach = now ? 6 : 0, tip = y + tw * (3 + reach);
        const L = held[n];
        b += `<path d="M${f1(x)},${f1(y - tw * 10)} V${f1(tip)}" stroke="${now ? COL.petrol : L.length ? COL.ink2 : COL.faint}" stroke-width="${now ? 1.8 : 1.1}"/>`;
        // the loops it holds, stacked along the stem
        L.forEach((l, j) => {
          const ly = tip - tw * (j * 4 + 1);
          b += `<circle cx="${f1(x)}" cy="${f1(ly)}" r="3.1" fill="${follows(l, S) ? TCOL[l.t] : l.l === 2 ? COL.bg : 'none'}" stroke="${TCOL[l.t]}" stroke-width="1.5"${l.l === 2 ? ' stroke-dasharray="1.6 1.2"' : ''}/>`;
        });
        // what it does this pass: a letter behind the needle, dim once done
        if (op && S.kind !== 'ff') {
          const word = op.op === 'x' ? (ROW[op.to] > y ? '&darr;' : '&uarr;') : op.op;
          b += txt(x, y - tw * 15 + (tw > 0 ? -1 : 7), word, { anchor: 'middle', size: 8.5, fill: now ? COL.petrol : COL.dim });
        }
        // a transfer under way: the loop travelling across the gap to the facing needle
        if (now && op.op === 'x') {
          const ty = ROW[op.to] + toward(op.to) * 9, u = clamp((S.cx - op.X) * st.dir + 0.5);
          b += `<path d="M${f1(x)},${f1(tip)} L${f1(x)},${f1(ty)}" stroke="${COL.petrol}" stroke-width="1.2" stroke-dasharray="2 2"/>`;
          const src = L[0];
          if (src) b += `<circle cx="${f1(x)}" cy="${f1(lerp(tip, ty, ease(u)))}" r="3.4" fill="${follows(src, S) ? TCOL[src.t] : 'none'}" stroke="${TCOL[src.t]}" stroke-width="1.8"/>`;
        }
        if (now && op.op !== 'x') feedTo = { x, y: tip };
      }
    }
    const fed = S.done.filter(o => o.op !== 'x' && o.by === st.car).pop();
    if (!feedTo && fed) { const o = fed; feedTo = { x: bx(o.bed, o.n, isFront(o.bed) ? 0 : S.rack), y: ROW[o.bed] + toward(o.bed) * 3 }; }
    // ---- the carriers: 1-3 in use, the rest parked at the side
    for (const c in S.car) {
      const C = S.car[c], x = X(C.x), used = +c <= 3, act = used && st.car === +c && C.active;
      if (act && feedTo && S.kind !== 'ff') b += `<path d="M${f1(x)},${ROW.lane} L${f1(feedTo.x)},${f1(feedTo.y)}" stroke="${CARCOL[c]}" stroke-width="1.4"/>`;
      const cw = used ? 10 : 7;
      b += `<rect x="${f1(x - cw / 2)}" y="${ROW.lane - 6}" width="${cw}" height="12" rx="2" fill="${COL.bg}" stroke="${used ? CARCOL[c] : COL.faint}" stroke-width="${act ? 2 : 1.1}"${used && !C.on && S.stage >= 4 ? ' stroke-dasharray="2 2"' : ''}/>`;
      if (used) b += txt(x, ROW.lane + 3.5, c, { anchor: 'middle', size: 8, fill: COL.ink });
    }
    // racking: the back beds slide
    if (S.kind === 'rack') {
      const d = Math.sign(st.r1 - st.r0) || 1, y = four ? ROW.bu - 30 : ROW.bl - 30;
      b += `<path d="M${X(20)},${y} h${40 * d}" stroke="${COL.petrol}" stroke-width="1.6"/>` + tri(X(20) + 42 * d, y, d > 0 ? 0 : Math.PI, COL.petrol);
      b += txt(X(20) - 6 * d, y + 3, 'back beds rack', { anchor: d > 0 ? 'end' : 'start', size: 9, fill: COL.petrol });
    }
    // ---- the sweater so far
    const R = S.rounds;
    const drop = S.off * 8;
    b += txt(8, GT, 'THE SWEATER SO FAR', { size: 9.5, ls: '0.08em', fill: COL.ink });
    b += txt(W - 8, GT, 'it hangs down from the needles: cuffs and hem first', { anchor: 'end', size: 9 });
    const yr = r => YB - r * RH + drop, xl = n => X(n) - P / 2, xr = n => X(n) + P / 2;
    const tubeRect = (T, r1) => `M${f1(xl(T.lo))},${f1(yr(0))} V${f1(yr(r1))} H${f1(xr(T.hi))} V${f1(yr(0))} Z`;
    const sleeveTop = ROUNDS7.rib + ROUNDS7.body;
    // the body above the underarm, as a stepped polygon, up to (fractional) round rY
    const yokePath = rY => {
      if (rY <= 0.01) return '';
      const n = Math.ceil(rY - 1e-6), top = j => sleeveTop + Math.min(j, rY);
      let d = `M${f1(xl(YOKE7.lo))},${f1(yr(sleeveTop))}`;
      for (let j = 1; j <= n; j++) d += ` L${f1(xl(yokeSpan(j).lo))},${f1(yr(sleeveTop + j - 1))} L${f1(xl(yokeSpan(j).lo))},${f1(yr(top(j)))}`;
      for (let j = n; j >= 1; j--) d += ` L${f1(xr(yokeSpan(j).hi))},${f1(yr(top(j)))} L${f1(xr(yokeSpan(j).hi))},${f1(yr(sleeveTop + j - 1))}`;
      return d + ' Z';
    };
    // the seam: a sleeve's loops are taken into the body's edge, one a round, from the underarm up
    const capPath = (id, rY) => {
      const j = Math.min(rY, JOIN7); if (j <= 0.01) return '';
      const [out, inn, edge] = id === 'B' ? [xl(TUBES7.B.lo), xr(TUBES7.B.hi), xl(YOKE7.lo)] : [xr(TUBES7.C.hi), xl(TUBES7.C.lo), xr(YOKE7.hi)], q = j / JOIN7;
      return `M${f1(out)},${f1(yr(sleeveTop))} L${f1(lerp(out, edge, q))},${f1(yr(sleeveTop + j))} H${f1(edge)} V${f1(yr(sleeveTop))} H${f1(inn)} Z`;
    };
    const wales = (lo, hi, r0, r1, l = 1) => {
      let s = '';
      for (let n = lo; n <= hi; n++) { if (!S.four && n % 2) continue; s += `M${X(n)},${f1(yr(r0))} V${f1(yr(r1))} `; }
      return s;
    };
    const fillOf = id => `fill="${TCOL[id]}" fill-opacity="0.16" stroke="${TCOL[id]}" stroke-width="1.2"`;
    // ghost: the whole sweater, faint and dashed
    let ghost = ['B', 'A', 'C'].map(id => tubeRect(TUBES7[id], sleeveTop)).join(' ') + ' ' + [yokePath(ROUNDS7.yoke), capPath('B', JOIN7), capPath('C', JOIN7)].join(' ');
    b += `<path d="${ghost}" fill="${COL.ink}" fill-opacity="0.03" stroke="${COL.dim}" stroke-width="1" stroke-dasharray="3 3"/>`;
    // knit so far
    for (const id of ['B', 'A', 'C']) {
      const T = TUBES7[id], r = Math.min(R[id], sleeveTop);
      if (r <= 0.01) continue;
      b += `<path d="${tubeRect(T, r)}" ${fillOf(id)}/>`;
      b += `<path d="${wales(T.lo, T.hi, 0, r)}" stroke="${TCOL[id]}" stroke-width="0.7" stroke-opacity="0.45"/>`;
      if (r > ROUNDS7.rib) b += `<path d="M${f1(xl(T.lo))},${f1(yr(ROUNDS7.rib))} H${f1(xr(T.hi))}" stroke="${TCOL[id]}" stroke-width="0.8" stroke-opacity="0.6"/>`;
    }
    if (R.Y > 0.01) {
      b += `<path d="${yokePath(Math.min(R.Y, ROUNDS7.yoke))}" ${fillOf('A')}/>` + ['B', 'C'].map(id => `<path d="${capPath(id, R.Y)}" ${fillOf(id)}/>`).join('');
    }
    b += txt((xl(TUBES7.B.lo) + xr(TUBES7.B.hi)) / 2, YB + 17 + drop, 'B &middot; left sleeve', { anchor: 'middle', size: 8.5, fill: COL.ink });
    b += txt((xl(TUBES7.A.lo) + xr(TUBES7.A.hi)) / 2, YB + 17 + drop, 'A &middot; body', { anchor: 'middle', size: 8.5, fill: COL.ink });
    b += txt((xl(TUBES7.C.lo) + xr(TUBES7.C.hi)) / 2, YB + 17 + drop, 'C &middot; right sleeve', { anchor: 'middle', size: 8.5, fill: COL.ink });
    b += txt(xr(TUBES7.C.hi) + 10, f1(yr(ROUNDS7.rib / 2) + 3), 'rib', { size: 8.5 });
    b += txt(xr(TUBES7.C.hi) + 10, f1(yr(sleeveTop) - 5), 'underarm', { size: 8.5 });
    b += txt(xr(NECK7.hi) - 2, f1(yr(TOTAL) - 5), 'neck', { size: 8.5, anchor: 'end' });
    // the round on the needles now
    if (S.kind !== 'off') {
      const rNow = S.stage >= 4 && R.Y > 0 ? sleeveTop + R.Y : Math.max(R.B, R.A, R.C);
      const yN = yr(rNow);
      b += `<path d="M${X(-1.6)},${f1(yN)} H${f1(xr(TUBES7.C.hi) + 5)}" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="4 3"/>` + txt(8, f1(yN - 4), 'on the needles now', { size: 8.5, fill: COL.petrol });
    } else b += txt(W / 2, GT + 18, 'off the machine', { anchor: 'middle', size: 9.5, fill: COL.petrol });
    return b;
  };
  const drawLens = full => {
    let b = `<defs><clipPath id="km-gr-lens"><circle cx="85" cy="85" r="78"/></clipPath></defs><g clip-path="url(#km-gr-lens)">`;
    const Wl = full ? 18 : 36, n = full ? 9 : 5;
    for (let r = 0; r < 6; r++) for (let k = 0; k < n; k++) b += miniLoop(8 + k * Wl + (full ? 0 : 9), 160 - r * 22, full ? Wl : 18, 38, COL.ink2, { w: 2 });
    if (!full) for (let k = 0; k < n; k++) b += `<path d="M${f1(8 + k * Wl + 27)},10 V170" stroke="${COL.petrol}" stroke-width="1" stroke-dasharray="2 4" opacity="0.8"/>`;
    b += `</g><circle cx="85" cy="85" r="78" fill="none" stroke="${COL.lineStrong}" stroke-width="2"/>`;
    return b;
  };
  let three = null;
  const render = t => {
    const S = garmentState(t, state.beds);
    map.innerHTML = drawMap(S);
    if (three) three.draw(t, S);
    setCur(S.stage);
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    if (out) out.innerHTML = cite(`<b>${S.stageName}.</b> ${S.say}`);
    if (meta) {
      const st = S.step, carTxt = st.car ? `carrier ${st.car} (${CARTUBE[st.car] === 'A' ? 'body' : CARTUBE[st.car] === 'B' ? 'left sleeve' : 'right sleeve'})` : 'no carrier';
      meta.textContent = `Step ${S.i + 1} of ${S.n} · ${S.kind === 'rack' ? 'racking, between passes' : S.kind === 'park' ? 'a carrier is set down, between passes' : S.kind === 'ff' ? 'repeats, run quickly' : S.kind === 'off' ? 'finished' : (st.dir > 0 ? 'carriage moving right' : 'carriage moving left') + ' · ' + carTxt} · ${S.four ? '4 beds, full gauge' : '2 beds, half gauge'}`;
    }
  };
  const setBeds = n => {
    state.beds = n;
    bedBtns.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.kmBeds === n)));
    if (lens) lens.innerHTML = drawLens(n === 4);
    if (lensCap) lensCap.textContent = n === 4 ? 'Close up, full gauge: every needle knits, a dense even fabric.' : 'Close up, half gauge: every other needle empty, so the same machine makes a looser fabric with gaps between the wales.';
    p && p.redraw();
  };
  setBeds(4);
  p = makePlayer('garment', el, { duration: sweaterProgram(4).total, render, still: stageStarts7(4)[1] + 0.01 });
  p.state = state;
  bedBtns.forEach(b => b.addEventListener('click', () => { const s = GARMENT_STAGES[garmentState(p.t, state.beds).stage]; setBeds(+b.dataset.kmBeds); p.duration = sweaterProgram(state.beds).total; p.seek(stageStarts7(state.beds)[GARMENT_STAGES.indexOf(s)] + 0.0005); }));
  scrub && scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountGarment3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    reveal3D(el, [], m);
    p.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §10 · ANIMATION 8 — weft and warp side by side (Eva, Dec 9). The 2D drawing is the fallback with
// no WebGL; both draw from weftWarpAt(t). Rows: the newest on the needles at the top.
// ------------------------------------------------------------------------------------------------
function mountWeftWarp(root) {
  const el = root.querySelector('[data-km="weftwarp"]'); if (!el) return;
  const capW = el.querySelector('[data-km-cap-weft]'), capR = el.querySelector('[data-km-cap-warp]');
  let three = null;
  const N = WW.N;
  const render = t => {
    const S = weftWarpAt(t), W = S.weft, R = S.warp;
    if (three) three.draw(t);
    if (capW) capW.textContent = W.fed(W.dir > 0 ? N - 1 : 0) ? 'Row done: the carrier turns, and the next row comes back the other way.' : 'The carrier lays its one yarn across the needles; each needle knits as it passes, one after another.';
    if (capR) capR.textContent = WARP_STEPS[R.step];
  };
  const p = makePlayer('weftwarp', el, { duration: 27, render, still: 0.62 });
  bindPlay(el.querySelector('[data-km-play]'), p);
  load3D().then(m => {
    if (!m) return;
    three = m.mountWeftWarp3D(el, { redraw: () => p.redraw() });
    if (!three) return;
    p.three = three;
    reveal3D(el, [], m);
    p.redraw();
  });
}

// the 3D bind-off's clock: seven moves, each a move (τ 0–0.6 of the rig) then a one-needle knit
export const BINDOFF_N = 7, BINDOFF_END = 0.93;
// which yarn a pass of the stripes knits: a carrier can only knit away from the side it is parked at, so with an even number of carriers
// each knits there and back, two courses, before the next takes over; with an odd number one course each works out
export const stripeYarn = (q, n) => (n % 2 ? q % n : Math.floor(q / 2) % n);
export function bindOffAt(T) {
  const u = Math.min(BINDOFF_N - 1e-6, (T / BINDOFF_END) * BINDOFF_N), r = Math.floor(u), f = T >= BINDOFF_END ? 1 : u - r;
  return { r, f, tau: Math.min(1, f / 0.6) * 0.6, knit: ease(seg(f, 0.62, 0.98)), done: T >= BINDOFF_END };
}
export const castOnPass = T => Math.min(2, Math.floor(T * 3));

const CAP_CASTON = [
  'Pass 1, left to right: needles 1, 3, 5 and 7 rise to tuck height and catch the yarn. No needle holds a loop yet, so there is nothing to knit through.',
  'Pass 2, right to left: needles 8, 6, 4 and 2, which the first pass skipped, catch the yarn. Every needle now holds one loop.',
  'Pass 3, left to right: every needle knits, drawing a new loop through the one it holds. From here on it is plain knitting.',
];

// §12 · the cast-on and the bind-off
function mountCastBind(root) {
  const fc = root.querySelector('[data-km="caston"]'), fb = root.querySelector('[data-km="bindoff"]'); if (!fc || !fb) return;
  const capC = fc.querySelector('[data-sf-cap-caston]'), capB = fb.querySelector('[data-sf-cap-bindoff]');
  let c3 = null, b3 = null;
  // (the same pass, marked in the notation strip under the animation)
  const strip = (k, i) => root.querySelectorAll(`[data-sf-${k}-passes] .km-pass`).forEach((f, j) => f.classList.toggle('is-on', j === i));
  const pC = makePlayer('caston', fc, { duration: 15, still: 0.99, render: T => { if (capC) capC.textContent = CAP_CASTON[castOnPass(T)]; strip('caston', castOnPass(T)); if (c3) c3.draw(T); } });
  const pB = makePlayer('bindoff', fb, {
    duration: 24, still: 0.99,
    render: T => {
      const S = bindOffAt(T);
      if (capB) capB.textContent = S.done
        ? 'One loop is left, on needle 8. Its tail is pulled through it, usually by hand, and the edge is secure.'
        : `Stitch ${S.r + 1} of 7: ${S.knit > 0 ? `needle ${S.r + 2} knits one new loop through both of its loops.` : `the loop on needle ${S.r + 1} moves onto needle ${S.r + 2}: across to the back bed, a rack, and back down.`}`;
      strip('bindoff', S.done ? -1 : S.knit > 0 ? 2 : S.tau < 0.36 ? 0 : 1);
      if (b3) b3.draw(T);
    },
  });
  bindPlay(fc.querySelector('[data-km-play]'), pC); bindPlay(fb.querySelector('[data-km-play]'), pB);
  load3D().then(m => {
    if (!m) return;
    c3 = m.mountCastOn3D(fc, { redraw: () => pC.redraw() }); b3 = m.mountBindOff3D(fb, { redraw: () => pB.redraw() });
    for (const [f, t] of [[fc, c3], [fb, b3]]) if (t) { reveal3D(f, [], m); const rs = f.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => t.home()); }
    pC.redraw(); pB.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §14 · intarsia and plating, close up: Animation 4's own machine (mountCarrier3D) on fewer needles, so what
// each carrier's yarn does in the hooks can be seen
// ------------------------------------------------------------------------------------------------
const CLOSE = {
  intarsia: { NN: 8, n: 2, say: p => `${p % 2 ? 'Right to left' : 'Left to right'}. Carrier A feeds needles 1 to 4 only, carrier B needles 5 to 8 only. Each stops at the edge of its own block.` },
  plating: { NN: 6, n: 2, say: () => 'One carrier feeds two yarns. Every hook takes both, and both are drawn through the old loop side by side: A shows on the face, B on the back.' },
};
function mountCloseUps(root) {
  for (const [mode, C] of Object.entries(CLOSE)) {
    const el = root.querySelector(`[data-km="${mode}"]`); if (!el) continue;
    const cap = el.querySelector('[data-km-cap]'), PASSES = 4; let three = null;
    const p = makePlayer(mode, el, { duration: 24, still: 0.62, render: T => { if (cap) cap.textContent = C.say(Math.min(PASSES - 1, Math.floor(T * PASSES))); if (three) three.draw(T); } });
    bindPlay(el.querySelector('[data-km-play]'), p);
    load3D().then(m => {
      if (!m) return; three = m.mountCarrier3D(el, { state: { mode, n: C.n }, redraw: () => p.redraw() }, { view: mode, NN: C.NN, PASSES }); if (!three) return;
      reveal3D(el, [], m); const rs = el.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => three.home()); p.redraw();
    });
  }
}

export function mountAnimations(root = document) {
  mountKnitCycle(root); mountCompound(root); mountActions(root); mountHoldTransfer(root); mountCarrier(root); mountCirc(root);
  mountTwoBed(root); mountGarment(root); mountWeftWarp(root); mountCastBind(root); mountCloseUps(root);
}
