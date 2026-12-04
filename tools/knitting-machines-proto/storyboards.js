// storyboards.js — still frames for the Animation 1–7 redesign proposal (Field Notes No. 10).
// A PROPOSAL SHEET, not the page: nothing here is imported by /knitting-machines.html.
// It reuses the page's own needle (needleMarkup) and its one model of a needle cycle (cycleState),
// so whatever is chosen can be built on the same code. Every frame is a pure function of its spec.
import { needleMarkup, NEEDLE, cycleState, latchEnd, f1, lerp, clamp, ease, seg } from '../../knitting-machines.js';
import { bedSection, bedWorld, _test2 } from '../../knitting-machines-families.js';
const { sectionAt } = _test2;

// ---- the proposed visual language -------------------------------------------------------------
// Colour = the ROLE of a loop, everywhere on the page; letters and line style carry identity.
const C = {
  ink: 'var(--color-ink)', ink2: 'var(--color-ink-2)', dim: 'var(--color-dim)', faint: 'var(--color-faint)',
  line: 'var(--color-line)', strong: 'var(--color-line-strong)', ground: 'var(--color-ground)', raised: 'var(--color-raised)',
  petrol: 'var(--color-petrol)', deep: 'var(--color-deep)',
  OLD: 'var(--color-mint)',    // the loop that was on the needle when this pass began — solid, heavy
  NEW: 'var(--color-plum)',    // the yarn fed in this pass — dashed
  FAB: 'var(--color-ink-2)',   // fabric already made — thin, solid, neutral
};
const OLD_W = 3.4, NEW_W = 3.2, NEW_DASH = '8 4', FAB_W = 2;
const T = (x, y, s, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" fill="${o.fill || C.dim}" font-family="var(--type-mono)" font-size="${o.size || 11}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.weight ? ` font-weight="${o.weight}"` : ''}${o.ls ? ` letter-spacing="${o.ls}"` : ''}>${s}</text>`;
let uid = 0; const id = p => `${p}${++uid}`;

// Catmull-Rom through points -> cubic path
function spline(P) {
  if (P.length < 2) return '';
  let d = `M${f1(P[0].x)},${f1(P[0].y)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    d += ` C${f1(p1.x + (p2.x - p0.x) / 6)},${f1(p1.y + (p2.y - p0.y) / 6)} ${f1(p2.x - (p3.x - p1.x) / 6)},${f1(p2.y - (p3.y - p1.y) / 6)} ${f1(p2.x)},${f1(p2.y)}`;
  }
  return d;
}
// one course of yarn: a chain of needle loops (heads) joined by sinker loops (sinks).
// heads[i] = {x, y} or null (the yarn floats past that needle); sinks has heads.length + 1 entries.
// A head ABOVE its sinkers is a loop (omega); BELOW them it is the yarn being drawn down (a U);
// level with them it is yarn just laid in the hooks.
export function courseD(heads, sinks, { p = 100 } = {}) {
  const P = [];
  const kind = h => (h ? 0 : null);
  const shape = (h, a, b) => { if (!h) return 'none'; const S = (a.y + b.y) / 2, d = S - h.y; return d > 6 ? 'up' : d < -4 ? 'down' : 'flat'; };
  const kinds = heads.map((h, i) => shape(h, sinks[i], sinks[i + 1]));
  const pushSink = (i) => {
    const sk = sinks[i], l = kinds[i - 1], r = kinds[i];
    if (l === 'up' && r === 'up') { const h = heads[i - 1], d = sk.y - h.y; P.push({ x: sk.x - 0.15 * p, y: sk.y - 0.12 * d }, sk, { x: sk.x + 0.15 * p, y: sk.y - 0.12 * d }); }
    else P.push(sk);
  };
  pushSink(0);
  heads.forEach((h, i) => {
    const a = sinks[i], b = sinks[i + 1], S = (a.y + b.y) / 2, d = S - (h ? h.y : 0);
    if (kinds[i] === 'up') {
      const k = Math.max(0.4, Math.min(1, d / 40));
      P.push({ x: h.x - 0.17 * p * k, y: h.y + 0.62 * d }, { x: h.x - 0.3 * p * k, y: h.y + 0.28 * d }, { x: h.x, y: h.y }, { x: h.x + 0.3 * p * k, y: h.y + 0.28 * d }, { x: h.x + 0.17 * p * k, y: h.y + 0.62 * d });
    } else if (kinds[i] === 'down') {
      const r = Math.min(0.12 * p, -d * 0.4);
      P.push({ x: h.x - 0.13 * p, y: S - 0.35 * d }, { x: h.x - r * 0.9, y: h.y - r * 0.7 }, { x: h.x, y: h.y }, { x: h.x + r * 0.9, y: h.y - r * 0.7 }, { x: h.x + 0.13 * p, y: S - 0.35 * d });
    } else if (kinds[i] === 'flat') P.push({ x: h.x, y: h.y });
    pushSink(i + 1);
  });
  return spline(P);
}
const strand = (d, color, w, o = {}) => `<path d="${d}" fill="none" stroke="${C.ground}" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"${o.op != null ? ` opacity="${o.op}"` : ''}/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.op != null ? ` opacity="${o.op}"` : ''}/>`;
export const oldStrand = (d, o = {}) => strand(d, C.OLD, OLD_W, o);
export const newStrand = (d, o = {}) => strand(d, C.NEW, NEW_W, { dash: NEW_DASH, ...o });
const fabStrand = (d, o = {}) => strand(d, C.FAB, FAB_W, o);
const needle = (x, y, s, o = {}) => `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})">${needleMarkup({ spring: false, ...o })}</g>`;

