// scene/lamp-places.js — SCENE 5's PLACES: what stands behind the lamp.
//
// FLAT, LIKE EVERYTHING HERE. Each place is a stack of straight-on silhouettes that
// pale toward the horizon's colour as they get farther off: distance by air, never by
// perspective. Nothing converges and nothing is seen from an angle.
//
// `paint(P)` draws onto P.g, the still land. What the lamp can light goes onto P.m as
// well, in its own colour, and the light shows it in proportion to what it receives.
// What moves is pushed onto P.moves as (ctx, t, level).
//   grounds   what can lie in front of it        under   the weathers it suits

import { INK, clamp, crag, mix, rgb, wave } from './lamp-kit.js';
import { skyAt } from './lamp-sky.js';

const ANY = 'clear mist rain snow petals leaves';
const hill = (g, W, H, f) => { g.beginPath(); g.moveTo(-4, H); for (let x = -4; x <= W + 8; x += 4) g.lineTo(x, f(x)); g.lineTo(W + 8, H); g.closePath(); g.fill(); };
// ink wash: a silhouette dark at its crest and pale at its foot
const wash = (P, y0, y1, k, foot) => { const q = P.g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, rgb(P.far(k))); q.addColorStop(1, rgb(P.far(k * foot))); P.g.fillStyle = q; };

function open() {}

function ridges(P) {
  const { g, W, U, top, rand } = P;
  [[0.36, 0.34, 0.24, 6], [0.24, 0.22, 0.42, 6], [0.15, 0.13, 0.64, 5], [0.07, 0.06, 0.9, 4]].forEach(([y, a, k, d], i) => {
    const c = crag(rand, d + 2, i < 2 ? 0.56 : 0.46); wash(P, top - U * (y + a * 0.5), top - U * Math.max(0, y - 0.16), k, 0.35);
    hill(g, W, top + 4, x => top - U * (y - a / 2 + a * c(x / W * (W > U ? 1 : 0.6))));
  });
}

function water(P, y0) {       // a strip of still water from y0 to the pavement, holding the sky
  const { g, W, U, top, sky, r } = P, q = g.createLinearGradient(0, y0, 0, top);
  for (const k of [0, 0.5, 1]) q.addColorStop(k, rgb(mix(skyAt(sky, 1 - 0.75 * k), sky.land, 0.28)));
  g.fillStyle = q; g.fillRect(0, y0, W, top - y0 + 2);
  const bits = Array.from({ length: Math.round(W / 9) }, () => { const k = r() ** 0.7; return [r() * W, y0 + 2 + k * (top - y0 - 3), U * (0.008 + 0.03 * r()) * (0.4 + k), r() * 6.3, 0.5 + r()]; });
  if (sky.has.some(h => /^(moon|sun)/.test(h))) for (let i = 0; i < 150; i++) { const k = r(); bits.push([P.at.mx + (r() + r() - 1) * U * (0.025 + 0.1 * k), y0 + 1 + k * (top - y0 - 3), U * (0.003 + 0.013 * r()) * (0.5 + k), r() * 6.3, 1 + 2 * r()]); }
  const pale = rgb(mix(skyAt(sky, 0.98), sky.sun || [244, 246, 240], sky.has.some(h => /^(moon|sun)/.test(h)) ? 0.75 : 0.3)), glow = sky.has.some(h => /^(moon|sun)/.test(h)) ? P.at.mx : null;
  P.moves.push((c, t) => {
    c.strokeStyle = pale; c.lineCap = 'round'; c.lineWidth = 1;
    for (const [x, y, l, p, w] of bits) {
      const near = glow === null ? 0 : Math.exp(-(((x - glow) / (U * (0.03 + 0.42 * (y - y0) / U))) ** 2)), a = (0.1 + 0.7 * near) * (0.5 + 0.5 * Math.sin(t * w + p)); if (a < 0.03) continue;
      c.globalAlpha = a; c.lineWidth = 1 + near; c.beginPath(); c.moveTo(x - l, y); c.lineTo(x + l, y); c.stroke();
    }
    c.globalAlpha = 1;
  });
}

