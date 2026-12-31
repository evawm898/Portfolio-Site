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
// Three tokens colour the scene. `LAMPLIGHT` is the only accent: set it to INK and
// the same files draw the monochrome version.

export const INK = [226, 232, 238];        // scene.css --scene-ink
export const GROUND = [8, 9, 11];          // scene.css --scene-ground
export const LAMPLIGHT = [255, 190, 104];

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`;

// haze: how much the air itself shows. fade: how fast that dies. reach: past this
// nothing is lit. Rain is thicker than clear air, and snow thicker still.
export const AIR = {
  clear:    { haze: 0.016, fade: 3.6, reach: 0.95 },
  overcast: { haze: 0.026, fade: 3.0, reach: 0.90 },
  rain:     { haze: 0.044, fade: 2.6, reach: 0.82 },
  snow:     { haze: 0.066, fade: 2.3, reach: 0.78 },
};

// WHERE THINGS STAND. `U` is the scene's unit: the height of the frame, or less on a
// tall narrow one so the lamp keeps its share of the width.
export function layout(W, H, lamp) {
  const U = Math.min(H, W * 1.5), foot = H * 0.865, top = H * 0.80;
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

function sheet(W, H, s) {
  const c = new OffscreenCanvas(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s))), g = c.getContext('2d');
  g.scale(s, s);
  return { c, g };
}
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

const SKY = { night: [0, 0.025], dusk: [0.09, 0.30], day: [0.80, 0.70] };
const BAND = { night: 0.012, dusk: 0.075, day: 0.58 };
const MARK = { night: 0.05, dusk: 0.16, day: 0.5 };       // ground marks by the sky's light alone
const EDGE = { night: 0.12, dusk: 0.3, day: 0.7 };
const JOINTS = { still: 0.34, wet: 0.17, snow: 0.72 };

// Everything that does not move, painted once per world and per size:
//   dark   the world with the lamp out
//   lit    what the lamp adds to it, on black; the frame shows it at the lamp's level
//   rims   the light caught along the lamp's own outline
//   smear  the reflection's dashes, which the frame moves (wet ground only)
export function paintWorld(at, world, { rand, scale = 1, accent = LAMPLIGHT }) {
  const { W, H, U, top } = at, r = rand.unit, { time, weather, ground } = world, air = AIR[weather];
  const pen = time === 'day' ? GROUND : INK, snow = ground === 'snow', wet = ground === 'wet' || weather === 'rain';
  const D = sheet(W, H, scale), dark = D.g;

  const lift = weather === 'overcast' ? { night: 0.035, dusk: 0, day: -0.08 }[time] : weather === 'clear' ? 0 : { night: 0, dusk: -0.02, day: -0.14 }[time];
  const sky = dark.createLinearGradient(0, 0, 0, top);
  sky.addColorStop(0, rgb(mix(GROUND, INK, SKY[time][0] + lift))); sky.addColorStop(1, rgb(mix(GROUND, INK, SKY[time][1] + lift)));
  dark.fillStyle = sky; dark.fillRect(0, 0, W, H);

  const edge = [];
  for (let x = -6; x <= W + 6; x += 6) edge.push([x, top - (snow ? U * (0.012 + 0.008 * Math.sin(x / U * 4.1 + 1) + 0.005 * Math.sin(x / U * 9.7)) : 0)]);
  const band = (g) => { g.beginPath(); g.moveTo(-6, H); for (const p of edge) g.lineTo(p[0], p[1]); g.lineTo(W + 6, H); g.closePath(); };
  band(dark); dark.fillStyle = rgb(mix(GROUND, INK, BAND[time] + (snow ? { night: 0.07, dusk: 0.14, day: 0.26 }[time] : wet && time === 'day' ? -0.12 : 0))); dark.fill();

  const G = sheet(W, H, scale);
  drawGround(G.g, at, ground, band, rand);
  const tint = (fill) => { const A = sheet(W, H, scale); A.g.drawImage(G.c, 0, 0, W, H); A.g.globalCompositeOperation = 'source-in'; fill(A.g); return A.c; };
  dark.globalAlpha = MARK[time]; dark.drawImage(tint(g => { g.fillStyle = rgb(pen); g.fillRect(0, 0, W, H); }), 0, 0, W, H); dark.globalAlpha = 1;
  dark.strokeStyle = rgb(pen, EDGE[time]); dark.lineWidth = 1.4; dark.beginPath(); for (const p of edge) dark.lineTo(p[0], p[1]); dark.stroke();
  if (time === 'day') return { dark: D.c, lit: null, rims: null, smear: null };

  const L = sheet(W, H, scale), lit = L.g;
  lit.fillStyle = '#000'; lit.fillRect(0, 0, W, H); lit.globalCompositeOperation = 'lighter';
  // THE POOL. Dry ground scatters it, wet ground keeps little and mirrors the rest,
  // snow gives it all back, wide and without edges.
  const pool = field(at, snow && accent !== INK ? mix(accent, INK, 0.32) : accent, (x, y) => (y * U < top - U * 0.03 ? 0 : groundLight(at, x, y, snow ? 0.8 : 0)), 1, r);
  lit.save(); band(lit); lit.clip(); lit.globalAlpha = snow ? JOINTS.snow : wet ? JOINTS.wet : JOINTS.still; lit.drawImage(pool, 0, 0, W, H);
  lit.globalAlpha = wet ? 0.55 : 0.85; lit.drawImage(tint(g => g.drawImage(pool, 0, 0, W, H)), 0, 0, W, H);
  if (wet) {
    lit.globalAlpha = 1;
    lit.drawImage(field(at, accent, (x, y) => {
      const k = (y * U - top) / (H - top); if (k < 0) return 0;
      let e = 0; for (const l of at.lights) e += Math.exp(-(((x - l.x) / (0.012 + 0.022 * k)) ** 2));
      return e * (0.3 - 0.12 * k);
    }, 1, r), 0, 0, W, H);
  }
  lit.restore(); lit.globalAlpha = 1;
  // THE AIR, and the bloom around the glass
  const size = 0.17 / Math.sqrt(at.lights.length);
  lit.drawImage(field(at, accent, (x, y) => {
    let b = 0; for (const l of at.lights) { const d = Math.sqrt((x - l.x) ** 2 + (y - l.y) ** 2) / size; if (d < 1) b += 0.9 * (1 - d) ** 3.2; }
    return hazeLight(at, air, x, y) * (time === 'dusk' ? 0.75 : 1) + b * 0.75;
  }, 1.5, r), 0, 0, W, H);
  if (weather === 'rain') for (const l of at.lights) {   // the glow parts, barely, at its edge
    const R = 0.265 * U, h = lit.createRadialGradient(l.x * U, l.y * U, R * 0.55, l.x * U, l.y * U, R * 1.5);
    h.addColorStop(0, rgb(accent, 0)); h.addColorStop(0.4, rgb(accent, 0.022)); h.addColorStop(0.62, rgb(INK, 0.02)); h.addColorStop(1, rgb(INK, 0));
    lit.fillStyle = h; lit.fillRect(0, 0, W, H);
  }

  const R = sheet(W, H, scale), rim = R.g;
  rim.save(); rim.translate(at.x, at.foot); rim.scale(U, U); rim.strokeStyle = '#fff'; rim.lineWidth = 1.3 / U;
  for (const p of at.lamp.parts) if (p.kind === 'body') rim.stroke(new Path2D(p.d));
  rim.restore(); rim.globalCompositeOperation = 'source-in';
  rim.drawImage(field(at, accent, (x, y) => 0.1 + airLight(at, air, x, y), 0.95, r), 0, 0, W, H);

  return { dark: D.c, lit: L.c, rims: R.c, smear: wet ? smearDashes(at, rand) : null };
}

function drawGround(g, at, ground, band, rand) {
  const { W, H, U, top } = at, r = rand.unit;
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
  } else if (ground === 'snow') {
    for (let i = 0, n = W * (H - top) / 190; i < n; i++) { g.globalAlpha = 0.15 + 0.85 * r() ** 6; const z = 0.7 + r() * 0.9; g.fillRect(r() * W, top - U * 0.02 + r() * (H - top), z, z); }
  } else {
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
