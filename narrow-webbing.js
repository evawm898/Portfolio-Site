// narrow-webbing.js — the drawings and animations of Field Notes No. 11, "Pick by Pick"
// (/narrow-webbing.html). The weaving model and its three views live in narrow-webbing-engine.js;
// the latch needle, the player, the drawing helpers and the glossary are No. 10's
// (knitting-machines.js, knitting-machines-families.js), imported, never copied, so the two notes
// share one needle and one way of playing.
//
// PLAYBACK is No. 10's makePlayer: one requestAnimationFrame loop per drawing, running only while
// the drawing is on screen, never on its own under prefers-reduced-motion, every frame a pure
// function of the player's time, so a scrubber can set any moment exactly.
import { COL, f1, clamp, lerp, ease, seg, txt, dashAttr, makePlayer, bindPlay, registry, REDUCE, needleMarkup } from './knitting-machines.js';
import { mountPlayback, mountZoom, mountNames } from './narrow-webbing-view.js';
import { mountGlossary } from './knitting-machines-families.js';
import { mountBand, boundSlice, boundFront, DW2_PICK, dw2Over, dw2EndAt } from './narrow-webbing-band.js';
import { lay, cycleState, topView, sliceView, frontView, STAGES, stageOf, WEFT, WARP, WEAVES, dot, smooth } from './narrow-webbing-engine.js';

const $ = (el, s) => el.querySelector(s);
const $$ = (el, s) => [...el.querySelectorAll(s)];
const setPressed = (btns, on) => btns.forEach(b => b.setAttribute('aria-pressed', String(on(b))));
const stageBar = (ol, onPick) => {
  if (!ol) return () => {};
  ol.innerHTML = STAGES.map(s => `<li><button type="button" data-nw-stage="${s.n}">${s.n} ${s.name}</button></li>`).join('');
  const bs = $$(ol, 'button');
  bs.forEach(b => b.addEventListener('click', () => onPick(STAGES[+b.dataset.nwStage - 1])));
  return n => bs.forEach(b => b.setAttribute('aria-current', String(+b.dataset.nwStage === n)));
};
const deg = th => `${Math.round(th)}&deg;`;
const legendSwatch = (w, kind = 'line') => kind === 'line'
  ? `<svg viewBox="0 0 34 10" aria-hidden="true"><path d="M2,5 H32" stroke="${w.color}" stroke-width="2.6"${dashAttr(w.dash)}/></svg>`
  : `<svg viewBox="0 0 34 10" aria-hidden="true">${dot(10, 5, w.id, { r: 3.6 })}${dot(20, 5, w.id, { r: 3.6 })}</svg>`;
// the page's one colour key, under Diagram A: every drawing below uses these four
function mountKey(root) {
  const ul = $(root, '[data-nw-key]'); if (!ul) return;
  const warp = `<svg viewBox="0 0 34 10" aria-hidden="true"><rect x="2" y="2" width="30" height="6" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.2"/></svg>`;
  ul.innerHTML = `<li>${warp}warp &middot; petrol, an outlined band</li>`
    + `<li>${legendSwatch(WEFT[1])}${legendSwatch(WEFT[1], 'dot')}weft 1 &middot; plum, solid line, filled dots</li>`
    + `<li>${legendSwatch(WEFT[2])}${legendSwatch(WEFT[2], 'dot')}weft 2 &middot; indigo, dashed line, hollow dots</li>`
    + `<li>${legendSwatch(WEFT.b)}binder thread &middot; mint, dotted</li>`;
}

// ------------------------------------------------------------------------------------------------
// §1 · DIAGRAM A — the vocabulary. Hover (or arrow keys) picks an end or a pick; the side slice is
// re-cut along the picked end, and a picked pick lights both legs of its hairpin in both views.
// ------------------------------------------------------------------------------------------------
function mountAnatomy(root) {
  const el = $(root, '[data-nw="anatomy"]'); if (!el) return;
  const top = $(el, 'svg.nw-top'), slice = $(el, 'svg.nw-slice'), out = $(el, '[data-nw-out]');
  const L = lay({ bottom: 400 });
  const st = cycleState(0.11, L, { pre: 8 });           // the shed open, the needle not yet in
  top.setAttribute('viewBox', `0 0 ${L.W + 110} ${L.bottom}`);
  slice.setAttribute('viewBox', `0 0 470 160`);
  let sel = { kind: 'end', i: L.i0 };
  const call = (x1, y1, x2, y2, s, a = 'start') => `<path d="M${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)}" stroke="${COL.dim}" stroke-width="0.8"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="2.2" fill="${COL.petrol}"/>` + txt(x2 + (a === 'end' ? -4 : 4), y2 + 3.5, s, { anchor: a, fill: COL.ink, size: 10 });
  const pair = st.pairs[2];
  const draw = () => {
    const hiEnd = sel.kind === 'end' ? sel.i : null, hiPair = sel.kind === 'pick' ? sel.g : null;
    const ends = L.N, X = i => L.x0 + i * L.P;
    let hits = '';
    for (let i = 0; i < ends; i++) hits += `<rect x="${f1(X(i) - 4)}" y="0" width="8" height="${L.bottom}" fill="transparent" data-hit-end="${i}"/>`;
    for (const p of st.pairs) if (p.y < L.bottom - 10) hits += `<rect x="${L.xl - 12}" y="${f1(p.y - 5)}" width="${L.xR - L.xl + 40}" height="${L.s + 10}" fill="transparent" data-hit-pick="${p.g}"/>`;
    top.innerHTML = topView(st, L, { labels: false, needles: false, hiEnd, hiPair })
      + call(X(9) + 2, 120, L.xL + 20, 104, 'warp (one end)')
      + call(X(3) + 6, pair.y, L.xL + 22, pair.y - 60, 'weft (a pick)')
      + call(X(6), (L.reedBack + L.F) / 2, L.xL + 22, (L.reedBack + L.F) / 2 + 6, 'shed')
      + call(L.x0 - 6, L.F - 2, L.x0 - 14, L.F - 26, 'fell', 'end')
      + call(L.xl - 9, pair.y + 12, L.xl - 12, L.bottom - 30, 'insertion-side edge', 'start')
      + call(L.xL + 6, pair.y + 16, L.xL + 26, pair.y + 56, 'knitted edge')
      + call(X(11), L.reedBack, L.xL + 22, L.reedBack - 26, 'reed')
      + call(X(11), L.yH[0], L.xL + 22, L.yH[0] - 10, 'heald frames')
      + txt(L.x0 - 20, 22, 'back &uarr;', { size: 9 }) + txt(L.x0 - 20, L.bottom - 6, 'take-off &darr;', { size: 9 })
      + `<g class="nw-hits">${hits}</g>`;
    const i0 = sel.kind === 'end' ? Math.min(sel.i, L.N - 2) : L.i0;
    slice.innerHTML = sliceView(st, L, { OX: 0, Z0: 76, i0, hiPair, endLabel: `cut along end ${i0 + 1} (solid) · end ${i0 + 2} behind (dashed)` });
    if (sel.kind === 'end') out.innerHTML = `<b>End ${sel.i + 1}</b> of ${L.N}: one warp yarn, the whole length of the tape. Above the fell it is ${st.up(sel.i, st.g) ? '<b>raised</b> in this shed (bright)' : '<b>lowered</b> in this shed (dim)'}; in the cloth it passes over one pair of picks and under the next. The side slice is cut along it.`;
    else out.innerHTML = `<b>One insertion, two picks.</b> Both legs of this hairpin light up together: they were laid by one pass of the needle, in one shed, so every end crosses both the same way. In the side slice they are a <b>pair of dots</b>.`;
    registry.anatomy = { sel: { ...sel }, pick: p };
  };
  const p = (kind, v) => { sel = kind === 'end' ? { kind, i: v } : { kind, g: v }; draw(); };
  const fromEvent = e => {
    const h = e.target.closest('[data-hit-end],[data-hit-pick]'); if (!h) return;
    // inside the cloth, an end strip and a pick strip overlap: the nearer centre wins
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(top.getScreenCTM().inverse());
    const i = Math.round((pt.x - L.x0) / L.P), dx = Math.abs(pt.x - (L.x0 + i * L.P));
    const pk = st.pairs.find(q => pt.y > q.y - 5 && pt.y < q.y + L.s + 5);
    if (pk && (dx > 3.5 || i < 0 || i >= L.N)) p('pick', pk.g);
    else if (i >= 0 && i < L.N) p('end', i);
  };
  top.addEventListener('pointermove', fromEvent);
  top.addEventListener('click', fromEvent);
  top.addEventListener('keydown', e => {
    const k = e.key; if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) return;
    e.preventDefault();
    if (k === 'ArrowLeft' || k === 'ArrowRight') p('end', clamp((sel.kind === 'end' ? sel.i : L.i0) + (k === 'ArrowLeft' ? -1 : 1), 0, L.N - 1));
    else {
      const gs = st.pairs.map(q => q.g), cur = sel.kind === 'pick' ? gs.indexOf(sel.g) : -1;
      p('pick', gs[clamp(cur + (k === 'ArrowDown' ? 1 : -1), 0, 5)]);
    }
  });
  draw();
}

