// scene/studio-draw.js — the front plane of scene 4: the furniture and the two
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
import { PALETTE, stroke, line, mass, curvedMass, proj, hull, recorder, replay } from './studio-paint.js';

export { PALETTE };

// ---------------------------------------------------------- the furniture --
/** A part's ramp, by tone: [top, front, side, the edge that catches light]. */
const TONE = {
  wood: ['woodTop', 'wood', 'woodSide', 'woodLight'],
  woodDark: ['woodDarkTop', 'woodDark', 'woodDarkSide', 'woodDarkLight'],
  lacquer: ['lacquerTop', 'lacquer', 'lacquerSide', 'lacquerLight'],
  uph: ['uphTop', 'uph', 'uphSide', 'uphLight'],
  uphDark: ['uphDarkTop', 'uphDark', 'uphDarkSide', 'uphDarkLight'],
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
function drawPart(ctx, view, part) {
  let byPart = marksByView.get(view);
  if (!byPart) { byPart = new Map(); marksByView.set(view, byPart); }
  let marks = byPart.get(part);
  if (!marks) { marks = partMarks(view, part); byPart.set(part, marks); }
  replay(ctx, marks);
}

const camDist = (x, y, z) => Math.hypot(x - CAMERA.x, y - CAMERA.y, z - CAMERA.z);
// ---------------------------------------------------------------- the cat --
// THE STYLE: a cute, minimal black-cat silhouette. One pure black fill, no
// outline, no shading; large white ring eyes; ears as sharp triangles off the
// top of the head; three white whiskers a side; a thick tapered tail; and NO
// VISIBLE LEGS — a low soft body with four paws under it.
//
// THE BODY IS HUNG ON ITS LEGS, so a step can be seen in it. Each leg gives the
// silhouette three things and nothing else: a BLADE (the shoulder or haunch it
// hangs from, up as it bears, swinging against the paw), a MASS (the thigh or
// the chest, part of the way down to the paw, so it follows the paw and lifts
// with it), and a STUB from that mass to the paw. The body's skirt hangs a paw's
// height off the floor: a planted paw stands below it, and one picked up goes
// into it. A belly slung between the two ends keeps the underside a shallow
// arch. No knee and no joint survives, whatever the rig did with them.
//
// Every number here is a drawing proportion, in world cm or as a factor on the
// rig's own radius, and none of it reaches the motion.
const STYLE = {
  body: 1.06,                // the spine's discs, rounder than the rig's
  head: 1.34,                // the head and everything on it, about its centre: big, cute
  earTip: 1.08,              // the ear's tip pushed further out: a sharper point
  muzzle: 0.8,               // a small snout, read only in profile
  mass: [5.0, 6.0],          // the chest and the thigh
  massAt: [0.40, 0.40],      // how far DOWN the leg each sits
  massOut: [0.56, 0.62],     // and how far OUT toward the paw: further, so the haunch swings with its step and the stub stays short
  blade: [6.0, 7.0],         // the shoulder blade and the haunch
  bladeUp: [1.5, 0.6],       // over the joint
  bladeSwing: [-0.2, 0.1],   // of the paw's lead: a blade tips back as its paw reaches
  slim: 0.3,                 // how much an upright back narrows the shoulders
  stub: 3.7, paw: 2.35, pawUp: 1.9, toe: 1.0,   // the stub's top, the paw, its centre's height, its toe
  belly: 6.2, bellyDrop: 4.9,// a disc slung under the middle of the back
  tail: [2.4, 0.95],         // root and tip radius
  eyeR: 1.6, eyeW: 0.45, eyeMinW: 1.4,    // a ring, cm; its stroke never under 1.4 px
  eyeFacing: -0.15,          // an eye is drawn until it has turned this far past profile
  whiskerLen: 6.4, whiskerW: 0.16, whiskerMinW: 0.75,
};
export const CAT_STYLE = STYLE;

const v3 = {
  add: (p, ...terms) => { const r = [...p]; for (const [k, v] of terms) { r[0] += v[0] * k; r[1] += v[1] * k; r[2] += v[2] * k; } return r; },
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit: (a) => { const m = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / m, a[1] / m, a[2] / m]; },
};
const toCamera = (q) => v3.unit([CAMERA.x - q[0], CAMERA.y - q[1], CAMERA.z - q[2]]);

function disc(ctx, view, q, r) {
  const p = view.p(q[0], q[1], q[2]);
  discAt(ctx, p.x, p.y, Math.max(0.5, r * p.s));
}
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