function lake(P) {
  const { g, m, W, U, top, rand, r, accent, sky } = P, y0 = top - U * 0.15, far = wave(rand, [1.6, 3.7, 8]), near = wave(rand, [2.4, 5.5, 30, 71]);
  const back = x => y0 - U * (0.075 + 0.045 * far(x / U)), wood = x => y0 - U * (0.02 + 0.014 * near(x / U));
  wash(P, y0 - U * 0.12, y0, 0.34, 0.5); hill(g, W, y0, back);
  g.fillStyle = rgb(P.far(0.68)); hill(g, W, y0, wood);
  water(P, y0);
  g.save(); g.beginPath(); g.rect(0, y0, W, top - y0); g.clip();     // the far shore, upside down
  for (let y = y0; y < top; y += 2) { const k = (y - y0) / (top - y0), sh = Math.sin(y * 0.9) * U * 0.004 * k; g.globalAlpha = 0.55 * (1 - k); g.fillStyle = rgb(P.far(0.6)); g.beginPath(); let on = false; for (let x = 0; x <= W; x += 6) { const in1 = y0 + (y0 - wood(x)) * 1.6 > y; if (in1 && !on) { g.rect(x + sh, y, 0, 1.6); on = x; } if ((!in1 || x + 6 > W) && on !== false) { g.rect(on + sh, y, x - on, 1.6); on = false; } } g.fill(); }
  g.restore();
  if (sky.time !== 'day') {
    const n = rand.int(7, 12), lit = Array.from({ length: n }, () => [r() * W, y0 - 2 - r() * U * 0.012, r() * 6.3]);
    P.moves.push((c, t) => { c.strokeStyle = c.fillStyle = rgb(accent); for (const [x, y, p] of lit) { c.globalAlpha = 0.75; c.beginPath(); c.arc(x, y, 1.3, 0, 7); c.fill(); c.lineWidth = 1.3; for (let i = 0; i < 6; i++) { const q = y0 + 3 + i * U * 0.007; c.globalAlpha = 0.34 * (1 - i / 7); const s = Math.sin(t * 1.4 + i * 1.7 + p) * 2.2; c.beginPath(); c.moveTo(x + s - 2, q); c.lineTo(x + s + 2, q); c.stroke(); } } c.globalAlpha = 1; });
    const b = { o: r() * W, y: y0 + (top - y0) * 0.5, s: rand.chance(0.5) ? 1 : -1 };       // one small boat with a light
    P.moves.push((c, t) => {
      const span = W + U * 0.4, x = ((b.o + b.s * t * U * 0.0085) % span + span) % span - U * 0.2, z = U * 0.02, y = b.y + Math.sin(t * 0.8) * 0.8;
      c.fillStyle = rgb(P.far(0.95)); c.beginPath(); c.moveTo(x - z * 1.5, y - z * 0.3); c.quadraticCurveTo(x, y + z * 0.35, x + z * 1.5, y - z * 0.3); c.lineTo(x + z, y + z * 0.12); c.lineTo(x - z, y + z * 0.12); c.closePath(); c.fill(); c.fillRect(x - 0.6, y - z * 1.1, 1.2, z * 1.2);
      c.fillStyle = c.strokeStyle = rgb(accent); c.globalAlpha = 0.25; c.beginPath(); c.arc(x, y - z * 1.1, 6, 0, 7); c.fill(); c.globalAlpha = 1; c.beginPath(); c.arc(x, y - z * 1.1, 1.7, 0, 7); c.fill();
      c.lineWidth = 1.4; for (let i = 0; i < 7; i++) { c.globalAlpha = 0.5 * (1 - i / 8); const s = Math.sin(t * 1.8 + i * 2) * 2.5; c.beginPath(); c.moveTo(x + s - 2.5, y + z * 0.4 + i * 3); c.lineTo(x + s + 2.5, y + z * 0.4 + i * 3); c.stroke(); } c.globalAlpha = 1;
    });
  }
  rail(P, m);
}
function rail(P, m) {          // iron railing at the water's edge, lit where the lamp reaches
  const { g, W, U, top, at } = P, h = U * 0.068, step = U * 0.0165, x0 = at.x % step;
  for (const [c, col] of [[g, rgb(mix(P.sky.land, [0, 0, 0], 0.35))], [m, rgb([255, 255, 255], 0.55)]]) {
    c.strokeStyle = c.fillStyle = col; c.lineWidth = 1.5; c.beginPath();
    for (const y of [top - h, top - h * 0.82, top - h * 0.12]) { c.moveTo(0, y); c.lineTo(W, y); }
    let i = 0; for (let x = x0; x < W; x += step, i++) { if (i % 12 === 0) continue; c.moveTo(x, top - h * 0.82); c.lineTo(x, top - h * 0.12); }
    c.stroke(); i = 0; for (let x = x0; x < W; x += step, i++) if (i % 12 === 0) c.fillRect(x - U * 0.003, top - h * 1.12, U * 0.006, h * 1.12);
  }
}

