// scene/studio-draw.js — the front plane of scene 4: the furniture and the
// cats, in one painter's order, drawn every frame.
//
// THE PLANES, back to front: the street (studio-backdrop.js, once per resize),
// the rain and the wet glass (studio-rain.js, every frame), the room with its
// windows open (studio-backdrop.js, once per resize), and this one. A cat on
// the sill sits BEHIND the table and a cat on the table IN FRONT of it, which
// is why the furniture is here and not in the room.
//
// The furniture's brush marks are COMPUTED once per view and replayed every
// frame as plain filled polygons, each naming its colour by PALETTE key, so a
// frame pays for fills and not for strokes.

import { FURNITURE, NODES, CAMERA, onSurface, pointInPoly } from './studio-room.js';
import { solveRig } from './studio-rig.js';
import { toeWorld } from './studio-cat.js';
import { PALETTE, rgbOf, stroke, line, mass, curvedMass, proj, hull, recorder, replay } from './studio-paint.js';
import { isDay, lightOn, seen } from './studio-light.js';

export { PALETTE };

// ---------------------------------------------------------- the furniture --
/** A part's ramp, by tone: [top, front, side, the edge that catches light]. */
const TONE = {
  wood: ['woodTop', 'wood', 'woodSide', 'woodLight'],
  woodDark: ['woodDarkTop', 'woodDark', 'woodDarkSide', 'woodDarkLight'],
  lacquer: ['lacquerTop', 'lacquer', 'lacquerSide', 'lacquerLight'],
  uph: ['uphTop', 'uph', 'uphSide', 'uphLight'],
  uphDark: ['uphDarkTop', 'uphDark', 'uphDarkSide', 'uphDarkLight'],
  shade: ['shadeTop', 'shade', 'shadeSide', 'shadeLight'],
};