// the legend every frame carries: a line sample + a word (companions are never text)
export function legend(x, y, items = ['old', 'new']) {
  let s = '', cx = x;
  for (const k of items) {
    if (k === 'old') { s += `<path d="M${cx},${y} h22" stroke="${C.OLD}" stroke-width="${OLD_W}" stroke-linecap="round"/>` + T(cx + 28, y + 4, 'old loop', { fill: C.ink }); cx += 112; }
    if (k === 'new') { s += `<path d="M${cx},${y} h22" stroke="${C.NEW}" stroke-width="${NEW_W}" stroke-dasharray="${NEW_DASH}" stroke-linecap="round"/>` + T(cx + 28, y + 4, 'new yarn', { fill: C.ink }); cx += 112; }
    if (k === 'fab') { s += `<path d="M${cx},${y} h22" stroke="${C.FAB}" stroke-width="${FAB_W}"/>` + T(cx + 28, y + 4, 'fabric', { fill: C.ink }); cx += 92; }
  }
  return s;
}

// ---- the per-needle state the front view needs, from the page's own cycleState ---------------
// tau: where this needle is in its cycle. action: knit | tuck | miss. Units: world y, K = knock-over.
// where things are on a needle, in world coordinates (for callouts)
export const spoonAt = (n, s) => { const e = latchEnd(n.latch); return { x: n.x + e.x * s, y: n.crown + e.y * s }; };
export function needleState(action, tau, { K, s, depth, L }) {
  const st = cycleState(action, tau, { K: 0, s, stitch: depth });
  const crown = K + st.tipY, hookY = crown + NEEDLE.inHook.y * s;
  const td = action === 'knit' ? ease(seg(tau, 0.86, 1)) : 0;           // take-down after a knit
  let oldHead = K - 6, oldOn = 'needle';
  if (action === 'knit') {
    if (tau >= 0.70) { oldOn = 'fabric'; oldHead = lerp(K - 6, K + depth * 0.32, ease(seg(tau, 0.70, 0.84))); }
    oldHead = lerp(oldHead, K - 6 + L, td);
  } else if (action === 'tuck') oldHead = K + st.oldY;
  const fed = (action === 'knit' || action === 'tuck') && tau >= 0.33;
  const newHead = fed ? (action === 'tuck' ? hookY - 1.6 * s : hookY) : null;
  return { st, crown, hookY, latch: st.latch, oldHead, oldOn, fed, newHead, td, action, tau };
}