// ------------------------------------------------------------------------------------------------
// §2 · DIAGRAM B — the machine, back to front. Stations zoom the drawing and open a card; the two
// meters show the warp's steady tension against the weft's pulse.
// ------------------------------------------------------------------------------------------------
const MACHINE_STATIONS = [
  { id: 'W1', name: 'Warp supply: beam or creel', at: [60, 196], zoom: [0, 160, 200, 170], text: 'Warp comes either from a <b>beam</b>, all the ends wound side by side on one roll, or from a <b>creel</b>, one cone per end (US 4,282,906). Elastic warps are often fed from a separate <b>driven creel</b>, so their let-off and tension are controlled apart from the hard warps (US 4,321,735; US 4,282,906).' },
  { id: 'W2', name: 'Let-off and warp tension', at: [146, 330], zoom: [80, 200, 160, 160], text: 'Something has to resist the pull of the take-off so the warp is taut. Older narrow looms braked the warp spool with hanging weights (US 4,577,665). In one let-off a motor feeds warp from the beam at a rate set by a weighted <b>dancer</b>: when the dancer rises, the motor feeds more (US 2,809,670). Müller describes a positive warp guide working with its let-off to hold the warp tension constant (Müller NF). Tension is a balance: something pulling forward, something resisting.' },
  { id: 'W3', name: 'Back rest and drop wires', at: [250, 200], zoom: [180, 180, 150, 110], text: 'The warp runs over a back rest, then through the <b>drop wires</b> of the warp stop motion: each end holds up a light wire, and if the end breaks the wire falls and stops the loom (US 1,683,215). Narrow-loom makers list an electronic warp-break stop motion (Rius).' },
  { id: 'W4', name: 'Heald frames', at: [340, 150], zoom: [290, 140, 130, 220], text: 'Each warp end passes through the eye of one heald on one frame. The frames lift or drop as a group, which is how the shed is chosen. Narrow looms carry up to about 20 frames (Müller NF; Müller NFM): more frames, a more complex weave (twill, satin, multi-layer). A jacquard head replaces the frames for unlimited patterning, up to 1,536 hooks on one (Müller NFMJ).' },
  { id: 'W5', name: 'Reed', at: [436, 318], zoom: [390, 190, 120, 140], text: 'A comb of thin wires, the <b>dents</b>, that the warp passes through. It sets the width and spacing of the warp, and swings forward to <b>beat up</b> each pick into the fell (US 4,577,665).' },
  { id: 'W6', name: 'Fell and take-off', at: [600, 214], zoom: [450, 190, 220, 170], text: 'The woven tape is drawn off by a take-up roll turned in steps (US 4,577,665). The step sets the pick density: pick spacing grows with the take-up speed and shrinks with the picking rate (US 4,712,588), so a smaller step per pick packs the picks closer.' },
  { id: 'F1', name: 'Weft cone', at: [404, 22], zoom: [330, 0, 140, 100], text: 'The weft package. It stays outside the shed for the whole run: the needle only ever carries a loop of it.' },
  { id: 'F2', name: 'Weft feed and tension', at: [432, 96], zoom: [360, 50, 140, 110], text: 'The needle swings in and out, so the weft demand pulses: high while the needle is in the shed, near zero while it is out. Looms feed the weft through a driven feed device and hold its tension with a take-up element while the needle is withdrawn (US 4,577,665). Müller lists <b>weft thread compensation</b> with leg springs, and a monofilament weft transport for coarse yarns (DirectIndustry, Müller).' },
  { id: 'F3', name: 'Weft guide (thread lifter)', at: [470, 150], zoom: [400, 110, 130, 100], text: 'It presents the weft to the needle. On a loom with several wefts, a selector chooses which weft the needle takes on this pick (US 7,857,012; US 4,007,763).' },
  { id: 'F4', name: 'Weft needle', at: [470, 212], zoom: [380, 170, 220, 110], text: 'It swings across the shed, in and out of the page in this view, and back. Section 03 slows it down.' },
  { id: 'B1', name: 'Binder thread', at: [646, 112], zoom: [470, 90, 200, 190], text: 'Some edge systems feed a third yarn just for the knitted edge, from its own package through a <b>binder thread inserter</b> or a locking-thread eye next to the latch needle (US 9,045,846; US 4,007,763). Section 04.' },
];
function machineDraw(t, sel) {
  const cyc = t * 8, th = (cyc % 1) * 360;
  const st = { o: th < 45 ? ease(th / 45) : th < 280 ? 1 : th < 330 ? 1 - ease(seg(th, 280, 330)) : 0, up: Math.floor(cyc) % 2 };
  const reed = th >= 230 && th < 262 ? ease(seg(th, 230, 262)) : th >= 262 && th < 280 ? 1 - ease(seg(th, 262, 280)) : 0;
  const Y = 246, FX = 480, W = COL.ink2;
  let b = '';
  // frame of the machine
  b += `<path d="M20,350 H700" stroke="${COL.line}"/>`;
  // W1 beam
  const ang = t * Math.PI * 2 * 2;
  b += `<circle cx="60" cy="280" r="34" fill="${COL.raised}" stroke="${COL.lineStrong}" stroke-width="2"/><circle cx="60" cy="280" r="6" fill="none" stroke="${COL.dim}"/>`;
  for (let k = 0; k < 3; k++) { const q = ang + k * 2.09; b += `<path d="M60,280 L${f1(60 + 30 * Math.cos(q))},${f1(280 + 30 * Math.sin(q))}" stroke="${COL.line}"/>`; }
  b += txt(60, 334, 'beam (or creel)', { anchor: 'middle', size: 9 });
  // W2 dancer: a roller on a weighted arm
  const dy = 1.5 * Math.sin(t * Math.PI * 2 * 16);
  b += `<path d="M120,320 L146,${f1(282 + dy)}" stroke="${COL.dim}" stroke-width="2"/><circle cx="146" cy="${f1(282 + dy)}" r="7" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/><circle cx="120" cy="320" r="2.5" fill="${COL.dim}"/><rect x="104" y="324" width="14" height="10" fill="${COL.raised}" stroke="${COL.dim}"/>` + txt(160, 300, 'dancer', { size: 9 });
  // W3 back rest + drop wires
  b += `<circle cx="214" cy="${Y - 8}" r="7" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  for (let k = 0; k < 6; k++) { const x = 238 + k * 7; b += `<path d="M${x},${Y - 12} v22" stroke="${COL.dim}" stroke-width="1"/><rect x="${x - 1.5}" y="${Y + 2}" width="3" height="7" fill="${COL.dim}"/>`; }
  b += txt(255, Y + 30, 'drop wires', { anchor: 'middle', size: 9 });
  // warp: beam -> dancer -> back rest -> drop wires -> healds (shed) -> fell -> take-off
  const h = 30 * st.o, upZ = st.up ? -h : h;
  b += `<path d="M60,246 L146,${f1(274 + dy)} L214,${Y - 15} L300,${Y - 1} L330,${f1(Y + upZ)} L${FX},${Y}" fill="none" stroke="${WARP}" stroke-width="1.4"/>`;
  b += `<path d="M300,${Y + 1} L350,${f1(Y - upZ)} L${FX},${Y}" fill="none" stroke="${WARP}" stroke-opacity="0.6" stroke-width="1.1" stroke-dasharray="3 2.5"/>`;
  // W4 heald frames
  for (const [x, z] of [[330, upZ], [350, -upZ]]) { b += `<rect x="${x - 6}" y="${f1(Y - 82 + z)}" width="12" height="164" fill="none" stroke="${COL.lineStrong}" stroke-width="2"/><circle cx="${x}" cy="${f1(Y + z)}" r="2.6" fill="${COL.bg}" stroke="${COL.ink2}"/>`; }
  b += txt(340, Y + 98, 'heald frames', { anchor: 'middle', size: 9 });
  // W5 reed (swings on its pivot below)
  const rx = lerp(420, 470, reed);
  b += `<path d="M436,340 L${f1(rx)},${Y - 46}" stroke="${COL.lineStrong}" stroke-width="3"/><circle cx="436" cy="340" r="3" fill="${COL.dim}"/>` + txt(452, 346, 'reed', { size: 9 });
  // W6 fell, fabric, take-off roll
  b += `<path d="M${FX},${Y} H600" stroke="${COL.plum}" stroke-width="5"/><path d="M${FX},${Y} H600" stroke="${COL.ink2}" stroke-width="1"/>`;
  b += txt(FX, Y + 20, 'fell', { anchor: 'middle', size: 9 });
  b += `<circle cx="612" cy="${Y + 16}" r="16" fill="${COL.raised}" stroke="${COL.lineStrong}" stroke-width="2"/>`;
  for (let k = 0; k < 4; k++) { const q = ang * 1.4 + k * 1.57; b += `<path d="M612,${Y + 16} l${f1(13 * Math.cos(q))},${f1(13 * Math.sin(q))}" stroke="${COL.line}"/>`; }
  b += `<path d="M628,${Y + 16} V340" stroke="${COL.plum}" stroke-width="4"/>` + txt(636, 330, 'take-off', { size: 9 });
  // the latch needle at the fell, hook toward the back
  b += `<g transform="translate(${FX + 4},${Y - 12}) rotate(90) scale(-0.4,0.4)">${needleMarkup({ latch: 0.5, spring: false })}</g>`;
  b += txt(FX + 30, Y + 36, 'latch needle (at the far edge)', { size: 9 });
  // F weft: cone, feed rollers, compensation arm (pulses), guide, needle end-on
  const pulse = th >= 45 && th < 160 ? Math.sin(Math.PI * seg(th, 45, 160)) : th >= 230 && th < 262 ? 0.6 * Math.sin(Math.PI * seg(th, 230, 262)) : 0;
  b += `<path d="M392,62 L398,22 H410 L416,62 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  b += `<circle cx="398" cy="86" r="6" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/><circle cx="412" cy="86" r="6" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  const ca = -0.3 + 0.9 * pulse, cx2 = 420 + 30 * Math.cos(ca), cy2 = 112 + 30 * Math.sin(ca);
  b += `<path d="M420,112 L${f1(cx2)},${f1(cy2)}" stroke="${COL.ink2}" stroke-width="2"/><circle cx="420" cy="112" r="2.5" fill="${COL.dim}"/>` + txt(372, 124, 'compensation', { size: 9, anchor: 'end' });
  b += `<circle cx="470" cy="166" r="3.5" fill="none" stroke="${COL.ink2}" stroke-width="1.2"/>`;
  const nIn = th >= 45 && th < 230;
  b += `<rect x="${nIn ? 488 : 500}" y="${Y - 6}" width="10" height="5" rx="1.6" fill="${COL.ink2}"/>` + txt(512, Y - 20, nIn ? 'weft needle &middot; in the shed' : 'weft needle &middot; out', { size: 9 });
  b += `<path d="M404,62 V80 M405,92 Q420,96 ${f1(cx2)},${f1(cy2)} L470,166 L${nIn ? 493 : 505},${Y - 4}" fill="none" stroke="${COL.plum}" stroke-width="1.8"/>`;
  // B binder
  b += `<path d="M600,150 L605,120 H615 L620,150 Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.1"/><path d="M610,150 Q600,200 ${FX + 30},${Y - 14}" fill="none" stroke="${COL.mint}" stroke-width="1.6" stroke-dasharray="1.5 2.6"/>` + txt(628, 140, 'binder', { size: 9 });
  // meters
  const mx = 70, my = 14;
  const meter = (y, label, fn, col, dash) => {
    let d = '';
    for (let k = 0; k <= 60; k++) { const u = k / 60, tt = ((t * 8 - 1 + u) % 1 + 1) % 1; d += `${k ? 'L' : 'M'}${f1(mx + 20 + u * 140)},${f1(y + 24 - 18 * fn(tt * 360))} `; }
    return `<rect x="${mx + 16}" y="${y}" width="148" height="30" fill="${COL.raised}" stroke="${COL.line}"/>` + txt(mx + 12, y + 18, label, { size: 9, anchor: 'end' }) + `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.4"${dashAttr(dash)}/>`;
  };
  const weftT = x => x >= 45 && x < 160 ? 0.25 + 0.4 * Math.sin(Math.PI * seg(x, 45, 160)) : x >= 230 && x < 262 ? 0.25 + 0.75 * Math.sin(Math.PI * seg(x, 230, 262)) : 0.12;
  b += meter(my, 'warp', () => 0.55, WARP, '') + meter(my + 40, 'weft', weftT, COL.plum, '');
  b += txt(mx + 90, my + 86, 'tension over one cycle', { size: 9, anchor: 'middle' });
  return b;
}
function mountMachine(root) {
  const el = $(root, '[data-nw="machine"]'); if (!el) return;
  const svg = $(el, 'svg.nw-machine__svg'), card = $(el, '[data-nw-card]'), list = $(el, '[data-nw-stations]');
  const full = [0, 0, 700, 360]; let cur = full.slice(), raf = 0, sel = -1;
  const setVB = v => svg.setAttribute('viewBox', v.map(f1).join(' '));
  const go = to => {
    cancelAnimationFrame(raf);
    if (REDUCE) { cur = to.slice(); setVB(cur); return; }
    const from = cur.slice(), t0 = performance.now();
    const step = now => { const k = ease(clamp((now - t0) / 450)); cur = from.map((v, i) => lerp(v, to[i], k)); setVB(cur); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  list.innerHTML = MACHINE_STATIONS.map((s, i) => `<li><button type="button" class="km-chip" data-i="${i}" aria-pressed="false"><span class="n">${s.id}</span>${s.name}</button></li>`).join('') + `<li><button type="button" class="km-chip km-chip--all" data-i="-1">Whole machine</button></li>`;
  let p;
  const choose = i => {
    sel = i;
    $$(list, 'button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === i && i >= 0)));
    if (i < 0) { go(full); card.innerHTML = el.dataset.intro || ''; }
    else { const s = MACHINE_STATIONS[i]; go(s.zoom); card.innerHTML = `<p class="km-card__h"><span class="n">${s.id}</span>${s.name}</p><p>${s.text}</p>`; }
    p && p.redraw();
  };
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); });
  svg.addEventListener('click', e => { const g = e.target.closest('[data-st]'); if (g) choose(+g.dataset.st); });
  setVB(full); card.innerHTML = el.dataset.intro || '';
  const render = t => {
    svg.innerHTML = machineDraw(t, sel) + MACHINE_STATIONS.map((s, i) => `<g data-st="${i}" class="nw-st"><circle cx="${s.at[0]}" cy="${s.at[1]}" r="10" fill="${i === sel ? COL.petrol : COL.bg}" stroke="${COL.petrol}" stroke-width="1.4"/>${txt(s.at[0], s.at[1] + 3.3, s.id, { anchor: 'middle', size: 8.5, fill: i === sel ? COL.bg : COL.petrol, weight: 500 })}</g>`).join('');
  };
  p = makePlayer('machine', el, { duration: 24, render, still: 0.08 });
  bindPlay($(el, '[data-nw-play]'), p);
  registry.machineApi = { choose, get viewBox() { return svg.getAttribute('viewBox'); } };
}