function sea(P) {
  const { g, W, U, top, sky, rand } = P, y0 = top - U * 0.2;
  water(P, y0); g.fillStyle = rgb(skyAt(sky, 1), 0.7); g.fillRect(0, y0, W, 1.2);
  const rows = [0.34, 0.52, 0.72, 0.94].map((k, i) => ({ y: y0 + (top - y0) * k, k, f: wave(rand, [1.4, 3.1, 7]), b: wave(rand, [2.2, 5, 13]), v: 0.02 + 0.015 * i }));
  const foam = rgb(mix(skyAt(sky, 0.98), INK, sky.time === 'night' ? 0.4 : 0.6)), deep = rgb(mix(skyAt(sky, 0.4), sky.land, 0.55), 0.5);
  P.moves.push((c, t) => {      // swells coming in as long flat lines that break and mend
    c.lineCap = 'round';
    for (const s of rows) {
      const lift = Math.sin(t * 0.32 + s.k * 9) * U * 0.007 * s.k, yy = x => s.y + lift + U * 0.006 * s.k * s.f(x / U + t * s.v);
      c.strokeStyle = deep; c.lineWidth = 2 + 6 * s.k; c.beginPath(); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, yy(x) + 3 + 3 * s.k); c.stroke();
      c.strokeStyle = foam; c.lineWidth = 0.8 + 1.4 * s.k; let on = false; c.globalAlpha = 0.28 + 0.4 * s.k; c.beginPath();
      for (let x = 0; x <= W + 8; x += 6) { const b = s.b(x / U - t * s.v * 1.5) + 0.25 * Math.sin(t * 0.32 + s.k * 9) > 0.08; if (b && !on) c.moveTo(x, yy(x)); else if (b) c.lineTo(x, yy(x)); on = b; }
      c.stroke(); c.globalAlpha = 1;
    }
  });
}

