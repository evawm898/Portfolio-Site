// narrow-webbing-engine.js — the one weaving model of Field Notes No. 11, "Pick by Pick"
// (/narrow-webbing.html). Every drawing on the page that shows warp, weft, shed, reed, weft needle
// or latch needle is drawn from cycleState() by topView(), sliceView() or frontView() below, so the
// top view and the side slice of one scrubber are two pictures of one state, never two animations.
//
// THE MODEL. A tape of N warp ends. One weaving cycle is one turn of the main shaft, 0–360°:
//   1 shed opens 0–45 · 2 weft needle enters 45–120 · 3 latch needle catches 120–160 ·
//   4 weft needle withdraws 160–200 · 5 knit 200–230 · 6 beat-up 230–280 · 7 shed change 280–360.
// (Simplified timing: real looms overlap these.) The knit comes BEFORE the beat-up, and that is not a
// choice: the latch needle lies along the far edge with its hook toward the reed and its holder toward
// the cloth (as on the machine), so it knits by drawing BACK, toward the cloth, pulling the new loop
// through the last one. A loop drawn back through the last one ends up with its head on the cloth side
// of it; only the beat-up, carrying the new pick past both, turns it round so every finished loop's head
// points back toward the needle, round the next loop's legs (the chain law below).
// One insertion lays a HAIRPIN: leg 1 going in, leg 2 coming back, in the same shed. In the fabric
// leg 2 (laid nearer the reed) lies nearer the fell. At the insertion edge leg 2 of one hairpin
// turns round the edge end into leg 1 of the next; at the far edge each hairpin's tip is a loop the
// latch needle pulls through the previous tip: a chain.
//
// COORDINATES. Top view: x across the tape, y along it; the back of the machine (heald frames,
// reed) is up, the take-off is down. The side slice is cut along one warp end; its x IS the top
// view's y (same scale), its vertical is up/down out of the cloth (screen up = face). The front view
// looks down the warp at the reed: x across, vertical = up/down.
//
// COLOUR (Eva, Dec 8; DESIGN.md rule 6). Warp: petrol outline, ground fill. Weft 1: plum, solid,
// filled dots. Weft 2: indigo, DASHED, hollow dots. Binder / catch thread: mint, dotted. Interface
// marks (the cut-end marker, a highlight) are ink, so a highlight never reads as warp. Petrol and plum
// are the closest pair for colour blindness: warp and weft also differ by shape (an outlined band
// against a line, a dot) and by direction. Weft 1 and weft 2 are always told apart by dash,
// dot shape and a label as well as colour.
import { COL, NEEDLE, needleMarkup, f1, clamp, lerp, ease, seg, txt, dashAttr } from './knitting-machines.js';

export const WARP = COL.petrol, HI = COL.ink;
export const WEFT = {
  1: { id: 1, color: COL.plum, dash: '', name: 'weft 1 (plum, solid)', short: 'weft 1' },
  2: { id: 2, color: COL.indigo, dash: '5 3', name: 'weft 2 (indigo, dashed)', short: 'weft 2' },
  b: { id: 'b', color: COL.mint, dash: '1.5 2.6', name: 'binder (mint, dotted)', short: 'binder' },
};

// the hero layout (Animation 1); other drawings pass their own copy through lay()
export const LAYOUT = { N: 12, P: 22, x0: 70, F: 232, Q: 28, s: 7, Ys: 184, reedBack: 140, yH: [56, 72], bottom: 440, i0: 4 };
export const lay = (o = {}) => {
  const L = { ...LAYOUT, ...o };
  L.xLast = L.x0 + (L.N - 1) * L.P;
  L.xl = L.x0 - 10;               // where a leg leaves the insertion-side edge
  L.xR = L.xLast + 10;            // where a leg leaves the far edge
  L.xL = L.xLast + 30;            // the latch needle (and the chain) on the far side
  L.xOut = L.x0 - 34;             // the weft needle tip at rest, outside the shed
  L.xIn = L.xL + 8;               // the weft needle tip at full insertion, over the latch needle
  L.G = [10, L.Ys - 22];          // the weft guide: weft arrives here from the feed
  L.W = L.xL + 34;                // top-view width
  L.D = o.D ?? Math.round(1.5 * L.Q);   // a chain loop's length, from its picks to its head (more than one pick spacing)
  return L;
};

export const STAGES = [
  { n: 1, name: 'Shed opens', a: 0, b: 45 },
  { n: 2, name: 'Weft needle enters', a: 45, b: 120 },
  { n: 3, name: 'Latch needle catches', a: 120, b: 160 },
  { n: 4, name: 'Weft needle withdraws', a: 160, b: 200 },
  { n: 5, name: 'Knit', a: 200, b: 230 },
  { n: 6, name: 'Beat-up', a: 230, b: 280 },
  { n: 7, name: 'Shed change', a: 280, b: 360 },
];
export const stageOf = th => STAGES.find(s => th < s.b) || STAGES[6];