// ------------------------------------------------------------------------------------------------
// §3 · ANIMATION 1 — one weaving cycle, from above and in side slice, one scrubber
// ------------------------------------------------------------------------------------------------
const CYCLES = 6;
function mountCycle(root) {
  const el = $(root, '[data-nw="cycle"]'); if (!el) return;
  const top = $(el, 'svg.nw-top'), slice = $(el, 'svg.nw-slice');
  const scrub = $(el, '[data-nw-scrub]'), latchBtn = $(el, '[data-nw-latch]'), out = $(el, '[data-nw-cycle-out]'), msg = $(el, '[data-nw-cycle-msg]');
  const L = lay();
  top.setAttribute('viewBox', `0 0 ${L.W + 64} ${L.bottom}`);
  slice.setAttribute('viewBox', '0 0 470 160');
  let latch = true;
  let markStage = () => {};
  const render = t => {
    const st = cycleState(t * CYCLES * 0.9999, L, { latch });
    top.innerHTML = topView(st, L, { labels: true, sliceMark: L.i0 });
    slice.innerHTML = sliceView(st, L, { OX: 0, Z0: 76 });
    markStage(st.stage.n);
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    out.innerHTML = `cycle <b>${st.n + 1}</b> of ${CYCLES} &middot; crank angle <b>${deg(st.th)}</b> &middot; ${st.stage.n} ${st.stage.name}<br>insertions: <b>${st.insertions}</b> &middot; picks in fabric: <b>${st.picks}</b>`;
    const fail = !latch && st.th >= 170 && st.n >= 0;
    msg.hidden = !(!latch && (st.n > 0 || st.th >= 170));
    registry.cycleState = { n: st.n, th: st.th, stage: st.stage.n, insertions: st.insertions, picks: st.picks, latch, fail };
    registry.cycle3d && registry.cycle3d(st);   // the 3D loom draws this same state, when WebGL is here
  };
  const p = makePlayer('cycle', el, { duration: CYCLES * 5.5, render, still: (0 + 100 / 360) / CYCLES });
  markStage = stageBar($(el, '[data-nw-steps]'), s => { const n = Math.floor(p.t * CYCLES * 0.9999); p.pause(); p.userPaused = true; p.seek((n + (s.a + Math.min(25, (s.b - s.a) * 0.6)) / 360) / CYCLES); });
  bindPlay($(el, '[data-nw-play]'), p);
  scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  latchBtn.addEventListener('click', () => { latch = !latch; latchBtn.setAttribute('aria-pressed', String(!latch)); latchBtn.textContent = latch ? 'Latch needle off' : 'Latch needle on'; p.redraw(); });
  p.redraw();
}