function roofs(P) {
  const { g, m, W, H, U, top, rand, r, accent, sky, snow } = P, windows = [];
  for (const [y, hh, k, bw] of [[0.2, 0.17, 0.36, 0.13], [0.1, 0.13, 0.62, 0.17], [0.02, 0.11, 0.9, 0.21]]) {
    let x = -r() * U * bw;
    while (x < W) {
      const w = U * bw * rand.range(0.6, 1.35), h = U * (y + hh * r()), t0 = top - h, kind = r(), c = rgb(P.far(k * rand.range(0.94, 1.04)));
      g.fillStyle = c; g.fillRect(x, t0, w + 1, h + 4); const rise = U * 0.05 * (0.5 + r());
      const cap = new Path2D();
      if (kind < 0.55) { cap.moveTo(x - 2, t0 + 1); cap.lineTo(x + w * 0.5, t0 - rise); cap.lineTo(x + w + 2, t0 + 1); }
      else if (kind < 0.8) { cap.moveTo(x - 2, t0 + 1); cap.lineTo(x + w * 0.16, t0 - rise * 0.8); cap.lineTo(x + w * 0.84, t0 - rise * 0.8); cap.lineTo(x + w + 2, t0 + 1); }
      else cap.rect(x - 1, t0 - 3, w + 2, 5);
      g.fill(cap); if (snow) { g.strokeStyle = rgb(mix(P.far(k), INK, sky.time === 'night' ? 0.22 : 0.5)); g.lineWidth = 2.4; g.stroke(cap); g.fillStyle = c; }
      for (let i = 0; i < 1 + r() * 2; i++) { const cx = x + w * (0.2 + 0.6 * r()); g.fillRect(cx, t0 - rise * 1.05, U * 0.008, rise * 1.1); if (kind > 0.8 && r() < 0.5) g.fillRect(cx - 0.5, t0 - U * 0.05, 1.2, U * 0.05); }
      const ww = U * 0.0085, wh = U * 0.0125;
      for (let yy = t0 + U * 0.02; yy < top - U * (k > 0.8 ? 0.02 : 0.08); yy += U * 0.029) for (let xx = x + U * 0.014; xx < x + w - U * 0.018; xx += U * 0.0225) { if (r() < 0.3) continue; g.fillStyle = rgb(P.far(k * 0.86)); g.fillRect(xx, yy, ww, wh); if (sky.time !== 'day' && r() < 0.17) windows.push([xx, yy, ww, wh, (0.5 + 0.5 * k) * rand.range(0.5, 1), k]); }
      if (k > 0.8) { m.fillStyle = rgb([255, 255, 255], 0.09); m.fillRect(x, t0, w, h); }
      x += w + (r() < 0.2 ? U * 0.02 : 0);
    }
    if (k < 0.8) { const q = g.createLinearGradient(0, top - U * (y + 0.05), 0, top); q.addColorStop(0, rgb(P.far(0.1), 0)); q.addColorStop(1, rgb(P.far(0.1), 0.45)); g.fillStyle = q; g.fillRect(0, top - U * (y + 0.05), W, H); }
  }
  // nearer roofs are painted over farther windows, so only the front ones are sure to show
  const front = windows.filter(w => w[5] > 0.8 || g.getImageData === undefined || w[1] < top - U * 0.23), late = Array.from(front, () => [r() * 120, 30 + r() * 90]);
  P.moves.push((c, t) => { c.fillStyle = rgb(mix(accent, [255, 240, 214], 0.2)); front.forEach(([x, y, w, h, a], i) => { const [o, d] = late[i], on = ((t + o) % (d * 1.6)) < d; if (!on) return; c.globalAlpha = a; c.fillRect(x, y, w, h); c.fillRect(x, y, w, h); }); c.globalAlpha = 1; });
}

function wall(P) {             // a brick wall right behind the lamp, which lights it
  const { g, m, W, U, top, at, rand, r, sky, world } = P, base = mix(P.far(0.82), [92, 58, 48], sky.time === 'day' ? 0.4 : 0.16);
  g.fillStyle = rgb(base); g.fillRect(0, 0, W, top + 4);
  const bh = U * 0.0185, bw = U * 0.056; let j = 0;
  for (let y = top - bh; y > -bh; y -= bh, j++) for (let x = -((j % 2) * bw / 2) - bw; x < W; x += bw) {
    const v = r(); g.fillStyle = rgb(mix(base, v < 0.5 ? [0, 0, 0] : INK, Math.abs(v - 0.5) * (sky.time === 'day' ? 0.2 : 0.12))); g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
    m.fillStyle = rgb([216, 150 + v * 30, 122 + v * 30], 0.34 + 0.34 * r()); m.fillRect(x + 1, y + 1, bw - 2.2, bh - 2.2);
  }
  g.fillStyle = rgb(mix(base, [0, 0, 0], 0.3)); g.fillRect(0, top - U * 0.05, W, U * 0.05);
  m.clearRect(0, top - U * 0.05, W, U * 0.05); m.fillStyle = rgb([200, 190, 178], 0.4); m.fillRect(0, top - U * 0.05, W, U * 0.05);
  const pane = (x) => {        // a tall window with a lintel and a sill
    const w = U * 0.12, h = U * 0.2, y = top - U * 0.43, lit = sky.time !== 'day' && rand.chance(0.5), dark = rgb(mix(base, [0, 0, 0], 0.55));
    for (const c of [g, m]) { c.clearRect(x, y, w, h); }
    g.fillStyle = dark; g.fillRect(x, y, w, h); g.fillStyle = lit ? rgb(mix(P.accent, base, 0.5)) : rgb(mix(skyAt(sky, 0.7), base, 0.55)); g.fillRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle = dark; for (const u of [0.5]) g.fillRect(x + w * u - 1.5, y, 3, h); for (const u of [0.33, 0.66]) g.fillRect(x, y + h * u - 1, w, 2.4);
    for (const [c, col] of [[g, rgb(mix(base, INK, 0.1))], [m, rgb([222, 212, 198], 0.62)]]) { c.fillStyle = col; c.fillRect(x - U * 0.012, y - U * 0.022, w + U * 0.024, U * 0.02); c.fillRect(x - U * 0.012, y + h, w + U * 0.024, U * 0.013); }
  };
  if (at.x > U * 0.42) pane(at.x - U * 0.36); if (W - at.x > U * 0.4) pane(at.x + U * 0.25); if (W - at.x > U * 0.95) pane(at.x + U * 0.72);
  if (world.weather !== 'snow') {   // ivy coming down from the top of the frame
    const side = rand.chance(0.5) ? 1 : -1, x0 = side > 0 ? W : 0, hue = world.weather === 'leaves' ? [208, 92, 58] : [110, 150, 96];
    for (let i = 0; i < 95; i++) {
      let x = x0 - side * r() ** 1.7 * Math.min(W * 0.5, U * 0.62), y = -5; const len = top * (0.86 - 0.8 * Math.abs(x - x0) / Math.min(W * 0.5, U * 0.62)) * (0.35 + 0.65 * r());
      while (y < len) { y += 3 + r() * 5; x += (r() - 0.5) * 5; const z = U * 0.0042 * (0.6 + r()), a = r() * 3.1; g.fillStyle = rgb(mix(base, r() < 0.5 ? hue : [10, 14, 12], 0.35)); g.beginPath(); g.ellipse(x, y, z * 1.5, z, a, 0, 7); g.fill(); m.fillStyle = rgb(mix(hue, [0, 0, 0], 0.25 * r()), 0.75); m.beginPath(); m.ellipse(x, y, z * 1.5, z, a, 0, 7); m.fill(); }
    }
  }
}