// ---- FRONT VIEW: several neighbouring needles, the yarn as one continuous strand --------------
// spec: { W, H, K, p, s, depth, L, xs: [needle x], taus: [..] or tau, actions, carrierX, courses (fabric
// courses below the old one), title, labels: {latch, carrier, ...}, ghost: [taus], legendY }
export function frontView(o) {
  const { W = 380, H = 400, K = 226, p = 92, s = 1.6, depth = 56, L = 40 } = o;
  const xs = o.xs || [W / 2 - p, W / 2, W / 2 + p];
  const taus = o.taus || xs.map(() => o.tau);
  const acts = o.actions || xs.map(() => 'knit');
  const N = xs.map((x, i) => ({ x, ...needleState(acts[i], taus[i], { K, s, depth, L }) }));
  const loopX = n => n.x + 3 * s;
  const clip = id('fvc');
  let b = `<defs><clipPath id="${clip}"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#${clip})">`;
  // virtual neighbours beyond the frame, in the same state as the nearest needle, so the yarn runs on
  const vx = [xs[0] - p, ...xs, xs[xs.length - 1] + p];
  const V = [N[0], ...N, N[N.length - 1]];
  const sinkX = i => (vx[i] + vx[i + 1]) / 2;
  // fabric already made (neutral), then the old course (mint), then the new yarn (plum)
  const tdAvg = i => (V[i].td + V[i + 1].td) / 2;
  const nC = o.courses ?? 3;
  for (let c = nC; c >= 1; c--) {
    const heads = vx.map((x, j) => ({ x: x + 3 * s, y: K - 6 + (c + V[j].td) * L }));
    const sinks = vx.slice(0, -1).map((_, i) => ({ x: sinkX(i), y: K - 6 + (c + tdAvg(i)) * L + 1.3 * L }));
    sinks.unshift({ x: vx[0] - p / 2, y: sinks[0].y }); sinks.push({ x: vx[vx.length - 1] + p / 2, y: sinks[sinks.length - 1].y });
    b += fabStrand(courseD(heads, sinks, { p }), { op: f1(Math.max(0.25, 1 - (c - 1) * 0.28)) });
  }
  // sinkers: thin plates between the needles, their tops at the knock-over line
  for (let i = 0; i < vx.length - 1; i++) b += `<path d="M${f1(sinkX(i) - 9)},${K + 12} V${K + 2} q0,-3 3,-3 h12 q3,0 3,3 V${K + 12}" fill="${C.raised}" stroke="${C.strong}" stroke-width="1"/>`;
  b += `<path d="M0,${K} H${W}" stroke="${C.petrol}" stroke-width="1" stroke-dasharray="4 4"/>`;
  // the old course
  {
    const heads = V.map((n, j) => ({ x: loopX({ x: vx[j] }), y: n.oldHead }));
    const sinks = vx.slice(0, -1).map((_, i) => ({ x: sinkX(i), y: K - 6 + tdAvg(i) * L + 1.3 * L }));
    sinks.unshift({ x: vx[0] - p / 2, y: sinks[0].y }); sinks.push({ x: vx[vx.length - 1] + p / 2, y: sinks[sinks.length - 1].y });
    b += oldStrand(courseD(heads, sinks, { p }));
  }
  // the new yarn: through every hook the carrier has passed, then up to the carrier
  const cx = o.carrierX, cy = o.carrierY ?? 96;
  const fedV = V.map((n, j) => n.fed && (cx == null || cx > vx[j] + 8));
  if (fedV.some(Boolean)) {
    const heads = [], sinks = [];
    let last = -1;
    for (let j = 0; j < V.length; j++) if (fedV[j]) last = j;
    const sinkY = (i) => {
      const a = V[i], c2 = V[i + 1];
      const ya = a.newHead ?? K - 2, yb = c2.newHead ?? K - 2;
      return lerp(Math.min((ya + yb) / 2, K - 2), K - 6 + 1.3 * L, tdAvg(i));
    };
    sinks.push({ x: vx[0] - p / 2, y: sinkY(0) });
    for (let j = 0; j <= last; j++) {
      const n = V[j];
      heads.push(fedV[j] && n.newHead != null ? { x: loopX({ x: vx[j] }) + (n.action === 'knit' && n.tau < 0.62 ? 3 * s : 0), y: n.newHead } : null);
      if (j < last) sinks.push({ x: sinkX(j), y: sinkY(j) });
    }
    const toCarrier = cx != null && last < V.length - 1;
    sinks.push(toCarrier ? { x: loopX({ x: vx[last] }) + 3 * s + 10, y: V[last].newHead + 1 } : { x: vx[last] + p / 2, y: sinkY(Math.min(last, V.length - 2)) });
    let d = courseD(heads, sinks, { p });
    if (toCarrier) d += ` C${f1(vx[last] + 40)},${f1(V[last].newHead - 4)} ${f1(cx)},${f1(cy + 60)} ${f1(cx)},${f1(cy + 26)}`;
    b += newStrand(d);
  }
  // ghost needles (storyboard B): earlier positions, faint
  for (const g of o.ghost || []) {
    const gs = needleState(acts[0], g.tau, { K, s, depth, L });
    b += `<g opacity="${g.op}">${needle(xs[0], gs.crown, s, { latch: gs.latch, stroke: C.dim, butt: false })}</g>`;
  }
  // needles, drawn over the yarn (a loop on a needle passes behind its stem); cut just below the hook
  // when the needle is under the knock-over line, else at the line — below it they are in the bed
  N.forEach((n, i) => {
    const cid = id('nc'), cut = Math.max(K + 2, n.crown + 18 * s);
    b += `<defs><clipPath id="${cid}"><rect x="${n.x - 40}" y="0" width="80" height="${f1(cut)}"/></clipPath></defs>`;
    b += `<g clip-path="url(#${cid})">${needle(n.x, n.crown, s, { latch: n.latch, butt: false, stroke: o.focus != null && o.focus !== i ? C.dim : C.ink2 })}</g>`;
  });
  // the new yarn sits INSIDE the hook: redraw the hook's point over it so it reads as caught
  N.forEach(n => { if (n.fed && n.crown < K + 40) b += `<path d="M${f1(n.x + 12 * s)},${f1(n.crown + 3 * s)} L${f1(n.x + 12 * s)},${f1(n.crown + NEEDLE.hookTip.y * s)}" stroke="${C.ink2}" stroke-width="${f1(NEEDLE.stemW * 0.82 * s)}" stroke-linecap="round"/>`; });
  // the carrier
  if (cx != null) {
    b += `<path d="M${f1(cx)},${f1(cy - 30)} V-20" stroke="${C.NEW}" stroke-width="${NEW_W}" stroke-dasharray="${NEW_DASH}"/>`;
    b += `<path d="M${f1(cx - 11)},${f1(cy - 30)} h22 l-6,${30 + 26} h-10 Z" fill="${C.raised}" stroke="${C.ink2}" stroke-width="1.4"/>`;
    if (o.labels?.carrier !== false && cx > 0) b += T(cx + 16, cy - 10, 'carrier', { fill: C.ink }) + T(cx + 16, cy + 4, o.labels?.carrierDir || 'moving &rarr;', { size: 10 });
  }
  // a carrier still off the left edge is named at the edge, so the frame says it is coming
  if (cx != null && cx <= 0 && o.labels?.carrier !== false) b += T(6, cy - 4, 'carrier: on its way', { size: 10 }) + T(6, cy + 10, 'from the left &rarr;', { size: 10 });
  b += '</g>';
  // labels
  if (o.sinkerLabel === false) b += T(4, K - 22, 'knock-over', { size: 10, fill: C.petrol }) + T(4, K - 10, 'line', { size: 10, fill: C.petrol });
  else b += T(4, K - 34, 'knock-over', { size: 10, fill: C.petrol }) + T(4, K - 22, 'line: tops of', { size: 10, fill: C.petrol }) + T(4, K - 10, 'the sinkers &#9642;', { size: 10, fill: C.petrol });
  if (o.title) b += T(12, 22, o.title, { fill: C.petrol, size: 12, ls: '0.08em' });
  if (o.legendY !== false) b += legend(14, o.legendY ?? 44, o.legendItems);
  for (const lb of (typeof o.callouts === 'function' ? o.callouts(N, { K, s }) : o.callouts || [])) b += callout(lb);
  return { svg: b, N, W, H };
}
// a label with a thin leader to a point
export function callout({ x, y, tx, ty, text, anchor = 'start', fill }) {
  // the leader leaves from the top of the text (target above) or from under its last line (target below)
  const nl = String(text).split('\n').length;
  return `<path d="M${f1(tx)},${f1(ty > y ? ty - 12 : ty + (nl - 1) * 13 + 4)} L${f1(x)},${f1(y)}" stroke="${C.dim}" stroke-width="1"/>` +
    `<circle cx="${f1(x)}" cy="${f1(y)}" r="2" fill="${C.dim}"/>` + String(text).split('\n').map((t, i) => T(tx, ty + i * 13, t, { anchor, fill: fill || C.ink, size: 11 })).join('');
}