// weaves, per INSERTION (both legs of one hairpin share one shed): is end i up for insertion g?
export const WEAVES = {
  plain: { name: 'plain', frames: 2, up: (i, g) => ((i + g) % 2 + 2) % 2 === 0 },
  twill: { name: '2/2 twill', frames: 4, up: (i, g) => (((i + g) % 4) + 4) % 4 < 2 },
  satin: { name: '5-end satin', frames: 5, up: (i, g) => (((i * 2 + g) % 5) + 5) % 5 === 0 },
  basket: { name: '2/2 basket', frames: 2, up: (i, g) => ((Math.floor(i / 2) + Math.floor(g / 1)) % 2 + 2) % 2 === 0 },
};

// --------------------------------------------------------------------------------------------
// cycleState(T, opts): T in cycles (T = 2.5 is halfway through the third cycle).
//   opts.latch false: the latch needle never catches (the loop comes back out with the needle)
//   opts.pre: pairs already woven before the run; opts.weave: a WEAVES key
//   opts.weftOf(g): which weft (1 | 2) insertion g carries
// --------------------------------------------------------------------------------------------
export function cycleState(T, L, opts = {}) {
  const latch = opts.latch !== false, pre = opts.pre ?? 7, W = WEAVES[opts.weave || 'plain'];
  const n = Math.floor(T + 1e-9), th = (T - n) * 360;
  const o = th < 45 ? ease(th / 45) : th < 280 ? 1 : th < 330 ? 1 - ease(seg(th, 280, 330)) : 0;
  let xt = L.xOut;
  if (th >= 45 && th < 120) xt = lerp(L.xOut, L.xIn, ease(seg(th, 45, 120)));
  else if (th >= 120 && th < 160) xt = L.xIn;
  else if (th >= 160 && th < 230) xt = lerp(L.xIn, L.xOut, ease(seg(th, 160, 230)));
  // beat-up: the reed comes forward, meets the hairpin and pushes it to the fell
  const legs0 = L.Ys - L.s / 2;
  let reedY = L.reedBack, legs2 = legs0;
  if (th >= 230 && th < 262) { reedY = lerp(L.reedBack, L.F - 5, ease(seg(th, 230, 262))); legs2 = Math.max(legs0, reedY + 5); }
  else if (th >= 262) { reedY = th < 280 ? lerp(L.F - 5, L.reedBack, ease(seg(th, 262, 280))) : L.reedBack; legs2 = L.F; }
  const caught = latch && th >= 150;
  const hairpin = th >= 45 && (caught || xt > L.xl + 1);
  const beaten = latch ? th >= 262 : false;
  const shift = latch && th >= 230 ? L.Q * clamp((legs2 - legs0) / (L.F - legs0)) : 0;
  // the latch needle lies along the far edge: hook toward the reed, stem and holder toward the cloth (as on
  // the machine). At rest (Hk) it holds the newest loop in its hook, latch closed. While the weft needle
  // swings in it reaches forward, well past the weft's path; the loop it holds goes back over the latch,
  // opening it, onto the stem, and is held there (hold), just on the reed side of the new weft. It catches
  // by drawing back a little, so its hook takes the tip of the hairpin; it knits by drawing back to Hk: the
  // old loop, held, slides over the closed latch and off the hook, and the new loop is drawn through it.
  // The old loop's head now lies over the new loop's two legs, on the reed side of them, its own two legs
  // either side of them: the lock. The beat-up carries the new pick to the fell, and the old loop's head
  // with it, always a little on the reed side of the new legs. `held` is where the old loop's head is.
  // The catch is far enough forward (legsL) that the old loop, at hold, sits behind the open latch, not in
  // the hook: hook, latch, old loop, new legs, fell, in that order along the edge.
  // The reach is only as far as the catch needs, so the old loop never goes further back along the stem
  // than just behind the open latch: it stays on the needle, by the hook, the whole cycle (Eva, Dec 9).
  const legsL = legs0 - 28, Hk = L.F - Math.round(1.2 * L.Q), reach = legs0 - 30, hold = legs0 - 11.5;
  let hookY = Hk, latchOpen = 0, held = Hk;
  if (latch) {
    if (th >= 50 && th < 120) { const k = ease(seg(th, 50, 120)); hookY = lerp(Hk, reach, k); held = lerp(Hk, hold, k); latchOpen = clamp(seg(th, 50, 62)); }
    else if (th >= 120 && th < 200) { hookY = lerp(reach, legsL, ease(seg(th, 120, 150))); held = hold; latchOpen = 1; }
    else if (th >= 200 && th < 230) { const k = ease(seg(th, 200, 230)); hookY = lerp(legsL, Hk, k); held = hold; latchOpen = 1 - clamp(seg(th, 200, 207)); }
    else if (th >= 230) held = hold + (legs2 - legs0) * (L.F + L.Q - L.D - hold) / (L.F - legs0);
  }
  // the fabric: pairs already woven, newest first; age a sits a pairs below the fell
  const woven = pre + (latch ? n : 0);
  const pairs = [];
  for (let a = 0; a < woven; a++) {
    const g = (latch ? n - 1 : -1) - a;
    const y = L.F + a * L.Q + shift;
    if (y > L.bottom + L.Q) break;
    pairs.push({ g, y, a });
  }
  const tip = caught ? { x: L.xL, y: hookY } : { x: xt, y: L.Ys };
  return {
    T, n, th, o, xt, reedY, legs2, hairpin, caught, beaten, shift, hookY, latchOpen, latch, tip, pairs, held, Hk,
    g: n, up: W.up, weave: opts.weave || 'plain', weftOf: opts.weftOf || (() => 1), stage: stageOf(th),
    needleIn: xt > L.xl, insertions: n + (th >= 262 ? 1 : 0), picks: 2 * (latch ? n + (th >= 262 ? 1 : 0) : 0),
  };
}