// A tree straight on, as strokes: `tips` collects where the twigs end.
function limb(P, x, y, a, len, w, depth, seg, tips) {
  const { r } = P, n = 4; let px = x, py = y, b = a;
  for (let i = 0; i < n; i++) { b += (r() - 0.5) * 0.24 + (a < -1.571 ? 0.018 : -0.018); const nx = px + Math.cos(b) * len / n, ny = py + Math.sin(b) * len / n; seg.push([px, py, nx, ny, w * (1 - 0.32 * i / n)]); px = nx; py = ny; if (depth < 3 && i > 1) tips.push([px, py]); }
  if (depth <= 0 || w < 0.5) { tips.push([px, py]); return; }
  const forks = r() < 0.32 ? 3 : 2; for (let i = 0; i < forks; i++) limb(P, px, py, b + (i - (forks - 1) / 2) * (0.62 + 0.35 * r()) + (r() - 0.5) * 0.3, len * (0.68 + 0.16 * r()), w * (forks === 3 ? 0.56 : 0.66), depth - 1, seg, tips);
}
function strokes(P, seg, col, litA, snow) {
  const { g, m, at } = P; g.lineCap = m.lineCap = 'round'; g.strokeStyle = col;
  for (const [x, y, u, v, w] of seg) { g.lineWidth = Math.max(0.7, w); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); }
  if (litA) { m.strokeStyle = rgb([226, 206, 186], litA); for (const [x, y, u, v, w] of seg) { const s = Math.sign(at.x - x) * w * 0.27; m.lineWidth = Math.max(0.7, w * 0.42); m.beginPath(); m.moveTo(x + s, y); m.lineTo(u + s, v); m.stroke(); } }
  if (snow) for (const [c, k] of [[g, rgb(snow)], [m, rgb([255, 255, 255], litA)]]) { c.strokeStyle = k; for (const [x, y, u, v, w] of seg) { if (Math.abs(u - x) < Math.abs(v - y) * 0.55) continue; c.lineWidth = Math.max(0.9, w * 0.42); c.beginPath(); c.moveTo(x, y - w * 0.42); c.lineTo(u, v - w * 0.42); c.stroke(); } }
}
const FOLIAGE = { petals: [246, 194, 206], leaves: [218, 104, 48] };
function tree(P) {             // one old tree leaning over the lamp, in the season's colour
  const { g, m, W, U, top, at, r, rand, sky, world } = P, side = W - at.x > at.x ? 1 : -1, seg = [], tips = [], day = sky.time === 'day' || sky.time === 'dawn';
  const x = at.x + side * Math.min(U * 0.42, (side > 0 ? W - at.x : at.x) * 0.8);
  ridgeLine(P, 0.05, 0.4);
  limb(P, x, top + 3, -1.571 - side * 0.14, U * 0.2, U * 0.036, 6, seg, tips);
  const fork = seg[3];           // the low bough leaves the trunk where the trunk is
  limb(P, fork[0], fork[1], -1.571 - side * 0.95, U * 0.18, U * 0.016, 5, seg, tips);
  const bark = mix(sky.land, [16, 12, 14], 0.5), hue = FOLIAGE[world.weather], cap = world.weather === 'snow' || world.ground === 'snow' ? mix(sky.land, INK, day ? 0.8 : 0.34) : null;
  strokes(P, seg, rgb(bark), 0.5, cap);
  const leaf = hue || (cap || rand.chance(0.35) ? null : [104, 132, 88]); if (!leaf) return;
  const shade = mix(sky.land, leaf, day ? 0.82 : clamp(0.16 + sky.amb * 1.5)), n = Math.min(9000, tips.length * 9);
  for (let i = 0; i < n; i++) {
    const t = tips[Math.floor(r() * tips.length)], d = U * 0.022 * Math.sqrt(-2 * Math.log(1 - r() * 0.98)), a = r() * 6.283, px = t[0] + Math.cos(a) * d, py = t[1] + Math.sin(a) * d * 0.8, z = U * (0.0026 + 0.0032 * r()), q = r() * 3.1;
    g.fillStyle = rgb(mix(shade, r() < 0.5 ? [255, 255, 255] : [0, 0, 0], 0.16 * r()), 0.9); g.beginPath(); g.ellipse(px, py, z * 1.3, z * 0.85, q, 0, 7); g.fill();
    if (i % 3) { m.fillStyle = rgb(mix(leaf, [255, 255, 255], 0.3 * r()), 0.8); m.beginPath(); m.ellipse(px, py, z * 1.3, z * 0.85, q, 0, 7); m.fill(); }
  }
}
function ridgeLine(P, h, k) { const f = wave(P.rand, [1.2, 2.9, 6]); P.g.fillStyle = rgb(P.far(k)); hill(P.g, P.W, P.top + 4, x => P.top - P.U * (h + h * 0.6 * f(x / P.U))); }