function partMarks(view, part) {
  const rec = recorder();
  const [top, front, side, light] = TONE[part.tone] || TONE.wood;
  const b = part.bb, id = `${part.kind}:${b.x0.toFixed(1)}:${b.z0.toFixed(1)}:${b.y0.toFixed(1)}:${b.y1.toFixed(1)}`;
  const s = view.scaleAt((b.z0 + b.z1) / 2), edge = Math.max(0.8, Math.min(2.2, s * 0.4));
  // a round of radius r about (x, y, z), flat to the floor
  const ring = (x, z, r, y, n = 44) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return view.p(x + r * Math.cos(a), y, z + r * Math.sin(a)); });
  const arc = (x, z, r, y, a0, a1, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [x + r * Math.cos(a), y, z + r * Math.sin(a)]; });
  if (part.kind === 'cyl') {
    const { x, z, r, y0, y1 } = part;
    curvedMass(rec, hull([...ring(x, z, r, y0), ...ring(x, z, r, y1)]), front, `${id}:s`, edge);
    curvedMass(rec, ring(x, z, r, y1), top, `${id}:t`, edge * 0.7);
    if (part.inlay) {
      // the painted top: a gilt line inside the rim, a ring, a spray of flowers
      // in the middle and small birds round it
      line(rec, view, arc(x, z, r - 1.6, y1, 0, 360, 60), Math.max(0.9, s * 0.5), 'gilt', `${id}:g0`, { vary: 0.35 });
      line(rec, view, arc(x, z, 12.5, y1, 0, 360, 40), Math.max(0.7, s * 0.34), 'gilt', `${id}:g1`, { vary: 0.5 });
      for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + 0.4, d = k % 2 ? 6.5 : 3.4; const c = [x + d * Math.cos(a), z + d * Math.sin(a)]; line(rec, view, [[c[0] - 2, y1, c[1] - 0.6], [c[0], y1, c[1] + 0.8], [c[0] + 2.2, y1, c[1]]], s * 1.4, k % 3 ? 'uphLight' : 'gilt', `${id}:fl${k}`, { vary: 0.4 }); }
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.9, c = [x + 18.6 * Math.cos(a), z + 18.6 * Math.sin(a)]; line(rec, view, [[c[0] - 2.4, y1, c[1] + 1.6], [c[0], y1, c[1]], [c[0] + 2.6, y1, c[1] + 1]], s * 0.9, 'gilt', `${id}:bird${k}`, { vary: 0.4 }); }
    } else {
      // the seat is dished: a soft light inside its far edge
      line(rec, view, arc(x, z, r * 0.74, y1, 30, 165), s * 1.5, light, `${id}:dish`, { vary: 0.5, gate: (t) => (t > 0.1 && t < 0.86 ? 1 : 0) });
    }
    line(rec, view, arc(x, z, r, y1, 188, 352), Math.max(0.8, s * 0.42), light, `${id}:rim`, { vary: 0.5, gate: (t) => (t > 0.08 && t < 0.7 ? 1 : 0) });
  } else if (part.kind === 'turned') {
    const L = [], R = [];
    for (const [y, r] of part.profile) { const p = view.p(part.x, y, part.z); L.push({ x: p.x - r * p.s, y: p.y }); R.push({ x: p.x + r * p.s, y: p.y }); }
    curvedMass(rec, [...L, ...R.reverse()], front, `${id}:s`, edge * 0.6);
    part.profile.forEach(([y, r], i) => {
      const prev = part.profile[i - 1], next = part.profile[i + 1];
      if (!prev || !next || r <= prev[1] || r < next[1]) return;
      line(rec, view, [[part.x - r * 0.8, y, part.z], [part.x + r * 0.45, y, part.z]], Math.max(0.8, s * 0.5), light, `${id}:r${i}`, { vary: 0.4 });
    });
    line(rec, view, part.profile.map(([y, r]) => [part.x - r * 0.5, y, part.z]), Math.max(0.7, s * 0.34), light, `${id}:hl`, { vary: 0.6, gate: (t) => (t > 0.5 && t < 0.86 ? 1 : 0) });
  } else if (part.kind === 'limb') {
    const C = part.pts.map((q, i) => ({ ...view.p(...q), r: part.r[i] }));
    const round = (c) => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2; return { x: c.x + c.r * c.s * Math.cos(a), y: c.y + c.r * c.s * Math.sin(a) }; });
    for (let i = 0; i < C.length - 1; i++) mass(rec, hull([...round(C[i]), ...round(C[i + 1])]), front, `${id}:${i}`, 0);
    stroke(rec, C.map(c => ({ x: c.x - c.r * c.s * 0.5, y: c.y - c.r * c.s * 0.2 })), Math.max(0.7, s * 0.36), light, `${id}:hl`, { vary: 0.5, gate: (t) => (t > 0.12 && t < 0.7 ? 1 : 0) });
  } else if (part.kind === 'panel') {
    part.polys.forEach((P, i) => curvedMass(rec, proj(view, P), front, `${id}:${i}`, edge * 0.5));
    part.rim.forEach((P, i) => line(rec, view, P, Math.max(0.8, s * 0.42), light, `${id}:rim${i}`, { vary: 0.4 }));
  } else if (part.kind === 'extrude') {
    // the strips that face us, far ones first, then the side profile over them
    const P = part.profile, strips = [];
    let area = 0;
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; });
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], sg = area > 0 ? 1 : -1;
      const n = [sg * (q[1] - p[1]), -sg * (q[0] - p[0])], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (n[0] * (CAMERA.z - m[0]) + n[1] * (CAMERA.y - m[1]) <= 0) return;
      const len = Math.hypot(n[0], n[1]) || 1;
      strips.push({ p, q, z: m[0], up: n[1] / len });
    });
    strips.sort((a, c) => c.z - a.z);
    strips.forEach(({ p, q, up }, i) => mass(rec, proj(view, [[part.x0, p[1], p[0]], [part.x1, p[1], p[0]], [part.x1, q[1], q[0]], [part.x0, q[1], q[0]]]), up > 0.55 ? top : front, `${id}:st${i}`, 0.7));
    const x = part.x0 > CAMERA.x ? part.x0 : part.x1;
    curvedMass(rec, proj(view, P.map(([z, y]) => [x, y, z])), side, `${id}:side`, edge * 0.7);
    // the piping: light along the profile's upper edge
    let run = [];
    const runs = [run];
    for (const st of P.map((p, i) => [p, P[(i + 1) % P.length]])) {
      const up = Math.abs(st[1][0] - st[0][0]) > 0.3 && st[0][1] > b.y0 + (b.y1 - b.y0) * 0.45;
      if (up) run.push(st[0], st[1]); else if (run.length) { run = []; runs.push(run); }
    }
    runs.filter(q => q.length > 3).forEach((q, i) => line(rec, view, q.map(([z, y]) => [x, y, z]), Math.max(0.8, s * 0.34), light, `${id}:pipe${i}`, { vary: 0.4 }));
  } else {
    const { x0, x1, y0, y1, z0, z1 } = b;
    if (x0 > CAMERA.x) mass(rec, proj(view, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]), side, `${id}:l`, edge);
    if (x1 < CAMERA.x) mass(rec, proj(view, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]), side, `${id}:r`, edge);
    mass(rec, proj(view, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]), front, `${id}:f`, edge);
    mass(rec, proj(view, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]), top, `${id}:t`, edge);
  }
  return rec.marks;
}