// A circle's points on screen, sampled densely enough that a hull through them
// is its own tangent to a tenth of a pixel.
const RING_N = 32;
function ringPts(out, view, q, r) {
  const p = view.p(q[0], q[1], q[2]), R = Math.max(0.5, r * p.s);
  for (let k = 0; k < RING_N; k++) {
    const a = 2 * Math.PI * k / RING_N;
    out.push({ x: p.x + R * Math.cos(a), y: p.y + R * Math.sin(a) });
  }
}
function polyPath(ctx, P) {
  if (P.length < 3) return;
  ctx.moveTo(P[0].x, P[0].y);
  for (let k = 1; k < P.length; k++) ctx.lineTo(P[k].x, P[k].y);
  ctx.closePath();
}

// The cat's drawing geometry, in world cm, from the rig: the parts the
// silhouette is made of, and where the face's marks go. Pure, so the gate can
// measure it.
export function catShape(rig) {
  const H = rig.head, k = STYLE.head;
  const scaleOnHead = (q, f = k) => v3.add(H.c, [f, v3.sub(q, H.c)]);
  const torso = rig.spine.slice(0, 6).map(s => ({ p: s.p, r: s.r * STYLE.body }));
  const neck = rig.spine[rig.spine.length - 1];
  const up = [0, 1, 0];
  // the body's forward on the floor, for a toe and for a blade's swing
  const A = rig.spine[1].p, Z = rig.spine[5].p, fl = Math.hypot(Z[0] - A[0], Z[2] - A[2]) || 1;
  const fwd = [(Z[0] - A[0]) / fl, 0, (Z[2] - A[2]) / fl];
  // how upright the back is: a sitting cat's shoulders slope into its neck, and
  // a leaping one's body draws out long
  const upright = Math.min(1, Math.abs(Z[1] - A[1]) / (Math.hypot(fl, Z[1] - A[1]) || 1)), slim = 1 - STYLE.slim * upright * upright;
  const limbs = rig.legs.map((L) => {
    const j = L.fore ? 0 : 1, r = STYLE.mass[j];
    const paw = v3.add(L.paw, [STYLE.pawUp, up]);
    const d = v3.sub(paw, L.root), o = STYLE.massOut[j];
    const c = [L.root[0] + o * d[0], L.root[1] + STYLE.massAt[j] * d[1], L.root[2] + o * d[2]];
    // sitting and lying, the thigh rests on the floor instead of sinking in it
    if (rig.ground != null) { const lo = rig.ground + r - 0.5, gap = c[1] - lo; c[1] = lo + (gap + Math.sqrt(gap * gap + 1)) / 2; }
    return { fore: L.fore, paw, toe: v3.add(paw, [STYLE.toe, fwd], [-0.35, up]), mass: { p: c, r },
      blade: { p: v3.add(L.root, [STYLE.bladeUp[j], up], [STYLE.bladeSwing[j] * L.lead, fwd], [L.fore ? -7 * upright * upright : 0, up]), r: STYLE.blade[j] * (L.fore ? slim : 1) } };
  });
  const m3 = rig.spine[3];
  const bellyY = m3.p[1] - STYLE.bellyDrop;
  const belly = { p: [m3.p[0], rig.ground != null ? Math.max(bellyY, rig.ground + STYLE.belly - 0.6) : bellyY, m3.p[2]], r: STYLE.belly };
  const ears = rig.ears.map(([a, tip, b]) => [scaleOnHead(a), scaleOnHead(tip, k * STYLE.earTip), scaleOnHead(b)]);
  const n = rig.tail.length;
  const tail = rig.tail.map((t, i) => ({ p: t.p, r: STYLE.tail[1] + (STYLE.tail[0] - STYLE.tail[1]) * Math.pow(1 - i / (n - 1), 1.15) }));
  const eyes = rig.eyes.map(e => ({ c: scaleOnHead(e.c), n: e.n, open: e.open }));
  const muzzle = { c: scaleOnHead(rig.muzzle.c), r: rig.muzzle.r * STYLE.muzzle };
  return { torso, neck: { p: neck.p, r: neck.r }, head: { c: H.c, r: H.r * k, f: v3.unit(H.f), s: v3.unit(H.s), u: v3.unit(H.u) }, muzzle, ears, tail, limbs, belly, eyes };
}