// ------------------------------------------------------------------------------------------------
// §4 · DIAGRAM C — both edges zoomed, one weft highlighted; and the three edge systems
// ------------------------------------------------------------------------------------------------
function mountEdges(root) {
  const el = $(root, '[data-nw="edges"]'); if (!el) return;
  const lsvg = $(el, 'svg.nw-edges__l'), rsvg = $(el, 'svg.nw-edges__r');
  const L = lay({ bottom: 420 });
  const st = cycleState(0.02, L, { pre: 9 });
  let k = 2;
  const draw = () => {
    const g = st.pairs[k].g, body = topView(st, L, { labels: false, needles: false, reed: false, frames: false, hiPair: g });
    lsvg.setAttribute('viewBox', `${L.x0 - 36} ${L.F - 8} 110 150`); lsvg.innerHTML = body;
    rsvg.setAttribute('viewBox', `${L.xLast - 66} ${L.F - 8} 110 150`); rsvg.innerHTML = body;
    registry.edges = { pair: g };
  };
  $(el, '[data-nw-edge-next]').addEventListener('click', () => { k = k >= 4 ? 1 : k + 1; draw(); });
  draw();
  const sys = $(root, '[data-nw="systems"]');
  if (sys) {
    const S = lay({ N: 5, P: 22, x0: 60, F: 40, Q: 24, bottom: 200 });
    const s2 = cycleState(0.02, S, { pre: 7 });
    // the shuttle tape: picks evenly spaced, one shed each, turning at both edges
    const SH = lay({ N: 5, P: 22, x0: 60, F: 40, Q: 24, s: 12, bottom: 200 });
    const s3 = cycleState(0.02, SH, { pre: 7 });
    const EDGES = { self: ['turn', 'self'], binder: ['turn', 'binder'], both: ['chain', 'self'], shuttle: ['turn', 'turn'] };
    const word = e => (e === 'turn' ? 'woven' : 'knitted');
    for (const svg of $$(sys, 'svg[data-sys]')) {
      const kind = svg.dataset.sys, [eL, eR] = EDGES[kind], shuttle = kind === 'shuttle', LL = shuttle ? SH : S;
      svg.setAttribute('viewBox', `14 0 ${S.xL + 24} 198`);
      // the two edges named over the drawing, side and kind on two lines, a tick down to the edge
      const xLeft = eL === 'chain' ? S.xl - 20 : S.xl - 6, xRight = eR === 'turn' ? S.xR + 6 : S.xL;
      const tag = (x, side, kind, a) => txt(x, 10, side, { size: 8.5, anchor: a, fill: COL.dim, ls: '0.08em' }) + txt(x, 22, kind, { size: 9.5, anchor: a, fill: COL.ink })
        + `<path d="M${f1(x)},26 v8" stroke="${COL.dim}" stroke-width="1"/>`;
      svg.innerHTML = topView(shuttle ? s3 : s2, LL, { labels: false, needles: false, reed: false, frames: false, edgeLeft: eL, edgeRight: eR, shuttle })
        + tag(xLeft, 'LEFT', word(eL), 'start') + tag(xRight, 'RIGHT', word(eR), 'end');
    }
  }
}

// ------------------------------------------------------------------------------------------------
// §5 · single-weft minis
// ------------------------------------------------------------------------------------------------
const ML = () => lay({ N: 8, P: 20, x0: 40, F: 30, Q: 24, bottom: 230, i0: 2 });
function fabricPair(top, slice, L, st, o = {}) {
  top.setAttribute('viewBox', `${L.x0 - 30} ${L.F - 10} ${L.xL - L.x0 + 52} ${L.bottom - L.F + 6}`);
  top.innerHTML = topView(st, L, { labels: false, needles: false, reed: false, frames: false, ...o });
  if (slice) { slice.setAttribute('viewBox', `${L.F - 14} 20 ${L.bottom - L.F + 14} 80`); slice.innerHTML = sliceView(st, L, { OX: 0, Z0: 60, H: 22, fabricOnly: true, labels: false, i0: o.i0 ?? L.i0 }); }
}
function mountMinis(root) {
  const w = $(root, '[data-nw="mini-weave"]');
  if (w) {
    const L = ML(); let weave = 'plain';
    const btns = $$(w, '[data-nw-weave]');
    const draw = () => { fabricPair($(w, 'svg.nw-top'), $(w, 'svg.nw-slice'), L, cycleState(0.02, L, { pre: 9, weave })); setPressed(btns, b => b.dataset.nwWeave === weave); registry.weave = weave; };
    btns.forEach(b => b.addEventListener('click', () => { weave = b.dataset.nwWeave; draw(); }));
    draw();
  }
  const s = $(root, '[data-nw="mini-stripes"]');
  if (s) { const L = ML(); fabricPair($(s, 'svg.nw-top'), $(s, 'svg.nw-slice'), L, cycleState(0.02, L, { pre: 9, weftOf: g => (Math.floor((g + 100) / 2) % 2 ? 2 : 1) })); }
  const l = $(root, '[data-nw="mini-layers"]');
  if (l) {
    const svg = $(l, 'svg'); svg.setAttribute('viewBox', '0 0 460 130');
    const Z = [44, 92], x0 = 40, q = 24, s2 = 8;
    let b = '';
    // ten insertions: even ones go to the upper layer, odd ones to the lower
    const pairs = Array.from({ length: 10 }, (_, j) => ({ j, layer: j % 2, x: x0 + 20 + j * q }));
    for (const layer of [0, 1]) {
      const mine = pairs.filter(p => p.layer === layer);
      const pts = [[x0 - 10, Z[layer]]];
      mine.forEach((p, k) => { pts.push([p.x - q / 2, Z[layer]]); pts.push([p.x + s2 / 2, Z[layer] + (k % 2 ? 6 : -6)]); });
      pts.push([x0 + 20 + 10 * q, Z[layer]]);
      b += `<path d="${smooth(pts)}" fill="none" stroke="${WARP}" stroke-width="1.5"/>`;
      b += txt(8, Z[layer] + 3, layer ? 'lower' : 'upper', { size: 9 });
    }
    for (const p of pairs) { b += dot(p.x, Z[p.layer], 1) + dot(p.x + s2, Z[p.layer], 1); b += txt(p.x + s2 / 2, Z[p.layer] + (p.layer ? 22 : -14), String(p.j + 1), { size: 8.5, anchor: 'middle', fill: COL.dim }); }
    b += txt(230, 124, 'insertion number: odd to the upper layer, even to the lower', { size: 9, anchor: 'middle' });
    svg.innerHTML = b;
  }
  const e = $(root, '[data-nw="mini-elastic"]');
  if (e) {
    const L = ML(), st = cycleState(0.02, L, { pre: 9 }), el = new Set([0, 3, 4, 7]);
    const [a, r] = $$(e, 'svg.nw-top');
    a.setAttribute('viewBox', `${L.x0 - 30} ${L.F - 10} ${L.xL - L.x0 + 52} ${L.bottom - L.F + 26}`);
    a.innerHTML = topView(st, L, { labels: false, needles: false, reed: false, frames: false, elastic: el }) + `<rect x="${L.x0 - 30}" y="${L.bottom}" width="${L.xL - L.x0 + 52}" height="26" fill="${COL.bg}"/>` + txt(L.x0 + 70, L.bottom + 16, 'on the loom, stretched', { size: 9, anchor: 'middle' });
    const R = { ...L, Q: 15, s: 5, bottom: 150 };
    const st2 = cycleState(0.02, R, { pre: 9 });
    r.setAttribute('viewBox', `${L.x0 - 30} ${L.F - 10} ${L.xL - L.x0 + 52} ${L.bottom - L.F + 26}`);
    r.innerHTML = topView(st2, R, { labels: false, needles: false, reed: false, frames: false, elastic: el }) + txt(L.x0 + 70, R.bottom + 16, 'off the loom, relaxed', { size: 9, anchor: 'middle' });
  }
}

