// scene/lamp-light.js — SCENE 5's LIGHT, and the still picture it falls on. DOM-free.
//
// FLAT ELEVATION. Nothing here is drawn with a camera: post, slabs and bricks are
// straight-on and the ground is a plain band. The only thing that says "depth" is
// how the light falls. Do not add perspective to any object.
//
// `airLight` AND `groundLight` ARE THE ONLY PLACES THAT KNOW WHERE THE LAMP REACHES.
// Everything that hangs in the air (rain, snow, moths) takes its brightness from the
// first and everything on the ground from the second, so a drop outside the light is
// unseen because it receives none, and not by a rule somebody keeps.
//
// The lamp's colour is the one accent, `LAMPLIGHT` in lamp-kit.js. Set to INK, the skies
// go grey with it and the same files draw the monochrome version.

import { INK, clamp, mix, rgb, sheet, smooth, vapour, drift, wave } from './lamp-kit.js';
import { paintSky, penOf, skyAt, skyOf } from './lamp-sky.js';
import { PLACES } from './lamp-places.js';

// haze: how much the air itself shows. fade: how fast that dies. reach: past this
// nothing is lit. Rain is thicker than clear air, snow thicker still, and mist most.
export const AIR = {
  clear:    { haze: 0.016, fade: 3.6, reach: 0.95 },
  petals:   { haze: 0.018, fade: 3.4, reach: 0.95 },
  leaves:   { haze: 0.020, fade: 3.3, reach: 0.95 },
  rain:     { haze: 0.044, fade: 2.6, reach: 0.82 },
  drizzle:  { haze: 0.064, fade: 2.3, reach: 0.74 },
  downpour: { haze: 0.056, fade: 2.6, reach: 0.72 },
  fat:      { haze: 0.024, fade: 3.2, reach: 0.90 },
  lines:    { haze: 0.026, fade: 3.0, reach: 0.95 },
  threads:  { haze: 0.024, fade: 3.0, reach: 0.95 },
  crossed:  { haze: 0.026, fade: 3.0, reach: 0.95 },
  squall:   { haze: 0.034, fade: 2.8, reach: 0.90 },
  broken:   { haze: 0.026, fade: 3.0, reach: 0.95 },
  inked:    { haze: 0.026, fade: 3.0, reach: 0.95 },
  dots:     { haze: 0.034, fade: 2.8, reach: 0.90 },
  snow:     { haze: 0.066, fade: 2.3, reach: 0.78 },
  dust:     { haze: 0.028, fade: 3.0, reach: 0.90 },
  mist:     { haze: 0.105, fade: 2.0, reach: 0.90 },
};
export const airOf = (w) => AIR[w.kind] || AIR[w.weather];

// WHERE THINGS STAND. `U` is the scene's unit: the height of the frame, or less on a
// tall narrow one so the lamp keeps its share of the width.
// A flooded pavement starts higher, at the lamp's own foot, to leave the mirror room.
export function layout(W, H, lamp, ground = 'dry') {
  const flood = ground === 'water', U = Math.min(H, W * 1.5), top = H * (flood ? 0.64 : 0.80), foot = flood ? top + 1 : H * 0.865;
  const x = W * (W > H ? 0.4 : 0.5);
  return {
    W, H, U, top, foot, x, lamp,
    fx: x / U, fy: foot / U,
    lights: lamp.lights.map(L => ({ x: x / U + L.x, y: foot / U + L.y })),
  };
}

// The lantern's solid roof and floor, by angle from straight down: a soft dark wedge
// along the post, open to the sides, dimmer above the roof.
function lantern(dx, dy, floor) {
  const a = Math.abs(Math.atan2(dx, dy)) * 180 / Math.PI;
  return floor + (1 - floor) * smooth(7, 30, a) * (1 - 0.72 * smooth(112, 150, a));
}

// what a mark hanging in the air receives (x, y in units)
export function airLight(at, air, x, y) {
  let e = 0;
  for (const L of at.lights) {
    const dx = x - L.x, dy = y - L.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d >= air.reach) continue;
    e += lantern(dx, dy, 0.3) * (1 - smooth(air.reach * 0.35, air.reach, d)) / (1 + (d / 0.2) ** 2);
  }
  return e / Math.sqrt(at.lights.length);
}
// what the air itself gives back
export function hazeLight(at, air, x, y) {
  let e = 0;
  for (const L of at.lights) {
    const dx = x - L.x, dy = y - L.y, d = Math.sqrt(dx * dx + dy * dy);
    e += lantern(dx, dy, 0.55) * air.haze / (d + 0.035) * Math.exp(-air.fade * d);
  }
  return e / Math.sqrt(at.lights.length);
}

