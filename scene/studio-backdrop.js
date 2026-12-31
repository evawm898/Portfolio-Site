// scene/studio-backdrop.js — everything in scene 4 that never moves: the street
// beyond the glass, and the room. Each is drawn once per resize onto a canvas
// of its own, with the rain on a third between them (studio-rain.js), so the
// room's canvas is OPEN where the glass is.
//
// The architecture is the real bay's, measured off its photograph. The
// woodwork is white paint: it is drawn as light masses and told by its shadows
// and quirks, never by a dark outline round it.

import { ROOM, offsetPath, bayOffset, wallPlan, FURNITURE, ART } from './studio-room.js';
import { PALETTE, rgbOf, streamFor, stroke, line, mass, curvedMass, polyPath, proj, hull } from './studio-paint.js';

const lerp = (a, b, t) => a + (b - a) * t;
const quad = (view, a, b, y0, y1) => proj(view, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]]);

// THE FACETS, each with its own frame: t along it from its middle, y up, `out`
// from the wall into the room.
export const FACETS = [0, 1, 2].map((i) => {
  const a = ROOM.bay[i], b = ROOM.bay[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [u[1], -u[0]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return { i, a, b, L, at: (t, y, out = 0) => [m[0] + u[0] * t + n[0] * out, y, m[1] + u[1] * t + n[1] * out] };
});
const GLASS_OUT = -5;    // the glass stands back in its frame
/** The four corners of a facet's glass opening, in the world. */
export const glassCorners = (F) => {
  const { glass: g, y0, y1 } = ROOM.win;
  return [F.at(-g, y0, GLASS_OUT), F.at(g, y0, GLASS_OUT), F.at(g, y1, GLASS_OUT), F.at(-g, y1, GLASS_OUT)];
};

// ---------------------------------------------------------- beyond the glass --
// A row of brownstones under a pale wet sky, and a maple between us and them.
// The rain takes the contrast out of all of it.
const STREET_Z = 1400, TREE_Z = 950;
// THE STREETLIGHTS: where each lamp hangs, and how big its light is from here. One
// is across the way, outside the window with no curtain; one is down the street.
// By day they are posts.
export const POSTS = [{ x: 205, y: 300, z: 1180, size: 1 }, { x: -30, y: 292, z: 2100, size: 0.62 }];
/** The houses over the way: where each stands, how wide, how high its cornice. */
const houses = () => {
  const r = streamFor('street'), out = [];
  for (let x = -760, h = 0; x < 760; h++) { const w = 215 + r() * 40, top = 236 + r() * 46; out.push({ x, w, top, h }); x += w; }
  return out;
};
export function drawStreet(ctx, view) {
  ctx.fillStyle = PALETTE.sky;
  ctx.fillRect(0, 0, view.w, view.h);
  const S = (x, y) => view.p(x, y, STREET_Z), k = view.scaleAt(STREET_Z);
  const rect = (x0, y0, x1, y1, key, name, edge = 1.2) => mass(ctx, [S(x0, y0), S(x1, y0), S(x1, y1), S(x0, y1)], PALETTE[key], name, edge);
  for (const { x, w, top, h } of houses()) {
    const body = h % 2 ? 'brick' : 'stone';
    rect(x, -400, x + w, top, body, `house${h}`);
    // a mansard with its dormers, over a cornice
    mass(ctx, [S(x + 3, top), S(x + w - 3, top), S(x + w - 14, top + 74), S(x + 14, top + 74)], PALETTE.roof, `roof${h}`, 1);
    stroke(ctx, [S(x - 3, top), S(x + w + 3, top)], 9 * k, PALETTE.brickShade, `cornice${h}`);
    stroke(ctx, [S(x - 3, top + 6), S(x + w + 3, top + 6)], 4 * k, PALETTE.paper, `corniceLit${h}`);
    for (const f of [0.28, 0.72]) {
      const cx = x + w * f;
      rect(cx - 17, top + 14, cx + 17, top + 56, 'stone', `dormer${h}${f}`, 0.8);
      rect(cx - 11, top + 16, cx + 11, top + 48, 'pane', `dpane${h}${f}`, 0);
      for (let s = 0; s < 2; s++) {
        const y0 = top - 128 - s * 176;
        rect(cx - 30, y0 - 6, cx + 30, y0 + 98, s ? 'stone' : 'brickShade', `surround${h}${f}${s}`, 0.8);
        rect(cx - 23, y0, cx + 23, y0 + 90, 'pane', `pane${h}${f}${s}`, 0);
        rect(cx - 23, y0 + 46, cx + 23, y0 + 90, 'paneLit', `lit${h}${f}${s}`, 0);
        stroke(ctx, [S(cx - 34, y0 - 5), S(cx + 34, y0 - 5)], 6 * k, PALETTE.paper, `sill${h}${f}${s}`);
      }
    }
    stroke(ctx, [S(x, -400), S(x, top)], 1.4, PALETTE.brickShade, `party${h}`);
  }
  POSTS.forEach((L, i) => {
    const Q = (x, y) => view.p(L.x + x, L.y + y, L.z), q = view.scaleAt(L.z);
    stroke(ctx, [Q(26, -700), Q(26, -20), Q(20, 8), Q(4, 12)], 7 * q, PALETTE.line, `post${i}`, { vary: 0.1 });
    mass(ctx, [Q(-13, 0), Q(13, 0), Q(6, 13), Q(-6, 13)], PALETTE.line, `postLamp${i}`, 1);
  });
  drawTree(ctx, view);
}

// THE STREET IN THE HOUR'S LIGHT: its paint, multiplied by the light outside;
// then what shines — some of the windows over the way (`panes`, kept as paint of
// their own), and the lamps on their posts, blooming in the wet air.
const css = (rgb, k = 1) => `rgb(${rgb.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
const lit = (h, k, s) => (h * 5 + k * 3 + s * 2) % 7 < 3;
export function drawPanes(ctx, view) {
  ctx.clearRect(0, 0, view.w, view.h);
  const S = (x, y) => view.p(x, y, STREET_Z), k = view.scaleAt(STREET_Z);
  for (const { x, w, top, h } of houses()) [0.28, 0.72].forEach((f, n) => {
    for (let s = 0; s < 2; s++) if (lit(h, n, s)) {
      const cx = x + w * f, y0 = top - 128 - s * 176, name = `lit${h}${n}${s}`, blind = 34 * ((h + n + s) % 3) / 2;
      const box = (a, b, c, d, key, id) => mass(ctx, [S(cx + a, y0 + b), S(cx + c, y0 + b), S(cx + c, y0 + d), S(cx + a, y0 + d)], PALETTE[key], name + id, 0.8);
      box(-23, 0, 23, 90, 'lampWarm', '');
      if (blind) box(-23, 90 - blind, 23, 90, 'shadeSide', 'blind');
      for (const q of [[[0, 0], [0, 90]], [[-23, 45], [23, 45]]]) stroke(ctx, q.map(([a, b]) => S(cx + a, y0 + b)), 3.4 * k, PALETTE.brickShade, name + q[0][0], { vary: 0.1 });
    }
  });
  // the maple stands in front of them
  ctx.globalCompositeOperation = 'destination-out';
  drawTree(ctx, view);
  ctx.globalCompositeOperation = 'source-over';
}
export function lightStreet(ctx, view, paint, light, panes) {
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(paint, 0, 0, view.w, view.h);
  if (light.mix.day < 1) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = css(light.street, 255); ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = css(light.streetLift); ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalCompositeOperation = 'source-over';
    if (panes) { ctx.globalAlpha = light.panes * 0.64; ctx.drawImage(panes, 0, 0, view.w, view.h); ctx.globalAlpha = 1; }
    for (const L of POSTS) halo(ctx, view.p(L.x, L.y, L.z), 250 * view.scaleAt(1180) * L.size, light.post, [[0, 1], [0.045, 1], [0.09, 0.42], [0.3, 0.16], [1, 0]]);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** A round of warm light added to what is there. `stops` are [how far, how much]. */
export function halo(ctx, c, r, strength, stops, rgb = LAMP_RGB) {
  if (!(strength > 0.004)) return;
  const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
  for (const [t, a] of stops) g.addColorStop(t, `rgba(${rgb.join(',')}, ${(a * strength).toFixed(4)})`);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(c.x - r, c.y - r, 2 * r, 2 * r);
  ctx.globalCompositeOperation = 'source-over';
}
const LAMP_RGB = rgbOf(PALETTE.lampWarm);

// THE ROOM IN THE HOUR'S LIGHT: its paint, multiplied by the map of what reaches
// each part of it, lifted off black, and cut back to the paint's own shape so
// the windows stay open. `map` is a small canvas the hour has been mixed on.
export function lightRoom(ctx, view, paint, map, light, lamps) {
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(paint, 0, 0, view.w, view.h);
  if (map) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(map.canvas, 0.5, 0.5, map.w - 1, map.h - 1, 0, 0, (map.w - 1) * map.step, (map.h - 1) * map.step);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = css(light.lift); ctx.fillRect(0, 0, view.w, view.h);
    // the air round each lit shade
    for (const L of lamps) halo(ctx, view.p(L.x, L.y, L.z), 62 * view.scaleAt(L.z), light.on * 0.34, [[0, 1], [0.35, 0.5], [1, 0]]);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(paint, 0, 0, view.w, view.h);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// THE MAPLE: boughs, then leaves laid in clumps along them, each leaf one short
// dab of the brush, dark clumps first and the light ones last.
function drawTree(ctx, view) {
  const T = (x, y) => view.p(x, y, TREE_Z), k = view.scaleAt(TREE_Z);
  const boughs = [
    [[-96, -420], [-84, -160], [-52, 20], [-8, 150], [30, 270], [58, 400]],
    [[-26, -90], [-90, 10], [-165, 80], [-260, 130], [-330, 190]],
    [[-14, 10], [60, 70], [140, 95], [230, 150], [320, 165]],
    [[4, 100], [-50, 170], [-105, 240], [-130, 330]],
    [[24, 170], [90, 225], [160, 262], [205, 330]],
    [[-22, -120], [70, -60], [170, -35], [270, 10], [360, 20]],
    [[-120, 48], [-190, 30], [-270, 45], [-360, 30]],
  ];
  boughs.forEach((B, i) => stroke(ctx, B.map(q => T(q[0], q[1])), (i ? 4.6 : 10) * k, PALETTE.bough, `bough${i}`, { vary: 0.3 }));
  const r = streamFor('leaves');
  const clumps = [];
  for (const B of boughs) for (let s = 1; s < B.length; s++) for (let j = 0; j < 3; j++) {
    const t = r(), a = B[s - 1], b = B[s];
    clumps.push([lerp(a[0], b[0], t) + (r() - 0.5) * 46, lerp(a[1], b[1], t) + 8 + r() * 34, 22 + r() * 24]);
  }
  // the hedge of tops below us
  for (let x = -420; x <= 420; x += 44) clumps.push([x + (r() - 0.5) * 30, -28 + r() * 42, 34 + r() * 20]);
  const tones = [['leafShade', 0.55, -0.18], ['leaf', 1.1, 0], ['leafLight', 0.85, 0.2], ['leafPale', 0.4, 0.34]];
  let id = 0;
  for (const [key, many, lift] of tones) for (const [cx, cy, R] of clumps) {
    const n = Math.round(many * R * 0.95);
    for (let j = 0; j < n; j++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d * 1.25, y = cy + (Math.sin(a) * 0.72 + lift) * d + lift * R * 0.4;
      const len = 3.4 + r() * 5, dir = -0.5 + (r() - 0.5) * 1.6, c = Math.cos(dir) * len, s = Math.sin(dir) * len;
      stroke(ctx, [T(x - c / 2, y - s / 2), T(x + c * 0.1, y + 0.9), T(x + c / 2, y + s / 2)], (2.2 + r() * 1.9) * k, PALETTE[key], `leaf${id++}`, { vary: 0.3 });
    }
  }
}

// ------------------------------------------------------------------ the room --
export function drawRoom(ctx, view) {
  ctx.clearRect(0, 0, view.w, view.h);
  const { ceilY } = ROOM;
  const plan = wallPlan();
  mass(ctx, proj(view, plan.map(([x, z]) => [x, ceilY, z])), PALETTE.ceiling, 'ceiling', 0);
  // from the bay forward, each length of wall with everything fixed to it
  const segs = [4, 3, 5, 2, 6, 1, 7, 0, 8];
  const tone = { 4: 'wallBack', 3: 'wallBack', 5: 'wallBack', 2: 'wallLit', 6: 'wallLit', 1: 'wallBack', 7: 'wallBack', 0: 'wall', 8: 'wall' };
  drawFloor(ctx, view, plan);
  for (const s of segs) {
    const a = plan[s], b = plan[s + 1];
    mass(ctx, quad(view, a, b, 0, ceilY), PALETTE[tone[s]], `wall${s}`, 1.5);
  }
  // the walls are left clean, as they are; only the cornice shades them
  ctx.save();
  ctx.globalAlpha = 0.3;
  line(ctx, view, [[-200, 295, -40], [-200, 295, 380]], 26, PALETTE.trimDeep, 'under-1', { vary: 0.08 });
  line(ctx, view, [[200, 295, -40], [200, 295, 380]], 26, PALETTE.trimDeep, 'under1', { vary: 0.08 });
  ctx.restore();
  for (const F of [FACETS[1], FACETS[0], FACETS[2]]) drawFacet(ctx, view, F);
  for (const s of segs) { drawCrown(ctx, view, plan, s); drawHeater(ctx, view, plan, s); }
  // the arrises: the opening's two edges catch the light, the inner turns are quiet
  for (const sg of [-1, 1]) {
    line(ctx, view, [[sg * 139, 20, 380], [sg * 139, 300, 380]], 2.4, PALETTE.paper, `arris${sg}`);
    line(ctx, view, [[sg * 139.6, 20, 380], [sg * 139.6, 300, 380]], 1, PALETTE.lineSoft, `arrisLine${sg}`);
    line(ctx, view, [[sg * 139, 60, 419], [sg * 139, 300, 419]], 1.1, PALETTE.lineSoft, `turn${sg}`);
    line(ctx, view, [[sg * 54, 279, 477], [sg * 54, 300, 477]], 1, PALETTE.lineSoft, `turnIn${sg}`);
    line(ctx, view, [[sg * 200, 20, 380], [sg * 200, 300, 380]], 1.6, PALETTE.trimDeep, `corner${sg}`);
  }
  for (const piece of ART) drawPiece(ctx, view, piece);
  drawSill(ctx, view);
  drawCurtains(ctx, view);
  drawShadows(ctx, view);
}

// THE CORNICE: a flat fascia, a bead, a cove and a stepped top, run round every
// wall and mitred at every corner. [out from the wall, height, tone of the face
// below this point].
const CROWN = [
  [2.6, 300, null], [2.6, 306.4, 'paper'], [4.6, 307, 'trimDeep'], [5.2, 309.4, 'paper'], [6, 310, 'trimDeep'],
  [8.2, 313.6, 'trimShade'], [13, 316.4, 'ceiling'], [16, 316.8, 'trimDeep'], [16, 318.6, 'paper'], [20.4, 320.2, 'trimShade'], [23, 322, 'paper'],
];
function drawCrown(ctx, view, plan, s) {
  const rows = CROWN.map(([out, y]) => { const P = offsetPath(plan, out); return [P[s], P[s + 1], y]; });
  for (let i = 1; i < rows.length; i++) {
    const [a0, b0, y0] = rows[i - 1], [a1, b1, y1] = rows[i];
    mass(ctx, proj(view, [[a0[0], y0, a0[1]], [b0[0], y0, b0[1]], [b1[0], y1, b1[1]], [a1[0], y1, a1[1]]]), PALETTE[CROWN[i][2]], `crown${s}:${i}`, 0.6);
  }
  const rule = (i, w, key) => line(ctx, view, [[rows[i][0][0], rows[i][2], rows[i][0][1]], [rows[i][1][0], rows[i][2], rows[i][1][1]]], w, PALETTE[key], `crownRule${s}:${i}`);
  rule(0, 1.5, 'line'); rule(1, 1, 'lineSoft'); rule(4, 1.1, 'line'); rule(7, 1, 'line'); rule(10, 1.2, 'lineSoft');
}

// THE BASEBOARD RADIATOR: a white box with a dark slot along its top and the
// dark of the gap beneath it.
function drawHeater(ctx, view, plan, s) {
  const F = offsetPath(plan, 7), T = offsetPath(plan, 5), a = F[s], b = F[s + 1], h = ROOM.heaterY;
  mass(ctx, proj(view, [[plan[s][0], h, plan[s][1]], [plan[s + 1][0], h, plan[s + 1][1]], [b[0], h - 2.4, b[1]], [a[0], h - 2.4, a[1]]]), PALETTE.paper, `heaterTop${s}`, 0.8);
  mass(ctx, quad(view, a, b, 0, h - 2.4), PALETTE.trimShade, `heater${s}`, 0.8);
  mass(ctx, quad(view, a, b, 3.4, h - 6.4), PALETTE.ceiling, `heaterFace${s}`, 0.8);
  line(ctx, view, [[a[0], h - 4.4, a[1]], [b[0], h - 4.4, b[1]]], 2.4, PALETTE.slot, `slot${s}`, { vary: 0.28 });
  line(ctx, view, [[T[s][0], h, T[s][1]], [T[s + 1][0], h, T[s + 1][1]]], 0.9, PALETTE.lineSoft, `heaterLip${s}`);
  line(ctx, view, [[a[0], 1.2, a[1]], [b[0], 1.2, b[1]]], 2.6, PALETTE.slot, `heaterFoot${s}`, { vary: 0.3 });
  // the cap at each joint
  if (s >= 2 && s <= 5) for (const end of [b]) line(ctx, view, [[end[0], 1, end[1]], [end[0], h - 2, end[1]]], 5, PALETTE.paper, `cap${s}`);
}

// ONE FACET: its casing, its window, the panel under it.
function drawFacet(ctx, view, F) {
  const { glass: g, casing: c, y0, y1, meet, head } = ROOM.win;
  const P = (t, y, out = 0) => view.p(...F.at(t, y, out));
  const box = (t0, yy0, t1, yy1, out, key, name, edge = 0.8) => mass(ctx, [P(t0, yy0, out), P(t1, yy0, out), P(t1, yy1, out), P(t0, yy1, out)], PALETTE[key], name, edge);
  const L = (t0, yy0, t1, yy1, out, w, key, name, o) => stroke(ctx, [P(t0, yy0, out), P(t1, yy1, out)], w, PALETTE[key], name, o);
  const id = `f${F.i}`;
  const half = F.L / 2;
  // the dado below the window, painted like the casing
  box(-half, 0, half, 62, 0, 'trimShade', `${id}dado`);
  // the casing: two moulded uprights and a deeper head
  const o = g + c;
  box(-o, 20, o, head - 6, 2, 'paper', `${id}casing`);
  box(-o - 2, y1, o + 2, head, 4, 'paper', `${id}head`);
  L(-o - 2, head, o + 2, head, 4, 1.4, 'line', `${id}headTop`);
  L(-o - 2, head - 4, o + 2, head - 4, 4, 0.9, 'lineSoft', `${id}headMid`);
  L(-o - 1, y1 + 1.5, o + 1, y1 + 1.5, 4, 1.8, 'trimDeep', `${id}headFoot`);
  for (const sg of [-1, 1]) {
    L(sg * o, 24, sg * o, y1, 2, 1.2, 'lineSoft', `${id}casOut${sg}`);
    L(sg * (o - 3), 62, sg * (o - 3), y1, 2, 1.6, 'trimShade', `${id}casQ${sg}`);
    L(sg * (o - 6), 62, sg * (o - 6), y1, 2, 0.9, 'lineSoft', `${id}casR${sg}`);
    L(sg * (g + 1.2), y0, sg * (g + 1.2), y1, 1, 1.8, 'trimDeep', `${id}jamb${sg}`);
  }
  // the opening is OPEN: the street and the rain are behind this canvas. What
  // is inside it — jambs, sashes, blind — is seen only through it
  const open = [P(-g, y0, 1), P(g, y0, 1), P(g, y1, 1), P(-g, y1, 1)];
  ctx.save();
  polyPath(ctx, open);
  ctx.clip();
  ctx.clearRect(0, 0, view.w, view.h);
  for (const sg of [-1, 1]) mass(ctx, [P(sg * g, y0, 1), P(sg * g, y1, 1), P(sg * g, y1, GLASS_OUT), P(sg * g, y0, GLASS_OUT)], PALETTE.trimDeep, `${id}reveal${sg}`, 0);
  mass(ctx, [P(-g, y0, 1), P(g, y0, 1), P(g, y0, GLASS_OUT), P(-g, y0, GLASS_OUT)], PALETTE.paper, `${id}stool`, 0);
  // two sashes, each a white-painted frame with the dark storm frame showing
  // inside it; the upper stands behind the lower
  const sash = (yy0, yy1, out, name, st) => {
    const d = 1.7;
    for (const sg of [-1, 1]) L(sg * (g - st - d * 0.5), yy0 + 2, sg * (g - st - d * 0.5), yy1 - 2, out - 1, d * view.scaleAt(470), 'sash', `${name}dk${sg}`, { vary: 0.14 });
    L(-g + st, yy1 - st - d * 0.5, g - st, yy1 - st - d * 0.5, out - 1, d * view.scaleAt(470), 'sash', `${name}dkT`, { vary: 0.14 });
    for (const sg of [-1, 1]) box(sg * g, yy0, sg * (g - st), yy1, out, sg < 0 ? 'trimShade' : 'paper', `${name}st${sg}`, 0.6);
    box(-g, yy1 - st, g, yy1, out, 'paper', `${name}top`, 0.6);
    box(-g, yy0, g, yy0 + st, out, 'paper', `${name}bot`, 0.6);
    for (const sg of [-1, 1]) L(sg * (g - st), yy0 + st, sg * (g - st), yy1 - st, out, 0.9, 'line', `${name}in${sg}`);
    L(-g + st, yy0 + st, g - st, yy0 + st, out, 0.9, 'line', `${name}inB`);
  };
  sash(meet - 3, y1, -4, `${id}up`, 3.4);
  sash(y0, meet + 3, -1, `${id}lo`, 4);
  L(-g, meet + 3, g, meet + 3, -1, 1.3, 'line', `${id}meetTop`);
  L(-g, meet - 1.6, g, meet - 1.6, -1, 1.7, 'sash', `${id}meetDark`, { vary: 0.16 });
  L(-g, y0 + 0.6, g, y0 + 0.6, -1, 1.6, 'slot', `${id}sashFoot`);
  L(-2.4, meet + 4.2, 2.4, meet + 4.2, -1, 2.2, 'line', `${id}latch`);
  // the blind, drawn up under the head
  if (F.i > 0) box(-g, y1 - 14, g, y1, 0.4, 'trimShade', `${id}blind`, 0);
  if (F.i > 0) for (let k = 0; k < 6; k++) {
    const y = y1 - 1.5 - k * 2.2;
    L(-g + 0.6, y, g - 0.6, y, 0.5, 3.1, k % 2 ? 'trimShade' : 'ceiling', `${id}slat${k}`, { vary: 0.1 });
    L(-g + 0.6, y - 1, g - 0.6, y - 1, 0.5, 0.9, k > 4 ? 'sash' : 'line', `${id}slatLine${k}`, { vary: 0.2 });
  }
  ctx.restore();
  // the raised panel under the sill: a moulding round a field, lit from above
  const p0 = -half + 9, p1 = half - 9, q0 = 26, q1 = 51;
  box(p0, q0, p1, q1, 1, 'paper', `${id}panel`);
  box(p0 + 3, q0 + 3, p1 - 3, q1 - 3, 0.4, 'trimShade', `${id}field`);
  const ring = (d, w, key, nm) => {
    L(p0 + d, q0 + d, p1 - d, q0 + d, 1, w, key, `${id}${nm}b`); L(p0 + d, q1 - d, p1 - d, q1 - d, 1, w, key, `${id}${nm}t`);
    L(p0 + d, q0 + d, p0 + d, q1 - d, 1, w, key, `${id}${nm}l`); L(p1 - d, q0 + d, p1 - d, q1 - d, 1, w, key, `${id}${nm}r`);
  };
  ring(0, 1.1, 'lineSoft', 'pOut');
  ring(3, 1.1, 'line', 'pIn');
}

// A FRAMED PIECE on a side wall: its shadow, the frame, the mat, and a few
// strokes that suggest something and stop there.
function drawPiece(ctx, view, { id, wall, z: [z0, z1], y: [y0, y1], frame, mat, idea }) {
  const at = (z, y, out) => view.p(wall * (ROOM.halfW - out), y, z), F = 2.2;
  const rect = (d, out, key, name, edge = 0.8) => mass(ctx, [at(z0 + d, y0 + d, out), at(z1 - d, y0 + d, out), at(z1 - d, y1 - d, out), at(z0 + d, y1 - d, out)], PALETTE[key], `${id}${name}`, edge);
  const s = view.scaleAt((z0 + z1) / 2);
  ctx.save(); ctx.globalAlpha = 0.34;
  stroke(ctx, [at(z0 + 1, y0 - 1.6, 0), at(z1 - 1, y0 - 1.6, 0)], s * 2.6, PALETTE.trimDeep, `${id}cast`, { vary: 0.2 });
  ctx.restore();
  // the frame stands out from the wall: its near side, then its face
  mass(ctx, [at(z0, y0, 0), at(z0, y1, 0), at(z0, y1, F), at(z0, y0, F)], PALETTE[frame === 'gilt' ? 'oakLine' : 'woodDarkSide'], `${id}edge`, 0);
  rect(0, F, frame, 'frame');
  const m = 2.4;
  rect(m, F * 0.6, 'paper', 'mat', 0.6);
  stroke(ctx, [at(z0 + 0.8, y1 - 0.7, F), at(z1 - 0.8, y1 - 0.7, F)], Math.max(0.8, s * 0.5), PALETTE[frame === 'gilt' ? 'gleam' : 'woodLight'], `${id}lit`, { vary: 0.4 });
  stroke(ctx, [at(z0 + m, y1 - m, F), at(z1 - m, y1 - m, F)], 1, PALETTE.line, `${id}in`);
  // the picture: `u` and `v` run 0 to 1 across it and up it
  const d = m + mat, P = (u, v) => at(z0 + d + (z1 - z0 - 2 * d) * u, y0 + d + (y1 - y0 - 2 * d) * v, F * 0.6);
  const block = (pts, key, name) => curvedMass(ctx, pts.map(([u, v]) => P(u, v)), PALETTE[key], `${id}${name}`, 1);
  const dab = (pts, w, key, name, o) => stroke(ctx, pts.map(([u, v]) => P(u, v)), Math.max(0.9, w * s), PALETTE[key], `${id}${name}`, { vary: 0.4, ...o });
  if (idea === 'hills') {
    block([[0, 0], [1, 0], [1, 1], [0, 1]], 'leafPale', 'sky');
    block([[0, 0], [1, 0], [1, 0.42], [0.72, 0.56], [0.45, 0.4], [0.2, 0.5], [0, 0.36]], 'leaf', 'far');
    block([[0, 0], [1, 0], [1, 0.2], [0.6, 0.32], [0.3, 0.2], [0, 0.26]], 'leafShade', 'near');
    dab([[0.1, 0.78], [0.5, 0.82], [0.84, 0.76]], 1.6, 'paper', 'cloud');
  } else if (idea === 'stem') {
    block([[0, 0], [1, 0], [1, 1], [0, 1]], 'linen', 'ground');
    dab([[0.46, 0.04], [0.5, 0.4], [0.58, 0.7], [0.54, 0.92]], 0.8, 'leafShade', 'stem');
    for (const [k, u, v, a] of [[0, 0.5, 0.36, -1], [1, 0.54, 0.52, 1], [2, 0.58, 0.68, -1], [3, 0.56, 0.84, 1]]) dab([[u, v], [u + a * 0.16, v + 0.09], [u + a * 0.3, v + 0.07]], 2.4, k % 2 ? 'leaf' : 'leafShade', `leaf${k}`);
  } else if (idea === 'vessel') {
    block([[0, 0], [1, 0], [1, 1], [0, 1]], 'brick', 'ground');
    block([[0, 0], [1, 0], [1, 0.3], [0, 0.26]], 'uphLight', 'table');
    block([[0.34, 0.18], [0.66, 0.18], [0.76, 0.42], [0.62, 0.62], [0.58, 0.8], [0.42, 0.8], [0.38, 0.62], [0.24, 0.42]], 'uph', 'pot');
    dab([[0.34, 0.5], [0.3, 0.4], [0.36, 0.26]], 0.9, 'shadeLight', 'gleam');
  } else if (idea === 'blocks') {
    block([[0, 0], [1, 0], [1, 1], [0, 1]], 'linen', 'ground');
    block([[0.08, 0.12], [0.5, 0.1], [0.5, 0.62], [0.1, 0.6]], 'inlay', 'a');
    block([[0.56, 0.3], [0.92, 0.3], [0.9, 0.9], [0.55, 0.88]], 'gleamGreen', 'b');
    block([[0.3, 0.7], [0.5, 0.7], [0.5, 0.92], [0.3, 0.9]], 'sash', 'c');
  } else if (idea === 'water') {
    block([[0, 0], [1, 0], [1, 1], [0, 1]], 'roof', 'sky');
    block([[0, 0], [1, 0], [1, 0.46], [0, 0.48]], 'rain', 'sea');
    for (let k = 0; k < 4; k++) dab([[0.12 + 0.13 * k, 0.12 + 0.08 * k], [0.4 + 0.1 * k, 0.13 + 0.08 * k], [0.58 + 0.1 * k, 0.11 + 0.08 * k]], 0.8, 'paper', `wave${k}`);
    dab([[0.62, 0.5], [0.66, 0.66]], 1.1, 'paper', 'sail');
  } else {
    block([[0, 0], [1, 0], [1, 1], [0, 1]], 'gleam', 'ground');
    dab([[0.04, 0.2], [0.4, 0.44], [0.7, 0.62], [0.96, 0.88]], 1.1, 'inlay', 'bough');
    dab([[0.4, 0.44], [0.44, 0.7], [0.36, 0.86]], 0.7, 'inlay', 'twig');
    for (const [k, u, v] of [[0, 0.36, 0.84], [1, 0.56, 0.66], [2, 0.74, 0.76], [3, 0.24, 0.4], [4, 0.88, 0.7]]) dab([[u - 0.05, v], [u + 0.06, v + 0.03]], 2.6, 'uphLight', `bud${k}`);
  }
}

// THE SILL: a thin board, its shadow on the panels under it.
function drawSill(ctx, view) {
  const { bay, openX: X, sillDepth: D, sillThick: T, sillY: y } = ROOM;
  const inner = bayOffset(D);
  const cut = (p, q, x) => [x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])];
  const front = [cut(inner[0], inner[1], -X), inner[1], inner[2], cut(inner[3], inner[2], X)];
  const at = (P, yy) => P.map(([x, z]) => [x, yy, z]);
  ctx.save(); ctx.globalAlpha = 0.5;
  line(ctx, view, at(front, y - T - 3.2), 9, PALETTE.trimDeep, 'sillShade', { vary: 0.12 });
  ctx.restore();
  mass(ctx, proj(view, [...at(bay, y), ...at(front, y).reverse()]), PALETTE.paper, 'sillTop', 0);
  for (let i = 0; i < 3; i++) mass(ctx, quad(view, front[i], front[i + 1], y - T, y), PALETTE[i === 1 ? 'ceiling' : 'trimShade'], `nosing${i}`, 0.8);
  line(ctx, view, at(front, y), 1.1, PALETTE.lineSoft, 'sillEdge');
  line(ctx, view, at(front, y - T), 1.9, PALETTE.line, 'sillFoot', { vary: 0.26 });
  line(ctx, view, at(bay, y + 0.4), 1.2, PALETTE.trimDeep, 'sillBack');
}

// THE CURTAINS, as they hang in the photograph: one straight panel over the
// outer half of the left window; one across the corner, tied back; one on the
// right of the middle window, tied back. The right-hand window has none.
//
// A curtain is a set of FOLDS. Each runs from its place on the rod down to its
// place in the gather, and on to its place in the hem; `u` is distance along
// the bay's wall from the middle of the middle facet.
function drawCurtains(ctx, view) {
  const rail = offsetPath(ROOM.bay, 6), s0 = [0], N = rail.length;
  for (let i = 1; i < N; i++) s0.push(s0[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][1] - rail[i - 1][1]));
  const mid = (s0[1] + s0[2]) / 2;
  const hang = (u, y, out = 0) => {
    const s = u + mid;
    let i = 1; while (i < N - 1 && s > s0[i]) i++;
    const t = (s - s0[i - 1]) / (s0[i] - s0[i - 1]);
    const p = [lerp(rail[i - 1][0], rail[i][0], t), lerp(rail[i - 1][1], rail[i][1], t)];
    return view.p(p[0], y, p[1] - out);
  };
  const TOP = 278, HEM = 62.5;
  const bez = (a, b, c, d, t) => { const q = 1 - t; return q * q * q * a + 3 * q * q * t * b + 3 * q * t * t * c + t * t * t * d; };
  const curtain = (id, u0, u1, tie, n) => {
    const r = streamFor(`curtain${id}`);
    const fold = (f, steps = 26) => {
      const top = lerp(u0, u1, f), out = [];
      if (!tie) {
        for (let k = 0; k <= steps; k++) { const t = k / steps; out.push([top + Math.sin(t * 2.4 + f * 9) * 0.9 * t + (f - 0.5) * 3 * t, lerp(TOP, HEM - 2, t)]); }
        return out;
      }
      const w = lerp(-4.2, 4.2, f), at = tie.u + w, hem = tie.u + w * 2.5 + (f - 0.5) * 3;
      for (let k = 0; k <= steps; k++) { const t = k / steps; out.push([bez(top, lerp(top, at, 0.1), lerp(top, at, 0.8), at, t), bez(TOP, lerp(TOP, tie.y, 0.42), tie.y + 40, tie.y, t)]); }
      for (let k = 1; k <= 12; k++) { const t = k / 12; out.push([bez(at, at, hem, hem, t), lerp(tie.y, HEM + Math.sin(f * 7) * 1.4, t)]); }
      return out;
    };
    const pts = (f) => fold(f).map(([u, y]) => hang(u, y));
    const L = pts(0), R = pts(1);
    curvedMass(ctx, [...L, ...R.slice().reverse()], PALETTE.linen, `linen${id}`, 1.6);
    // folds: a broad soft shadow, a light ridge beside it, a thin deep line
    for (let i = 0; i < n; i++) {
      const f = (i + 0.35 + r() * 0.4) / n, w = Math.abs(u1 - u0) / n;
      const start = 0.02 + r() * 0.05, stop = 0.5 + r() * 0.46, d0 = 0.2 + r() * 0.4, d1 = d0 + 0.12 + r() * 0.3;
      ctx.save(); ctx.globalAlpha = 0.75;
      stroke(ctx, pts(f), w * 0.95, PALETTE.linenShade, `foldS${id}:${i}`, { vary: 0.42 });
      ctx.restore();
      stroke(ctx, pts(Math.min(1, f + 0.32 / n)), w * 0.42, PALETTE.linenLight, `foldL${id}:${i}`, { vary: 0.5, gate: (t) => (t > start && t < stop ? 1 : 0) });
      stroke(ctx, pts(f - 0.12 / n), 1, PALETTE.linenDeep, `foldD${id}:${i}`, { vary: 0.4, gate: (t) => (t < d0 || t > d1 ? 1 : 0) });
    }
    // the heading's pinch pleats, and the two selvedges
    for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, (i + 0.15) / (n + 0.3)); stroke(ctx, [hang(u, TOP + 3), hang(u + 0.4, TOP - 8)], 1.4, PALETTE.linenDeep, `pleat${id}:${i}`); }
    stroke(ctx, [hang(u0, TOP + 1), hang(u1, TOP + 1)], 1.3, PALETTE.line, `rod${id}`);
    stroke(ctx, L, 1.2, PALETTE.linenDeep, `selvL${id}`, { vary: 0.3 }); stroke(ctx, R, 1.2, PALETTE.linenDeep, `selvR${id}`, { vary: 0.3 });
    if (tie) {
      stroke(ctx, [hang(tie.u - 6, tie.y - 1), hang(tie.u, tie.y - 3), hang(tie.u + 6, tie.y + 1)], 6, PALETTE.linenLight, `tie${id}`);
      stroke(ctx, [hang(tie.u - 6, tie.y - 3.2), hang(tie.u, tie.y - 5), hang(tie.u + 6, tie.y - 1.4)], 1.3, PALETTE.linenDeep, `tieLine${id}`);
    }
  };
  const side = s0[1] - mid;           // the left-hand corner
  curtain('A', s0[0] - mid + 3, side - 50, null, 8);
  curtain('B', side - 48, -5, { u: side + 4, y: 117 }, 9);
  curtain('C', -3, 53, { u: 33, y: 121 }, 6);
}

// ----------------------------------------------------------------- the floor --
// THE BOARDS RUN STRAIGHT to the window, every one parallel to the next; what
// turns with the bay is the BORDER round them, honey with a mahogany inlay.
const BORDER = 25;
function backZ(path, x) {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    if (x >= a[0] && x <= b[0] && b[0] - a[0] > 1e-6) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }
  return null;
}
function drawFloor(ctx, view, plan) {
  const G = (P) => proj(view, P.map(([x, z]) => [x, 0, z]));
  mass(ctx, G(plan), PALETTE.oakPale, 'floor', 0);
  const field = offsetPath(plan, BORDER);
  const Z0 = -60, W = 9;
  // the reflected windows: where a sight line off the boards meets the glass
  const mirrors = FACETS.map((F) => {
    const C = glassCorners(F), g = C.map(q => view.p(q[0], -q[1], q[2]));
    return { x0: Math.min(...g.map(p => p.x)), x1: Math.max(...g.map(p => p.x)), y0: Math.min(...g.map(p => p.y)) - 26 * view.F / 1155, i: F.i };
  });
  const r = streamFor('boards');
  let k = 0;
  for (let x = field[1][0]; x < field[8][0] - 0.01; x += W, k++) {
    const x1 = Math.min(field[8][0], x + W);
    const za = backZ(field, x + 0.02), zb = backZ(field, x1 - 0.02);
    // each board is two or three lengths, butted
    let z = Z0;
    const top = Math.min(za, zb);
    while (z < top) {
      let e = z + 130 + r() * 190;
      if (e > top - 40) e = Infinity;
      const key = ['oak', 'oakPale', 'oakRich', 'oakDeep', 'oak'][Math.floor(r() * 5)];
      const q = e === Infinity ? [[x, z], [x1, z], [x1, zb], [x, za]] : [[x, z], [x1, z], [x1, e], [x, e]];
      polyPath(ctx, G(q)); ctx.fillStyle = PALETTE[key]; ctx.fill();
      if (e < Infinity) line(ctx, view, [[x, 0, e], [x1, 0, e]], 1, PALETTE.oakLine, `butt${k}:${e | 0}`);
      // a stroke or two of grain, along the length
      const gx = x + W * (0.25 + r() * 0.5), c = 0.2 + r() * 0.6, h = 0.05 + r() * 0.16;
      line(ctx, view, [[gx, 0, Math.max(z, 60)], [gx, 0, Math.min(top, e)]], view.scaleAt(200) * (0.5 + r()), PALETTE[key === 'oakDeep' ? 'oak' : 'oakDeep'], `grain${k}:${z | 0}`, { vary: 0.5, gate: (t) => (Math.abs(t - c) < h ? 1 : 0) });
      z = e;
    }
  }
  // the window light lying on the boards: each board carries a few long thin
  // slivers of it, where that board mirrors the glass, tapering out at both ends
  k = 0;
  for (let x = field[1][0]; x < field[8][0]; x += W, k++) {
    const top = backZ(field, Math.max(-174.9, Math.min(174.9, x + W / 2)));
    if (top == null) continue;
    for (const m of mirrors) for (let j = 0; j < 4; j++) {
      const c = x + W * (0.12 + 0.76 * r()), w = W * (0.12 + 0.3 * r()), lag = r() * 70, cut = r();
      let z0 = Infinity, z1 = -Infinity;
      for (let z = 70; z < top; z += 3) { const p = view.p(c, 0, z); if (p.x > m.x0 && p.x < m.x1 && p.y > m.y0 + lag) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
      if (z1 - z0 < 44) continue;
      z0 += (z1 - z0) * 0.5 * cut;
      const n = 18, l = [], q = [];
      for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(z0, z1, t), h = w * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.6); l.push(view.p(c - h, 0, z)); q.push(view.p(c + h, 0, z)); }
      ctx.save(); ctx.globalAlpha = m.i === 0 ? 0.26 : 0.46;
      curvedMass(ctx, [...l, ...q.reverse()], PALETTE[(k + j) % 3 ? 'gleam' : 'gleamGreen'], `gleam${k}:${m.i}:${j}`, 1);
      ctx.restore();
    }
  }
  // the joints
  k = 0;
  for (let x = field[1][0]; x <= field[8][0] + 0.01; x += W, k++) {
    const top = backZ(field, Math.max(-174.99, Math.min(174.99, x)));
    const g0 = r(), g1 = r();
    line(ctx, view, [[x, 0, Z0], [x, 0, top]], 1.15, PALETTE.oakLine, `joint${k}`, { vary: 0.4, gate: (t) => (Math.abs(t - g0) < 0.02 || Math.abs(t - g1) < 0.015 ? 0 : 1) });
  }
  // the border, laid over the boards' ends: honey, the inlay, honey
  const ring = (o0, o1, key, name) => {
    const A = offsetPath(plan, o0), B = offsetPath(plan, o1);
    for (let i = 0; i < A.length - 1; i++) mass(ctx, G([A[i], A[i + 1], B[i + 1], B[i]]), PALETTE[key], `${name}${i}`, 0.7);
  };
  ring(0, BORDER, 'oakPale', 'border');
  ring(15.5, 20.5, 'inlay', 'inlay');
  ring(6.5, 9, 'inlay', 'inlayBack');
  line(ctx, view, field.map(([x, z]) => [x, 0, z]), 1.1, PALETTE.oakLine, 'fieldEdge');
  // the mitres
  const A = offsetPath(plan, 7);
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) line(ctx, view, [[A[i][0], 0, A[i][1]], [field[i][0], 0, field[i][1]]], 0.9, PALETTE.oakLine, `mitre${i}`);
}

// WHERE THE FURNITURE STANDS: the light is behind it, so each piece throws its
// shadow toward the viewer, in broad thin strokes along the boards.
function drawShadows(ctx, view) {
  ctx.save();
  for (const item of FURNITURE) {
    if (item.lamp) continue;
    const bb = item.parts.reduce((b, { bb: q }) => ({ x0: Math.min(b.x0, q.x0), x1: Math.max(b.x1, q.x1), z0: Math.min(b.z0, q.z0), z1: Math.max(b.z1, q.z1) }), { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 });
    const long = item.id === 'chaise';
    const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2, rx = (bb.x1 - bb.x0) / 2, rz = (bb.z1 - bb.z0) / 2;
    ctx.globalAlpha = 0.17;
    for (let s = 0; s < 1; s++) {
      const g = 0.92, ring = Array.from({ length: 30 }, (_, i) => { const a = i / 30 * 6.2832, k = long ? 5 : 2; const c = Math.cos(a), q = Math.sin(a); return [cx - (long ? 5 : 0) + rx * g * Math.sign(c) * Math.pow(Math.abs(c), 2 / k), 0, cz - rz * 0.22 + rz * g * Math.sign(q) * Math.pow(Math.abs(q), 2 / k)]; });
      curvedMass(ctx, proj(view, ring), PALETTE.floorShade, `cast${item.id}${s}`, 7);
    }
    for (const p of item.parts) if (p.kind === 'limb' && p.bb.y0 < 4) {
      const f = p.pts.reduce((a, b) => (b[1] < a[1] ? b : a));
      ctx.globalAlpha = 0.34;
      line(ctx, view, [[f[0] - 0.6, 0, f[2] + 1], [f[0], 0, f[2] - 6], [f[0] + 1, 0, f[2] - 20]], view.scaleAt(f[2]) * 3.4, PALETTE.floorShade, `foot${item.id}${f[0] | 0}:${f[2] | 0}`, { vary: 0.3 });
    }
  }
  ctx.restore();
}
