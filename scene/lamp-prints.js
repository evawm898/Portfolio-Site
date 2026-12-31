// scene/lamp-prints.js — SCENE 5: the places that come from woodblock prints. DOM-free.
//
// The same rules as lamp-places.js: straight-on silhouettes, no perspective. What is
// the prints' own is the flat colour, the graded edge, mist as long bars and few things
// drawn large. They stand under any sky, and under the `block` skies they are at home.

import { INK, mix, rgb, smooth, wave } from './lamp-kit.js';
import { barShape, bars, hill, ridgeLine, wash, water } from './lamp-land.js';
import { skyAt } from './lamp-sky.js';

const pale = (P) => ({ night: 0.4, dusk: 0.62, dawn: 0.85, day: 0.92 }[P.sky.time]);
const snowy = (P) => P.world.weather === 'snow' || P.world.ground === 'snow';
// a bank of mist in the horizon's colour, across what is behind it
function mist(P, x, y, long, n) { P.g.fillStyle = rgb(mix(skyAt(P.sky, 0.95), INK, P.sky.time === 'night' ? 0.03 : 0.14)); bars(P.g, x, y, long, P.U * 0.012, barShape(P.rand, n)); }

// ONE GREAT MOUNTAIN, snow on its shoulders, mist at its waist
export function peak(P) {
  const { g, W, U, top, r, rand } = P, cx = W * (W > U ? 0.7 : 0.8), h = U * 0.55, half = U * 0.95, flat = U * 0.028, rough = wave(rand, [18, 41, 97]);
  const y = (x) => { const d = Math.max(0, Math.abs(x - cx) - flat) / half; return top - U * 0.03 - h * Math.max(0, 1 - d) ** 2.3 - U * 0.004 * rough(x / U) * (d < 0.6 ? 1 : 0) - (d === 0 ? U * 0.004 * Math.sin((x - cx) / flat * 5) : 0); };
  wash(P, top - h, top - U * 0.1, 0.74, 0.3); hill(g, W, top + 4, y);
  // the snow runs down the gullies in long points
  g.save(); g.beginPath(); g.moveTo(cx - half, top); for (let x = cx - half; x <= cx + half; x += 2) g.lineTo(x, y(x)); g.lineTo(cx + half, top); g.closePath(); g.clip();
  g.fillStyle = rgb(mix(P.far(0.4), [246, 246, 240], pale(P))); g.beginPath(); g.moveTo(cx - U * 0.4, top - h * 1.2);
  const deep = snowy(P) ? 0.5 : 0.24, sy = top - h - U * 0.06, n = 44, slow = wave(rand, [3, 7.7]); let was = 0;
  for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, a = u * 1.12, run = i % 2 ? r() ** 2.2 * 0.24 + (r() < 0.2 ? 0.12 : 0) : -0.03 * r(), l = (deep + 0.05 * slow(u) + run) * h / Math.cos(a) ** 0.6 + U * 0.07; g.lineTo(cx + Math.sin(a) * l + was * U * 0.004, sy + Math.cos(a) * l); was = r() - 0.5; }
  g.lineTo(cx + U * 0.4, top - h * 1.2); g.closePath(); g.fill(); g.restore();
  for (const [o, k, l, q] of [[-0.62, 0.24, 0.7, 4], [0.06, 0.3, 0.55, 3], [-0.2, 0.15, 0.95, 4]]) mist(P, cx + o * U, top - U * k, U * l, q);
  mist(P, -U * 0.2, top - U * 0.19, U * 0.7, 3);
  // a line of pines along the shore, all one colour
  const f = wave(rand, [2.2, 6]), dark = P.far(0.9); ridgeLine(P, 0.045, 0.55); g.fillStyle = rgb(dark); hill(g, W, top + 4, x => top - U * (0.016 + 0.008 * f(x / U)));
  for (let x = -r() * 20; x < W;) { const z = U * rand.range(0.012, 0.026), yy = top - U * (0.022 + 0.008 * f(x / U)); g.fillRect(x - 0.8, yy - z * 1.6, 1.6, z * 2); for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(x + (r() - 0.5) * z, yy - z * (0.9 + i * 0.6), z * (1.1 - i * 0.24), z * 0.33, 0, 0, 7); g.fill(); } x += z * rand.range(0.8, r() < 0.12 ? 9 : 2.2); }
}

