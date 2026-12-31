// scene/lamp-sky.js — SCENE 5's SKIES: their colours, and what hangs and moves in them.
//
// One record is one sky. It colours the whole world, not only what is overhead:
//   stops   top to horizon                       land   the ground, and near silhouettes
//   under   the weathers it can hang over        has    what is in it
//   pen     what ground marks are drawn with     amb    how much falling things show by
//   gain    how strongly the lamp reads                 the sky's own light
// `rains`, where given, are the only kinds of rain that suit it, and some kinds ask
// for a sky with a mark: `sunlit` has sun in it, `block` is a woodblock print, and
// `pale` is a print light enough to draw rain on in ink.

import { KINDS } from './lamp-fall.js';
import { GROUND, INK, clamp, drift, mix, rgb, sheet, smooth, vapour, wave } from './lamp-kit.js';
import { barShape, bars } from './lamp-land.js';

const ANY = 'clear mist rain snow petals leaves', OPEN = 'clear petals leaves', DARK = GROUND, LINES = 'lines threads crossed squall broken inked';
export const SKIES = {
  // night
  ink:     { time: 'night', name: 'black night', stops: [[0, [8, 9, 11]], [1, [14, 15, 17]]], land: [11, 12, 14], under: ANY, has: [], amb: 0, gain: 1 },
  indigo:  { time: 'night', name: 'deep blue night', stops: [[0, [8, 12, 30]], [0.6, [17, 25, 56]], [1, [34, 46, 86]]], land: [14, 18, 36], under: ANY, has: [], amb: 0.07, gain: 1 },
  stars:   { time: 'night', name: 'milky way', stops: [[0, [4, 6, 15]], [0.6, [10, 15, 34]], [1, [28, 36, 62]]], land: [9, 12, 22], under: OPEN, has: ['stars', 'meteors'], amb: 0.05, gain: 1 },
  moon:    { time: 'night', name: 'full moon', stops: [[0, [9, 13, 24]], [0.6, [22, 31, 48]], [1, [52, 64, 84]]], land: [14, 18, 27], under: OPEN + ' mist', has: ['stars-few', 'moon', 'clouds'], cloud: [118, 130, 150], amb: 0.09, gain: 0.95 },
  aurora:  { time: 'night', name: 'northern lights', stops: [[0, [5, 8, 20]], [0.6, [8, 22, 36]], [1, [16, 48, 56]]], land: [9, 18, 25], under: 'clear', has: ['stars-few', 'aurora'], amb: 0.06, gain: 1, only: 'ridges lake firs sea open' },
  city:    { time: 'night', name: 'low cloud over a city', stops: [[0, [15, 12, 22]], [0.55, [38, 28, 42]], [1, [92, 60, 58]]], land: [19, 15, 22], under: 'mist rain snow', has: ['clouds'], cloud: [98, 70, 78], amb: 0.07, gain: 1 },
  bluemoon: { time: 'night', name: 'woodblock moon', stops: [[0, [6, 15, 46]], [0.16, [10, 32, 82]], [0.55, [30, 70, 122]], [1, [112, 146, 160]]], land: [11, 22, 46], under: ANY, rains: LINES, block: true, has: ['grain', 'moon-flat', 'bands'], amb: 0.17, gain: 0.95 },
  plum:    { time: 'night', name: 'woodblock plum night', stops: [[0, [17, 11, 38]], [0.18, [34, 20, 62]], [0.6, [82, 48, 92]], [1, [182, 112, 116]]], land: [25, 16, 42], under: ANY, rains: LINES, block: true, has: ['grain', 'bands'], amb: 0.17, gain: 0.95 },
  hush:    { time: 'night', name: 'woodblock grey night', stops: [[0, [12, 18, 34]], [0.2, [28, 40, 62]], [0.6, [66, 82, 104]], [1, [134, 146, 154]]], land: [22, 30, 46], under: 'mist rain snow', rains: LINES, block: true, has: ['grain', 'lid'], amb: 0.2, gain: 0.95 },
  // dusk
  slate:   { time: 'dusk', name: 'grey dusk', stops: [[0, [28, 30, 33]], [1, [74, 77, 82]]], land: [26, 28, 31], under: 'mist rain snow leaves', has: [], amb: 0.13, gain: 0.9 },
  ember:   { time: 'dusk', name: 'burning sunset', stops: [[0, [34, 32, 64]], [0.45, [104, 58, 86]], [0.75, [198, 94, 76]], [1, [248, 170, 98]]], land: [32, 23, 36], under: OPEN, has: ['sun', 'clouds', 'birds'], cloud: [232, 118, 88], sun: [255, 214, 150], amb: 0.16, gain: 0.85 },
  rose:    { time: 'dusk', name: 'rose dusk', stops: [[0, [54, 58, 100]], [0.55, [138, 96, 134]], [1, [232, 164, 160]]], land: [42, 36, 58], under: OPEN + ' mist snow', has: ['moon-thin', 'clouds', 'birds'], cloud: [226, 150, 164], amb: 0.2, gain: 0.8 },
  blue:    { time: 'dusk', name: 'blue hour', stops: [[0, [14, 26, 56]], [0.6, [34, 68, 106]], [1, [118, 150, 164]]], land: [18, 29, 45], under: ANY, has: ['stars-few'], amb: 0.16, gain: 0.9 },
  storm:   { time: 'dusk', name: 'storm light', stops: [[0, [27, 31, 41]], [0.66, [54, 59, 68]], [0.88, [128, 114, 88]], [1, [224, 188, 112]]], land: [27, 27, 32], under: 'rain', has: ['clouds'], cloud: [20, 23, 32], sunlit: true, amb: 0.2, gain: 0.85 },
  print:   { time: 'dusk', name: 'woodblock dusk', stops: [[0, [13, 28, 70]], [0.13, [26, 54, 100]], [0.42, [78, 104, 126]], [0.8, [126, 130, 126]], [1, [184, 98, 80]]], land: [24, 32, 50], under: 'clear rain snow petals', rains: 'veils wind ' + LINES, block: true, has: ['sun-red'], sun: [206, 84, 66], amb: 0.26, gain: 0.8 },
  vermilion: { time: 'dusk', name: 'woodblock vermilion', stops: [[0, [18, 28, 66]], [0.16, [38, 48, 88]], [0.46, [142, 88, 94]], [0.76, [214, 94, 60]], [1, [242, 158, 90]]], land: [31, 26, 48], under: OPEN + ' rain', rains: LINES, block: true, has: ['grain', 'bands', 'birds'], amb: 0.24, gain: 0.8 },
  jade:    { time: 'dusk', name: 'woodblock jade', stops: [[0, [8, 44, 60]], [0.16, [22, 78, 92]], [0.55, [100, 146, 134]], [1, [218, 208, 162]]], land: [18, 44, 52], under: ANY, rains: LINES, block: true, pale: true, has: ['grain', 'moon-flat', 'bands', 'birds'], amb: 0.26, gain: 0.8 },
  // first light: the lamp has not gone out yet
  peach:   { time: 'dawn', name: 'peach dawn', stops: [[0, [84, 104, 138]], [0.55, [172, 156, 166]], [1, [246, 200, 162]]], land: [70, 68, 84], under: OPEN + ' mist', has: ['moon-thin', 'clouds', 'birds'], cloud: [250, 214, 196], amb: 0.3, gain: 0.7 },
  silver:  { time: 'dawn', name: 'silver dawn', stops: [[0, [88, 102, 116]], [1, [178, 188, 190]]], land: [68, 78, 86], under: 'mist rain snow', has: ['birds'], amb: 0.28, gain: 0.7 },
  cinnabar: { time: 'dawn', name: 'woodblock dawn', stops: [[0, [52, 88, 126]], [0.16, [116, 142, 154]], [0.46, [222, 208, 178]], [1, [238, 194, 154]]], land: [52, 62, 84], under: OPEN + ' mist rain', rains: LINES, block: true, pale: true, has: ['grain', 'sun-red', 'bands', 'birds'], sun: [208, 74, 54], amb: 0.32, gain: 0.5 },
  // day: the lamp is off
  paper:   { time: 'day', name: 'ink cloud over bare paper', stops: [[0, [92, 96, 104]], [0.14, [140, 140, 138]], [0.38, [212, 203, 182]], [1, [226, 214, 186]]], land: [76, 86, 98], under: 'rain snow', rains: LINES, block: true, pale: true, has: ['grain', 'lid'], amb: 0.5 },
  pale:    { time: 'day', name: 'white sky', stops: [[0, [168, 173, 178]], [1, [148, 152, 157]]], land: [116, 120, 124], under: 'mist rain', has: [], amb: 0.3 },
  shower:  { time: 'day', name: 'sun shower', stops: [[0, [82, 108, 134]], [0.6, [142, 164, 170]], [1, [238, 218, 170]]], land: [104, 112, 108], under: 'rain', rains: 'sun drizzle fat', has: ['rainbow', 'clouds'], cloud: [214, 220, 218], sunlit: true, amb: 0.45, not: 'wall' },
  fair:    { time: 'day', name: 'blue day', stops: [[0, [74, 126, 174]], [0.6, [140, 182, 206]], [1, [208, 222, 220]]], land: [126, 138, 136], under: OPEN, has: ['clouds', 'birds'], cloud: [248, 249, 246], puffs: true, amb: 0.8 },
  amber:   { time: 'day', name: 'late sun', stops: [[0, [140, 154, 160]], [0.55, [204, 190, 156]], [1, [246, 204, 128]]], land: [128, 106, 82], under: 'clear leaves', has: ['sun', 'birds'], sun: [255, 240, 200], amb: 0.8 },
  white:   { time: 'day', name: 'snow sky', stops: [[0, [128, 138, 150]], [1, [184, 192, 198]]], land: [78, 88, 102], under: 'snow', has: [], amb: 0.55 },
};
export const skyFits = (sky, weather, place, kind) => { const s = SKIES[sky]; return !!s && s.under.split(' ').includes(weather) && (!s.only || s.only.split(' ').includes(place)) && !(s.not && s.not.split(' ').includes(place)) && (weather !== 'rain' || !s.rains || s.rains.split(' ').includes(kind)) && (!kind || !KINDS[weather][kind] || !KINDS[weather][kind].on || !!s[KINDS[weather][kind].on]); };