// ------------------------------------------------------------------------------------------------
// §6a · the four variants, as small sketches
// ------------------------------------------------------------------------------------------------
function variantSvg(kind) {
  let b = '';
  const needle = (x, y) => `<rect x="${x - 6}" y="${y - 3}" width="12" height="5" rx="1.8" fill="${COL.ink2}"/>`;
  if (kind === 'pick' || kind === 'two-in-one') {
    // a side slice of one shed: heald on the left, fell on the right, the needle end-on in the middle
    b += `<path d="M10,60 L70,32 L190,60 M10,60 L70,88 L190,60" fill="none" stroke="${WARP}" stroke-width="1.3"/><circle cx="70" cy="32" r="2.6" fill="${COL.bg}" stroke="${COL.ink2}"/><circle cx="70" cy="88" r="2.6" fill="${COL.bg}" stroke="${COL.ink2}"/>`;
    b += needle(120, 52) + txt(120, 40, 'needle', { size: 9, anchor: 'middle' });
    if (kind === 'pick') b += dot(114, 62, 1) + dot(126, 62, 1);
    else b += dot(108, 62, 1) + dot(118, 62, 1) + dot(128, 62, 2) + dot(138, 62, 2);
    b += txt(100, 112, kind === 'pick' ? '1 weft · 2 legs' : '2 wefts · 4 legs', { size: 9, anchor: 'middle' });
  } else if (kind === 'levels') {
    for (const [z, s] of [[24, 'top'], [60, 'mid'], [96, 'bottom']]) b += `<path d="M14,${z} H176" stroke="${COL.line}" stroke-dasharray="2 4"/>` + txt(196, z + 3, s, { size: 8.5, anchor: 'end' });
    for (let i = 0; i < 7; i++) {
      const x = 30 + i * 21, up = i % 2 === 0;
      b += `<circle cx="${x}" cy="${up ? 24 : 60}" r="3.3" fill="${COL.bg}" stroke="${WARP}"/><rect x="${x - 3}" y="${(up ? 60 : 96) - 3}" width="6" height="6" fill="${COL.bg}" stroke="${WARP}"/>`;
    }
    b += `<path d="M14,42 H170" stroke="${WEFT[1].color}" stroke-width="2.4"/><path d="M14,78 H170" stroke="${WEFT[2].color}" stroke-width="2.4" stroke-dasharray="${WEFT[2].dash}"/>`;
    b += needle(160, 40) + needle(160, 76) + txt(100, 116, 'upper gap: weft 1 · lower gap: weft 2', { size: 8.5, anchor: 'middle' });
  } else if (kind === 'zones') {
    for (let i = 0; i < 8; i++) { const x = 24 + i * 21, up = i % 2 === 0; b += `<circle cx="${x}" cy="${up ? 38 : 82}" r="3.3" fill="${COL.bg}" stroke="${WARP}"/>`; }
    b += `<path d="M14,56 H182" stroke="${WEFT[1].color}" stroke-width="2.4"/><path d="M66,64 H130" stroke="${WEFT[2].color}" stroke-width="2.4" stroke-dasharray="${WEFT[2].dash}"/>`;
    b += `<path d="M66,100 v6 H130 v-6" fill="none" stroke="${COL.dim}"/>` + txt(98, 118, 'middle zone: weft 2 too', { size: 8.5, anchor: 'middle' });
    b += txt(14, 50, 'needle 1 · weft 1', { size: 8.5 }) + txt(134, 74, 'needle 2', { size: 8.5 });
  }
  return b;
}
function mountVariants(root) {
  const el = $(root, '[data-nw="variants"]'); if (!el) return;
  for (const svg of $$(el, 'svg[data-var]')) { svg.setAttribute('viewBox', '0 0 200 124'); svg.innerHTML = variantSvg(svg.dataset.var); }
}

// ------------------------------------------------------------------------------------------------
// §6b · ANIMATION 2 — double weft, two levels: front view, side slice, top view. Only mode 1 (two
// separate tapes) and mode 2 (the bound double layer, reconstructed from a vendor cross-section: one
// ordinary shed per cycle, both blades of the forked needle in it laying one doubled pick, face and
// back sheds in turn, the six-end repeat of the DW2 block in narrow-webbing-band.js) are drawn.
// Modes 3–5 are not drawn yet; each shows a TODO rather than a guess.
// ------------------------------------------------------------------------------------------------
export const DW_MODES = {
  1: { name: 'Two separate tapes', drawn: true, readout: 'weft needles active <b>2</b> &middot; sheds per cycle <b>2</b> &middot; picks per cycle <b>4</b> &middot; layers <b>2, separate</b> &middot; edges knitted <b>2</b>', note: 'Upper ends only ever weave with the upper weft, lower ends with the lower weft: two tapes come off one space, and the output doubles. Müller pitches the 2x for simple, light narrow fabrics with a low warp density (Müller NF…2x).' },
  2: { name: 'Bound double layer', drawn: true, readout: 'weft needle <b>1, forked: two blades in one shed</b> &middot; picks per cycle <b>1 doubled pick (both blades&rsquo; yarns)</b> &middot; shed <b>two levels: a face shed, then a back shed</b> &middot; layers <b>2, bound into one band</b> &middot; edges knitted <b>1</b>', note: 'Each cycle opens one ordinary shed, and both blades of the forked needle go into it together, with no warp end between them: the upper blade&rsquo;s yarn (plum) and the lower blade&rsquo;s (indigo) lie side by side as one doubled pick. The sheds take turns, a face shed then a back shed, so both yarns go into both layers. Six ends make the repeat: two face ends weave the face picks and lie over the back picks; two back ends lie under the back picks and rise to the face over every other face pick; two binding ends go over two picks and under two, right through both layers. One latch needle knits both yarn tips together into a doubled loop. Two planes of doubled picks pack in more weft: a crisper surface, somewhat less stretch (section 07).' },
  3: { name: 'Tube', drawn: false },
  4: { name: 'Slotted / cargo', drawn: false },
  5: { name: 'Two wefts, two zones', drawn: false },
};
const todo = (w, h, n) => `<g class="nw-todo" data-todo="${n}"><rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="6" fill="none" stroke="${COL.lineStrong}" stroke-dasharray="6 5"/>`
  + txt(w / 2, h / 2 - 12, `TODO &middot; mode ${n} not drawn yet`, { anchor: 'middle', size: 11, fill: COL.ink })
  + txt(w / 2, h / 2 + 8, 'see section 6a for what this mode is', { anchor: 'middle', size: 9.5 }) + '</g>';