function woods(P) {            // bare trunks, row behind row
  const { g, W, U, top, at, r, rand, sky, world } = P, cap = world.ground === 'snow' ? mix(sky.land, INK, sky.time === 'night' ? 0.32 : 0.75) : null;
  for (const [k, n, w0, y] of [[0.3, 26, 0.006, 0.035], [0.52, 15, 0.011, 0.022], [0.78, 7, 0.02, 0.008]]) {
    g.fillStyle = rgb(P.far(k * (cap ? 0.55 : 0.9))); const f = wave(rand, [2, 5]); hill(g, W, top + 4, x => top - U * (y + 0.006 * f(x / U)));
    const count = Math.ceil(n * W / U / 1.6); for (let i = 0; i < count; i++) {
      const x = (i + 0.15 + 0.7 * r()) / count * W; if (k > 0.7 && Math.abs(x - at.x) < U * 0.13) continue;
      const seg = [], w = U * w0 * rand.range(0.7, 1.3); let px = x, py = top - U * y + 3, lean = (r() - 0.5) * 0.05;
      while (py > -10) { const h = U * 0.06; lean += (r() - 0.5) * 0.03; const nx = px + lean * h, ny = py - h; seg.push([px, py, nx, ny, Math.max(1, w * (0.45 + 0.55 * clamp(py / top)))]); if (py < top - U * 0.2 && r() < 0.55) limb(P, nx, ny, -1.571 + (r() < 0.5 ? -1 : 1) * rand.range(0.5, 1.1), U * w0 * rand.range(3.5, 8), w * 0.3, k > 0.5 ? 2 : 1, seg, []); px = nx; py = ny; }
      strokes(P, seg, rgb(P.far(k)), k > 0.7 ? 0.62 : k > 0.5 ? 0.34 : 0.1, cap);
    }
  }
}