// The marks are computed once per view — a resize makes a new one — and kept
// beside it; a frame replays them.
const marksByView = new WeakMap();
function drawPart(ctx, view, part, light) {
  let byPart = marksByView.get(view);
  if (!byPart) { byPart = new Map(); marksByView.set(view, byPart); }
  let marks = byPart.get(part);
  if (!marks) { marks = partMarks(view, part); byPart.set(part, marks); }
  replay(ctx, marks, light && !isDay(light) ? litColours(ctx, view, part, light) : undefined);
}

// A PIECE OF FURNITURE IN THE HOUR'S LIGHT. The palette's key says which way a
// surface faces (its top, its front, its side), so each is lit where it stands
// and as it faces. A long piece is lit at four places along its length and runs
// between them. Worked out once for each light, and kept with it.
const litByLight = new WeakMap(), RGB = Object.fromEntries(Object.entries(PALETTE).filter(([, v]) => v[0] === '#').map(([k, v]) => [k, rgbOf(v)]));
const UP = [0, 1, 0], AT_US = [0, 0, -1];
function litColours(ctx, view, part, light) {
  let byPart = litByLight.get(light);
  if (!byPart || byPart.view !== view) { byPart = Object.assign(new Map(), { view }); litByLight.set(light, byPart); }
  let made = byPart.get(part);
  if (!made) byPart.set(part, made = new Map());
  const b = part.bb, x = (b.x0 + b.x1) / 2, side = [x > CAMERA.x ? -1 : 1, 0, 0];
  const at = (key, z) => {
    if (part.tone === 'shade') {   // lit from inside
      const from = lightOn(light, x, b.y1, z, AT_US), glow = RGB[key === 'shadeLight' ? 'shadeOnLight' : 'shadeOn'];
      return seen([0, 1, 2].map(k => (RGB[key][k] * from[k] + light.lift[k]) * (1 - light.on) + glow[k] * light.on), [1, 1, 1], [0, 0, 0]);
    }
    const top = /Top$/.test(key), edge = /Side$/.test(key);
    const L = top ? lightOn(light, x, b.y1 + 1, z, UP, true) : edge ? lightOn(light, x > CAMERA.x ? b.x0 : b.x1, (b.y0 + b.y1) / 2, z, side, true)
      : /Light$/.test(key) || key === 'gilt' ? lightOn(light, x, b.y1 + 1, z, [0, 0.8, -0.6], true) : lightOn(light, x, (b.y0 + 2 * b.y1) / 3, b.z0, AT_US, true);
    return seen(RGB[key], L, light.lift);
  };
  return (key) => {
    let c = made.get(key);
    if (c) return c;
    if (b.z1 - b.z0 < 60) c = at(key, (b.z0 + b.z1) / 2);
    else {
      const p = view.p(x, b.y1, b.z0), q = view.p(x, b.y1, b.z1);
      c = ctx.createLinearGradient(p.x, p.y, q.x, q.y);
      for (let i = 0; i <= 5; i++) { const z = b.z0 + (b.z1 - b.z0) * i / 5, s = view.scaleAt(z); c.addColorStop(Math.max(0, Math.min(1, (s - p.s) / (q.s - p.s))), at(key, z)); }
    }
    made.set(key, c);
    return c;
  };
}

