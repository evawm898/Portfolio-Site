// scene/studio-rain.js — THE RAIN IN SCENE 4. It is always raining. DOM-free.
//
// Two waters, both on the far side of the room's own canvas, so nothing inside
// is wet: the rain FALLING between the street and the house, and the water ON
// the glass — beads that cling and slowly fill, and now and then one that lets
// go and runs, stopping and starting, with a trail that breaks up behind it.
//
// THE WHOLE OF IT IS A FUNCTION OF ONE NUMBER, the rain's own clock. There is no
// list of drops to keep and nothing to start or stop, so it has no first frame,
// no seam and no clear state; the same clock always draws the same rain. The
// clock is all that reduced motion touches: it runs at REDUCED_RATE.
//
// THE MARKS ARE THE BRUSH'S. Each streak, bead and trail is a stroke of scene
// 3's `brush`. Those that keep their shape are laid down once per view and
// stamped; a trail, which grows, is brushed afresh.

import { brush } from './beach-brush.js';
import { ROOM } from './studio-room.js';
import { FACETS, glassCorners, halo, POSTS } from './studio-backdrop.js';
import { PALETTE, rgbOf, recorder, stroke, streamFor } from './studio-paint.js';
import { isDay, seen } from './studio-light.js';

export const REDUCED_RATE = 0.22;

// a number in [0, 1) from a few integers: every drop's own, forever
function hash(a, b, c = 0) {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b) ^ Math.imul(c + 13, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };

// HOW HARD IT RAINS: a slow wander inside a narrow band, three periods that
// never line up. The share of the drops that are falling at time t.
export const INTENSITY = { low: 0.66, high: 0.9 };
export function intensity(t) {
  const w = 0.5 * Math.sin(t * 2 * Math.PI / 71) + 0.3 * Math.sin(t * 2 * Math.PI / 43 + 1.3) + 0.2 * Math.sin(t * 2 * Math.PI / 113 + 4.1);
  return INTENSITY.low + (INTENSITY.high - INTENSITY.low) * (0.5 + 0.5 * w);
}

// THREE DISTANCES of falling rain, far to near: how many, how long a stroke (cm
// at the glass), how wide, how fast (cm/s at the glass) and how strongly laid.
// Far slower than water falls: it is a drawing of rain, seen from indoors.
const FALL = [
  { n: 150, len: [9, 16], w: 0.36, v: 105, a: 0.42, keys: ['rain'] },
  { n: 100, len: [17, 27], w: 0.5, v: 150, a: 0.5, keys: ['rainLight', 'rain'] },
  { n: 54, len: [28, 44], w: 0.68, v: 205, a: 0.6, keys: ['rainLight', 'rainLight', 'rain'] },
];
const SLANT = 0.075;              // the wind's lean, the same for all of it
const VARIANTS = 6;
const BEADS = 44, RUNS = 5;       // on each window

const stampsByView = new WeakMap();
function stamps(view) {
  let S = stampsByView.get(view);
  if (S) return S;
  const k = view.scaleAt(ROOM.bay[1][1]);
  const rec = (f) => { const r = recorder(); f(r); return r.marks; };
  S = {
    k,
    fall: FALL.map((F, j) => Array.from({ length: VARIANTS }, (_, i) => {
      const L = (F.len[0] + (F.len[1] - F.len[0]) * i / (VARIANTS - 1)) * k;
      return rec(r => stroke(r, [{ x: SLANT * L, y: -L }, { x: 0, y: 0 }], Math.max(0.9, F.w * k * 2), F.keys[i % F.keys.length], `fall${j}:${i}`, { vary: 0.35 }));
    })),
    // a bead: its weight gathered along the lower edge, the sky caught above
    bead: Array.from({ length: VARIANTS }, (_, i) => rec((r) => {
      const R = (0.55 + 0.27 * i) * k, arc = (a0, a1, q) => Array.from({ length: 9 }, (_, j) => { const a = a0 + (a1 - a0) * j / 8; return { x: q * R * Math.cos(a), y: q * R * 1.15 * Math.sin(a) }; });
      stroke(r, arc(-0.5, 3.6, 0.8), Math.max(0.9, R * 0.5), 'bead', `bead${i}`, { vary: 0.3 });
      stroke(r, arc(3.5, 5.3, 0.55), Math.max(0.9, R * 0.62), 'rainLight', `glint${i}`, { vary: 0.3 });
    })),
    glass: FACETS.map(F => glassCorners(F).map(q => view.p(q[0], q[1], q[2]))),
  };
  const all = S.glass.flat();
  S.box = { x0: Math.min(...all.map(p => p.x)), x1: Math.max(...all.map(p => p.x)), y0: Math.min(...all.map(p => p.y)), y1: Math.max(...all.map(p => p.y)) };
  stampsByView.set(view, S);
  return S;
}