// ---- SIDE SECTION: the middle needle against the named-height ruler, and the cam track ---------
export const HEIGHT_NAMES = s => {
  const H = NEEDLE.inHook.y * s, held = -6;
  return [
    { key: 'transfer', y: held - 80 * s, name: 'transfer' },
    { key: 'clear', y: held - 66 * s, name: 'clear (knit)' },
    { key: 'tuck', y: held - 24 * s, name: 'tuck' },
    { key: 'rest', y: held - H, name: 'rest / miss' },
  ];
};
export function sectionView(o) {
  const { W = 380, H = 400, K = 226, s = 1.5, depth = 56, tau = 0, action = 'knit' } = o;
  const NX = 138, RX = 96, CX0 = 236, CX1 = W - 12;
  const st = cycleState(action, tau, { K: 0, s, stitch: depth });
  const crown = K + st.tipY;
  let b = '';
  if (o.title) b += T(12, 22, o.title, { fill: C.petrol, size: 12, ls: '0.08em' });
  b += T(12, 44, 'SIDE SECTION &middot; the middle needle', { size: 10, ls: '0.06em' });
  // the bed (cut away), the sinker on the far side of the stem, the knock-over line
  b += `<rect x="${NX - 9}" y="${K + 4}" width="16" height="${H - K}" fill="${C.raised}" stroke="${C.strong}"/>`;
  b += `<path d="M${NX + 20},${K + 30} V${K + 2} q0,-5 6,-5 h18 v10 h-12 v23 Z" fill="${C.raised}" stroke="${C.dim}" stroke-width="1.2"/>`;
  b += `<path d="M${RX + 8},${K} H${CX0 - 8}" stroke="${C.petrol}" stroke-width="1" stroke-dasharray="4 4"/>`;
  // fabric, edge-on, hanging down beside the bed
  let f = `M${NX + 12},${K + 6}`; for (let y = K + 6; y < H - 6; y += 12) f += ` q6,6 0,12`;
  b += `<path d="${f}" stroke="${C.FAB}" stroke-width="2" fill="none"/>`;
  // the ruler: needle heights by name
  const names = HEIGHT_NAMES(s);
  b += `<path d="M${RX},${f1(K + names[0].y - 12)} V${f1(K + depth + 10)}" stroke="${C.strong}" stroke-width="1.2"/>`;
  for (const n of names) {
    const y = K + n.y, on = Math.abs(crown - y) < 2;
    b += `<path d="M${RX - 6},${f1(y)} h12" stroke="${on ? C.petrol : C.dim}" stroke-width="1.4"/>` + T(RX - 10, y + 4, n.name, { anchor: 'end', size: 10.5, fill: on ? C.petrol : C.ink2 });
  }
  b += `<path d="M${RX - 6},${K} h12" stroke="${C.petrol}" stroke-width="1.4"/>` + T(RX - 10, K + 4, 'knock-over', { anchor: 'end', size: 10.5, fill: C.petrol });
  b += `<path d="M${RX - 6},${K + depth} h12" stroke="${C.dim}" stroke-width="1.4"/>` + T(RX - 10, K + depth + 4, 'stitch depth', { anchor: 'end', size: 10.5, fill: C.ink2 });
  b += `<path d="M${RX + 2},${f1(crown)} l9,-5 v10 Z" fill="${C.petrol}"/>`;
  // old loop around the stem (edge-on ring: back half behind the needle, front half over it)
  const ns = needleState(action, tau, { K, s, depth, L: 26 });
  const ringAt = (cx, y, back) => `<path d="M${f1(cx - 15)},${f1(y)} A15,5 0 0 ${back ? 1 : 0} ${f1(cx + 15)},${f1(y)}" fill="none" stroke="${C.OLD}" stroke-width="${OLD_W}"/>`;
  const hookY = crown + NEEDLE.inHook.y * s, hx = NX + NEEDLE.inHook.x * s;
  const oldY = ns.oldOn === 'needle' ? ns.oldHead : Math.min(ns.oldHead, K + 10);
  const ox = NX + 2 + (ns.oldOn === 'needle' ? 0 : (hx - NX - 2) * 0.6);
  // once the new loop is held at rest (tau >= .95) the old loop is fabric below: no ring on the needle
  const showOld = tau < 0.95;
  if (showOld) b += ringAt(ox, oldY, true);
  // new yarn, cut end-on: a dot in the hook; once drawn down, its legs run up to the sinker
  if (ns.fed && tau >= 0.7 && tau < 0.95) b += `<path d="M${f1(hx)},${f1(hookY)} L${NX + 24},${K - 3}" stroke="${C.NEW}" stroke-width="${NEW_W}" stroke-dasharray="${NEW_DASH}"/>`;
  b += needle(NX, crown, s, { latch: st.latch });
  if (showOld) b += ringAt(ox, oldY, false);
  if (ns.fed) b += `<circle cx="${f1(hx)}" cy="${f1(hookY)}" r="4.6" fill="${C.NEW}"/>`;
  // the guide: crown height, across the ruler to the cam track
  const yOf = t => K + cycleState(action, t, { K: 0, s, stitch: depth }).tipY, xOf = t => CX0 + (CX1 - CX0) * t;
  let cam = ''; for (let i = 0; i <= 100; i++) cam += `${i ? 'L' : 'M'}${f1(xOf(i / 100))},${f1(yOf(i / 100))}`;
  b += `<path d="${cam}" fill="none" stroke="${C.ink2}" stroke-width="1.4"/>`;
  b += `<path d="M${RX + 12},${f1(crown)} H${f1(xOf(tau))}" stroke="${C.petrol}" stroke-width="1" stroke-dasharray="2 3"/>`;
  b += `<rect x="${f1(xOf(tau) - 5)}" y="${f1(crown - 4)}" width="10" height="8" rx="1.5" fill="${C.petrol}"/>`;
  b += T(CX0, f1(K + names[0].y - 20), 'CAM TRACK', { size: 10, ls: '0.06em' }) + T(CX0, f1(K + names[0].y - 8), 'height over time &rarr;', { size: 9.5 });
  // stage numbers sit in the middle of each stage's stretch of the track, ticks at the boundaries
  const SB = [0, 0.1, 0.32, 0.48, 0.62, 0.74, 1];
  SB.forEach(a => b += `<path d="M${f1(xOf(a))},${K + depth + 12} v5" stroke="${C.dim}"/>`);
  SB.slice(0, -1).forEach((a, i) => b += T(xOf((a + SB[i + 1]) / 2), K + depth + 28, String(i + 1), { anchor: 'middle', size: 10, fill: tau >= a ? C.ink2 : C.faint }));
  // labels on the loops, to the right where nothing else is
  if (o.labels !== false) {
    if (ns.fed) b += callout({ x: hx + 5, y: hookY, tx: NX + 30, ty: Math.min(hookY, K - 60) - 26, text: 'new yarn\n(seen end-on)' });
    if (showOld) b += callout({ x: ox + 15, y: oldY + 1, tx: NX + 30, ty: ns.fed && hookY > K - 70 ? K + 56 : oldY + 40, text: 'old loop' });
  }
  if (o.swatch) b += swatch(CX0 + 4, K + depth + 62, o.swatch);
  return { svg: b, W, H };
}
// a small fabric swatch: n courses, the newest one optionally coloured; "+1 course per cycle"
export function swatch(x0, y0, { courses = 3, newest = null, wales = 5, p = 24, L = 11, label = true } = {}) {
  let b = '';
  const xs = Array.from({ length: wales }, (_, i) => x0 + p / 2 + i * p);
  const total = courses + (newest ? 1 : 0);
  for (let c = total - 1; c >= 0; c--) {
    const y = y0 + c * L, heads = xs.map(x => ({ x, y }));
    const sinks = [{ x: x0, y: y + 1.3 * L }, ...xs.slice(0, -1).map((x, i) => ({ x: (x + xs[i + 1]) / 2, y: y + 1.3 * L })), { x: x0 + wales * p, y: y + 1.3 * L }];
    const d = courseD(heads, sinks, { p });
    if (c === 0 && newest === 'new') b += newStrand(d, {});
    else if ((c === 0 && newest == null) || (c === 1 && newest)) b += oldStrand(d);
    else b += fabStrand(d);
  }
  if (label) b += T(x0, y0 - 12, `FABRIC &middot; ${total} courses`, { size: 10, ls: '0.04em' });
  return b;
}

