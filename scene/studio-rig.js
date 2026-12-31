// scene/studio-rig.js — the cat's drawable skeleton. DOM-free.
//
// studio-cat.js decides where things ARE: the root, the hip and shoulder, the
// paws, the head's yaw and pitch, the tail's three springs. This file decides
// what that LOOKS like, as an animal: a trunk with a deep chest and a tucked
// waist, legs with an elbow, a stifle and a hock solved by two-bone IK down to
// the paws the motion planted, a head with a brow, a muzzle and two real ears
// that turns in three dimensions, and a tail that is the end of the spine. It
// owns no time and decides nothing about motion.
//
// EVERYTHING IS LAID OUT IN THE CAT'S LOCAL FRAME — u forward along the heading,
// v up, w to the side — then bent (a sleeping curl bends the whole animal round
// in plan), then carried to the world. Primitives come out in world centimetres
// and the drawing projects them, so the rig never sees a screen.
//
// THE TRUNK IS A RUN OF SECTIONS, not of balls. A cat's ribcage is deeper than it
// is wide, so a section is two circles, one along the back and one along the
// belly, `r` across and `d` from the middle to either edge. The sections run on
// one curve from the root of the tail to the back of the skull, sampled off a
// dozen named stations, so the line of the back has no corner in it.

import { local2world, toeWorld, loftOf, world2local, FOOT_NAMES, HIND_BONES } from './studio-cat.js';
import { CAMERA } from './studio-room.js';

const THIGH = HIND_BONES[0], SHIN = HIND_BONES[1], META = HIND_BONES[2];
const UPPER = 9.6, FORE = 9.9;
const FOOT_W = [3.6, -3.6, 4.0, -4.0];
const TAIL_N = 14, TAIL_SEG = 2.35;

// THE SHOULDER BLADE SLIDES, AND THE LIMB NEVER SNAPS STRAIGHT. A cat's
// scapula is not fixed to its ribs, so a reaching foreleg starts a little
// further toward its paw than a standing one; `slide` is how far the
// attachment may follow. Two-bone IK has a singularity at full extension —
// the knee angle is acos of something reaching 1, whose derivative is
// infinite — so a limb driven to its length WHIPS its knee straight in a frame.
// Here the span the bones are asked for is a SOFT limit: above SOFT_FROM of
// the full length it approaches (never reaches) the full length smoothly, and
// the difference is taken up by the slide (smoothly capped at `slide`). Only
// past both is the paw out of reach, and `over` says by how much.
const SOFT_FROM = 0.86, SOFT_TOP = 0.985;
// tanh: slope 1 and curvature 0 where it takes over, so the knee's motion
// stays continuous in its acceleration too, not only its velocity
function softSpan(d, full) {
  const d0 = SOFT_FROM * full, top = SOFT_TOP * full, w = top - d0;
  if (d <= d0) return d;
  return d0 + w * Math.tanh((d - d0) / w);
}
// and the same at the folded end, where the bones cannot overlap
function softFloor(d, low) {
  const band = 1.2;
  if (d >= low + band) return d;
  return low + band * (1 + Math.tanh((d - low - band) / band));
}
const softCap = (x, cap) => (cap <= 0 ? 0 : cap * Math.tanh(x / cap));
function ik2(ax, ay, bx, by, l1, l2, sign, slide = 0) {
  let dx = bx - ax, dy = by - ay;
  let d = Math.hypot(dx, dy);
  const full = l1 + l2;
  const ext = d / full;
  const want = softSpan(d, full);
  const m = softCap(d - want, slide);
  if (m > 0 && d > 1e-9) { ax += dx * m / d; ay += dy * m / d; dx = bx - ax; dy = by - ay; d = Math.hypot(dx, dy); }
  const dmax = softSpan(1e9, full) - 1e-6, dmin = Math.abs(l1 - l2) + 0.2;
  let reached = true;
  // past the slide's reach the soft span still bends the limb short of its
  // paw: that shortfall is the paw drawn off its plant
  const span = Math.min(d, want);
  const over = Math.max(0, d - span);
  if (over > 1e-6) { dx *= span / d; dy *= span / d; d = span; reached = over < 0.05; }
  void dmax;
  { const d2 = softFloor(d, dmin); if (d2 !== d) { const k = d2 / Math.max(1e-6, d); dx *= k; dy *= k; d = d2; } }
  const base = Math.atan2(dy, dx);
  const c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const a = Math.acos(c);
  return { ax, ay, jx: ax + l1 * Math.cos(base + sign * a), jy: ay + l1 * Math.sin(base + sign * a), ex: ax + dx, ey: ay + dy, reached, over, ext, slid: m };
}