// a smooth path through points (Catmull-Rom as cubic Béziers)
export function smooth(pts) {
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d;
}
const line = (d, w, o = {}) => `<path d="${d}" fill="none" stroke="${w.color}" stroke-width="${o.sw || 2.6}" stroke-linecap="${o.cap || 'round'}" stroke-linejoin="round"${dashAttr(o.dash ?? w.dash)}${o.op != null ? ` opacity="${o.op}"` : ''}${o.data ? ` ${o.data}` : ''}/>`;
// a weft cross-section dot: weft 1 a filled circle, weft 2 a hollow dashed circle, binder small dotted
export function dot(x, y, wid, o = {}) {
  const w = WEFT[wid], r = o.r || 3.4, data = ` data-weft="${wid}"${o.data ? ' ' + o.data : ''}`;
  if (wid === 1) return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${w.color}"${data}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
  return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${COL.bg}" stroke="${w.color}" stroke-width="1.6" stroke-dasharray="${wid === 2 ? '2.3 1.5' : '1 1.6'}"${data}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
}

// a chain link, drawn in two parts so the crossings come out right. Leg 1 (yB, the pick further from
// the fell) leaves the edge and turns up the NEAR side of the chain's column (xc, dir +1 to the right of
// the edge, -1 to the left); leg 2 (yA) comes back down the FAR side and runs back to the edge under
// the near leg. The head points back toward the latch needle (yHead < yA); while the hook still holds
// a new tip just past its far leg (yHead > yB) the link is a short tip. Narrow at the feet, wide at
// the head, so the next newer link's feet fit inside it. BODIES are drawn first, from the newest to
// the oldest, then every link's FEET: an older link's head lies over the newer link's two legs, and the
// newer link's feet lie over the older link's near leg. That is the lock: each loop is pulled through
// the one before (on the needle the old loop's head is over the stem; it slides off over the hook and
// comes to lie over the new loop's legs), and the one before closes round its two legs.
function linkParts(xEdge, xc, yA, yB, yHead, dir = 1) {
  const r = 3, wN = 4.5, wS = 11, near = xc - wN * dir, far = xc + wN * dir;
  const D = yA - yHead, up = D > 4;                       // the head toward the back (a finished loop)
  const sgn = up ? -1 : 1, w = up ? Math.min(wS, Math.max(wN, (D - r) / 1.6)) : wN;
  const yArc = yHead - sgn * w;                            // where the legs meet the head's arc
  const sweep = (up ? dir > 0 : dir < 0) ? 1 : 0;
  const feet = `M${f1(xEdge)},${f1(yB)} H${f1(near - r * dir)} Q${f1(near)},${f1(yB)} ${f1(near)},${f1(yB + sgn * r)} `
    + `M${f1(far)},${f1(yA + sgn * r)} Q${f1(far)},${f1(yA)} ${f1(far - r * dir)},${f1(yA)} H${f1(xEdge)}`;
  const body = `M${f1(near)},${f1(yB + sgn * r)} L${f1(xc - w * dir)},${f1(yArc)} A${f1(w)},${f1(w)} 0 0 ${sweep} ${f1(xc + w * dir)},${f1(yArc)} L${f1(far)},${f1(yA + sgn * r)}`;
  return { feet, body };
}
export const linkHead = (L, yTop) => yTop - L.D;
// a binder (catch) link: the binder's own chain; the weft tips just pass through it
function binderLink(L, yTop, yHead) {
  const xc = L.xL, m = (yTop + yHead) / 2;
  return `M${f1(xc)},${f1(yTop - 6)} C${f1(xc + 7)},${f1(yTop - 6)} ${f1(xc + 7)},${f1(m)} ${f1(xc + 5)},${f1(yHead)} Q${f1(xc)},${f1(yHead + 4)} ${f1(xc - 5)},${f1(yHead)} C${f1(xc - 7)},${f1(m)} ${f1(xc - 7)},${f1(yTop - 6)} ${f1(xc)},${f1(yTop - 6)}`;
}