// A TIMBER BRIDGE from one side of the frame to the other, and people going over it:
// under paper umbrellas in the wet, with lanterns after dark
export function bridge(P) {
  const { g, m, W, U, top, r, rand, sky, world, accent } = P, y0 = top - U * 0.15, far = wave(rand, [1.4, 3.3, 7]), near = wave(rand, [2.6, 6, 23]);
  wash(P, y0 - U * 0.16, y0, 0.4, 0.3); hill(g, W, y0, x => y0 - U * (0.09 + 0.05 * far(x / U))); mist(P, W * rand.range(-0.1, 0.5), y0 - U * 0.075, U * 0.8, 3);
  g.fillStyle = rgb(P.far(0.62)); hill(g, W, y0, x => y0 - U * (0.018 + 0.012 * near(x / U)));
  water(P, y0);
  const half = Math.max(W * 0.62, U * 0.6), cx = W * 0.5, deck = (x) => top - U * (0.16 + 0.1 * (1 - ((x - cx) / half) ** 2)), wood = mix(P.far(0.92), [96, 58, 44], sky.time === 'day' || sky.time === 'dawn' ? 0.3 : 0.12), lit = rgb([224, 176, 132], 0.6);
  const line = (dy) => { const p = new Path2D(); for (let x = -6; x <= W + 8; x += 8) p.lineTo(x, deck(x) + dy * U); return p; };
  for (const [c, col] of [[g, rgb(wood)], [m, lit]]) {
    c.strokeStyle = c.fillStyle = col; c.lineCap = 'butt'; c.lineWidth = U * 0.013; c.stroke(line(0.0065)); c.lineWidth = U * 0.0055; c.stroke(line(0.021));
    for (let x = cx - Math.ceil(cx / (U * 0.17)) * U * 0.17; x < W + U * 0.1; x += U * 0.17) {      // the trestles: posts and two ties
      for (const o of [-0.021, 0, 0.021]) c.fillRect(x + o * U - U * 0.0038, deck(x), U * 0.0076, top - deck(x) + 2);
      for (const k of [0.32, 0.68]) c.fillRect(x - U * 0.031, deck(x) + (top - deck(x)) * k, U * 0.062, U * 0.0055);
    }
  }
  const rail = [line(-0.037), line(-0.024)], posts = new Path2D(); for (let x = r() * 20; x < W; x += U * 0.052) posts.rect(x, deck(x) - U * 0.043, U * 0.0048, U * 0.045);
  const wet = world.weather === 'rain' || world.weather === 'snow', dark = sky.time !== 'day' && sky.time !== 'dawn', coat = P.far(1);
  const folk = Array.from({ length: Math.round(3 + 3.4 * W / U) }, () => ({ x: r() * W * 1.3, v: rand.range(0.011, 0.024) * (rand.chance(0.5) ? 1 : -1), z: U * rand.range(0.046, 0.056), p: r() * 6.3, c: rgb(mix(coat, rand.pick([[176, 74, 58], [196, 156, 92], [92, 126, 150], [60, 66, 84]]), wet ? 0.6 : 0.3)), light: dark && r() < 0.5 }));
  const snow = snowy(P) ? rgb(mix(wood, INK, pale(P))) : null;
  P.moves.push((c, t) => {
    const span = W + U * 0.3;
    for (const f of folk) {
      const x = (((f.x + t * f.v * U) % span) + span) % span - U * 0.15, y = deck(x), z = f.z, s = Math.sign(f.v), q = t * 5 * Math.abs(f.v) / 0.018 + f.p, a = Math.sin(q) * z * 0.13, yy = y - Math.abs(Math.cos(q)) * z * 0.02;
      c.fillStyle = c.strokeStyle = rgb(coat); c.lineCap = 'round'; c.lineWidth = z * 0.09; c.beginPath(); c.moveTo(x, yy - z * 0.3); c.lineTo(x + a, y); c.moveTo(x, yy - z * 0.3); c.lineTo(x - a, y); c.stroke();
      c.beginPath(); c.moveTo(x - z * 0.17, yy - z * 0.2); c.lineTo(x + z * 0.17, yy - z * 0.2); c.quadraticCurveTo(x + z * 0.2, yy - z * 0.66, x + z * 0.08 * (1 + s), yy - z * 0.76); c.lineTo(x - z * 0.08 * (1 - s), yy - z * 0.76); c.quadraticCurveTo(x - z * 0.2, yy - z * 0.6, x - z * 0.17, yy - z * 0.2); c.fill();
      const hx = x + s * z * 0.07; c.beginPath(); c.arc(hx, yy - z * 0.86, z * 0.095, 0, 7); c.fill();
      if (wet) {                   // the umbrella, leaned into it
        c.save(); c.translate(hx + s * z * 0.05, yy - z * 1.02); c.rotate(s * 0.13); c.lineWidth = z * 0.035; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, z * 0.5); c.stroke();
        c.fillStyle = f.c; c.beginPath(); c.moveTo(-z * 0.46, z * 0.08); c.quadraticCurveTo(-z * 0.2, -z * 0.16, 0, -z * 0.2); c.quadraticCurveTo(z * 0.2, -z * 0.16, z * 0.46, z * 0.08); c.closePath(); c.fill(); c.fillRect(-z * 0.025, -z * 0.26, z * 0.05, z * 0.08); c.restore();
      } else { c.fillStyle = f.c; c.beginPath(); c.moveTo(hx - z * 0.23, yy - z * 0.87); c.lineTo(hx, yy - z * 1.05); c.lineTo(hx + z * 0.23, yy - z * 0.87); c.closePath(); c.fill(); }
      if (f.light) { const lx = x + s * z * 0.3, ly = yy - z * 0.34 + Math.sin(q) * z * 0.02; c.fillStyle = rgb(accent); c.globalAlpha = 0.2; c.beginPath(); c.arc(lx, ly, z * 0.36, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = rgb(mix(accent, [255, 246, 222], 0.4)); c.beginPath(); c.ellipse(lx, ly, z * 0.075, z * 0.1, 0, 0, 7); c.fill(); }
    }
    c.strokeStyle = c.fillStyle = rgb(wood); c.lineCap = 'butt'; c.lineWidth = U * 0.0046; for (const p of rail) c.stroke(p); c.fill(posts);
    if (snow) { c.strokeStyle = snow; c.lineWidth = U * 0.003; c.save(); c.translate(0, -U * 0.0035); c.stroke(rail[0]); c.restore(); }
  });
  m.strokeStyle = m.fillStyle = lit; m.lineWidth = U * 0.0046; for (const p of rail) m.stroke(p); m.fill(posts);
}