// The sleeping curl: the body's centre line bent onto an arc in plan.
// Written so it has no switch-over at small bend: sin(ku)/k and (1-cos ku)/k
// are carried through sinc, which is smooth through zero — a cutoff here was
// a jump in the drawing every time a cat uncurled past it.
const sinc = (x) => (Math.abs(x) < 1e-4 ? 1 - x * x / 6 : Math.sin(x) / x);
function bender(b) {
  if (b === 0) return (u, v, w) => [u, v, w];
  const k = b * Math.PI / 30;
  return (u, v, w) => {
    const s = Math.sin(k * u), c = Math.cos(k * u), h = k * u / 2;
    return [u * sinc(k * u) - w * s, v, Math.sin(h) * u * sinc(h) + w * c];
  };
}

// ------------------------------------------------------------- the anatomy --
// THE TRUNK'S STATIONS, in the frame of the line from hip to shoulder: `k` along
// it (0 the hip, 1 the shoulder), `up` off it toward the back, `d` half the
// depth, `r` half the width. Read down the `d` column: narrow at the root of the
// tail, deep over the haunch, tucked at the loin, deepest at the ribs behind the
// elbow, and falling away up the neck.
const TRUNK = [
  { k: -0.36, up: 2.7, d: 2.0, r: 2.0, arch: 0 },
  { k: -0.23, up: 1.7, d: 4.0, r: 3.8, arch: 0 },
  { k: 0.0, up: 0.6, d: 5.9, r: 5.0, arch: 0.25 },
  { k: 0.28, up: 1.0, d: 5.2, r: 4.7, arch: 0.8 },
  { k: 0.54, up: 0.1, d: 6.1, r: 5.1, arch: 1 },
  { k: 0.80, up: -0.8, d: 7.1, r: 5.4, arch: 0.6 },
  { k: 1.03, up: -0.1, d: 6.9, r: 5.0, arch: 0 },
];
const HEAD = 1.12;                // the head's size, of the measurements below
const PER = 3;                    // sections between two stations
const smooth01 = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * k * (10 - 15 * k + 6 * k * k); };
const softly = (x, cap) => cap * Math.tanh(x / cap);
// a soft floor: v stays at or above `lo`, taking to it over `SOFT` either side with
// no step in its rate or in that rate's, and is untouched above that
const SOFT = 1.6;
const above = (v, lo) => { const x = (v - lo) / SOFT; return x >= 1 ? v : x <= -1 ? lo : lo + SOFT * (x + 1) ** 3 * (3 - x) / 16; };
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export function solveRig(cat) {
  const c = cat.ch;
  const G = cat.life;
  // the spine bends into a turn; the paws do not (they are planted)
  const B = bender(c.bend + G.turn), Bp = bender(c.bend);
  // about the body's own middle, never the frame's origin: a jump moves that
  // origin under the cat at the moment it leaves the ground
  const um = (c.hipU + c.shU) / 2;
  const carry = (b) => (u, v, w) => { const q = b(u - um, v, w); return local2world(cat, q[0] + um, q[1], q[2]); };
  const W = carry(B), Wp = carry(Bp);
  const breathe = Math.sin(cat.breath * Math.PI * 2);
  // the surface it is on, in its own frame: nothing drawn sinks below it. Going
  // up, that is the surface it is leaving, until it is well clear of it; pouring
  // off an edge there is none in front of it
  const J = cat.free && cat.free.jump, floor = !cat.free ? 0 : J && J.kind === 'up' ? J.srcY - cat.pos[1] : -1e3;

  // --- trunk
  const hip = [c.hipU + G.lean, c.hipH + G.hip], sh = [c.shU + G.lean, c.shH + G.sh];
  const du = sh[0] - hip[0], dv = sh[1] - hip[1];
  const L = Math.hypot(du, dv) || 1;
  const d = [du / L, dv / L], n = [-d[1], d[0]];
  const sway = c.hipSway + G.hipW, swaySh = G.shW;
  const at = (k, up, w = 0) => [hip[0] + d[0] * L * k + n[0] * up, hip[1] + d[1] * L * k + n[1] * up, w];
  const side = (k) => sway * (1 - k) + swaySh * k;
  const stations = TRUNK.map((s, i) => {
    const q = at(s.k, s.up + c.arch * s.arch, side(s.k));
    return { q, d: s.d + (i === 4 || i === 5 ? 0.25 * breathe : 0), r: s.r + (i === 4 || i === 5 ? 0.2 * breathe : 0) };
  });

  // --- head, in three dimensions
  const H = cat.head;
  const yaw = H.yaw, pitch = H.pitch + G.headP;
  const e = c.neck + 0.45 * pitch;
  const ny = yaw * 0.55;
  const nape = [sh[0] + d[0] * 3.0 + n[0] * 3.4, sh[1] + d[1] * 3.0 + n[1] * 3.4, swaySh * 0.7];
  const NECK = 7.6;
  const hc = [nape[0] + NECK * Math.cos(e) * Math.cos(ny) + G.headU, nape[1] + NECK * Math.sin(e) + G.headV - G.sh * 0.6, nape[2] * 0.5 + NECK * Math.cos(e) * Math.sin(ny)];
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const hf = [cp * cy, sp, cp * sy];              // facing
  const hs = [-sy, 0, cy];                          // its side
  const hu = [-sp * cy, cp, -sp * sy];              // its up
  const onHead = (f0, s0, u0) => { const f = f0 * HEAD, s = s0 * HEAD, u = u0 * HEAD; return [hc[0] + hf[0] * f + hs[0] * s + hu[0] * u, hc[1] + hf[1] * f + hs[1] * s + hu[1] * u, hc[2] + hf[2] * f + hs[2] * s + hu[2] * u]; };

  // the neck: out of the shoulders, up to the back of the skull
  const back = onHead(-1.2, 0, -0.2);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const chest = at(1.16, 1.5, swaySh);
  stations.push({ q: mix(chest, back, 0.24), d: 5.7, r: 4.4 });
  stations.push({ q: mix(chest, back, 0.64), d: 4.7, r: 3.9 });
  stations.push({ q: back, d: 4.1, r: 3.7 });

  // the stations, run through as one curve, each section standing square to it
  const curve = [];
  const S = (i) => stations[Math.max(0, Math.min(stations.length - 1, i))];
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < PER; j++) {
    const t = j / PER, [a, b, p, q] = [S(i - 1), S(i), S(i + 1), S(i + 2)];
    curve.push({ q: [0, 1, 2].map(m => cr(a.q[m], b.q[m], p.q[m], q.q[m], t)), d: cr(a.d, b.d, p.d, q.d, t), r: cr(a.r, b.r, p.r, q.r, t) });
  }
  curve.push(stations[stations.length - 1]);
  const trunk = curve.map((s, i) => {
    const a = curve[Math.max(0, i - 1)].q, b = curve[Math.min(curve.length - 1, i + 1)].q;
    const tu = b[0] - a[0], tv = b[1] - a[1], m = Math.hypot(tu, tv) || 1, off = Math.max(0, s.d - s.r);
    // the belly's circle rests on the floor, as the back's does
    const top = [s.q[0] - tv / m * off, above(s.q[1] + tu / m * off, floor + s.r - 0.4), s.q[2]];
    const low = [s.q[0] + tv / m * off, above(s.q[1] - tu / m * off, floor + s.r - 0.4), s.q[2]];
    return { a: W(...top), b: W(...low), r: s.r };
  });

  // --- legs
  const tuck = smooth01(Math.abs(c.bend) / 0.7);
  const legs = [];
  let unreached = 0, over = 0, ext = 0, lastOver = 0;
  for (let i = 0; i < 4; i++) {
    const fore = i < 2;
    const toe = world2local(cat, toeWorld(cat, i));
    // off a surface and onto one, a leg's joints clear the surface its own paw is on
    const [loft, sy, posed] = loftOf(cat, i), held = 1 - (cat.free ? loft : posed), ground = cat.free ? sy - cat.pos[1] : 0;
    const clear = (v, lo) => v + (above(v, ground + lo) - v) * held;
    // curled up, the paws are folded in under the chin, inside the ring
    if (tuck > 0) { toe[0] += (toe[0] * 0.45 - toe[0]) * tuck; toe[2] += (4.5 * Math.sign(c.bend) - toe[2]) * tuck; }
    // it hangs from close in and stands a little wider
    const aw = FOOT_W[i] * (fore ? 0.7 : 0.6) + (fore ? swaySh : sway) * 0.8;
    const A = fore ? [sh[0] + d[0] * 1.9 - n[0] * 2.0, sh[1] + d[1] * 1.9 - n[1] * 2.0 + G.blade[i] * 0.5]
                   : [hip[0] + n[0] * 0.4, hip[1] + n[1] * 0.4 + G.blade[i] * 0.5];
    // THE FOOT ROLLS OVER ITS TOES. Ahead of the hip the hock hangs back; as the
    // body passes over the paw it comes up and over; picked up, the paw trails
    // from the hock and the wrist, and swings through to point where it lands.
    const lift = Math.max(0, cat.free ? 0 : toe[1]), trail = smooth01(lift / 5);
    let pts;
    if (fore) {
      const roll = G.a * softly(0.04 * (toe[0] - A[0]), 0.62);
      const ang = 0.52 + roll - 1.05 * trail * G.a;           // the paw's lean back from the wrist, from upright
      const wrist = [toe[0] - 2.8 * Math.sin(ang), toe[1] + 2.8 * Math.cos(ang)];
      const s = ik2(A[0], A[1], wrist[0], wrist[1], UPPER, FORE, -1, 3.2);
      if (!s.reached) unreached++;
      over = Math.max(over, s.over); ext = Math.max(ext, s.ext); lastOver = s.over;
      pts = [[s.ax, s.ay], [s.jx, s.jy], [s.ex, s.ey], [s.ex + 2.8 * Math.sin(ang), s.ey - 2.8 * Math.cos(ang)]];
    } else {
      const roll = G.a * softly(0.038 * (toe[0] - A[0] + 1), 0.58);
      const ang = c.hock + roll - 0.75 * trail * G.a;
      const hock = [toe[0] - META * Math.sin(ang), toe[1] + META * Math.cos(ang)];
      const s = ik2(A[0], A[1], hock[0], hock[1], THIGH, SHIN, +1, 1.6);
      if (!s.reached) unreached++;
      over = Math.max(over, s.over); ext = Math.max(ext, s.ext); lastOver = s.over;
      pts = [[s.ax, s.ay], [s.jx, s.jy], [s.ex, s.ey], [s.ex + META * Math.sin(ang), s.ey - META * Math.cos(ang)]];
    }
    const tw = toe[2], lo = fore ? [0, 2.2, 1.5, 0] : [0, 3.0, 1.6, 0];
    const world = pts.map((p, k) => Wp(p[0], k && k < 3 ? clear(p[1], lo[k]) : p[1], aw + (tw - aw) * (k / 3)));
    // the toes: forward of the paw along the floor, or on from the leg in the air
    const down = 1 - Math.max(trail * G.a, cat.free ? 0.75 * loft : 0);
    const shank = [pts[3][0] - pts[2][0], pts[3][1] - pts[2][1]], sl = Math.hypot(shank[0], shank[1]) || 1;
    const tip = [pts[3][0] + 2.3 * (down + (1 - down) * shank[0] / sl), pts[3][1] + 2.0 * (1 - down) * shank[1] / sl];
    legs.push({ i, fore, name: FOOT_NAMES[i], pts: world, paw: world[3], toe: Wp(tip[0], held > 0.5 ? Math.max(tip[1], ground) : tip[1], tw), over: lastOver, lead: toe[0] - A[0] });
  }
  // the seat: where the thighs' muscle meets the root of the tail
  const seat = [1, -1].map((sg) => { const q = at(-0.2, -1.0); return W(q[0], above(q[1], floor + 2.8), side(-0.2) + 1.9 * sg); });

  // --- tail: THE SPINE, CARRIED ON. It leaves the rump along the line of the back
  // and only then takes up the angle it is held at, so there is no joint.
  const tail = [];
  const T = cat.tail;
  let p = at(-0.35, 2.7, sway);
  tail.push(W(p[0], above(p[1], floor + 1.6), p[2]));
  const line = -Math.atan2(d[1], d[0]);
  for (let k = 1; k <= TAIL_N; k++) {
    const f = k / TAIL_N;
    // the chain's lag at this point along the tail
    const x = f * G.ty.length - 1, j = Math.max(0, Math.min(G.ty.length - 2, Math.floor(x))), t = Math.max(0, x - j);
    const near = f * G.ty.length < 1 ? f * G.ty.length : 1;
    const lagY = 1.4 * Math.tanh((G.ty[j] + (G.ty[j + 1] - G.ty[j]) * t) * near / 1.4), lagV = (G.tv[j] + (G.tv[j + 1] - G.tv[j]) * t) * near;
    const take = smooth01(f / 0.42);
    const up = line * (1 - take) + T.a * take + T.c * f * f * 1.15 + lagV;
    const ph = T.s * f * 1.25 - lagY;
    const dir = [-Math.cos(up) * Math.cos(ph), Math.sin(up), Math.sin(ph) * 0.95];
    const m = Math.hypot(dir[0], dir[1], dir[2]);
    p = [p[0] + TAIL_SEG * dir[0] / m, p[1] + TAIL_SEG * dir[1] / m, p[2] + TAIL_SEG * dir[2] / m];
    tail.push(W(p[0], above(p[1], floor + 1.0), p[2]));
  }

  // --- which side faces the camera
  const toCam = (q) => Math.hypot(q[0] - CAMERA.x, q[1] - CAMERA.y, q[2] - CAMERA.z);
  const nearSign = toCam(local2world(cat, 0, 10, 6)) < toCam(local2world(cat, 0, 10, -6)) ? 1 : -1;

  // THE EARS ARE LEAVES STOOD ON THE SKULL: a base with a width and a thickness,
  // drawn up to a point, so each is a triangle from every side. A flick turns
  // the point out and back.
  const ears = [1, -1].map((sg) => {
    const flick = sg > 0 ? c.earL : c.earR;
    const base = [[1.3, 0.8, 3.4], [1.0, 4.0, 1.2], [-2.7, 3.6, 0.9], [-2.5, 1.1, 2.9]].map(([f, s, u]) => W(...onHead(f, s * sg, u)));
    return { base, tip: W(...onHead(-0.9 - 2.6 * flick, (4.1 + 1.5 * flick) * sg, 7.8 - 1.8 * flick)) };
  });
  const dir = (v) => { const a = W(...hc), b = W(hc[0] + v[0], hc[1] + v[1], hc[2] + v[2]); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
  const bead = (f, s, u, r) => ({ p: W(...onHead(f, s, u)), r: r * HEAD });
  return {
    // what a click and a box are measured against: seven discs down the middle
    spine: [-0.16, 0, 0.24, 0.5, 0.76, 1].map((k, i) => ({ p: W(...at(k, (i % 5 ? c.arch * 0.6 : 0), side(k))), r: 6.4 })).concat([{ p: W(...nape), r: 4.4 }]),
    trunk, seat,
    head: { c: W(...hc), r: 4.7, f: dir(hf), s: dir(hs), u: dir(hu),
      skull: bead(-0.3, 0, 0.3, 4.3), brow: bead(1.7, 0, 0.6, 3.0), nose: bead(5.0, 0, -1.1, 1.05), chin: bead(3.6, 0, -2.5, 1.25),
      cheeks: [bead(0.9, 1.9, -1.1, 2.9), bead(0.9, -1.9, -1.1, 2.9)], pads: [bead(3.9, 0.8, -1.7, 1.45), bead(3.9, -0.8, -1.7, 1.45)] },
    ears,
    eyes: [1, -1].map((sg) => ({ c: W(...onHead(3.1, 1.9 * sg, 0.7)), n: dir([0, 1, 2].map(k => 0.74 * hf[k] + 0.62 * sg * hs[k] + 0.12 * hu[k])), open: Math.max(0, 1 - Math.max(c.blink, c.lid)) })),
    legs, tail: tail.map(q => ({ p: q, r: 1.2 })), nearSign, unreached, over, ext, ground: cat.free ? null : cat.pos[1],
  };
}