function mountDouble(root) {
  const el = $(root, '[data-nw="double"]'); if (!el) return;
  const front = $(el, 'svg.nw-front'), slice = $(el, 'svg.nw-slice'), top = $(el, 'svg.nw-top');
  const out = $(el, '[data-nw-double-out]'), scrub = $(el, '[data-nw-scrub]'), modeBtns = $$(el, '[data-nw-mode]');
  const L = lay();
  const FV = [0, 0, L.xLast + 60, 140], SV = [0, 0, 470, 200], TV = [0, 0, L.W + 30, L.bottom + 10];
  front.setAttribute('viewBox', FV.join(' ')); slice.setAttribute('viewBox', SV.join(' ')); top.setAttribute('viewBox', TV.join(' '));
  const H = 32;
  let mode = 1, markStage = () => {};
  const legend = $(el, '[data-nw-legend]');
  legend.innerHTML = [[WEFT[1], 'weft 1 &middot; the upper blade&rsquo;s yarn: the upper tape (mode 1), both layers (mode 2) &middot; plum, solid, filled dots'], [WEFT[2], 'weft 2 &middot; the lower blade&rsquo;s yarn: the lower tape (mode 1), both layers (mode 2) &middot; indigo, dashed, hollow dots']]
    .map(([w, s]) => `<li>${legendSwatch(w)}${legendSwatch(w, 'dot')}${s}</li>`).join('')
    + `<li><svg viewBox="0 0 34 10" aria-hidden="true"><circle cx="9" cy="5" r="3.4" fill="none" stroke="${WARP}"/><rect x="20" y="1.6" width="6.8" height="6.8" fill="none" stroke="${WARP}"/></svg>front view: upper-tape end ○, lower-tape end □ (mode 1); face end ○, back end □ (mode 2)</li>`
    + `<li><svg viewBox="0 0 34 10" aria-hidden="true"><path d="M17,0.6 l4.4,4.4 l-4.4,4.4 l-4.4,-4.4Z" fill="none" stroke="${WARP}" stroke-dasharray="2 1.2"/></svg>mode 2: binding end ◇, right through both layers</li>`
    + `<li><svg viewBox="0 0 34 10" aria-hidden="true"><path d="M1,3 H33" stroke="${WARP}" stroke-width="1.5"/><path d="M1,7 H33" stroke="${WARP}" stroke-width="1.4" stroke-dasharray="5 2.5"/></svg>mode 2 side slice: face ends solid, back ends dashed, binding ends dotted (all petrol)</li>`;
  const view3d = $(el, '.nw3d__view'), todo3d = $(el, '[data-nw3d-todo]');
  const render = t => {
    const st = cycleState(t * CYCLES * 0.9999, L, {});
    const m = DW_MODES[mode];
    markStage(st.stage.n);
    // the 3D loom draws the same state (modes 1 and 2); modes 3-5 are not drawn there either
    if (view3d) { view3d.hidden = !m.drawn; if (todo3d) todo3d.hidden = m.drawn; }
    if (m.drawn) registry.doubleDraw?.(st, mode === 1 ? 'dw1' : 'dw2');
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
    if (!m.drawn) {
      front.innerHTML = todo(FV[2], FV[3], mode); slice.innerHTML = todo(SV[2], SV[3], mode); top.innerHTML = todo(TV[2], 260, mode);
      out.innerHTML = `<b>Mode ${mode}, ${m.name}: TODO.</b> Not drawn yet; section 6a describes it in words.`;
      registry.doubleState = { mode, drawn: false, stage: st.stage.n, th: st.th };
      return;
    }
    if (mode === 2) {
      front.innerHTML = boundFront(st, L, { Z0: 70, H });
      // the slice scrolls one pick per cycle: the newest pick laid is at the right, in this cycle's shed once beaten
      const newest = st.n - 1 + (st.beaten ? 1 : 0);
      const r = boundSlice({ mode: 'dw', d: 34, X0: 30, X1: 455, z0: 100, gap: 12, k0: newest - 11 });
      slice.innerHTML = r.svg + txt(30, 18, 'face picks (face sheds)', { size: 9 }) + txt(30, 194, 'back picks (back sheds) &middot; each pick doubled: plum upper blade, indigo lower', { size: 9 });
      // from above: the ends cross the picks as the six-end repeat says; each pick is the two blades' yarns side by side
      const st2 = { ...st, up: (i, g) => dw2Over(dw2EndAt(i), g) };
      top.innerHTML = topView(st2, L, { labels: false, frames: false, reed: false, dim: true, dx: 5, dy: 4, weftStyle: () => 2 }) + topView(st2, L, { labels: false, frames: true, weftStyle: () => 1 })
        + txt(L.x0 - 20, 22, 'back &uarr;', { size: 9 }) + txt(L.x0 - 20, L.bottom - 6, 'take-off &darr;', { size: 9 });
      const shed = DW2_PICK(st.g) === 'F' ? 'a face shed' : 'a back shed';
      out.innerHTML = `cycle <b>${st.n + 1}</b> &middot; crank angle <b>${deg(st.th)}</b> &middot; ${st.stage.n} ${st.stage.name} &middot; both blades in one shed: <b>${shed}</b>, one doubled pick<br>Mode 2, bound double layer: ${m.readout}<br><span class="km-dim">${m.note} From above you see one band; the back picks lie under the face ends.</span>`;
      registry.doubleState = { mode, drawn: true, stage: st.stage.n, th: st.th, face: r.faceN, back: r.backN, binds: r.binds, shed: DW2_PICK(st.g) };
      return;
    }
    front.innerHTML = frontView(st, L, { levels: 2, Z0: 70, H });
    slice.innerHTML = sliceView(st, L, { OX: 0, Z0: 92, H, A: 5.5, layers: [{ zc: -H / 2, hh: H / 2, weftOf: () => 1 }, { zc: H / 2, hh: H / 2, weftOf: () => 2 }], endLabel: `one heald: upper end and lower end ${L.i0 + 1} (solid)` });
    top.innerHTML = topView(st, L, { labels: false, frames: false, reed: false, dim: true, dx: 12, dy: 7, weftStyle: () => 2 }) + topView(st, L, { labels: false, frames: true, weftStyle: () => 1 })
      + txt(L.x0 - 20, 22, 'back &uarr;', { size: 9 }) + txt(L.x0 - 20, L.bottom - 6, 'take-off &darr;', { size: 9 });
    out.innerHTML = `cycle <b>${st.n + 1}</b> &middot; crank angle <b>${deg(st.th)}</b> &middot; ${st.stage.n} ${st.stage.name}<br>Mode 1, two separate tapes: ${m.readout}<br><span class="km-dim">${m.note}</span>`;
    registry.doubleState = { mode, drawn: true, stage: st.stage.n, th: st.th, picks: 2 * st.picks };
  };
  const p = makePlayer('double', el, { duration: CYCLES * 5.5, render, still: (0 + 100 / 360) / CYCLES });
  markStage = stageBar($(el, '[data-nw-steps]'), s => { const n = Math.floor(p.t * CYCLES * 0.9999); p.pause(); p.userPaused = true; p.seek((n + (s.a + Math.min(25, (s.b - s.a) * 0.6)) / 360) / CYCLES); });
  bindPlay($(el, '[data-nw-play]'), p);
  scrub.addEventListener('input', () => { p.pause(); p.userPaused = true; p.seek(+scrub.value / 1000); });
  modeBtns.forEach(b => b.addEventListener('click', () => { mode = +b.dataset.nwMode; setPressed(modeBtns, x => +x.dataset.nwMode === mode); p.redraw(); }));
  p.redraw();
}