// ---- STORYBOARD B pieces: the analogy frame -----------------------------------------------------
export function analogy() {
  let b = T(12, 22, 'A CROCHET HOOK WITH A DOOR', { fill: C.petrol, size: 12, ls: '0.08em' });
  // crochet hook: a round shaft, a rounded head, and a throat cut into one side under the head
  const hx = 70, top = 92;
  b += `<path d="M${hx - 4},336 V${top + 4} Q${hx - 4},${top - 8} ${hx + 3},${top - 8} Q${hx + 9},${top - 8} ${hx + 9},${top} L${hx + 1},${top + 6} Q${hx - 1},${top + 9} ${hx + 2},${top + 12} L${hx + 4},${top + 14} V336 Z" fill="${C.ink2}"/>`;
  b += `<path d="M${hx - 14},${top + 22} Q${hx + 3},${top + 8} ${hx + 18},${top + 20}" fill="none" stroke="${C.OLD}" stroke-width="${OLD_W}"/>`;
  b += callout({ x: hx + 2, y: top + 8, tx: hx + 18, ty: top - 20, text: 'throat' });
  const col = (x, lines) => lines.map((t, i) => T(x, 360 + i * 14, t, { size: i ? 10 : 11, fill: i ? C.dim : C.ink })).join('');
  b += col(16, ['crochet hook', 'your wrist tips it', 'so the loop slides', 'off the end']);
  // latch needle: door open, door shut
  const n1 = 222, n2 = 310, ny = 104, s = 1.55;
  b += needle(n1, ny, s, { latch: 1, butt: false }) + needle(n2, ny, s, { latch: 0, butt: false });
  const e1 = latchEnd(1), e0 = latchEnd(0);
  b += callout({ x: n1 + e1.x * s + 2, y: ny + e1.y * s, tx: n1 + 18, ty: ny + 112, text: 'door\nopen' });
  b += callout({ x: n2 + e0.x * s + 3, y: ny + e0.y * s, tx: n2 + 22, ty: ny + 62, text: 'door\nshut' });
  b += col(176, ['latch needle', 'the latch is a door over', 'the hook. Nothing tips', 'it: the old loop pushes', 'it open, then shut.']);
  return { svg: b, W: 380, H: 430 };
}
// ---- STORYBOARD C: the wave — many needles, each at a different stage, butts riding the cam ----
export function waveView({ W = 760, H = 444, cam = 0.55, n = 9, title = '' } = {}) {
  const K = 210, s = 1.05, p = 72, depth = 26, L = 30, x0 = 44;
  const xs = Array.from({ length: n }, (_, i) => x0 + i * p);
  // the carriage moves right; a needle's place in its cycle is how far the cam has passed it
  const span = 6.2 * p;
  const camX = x0 + cam * (n - 1) * p + span * 0.3;
  const taus = xs.map(x => clamp((camX - x) / span));
  const carrierX = camX - span * 0.40;
  const fv = frontView({ W, H: 300, K, p, s, depth, L, xs, taus, carrierX, carrierY: 56, courses: 2, legendY: false, sinkerLabel: false, labels: { carrier: true, carrierDir: 'moving with the carriage &rarr;' } });
  let b = fv.svg;
  if (title) b += T(12, 22, title, { fill: C.petrol, size: 12, ls: '0.08em' });
  b += legend(W - 250, 22);
  // under the bed: the butts on the cam track, one per needle, joined to their needles by a faint line
  const BY0 = 330;
  b += `<rect x="0" y="${BY0 - 24}" width="${W}" height="${H - BY0 + 24}" fill="${C.raised}"/>`;
  b += T(12, BY0 - 8, 'UNDER THE BED &middot; each butt rides the cam track; the track moves with the carriage &rarr;', { size: 10, ls: '0.04em' });
  const by = tipY => BY0 + 30 + (tipY - (-6 - 66 * s)) * 0.55;
  let track = ''; for (let i = 0; i <= 160; i++) { const x = i / 160 * W, t = clamp((camX - x) / span); track += `${i ? 'L' : 'M'}${f1(x)},${f1(by(cycleState('knit', t, { K: 0, s, stitch: depth }).tipY) + 7)}`; }
  b += `<path d="${track}" fill="none" stroke="${C.petrol}" stroke-width="1.6"/>`;
  fv.N.forEach((nd, i) => {
    const y = by(nd.st.tipY);
    b += `<path d="M${nd.x},${K + 6} V${f1(y)}" stroke="${C.line}" stroke-width="1" stroke-dasharray="2 4"/>`;
    b += `<rect x="${nd.x - 6}" y="${f1(y - 6)}" width="12" height="12" rx="1.5" fill="${C.ground}" stroke="${C.ink2}" stroke-width="1.4"/>`;
    const sgn = taus[i] <= 0 ? '' : taus[i] >= 0.92 ? 'done' : String([0.1, 0.32, 0.48, 0.62, 0.74, 1.01].findIndex(b2 => taus[i] < b2) + 1);
    b += T(nd.x, H - 8, sgn || 'rest', { anchor: 'middle', size: 10.5, fill: sgn && sgn !== 'done' ? C.ink : C.dim });
  });
  return { svg: b, W, H };
}