const camDist = (x, y, z) => Math.hypot(x - CAMERA.x, y - CAMERA.y, z - CAMERA.z);
// ---------------------------------------------------------------- the cat --
// A CLASSIC CAT SILHOUETTE: one pure black shape, no outline, no shading, no
// grey, and everything that says "cat" said by its edge — the deep chest and the
// tuck behind it, the haunch, the stifle and the clear corner of the hock, small
// paws, ears that come to a point, and a tail that is the end of the spine.
//
// The skeleton is studio-rig.js's; this file puts flesh on it. Every number here
// is a drawing proportion in world cm, and none of it reaches the motion.
const STYLE = {
  // each leg is one curve through its joints, thickest where the muscle is:
  // [how far along, radius], 0 the root, 1 the elbow or stifle, 2 the wrist or
  // hock, 3 the paw
  fore: [[0, 3.7], [0.5, 3.2], [1, 2.15], [1.35, 1.95], [2, 1.32], [2.5, 1.3], [3, 1.45]],
  hind: [[0, 4.5], [0.5, 3.9], [1, 2.6], [1.35, 2.25], [1.8, 1.4], [2, 1.35], [2.5, 1.2], [3, 1.42]],
  toe: 1.25,
  seat: 2.7,                 // the muscle at the root of the tail
  ham: [0.42, 1.7],          // where on the shin the back of the thigh ends, and how thick
  heel: [1.0, 0.85],         // the point of the hock, out past the joint
  tricep: 2.9,               // the ribs behind the shoulder, webbed to the elbow
  flank: [1.9, 0.72],        // the fold of skin from the stifle to the belly: its end, and a share of the belly's own width
  tail: [2.0, 0.85],         // root and tip
  eye: [1.15, 0.8],          // half the width and half the height of an eye
  eyeFacing: [0.12, 0.5],    // an eye narrows to nothing as its face turns through this
};
export const CAT_STYLE = STYLE;

const v3 = {
  add: (p, ...terms) => { const r = [...p]; for (const [k, v] of terms) { r[0] += v[0] * k; r[1] += v[1] * k; r[2] += v[2] * k; } return r; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit: (a) => { const m = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / m, a[1] / m, a[2] / m]; },
};
const toCamera = (q) => v3.unit([CAMERA.x - q[0], CAMERA.y - q[1], CAMERA.z - q[2]]);

// A TAPERED CAPSULE between two world points: two discs and the band of their
// two EXTERNAL TANGENTS, every subpath wound the same way as ctx.arc. The band
// is built on the true tangents, not on the perpendicular at each end: on a
// foreshortened capsule (a cat facing into or out of the room) the ends'
// projected distance falls below the difference of their radii, and a
// perpendicular-ended quad then folds over itself — its reversed half CANCELS
// the discs under the nonzero rule and a pale seam opens through the
// silhouette. Where one disc swallows the other there is no band at all.
function capsule(ctx, view, a, b, ra, rb) {
  const pa = view.p(a[0], a[1], a[2]), pb = view.p(b[0], b[1], b[2]);
  const Ra = Math.max(0.5, ra * pa.s), Rb = Math.max(0.5, rb * pb.s);
  discAt(ctx, pa.x, pa.y, Ra);
  discAt(ctx, pb.x, pb.y, Rb);
  const dx = pb.x - pa.x, dy = pb.y - pa.y, L = Math.hypot(dx, dy);
  if (L <= Math.abs(Ra - Rb) + 1e-3) return;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const s = (Ra - Rb) / L, c = Math.sqrt(Math.max(0, 1 - s * s));
  // tangent directions on the two sides, from each centre
  const t1x = s * ux - c * nx, t1y = s * uy - c * ny;
  const t2x = s * ux + c * nx, t2y = s * uy + c * ny;
  ctx.moveTo(pa.x + Ra * t1x, pa.y + Ra * t1y);
  ctx.lineTo(pb.x + Rb * t1x, pb.y + Rb * t1y);
  ctx.lineTo(pb.x + Rb * t2x, pb.y + Rb * t2y);
  ctx.lineTo(pa.x + Ra * t2x, pa.y + Ra * t2y);
  ctx.closePath();
}
function discAt(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }

// FLESH OVER SEVERAL BALLS AT ONCE: the convex hull of their outlines on screen,
// wound as ctx.arc is. Each ball is sampled closely enough that the hull is its
// own tangent to a tenth of a pixel.
const RING = Array.from({ length: 24 }, (_, k) => [Math.cos(2 * Math.PI * k / 24), Math.sin(2 * Math.PI * k / 24)]);
function flesh(ctx, view, balls) {
  const pts = [];
  for (const [q, r] of balls) {
    const p = view.p(q[0], q[1], q[2]), R = r * p.s;
    if (R < 0.3) pts.push({ x: p.x, y: p.y }); else for (const [c, s] of RING) pts.push({ x: p.x + R * c, y: p.y + R * s });
  }
  polyPath(ctx, hull(pts));
}
function polyPath(ctx, P) {
  if (P.length < 3) return;
  ctx.moveTo(P[0].x, P[0].y);
  for (let k = 1; k < P.length; k++) ctx.lineTo(P[k].x, P[k].y);
  ctx.closePath();
}

// a curve through a run of points (Catmull-Rom), `per` steps to each
const through = (P, per) => {
  const out = [], at = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < per; j++) {
    const t = j / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  out.push(P[P.length - 1]);
  return out;
};
const girth = (table, x) => { let i = 1; while (i < table.length - 1 && x > table[i][0]) i++; const [x0, r0] = table[i - 1], [x1, r1] = table[i], t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0))); return r0 + (r1 - r0) * t * t * (3 - 2 * t); };
const PER = 5;
const TAILS = Array.from({ length: 64 }, (_, k) => k / 63).map(f => STYLE.tail[1] + (STYLE.tail[0] - STYLE.tail[1]) * Math.pow(1 - f, 0.85));

// ONE SILHOUETTE, ONE FILL. Everything in the cat's ink goes into a single path
// and is filled once, so no two parts meet along an anti-aliased edge (two fills
// of one colour that only touch leave a hairline of the ground between them).
export function drawCat(ctx, view, rig, { eyes = true } = {}) {
  const T = rig.trunk, up = [0, 1, 0], mix = (a, b, t) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);
  ctx.beginPath();
  const tail = through(rig.tail.map(q => q.p), 2), m = tail.length - 1, thick = (k) => TAILS[Math.round(k / m * 63)];
  for (let i = 0; i < m; i++) capsule(ctx, view, tail[i], tail[i + 1], thick(i), thick(i + 1));
  for (let i = 0; i < T.length - 1; i++) flesh(ctx, view, [[T[i].a, T[i].r], [T[i].b, T[i].r], [T[i + 1].a, T[i + 1].r], [T[i + 1].b, T[i + 1].r]]);
  const loin = T[Math.round(T.length * 0.4)], ribs = T[Math.round(T.length * 0.56)];
  for (const L of rig.legs) {
    const [root, mid, low] = L.pts, paw = v3.add(L.paw, [STYLE.fore[6][1], up]), toe = v3.add(L.toe, [STYLE.toe, up]);
    const table = L.fore ? STYLE.fore : STYLE.hind, C = through([root, mid, low, paw], PER);
    for (let i = 0; i < C.length - 1; i++) capsule(ctx, view, C[i], C[i + 1], girth(table, i / PER), girth(table, (i + 1) / PER));
    if (L.fore) flesh(ctx, view, [[root, table[0][1]], [ribs.b, STYLE.tricep], [mid, table[2][1] * 0.9]]);
    else {
      const seat = rig.seat[L.i - 2];
      flesh(ctx, view, [[root, table[0][1]], [seat, STYLE.seat], [mid, table[2][1]]]);
      flesh(ctx, view, [[seat, STYLE.seat], [mid, table[2][1]], [mix(mid, low, STYLE.ham[0]), STYLE.ham[1]]]);
      flesh(ctx, view, [[mid, STYLE.flank[0]], [loin.b, loin.r * STYLE.flank[1]], [root, STYLE.flank[0]]]);
      const out = v3.unit(v3.add(low, [-0.6, mid], [-0.4, paw]));
      capsule(ctx, view, low, v3.add(low, [STYLE.heel[0], out]), table[5][1], STYLE.heel[1]);
    }
    capsule(ctx, view, paw, toe, table[table.length - 1][1], STYLE.toe);
  }
  const H = rig.head, b = (x) => [x.p, x.r];
  flesh(ctx, view, [b(H.skull), b(H.brow), ...H.cheeks.map(b)]);
  flesh(ctx, view, [b(H.brow), b(H.nose), ...H.pads.map(b)]);
  flesh(ctx, view, [...H.cheeks.map(b), ...H.pads.map(b), b(H.chin)]);
  for (const e of rig.ears) flesh(ctx, view, [...e.base.map(q => [q, 0]), [e.tip, 0]]);
  ctx.fillStyle = PALETTE.cat; ctx.fill('nonzero');
  // THE SAME PATH, STROKED HAIR-THIN IN THE SAME INK. Skia's analytic
  // antialiasing leaves a faint seam (7 % short of full cover, measured on a
  // 2x headless raster) along an INTERNAL edge of an overlapping nonzero path.
  // A stroke of the one path in the one ink puts full cover on every such edge;
  // on the outer edge it grows the silhouette by half a pixel, no outline.
  ctx.strokeStyle = PALETTE.cat; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke();
  if (eyes) drawEyes(ctx, view, rig);
}