// --------------------------------------------------------------------------------------------
// TOP VIEW. o: { frames, reed, labels, needles, edgeRight: 'self' | 'binder' | 'turn', edgeLeft:
// 'turn' | 'chain', shuttle (each leg is its own pick, the two legs in opposite sheds, as a shuttle
// lays them: drawn with edgeRight 'turn' it is a shuttle-loom tape, woven at both edges), hiEnd, hiPair (a global insertion index), dim (layer drawn behind), dx, dy, warpOnly,
// weftStyle(g) -> WEFT id, elastic: Set of end indices, sliceMark }
// --------------------------------------------------------------------------------------------
export function topView(st, L, o = {}) {
  const dx = o.dx || 0, dy = o.dy || 0, op = o.dim ? 0.55 : null;
  const X = i => L.x0 + i * L.P;
  const wid = g => (o.weftStyle ? o.weftStyle(g) : st.weftOf(g));
  const legSW = 2.3, s = L.s;
  let wefts = '', over = '', warps = '', extra = '', top = '';
  const hiG = o.hiPair, sw = g => (g === hiG ? 3.6 : legSW);
  const opOf = g => (hiG != null && g !== hiG ? 0.35 : op);
  const feetL = [];
  // a chain link drawn over a ground halo, so where it crosses another the one on top reads as on top
  const halo = (d, w, g, data = '') => line(d, { color: COL.bg }, { sw: sw(g) + 3, dash: '' }) + line(d, w, { sw: sw(g), op: opOf(g), data });
  const link = (xE, xc, p, yHead, w, data, dir = 1, k) => { const q = linkParts(xE, xc, p.y, p.y + s, yHead, dir); feetL.push(halo(q.feet, w, p.g, data)); push[k](halo(q.body, w, p.g, data)); };
  const oldest = [], newer = [];
  const push = { old: d => oldest.push(d), new: d => newer.push(d) };
  // the newest finished loop's head: on the hook, then back on the needle's stem, then round the new legs
  const headOf = (p, k) => (k === 0 && st.latch && st.held != null ? st.held : linkHead(L, p.y));
  // a weft segment that runs OVER a lowered end: ground first, so a dimmed weft is not doubled
  const overSeg = (x, y, w, g) => line(`M${f1(x - 5)},${f1(y)} H${f1(x + 5)}`, { color: COL.bg }, { sw: sw(g), dash: '', cap: 'butt' }) + line(`M${f1(x - 5)},${f1(y)} H${f1(x + 5)}`, w, { sw: sw(g), op: opOf(g), cap: 'butt' });
  // fabric picks
  for (const p of st.pairs) {
    const w = WEFT[wid(p.g)];
    for (const y of [p.y, p.y + s]) wefts += line(`M${L.xl},${f1(y)} H${L.xR}`, w, { sw: sw(p.g), op: opOf(p.g), data: `data-pick="${p.g}"` });
    for (let i = 0; i < L.N; i++) for (const [leg, y] of [[0, p.y], [1, p.y + s]]) if (st.up(i, p.g) === !!(o.shuttle && leg)) over += overSeg(X(i), y, w, p.g);
  }
  // insertion-side edge: leg 2 of each hairpin turns round end 0 into leg 1 of the next
  const turn = (yOld, yNew, w, g) => line(`M${L.xl},${f1(yOld)} C${f1(L.xl - 11)},${f1(yOld)} ${f1(L.xl - 11)},${f1(yNew)} ${L.xl},${f1(yNew)}`, w, { sw: sw(g), op: opOf(g) });
  // knitted on both sides: the insertion side carries its own chain, the far side's mirror image
  const leftChain = o.edgeLeft === 'chain', xcL = L.xl - (L.xL - L.xR);
  const edgeL = leftChain ? () => '' : turn;
  for (let k = 0; k + 1 < st.pairs.length; k++) {
    const newer = st.pairs[k], older = st.pairs[k + 1];
    extra += edgeL(older.y, newer.y + s, WEFT[wid(newer.g)], newer.g);
  }
  if (leftChain) st.pairs.forEach((p, k) => link(L.xl, xcL, p, linkHead(L, p.y), WEFT[wid(p.g)], `data-link-left="${p.g}"`, -1, 'old'));
  // far edge: chain links (self), or tips through a binder chain
  st.pairs.forEach((p, k) => {
    const w = WEFT[wid(p.g)];
    if (o.edgeRight === 'turn') {
      extra += line(`M${L.xR},${f1(p.y)} C${f1(L.xR + 11)},${f1(p.y)} ${f1(L.xR + 11)},${f1(p.y + s)} ${L.xR},${f1(p.y + s)}`, w, { sw: sw(p.g), op: opOf(p.g), data: 'data-turn-right="1"' });
    } else if (o.edgeRight === 'binder') {
      extra += line(`M${L.xR},${f1(p.y)} H${f1(L.xL - 1)} A${s / 2},${s / 2} 0 0 1 ${f1(L.xL - 1)},${f1(p.y + s)} H${L.xR}`, w, { sw: sw(p.g), op: opOf(p.g) });
      extra += line(binderLink(L, p.y + s / 2, p.y + s / 2 + L.Q + 2), WEFT.b, { sw: 2.2, op });
    } else link(L.xR, L.xL, p, headOf(p, k), w, `data-link="${p.g}"`, 1, 'old');
  });
  // the hairpin in progress
  const newest = st.pairs[0];
  let hp = '';
  if (st.hairpin && !o.warpOnly) {
    const w = WEFT[wid(st.g)], y2 = st.legs2, y1 = y2 + s;
    const xEnd = Math.min(st.tip.x, L.xR);
    if (st.caught) {
      hp += line(`M${L.xl},${f1(y2)} H${L.xR}`, w) + line(`M${L.xl},${f1(y1)} H${L.xR}`, w);
      link(L.xR, L.xL, { y: y2, g: st.g }, st.hookY, w, 'data-link="new"', 1, 'new');
    } else {
      const xe = Math.max(L.xl, xEnd);
      hp += line(`M${L.xl},${f1(y1)} H${f1(xe)} A${s / 2},${s / 2} 0 0 0 ${f1(xe)},${f1(y2)} H${L.xl}`, w);
    }
    for (let i = 0; i < L.N; i++) if (!st.up(i, st.g) && X(i) < Math.max(st.tip.x, st.caught ? L.xR : 0)) for (const y of [y2, y1]) if (X(i) + 5 < (st.caught ? L.xR : st.tip.x)) over += overSeg(X(i), y, w, st.g);
    if (newest) hp += edgeL(newest.y, y1, w, st.g);
    // leg 2 runs back to the needle's eye / the weft guide
    const eyeX = Math.min(st.xt, L.xl);
    if (o.needles !== false) hp += line(`M${L.xl},${f1(y2)} L${f1(eyeX)},${f1(L.Ys - s / 2)} L${L.G[0]},${L.G[1]}`, w, { sw: 1.8 });
  } else if (newest && !o.warpOnly && o.needles !== false) {
    hp += line(`M${L.xl},${f1(newest.y)} L${L.G[0]},${L.G[1]}`, WEFT[wid(st.g)], { sw: 1.8 });
  }
  // warp ends: petrol outline, ground fill. Above the fell, an end raised in the open shed is full
  // strength, a lowered one faded; behind the heald frames they all run level.
  const showShed = o.frames !== false;
  for (let i = 0; i < L.N; i++) {
    const x = X(i), el = o.elastic && o.elastic.has(i);
    const hi = o.hiEnd === i;
    const fab = `<rect x="${f1(x - 3.5)}" y="${f1(L.F - 2)}" width="7" height="${f1(L.bottom - L.F + 2)}" fill="${COL.bg}" stroke="${hi ? HI : WARP}" stroke-width="${hi ? 1.8 : 1}"${el ? ' stroke-dasharray="4 1.5"' : ''} data-end="${i}"/>`;
    let shed = '';
    if (showShed) {
      const up = st.up(i, st.g), k = st.o;
      const stroke = hi ? HI : WARP, sop = hi ? 1 : k < 0.2 ? 0.8 : up ? 1 : 0.4;
      shed = `<rect x="${f1(x - 3.5)}" y="4" width="7" height="${f1(L.F - 6)}" fill="${COL.bg}" stroke="${stroke}" stroke-opacity="${sop}" stroke-width="${hi ? 1.6 : up && k > 0.2 ? 1.2 : 0.8}"${el ? ' stroke-dasharray="4 1.5"' : ''}/>`;
    }
    warps += shed + fab;
  }
  // reed: two rails and a dent between every pair of ends
  if (o.reed !== false) {
    const ry = st.reedY;
    let dents = '';
    for (let i = 0; i <= L.N; i++) dents += `M${f1(L.x0 + (i - 0.5) * L.P)},${f1(ry - 4)} v8 `;
    top += `<g data-part="reed"><path d="M${L.x0 - 18},${f1(ry - 4)} H${L.xLast + 18} M${L.x0 - 18},${f1(ry + 4)} H${L.xLast + 18}" stroke="${COL.lineStrong}" stroke-width="2"/><path d="${dents}" stroke="${COL.dim}" stroke-width="1"/></g>`;
  }
  // heald frames, one bar per frame, with the frame's state
  if (o.frames !== false) {
    const nF = WEAVES[st.weave].frames > 2 ? 0 : 2;
    for (let f = 0; f < nF; f++) {
      const y = L.yH[f], up = st.up(f, st.g), k = st.o;
      top += `<path d="M${L.x0 - 20},${y} H${L.xLast + 20}" stroke="${COL.lineStrong}" stroke-width="3"/>`;
      for (let i = f; i < L.N; i += 2) top += `<rect x="${f1(X(i) - 2.5)}" y="${y - 3}" width="5" height="6" fill="none" stroke="${COL.dim}" stroke-width="0.9"/>`;
      if (o.labels) top += txt(L.xLast + 24, y + 3.5, `frame ${f + 1}${k > 0.2 ? (up ? ' &uarr; up' : ' &darr; down') : ' &middot; level'}`, { size: 9, fill: k > 0.2 && up ? COL.ink : COL.dim });
    }
  }
  // the weft needle: a rod from the insertion side with an eye at its tip, lying in the shed
  let needle = '', needleOver = '', latchN = '';
  if (o.needles !== false) {
    const y = L.Ys - s / 2 - 0.5, x2 = st.xt;
    needle = `<g data-part="weft-needle"><path d="M2,${f1(y - 3)} L${f1(L.x0 - 22)},${f1(y)} H${f1(x2 - 3)}" stroke="${COL.ink2}" stroke-width="3.4" fill="none" stroke-linecap="round"/><ellipse cx="${f1(x2 - 7)}" cy="${f1(y)}" rx="2.4" ry="1.1" fill="${COL.bg}"/></g>`;
    for (let i = 0; i < L.N; i++) if (!st.up(i, st.g) && X(i) + 5 < x2 - 3 && st.o > 0.5) needleOver += `<path d="M${f1(X(i) - 5)},${f1(y)} H${f1(X(i) + 5)}" stroke="${COL.ink2}" stroke-width="3.4"/>`;
    // the latch needle along the far edge, hook toward the reed, stem and holder toward the cloth (as on
    // the machine), drawn with the knitting page's needle
    const S = 0.56;
    latchN = `<g data-part="latch-needle" transform="translate(${f1(L.xL)},${f1(st.hookY)}) scale(${S}) translate(${-NEEDLE.inHook.x},${-NEEDLE.inHook.y})">${needleMarkup({ latch: st.latchOpen, spring: false, butt: false })}</g>`;
  }
  // labels
  let lab = '';
  if (o.labels) {
    const t = (x, y, s2, a, f) => txt(x, y, s2, { size: 9, anchor: a, fill: f || COL.dim });
    lab += t(4, 14, 'back &uarr;', 'start') + t(4, L.bottom - 4, 'take-off &darr;', 'start');
    lab += t(L.xLast + 24, st.reedY + 3, 'reed', 'start');
    lab += t(L.x0 - 22, L.F + 3, 'fell', 'end');
    lab += t(L.xL + 14, L.F + 92, 'knitted', 'start') + t(L.xL + 14, L.F + 103, 'edge', 'start');
    lab += t(4, L.F + 92, 'insertion', 'start') + t(4, L.F + 103, 'side', 'start');
    lab += t(L.G[0] + 2, L.G[1] - 6, 'weft in', 'start');
    if (st.needleIn) lab += t(Math.min(st.xt, L.xLast) - 30, L.Ys - s / 2 - 8, 'weft needle', 'end', COL.ink2);
    lab += t(L.xL + 10, st.hookY + 46, 'latch needle', 'start');
  }
  if (o.sliceMark != null) {
    const x = X(o.sliceMark);
    lab += `<path d="M${x},0 v12 M${x - 4},8 l4,5 l4,-5" stroke="${HI}" stroke-width="1.4" fill="none" data-part="slice-mark"/>`;
  }
  const g = `<g${dx || dy ? ` transform="translate(${dx},${dy})"` : ''}${o.dim ? ' data-layer="lower"' : ' data-layer="upper"'}>`;
  // order: picks, needle in the shed, then warp ends over them, then the picks and needle that run
  // over a lowered end, then edges, reed, frames, latch needle, labels
  return `${g}${wefts}${hp}${needle}${warps}${over}${needleOver}${extra}${newer.join('')}${oldest.join('')}${feetL.join('')}${top}${latchN}${lab}</g>`;
}