// ---- carry-over: Animation 2, four needles on one pass, same language ------------------------
export function actionsView({ tau = 1, actions = ['knit', 'tuck', 'miss', 'knit'], W = 560, H = 400, showRuler = true } = {}) {
  const K = 250, s = 1.15, p = 104, depth = 26, L = 32;
  const xs = actions.map((_, i) => 140 + i * p);
  const taus = actions.map(() => tau);
  // the ruler: needle heights by name, shared with Animation 1
  const fv = frontView({ W, H, K, p, s, depth, L, xs, taus, actions, carrierX: tau >= 0.55 ? null : 80 + tau * 600, sinkerLabel: false, courses: 2, legendY: 44, labels: { carrier: true } });
  let b = fv.svg;
  if (showRuler) {
    const names = HEIGHT_NAMES(s), RX = 60;
    b += `<rect x="0" y="60" width="${RX + 22}" height="${K - 40}" fill="${C.ground}"/>`;
    b += `<path d="M${RX},${f1(K + names[0].y - 8)} V${K}" stroke="${C.strong}" stroke-width="1.2"/>`;
    for (const n of names) b += `<path d="M${RX - 5},${f1(K + n.y)} H${W}" stroke="${C.line}" stroke-width="1" stroke-dasharray="1 5"/>` + T(RX - 8, K + n.y + 4, n.name.replace(' (knit)', '').replace(' / miss', ''), { anchor: 'end', size: 10.5, fill: C.ink2 });
    // each needle's peak, ghosted
    actions.forEach((a, i) => {
      const peak = { knit: 0.4, tuck: 0.4, miss: 0.4 }[a];
      const ps = needleState(a, peak, { K, s, depth, L });
      if (a !== 'miss' && tau > 0.45) b += `<g opacity="0.22">${needle(xs[i], ps.crown, s, { latch: ps.latch, butt: false, stroke: C.ink2 })}</g>`;
    });
  }
  actions.forEach((a, i) => b += T(xs[i] + 6, H - 12, a.toUpperCase(), { anchor: 'middle', size: 11, fill: C.ink, ls: '0.1em' }));
  return { svg: b, W, H };
}