// ------------------------------------------------------------------------------------------------
// §7 · ANIMATION 3 — the tension balance (illustrative). Crimp interchange: pulling one yarn set
// tighter straightens it and bends the other more; the weft's crimp is taken out of the width.
// ------------------------------------------------------------------------------------------------
export function crimpShare(warpT, weftT) { return clamp(0.5 + 0.38 * (weftT - warpT), 0.08, 0.92); }   // warp's share of the bending
function mountTension(root) {
  const el = $(root, '[data-nw="tension"]'); if (!el) return;
  const wIn = $(el, '[data-nw-warp]'), fIn = $(el, '[data-nw-weft]'), bIn = $(el, '[data-nw-balance]'), bWrap = $(el, '[data-nw-balance-wrap]');
  const slice = $(el, 'svg.nw-slice'), top = $(el, 'svg.nw-top'), out = $(el, '[data-nw-tension-out]'), modeBtns = $$(el, '[data-nw-tmode]');
  const xsWrap = $(el, '[data-nw-xsec-wrap]'), xs = $(el, 'svg.nw-xsec__svg');
  let mode = 'single';
  const L0 = lay({ N: 10, P: 22, x0: 40, F: 30, Q: 24, bottom: 220, i0: 3 });
  const draw = () => {
    const wt = +wIn.value / 100, ft = +fIn.value / 100, bal = +bIn.value / 100;
    const layersT = mode === 'single' ? [ft] : [clamp(ft + 0.45 * bal), clamp(ft - 0.45 * bal)];
    const res = layersT.map(f => { const r = crimpShare(wt, f); return { r, warp: 2 * r, weft: 2 * (1 - r) * 4.2, width: 1 - 0.14 * (1 - r) }; });
    // side slice: one or two rows
    let sb = '';
    res.forEach((c, k) => {
      const L = { ...L0 }, st = cycleState(0.02, L, { pre: 9 });
      const z = mode === 'single' ? 62 : 38 + k * 56;
      sb += sliceView(st, L, { OX: 0, Z0: z, H: 22, A: 5.5, fabricOnly: true, labels: false, crimp: c, weftOf: () => (k ? 2 : 1), layers: [{ zc: 0, hh: 22, weftOf: () => (k ? 2 : 1) }] });
      if (mode === 'double') sb += txt(L.F + 2, z - 16, k ? 'lower tape' : 'upper tape', { size: 9 });
    });
    slice.setAttribute('viewBox', `${L0.F - 14} 10 ${L0.bottom - L0.F + 14} ${mode === 'single' ? 100 : 128}`);
    slice.innerHTML = sb;
    // from above: the tape at its width (pitch scaled); in double mode, the lower tape's edges behind
    let tb = '';
    const widths = res.map(c => c.width);
    if (mode === 'double') {
      const Ll = { ...L0, P: L0.P * widths[1] }; const Lx = lay(Ll);
      tb += topView(cycleState(0.02, Lx, { pre: 9 }), Lx, { labels: false, needles: false, reed: false, frames: false, dim: true, dx: 10, dy: 6, weftStyle: () => 2 });
    }
    const Lu = lay({ ...L0, P: L0.P * widths[0] }), stU = cycleState(0.02, Lu, { pre: 9 });
    tb += topView(stU, Lu, { labels: false, needles: false, reed: false, frames: false, weftStyle: () => 1 });
    // typical practice, drawn to show the direction only: a slack weft leaves loops standing out at
    // the knitted edge; a tight one pulls the edges in (the width above already narrows)
    const loose = clamp((0.3 - ft) / 0.3), tight = clamp((ft - 0.7) / 0.3);
    if (loose > 0) {
      const a = 4 + 12 * loose;
      for (const p of stU.pairs) tb += `<path data-loop d="M${Lu.xL},${f1(p.y)} C${f1(Lu.xL + a)},${f1(p.y - a * 0.6)} ${f1(Lu.xL + a)},${f1(p.y + Lu.s + a * 0.6)} ${Lu.xL},${f1(p.y + Lu.s)}" fill="none" stroke="${COL.plum}" stroke-width="1.8"/>`;
      tb += txt(Lu.xL + 36, L0.F - 2, 'loopy edge', { size: 9, anchor: 'end' });
    } else if (tight > 0) tb += txt(Lu.xL + 36, L0.F - 2, 'edges pulled in', { size: 9, anchor: 'end' });
    const fullW = L0.P * (L0.N - 1);
    tb += `<path d="M${L0.x0},${L0.bottom + 8} v6 H${L0.x0 + fullW} v-6" fill="none" stroke="${COL.dim}"/>` + txt(L0.x0 + fullW / 2, L0.bottom + 26, 'reed width', { size: 9, anchor: 'middle' });
    top.setAttribute('viewBox', `${L0.x0 - 30} ${L0.F - 10} ${L0.xL - L0.x0 + 70} ${L0.bottom - L0.F + 46}`);
    top.innerHTML = tb;
    const pc = v => Math.round(v * 100);
    out.innerHTML = mode === 'single'
      ? `Warp carries <b>${pc(res[0].r)}%</b> of the bending, weft <b>${pc(1 - res[0].r)}%</b>. The tape comes out at <b>${pc(res[0].width)}%</b> of the reed width.`
      : `Upper tape: weft bends <b>${pc(1 - res[0].r)}%</b>, width <b>${pc(res[0].width)}%</b> of the reed &middot; lower tape: weft bends <b>${pc(1 - res[1].r)}%</b>, width <b>${pc(res[1].width)}%</b>.${Math.abs(res[0].width - res[1].width) > 0.005 ? ' A mismatch in weft tension makes one tape narrower than the other.' : ''}`;
    if (mode === 'single') {
      if (ft < 0.3) out.innerHTML += ' A weft this slack leaves loopy edges (typical).';
      else if (ft > 0.7) out.innerHTML += ' A weft this tight pulls the edges in (typical).';
    } else if (Math.abs(bal) > 0.05) out.innerHTML += ` Joined, the fabric cups toward the ${bal > 0 ? 'upper' : 'lower'} (tighter) layer; a tube goes oval (typical).`;
    // cross-section of the two layers once joined: flat webbing cups toward the tighter layer, a tube
    // goes oval. Drawn to show the direction, not the amount.
    {
      const W1 = WEFT[1], W2 = WEFT[2], cy = 52 + 26 * bal, e = 5;
      const arc = (dy, w) => `<path d="M24,${52 + dy} Q86,${f1(cy + dy)} 148,${52 + dy}" fill="none" stroke="${w.color}" stroke-width="2.4"${dashAttr(w.dash)}/>`;
      let xb = arc(-e, W1) + arc(e, W2);
      xb += `<path d="M24,${52 - e} V${52 + e} M148,${52 - e} V${52 + e}" stroke="${COL.ink2}" stroke-width="1.4"/>`;
      const rx = 34 * (1 + 0.32 * Math.abs(bal)), ry = 34 * (1 - 0.32 * Math.abs(bal));
      xb += `<path d="M${f1(232 - rx)},52 A${f1(rx)},${f1(ry)} 0 0 1 ${f1(232 + rx)},52" fill="none" stroke="${W1.color}" stroke-width="2.4"/>`;
      xb += `<path d="M${f1(232 + rx)},52 A${f1(rx)},${f1(ry)} 0 0 1 ${f1(232 - rx)},52" fill="none" stroke="${W2.color}" stroke-width="2.4"${dashAttr(W2.dash)}/>`;
      xb += txt(86, 104, 'flat, joined at the edges', { size: 9, anchor: 'middle' }) + txt(232, 104, 'tube', { size: 9, anchor: 'middle' });
      xb += txt(145, 12, 'upper: weft 1 (solid) \u00b7 lower: weft 2 (dashed)', { size: 9, anchor: 'middle' });
      xs.setAttribute('viewBox', '0 0 290 112');
      xs.innerHTML = xb;
    }
    registry.tension = { mode, res, bal, ft };
  };
  [wIn, fIn, bIn].forEach(x => x.addEventListener('input', draw));
  modeBtns.forEach(b => b.addEventListener('click', () => { mode = b.dataset.nwTmode; bWrap.hidden = mode === 'single'; xsWrap.hidden = mode === 'single'; setPressed(modeBtns, x => x.dataset.nwTmode === mode); draw(); }));
  draw();
}

// ------------------------------------------------------------------------------------------------
// §8 · DIAGRAM D — shuttle loom against needle loom, the weft path from above
// ------------------------------------------------------------------------------------------------
function vsDraw(t) {
  const PASSES = 8, u = t * PASSES, n = Math.floor(u), f = u - n;
  const N = 8, P = 18, w = (N - 1) * P, top = 40, pitch = 8;
  let b = '';
  const panel = (ox, kind) => {
    let s = '', warps = '', patches = '';
    const X = i => ox + 40 + i * P, fell = top + 36;
    for (let i = 0; i < N; i++) warps += `<rect x="${X(i) - 3}" y="${top}" width="6" height="200" fill="${COL.bg}" stroke="${WARP}" stroke-width="0.9"/>`;
    const picksDone = kind === 'shuttle' ? n : 2 * n;
    const ys = k => fell + 12 + (picksDone - 1 - k) * pitch;
    let wefts = '';
    for (let k = 0; k < picksDone && ys(k) < 236; k++) {
      const y = ys(k);
      wefts += `<path d="M${X(0) - 8},${f1(y)} H${X(N - 1) + 8}" stroke="${COL.plum}" stroke-width="2.4"/>`;
      if (kind === 'shuttle') {
        const right = k % 2 === 0;
        if (k + 1 < picksDone && ys(k + 1) > top) wefts += `<path d="M${right ? X(N - 1) + 8 : X(0) - 8},${f1(y)} q${right ? 7 : -7},${-pitch / 2} 0,${-pitch}" fill="none" stroke="${COL.plum}" stroke-width="2.4"/>`;
      } else {
        if (k % 2 === 1 && k + 1 < picksDone) wefts += `<path d="M${X(0) - 8},${f1(y)} q-7,${-pitch / 2} 0,${-pitch}" fill="none" stroke="${COL.plum}" stroke-width="2.4"/>`;
        if (k % 2 === 0) wefts += `<ellipse cx="${X(N - 1) + 16}" cy="${f1(y + 6)}" rx="5" ry="9" fill="none" stroke="${COL.plum}" stroke-width="2"/>`;
      }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < picksDone && ys(k) < 236; k++) { const pk = kind === 'shuttle' ? k : Math.floor(k / 2); if ((i + pk) % 2) patches += `<path d="M${X(i) - 5},${f1(ys(k))} h10" stroke="${COL.plum}" stroke-width="2.4"/>`; }
    s = `<g>${wefts}${warps}${patches}</g>`;
    // the carrier in flight
    if (kind === 'shuttle') {
      const dir = n % 2 === 0 ? 1 : -1, x = dir > 0 ? lerp(X(0) - 30, X(N - 1) + 30, ease(f)) : lerp(X(N - 1) + 30, X(0) - 30, ease(f));
      s += `<path d="M${f1(x - 16)},${fell - 10} Q${f1(x)},${fell - 18} ${f1(x + 16)},${fell - 10} Q${f1(x)},${fell - 2} ${f1(x - 16)},${fell - 10} Z" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.2"/>`;
      s += `<path d="M${dir > 0 ? X(0) - 8 : X(N - 1) + 8},${fell} L${f1(x)},${fell - 10}" stroke="${COL.plum}" stroke-width="1.6"/>`;
      s += txt(ox + 40 + w / 2, 22, 'SHUTTLE LOOM &middot; 1 pick a pass', { size: 9.5, anchor: 'middle', fill: COL.ink, ls: '0.06em' });
    } else {
      const k2 = f < 0.5 ? ease(f * 2) : 1 - ease((f - 0.5) * 2), x = lerp(ox + 6, X(N - 1) + 22, k2);
      s += `<path d="M${ox},${fell - 12} H${f1(x)}" stroke="${COL.ink2}" stroke-width="3.2" stroke-linecap="round"/>`;
      if (x > X(0)) s += `<path d="M${X(0) - 8},${fell - 7} H${f1(x)} M${X(0) - 8},${fell - 13} H${f1(x)}" stroke="${COL.plum}" stroke-width="2"/>`;
      s += txt(ox + 40 + w / 2, 22, 'NEEDLE LOOM &middot; 2 picks a pass', { size: 9.5, anchor: 'middle', fill: COL.ink, ls: '0.06em' });
    }
    return s;
  };
  b += panel(0, 'shuttle') + panel(240, 'needle');
  return { svg: b, passes: n };
}
function mountVs(root) {
  const el = $(root, '[data-nw="vs"]'); if (!el) return;
  const svg = $(el, 'svg'), out = $(el, '[data-nw-vs-out]');
  svg.setAttribute('viewBox', '0 0 480 250');
  const p = makePlayer('vs', el, { duration: 16, render: t => { const r = vsDraw(t); svg.innerHTML = r.svg; out.innerHTML = `passes: <b>${r.passes}</b> &middot; shuttle loom picks: <b>${r.passes}</b> &middot; needle loom picks: <b>${2 * r.passes}</b>`; }, still: 0.55 });
  bindPlay($(el, '[data-nw-play]'), p);
}