function firs(P) {             // conifers in rows, and snow on their shoulders when there is any
  const { g, m, W, U, top, at, r, rand, sky, world } = P, cap = world.ground === 'snow' ? mix(sky.land, INK, sky.time === 'night' ? 0.36 : 0.8) : null;
  for (const [k, h0, gap, y] of [[0.26, 0.3, 0.05, 0.06], [0.5, 0.36, 0.085, 0.035], [0.84, 0.46, 0.17, 0.01]]) {
    for (let x = -U * 0.05 + r() * U * gap; x < W + U * 0.05; x += U * gap * rand.range(0.55, 1.4)) {
      if (k > 0.8 && Math.abs(x - at.x) < U * 0.2) continue;
      const h = U * h0 * rand.range(0.55, 1.2), wide = h * rand.range(0.2, 0.27), foot = top - U * y + 3, tiers = Math.round(6 + h / U * 16);
      const L = [], R = []; for (let i = 0; i <= tiers; i++) { const u = i / tiers, yy = foot - h * 0.06 - h * 0.94 * (1 - u), ww = wide * u ** 0.9; L.push([x - ww * (0.86 + 0.28 * r()), yy + h * 0.022], [x - ww * 0.58, yy]); R.push([x + ww * (0.86 + 0.28 * r()), yy + h * 0.022], [x + ww * 0.58, yy]); }
      const shape = () => { const p = new Path2D(); p.moveTo(x, foot - h); for (const q of R) p.lineTo(q[0], q[1]); p.lineTo(x + 2, foot - h * 0.05); p.lineTo(x + 2, foot); p.lineTo(x - 2, foot); p.lineTo(x - 2, foot - h * 0.05); for (const q of L.reverse()) p.lineTo(q[0], q[1]); p.closePath(); return p; };
      const p = shape(); g.fillStyle = rgb(P.far(k)); g.fill(p); if (k > 0.4) { m.fillStyle = rgb([150, 168, 140], k > 0.8 ? 0.42 : 0.2); m.fill(p); }
      if (cap) for (const [c, col] of [[g, rgb(mix(P.far(k), cap, 0.4 + 0.5 * k))], ...(k > 0.4 ? [[m, rgb([255, 255, 255], k > 0.8 ? 0.8 : 0.35)]] : [])]) { c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = Math.max(1, h * 0.011); c.beginPath(); for (const S of [L, R]) for (let i = 0; i + 1 < S.length; i += 2) { const [a, b] = S === L ? [S[i], S[i + 1]] : [S[i + 1], S[i]]; const [o, q] = [a, b]; if (Math.abs(o[0] - q[0]) < 1) continue; c.moveTo(o[0], o[1] - 1); c.quadraticCurveTo((o[0] + q[0]) / 2, Math.min(o[1], q[1]) + h * 0.004, q[0], q[1] - 1); } c.stroke(); }
    }
    g.fillStyle = rgb(P.far(k * (cap ? 0.5 : 1))); const f = wave(rand, [2, 5]); hill(g, W, top + 4, x => top - U * (y + 0.007 * f(x / U)));
  }
}

function meadow(P) {
  const { g, W, U, top, rand } = P;
  [[0.13, 0.05, 0.24], [0.075, 0.035, 0.46], [0.03, 0.018, 0.72]].forEach(([y, a, k]) => { const f = wave(rand, [1.1, 2.4, 5.2]); wash(P, top - U * (y + a), top, k, 0.7); hill(g, W, top + 4, x => top - U * (y + a * f(x / U))); });
  const far = wave(rand, [40, 90]); g.fillStyle = rgb(P.far(0.5)); for (let i = 0, n = W / U * 9; i < n; i++) { const x = P.r() * W, z = U * rand.range(0.008, 0.02), y = top - U * (0.07 + 0.015 * far(x / U)); g.beginPath(); g.ellipse(x, y, z * 1.1, z, 0, 0, 7); g.fill(); }
}