// ---- carry-over: Animation 3 / 6 in front view — two beds as two rows (back above, hooks down) ---
// step: 0 start; 1 loop on back needle; 2 back bed racked one needle; 3 loop on front needle 5; 4 next row knit
export function transferRows({ step = 0, W = 560, H = 400 } = {}) {
  const p = 60, x0 = 70, FK = 236, BK = 150, s = 0.62, L = 24;
  const n = 8, xs = Array.from({ length: n }, (_, i) => x0 + i * p);
  const rack = step >= 2 ? 1 : 0;
  let b = '';
  b += T(12, 22, ['TRANSFER &middot; START', '1 &middot; TO THE BACK BED', '2 &middot; RACK ONE NEEDLE', '3 &middot; BACK DOWN, ONE OVER', '4 &middot; NEXT ROW'][step], { fill: C.petrol, size: 12, ls: '0.08em' });
  b += legend(W - 250, 22, ['old', 'new']);
  // beds
  b += `<path d="M30,${BK} H${W - 10}" stroke="${C.strong}"/>` + T(W - 12, BK - 74, 'back bed', { anchor: 'end', size: 10 }) + T(W - 12, BK - 62, 'hooks point down', { anchor: 'end', size: 9.5 });
  b += `<path d="M30,${FK} H${W - 10}" stroke="${C.petrol}" stroke-dasharray="4 4"/>` + T(W - 12, H - 58, 'front bed', { anchor: 'end', size: 10 });
  // fabric under the front bed, its top course on the front needles' hooks
  const heads = (c, skip) => xs.map((x, i) => ({ x: x + 2, y: FK - 6 + c * L }));
  for (let c = 3; c >= 1; c--) {
    const sinks = [{ x: x0 - p / 2, y: FK - 6 + c * L + 1.3 * L }, ...xs.slice(0, -1).map((x, i) => ({ x: x + p / 2, y: FK - 6 + c * L + 1.3 * L })), { x: xs[n - 1] + p / 2, y: FK - 6 + c * L + 1.3 * L }];
    b += fabStrand(courseD(heads(c), sinks, { p }), { op: f1(1 - (c - 1) * 0.25) });
  }
  // the top course: mint loops on every front needle; needle 4's loop travels
  const k4 = 3;
  const topHeads = xs.map((x, i) => ({ x: x + 2, y: FK - 6 }));
  let travel = null;
  if (step === 1 || step === 2) travel = { x: xs[k4] + rack * p + 2, y: BK + 26 };
  if (step >= 3) { topHeads[k4] = { x: xs[k4 + 1] - 6, y: FK - 2 }; }
  const tSinks = [{ x: x0 - p / 2, y: FK - 6 + 1.3 * L }, ...xs.slice(0, -1).map((x, i) => ({ x: x + p / 2, y: FK - 6 + 1.3 * L })), { x: xs[n - 1] + p / 2, y: FK - 6 + 1.3 * L }];
  if (travel) {
    // the loop's legs stretch up from the fabric to the back needle
    const th = topHeads.slice(); th[k4] = travel;
    b += oldStrand(courseD(th, tSinks, { p }));
  } else b += oldStrand(courseD(topHeads, tSinks, { p }));
  if (step === 4) {
    const nh = xs.map((x, i) => i === k4 ? null : { x: x + 2, y: FK - 6 - L * 0.9 });
    const ns = [{ x: x0 - p / 2, y: FK - 6 + 0.3 * L }, ...xs.slice(0, -1).map(x => ({ x: x + p / 2, y: FK - 6 + 0.3 * L })), { x: xs[n - 1] + p / 2, y: FK - 6 + 0.3 * L }];
    b += newStrand(courseD(nh, ns, { p }));
  }
  // needles: front row points up, back row (racked) points down
  xs.forEach((x, i) => {
    b += needle(x, FK - 14, s, { latch: 0, butt: false, stroke: i === k4 && step >= 3 ? C.faint : C.ink2 });
    b += `<g transform="translate(${f1(x + rack * p + 4)},${BK + 34}) rotate(180)">${needle(0, 0, s, { latch: 0, butt: false, stroke: C.dim })}</g>`;
    b += T(x, H - 36, String(i + 1), { anchor: 'middle', size: 10 });
  });
  // route of the travelling loop
  if (step === 1) b += `<path d="M${xs[k4] - 14},${FK - 20} V${BK + 34}" stroke="${C.petrol}" stroke-width="1.4" marker-end="url(#sb-arrow)"/>`;
  if (step === 2) b += `<path d="M${xs[k4] - 10},${BK + 14} H${xs[k4] + p - 12}" stroke="${C.petrol}" stroke-width="1.4" marker-end="url(#sb-arrow)"/>`;
  if (step === 3) b += `<path d="M${xs[k4 + 1] - 22},${BK + 34} V${FK - 20}" stroke="${C.petrol}" stroke-width="1.4" marker-end="url(#sb-arrow)"/>`;
  const cap = ['each front needle holds one old loop', 'needle 4&rsquo;s loop goes up onto the back needle', 'the back bed slides one needle to the right; the loop goes with it', 'the loop comes down onto needle 5, which now holds two', 'needle 5 knits both loops as one: the fabric is one stitch narrower'][step];
  b += T(W / 2, H - 10, cap, { anchor: 'middle', size: 11, fill: C.ink });
  return { svg: `<defs><marker id="sb-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${C.petrol}"/></marker></defs>` + b, W, H };
}