// ------------------------------------------------------------------------------------------------
// §9 · example icons
// ------------------------------------------------------------------------------------------------
const Lp = (d, o = {}) => `<path d="${d}" fill="none" stroke="${o.c || COL.ink2}" stroke-width="${o.w || 1.6}" stroke-linejoin="round" stroke-linecap="round"${dashAttr(o.dash)}/>`;
const ICONS = {
  belt: Lp('M10,40 L190,40 L190,70 L10,70 Z') + Lp('M10,48 H190 M10,62 H190', { c: COL.dim, w: 1 }) + Lp('M60,40 v30 M60,40 h-6 v30 h6', { w: 1.2 }) + Lp('M150,30 h24 v50 h-24 z'),
  cargo: Lp('M10,40 H190 V72 H10 Z') + [30, 70, 110, 150].map(x => Lp(`M${x},50 h24 v12 h-24 z`)).join(''),
  tube: Lp('M20,40 H170 M20,72 H170') + Lp('M170,40 C186,40 186,72 170,72 C160,72 160,40 170,40') + Lp('M20,40 C10,40 10,72 20,72', { dash: '3 3' }),
  waist: Lp('M10,46 Q30,38 50,46 T90,46 T130,46 T170,46 T190,46 M10,70 Q30,62 50,70 T90,70 T130,70 T170,70 T190,70') + Lp('M10,46 V70 M190,46 V70'),
  curtain: Lp('M10,36 H190 V74 H10 Z') + Lp('M10,46 H190 M10,64 H190', { c: COL.dim, w: 1 }) + [40, 80, 120, 160].map(x => Lp(`M${x},50 v10`, { w: 1.2 })).join(''),
  picot: Lp('M10,44 H190 V66 H10 Z') + Array.from({ length: 13 }, (_, i) => Lp(`M${16 + i * 14},66 a5,5 0 1 0 8,0`, { w: 1.2 })).join(''),
};
function mountExamples(root) {
  for (const a of $$(root, '[data-nw="examples"] [data-ex]')) { const svg = $(a, 'svg'); if (!svg || !ICONS[a.dataset.ex]) continue; svg.setAttribute('viewBox', '0 0 200 110'); svg.innerHTML = ICONS[a.dataset.ex]; }
}

// ------------------------------------------------------------------------------------------------
// §10 · the calculator: width across the machine, and metres per hour per space
// ------------------------------------------------------------------------------------------------
export const tapeRate = (rpm, ppcm, levels = 1) => { const perTape = rpm * 60 * 2 / (ppcm * 100); return { perTape, perSpace: perTape * levels }; };
function mountCalc(root) {
  const el = $(root, '[data-nw="calc"]'); if (!el) return;
  const sp = $(el, '[data-nw-spaces]'), rw = $(el, '[data-nw-reed]'), pc = $(el, '[data-nw-ppcm]'), rpm = $(el, '[data-nw-rpm]');
  const lvBtns = $$(el, '[data-nw-levels]'), svg = $(el, 'svg'), out = $(el, '[data-nw-calc-out]');
  let levels = 1;
  const draw = () => {
    const S = +sp.value, R = +rw.value, D = +pc.value, V = clamp(+rpm.value || 0, 0, 5000);
    $(el, '[data-nw-out-spaces]').textContent = S; $(el, '[data-nw-out-reed]').textContent = `${R} mm`; $(el, '[data-nw-out-ppcm]').textContent = `${D} picks/cm`;
    const r = tapeRate(V, D, levels), total = S * R;
    const scale = 620 / Math.max(total + (S - 1) * 12, 200);
    let b = '', x = 10;
    for (let k = 0; k < S; k++) {
      const w = R * scale;
      b += `<rect x="${f1(x)}" y="10" width="${f1(w)}" height="22" fill="${COL.raised}" stroke="${COL.petrol}"/>`;
      if (levels === 2) b += `<rect x="${f1(x + 3)}" y="35" width="${f1(w)}" height="8" fill="none" stroke="${WEFT[2].color}" stroke-dasharray="4 2"/>`;
      x += w + 12 * scale;
    }
    b += txt(10, 62, `${S} space${S > 1 ? 's' : ''} &times; ${R} mm = ${total} mm of reed${levels === 2 ? ' · two tapes per space, one above the other (the lower one dashed)' : ''}`, { size: 10, fill: COL.ink });
    svg.setAttribute('viewBox', '0 0 640 70'); svg.innerHTML = b;
    const m = v => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
    out.innerHTML = `Per tape: ${V} &times; 60 &times; 2 &divide; (${D} &times; 100) = <b>${m(r.perTape)} m/h</b> &middot; per space: <b>${m(r.perSpace)} m/h</b>${levels === 2 ? ' (two tapes)' : ''} &middot; whole machine: <b>${m(r.perSpace * S)} m/h</b> of tape.`;
    registry.calc = { S, R, D, V, levels, ...r, total };
  };
  [sp, rw, pc, rpm].forEach(i => i.addEventListener('input', draw));
  lvBtns.forEach(b => b.addEventListener('click', () => { levels = +b.dataset.nwLevels; setPressed(lvBtns, x => +x.dataset.nwLevels === levels); draw(); }));
  draw();
}

// ------------------------------------------------------------------------------------------------
// the 3D views load only when the browser has WebGL; without it the 2D drawings are the figures
const hasWebGL = () => { try { const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return false; gl.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch (e) { return false; } };
function mount3D(root) {
  if (!hasWebGL()) { registry.has3d = false; return; }
  registry.ready3d = import('./narrow-webbing-3d.js').then(m => {
    const cyc = $(root, '[data-nw="cycle"]'), pl = $(root, '[data-nw="planes"]'), dbl = $(root, '[data-nw="double"]');
    if (cyc) m.mountLoom3D(cyc, lay(), registry);
    if (dbl) m.mountLoom3D(dbl, lay(), registry, { key: 'double' });
    if (pl) m.mountBand3D(pl, registry);
    registry.has3d = true;
    registry.cycle?.redraw(); registry.planes?.redraw(); registry.double?.redraw();
  }).catch(e => { registry.has3d = false; registry.err3d = String(e); });
}
export function mountNarrowWebbing(root = document) {
  mountAnatomy(root);
  mountMachine(root);
  mountCycle(root);
  mountKey(root);
  mountEdges(root);
  mountMinis(root);
  mountVariants(root);
  mountDouble(root);
  mountBand(root);
  mountTension(root);
  mountVs(root);
  mountExamples(root);
  mountCalc(root);
  // slow it down, zoom in, name it: speed and step on every animation, zoom on every drawing, a name
  // for whatever yarn or part is under the pointer
  mountPlayback(root, { machine: '[data-nw="machine"]', cycle: '[data-nw="cycle"]', double: '[data-nw="double"]', vs: '[data-nw="vs"]', planes: '[data-nw="planes"]', relief: '[data-nw="relief"]' });
  const FIGS = '.km-fig[data-nw], [data-nw="systems"], [data-nw="variants"]';
  mountZoom(root, FIGS);
  mountNames(root, FIGS);
  mountGlossary(root, '.nw-defs dt,.nw-ask,.nw-modes,.km-legend,.nw3d,.nw-zoombar,.nw-speed');
  mount3D(root);
  return registry;
}
export const _test = { cycleState, lay, tapeRate, crimpShare, DW_MODES, stageOf };
