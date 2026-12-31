// scene/lamp-kit.js — SCENE 5's shared tokens and small drawing tools. DOM-free.

export const INK = [226, 232, 238];        // scene.css --scene-ink
export const GROUND = [8, 9, 11];          // scene.css --scene-ground
export const LAMPLIGHT = [255, 190, 104];  // the one accent: every lit thing takes it

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`;

export function sheet(W, H, s = 1) {
  const c = new OffscreenCanvas(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s))), g = c.getContext('2d');
  g.scale(s, s);
  return { c, g };
}

// a slow line: a few sines with random phases, about -1 to 1
export function wave(rand, freqs) {
  const w = freqs.map((f, i) => [f * rand.range(0.8, 1.2), rand.unit() * 6.283, 1 / (i + 1)]), n = w.reduce((s, k) => s + k[2], 0);
  return (x) => w.reduce((s, [f, p, a]) => s + a * Math.sin(x * f + p), 0) / n;
}
// a broken line, 0 to 1 over 2^depth steps: rock, not hills
export function crag(rand, depth, rough = 0.55) {
  const n = 1 << depth, v = new Float64Array(n + 1); v[0] = rand.unit(); v[n] = rand.unit();
  for (let s = n, k = 0.6; s > 1; s >>= 1, k *= rough) for (let i = s / 2; i < n; i += s) v[i] = (v[i - s / 2] + v[i + s / 2]) / 2 + (rand.unit() - 0.5) * k;
  const lo = Math.min(...v), hi = Math.max(...v);
  return (u) => { const p = clamp(u) * n, i = Math.min(n - 1, Math.floor(p)); return (v[i] + (v[i + 1] - v[i]) * (p - i) - lo) / (hi - lo); };
}

// Cloud or fog as one tile that repeats sideways, so it can drift for ever.
// `fx`, `fy` are how many lumps fit in it; `lo`, `hi` are where it thins and thickens.
export function vapour(rand, colour, { w = 640, h = 240, fx = 3, fy = 3, lo = 0.45, hi = 0.75, alpha = 1, shape = () => 1 }) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), sum = new Float32Array(w * h);
  for (let o = 0, a = 0.5, nx = fx, ny = fy; o < 5; o++, a *= 0.52, nx *= 2, ny *= 2) {
    const v = Float32Array.from({ length: nx * (ny + 2) }, () => rand.unit());
    for (let y = 0; y < h; y++) {
      const q = y / h * ny, j = Math.floor(q), v1 = q - j, ty = v1 * v1 * (3 - 2 * v1);
      for (let x = 0; x < w; x++) {
        const p = x / w * nx, i = Math.floor(p), u = p - i, tx = u * u * (3 - 2 * u), i1 = (i + 1) % nx;
        const A = v[j * nx + i], B = v[j * nx + i1], C = v[(j + 1) * nx + i], D = v[(j + 1) * nx + i1];
        sum[y * w + x] += a * (A + (B - A) * tx + (C - A + (A - B - C + D) * tx) * ty);
      }
    }
  }
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
    im.data[p] = colour[0]; im.data[p + 1] = colour[1]; im.data[p + 2] = colour[2];
    im.data[p + 3] = 255 * alpha * smooth(lo, hi, sum[y * w + x]) * shape(y / h) + rand.unit() * 0.9;
  }
  g.putImageData(im, 0, 0);
  return c;
}
// lay a tile across the frame at a drift, twice so there is no seam
export function drift(ctx, tile, shift, W, y, wide, high) {
  const o = ((shift % wide) + wide) % wide;
  for (let x = o - wide; x < W; x += wide) ctx.drawImage(tile, x, y, wide, high);
}