const turn = (a) => Math.abs(((a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
// WHAT THE GROUND RECEIVES. The band's height stands for distance across it, at one
// fixed ratio everywhere. Three shades: the lantern's own floor, as a disc under it;
// its corner bars, as spokes; and the post, where a lantern hangs out to its side (a
// light on top of its post cannot throw that post's shadow anywhere but its foot).
export function groundLight(at, x, y, soft = 0) {
  let e = 0;
  for (const L of at.lights) {
    const h = at.fy - L.y, dx = x - L.x, dz = (y - at.fy) / 0.34, r = Math.sqrt(dx * dx + dz * dz);
    let k = (1 + (r / (h * (0.62 + 0.35 * soft))) ** 2) ** -1.5;
    k *= 1 - (1 - soft) * 0.62 * (1 - smooth(0.05, 0.17, r));
    const az = Math.atan2(dz, dx);
    for (const b of at.lamp.bars) k *= 1 - (1 - soft) * 0.5 * Math.exp(-((turn(az - b) / 0.1) ** 2)) * smooth(0.06, 0.2, r);
    const side = at.fx - L.x, away = Math.abs(side);
    if (away > 0.02 && r > away) k *= 1 - (1 - 0.7 * soft) * 0.72 * Math.exp(-((turn(az - (side > 0 ? 0 : Math.PI)) / (0.05 + at.lamp.post / away)) ** 2)) * smooth(away, away * 1.25, r);
    e += k;
  }
  return e / Math.sqrt(at.lights.length);
}

// a received amount as a brightness, and that brightness's colour: warm, going pale
// only where it is strong
export const bright = (e, strength) => 1 - Math.exp(-strength * e);
export function warmth(accent, v) {
  return mix(accent, accent === INK ? INK : [255, 250, 240], clamp(v * 1.5 - 0.75) * 0.7);
}

// --- the still picture --------------------------------------------------------

// A field as opaque light on black, to be ADDED. Dithered per channel: a slow
// gradient this dark shows its steps otherwise.
function field(at, accent, f, strength, unit) {
  const { W, H, U } = at, q = Math.max(2, Math.sqrt(W * H / 420000));
  const w = Math.ceil(W / q), h = Math.ceil(H / q);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  const kx = W / w / U, ky = H / h / U;
  for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p += 4) {
    const v = bright(f((i + 0.5) * kx, (j + 0.5) * ky), strength), pale = accent === INK ? 0 : clamp(v * 1.5 - 0.75) * 0.7;
    d[p] = (accent[0] + (255 - accent[0]) * pale) * v + unit();
    d[p + 1] = (accent[1] + (250 - accent[1]) * pale) * v + unit();
    d[p + 2] = (accent[2] + (240 - accent[2]) * pale) * v + unit();
    d[p + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

const MARK = { night: 0.05, dusk: 0.16, dawn: 0.3, day: 0.5 };       // ground marks by the sky's light alone
const EDGE = { night: 0.12, dusk: 0.3, dawn: 0.45, day: 0.6 };
const WHITEN = { night: 0.09, dusk: 0.3, dawn: 0.55, day: 0.72 };    // how pale snow lies under it
const LITTER = { petals: [246, 200, 210], leaves: [214, 108, 52] };

// Everything that does not move, painted once per world and per size, and the movers:
//   sky    the sky                                 skyMoves   stars, clouds, birds…
//   land   the place and the ground, over it       moves      water, windows, a train…
//   lit    what the lamp adds, on black; shown at the lamp's level
//   rims   the light caught along the lamp's own outline
//   smear  the reflection's dashes (wet ground)    front      mist, grass: over the lamp
export function paintWorld(at, world, { rand, scale = 1, accent, calm = false }) {
  const { W, H, U, top } = at, r = rand.unit, { time, weather, ground } = world, air = airOf(world), sky = skyOf(world.sky, accent === INK);
  const pen = penOf(sky), snow = ground === 'snow', flood = ground === 'water', wet = !flood && ground !== 'grass' && (ground === 'wet' || weather === 'rain');
  at.leftward = /tree|pine|peak/.test(world.place) && W > H;      // the moon keeps clear of what stands on the right
  const S = paintSky(at, sky, { rand, scale, calm });
  const D = sheet(W, H, scale), land = D.g, M = sheet(W, H, scale), moves = [], front = [];
  const horizon = skyAt(sky, 0.92), far = (k) => mix(horizon, sky.land, clamp(k));
  PLACES[world.place].paint({ at, W, H, U, top, g: land, m: M.g, far, sky, world, rand, r, calm, accent, snow, moves, light: (x, y) => backLight(at, x, y, false) });
  if (weather === 'mist' || weather === 'snow' || world.kind === 'drizzle' || world.kind === 'downpour') {   // the air between here and there
    const q = land.createLinearGradient(0, top - U * 0.5, 0, top), a = weather === 'mist' ? 0.72 : 0.3; q.addColorStop(0, rgb(far(0.1), 0)); q.addColorStop(1, rgb(far(0.1), a));
    land.globalCompositeOperation = 'source-atop'; land.fillStyle = q; land.fillRect(0, 0, W, top + 4); land.globalCompositeOperation = 'source-over';
  }

  if (S.grain) { land.globalCompositeOperation = 'source-atop'; land.drawImage(S.grain, 0, 0, W, H); land.globalCompositeOperation = 'source-over'; }

  const edge = [], swell = wave(rand, [4.1, 9.7]);
  for (let x = -6; x <= W + 6; x += 6) edge.push([x, top - (snow ? U * (0.012 + 0.01 * swell(x / U)) : ground === 'grass' ? U * 0.006 * (1 + swell(x / U)) : 0)]);
  const band = (g) => { g.beginPath(); g.moveTo(-6, H); for (const p of edge) g.lineTo(p[0], p[1]); g.lineTo(W + 6, H); g.closePath(); };
  const base = snow ? mix(sky.land, mix(skyAt(sky, 0.7), [244, 248, 255], 0.6), WHITEN[time]) : ground === 'grass' ? mix(sky.land, [62, 92, 60], { night: 0.12, dusk: 0.24, dawn: 0.34, day: 0.5 }[time]) : wet ? mix(sky.land, skyAt(sky, 0.6), 0.22) : sky.land;
  M.g.save(); band(M.g); M.g.clip(); M.g.clearRect(0, 0, W, H); M.g.restore();
  if (!flood) { band(land); land.fillStyle = rgb(base); land.fill(); }

  const G = sheet(W, H, scale);
  drawGround(G.g, at, ground, band, rand);
  const tint = (from, fill) => { const A = sheet(W, H, scale); A.g.drawImage(from, 0, 0, W, H); A.g.globalCompositeOperation = 'source-in'; fill(A.g); return A.c; };
  if (!flood) {
    land.globalAlpha = MARK[time]; land.drawImage(tint(G.c, g => { g.fillStyle = rgb(pen); g.fillRect(0, 0, W, H); }), 0, 0, W, H); land.globalAlpha = 1;
    land.strokeStyle = rgb(pen, EDGE[time] * (ground === 'grass' ? 0.3 : 1)); land.lineWidth = 1.4; land.beginPath(); for (const p of edge) land.lineTo(p[0], p[1]); land.stroke();
  }
  if (LITTER[weather]) {           // what has already come down
    const hue = accent === INK ? INK : LITTER[weather], petal = weather === 'petals', own = mix(base, hue, clamp(0.12 + sky.amb));
    for (let i = 0, n = W * (H - top) / (petal ? 480 : 900); i < n; i++) { const y = top + 4 + r() * (H - top), z = U * (petal ? 0.0052 : 0.0085) * (0.55 + 0.8 * (y - top) / (H - top)) * (0.7 + 0.6 * r()), x = r() * W, a = r() * 6.3; for (const [g, c] of [[land, rgb(own)], [M.g, rgb(mix(hue, [255, 255, 255], 0.25 * r()), 0.95)]]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, z, z * (petal ? 0.55 : 0.5), a * 0.25, 0, 7); g.fill(); } }
  }

  const rng = () => r();
  if (weather === 'mist') {        // banks of it, going by behind the lamp and in front of it
    const tone = mix(horizon, INK, time === 'night' ? 0.12 : 0.25), tile = vapour(rand, tone, { fx: 4, fy: 3, lo: 0.34, hi: 0.78, alpha: 0.62, shape: y => smooth(0, 0.55, y) * smooth(1, 0.8, y) }), o = r() * W;
    moves.push((c, t) => { drift(c, tile, o + t * U * 0.012, W, top - U * 0.42, Math.max(W, U) * 1.9, U * 0.56); });
    front.push((c, t) => { c.globalAlpha = 0.5; drift(c, tile, -o - t * U * 0.021, W, top - U * 0.2, Math.max(W, U) * 1.5, U * 0.36); c.globalAlpha = 1; });
  }
  if (ground === 'grass') front.push(grass(at, sky, base, rand, accent, calm));

  if (time === 'day') return { sky: S.still, skyMoves: S.moves, land: D.c, lit: null, rims: null, smear: null, moves, front, look: sky };
  const L = sheet(W, H, scale), lit = L.g, gain = sky.gain;
  lit.fillStyle = '#000'; lit.fillRect(0, 0, W, H); lit.globalCompositeOperation = 'lighter';
  if (!flood) {
    // THE POOL. Dry ground scatters it, wet ground keeps little and mirrors the rest,
    // snow gives it all back, wide and without edges.
    const pool = field(at, snow && accent !== INK ? mix(accent, INK, 0.32) : accent, (x, y) => (y * U < top - U * 0.03 ? 0 : groundLight(at, x, y, snow ? 0.8 : 0)), 1, rng);
    lit.save(); band(lit); lit.clip(); lit.globalAlpha = gain * (snow ? 0.72 : wet ? 0.17 : ground === 'grass' ? 0.2 : 0.34); lit.drawImage(pool, 0, 0, W, H);
    lit.globalAlpha = gain * (wet ? 0.55 : 0.85); lit.drawImage(tint(G.c, g => g.drawImage(pool, 0, 0, W, H)), 0, 0, W, H);
    if (LITTER[weather]) { lit.globalAlpha = gain; lit.drawImage(coloured(M.c, pool, at, scale), 0, 0, W, H); }
    if (wet) {
      lit.globalAlpha = gain;
      lit.drawImage(field(at, accent, (x, y) => {
        const k = (y * U - top) / (H - top); if (k < 0) return 0;
        let e = 0; for (const l of at.lights) e += Math.exp(-(((x - l.x) / (0.012 + 0.022 * k)) ** 2));
        return e * (0.3 - 0.12 * k);
      }, 1, rng), 0, 0, W, H);
    }
    lit.restore();
  }
  // WHAT STANDS BEHIND, each thing in its own colour, by what reaches it
  if (world.place !== 'open') {
    const close = world.place === 'wall', back = field(at, accent, (x, y) => (y * U > top + 2 ? 0 : backLight(at, x, y, close)), 1, rng);
    lit.save(); lit.beginPath(); lit.rect(0, 0, W, top); lit.clip(); lit.globalAlpha = gain; lit.drawImage(coloured(M.c, back, at, scale), 0, 0, W, H); lit.restore();
  }
  lit.globalAlpha = 1;
  // THE AIR, and the bloom around the glass
  const size = 0.17 / Math.sqrt(at.lights.length);
  lit.globalAlpha = gain;
  lit.drawImage(field(at, accent, (x, y) => {
    let b = 0; for (const l of at.lights) { const d = Math.sqrt((x - l.x) ** 2 + (y - l.y) ** 2) / size; if (d < 1) b += 0.9 * (1 - d) ** 3.2; }
    return (flood && y * U > top ? 0 : hazeLight(at, air, x, y) + b * 0.75);
  }, 1.5, rng), 0, 0, W, H);
  lit.globalAlpha = 1;
  if (weather === 'rain') for (const l of at.lights) {   // the glow parts, barely, at its edge
    const R = 0.265 * U, h = lit.createRadialGradient(l.x * U, l.y * U, R * 0.55, l.x * U, l.y * U, R * 1.5);
    h.addColorStop(0, rgb(accent, 0)); h.addColorStop(0.4, rgb(accent, 0.022)); h.addColorStop(0.62, rgb(INK, 0.02)); h.addColorStop(1, rgb(INK, 0));
    lit.fillStyle = h; lit.fillRect(0, 0, W, flood ? top : H);
  }

  const R = sheet(W, H, scale), rim = R.g;
  rim.save(); rim.translate(at.x, at.foot); rim.scale(U, U); rim.strokeStyle = '#fff'; rim.lineWidth = 1.3 / U;
  for (const p of at.lamp.parts) if (p.kind === 'body') rim.stroke(new Path2D(p.d));
  rim.restore(); rim.globalCompositeOperation = 'source-in';
  rim.drawImage(field(at, accent, (x, y) => 0.1 + airLight(at, air, x, y), 0.95, rng), 0, 0, W, H);

  return { sky: S.still, skyMoves: S.moves, land: D.c, lit: L.c, rims: R.c, smear: wet ? smearDashes(at, rand) : null, moves, front, look: sky };
}

// what a thing standing behind the lamp receives. A wall is right behind it; trees and
// roofs are farther off and the light on them is weaker and wider.
export function backLight(at, x, y, close) {
  let e = 0; const s = close ? 0.24 : 0.36;
  for (const L of at.lights) { const dx = x - L.x, dy = y - L.y, d = Math.sqrt(dx * dx + dy * dy); e += lantern(dx, dy, 0.42) * (1 + (d / s) ** 2) ** -1.5 * (1 - smooth(0.7, 1.15, d)); }
  return (close ? 1.15 : 0.85) * e / Math.sqrt(at.lights.length);
}
// a light field falling on coloured things: the light, times their colour, where they are
function coloured(mask, light, at, scale) {
  const { W, H } = at, A = sheet(W, H, scale); A.g.drawImage(mask, 0, 0, W, H); A.g.globalCompositeOperation = 'multiply'; A.g.drawImage(light, 0, 0, W, H);
  A.g.globalCompositeOperation = 'destination-in'; A.g.drawImage(mask, 0, 0, W, H); return A.c;
}

// Tall grass across the front, leaning in the wind: gusts go through it from one side.
function grass(at, sky, base, rand, accent, calm) {
  const { W, H, U, top } = at, r = rand.unit, N = 5, bins = Array.from({ length: N }, () => []), n = Math.round(W / U * 620), sky0 = sky.time === 'day' ? 0 : sky.gain;
  for (let i = 0; i < n; i++) {
    const k = i / n, y = top + U * 0.004 + (H + U * 0.03 - top) * k, x = r() * (W + 40) - 20, l = U * (0.018 + 0.05 * k) * rand.range(0.6, 1.5);
    const e = sky0 ? bright(groundLight(at, x / U, Math.min(H, y) / U, 0.4), 1.1) * sky0 : 0; bins[Math.min(N - 1, Math.floor(e * N * 1.15))].push([x, y, l, r() * 0.7 - 0.35, r() * 6.3]);
  }
  const col = bins.map((_, i) => rgb(mix(mix(base, sky.time === 'day' || sky.time === 'dawn' ? [214, 222, 150] : [150, 178, 170], 0.1 + 0.5 * sky.amb), mix(accent, [190, 210, 120], 0.35), i / (N - 1) * 0.72)));
  return (c, t) => {
    c.lineCap = 'round'; const q = calm ? t * 0.4 : t;
    bins.forEach((b, i) => { c.strokeStyle = col[i]; c.lineWidth = Math.max(1, U * 0.0019); c.beginPath();
      for (const [x, y, l, a, p] of b) { const s = a + 0.22 + 0.26 * Math.sin(q * 0.9 - x / U * 3.4 + p * 0.12) + 0.07 * Math.sin(q * 2.7 + p); c.moveTo(x, y); c.quadraticCurveTo(x + l * s * 0.25, y - l * 0.62, x + l * s, y - l * (1 - 0.22 * s * s)); }
      c.stroke(); });
  };
}

function drawGround(g, at, ground, band, rand) {
  const { W, H, U, top } = at, r = rand.unit;
  if (ground === 'water') return;
  g.save(); band(g); g.clip(); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  // a drawn line: straight, with a hand's tremor
  const wob = (x0, y0, x1, y1, w) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 26)); g.lineWidth = w; g.beginPath();
    for (let i = 0; i <= n; i++) g.lineTo(x0 + (x1 - x0) * i / n + (r() - 0.5) * 1.1, y0 + (y1 - y0) * i / n + (r() - 0.5) * 1.1);
    g.stroke();
  };
  if (ground === 'brick') {
    const bh = U * 0.0235, bw = U * 0.092;
    for (let j = 0, y = top; y < H; j++, y += bh) for (let x = -((j % 2) * bw / 2) - bw; x < W; x += bw) {
      g.globalAlpha = 0.16 + r() * 0.2; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      g.globalAlpha = 0.8; wob(x + 2, y + 2, x + bw - 3, y + 2, 1);
    }
  } else if (ground === 'cobble') {
    const h = U * 0.026;
    for (let y = top + 2; y < H; y += h) for (let x = -r() * h; x < W;) {
      const w = h * rand.range(1.0, 1.75); g.globalAlpha = 0.12 + r() * 0.2; g.beginPath(); g.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, h * 0.42); g.fill();
      g.globalAlpha = 0.7; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + h * 0.32, y + 2.2); g.quadraticCurveTo(x + w / 2, y + 0.6, x + w - h * 0.32, y + 2.2); g.stroke(); x += w;
    }
  } else if (ground === 'boards') {
    for (let x = -r() * U * 0.05; x < W; x += U * 0.052) {
      g.globalAlpha = 0.05 + r() * 0.13; g.fillRect(x + 1.5, top, U * 0.052 - 3, H - top); g.globalAlpha = 0.8; wob(x, top, x, H, 1.2);
      g.globalAlpha = 0.25; for (let i = 0; i < 2; i++) { const u = x + U * 0.052 * (0.2 + 0.6 * r()), a = top + r() * (H - top) * 0.6; wob(u, a, u, a + (H - top) * (0.15 + 0.3 * r()), 0.8); }
      g.globalAlpha = 0.7; for (const y of [top + U * 0.02, H - U * 0.025]) for (const u of [0.25, 0.75]) g.fillRect(x + U * 0.052 * u, y, 1.6, 1.6);
    }
  } else if (ground === 'snow') {
    for (let i = 0, n = W * (H - top) / 190; i < n; i++) { g.globalAlpha = 0.15 + 0.85 * r() ** 6; const z = 0.7 + r() * 0.9; g.fillRect(r() * W, top - U * 0.02 + r() * (H - top), z, z); }
  } else if (ground !== 'grass') {
    const rows = [0, 0.3, 0.64, 1].map(v => top + v * (H - top));
    g.globalAlpha = 0.75;
    rows.slice(0, 3).forEach((y, j) => { if (j) wob(0, y, W, y, 1.2); for (let x = (j % 2 ? 0.1 : 0.27) * U; x < W; x += 0.34 * U) wob(x, y, x, rows[j + 1], 1.2); });
    for (let i = 0, n = W * (H - top) / 120; i < n; i++) { g.globalAlpha = 0.1 + r() * 0.4; g.fillRect(r() * W, top + r() * (H - top), 1 + r() * 1.3, 1); }
  }
  g.restore();
}