// THE EYES, when it has them: two plain almonds of the eye colour, no ring and
// no pupil, each narrowed by how far it is turned. A cat whose face is turned
// away shows none.
function drawEyes(ctx, view, rig) {
  const H = rig.head, s = v3.unit(H.s), u = v3.unit(H.u), f = v3.unit(H.f);
  ctx.fillStyle = PALETTE.eye;
  for (let k = 0; k < 2; k++) {
    const e = rig.eyes[k], sg = k ? -1 : 1;
    const turned = (v3.dot(toCamera(e.c), v3.unit(e.n)) - STYLE.eyeFacing[0]) / (STYLE.eyeFacing[1] - STYLE.eyeFacing[0]);
    if (turned <= 0.2 || e.open < 0.12) continue;
    const wide = STYLE.eye[0] * Math.min(1, 0.35 + 0.65 * turned);
    // the almond, laid on the face: its outer corner a little higher
    const P = Array.from({ length: 20 }, (_, i) => {
      const a = i / 20 * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a) * Math.pow(Math.abs(Math.sin(a)), 0.35);
      return view.p(...v3.add(e.c, [wide * x * sg, s], [-wide * 0.55 * x, f], [STYLE.eye[1] * y * e.open + 0.22 * x, u]));
    });
    ctx.beginPath(); polyPath(ctx, P); ctx.fill();
  }
}

// The surface under a point: the highest node at or below `y` whose surface
// holds (x, z). A cat's shadow lands there, which is what lets the eye read a
// jump's height against the thing it is jumping onto.
export function surfaceBelow(x, z, y) {
  let best = 0;
  for (const id of Object.keys(NODES)) {
    const n = NODES[id];
    if (n.y <= y + 0.5 && n.y > best && onSurface(id, x, z)) best = n.y;
  }
  return best;
}