// A CROOKED PINE at the water's edge, its needles in flat shelves
export function pine(P) {
  const { g, m, W, U, top, at, r, rand, sky } = P, y0 = top - U * 0.13, far = wave(rand, [1.3, 3.1, 6.4]);
  wash(P, y0 - U * 0.15, y0, 0.36, 0.35); hill(g, W, y0, x => y0 - U * Math.max(0, 0.05 + 0.075 * far(x / U)));
  water(P, y0); mist(P, W * rand.range(-0.1, 0.3), y0 - U * 0.03, U * 0.75, 3);
  const side = W - at.x > at.x ? 1 : -1, x0 = at.x + side * Math.min(U * 0.52, (side > 0 ? W - at.x : at.x) * 0.84), bark = mix(sky.land, [22, 14, 14], 0.55), spine = [], cap = snowy(P);
  const leaf = [34, 78, 62], tone = mix(mix(sky.land, [6, 12, 14], 0.35), leaf, { night: 0.32, dusk: 0.5, dawn: 0.62, day: 0.75 }[sky.time]);
  g.fillStyle = rgb(mix(sky.land, [0, 0, 0], 0.15)); g.beginPath(); g.moveTo(x0 - side * U * 0.3, top + 3); g.quadraticCurveTo(x0 - side * U * 0.05, top - U * 0.075, x0 + side * U * 0.5, top - U * 0.05); g.lineTo(x0 + side * U * 0.6, top + 3); g.closePath(); g.fill();
  const bend = [[0, 0], [-0.035, 0.09], [0.012, 0.19], [-0.06, 0.29], [-0.045, 0.39], [-0.1, 0.48], [-0.12, 0.55]].map(([x, y]) => [x0 + side * (x + (r() - 0.5) * 0.02) * U, top - U * 0.035 - y * U]);
  for (let i = 0; i < 60; i++) { const q = i / 60 * (bend.length - 1), a = Math.floor(q), u = q - a, k = [Math.max(0, a - 1), a, Math.min(bend.length - 1, a + 1), Math.min(bend.length - 1, a + 2)].map(j => bend[j]); spine.push([0, 1].map(d => 0.5 * (2 * k[1][d] + (k[2][d] - k[0][d]) * u + (2 * k[0][d] - 5 * k[1][d] + 4 * k[2][d] - k[3][d]) * u * u + (3 * k[1][d] - k[0][d] - 3 * k[2][d] + k[3][d]) * u ** 3))); }
  const stroke = (pts, w0, w1, c, col) => { c.strokeStyle = col; c.lineCap = 'round'; for (let i = 1; i < pts.length; i++) { c.lineWidth = w0 + (w1 - w0) * i / pts.length; c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); } };
  const pads = [];
  // each bough goes out level and holds a shelf or two
  for (const [q, dir, long] of [[17, -1, 0.3], [24, 1, 0.24], [31, -1, 0.42], [38, 1, 0.26], [44, -1, 0.34], [51, 1, 0.18], [56, -1, 0.2]]) {
    const [bx, by] = spine[q], ex = bx + side * dir * long * U * rand.range(0.85, 1.1), ey = by + U * rand.range(-0.045, 0.012), pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push([bx + (ex - bx) * u, by + (ey - by) * u + Math.sin(u * 5 + q) * U * 0.011 + Math.sin(u * 3.14) * U * 0.02]); }
    stroke(pts, U * 0.021 * (1 - q / 100), U * 0.004, g, rgb(bark)); stroke(pts, U * 0.005, U * 0.0015, m, rgb([226, 190, 160], 0.5));
    for (const u of [1, 0.62]) pads.push([bx + (ex - bx) * u, by + (ey - by) * u - U * 0.006 - (1 - u) * U * 0.03, U * (0.085 + 0.07 * long) * rand.range(0.88, 1.15) * (u === 1 ? 1 : 0.78)]);
  }
  const [tx, ty] = spine[59]; pads.push([tx, ty - U * 0.004, U * 0.12]);
  stroke(spine, U * 0.056, U * 0.012, g, rgb(bark)); stroke(spine.map(([x, y]) => [x + Math.sign(at.x - x) * U * 0.013, y]), U * 0.018, U * 0.003, m, rgb([226, 190, 160], 0.55));
  for (const [x, y, z] of pads) {
    const p = new Path2D(), n = 6, up = (u) => z * 0.4 * Math.sqrt(Math.max(0, 1 - u * u)), crown = (q, k) => { for (let i = 0; i < n; i++) { const a = i / n * 2 - 1, b = (i + 1) / n * 2 - 1, c = (a + b) / 2; q.quadraticCurveTo(x + c * z, y - k - up(c) * 1.32 - z * 0.05, x + b * z, y - k * (i < n - 1) - up(b) * 0.86); } };
    p.moveTo(x - z, y); crown(p, 0); p.quadraticCurveTo(x + z * 0.5, y + z * 0.09, x, y + z * 0.03); p.quadraticCurveTo(x - z * 0.5, y + z * 0.09, x - z, y); p.closePath();
    g.fillStyle = rgb(mix(tone, r() < 0.5 ? [0, 0, 0] : leaf, 0.18 * r())); g.fill(p); m.fillStyle = rgb([118, 156, 104], 0.6); m.fill(p);
    g.save(); g.clip(p); m.save(); m.clip(p);                    // needles, in little fans
    for (let i = 0; i < 26; i++) { const nx = x + (r() * 2 - 1) * z * 0.9, ny = y - r() * z * 0.42; for (const [c, col] of [[g, rgb(mix(tone, INK, 0.22), 0.5)], [m, rgb([196, 214, 150], 0.55)]]) { c.strokeStyle = col; c.lineWidth = 0.9; c.beginPath(); for (let k = -2; k <= 2; k++) { c.moveTo(nx, ny); c.lineTo(nx + Math.sin(k * 0.5) * U * 0.011, ny - Math.cos(k * 0.5) * U * 0.011); } c.stroke(); } }
    g.restore(); m.restore();
    if (cap) for (const [c, col] of [[g, rgb(mix(tone, [246, 248, 250], pale(P)))], [m, rgb([255, 255, 255], 0.75)]]) { c.save(); c.clip(p); c.fillStyle = col; const q = new Path2D(); q.rect(x - z * 1.1, y - z, z * 2.2, z * 1.2); q.moveTo(x - z, y + z * 0.13); for (let i = 0; i <= 8; i++) { const u = i / 8 * 2 - 1; q.lineTo(x + u * z, y + z * 0.15 - up(u) * 0.92 + (i % 2) * z * 0.05); } q.lineTo(x + z, y + z * 0.3); q.lineTo(x - z, y + z * 0.3); q.closePath(); c.fill(q, 'evenodd'); c.restore(); }
  }
}