// THE SMEAR'S DASHES: the lamp upside down in water. It wanders, swells and breaks,
// like a lit gutter. Each dash is [x, y, half length, width, strength, phase].
function smearDashes(at, rand) {
  const { H, U, top } = at, r = rand.unit, out = [];
  for (const l of at.lights) {
    const p1 = r() * 6, p2 = r() * 6;
    for (let y = top + 3; y < H; y += 1.9) {
      const k = (y - top) / (H - top), u = y / U;
      const swell = 0.5 + 0.5 * Math.sin(u * 95 + p1) * Math.sin(u * 37 + p2), wide = U * (0.006 + 0.03 * k ** 0.8) * (0.3 + 1.1 * swell);
      const cx = l.x * U + U * 0.012 * k * (Math.sin(u * 61 + p2) + 0.7 * Math.sin(u * 143 + p1));
      const n = r() < 0.3 - 0.25 * swell ? 0 : 1 + (r() < 0.4) + (r() < 0.25);
      for (let i = 0; i < n; i++) out.push([cx + (r() + r() + r() - 1.5) * wide * (i ? 2 : 0.7), y, wide * (0.12 + r() ** 1.6 * (i ? 0.45 : 0.9)), 0.7 + r() * 1.5, (0.15 + 0.75 * r()) * (1 - 0.5 * k), r() * 6.283]);
      const off = (r() - 0.5) * U * 0.8;
      out.push([l.x * U + off, y, 2 + r() * 6, 0.9, 0.5 * r() ** 2 * Math.exp(-Math.abs(off) / (U * 0.15)), r() * 6.283]);
    }
  }
  return out.filter(d => d[4] > 0.02);
}