// one accent and no other colour, if the accent is ever set to the ink
export function skyOf(id, mono = false) {
  const s = SKIES[id]; if (!mono) return s;
  const g = (c) => { const v = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return mix(GROUND, INK, clamp((v - 9) / 222)); };
  return { ...s, stops: s.stops.map(([k, c]) => [k, g(c)]), land: g(s.land), cloud: s.cloud && g(s.cloud), sun: s.sun && g(s.sun) };
}
export const penOf = (sky) => (sky.time === 'day' || sky.time === 'dawn' ? DARK : INK);
// the sky's colour at a height, 0 the top and 1 the horizon
export function skyAt(sky, k) {
  const s = sky.stops; for (let i = 1; i < s.length; i++) if (k <= s[i][0]) return mix(s[i - 1][1], s[i][1], (k - s[i - 1][0]) / (s[i][0] - s[i - 1][0]));
  return s[s.length - 1][1];
}

// Paints what stands still and returns what moves: each mover is (ctx, t).
export function paintSky(at, sky, { rand, scale, calm }) {
  const { W, H, U, top } = at, r = rand.unit, S = sheet(W, H, scale), g = S.g, moves = [], has = (k) => sky.has.includes(k);
  const v = g.createLinearGradient(0, 0, 0, top); for (const [k, c] of sky.stops) v.addColorStop(k, rgb(c));
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  const mx = at.mx = W * (at.leftward ? 0.17 : W > H ? rand.range(0.68, 0.8) : 0.76), my = top * rand.range(0.2, 0.32);

  if (has('stars') || has('stars-few')) {
    const full = has('stars'), lean = rand.range(-0.75, -0.45), off = rand.range(0.55, 0.95) * top;
    if (full) {              // the band: thickened dust, and far more stars along it
      const dust = vapour(rand, [150, 164, 206], { w: 700, h: 260, fx: 12, fy: 4, lo: 0.3, hi: 0.74, alpha: 0.55, shape: y => smooth(0, 0.5, y) * smooth(1, 0.5, y) });
      g.save(); g.beginPath(); g.rect(0, 0, W, top); g.clip(); g.translate(W * 0.5, top * 0.42); g.rotate(lean); g.drawImage(dust, -W, -top * 0.3, W * 2, top * 0.6); g.restore();
    }
    const n = W * top / (full ? 420 : 4200);
    for (let i = 0; i < n; i++) {
      let x = r() * W, y = r() * top;
      if (full && r() < 0.62) { const u = (r() - 0.5) * W * 2, w = (r() + r() + r() - 1.5) * top * 0.16; x = W * 0.5 + u * Math.cos(lean) - w * Math.sin(lean); y = top * 0.42 + u * Math.sin(lean) + w * Math.cos(lean); }
      if (y > top || y < 0) continue;
      const b = r() ** 6, z = 0.5 + 1.2 * b; g.fillStyle = rgb(r() < 0.2 ? [255, 226, 196] : [214, 226, 255], (0.28 + 0.72 * b) * smooth(top, top * 0.72, y) * (full ? 1 : 0.8)); g.beginPath(); g.arc(x, y, z, 0, 7); g.fill();
    }
    const big = Array.from({ length: full ? 34 : 14 }, () => [r() * W, r() * top * 0.75, 0.9 + r() * 0.8, r() * 6.3, 1 + r() * 2]);
    moves.push((c, t) => { c.fillStyle = rgb([232, 238, 255]); for (const [x, y, z, p, w] of big) { c.globalAlpha = 0.62 + 0.36 * Math.sin(t * w + p); c.beginPath(); c.arc(x, y, z, 0, 7); c.fill(); } c.globalAlpha = 1; });
  }
  const disc = (x, y, R, c, halo) => {
    const h = g.createRadialGradient(x, y, R * 0.9, x, y, R * 7); h.addColorStop(0, rgb(c, halo)); h.addColorStop(0.18, rgb(c, halo * 0.42)); h.addColorStop(0.5, rgb(c, halo * 0.1)); h.addColorStop(1, rgb(c, 0));
    g.fillStyle = h; g.fillRect(0, 0, W, top); g.fillStyle = rgb(c); g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
  };
  if (has('moon')) {
    const R = U * 0.047; disc(mx, my, R, [238, 238, 226], 0.32);
    g.save(); g.beginPath(); g.arc(mx, my, R, 0, 7); g.clip(); g.fillStyle = rgb([176, 184, 190], 0.4);
    for (const [x, y, z] of [[-0.35, -0.3, 0.36], [0.1, -0.42, 0.24], [0.32, -0.08, 0.26], [-0.45, 0.16, 0.2], [-0.05, 0.02, 0.18], [0.2, 0.42, 0.12]]) { g.beginPath(); g.ellipse(mx + x * R, my + y * R, z * R, z * R * 0.8, x, 0, 7); g.fill(); }
    g.restore();
  }
  if (has('moon-thin')) { const R = U * 0.026; g.fillStyle = rgb([252, 246, 232], 0.92); g.beginPath(); g.arc(mx, my, R, -1.9, 1.24); g.arc(mx - R * 0.42, my - R * 0.14, R * 0.94, 1.0, -1.66, true); g.closePath(); g.fill(); }
  if (has('moon-flat')) { g.fillStyle = rgb([240, 232, 206]); g.beginPath(); g.arc(mx, my + top * 0.08, U * 0.072, 0, 7); g.fill(); }     // cut from the block: a plain disc
  if (has('sun')) disc(mx, top * 0.8, U * 0.062, sky.sun, 0.5);
  if (has('sun-red')) disc(mx, top * 0.42, U * 0.075, sky.sun, 0.1);
  if (has('rainbow')) {
    const cx = W * (W > H ? 0.62 : 0.5), cy = top + U * 0.12, R = Math.min(W * 0.62, U * 0.72), w = U * 0.05, q = g.createRadialGradient(cx, cy, R - w * 2, cx, cy, R + w);
    [[0, [255, 255, 240], 0], [0.55, [255, 255, 240], 0.12], [0.68, [136, 110, 190], 0.24], [0.74, [96, 146, 206], 0.28], [0.8, [120, 190, 140], 0.28], [0.86, [240, 220, 120], 0.3], [0.92, [236, 150, 90], 0.3], [0.97, [214, 90, 90], 0.24], [1, [214, 90, 90], 0]].forEach(([k, c, a]) => q.addColorStop(k, rgb(c, a)));
    g.fillStyle = q; g.fillRect(0, 0, W, top);
  }

  if (has('lid')) {                // the ink cloud along the top of a print, its edge in lobes
    const f = wave(rand, [1.7, 4.3, 9]), c = mix(sky.stops[0][1], DARK, 0.45);
    for (const [k, a] of [[0.27, 0.34], [0.19, 0.5], [0.11, 0.75]]) {
      g.fillStyle = rgb(c, a); g.beginPath(); g.moveTo(-60, -60); g.lineTo(-60, 0); let x = -60;
      while (x < W + 60) { const w = U * rand.range(0.05, 0.13), y = top * (k + 0.07 * f(x / U + k * 9)); g.ellipse(x + w / 2, y - w * 0.2, w / 2, w * 0.3, 0, Math.PI, 0, true); x += w; }
      g.lineTo(W + 60, -60); g.closePath(); g.fill();
    }
  }
  if (has('bands')) {
    const n = Math.round(3 + 2 * W / U), set = Array.from({ length: n }, (_, i) => { const y = 0.16 + 0.66 * (i + r() * 0.8) / n; return { y: y * top, x: r() * (W + U), l: U * rand.range(0.4, 0.85), h: U * rand.range(0.008, 0.013), s: barShape(rand, rand.int(2, 4)), c: rgb(mix(skyAt(sky, y), skyAt(sky, Math.min(1, y + 0.34)), 0.62), 0.92), v: rand.range(0.0012, 0.003) }; });
    moves.push((c, t) => { const span = W + U * 1.8; for (const b of set) { c.fillStyle = b.c; bars(c, (b.x + t * b.v * U) % span - U * 0.9, b.y, b.l, b.h, b.s); } });
  }
  if (has('aurora')) {
    const strip = sheet(1, 256), q = strip.g.createLinearGradient(0, 0, 0, 256);
    q.addColorStop(0, rgb([150, 84, 196], 0)); q.addColorStop(0.4, rgb([112, 110, 200], 0.16)); q.addColorStop(0.72, rgb([70, 206, 162], 0.42)); q.addColorStop(0.93, rgb([146, 250, 188], 0.8)); q.addColorStop(1, rgb([146, 250, 188], 0));
    strip.g.fillStyle = q; strip.g.fillRect(0, 0, 1, 256);
    const curtains = [0.46, 0.62, 0.34].map((y, i) => ({ y, a: [0.75, 0.5, 0.35][i], f: wave(rand, [2.1, 4.7, 9]), h: wave(rand, [3, 7.3]), b: wave(rand, [2.6, 6.1, 21, 47]) }));
    moves.push((c, t) => {
      c.globalCompositeOperation = 'lighter'; const dx = Math.max(3, Math.ceil(W / 210));
      for (const k of curtains) for (let x = 0; x < W; x += dx) {
        const u = x / U, a = k.a * smooth(-0.35, 0.85, k.b(u + t * 0.025) + 0.25 * Math.sin(t * 0.11 + u)); if (a < 0.01) continue;
        const y = top * (k.y + 0.13 * k.f(u + t * 0.018)), h = top * (0.36 + 0.13 * k.h(u - t * 0.03));
        c.globalAlpha = a; c.drawImage(strip.c, 0, 0, 1, 256, x, y - h, dx, h);
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    });
  }
  if (has('clouds')) {
    if (sky.puffs) {               // fair-weather clouds: flat, round above and level below
      const wide = Math.max(W, U) * 1.7, far = [0.62, 0.4, 0.18].map((y, i) => { const s = sheet(wide, top, 0.6 * scale), z = U * [0.03, 0.055, 0.09][i], c = mix(skyAt(sky, y), sky.cloud, [0.55, 0.75, 0.92][i]);
        for (let n = 0, k = [9, 6, 4][i]; n < k; n++) { const x = wide * (n + 0.2 + 0.6 * r()) / k, y0 = top * (y + 0.06 * (r() - 0.5)), len = z * rand.range(2.2, 4.4); for (const o of [0, -wide, wide]) { s.g.save(); s.g.beginPath(); s.g.rect(-wide, 0, wide * 3, y0); s.g.clip(); s.g.fillStyle = rgb(c); s.g.beginPath(); for (let q = 0; q < 9; q++) { const u = q / 8 * 2 - 1, R = z * (0.45 + 0.75 * (1 - u * u)) * (0.8 + 0.4 * Math.abs(Math.sin(q * 2.4 + n * 1.7 + i))); s.g.moveTo(x + o + u * len + R, y0 - R * 0.35); s.g.arc(x + o + u * len, y0 - R * 0.35, R, 0, 7); } s.g.fill(); s.g.restore(); } }
        return { tile: s.c, o: r() * wide, v: [0.0025, 0.005, 0.009][i] }; });
      moves.push((c, t) => far.forEach(l => drift(c, l.tile, l.o + t * l.v * U, W, 0, wide, top)));
    } else {
    const night = sky.time === 'night', opt = { fx: 3, fy: 9, lo: 0.46, hi: 0.72, alpha: night ? 0.4 : 0.62 };
    const layers = [[1.7, 0.0045], [2.5, 0.009]].map(([w, v], i) => ({ tile: vapour(rand, sky.cloud, { ...opt, alpha: opt.alpha * (i ? 0.7 : 1), shape: y => smooth(0, 0.18, y) * smooth(1, 0.55, y) }), wide: Math.max(W, U) * w, v, o: r() * W }));
    moves.push((c, t) => layers.forEach((l, i) => drift(c, l.tile, l.o + t * l.v * U, W, i ? 0 : top * 0.12, l.wide, top * (i ? 0.72 : 0.85))));
    }
  }
  if (has('meteors') && !calm) {
    let next = rand.range(3, 8), m = null;
    moves.push((c, t) => {
      if (t > next && !m) { m = { t, x: W * (0.2 + 0.7 * r()), y: top * (0.04 + 0.3 * r()), s: r() < 0.5 ? 1 : -1, l: U * rand.range(0.12, 0.26) }; next = t + rand.range(7, 19); }
      if (!m) return; const k = (t - m.t) / 0.85; if (k > 1) { m = null; return; }
      const x = m.x + m.s * m.l * 1.6 * k, y = m.y + m.l * 0.7 * k, l = m.l * Math.sin(k * Math.PI) * 0.8, q = c.createLinearGradient(x, y, x - m.s * l, y - l * 0.44);
      q.addColorStop(0, rgb([240, 246, 255], 0.95 * Math.sin(k * Math.PI))); q.addColorStop(1, rgb([240, 246, 255], 0)); c.strokeStyle = q; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - m.s * l, y - l * 0.44); c.stroke();
    });
  }
  if (has('birds')) {              // a skein going over, now and then
    const pen = rgb(mix(sky.land, DARK, 0.3), 0.8), flock = Array.from({ length: rand.int(6, 11) }, (_, i) => { const k = Math.ceil(i / 2), s = i % 2 ? 1 : -0.7; return [-k * 0.021 + r() * 0.006, s * k * 0.011 + r() * 0.005, r() * 6.3]; });
    const every = rand.range(38, 55), first = rand.range(-14, 2), y0 = top * rand.range(0.22, 0.45), s = rand.chance(0.5) ? 1 : -1;
    moves.push((c, t) => {
      const u = ((t - first) % every) * 0.052 * U - U * 0.05; if (u < 0 || u > W + U * 0.3) return;
      c.strokeStyle = pen; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath();
      for (const [dx, dy, p] of flock) { const x = s > 0 ? u + dx * U : W - u - dx * U, y = y0 + dy * U - u * 0.05 + Math.sin(t * 0.7 + p) * 2, z = U * 0.0072, f = Math.sin(t * 6 + p) * z * 0.55; c.moveTo(x - z, y - f); c.quadraticCurveTo(x - z * 0.4, y - Math.abs(f) * 0.6, x, y); c.quadraticCurveTo(x + z * 0.4, y - Math.abs(f) * 0.6, x + z, y - f); }
      c.stroke();
    });
  }
  // the block's own grain and the rubbing of the paper, on the sky and the land alike
  const grain = has('grain') ? woodgrain(W, H, rand, scale) : null; if (grain) g.drawImage(grain, 0, 0, W, H);
  return { still: S.c, moves, grain };
}

function woodgrain(W, H, rand, scale) {
  const S = sheet(W, H, Math.min(1.5, scale)), g = S.g, r = rand.unit, a = wave(rand, [0.0021, 0.0052]), b = wave(rand, [0.006, 0.017]), dx = Math.max(16, W / 60);
  g.lineWidth = 1;
  for (let y = -30; y < H + 30; y += 2.5 + r() * 9) { g.strokeStyle = rgb(r() < 0.5 ? [255, 250, 236] : [10, 10, 20], 0.012 + 0.045 * r() * r()); g.beginPath(); for (let x = 0; x <= W + dx; x += dx) g.lineTo(x, y + 26 * a(x + y * 0.6) + 5 * b(x - y * 2)); g.stroke(); }
  const rub = vapour(rand, [255, 250, 236], { w: 420, h: 280, fx: 7, fy: 9, lo: 0.4, hi: 0.75, alpha: 0.07 }); g.drawImage(rub, 0, 0, W, H);
  return S.c;
}