function viaduct(P) {          // arches straight across, and a night train on them now and then
  const { g, m, W, U, top, rand, r, sky, accent } = P, deck = top - U * 0.33, bay = U * 0.21, pier = U * 0.03, o = -r() * bay;
  ridgeLine(P, 0.11, 0.3);
  const p = new Path2D(); p.rect(-2, deck, W + 4, top - deck + 4);
  for (let x = o; x < W + bay; x += bay) { const w = bay - pier, R = w / 2, y = deck + U * 0.03 + R; p.moveTo(x + pier, top + 6); p.lineTo(x + pier, y); p.arc(x + pier + R, y, R, Math.PI, 0); p.lineTo(x + bay, top + 6); p.closePath(); }
  const base = P.far(0.72); g.fillStyle = rgb(base); g.fill(p, 'evenodd');
  m.fillStyle = rgb([214, 190, 168], 0.2); m.fill(p, 'evenodd');
  g.fillStyle = rgb(mix(base, INK, 0.08)); g.fillRect(0, deck - U * 0.004, W, U * 0.009); g.fillRect(0, deck - U * 0.024, W, 1.6); for (let x = o; x < W; x += bay / 6) g.fillRect(x, deck - U * 0.024, 1.4, U * 0.024);
  g.strokeStyle = rgb(mix(base, [0, 0, 0], 0.2)); g.lineWidth = 1; for (let x = o; x < W + bay; x += bay) { const R = (bay - pier) / 2; g.beginPath(); g.arc(x + pier + R, deck + U * 0.03 + R, R + U * 0.009, Math.PI, 0); g.stroke(); }
  const cars = rand.int(5, 8), s = rand.chance(0.5) ? 1 : -1, cl = U * 0.2, first = rand.range(2, 7), lit = Array.from({ length: cars * 7 }, () => r() < 0.88);
  P.moves.push((c, t) => {
    const long = cars * cl, run = W + long + U * 0.2, x0 = ((t - first) % 34) * U * 0.27; if (x0 < 0 || x0 > run) return;
    for (let i = 0; i < cars; i++) {
      const x = s > 0 ? x0 - (i + 1) * cl : W - x0 + i * cl; if (x > W || x < -cl) continue;
      const y = deck - U * 0.047; c.fillStyle = rgb(P.far(0.9)); c.beginPath(); c.roundRect(x + 1, y, cl - 2, U * 0.043, U * 0.007); c.fill();
      if (sky.time === 'day') c.fillStyle = rgb(P.far(0.35)); else c.fillStyle = rgb(mix(accent, [255, 244, 220], 0.35));
      for (let k = 0; k < 7; k++) if (lit[i * 7 + k]) c.fillRect(x + cl * (0.07 + k * 0.127), y + U * 0.009, cl * 0.092, U * 0.014);
    }
  });
}

export const PLACES = {
  open:    { name: 'nothing but sky', paint: open, under: ANY, grounds: 'dry wet brick cobble boards snow water', share: 0.7 },
  ridges:  { name: 'mountains', paint: ridges, under: ANY, grounds: 'dry wet cobble boards grass snow water' },
  lake:    { name: 'a lake with a railing', paint: lake, under: ANY, grounds: 'dry wet brick cobble boards snow' },
  sea:     { name: 'the sea', paint: sea, under: 'clear mist rain snow', grounds: 'dry wet boards cobble snow' },
  roofs:   { name: 'rooftops', paint: roofs, under: ANY, grounds: 'dry wet brick cobble snow water' },
  wall:    { name: 'a brick wall', paint: wall, under: ANY, grounds: 'dry wet brick cobble snow water' },
  tree:    { name: 'one old tree', paint: tree, under: 'clear mist rain snow petals leaves', grounds: 'dry wet cobble grass snow water', share: 1.3 },
  woods:   { name: 'bare woods', paint: woods, under: 'clear mist rain snow leaves', grounds: 'grass snow' },
  firs:    { name: 'firs', paint: firs, under: 'clear mist rain snow', grounds: 'grass snow' },
  meadow:  { name: 'a meadow', paint: meadow, under: 'clear mist rain petals leaves', grounds: 'grass' },
  viaduct: { name: 'a viaduct', paint: viaduct, under: ANY, grounds: 'dry wet cobble grass snow water' },
};
export const placeFits = (place, weather) => !!PLACES[place] && PLACES[place].under.split(' ').includes(weather);
