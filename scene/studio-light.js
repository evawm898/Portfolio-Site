// scene/studio-light.js — THE HOUR, AND WHAT IT DOES TO THE ROOM. DOM-free.
//
// WHERE THE SUN IS OVER BOSTON is computed from the clock and nothing else: the
// low-precision solar position (good to a hundredth of a degree this century),
// taken straight from the instant, so there is no time zone in it, no table of
// sunsets and no six o'clock. Every state below is a function of the sun's
// height, so the day is as long as the day is, all year.
//
// THE PALETTE STAYS ONE TABLE (studio-paint.js), and it is the room by day. A
// STATE IS THE LIGHT THAT FALLS ON IT: three rows, day, dusk and night, and the
// hour is a smooth mixture of them. Nothing switches; the lamps come up.
//
//   seen = paint x (ambient + window + lamps) + lift
//
// By day the light is 1 everywhere and the lift 0, so the day IS the palette.
// `lift` is what keeps the dark a colour: at night it holds every painted thing
// above the cats' value, and the cats are never multiplied by anything.
//
// THE LAMPS ARE IN THE ROOM, not painted on it. Each is a point in a shade that
// lets light straight out above and below and a little through its sides;
// `reach` works out what arrives at a place on a surface, less whatever
// furniture stands in the way. That is worked out once per view, as four still
// maps (window, lamp, lamp, and the paint), and the hour only mixes them.

import { ROOM, CAMERA, LAMPS, FURNITURE, wallPlan, bayProject } from './studio-room.js';

export const BOSTON = { lat: 42.3601, lon: -71.0589 };
const D = Math.PI / 180;

/** The sun's height over the horizon, in degrees, at an instant (ms since 1970). */
export function sunHeight(ms, at = BOSTON) {
  const d = ms / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * D, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D, e = (23.439 - 0.00000036 * d) * D;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const h = (gmst * 15 + at.lon) * D - ra;
  return Math.asin(Math.sin(at.lat * D) * Math.sin(dec) + Math.cos(at.lat * D) * Math.cos(dec) * Math.cos(h)) / D;
}

const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const ramp = (x, a, b) => smooth((x - a) / (b - a));

// THE THREE STATES. `amb` the light from everywhere, `win` what comes in at the
// windows, `lamp` the colour of a lamp full on, `lift` the dark's own colour (of
// 255), `street` the light outside, `panes` how many of the windows across the
// way are lit, `post` the streetlight.
export const STATES = {
  day: { amb: [1, 1, 1], win: [0, 0, 0], lift: [0, 0, 0], street: [1, 1, 1], streetLift: [0, 0, 0], panes: 0, post: 0 },
  dusk: { amb: [0.35, 0.36, 0.47], win: [0.24, 0.36, 0.62], lift: [10, 9, 15], street: [0.36, 0.48, 0.72], streetLift: [10, 14, 26], panes: 0.75, post: 0.8 },
  night: { amb: [0.03, 0.026, 0.034], win: [0.12, 0.10, 0.10], lift: [32, 26, 28], street: [0.10, 0.12, 0.17], streetLift: [27, 32, 52], panes: 1, post: 1 },
};
const LAMP = [1.16, 0.80, 0.47];      // a lamp's light on paint, full on

// where each state holds, by the sun's height in degrees: day from 10 up, dusk
// between 2 and -5 (sundown, and the half hour after it), night from -16 down: a
// little blue is left in the sky, and comes back, an hour and more from the sun
export function mixtureAt(height) {
  const day = ramp(height, 2, 10), night = 1 - ramp(height, -16, -5);
  return { day, dusk: 1 - day - night, night };
}
/** How far on the lamps are: they come up through the last of the day. */
export const lampsAt = (height) => 1 - ramp(height, 0.5, 6.5);

/** The light at an instant: a mixture of the states, and the lamps. */
export function lightAt(ms) {
  const height = sunHeight(ms), m = mixtureAt(height), on = lampsAt(height);
  const mix = (key) => { const at = (s) => STATES[s][key]; return Array.isArray(at('day')) ? [0, 1, 2].map(k => m.day * at('day')[k] + m.dusk * at('dusk')[k] + m.night * at('night')[k]) : m.day * at('day') + m.dusk * at('dusk') + m.night * at('night'); };
  return { height, mix: m, amb: mix('amb'), win: mix('win'), lift: mix('lift'), street: mix('street'), streetLift: mix('streetLift'), panes: mix('panes'), post: mix('post'),
    on, lamp: LAMP.map(x => x * on) };
}
export const isDay = (light) => light.mix.day >= 1 && light.on <= 0;