function clipTo(ctx, quads) {
  ctx.beginPath();
  for (const q of quads) { q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); }
  ctx.clip();
}
// STAMPS ARE GATHERED AND FILLED TOGETHER: every mark of one colour at one of
// LEVELS strengths is one path and one fill, a couple of dozen fills a frame
// where a fill a drop would be hundreds.
const LEVELS = 10;
function gather() {
  const heaps = new Map();
  return {
    stamp(marks, x, y, alpha) {
      const q = Math.round(clamp01(alpha) * LEVELS);
      if (!q) return;
      for (const m of marks) {
        const id = `${m.key}|${q}`;
        let h = heaps.get(id);
        if (!h) heaps.set(id, h = []);
        h.push(m.pts, x, y);
      }
    },
    // the darks first, the light over them
    lay(ctx, keys, ink) {
      for (const key of keys) for (let q = 1; q <= LEVELS; q++) {
        const h = heaps.get(`${key}|${q}`);
        if (!h) continue;
        ctx.beginPath();
        for (let i = 0; i < h.length; i += 3) {
          const P = h[i], x = h[i + 1], y = h[i + 2];
          ctx.moveTo(P[0] + x, P[1] + y);
          for (let k = 2; k < P.length; k += 2) ctx.lineTo(P[k] + x, P[k + 1] + y);
          ctx.closePath();
        }
        ctx.globalAlpha = q / LEVELS;
        ctx.fillStyle = ink[key];
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

function drawFall(ctx, S, t, ink) {
  const { x0, x1, y0, y1 } = S.box, now = intensity(t);
  FALL.forEach((F, j) => {
    const G = gather();
    const Lmax = F.len[1] * S.k, H = y1 - y0 + Lmax, wide = x1 - x0 + SLANT * H;
    for (let i = 0; i < F.n; i++) {
      // each has its own pace; every time round it falls somewhere else
      const v = F.v * S.k * (0.85 + 0.3 * hash(j, i, 1)), turn = t * v / H + hash(j, i, 2), c = Math.floor(turn), f = turn - c;
      const there = smooth((now - hash(j, i, 3)) / 0.1);
      const y = y0 + f * H, x = x0 + hash(j, i, 100 + c) * wide - SLANT * f * H;
      if (x < x0 - 4 || x > x1 + 4) continue;
      G.stamp(S.fall[j][Math.floor(hash(j, i, 4) * VARIANTS)], x, y, F.a * there);
    }
    G.lay(ctx, ['rain', 'rainLight'], ink);
  });
}

// where a run has got to, `s` of the way through it: it hangs, slips, hangs
const slip = (s, m) => { const k = clamp01(s); return k - 0.82 * Math.sin(2 * Math.PI * m * k) / (2 * Math.PI * m); };
const TX = new Float64Array(26), TY = new Float64Array(26);

function drawGlass(ctx, view, S, F, t, ink) {
  const { glass: g, y0, y1 } = ROOM.win, w = F.i, H = y1 - y0, G = gather();
  const P = (u, y) => view.p(...F.at(u, y, -4.6));
  const bead = (u, y, size, alpha) => { const p = P(u, y); G.stamp(S.bead[Math.max(0, Math.min(VARIANTS - 1, Math.round(size)))], p.x, p.y, alpha); };
  // clinging: each fills over most of a minute, then is gone and another comes
  for (let i = 0; i < BEADS; i++) {
    const T = 34 + 40 * hash(w, i, 1), turn = t / T + hash(w, i, 2), c = Math.floor(turn), f = turn - c;
    const u = (hash(w, i, 10 + c) * 2 - 1) * (g - 3), y = y0 + 4 + hash(w, i, 5000 + c) * (H - 8);
    bead(u, y, hash(w, i, 3) * 2.4, 0.75 * smooth(f / 0.12) * smooth((1 - f) / 0.1));
  }
  // running
  for (let i = 0; i < RUNS; i++) {
    const T = 15 + 13 * hash(w, i, 21), turn = t / T + hash(w, i, 22), c = Math.floor(turn), f = turn - c, key = 40 + c;
    const from = y0 + H * (0.45 + 0.5 * hash(w, i, key)), to = y0 + 1 + (from - y0) * 0.45 * Math.max(0, hash(w, i, key + 9000) - 0.45);
    const u0 = (hash(w, i, key + 1000) * 2 - 1) * (g - 6), a = 6.28 * hash(w, i, key + 2000), m = 2 + Math.floor(3 * hash(w, i, key + 3000));
    const at = (y) => { const d = from - y; return u0 + 1.5 * (Math.sin(d * 0.055 + a) - Math.sin(a)) + 0.6 * (Math.sin(d * 0.17 + 2 * a) - Math.sin(2 * a)); };
    const GO = 0.34, END = 0.72;                 // it hangs, it runs, its trail dries
    if (f < GO) { bead(u0, from, 1 + 3 * f / GO, 0.85 * smooth(f / 0.1)); continue; }
    const q = slip((f - GO) / (END - GO), m), y = from + (to - from) * q;
    const dry = smooth((f - END) / (1 - END)), top = from + (y - from) * Math.max(0.0, dry * 0.9);
    if (top - y > 3) {
      for (let j = 0; j < 26; j++) { const yy = top + (y - top) * j / 25, p = P(at(yy), yy); TX[j] = p.x; TY[j] = p.y; }
      ctx.globalAlpha = 0.5 * (1 - dry);
      brush(ctx, TX, TY, Math.max(1, 0.95 * S.k), streamFor(`run${w}:${i}`), { n: 26, colour: ink.rainLight, passes: false, vary: 0.14 });
      for (let j = 0; j < 26; j++) TX[j] += 0.55 * S.k;
      ctx.globalAlpha = 0.34 * (1 - dry);
      brush(ctx, TX, TY, Math.max(0.8, 0.42 * S.k), streamFor(`side${w}:${i}`), { n: 26, colour: ink.bead, passes: false, vary: 0.14 });
      ctx.globalAlpha = 1;
    }
    // what it leaves behind
    for (let j = 1; j < 7; j++) {
      const yy = from + (to - from) * (j - 0.6 * hash(w, i * 7 + j, key + 4000)) / 7;
      bead(at(yy), yy, hash(w, i * 7 + j, 31) * 1.3, 0.7 * smooth((yy - y) / 6 - 0.6) * smooth((1 - f) / 0.12));
    }
    bead(at(y), y, 3.6, 0.9 * smooth((1 - f) / 0.2));
  }
  G.lay(ctx, ['bead', 'rainLight'], ink);
}

// THE RAIN IN THE HOUR'S LIGHT. It is water: it has the street's colour, a little
// brighter than what is behind it. Near the streetlight it has the lamp's.
const inkByLight = new WeakMap();
function inkFor(light) {
  if (!light || isDay(light)) return PALETTE;
  let ink = inkByLight.get(light);
  if (!ink) inkByLight.set(light, ink = Object.fromEntries(['rain', 'rainLight', 'bead'].map(k => [k, seen(rgbOf(PALETTE[k]), light.street.map(x => Math.min(1, x * 1.7 + 0.04)), light.streetLift)])));
  return ink;
}
// the streetlight through wet glass: a bloom that swells and shrinks a little as
// the water moves over it, a long smear down the pane under it, and every bead
// and streak inside it lit
function drawBloom(ctx, view, S, t, light, L) {
  const c = view.p(L.x, L.y, L.z), k = S.k * L.size, on = light.post;
  const breathe = 1 + 0.05 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 2.9 + 1) + 0.03 * Math.sin(t * 0.7 + 2);
  // the drops in it take its colour: drawn over them and nowhere else
  ctx.globalCompositeOperation = 'source-atop';
  const r = 78 * k, g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
  for (const [q, a] of [[0, 1], [0.3, 0.8], [0.7, 0.3], [1, 0]]) g.addColorStop(q, `rgba(${WARM.join(',')}, ${(a * on).toFixed(4)})`);
  ctx.fillStyle = g; ctx.fillRect(c.x - r, c.y - r, 2 * r, 2 * r);
  ctx.globalCompositeOperation = 'source-over';
  halo(ctx, c, 46 * k * breathe, on * 0.62, [[0, 1], [0.12, 0.62], [0.4, 0.22], [1, 0]]);
  ctx.save();
  ctx.translate(c.x, c.y); ctx.scale(0.13, 1);
  halo(ctx, { x: 0, y: 34 * k }, 74 * k * breathe, on * 0.34, [[0, 0.9], [0.4, 0.45], [1, 0]]);
  ctx.restore();
}
const WARM = rgbOf(PALETTE.lampWarm);

export function drawRain(ctx, view, t, light = null) {
  const S = stamps(view), b = S.box, ink = inkFor(light);
  ctx.clearRect(b.x0 - 2, b.y0 - 2, b.x1 - b.x0 + 4, b.y1 - b.y0 + 4);
  ctx.save();
  clipTo(ctx, S.glass);
  drawFall(ctx, S, t, ink);
  ctx.restore();
  for (const F of FACETS) {
    ctx.save();
    clipTo(ctx, [S.glass[F.i]]);
    drawGlass(ctx, view, S, F, t, ink);
    ctx.restore();
  }
  if (light && light.post > 0.004) { ctx.save(); clipTo(ctx, S.glass); for (const L of POSTS) drawBloom(ctx, view, S, t, light, L); ctx.restore(); }
}