// PRINTED WAVES: row over row of flat blue swells, cut to a point at the crest and
// edged in foam, with a sail or two riding between them
export function waves(P) {
  const { g, W, U, top, rand, r, sky } = P, y0 = top - U * 0.25, dim = { night: 0.42, dusk: 0.68, dawn: 0.9, day: 0.95 }[sky.time];
  const sea0 = mix(skyAt(sky, 0.9), [70, 122, 150], 0.45), deep = mix(sky.land, [16, 52, 104], 0.62);
  g.fillStyle = rgb(sea0); g.fillRect(0, y0, W, top - y0 + 2); g.fillStyle = rgb(mix(sea0, INK, 0.25)); g.fillRect(0, y0, W, 1.2);
  const N = 6, foam = rgb(mix(sea0, [250, 248, 238], dim)), rows = Array.from({ length: N }, (_, i) => { const k = (i + 1) / N; return { k, y: y0 + (top - y0) * (0.1 + 0.9 * k ** 1.25), a: U * (0.012 + 0.066 * k), l: U * (0.1 + 0.2 * k), f: wave(rand, [0.9, 2.1]), o: r() * 9, v: (0.05 + 0.07 * k) * (i % 2 ? 1 : 0.8), c: rgb(mix(mix(sea0, deep, 0.15 + 0.85 * k), INK, i % 2 ? 0.05 : 0)) }; });
  // sharp at the crest, round in the trough, and leaning the way it runs
  const h = (s, x, t) => { const q = x / s.l - t * s.v + s.o, u = q - Math.floor(q), w = u < 0.62 ? (1 - u / 0.62) : (u - 0.62) / 0.38; return s.a * (0.72 + 0.4 * s.f(x / U * 1.4 + t * 0.05)) * w ** 1.7; };
  const boats = Array.from({ length: rand.int(1, 3) }, (_, i) => ({ x: r() * W * 1.2, row: 1 + i % 2, v: rand.range(0.006, 0.011) * (rand.chance(0.5) ? 1 : -1) }));
  const hull = rgb(P.far(1)), sail = rgb(mix(sea0, [244, 236, 214], dim));
  P.moves.push((c, t) => {
    c.save(); c.beginPath(); c.rect(0, 0, W, top); c.clip();
    rows.forEach((s, i) => {
      for (const b of boats) if (b.row === i) {
        const span = W + U * 0.4, x = ((b.x + t * b.v * U) % span + span) % span - U * 0.2, z = U * (0.03 + 0.014 * i), y = s.y - s.a * 0.85 + Math.sin(t * 0.9 + b.x) * z * 0.08;
        c.save(); c.translate(x, y); c.rotate(Math.sin(t * 0.7 + b.x) * 0.05); c.fillStyle = hull; c.beginPath(); c.moveTo(-z * 1.25, -z * 0.35); c.quadraticCurveTo(0, z * 0.5, z * 1.35, -z * 0.5); c.lineTo(z * 0.9, z * 0.4); c.lineTo(-z * 0.9, z * 0.4); c.closePath(); c.fill(); c.fillRect(-z * 0.04, -z * 2.5, z * 0.08, z * 2.5);
        c.fillStyle = sail; for (let k = 0; k < 4; k++) c.fillRect(-z * 0.62 + k * z * 0.315, -z * 2.4, z * 0.285, z * 1.85); c.restore();
      }
      const dx = Math.max(3, s.l / 34), pts = []; for (let x = -dx; x <= W + dx; x += dx) pts.push([x, s.y - h(s, x, t)]);
      c.fillStyle = s.c; c.beginPath(); c.moveTo(-dx, top + 2); for (const p of pts) c.lineTo(p[0], p[1]); c.lineTo(W + dx, top + 2); c.closePath(); c.fill();
      c.strokeStyle = foam; c.lineJoin = 'round'; c.lineWidth = 0.8 + 1.7 * s.k; c.beginPath(); for (const p of pts) c.lineTo(p[0], p[1]); c.stroke();
      c.lineWidth = 0.9; c.globalAlpha = 0.4; for (const o of [0.34, 0.68]) { c.beginPath(); for (const p of pts) c.lineTo(p[0], s.y - (s.y - p[1]) * (1 - o) + s.a * o * 0.55); c.stroke(); } c.globalAlpha = 1;       // the cut lines that follow the swell
      if (i > 1) { c.fillStyle = foam; c.beginPath(); const j0 = Math.floor(-t * s.v + s.o), j1 = Math.ceil(W / s.l - t * s.v + s.o); for (let j = j0; j <= j1; j++) { const x = (j + t * s.v - s.o) * s.l, y = s.y - h(s, x + 0.01, t); for (let q = 0; q < 9; q++) { const e = Math.sin(j * 12.9 + q * 4.1), z = U * 0.0036 * s.k * (1.2 - q * 0.08) * (1 + 0.3 * e), bx = x + s.a * 0.075 * q, by = y - s.a * 0.07 * Math.sin(q * 0.8) + s.a * 0.0085 * q * q + (q % 2) * z * 1.1; c.moveTo(bx + z, by); c.arc(bx, by, z, 0, 7); } } c.fill(); }     // the fringe that breaks off a crest
    });
    c.restore();
  });
}