// ---- carry-over: Animation 6 section, two beds, the same ruler and colours -----------------------
export function twoBedSection({ tau = 0, W = 380, H = 430, title = '' } = {}) {
  // Animation 6's own section (bedSection + sectionAt), drawn in the proposed colours
  const S = 1.15, O = { gx: 196, gy: 220, s: S, beds: 'v', latch: 1, fs: 10.5 };
  const st = sectionAt(tau, S);
  let b = T(12, 22, title, { fill: C.petrol, size: 12, ls: '0.08em' }) + T(12, 44, 'SIDE SECTION &middot; the same needle, two beds', { size: 10, ls: '0.06em' });
  b += legend(14, 64, ['old']);
  b += bedSection({ ...O, tip: { fl: st.fl, bl: st.bl }, hi: { fl: st.on === 'f', bl: st.on === 'b' } });
  const holder = st.on === 'f' ? 'fl' : 'bl', ty = st.on === 'f' ? st.fl : st.bl, spread = ty < -60 * S;
  const ly = spread ? -22 * S : ty + 20 * S, lp = bedWorld(holder, O, 0, ly);
  const ang = holder === 'fl' ? 40 : -40;
  b += `<ellipse cx="${f1(lp.x)}" cy="${f1(lp.y)}" rx="${spread ? 15 : 10}" ry="${spread ? 6 : 4.5}" fill="none" stroke="${C.OLD}" stroke-width="${OLD_W}" transform="rotate(${ang} ${f1(lp.x)} ${f1(lp.y)})"/>`;
  // the delivering needle's height, by name, next to its hook
  const name = y => Math.abs(y + 100 * S) < 1 ? 'transfer height' : Math.abs(y + 34 * S) < 1 ? 'tuck height' : Math.abs(y + 8 * S) < 1 ? 'rest' : 'moving';
  b += T(14, 92, 'FRONT NEEDLE', { size: 10, ls: '0.06em' }) + T(14, 106, name(st.fl), { size: 11, fill: st.on === 'f' ? C.petrol : C.ink2 });
  b += T(W - 14, 92, 'BACK NEEDLE', { anchor: 'end', size: 10, ls: '0.06em' }) + T(W - 14, 106, name(st.bl), { anchor: 'end', size: 11, fill: st.on === 'b' ? C.petrol : C.ink2 });
  if (spread) b += callout({ x: lp.x - 12, y: lp.y + 4, tx: 14, ty: 150, text: 'old loop spread open\nover the transfer spring' });
  b += T(W / 2, H - 12, st.on === 'f' ? 'the old loop is on the front needle' : 'the old loop is on the back needle', { anchor: 'middle', size: 11, fill: C.ink });
  return { svg: b, W, H };
}

// ---- carry-over: Animation 7, a zoom on the join ----------------------------------------------
export function joinZoom({ W = 560, H = 360 } = {}) {
  const p = 42, rows = { bu: 70, bl: 128, fl: 214, fu: 272 }, x0 = 108;
  let b = T(12, 22, 'ZOOM &middot; THE UNDERARM JOIN, ONE LOOP AT A TIME', { fill: C.petrol, size: 12, ls: '0.08em' });
  b += legend(W - 250, 44, ['old']);
  const lab = { bu: 'back upper', bl: 'back lower', fl: 'front lower', fu: 'front upper' };
  for (const [k, y] of Object.entries(rows)) {
    b += `<path d="M${x0 - 10},${y} H${W - 20}" stroke="${k[1] === 'u' ? C.petrol : C.strong}"${k[1] === 'u' ? ' stroke-dasharray="4 3"' : ''}/>` + T(x0 - 14, y + 4, lab[k], { anchor: 'end', size: 10 });
    for (let i = 0; i < 10; i++) b += `<circle cx="${x0 + 12 + i * p}" cy="${y}" r="4" fill="${C.ground}" stroke="${C.dim}"/>`;
  }
  // sleeve edge (B, dashed identity outline) and body edge (A, solid) on the lower beds
  const lp = (x, y, dashed) => `<ellipse cx="${x}" cy="${y + 12}" rx="11" ry="5" fill="none" stroke="${C.OLD}" stroke-width="2.6"${dashed ? ' stroke-dasharray="5 3"' : ''}/>`;
  for (let i = 0; i < 4; i++) b += lp(x0 + 12 + i * p, rows.fl, true) + lp(x0 + 12 + i * p, rows.bl - 24, true);
  for (let i = 6; i < 10; i++) b += lp(x0 + 12 + i * p, rows.fl, false) + lp(x0 + 12 + i * p, rows.bl - 24, false);
  // the travelling edge loop: lower -> upper (parked) -> rack -> lower, next to the body
  const a = x0 + 12 + 3 * p, c = x0 + 12 + 5 * p;
  b += lp(a, rows.fu, true) + `<path d="M${a},${rows.fl + 20} V${rows.fu - 2}" stroke="${C.petrol}" stroke-width="1.4" marker-end="url(#sb-arrow2)"/>`;
  b += `<path d="M${a + 10},${rows.fu + 26} H${c - 10}" stroke="${C.petrol}" stroke-width="1.4" marker-end="url(#sb-arrow2)"/>` + T((a + c) / 2, rows.fu + 42, 'racked while parked', { anchor: 'middle', size: 10 });
  b += `<path d="M${c},${rows.fu - 2} V${rows.fl + 22}" stroke="${C.petrol}" stroke-width="1.4" stroke-dasharray="3 3" marker-end="url(#sb-arrow2)"/>`;
  b += T(x0 + 12 + 1.5 * p, rows.bl + 54, 'B &middot; sleeve edge (dashed)', { anchor: 'middle', size: 10.5, fill: C.ink }) + T(x0 + 12 + 7.5 * p, rows.bl + 54, 'A &middot; body edge (solid)', { anchor: 'middle', size: 10.5, fill: C.ink });
  b += T(W / 2, H - 10, 'the sleeve&rsquo;s edge loop parks on an upper bed, racks across, lands by the body', { anchor: 'middle', size: 10.5, fill: C.ink });
  return { svg: `<defs><marker id="sb-arrow2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${C.petrol}"/></marker></defs>` + b, W, H };
}

// ---- mounting: <svg data-sb="name"> gets the frame registered under that name ----------------
const FRAMES = {};
export const register = (name, fn) => { FRAMES[name] = fn; };
export function mountAll(root) {
  for (const el of root.querySelectorAll('svg[data-sb]')) {
    const fn = FRAMES[el.dataset.sb];
    if (!fn) { el.outerHTML = `<p class="sb-missing">missing frame ${el.dataset.sb}</p>`; continue; }
    const r = fn();
    el.setAttribute('viewBox', `0 0 ${r.W} ${r.H}`);
    el.innerHTML = r.svg;
  }
}