function drawShadow(ctx, view, cat) {
  const c = cat.ch;
  const f = [Math.cos(cat.h), Math.sin(cat.h)];
  const mu = (c.hipU + c.shU) / 2;
  const x = cat.pos[0] + f[0] * mu, z = cat.pos[2] + f[1] * mu;
  const yb = cat.pos[1] + Math.min(c.hipH, c.shH);
  const sy = surfaceBelow(x, z, yb);
  const height = Math.max(0, yb - sy);
  const k = 1 / (1 + height / 40);
  const p = view.p(x, sy + 0.2, z);
  const q = view.p(x + f[0] * 16, sy + 0.2, z + f[1] * 16);
  const rx = Math.hypot(q.x - p.x, q.y - p.y) + 7 * p.s;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
  ctx.scale(1, 0.32);
  ctx.beginPath(); ctx.arc(0, 0, rx * (0.7 + 0.3 * k), 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${PALETTE.shadow}, ${0.16 * k})`;
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------- the front plane, per frame --
// PAINTER'S ORDER, PART BY PART. One depth key per piece of furniture cannot
// say "on the chaise's seat, behind its raised end", so the furniture is drawn
// part by part (far to near, as before) and each cat goes in after the LAST
// part it is in front of or standing on. A cat is in front of a box when it is
// on the camera's side of one of the box's camera-facing faces — or above its
// top — and in front of a vertical cylinder when it is nearer the camera.
function inFrontOf(cat, part, own) {
  const c = cat.ch, f = [Math.cos(cat.h), Math.sin(cat.h)];
  // judged at the body's centre — and, on the piece the cat is standing on or
  // jumping off or onto, at its hips and shoulders too: a cat straddling that
  // piece's edge is in front of the face its shoulders are past
  const us = own ? [(c.hipU + c.shU) / 2, c.hipU, c.shU] : [(c.hipU + c.shU) / 2];
  for (const u of us) if (pointInFront(cat, part, cat.pos[0] + f[0] * u, cat.pos[2] + f[1] * u)) return true;
  return false;
}
// Every test here is a SEPARATING PLANE: a plane through one of the part's
// faces with the camera and the cat on one side and the whole part on the
// other. Then no sight line from the camera to the cat can pass through the
// part, so drawing the cat after it is never wrong. Above the part's top (the
// cat's lowest paw over it, the camera higher still) is the same argument.
function pointInFront(cat, part, x, z) {
  const b = part.bb;
  const past = (px, pz) => pz < b.z0 || (b.x0 > CAMERA.x && px < b.x0) || (b.x1 < CAMERA.x && px > b.x1);
  // paw by paw: each is over the top, or past a face on the camera's side. A cat
  // reaching down off an edge has both kinds at once, and is in front all through
  if (CAMERA.y > b.y1) {
    let clear = cat.pos[1] + Math.min(cat.ch.hipH, cat.ch.shH) >= b.y1 || past(x, z);
    for (let i = 0; i < 4 && clear; i++) { const q = toeWorld(cat, i); clear = q[1] >= b.y1 - 0.5 || past(q[0], q[2]); }
    if (clear) return true;
  }
  if (part.kind === 'cyl') return Math.hypot(x - CAMERA.x, z - CAMERA.z) < Math.hypot(part.x - CAMERA.x, part.z - CAMERA.z) - part.r;
  return past(x, z);
}

export function drawOrder(cats, legEdges = []) {
  let list = [];
  for (const item of FURNITURE.slice().sort((a, b) => b.z - a.z)) {
    // a piece lists its own parts far to near
    for (const part of item.parts) list.push({ item, part });
  }
  // each cat in turn, the farther first: it goes after everything it is in
  // front of, and whatever it is NOT in front of that came before that point
  // moves to just after it — so a part in front of a cat is never overdrawn
  // by it however the furniture happened to be listed
  const idx = cats.map((c, i) => i).sort((a, b) => camDist(...cats[b].pos) - camDist(...cats[a].pos));
  for (const i of idx) {
    const cat = cats[i], e = legEdges[i], mine = new Set([cat.node, ...(e ? [e.from, e.to] : [])]);
    const front = (d) => (d.part ? inFrontOf(cat, d.part, mine.has(d.item.node)) : true);   // an earlier cat is farther
    let at = 0;
    list.forEach((d, k) => { if (front(d)) at = k + 1; });
    const head = list.slice(0, at), tail = list.slice(at);
    list = [...head.filter(front), { cat: i }, ...head.filter(d => !front(d)), ...tail];
  }
  return list;
}

export function drawActors(ctx, view, cats, legEdges, rigs, look, light) {
  ctx.clearRect(0, 0, view.w, view.h);
  for (const d of drawOrder(cats, legEdges)) {
    if (d.part) drawPart(ctx, view, d.part, light);
    else { drawShadow(ctx, view, cats[d.cat]); drawCat(ctx, view, rigs[d.cat], look); }
  }
}

export { solveRig, pointInPoly };