// THATCHED ROOFS, steep and close, with paper windows lit
export function hamlet(P) {
  const { g, m, W, U, top, r, rand, sky, accent } = P, far = wave(rand, [1.2, 2.7, 6]), cap = snowy(P), panes = [], dayish = sky.time === 'day' || sky.time === 'dawn';
  wash(P, top - U * 0.36, top - U * 0.1, 0.42, 0.25); hill(g, W, top + 4, x => top - U * (0.24 + 0.085 * far(x / U))); mist(P, W * rand.range(-0.1, 0.2), top - U * 0.19, U * 0.9, 4); mist(P, W * rand.range(0.45, 0.8), top - U * 0.23, U * 0.7, 3);
  for (const [k, z0, y, gap] of [[0.58, 0.1, 0.055, 1.35], [0.92, 0.16, 0.004, 1.65]]) {
    g.fillStyle = rgb(P.far(k * (cap ? 0.45 : 0.88))); const f = wave(rand, [2, 5]); hill(g, W, top + 4, x => top - U * (y + 0.005 * f(x / U)));
    for (let x = -r() * U * z0; x < W + U * z0; x += U * z0 * gap * rand.range(0.8, 1.35)) {
      if (r() < 0.22) {            // a round-topped tree between houses
        const z = U * z0 * 0.36; g.fillStyle = rgb(P.far(k * 0.94)); g.fillRect(x - 1.5, top - U * y - z * 1.6, 3, z * 1.8); for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x + (r() - 0.5) * z * 1.5, top - U * y - z * (1.2 + r() * 1.5), z * (0.4 + 0.3 * r()), 0, 7); g.fill(); } continue;
      }
      const w = U * z0 * rand.range(0.8, 1.15), foot = top - U * y + 3, wallH = w * 0.26, eave = foot - wallH, ridge = eave - w * rand.range(0.56, 0.7), c = P.far(k);
      g.fillStyle = rgb(mix(c, INK, 0.07)); g.fillRect(x - w * 0.36, eave - 2, w * 0.72, wallH + 2);
      for (let i = 0; i < 4; i++) { const px = x - w * 0.31 + i * w * 0.158, on = !dayish && r() < 0.62, a = [px, eave + wallH * 0.24, w * 0.135, wallH * 0.52]; g.fillStyle = rgb(mix(c, INK, dayish ? 0.4 : 0.12)); g.fillRect(...a); if (on) panes.push([...a, k]); }
      const roof = new Path2D(); roof.moveTo(x - w * 0.55, eave + w * 0.03); roof.quadraticCurveTo(x - w * 0.3, eave - (eave - ridge) * 0.45, x - w * 0.17, ridge); roof.lineTo(x + w * 0.17, ridge); roof.quadraticCurveTo(x + w * 0.3, eave - (eave - ridge) * 0.45, x + w * 0.55, eave + w * 0.03); roof.quadraticCurveTo(x, eave - w * 0.02, x - w * 0.55, eave + w * 0.03); roof.closePath();
      const straw = cap ? mix(c, [246, 248, 250], pale(P) * (0.55 + 0.4 * k)) : mix(c, [122, 96, 70], dayish ? 0.4 : 0.16); g.fillStyle = rgb(straw); g.fill(roof); m.fillStyle = cap ? rgb([255, 255, 255], 0.7 * k) : rgb([218, 176, 122], 0.5 * k); m.fill(roof);
      g.save(); g.clip(roof); g.strokeStyle = rgb(mix(straw, [0, 0, 0], 0.3), cap ? 0.16 : 0.5); g.lineWidth = 0.9; g.beginPath(); for (let i = -9; i <= 9; i++) { g.moveTo(x + i * w * 0.02, ridge); g.lineTo(x + i * w * 0.064, eave + w * 0.05); } g.stroke(); g.restore();      // the thatch, combed down
      g.fillStyle = rgb(cap ? mix(straw, INK, 0.2) : mix(c, [0, 0, 0], 0.25)); g.beginPath(); g.roundRect(x - w * 0.2, ridge - w * 0.035, w * 0.4, w * 0.055, w * 0.02); g.fill();
    }
  }
  const keep = panes.filter(p => p[4] > 0.8 || r() < 0.6), late = keep.map(() => [r() * 6.3, r() * 3]);
  if (keep.length) P.moves.push((c, t) => { c.fillStyle = rgb(mix(accent, [255, 238, 206], 0.25)); keep.forEach(([x, y, w, h, k], i) => { c.globalAlpha = (0.55 + 0.4 * k) * (0.93 + 0.07 * Math.sin(t * 1.7 + late[i][0]) * Math.sin(t * 0.6 + late[i][1])); c.fillRect(x, y, w, h); }); c.globalAlpha = 0.5; c.fillStyle = rgb(P.far(1)); for (const [x, y, w, h] of keep) { c.fillRect(x + w / 2 - 0.5, y, 1, h); c.fillRect(x, y + h / 2 - 0.5, w, 1); } c.globalAlpha = 1; });
}