// --------------------------------------------------------------------------------------------
// SIDE SLICE, cut along end i0. x = OX + top-view y. layers: [{ zc, hh, weftOf, end }]; a single
// layer has zc 0 and hh = H. A = how far a warp rides over or under a pick in the cloth.
// o: { OX, Z0, H, A, hiPair, crimp: { warp, weft }, labels, endLabel }
// --------------------------------------------------------------------------------------------
export function sliceView(st, L, o = {}) {
  const OX = o.OX ?? 10, Z0 = o.Z0 ?? 70, H = o.H ?? 26, A = o.A ?? 8;
  const xs = y => OX + y;
  const i0 = o.i0 ?? L.i0, layers = o.layers || [{ zc: 0, hh: H, weftOf: g => st.weftOf(g) }];
  const cw = o.crimp ? o.crimp.warp : 1, cf = o.crimp ? o.crimp.weft : 0;   // warp amplitude scale, weft dot offset
  let b = '';
  const fab = !!o.fabricOnly;
  const ry = xs(st.reedY);
  if (!fab) b += `<path d="M${f1(ry)},${Z0 - H - 16} V${Z0 + H + 16}" stroke="${COL.lineStrong}" stroke-width="3" data-part="reed"/>`;
  // heald wires (frame of end i0 and of its neighbour)
  for (let k = 0; k < 2 && !fab; k++) {
    const i = i0 + k, fx = xs(L.yH[i % 2]);
    b += `<path d="M${f1(fx)},${Z0 - H - 22} V${Z0 + H + 22}" stroke="${COL.line}" stroke-width="1"/>`;
  }
  for (const [li, Lr] of layers.entries()) {
    const zc = Z0 + Lr.zc, hh = Lr.hh;
    const wo = Lr.weftOf || (() => 1);
    for (let k = 1; k >= 0; k--) {
      const i = i0 + k, up = g => st.up(i, g);
      const hz = (up(st.g) ? -1 : 1) * hh * st.o;
      const lin = fab ? [] : [[xs(0), zc], [xs(L.yH[i % 2]), zc + hz]];
      const pts = fab ? [[xs(L.F - 16), zc]] : [];
      const zp = g => (up(g) ? -1 : 1) * A * cw;
      if (st.hairpin && st.tip.x > L.x0 + i * L.P - 4 && !fab) {
        pts.push([xs(st.legs2 + L.s / 2), zc + zp(st.g)]);
      }
      for (let pi = 0; pi < st.pairs.length; pi++) {
        const p = st.pairs[pi], cy = p.y + L.s / 2;
        pts.push([xs(cy - L.Q / 2), zc]);
        pts.push([xs(cy), zc + zp(p.g)]);
      }
      pts.push([xs(L.bottom + 20), zc]);
      pts.sort((a, b2) => a[0] - b2[0]);
      if (lin.length) lin.push(pts[0]);   // a straight sheet from the heald to the cloth; smooth only in the cloth
      const d = lin.length ? `M${lin.map(q => f1(q[0]) + ',' + f1(q[1])).join(' L')} ` + smooth(pts).replace(/^M[^C]*/, '') : smooth(pts);
      const isCut = k === 0;
      b += `<path d="${d}" fill="none" stroke="${WARP}"${isCut ? '' : ' stroke-opacity="0.5"'} stroke-width="${isCut ? 1.8 : 1.1}"${isCut ? '' : ' stroke-dasharray="3 2.5"'} data-warp="${isCut ? 'cut' : 'behind'}" data-layer="${li}"/>`;
      if (isCut && !fab) b += `<circle cx="${f1(xs(L.yH[i % 2]))}" cy="${f1(zc + hz)}" r="3" fill="${COL.bg}" stroke="${COL.ink2}" stroke-width="1"/>`;
    }
    // picks as dots: paired (a hairpin's two legs lie side by side in one shed)
    const dz = g => (st.up(i0, g) ? 1 : -1) * cf;
    for (const p of st.pairs) {
      const hi = o.hiPair === p.g;
      for (const y of [p.y, p.y + L.s]) b += dot(xs(y), zc + dz(p.g), wo(p.g), { data: `data-pick="${p.g}"${hi ? ' data-hi="1"' : ''}`, op: o.hiPair != null && !hi ? 0.4 : null });
      if (hi) b += `<rect x="${f1(xs(p.y) - 7)}" y="${f1(zc - 9)}" width="${f1(L.s + 14)}" height="18" rx="4" fill="none" stroke="${HI}" stroke-width="1.2"/>`;
    }
    if (st.hairpin && st.tip.x > L.x0 + i0 * L.P - 4 && !fab) {
      for (const y of [st.legs2, st.legs2 + L.s]) b += dot(xs(y), zc + dz(st.g), wo(st.g), { data: 'data-pick="new"' });
      // the weft needle seen end-on while it is in the shed at this end
      if (st.xt > L.x0 + i0 * L.P) b += `<rect x="${f1(xs(L.Ys - L.s / 2) - 5)}" y="${f1(zc - 9.5)}" width="10" height="4.4" rx="1.6" fill="${COL.ink2}" data-part="needle-end"/>`;
    }
  }
  if (o.labels !== false && !fab) {
    const t = (x, y, s2, a, f) => txt(x, y, s2, { size: 9, anchor: a, fill: f || COL.dim });
    b += t(xs(L.yH[0]) - 4, Z0 - H - 26, 'heald', 'middle') + t(ry, Z0 + H + 28, 'reed', 'middle');
    b += t(xs(L.F), Z0 - H - 26, 'fell', 'middle');
    b += `<path d="M${f1(xs(L.F))},${Z0 - H - 22} V${Z0 + H + 6}" stroke="${COL.line}" stroke-width="1" stroke-dasharray="2 3"/>`;
    b += t(xs(0) + 2, Z0 + H + 28, '&larr; back', 'start') + t(xs(L.bottom), Z0 + H + 28, 'take-off &rarr;', 'end');
    b += t(xs(L.bottom), Z0 + H + 44, o.endLabel || `cut along end ${i0 + 1} (solid) · end ${i0 + 2} behind (dashed)`, 'end', COL.ink2);
    if (st.hairpin && st.xt > L.x0 + i0 * L.P) b += t(xs(L.Ys - L.s / 2), Z0 - H - 8, 'needle', 'middle', COL.ink2);
  }
  return b;
}