// ONE SILHOUETTE, ONE FILL. Everything in the cat's ink — the body's two ends,
// the stubs, tail, body, neck, head, muzzle, ears — goes into a single path and is
// filled once, so no two parts meet along an anti-aliased edge (two fills of
// one colour that only touch leave a hairline of the ground between them).
// Then the face, in white, on top: rings for eyes and three whiskers a side.
export function drawCat(ctx, view, rig) {
  const S = catShape(rig);
  ctx.beginPath();
  // each end of the body: the convex hull of its half of the spine, its two
  // masses, its two blades and the belly, wound as ctx.arc is. The blades are IN
  // the hull, so a shoulder coming up lifts the line of the back and is not a
  // knob standing on it
  for (const fore of [true, false]) {
    const pts = [];
    for (const t of fore ? S.torso.slice(3) : S.torso.slice(0, 4)) ringPts(pts, view, t.p, t.r);
    for (const L of S.limbs) if (L.fore === fore) { ringPts(pts, view, L.mass.p, L.mass.r); ringPts(pts, view, L.blade.p, L.blade.r); }
    ringPts(pts, view, S.belly.p, S.belly.r);
    polyPath(ctx, hull(pts));
  }
  for (const L of S.limbs) {
    capsule(ctx, view, L.mass.p, L.paw, STYLE.stub, STYLE.paw);
    capsule(ctx, view, L.paw, L.toe, STYLE.paw, STYLE.paw * 0.86);
  }
  for (let i = 0; i < S.tail.length - 1; i++) capsule(ctx, view, S.tail[i].p, S.tail[i + 1].p, S.tail[i].r, S.tail[i + 1].r);
  for (let i = 0; i < S.torso.length - 1; i++) capsule(ctx, view, S.torso[i].p, S.torso[i + 1].p, S.torso[i].r, S.torso[i + 1].r);
  capsule(ctx, view, S.torso[S.torso.length - 1].p, S.neck.p, S.torso[S.torso.length - 1].r, S.neck.r * 1.05);
  capsule(ctx, view, S.neck.p, S.head.c, S.neck.r * 1.05, S.head.r * 0.72);
  disc(ctx, view, S.head.c, S.head.r);
  disc(ctx, view, S.muzzle.c, S.muzzle.r);
  // THE EARS ARE CUT FROM PAPER FACING THE CAMERA. The rig's ear is a flat
  // triangle in the head's fore-and-up plane, so head-on it is seen edge-on
  // as a hairline spike. Here an ear keeps the rig's base and tip but is drawn
  // as a triangle of its own true width across the screen line from base to
  // tip, the tip at least 1.35 base-widths out (pushed out from the head's
  // centre where the ear points straight at the lens).
  const ph = view.p(S.head.c[0], S.head.c[1], S.head.c[2]);
  for (const [qa, qt, qb] of S.ears) {
    const pb = view.p((qa[0] + qb[0]) / 2, (qa[1] + qb[1]) / 2, (qa[2] + qb[2]) / 2), pt = view.p(qt[0], qt[1], qt[2]);
    const halfW = 0.5 * Math.hypot(qa[0] - qb[0], qa[1] - qb[1], qa[2] - qb[2]) * pb.s;
    let dx = pt.x - pb.x, dy = pt.y - pb.y, len = Math.hypot(dx, dy);
    const out = Math.hypot(pb.x - ph.x, pb.y - ph.y);
    if (len < 1e-6) { dx = pb.x - ph.x; dy = pb.y - ph.y; len = out || 1; if (!out) { dx = 0; dy = -1; len = 1; } }
    const ux = dx / len, uy = dy / len, h = Math.max(len, 3 * halfW * 0.9);
    const tip = { x: pb.x + ux * h, y: pb.y + uy * h };
    let a = { x: pb.x - uy * halfW, y: pb.y + ux * halfW }, c = { x: pb.x + uy * halfW, y: pb.y - ux * halfW };
    if ((tip.x - a.x) * (c.y - a.y) - (tip.y - a.y) * (c.x - a.x) < 0) [a, c] = [c, a];
    ctx.moveTo(a.x, a.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(c.x, c.y); ctx.closePath();
  }
  ctx.fillStyle = PALETTE.cat; ctx.fill('nonzero');
  // THE SAME PATH, STROKED HAIR-THIN IN THE SAME INK. Skia's analytic
  // antialiasing leaves a faint seam (7 % short of full cover, measured on a
  // 2x headless raster, on main as well) along an INTERNAL edge of an
  // overlapping nonzero path — the top of a disc inside the body, say. A
  // stroke of the one path in the one ink puts full cover on every such edge;
  // on the outer edge it grows the silhouette by half a pixel, no outline.
  ctx.strokeStyle = PALETTE.cat; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke();
  drawFace(ctx, view, S);
}

// THE FACE. The eyes carry a black cat on a dark chaise, so they are big, pure
// white and drawn whenever the face is turned toward the camera at all —
// head-on, three-quarter and in profile (the near eye), until it is turned this
// far past profile. A ring is foreshortened by how squarely it faces, but never
// below half its width, and it is kept inside the head's own disc so it never
// reads off the silhouette. Shut, it is a white arc; half shut, a squashed ring.
function drawFace(ctx, view, S) {
  const H = S.head, pc = view.p(H.c[0], H.c[1], H.c[2]), headR = H.r * pc.s;
  ctx.strokeStyle = PALETTE.eye;
  ctx.lineCap = 'round';
  // the head's up on screen: the rings stand on it
  const pu = view.p(H.c[0] + H.u[0], H.c[1] + H.u[1], H.c[2] + H.u[2]);
  const ux = pu.x - pc.x, uy = pu.y - pc.y;
  const rot = Math.hypot(ux, uy) > 1e-6 ? Math.atan2(uy, ux) + Math.PI / 2 : 0;
  const rings = [];
  for (const e of S.eyes) {
    const facing = v3.dot(toCamera(e.c), v3.unit(e.n));
    if (facing < STYLE.eyeFacing) continue;
    const p = view.p(e.c[0], e.c[1], e.c[2]);
    const R = STYLE.eyeR * p.s, w = Math.max(STYLE.eyeMinW, STYLE.eyeW * p.s);
    const rx = R * (0.62 + 0.38 * Math.max(0, Math.min(1, facing)));
    // inside the head disc, ring and stroke both
    let x = p.x, y = p.y;
    const dx = x - pc.x, dy = y - pc.y, d = Math.hypot(dx, dy), room = headR - R - w;
    if (d > room && d > 1e-6) { x = pc.x + dx * Math.max(0, room) / d; y = pc.y + dy * Math.max(0, room) / d; }
    rings.push({ x, y, R, rx, w, facing, open: e.open });
  }
  // two rings that would touch are one eye seen past the other: the nearer
  // (the one facing the camera more squarely) is drawn alone, as in profile
  if (rings.length === 2 && Math.hypot(rings[0].x - rings[1].x, rings[0].y - rings[1].y) < rings[0].rx + rings[1].rx + rings[0].w) {
    rings.splice(rings[0].facing >= rings[1].facing ? 1 : 0, 1);
  }
  for (const g of rings) {
    ctx.lineWidth = g.w;
    ctx.beginPath();
    if (g.open < 0.25) ctx.ellipse(g.x, g.y, g.rx, g.R * 0.6, rot, 0.12 * Math.PI, 0.88 * Math.PI);
    else ctx.ellipse(g.x, g.y, g.rx, g.R * Math.min(1, g.open), rot, 0, Math.PI * 2);
    ctx.stroke();
  }
  // whiskers: three a side from the cheek, fanned, drawn while that cheek is
  // turned toward the camera
  const m = S.muzzle.c, pm = view.p(m[0], m[1], m[2]);
  ctx.lineWidth = Math.max(STYLE.whiskerMinW, STYLE.whiskerW * pm.s);
  ctx.beginPath();
  for (const sg of [1, -1]) {
    const side = v3.add([0, 0, 0], [sg, H.s], [0.4, H.f]);
    if (v3.dot(toCamera(m), v3.unit(side)) < 0) continue;
    const root = v3.add(m, [sg * 1.0, H.s], [0.2, H.f]);
    for (const j of [-1, 0, 1]) {
      const dir = v3.unit(v3.add([0, 0, 0], [sg, H.s], [0.42, H.f], [0.3 * j - 0.06, H.u]));
      const a = view.p(...v3.add(root, [0.5, dir])), b = view.p(...v3.add(root, [STYLE.whiskerLen, dir]));
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();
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

export function drawActors(ctx, view, cats, legEdges, rigs) {
  ctx.clearRect(0, 0, view.w, view.h);
  for (const d of drawOrder(cats, legEdges)) {
    if (d.part) drawPart(ctx, view, d.part);
    else { drawShadow(ctx, view, cats[d.cat]); drawCat(ctx, view, rigs[d.cat]); }
  }
}

export { solveRig, pointInPoly };