// ------------------------------------------------ what reaches a place in the room --
// the boxes that stand in a lamp's way
const BLOCKS = FURNITURE.filter(f => !f.lamp).flatMap(f => f.parts.filter(p => p.kind === 'cyl' || p.kind === 'extrude' || p.kind === 'box').map(p => p.bb));
function blocked(ax, ay, az, bx, by, bz) {
  for (const b of BLOCKS) {
    let t0 = 0.02, t1 = 0.97;
    const slab = (a, d, lo, hi) => { if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) t1 = -1; return; } const p = (lo - a) / d, q = (hi - a) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); };
    slab(ax, bx - ax, b.x0, b.x1); if (t1 <= t0) continue;
    slab(ay, by - ay, b.y0, b.y1); if (t1 <= t0) continue;
    slab(az, bz - az, b.z0, b.z1); if (t1 > t0) return true;
  }
  return false;
}
// the bulb is not a point: a few places on it, so a shadow has a soft edge
const BULB = [[0, 0, 0], [4, 0, 1], [-3, 0, 3], [1, 0, -4], [0, 3, 0]];

/** What lamp `L` sends to a place, facing `n`. */
export function reach(L, x, y, z, nx, ny, nz, shadows = true) {
  const dx = x - L.x, dy = y - L.y, dz = z - L.z, r = Math.hypot(dx, dy, dz) || 1;
  const facing = -(nx * dx + ny * dy + nz * dz) / r, on = Math.max(0, 0.30 + 0.70 * facing);
  if (on <= 0) return 0;
  // out of the top or the bottom of the shade, or through its side
  const open = 1 - ramp(Math.hypot(dx, dz) / Math.max(1e-3, Math.abs(dy)) / (dy < 0 ? L.down : L.up), 0.84, 1.3);
  let seen = 1;
  if (shadows) { seen = 0; for (const [u, v, w] of BULB) if (!blocked(L.x + u, L.y + v, L.z + w, x, y, z)) seen += 1 / BULB.length; }
  return (L.side + (1 - L.side) * open) * on * seen / (1 + (r / L.reach) ** 2) * L.power;
}