// --------------------------------------------------------------------------------------------
// FRONT VIEW, looking down the warp at the reed: ends cut across (upper tape ○, lower tape □), the
// needles crossing the gaps. Two-level (NF…2x): each heald carries two ends, one above the other.
// --------------------------------------------------------------------------------------------
export function frontView(st, L, o = {}) {
  const Z0 = o.Z0 ?? 70, H = o.H ?? 30, X = i => L.x0 + i * L.P;
  const levels = o.levels || 1;
  let b = '';
  const zEnd = (i, lev) => {
    const up = st.up(i, st.g) ? -1 : 1;
    if (levels === 1) return Z0 + up * H * st.o;
    return Z0 + (lev === 0 ? -H / 2 : H / 2) + up * (H / 2) * st.o;
  };
  // guide lines for the three positions
  if (levels === 2) for (const [z, s2] of [[Z0 - H, 'top'], [Z0, 'middle'], [Z0 + H, 'bottom']]) b += `<path d="M${L.x0 - 24},${z} H${L.xLast + 14}" stroke="${COL.line}" stroke-dasharray="2 4"/>` + txt(L.xLast + 18, z + 3, s2, { size: 9 });
  // weft legs (seen end-on along the warp they lie on top of each other: one line per hairpin)
  const lv = levels === 2 ? [0, 1] : [0];
  for (const lev of lv) {
    const zc = levels === 2 ? Z0 + (lev === 0 ? -H / 2 : H / 2) : Z0, w = WEFT[lev === 0 ? 1 : 2];
    const xe = st.caught ? L.xR : Math.min(st.tip.x, L.xR);
    if (st.hairpin && st.legs2 < L.F - 1 && xe > L.xl) b += line(`M${L.xl},${f1(zc + 2)} H${f1(xe)}`, w, { data: `data-weft-line="${w.id}"` });
    // the needle
    const x2 = st.xt;
    b += `<path d="M2,${f1(zc - 2)} H${f1(x2)}" stroke="${COL.ink2}" stroke-width="3.4" stroke-linecap="round" data-part="needle-${lev + 1}"/>`;
    if (o.labels !== false) b += txt(4, zc - 7, `needle ${lev + 1}`, { size: 9, fill: COL.ink2 });
  }
  for (let i = 0; i < L.N; i++) for (const lev of lv) {
    const z = zEnd(i, lev);
    b += lev === 0 ? `<circle cx="${X(i)}" cy="${f1(z)}" r="3.6" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.3" data-end="u"/>` : `<rect x="${X(i) - 3.3}" y="${f1(z - 3.3)}" width="6.6" height="6.6" fill="${COL.bg}" stroke="${WARP}" stroke-width="1.3" data-end="l"/>`;
  }
  return b;
}
