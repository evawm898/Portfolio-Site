// scene/studio-paint.js — how scene 4 puts a mark down, and in what colour.
//
// Every stroke in the room goes through scene 3's `brush` (beach-brush.js: one
// implementation, imported, never forked). Three kinds of mark:
//   a LINE   a tapered stroke along a projected edge
//   a MASS   a solid shape whose every edge is also stroked in its own colour,
//            so its boundary is a brush's and not a polygon's
//   a WASH   a broad, thin, translucent stroke: a shadow, a sheen
//
// Each mark draws off its own seeded stream, named by what it is, so a resize
// redraws the same marks and nothing crawls.
//
// THE PALETTE IS ONE NAMED TABLE and every mark names its colour by KEY. Cream
// walls, white-painted woodwork told by its shadows rather than by an outline,
// honey boards, a high-key green in the rain, warm dark brown furniture. THE
// CATS ARE THE ONLY TRUE BLACKS: nothing else reaches that value, and the cats
// are never lightened to make up for it.

import { brush, rng } from './beach-brush.js';

export const PALETTE = {
  paper: '#faf5e9',       // the light: painted wood facing the room, the brightest cuts
  ceiling: '#f3ebda',
  wall: '#e4d5b5',        // the side walls
  wallBack: '#eadec4',    // the back wall and the wall over the windows
  wallLit: '#f4ebd8',     // the reveals, which the windows rake
  trimShade: '#e3d8c1',   // painted wood turned from the light
  trimDeep: '#cdbea0',    // its undersides and quirks
  line: '#a8967a',        // the drawn line
  lineSoft: '#c6b799',
  slot: '#7a6a56',        // the dark in the radiator, under a sash
  sash: '#64594b',        // the storm frames behind the painted sashes
  linen: '#f1e7d1', linenShade: '#dccdae', linenDeep: '#bfac88', linenLight: '#fbf6ea',
  oak: '#cf9a5b', oakPale: '#d9a96b', oakDeep: '#c18a4b', oakRich: '#c79052',
  oakLine: '#a06f3a', inlay: '#8f5230',
  gleam: '#ecd2a0', gleamGreen: '#e2d9a6',
  floorShade: '#94622f',
  sky: '#eff0e6',
  brick: '#e3cfbb', brickShade: '#d6bfa9', stone: '#ece0cf', roof: '#cbc8bf', pane: '#bfbdb1', paneLit: '#dcd8c9',
  bough: '#a39a80',
  leafShade: '#8fb06c', leaf: '#acc97f', leafLight: '#c8dc98', leafPale: '#dde8b9',
  rain: '#8d9c8e', rainLight: '#ffffff', bead: '#7f8f7c',
  woodTop: '#6d5140', wood: '#523b2d', woodSide: '#443025', woodLight: '#9a7a61',
  woodDarkTop: '#5a4334', woodDark: '#463328', woodDarkSide: '#3c2b21', woodDarkLight: '#7d6250',
  lacquerTop: '#4f4a35', lacquer: '#46352a', lacquerSide: '#3e2d23', lacquerLight: '#c9a45e', gilt: '#c9a45e',
  uphTop: '#94705a', uph: '#7a5a47', uphSide: '#694c3b', uphLight: '#b8937a',
  uphDarkTop: '#846451', uphDark: '#6b4f3f', uphDarkSide: '#5b4234', uphDarkLight: '#a5836c',
  shadeTop: '#efe4cc', shade: '#e3d3b2', shadeSide: '#d8c6a2', shadeLight: '#f7efdc',   // a lamp's shade, unlit
  shadeOn: '#ffdc98', shadeOnLight: '#fff2cd',                                           // and lit from inside
  lampWarm: '#ffc877',    // the air round a lit shade, and a lit window over the way
  shadow: '74, 50, 30',   // a cat's shadow, as an rgb triple its alpha is set on
  cat: '#000000',         // one pure black ink: never lightened for contrast
  eye: '#ffffff',         // the face's marks: what carries a cat on dark furniture
};

export const colourOf = (key) => PALETTE[key] || key;

// A mark's own stream, named by what it is (FNV-1a over the name).
export function streamFor(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) { h ^= name.charCodeAt(i); h = Math.imul(h, 16777619); }
  return rng(h >>> 0);
}