// the middle of each window's glass, and the way it faces
const WINDOWS = [0, 1, 2].flatMap((i) => {
  const a = ROOM.bay[i], b = ROOM.bay[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
  return [105, 215].map(y => ({ x: (a[0] + b[0]) / 2, y, z: (a[1] + b[1]) / 2, n }));
});
export function fromWindows(x, y, z, nx, ny, nz) {
  let sum = 0;
  for (const w of WINDOWS) {
    const dx = x - w.x, dy = y - w.y, dz = z - w.z, r = Math.hypot(dx, dy, dz) || 1;
    const out = (dx * w.n[0] + dz * w.n[1]) / r, facing = -(nx * dx + ny * dy + nz * dz) / r;
    if (out <= 0) continue;
    sum += out * Math.max(0, 0.25 + 0.75 * facing) / (1 + (r / 110) ** 2);
  }
  return sum / 2.2;
}

/** The light at a place, as a multiplier for each of red, green and blue. */
export function lightOn(light, x, y, z, n, shadows = false) {
  const w = fromWindows(x, y, z, ...n), l = LAMPS.reduce((s, L) => s + reach(L, x, y, z, n[0], n[1], n[2], shadows), 0);
  return [0, 1, 2].map(k => Math.min(1.12, light.amb[k] + light.win[k] * w + light.lamp[k] * l));
}
/** A paint colour (r, g, b of 255) in that light. */
export const seen = (rgb, L, lift) => `rgb(${[0, 1, 2].map(k => Math.min(255, Math.round(rgb[k] * L[k] + lift[k]))).join(',')})`;

// ------------------------------------------------------------------ the maps --
// WHAT IS SEEN AT EACH PLACE ON THE SCREEN, for the room itself: a sight line out
// to the first of the walls, the floor, the ceiling and the sill, on a grid a few
// pixels wide. What reaches each of those places from the windows and from each
// lamp never changes, so the hour is three numbers a cell.
export const CELL = 4;               // px, at 1280 across: finer than any edge a lamp makes
export function createLightMap(view) {
  const step = Math.max(3, CELL * view.w / 1280), w = Math.ceil(view.w / step) + 1, h = Math.ceil(view.h / step) + 1;
  const win = new Float32Array(w * h), lamp = new Float32Array(w * h);
  const plan = wallPlan(-140);
  for (let i = 0; i < w; i++) {
    const dx = (i * step - view.cx) / view.F;
    // the wall this column of the screen meets
    let tw = Infinity, nw = [0, -1];
    for (let s = 0; s < plan.length - 1; s++) {
      const [ax, az] = plan[s], ex = plan[s + 1][0] - ax, ez = plan[s + 1][1] - az, det = dx * ez - ex;
      if (Math.abs(det) < 1e-9) continue;
      const qx = ax - CAMERA.x, qz = az - CAMERA.z, t = (qx * ez - qz * ex) / det, u = (qx - dx * qz) / det;
      if (t > 1 && t < tw && u >= -1e-6 && u <= 1 + 1e-6) { tw = t; const m = Math.hypot(ex, ez); nw = [ez / m, -ex / m]; }
    }
    for (let j = 0; j < h; j++) {
      const dy = -(j * step - view.horizon) / view.F;
      let t = tw, n = [nw[0], 0, nw[1]];
      if (dy < 0 && -CAMERA.y / dy < t) { t = -CAMERA.y / dy; n = [0, 1, 0]; }
      if (dy > 0 && (ROOM.ceilY - CAMERA.y) / dy < t) { t = (ROOM.ceilY - CAMERA.y) / dy; n = [0, -1, 0]; }
      if (dy < 0) {
        const ts = (ROOM.sillY - CAMERA.y) / dy, sx = CAMERA.x + dx * ts, sz = CAMERA.z + ts;
        if (ts < t && sz > ROOM.backZ && Math.abs(sx) <= ROOM.openX && bayProject(sx, sz).d <= ROOM.sillDepth) { t = ts; n = [0, 1, 0]; }
      }
      const x = CAMERA.x + dx * t, y = CAMERA.y + dy * t, z = CAMERA.z + t, k = j * w + i;
      win[k] = fromWindows(x, y, z, ...n);
      for (const L of LAMPS) lamp[k] += reach(L, x, y, z, n[0], n[1], n[2]);
    }
  }
  // where two surfaces meet the light on them differs, and a grid would stair-step
  // along the join: each map is brushed out by a cell and a half
  for (const m of [win, lamp]) for (let pass = 0; pass < 2; pass++) soften(m, w, h);
  return { w, h, step, win, lamp };
}
function soften(m, w, h) {
  const line = (n, at) => { let a = m[at(0)], b = a; for (let i = 0; i < n; i++) { const c = m[at(Math.min(n - 1, i + 1))]; m[at(i)] = (a + 2 * b + c) / 4; a = b; b = c; } };
  for (let j = 0; j < h; j++) line(w, i => j * w + i);
  for (let i = 0; i < w; i++) line(h, j => j * w + i);
}
/** The maps mixed for the hour, into an image `w` by `h`. */
export function mixLight(map, light, data) {
  const [ar, ag, ab] = light.amb.map(x => x * 255), [wr, wg, wb] = light.win.map(x => x * 255), [lr, lg, lb] = light.lamp.map(x => x * 255);
  for (let k = 0, q = 0; k < map.win.length; k++, q += 4) {
    const w = map.win[k], l = map.lamp[k];
    data[q] = ar + wr * w + lr * l; data[q + 1] = ag + wg * w + lg * l; data[q + 2] = ab + wb * w + lb * l; data[q + 3] = 255;
  }
}

// ------------------------------------------------------------------ the scrub --
// SCROLL IS THE DAY, HELD BY THE WHEEL. It moves the hour away from now; let go
// and it comes back. The day is not evenly wound: through sundown and sunup a
// turn of the wheel moves the clock an eighth as far, because that is where the
// light is moving, so more of the wheel's travel is dusk than anything else.
export const HOURS_PER_PX = 1 / 95, TWILIGHT_PACE = 0.12, LET_GO = 0.9;
export function createClock(now) {
  return { now, off: 0, want: 0, v: 0, idle: Infinity };
}
export const clockTime = (C) => C.now + C.off * 3600000;
export function scrub(C, px) {
  // small bites, each at the pace of the hour it has got to
  let left = Math.max(-600, Math.min(600, px));
  while (Math.abs(left) > 1e-6) {
    const bite = Math.sign(left) * Math.min(8, Math.abs(left)), e = sunHeight(C.now + C.want * 3600000);
    const twilight = ramp(e, -12, -8) * (1 - ramp(e, 5, 8));
    C.want += bite * HOURS_PER_PX * (1 - (1 - TWILIGHT_PACE) * twilight);
    left -= bite;
  }
  C.idle = 0;
}
export function stepClock(C, now, dt) {
  C.now = now;
  C.idle += dt;
  if (C.idle > LET_GO && (C.want || C.off)) {
    // the short way home: half a day out or more, on round to now
    if (Math.abs(C.want) > 12) { const turn = 24 * Math.sign(C.want); C.want -= turn; C.off -= turn; }
    C.want = 0;
  }
  // following the wheel closely, and coming home slowly
  const om = C.idle > LET_GO ? 1.9 : 14, a = om * om * (C.want - C.off) - 2 * om * C.v;
  C.v += a * dt; C.off += C.v * dt;
  if (C.want === 0 && Math.abs(C.off) < 2e-4 && Math.abs(C.v) < 2e-3) { C.off = 0; C.v = 0; }
}