// REEDS AND HERONS: shallow water, tall reeds going over in the wind, white birds still
export function reeds(P) {
  const { g, W, U, top, at, r, rand, sky, calm, accent } = P, y0 = top - U * 0.17, far = wave(rand, [1.2, 2.9, 6]);
  wash(P, y0 - U * 0.15, y0, 0.36, 0.3); hill(g, W, y0, x => y0 - U * (0.06 + 0.055 * far(x / U))); water(P, y0);
  mist(P, W * rand.range(-0.15, 0.25), y0 - U * 0.055, U * 0.85, 3); mist(P, W * rand.range(0.5, 0.8), y0 - U * 0.02, U * 0.6, 2);
  const white = mix(P.far(0.3), [250, 248, 240], { night: 0.62, dusk: 0.8, dawn: 0.95, day: 0.95 }[sky.time]), beak = rgb(mix(P.far(0.9), [196, 150, 84], 0.5)), n = Math.round(2 + 1.3 * W / U), birds = [];
  for (let i = 0; i < n; i++) { const x = W * (i + 0.12 + 0.76 * r()) / n, d = r(); if (Math.abs(x - at.x) < U * 0.075) continue;      // not behind the post
     birds.push([x, top - U * (0.105 - 0.09 * d), U * (0.092 + 0.04 * d), rand.chance(0.5) ? 1 : -1, r() * 40, rand.range(17, 36), d]); }
  birds.sort((a, b) => a[1] - b[1]);
  const heron = (c, x, y, z, s, dip, fill, bill) => {      // `dip` lowers the neck to the water
    c.save(); c.translate(x, y); c.scale(s * z, z); c.strokeStyle = bill; c.lineCap = 'round'; c.lineWidth = 0.026; c.beginPath(); c.moveTo(-0.03, -0.6); c.lineTo(-0.04, 0); c.moveTo(0.05, -0.6); c.lineTo(0.04, 0); c.stroke();
    c.fillStyle = c.strokeStyle = fill; c.beginPath(); c.moveTo(0.2, -0.78); c.quadraticCurveTo(0.08, -0.5, -0.2, -0.54); c.lineTo(-0.48, -0.46); c.quadraticCurveTo(-0.3, -0.72, -0.02, -0.83); c.closePath(); c.fill();
    const hx = 0.33 + 0.24 * dip, hy = -1.28 + 1.0 * dip; c.lineWidth = 0.075; c.beginPath(); c.moveTo(0.12, -0.74); c.bezierCurveTo(0.4, -0.86 + 0.12 * dip, 0.06 + 0.4 * dip, -1.12 + 0.4 * dip, hx, hy); c.stroke(); c.beginPath(); c.ellipse(hx + 0.03, hy, 0.075, 0.05, 0.1 + dip * 0.9, 0, 7); c.fill();
    c.fillStyle = bill; c.beginPath(); c.moveTo(hx + 0.08, hy - 0.028); c.lineTo(hx + 0.32 - 0.12 * dip, hy + 0.03 + 0.2 * dip); c.lineTo(hx + 0.07, hy + 0.028); c.closePath(); c.fill(); c.restore();
  };
  const sheaves = []; for (let i = 0, k = Math.round(4 + 6 * W / U); i < k; i++) { let x; const clear = () => birds.some(b => Math.abs(b[0] - x) < U * 0.062); for (let q = 0; q < 12; q++) { x = r() * W; if (!clear()) break; } const d = r(), y = top - U * 0.1 * (1 - d), l = U * (0.13 + 0.13 * d); for (let j = 0, q = 9 + r() * 12; j < q; j++) sheaves.push([x + (r() + r() - 1) * U * 0.075, y + r() * 3, l * rand.range(0.55, 1.15), (r() - 0.5) * 0.3, r() < 0.45, d]); }
  sheaves.sort((a, b) => a[5] - b[5]);
  const shade = [0, 1, 2].map(i => rgb(P.far(0.62 + 0.17 * i))), plume = rgb(mix(P.far(0.7), [222, 200, 164], { night: 0.22, dusk: 0.4, dawn: 0.55, day: 0.6 }[sky.time])), s0 = rand.chance(0.5) ? 1 : -1;
  const N = 4, lit = (x, y) => Math.min(1, P.light(x / U, y / U) * 1.5), bins = [0, 1, 2].map(q => { const own = sheaves.filter(b => Math.min(2, Math.floor(b[5] * 3)) === q); return Array.from({ length: N }, (_, i) => own.filter(b => Math.min(N - 1, Math.floor(lit(b[0], b[1] - b[2] * 0.7) * N * 1.6)) === i)); });
  const tip = (b, t) => { const s = b[3] + s0 * (0.2 + 0.13 * Math.sin(t * 0.8 - b[0] / U * 3 * s0) + 0.03 * Math.sin(t * 2.1 + b[0])); return [b[0] + b[2] * s, b[1] - b[2] * (1 - 0.3 * s * s), s]; };
  const draw = (c, t, own, q, stem, tuft) => {
    c.strokeStyle = stem; c.lineCap = 'round'; c.lineWidth = Math.max(1, U * (0.0016 + 0.0009 * q)); c.beginPath(); for (const b of own) { const [tx, ty, s] = tip(b, t); c.moveTo(b[0], b[1]); c.quadraticCurveTo(b[0] + b[2] * s * 0.2, b[1] - b[2] * 0.6, tx, ty); if (!b[4]) { const mx = b[0] + b[2] * s * 0.3, my = b[1] - b[2] * 0.5; c.moveTo(mx, my); c.quadraticCurveTo(mx + b[2] * 0.12 * s0, my - b[2] * 0.16, mx + b[2] * 0.27 * s0, my - b[2] * 0.07); } } c.stroke();
    c.strokeStyle = tuft; c.lineWidth = Math.max(1.6, U * (0.0042 + 0.0022 * q)); c.beginPath(); for (const b of own) if (b[4]) { const [tx, ty] = tip(b, t), z = b[2] * 0.17; c.moveTo(tx, ty); c.quadraticCurveTo(tx + z * 0.5 * s0, ty - z * 0.6, tx + z * 1.25 * s0, ty - z * 0.25); } c.stroke();
  };
  const warm = rgb(mix(accent, [214, 196, 120], 0.3)), warmer = rgb(mix(accent, [255, 236, 204], 0.4)), glow = birds.map(([x, y, z]) => lit(x, y - z * 0.7));
  P.moves.push((c, t, level) => {
    birds.forEach(([x, y, z, s, o, every], i) => { const q = (t + o) % every, dip = calm ? 0 : smooth(0, 1.1, q) * (1 - smooth(2.2, 3.4, q)); heron(c, x, y, z, s, dip, rgb(mix(white, mix(accent, [255, 248, 232], 0.6), glow[i] * level)), beak); });
    bins.forEach((b, q) => b.forEach((own, i) => { draw(c, t, own, q, shade[q], plume); if (i && level > 0) { c.globalAlpha = level * i / (N - 1) * 0.62; draw(c, t, own, q, warm, warmer); c.globalAlpha = 1; } }));
  });
}