// The projected polyline, resampled evenly on screen: the brush's wobble and
// taper run over the INDEX, so the points have to be evenly spaced for a
// stroke to swell the same way at any length. Capped so a wall line running
// off the screen behind the viewer costs no more than one across it.
const MAX_STROKE_PTS = 480;
export function resample(pts, step) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const n = Math.max(6, Math.min(MAX_STROKE_PTS, Math.ceil(L / step) + 1));
  const xs = new Float64Array(n), ys = new Float64Array(n);
  let seg = 1, acc = 0, segL = pts.length > 1 ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) : 0;
  for (let k = 0; k < n; k++) {
    const want = L * k / (n - 1);
    while (seg < pts.length - 1 && acc + segL < want) {
      acc += segL; seg++;
      segL = Math.hypot(pts[seg].x - pts[seg - 1].x, pts[seg].y - pts[seg - 1].y);
    }
    const t = segL > 1e-9 ? Math.min(1, Math.max(0, (want - acc) / segL)) : 0;
    const a = pts[seg - 1] || pts[0], b = pts[seg] || pts[0];
    xs[k] = a.x + (b.x - a.x) * t; ys[k] = a.y + (b.y - a.y) * t;
  }
  return { xs, ys, n, L };
}

/** A LINE through screen points. `gate(t, x, y)` > 0 is where the brush is down. */
export function stroke(ctx, pts, width, colour, name, { passes = false, vary = 0.2, gate = null } = {}) {
  const { xs, ys, n, L } = resample(pts, 3);
  if (L < 2) return;
  let g = null;
  if (gate) { g = new Float64Array(n); for (let i = 0; i < n; i++) g[i] = gate(i / (n - 1), xs[i], ys[i]); }
  brush(ctx, xs, ys, width, streamFor(name), { n, colour, passes, vary, gate: g });
}

export const proj = (view, pts3) => pts3.map(q => view.p(q[0], q[1], q[2]));

/** A LINE along a world polyline, `width` in px. */
export function line(ctx, view, pts3, width, colour, name, opts) {
  stroke(ctx, proj(view, pts3), width, colour, name, opts);
}

export function polyPath(ctx, pts2) {
  ctx.beginPath();
  pts2.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

/** A MASS: a solid fill whose every edge is a brush edge in the same colour. */
export function mass(ctx, pts2, colour, name, edge = 0) {
  polyPath(ctx, pts2);
  ctx.fillStyle = colour;
  ctx.fill();
  if (!(edge > 0)) return;
  for (let i = 0; i < pts2.length; i++) {
    const a = pts2[i], b = pts2[(i + 1) % pts2.length];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 4) continue;
    stroke(ctx, [a, b], edge, colour, `${name}:${i}`, { vary: 0.5 });
  }
}

/** A mass whose outline is a curve: the edge stroked as one closed run. */
export function curvedMass(ctx, pts2, colour, name, edge = 0) {
  polyPath(ctx, pts2);
  ctx.fillStyle = colour;
  ctx.fill();
  if (edge > 0) stroke(ctx, [...pts2, pts2[0], pts2[1 % pts2.length]], edge, colour, name, { vary: 0.4 });
}

export function hull(points) {
  const P = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// A RECORDING CONTEXT: just what `brush` and `mass` ask a canvas to do, kept as
// filled polygons, so marks can be COMPUTED once and replayed every frame as
// plain fills. The colour is recorded as whatever it was asked for (a palette
// KEY, for the furniture).
export function recorder() {
  const marks = [];
  let fill = null, cur = null, path = [];
  return {
    marks,
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; },
    beginPath() { path = []; cur = null; },
    moveTo(x, y) { cur = [x, y]; path.push(cur); },
    lineTo(x, y) { cur.push(x, y); },
    closePath() {},
    fill() { for (const sp of path) if (sp.length >= 6) marks.push({ key: fill, pts: Float32Array.from(sp) }); },
  };
}
/** `colour(key)` is what a palette key looks like where these marks are. */
export function replay(ctx, marks, colour = colourOf) {
  for (const m of marks) {
    const P = m.pts;
    ctx.beginPath();
    ctx.moveTo(P[0], P[1]);
    for (let i = 2; i < P.length; i += 2) ctx.lineTo(P[i], P[i + 1]);
    ctx.closePath();
    ctx.fillStyle = colour(m.key);
    ctx.fill();
  }
}
export const rgbOf = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
