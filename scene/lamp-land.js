// scene/lamp-land.js — SCENE 5: the shapes every place is built from. DOM-free.

import { mix, rgb, wave } from './lamp-kit.js';
import { skyAt } from './lamp-sky.js';

export const hill = (g, W, H, f) => { g.beginPath(); g.moveTo(-4, H); for (let x = -4; x <= W + 8; x += 4) g.lineTo(x, f(x)); g.lineTo(W + 8, H); g.closePath(); g.fill(); };
// ink wash: a silhouette dark at its crest and pale at its foot
export const wash = (P, y0, y1, k, foot) => { const q = P.g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, rgb(P.far(k))); q.addColorStop(1, rgb(P.far(k * foot))); P.g.fillStyle = q; };

export function water(P, y0) {       // a strip of still water from y0 to the pavement, holding the sky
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

export function ridgeLine(P, h, k) { const f = wave(P.rand, [1.2, 2.9, 6]); P.g.fillStyle = rgb(P.far(k)); hill(P.g, P.W, P.top + 4, x => P.top - P.U * (h + h * 0.6 * f(x / P.U))); }
// THE PRINTMAKER'S MIST: a stack of long flat bars with round ends, one colour
export function bars(g, x, y, long, high, shape) {
  g.beginPath(); shape.forEach(([o, l], i) => g.roundRect(x + o * long, y + i * high, l * long, high + 0.6, high / 2)); g.fill();
}
export const barShape = (rand, n) => Array.from({ length: n }, (_, i) => { const u = Math.abs((i + 0.5) / n * 2 - 1); return [rand.range(0, 0.22) + 0.16 * u, rand.range(0.5, 0.78) - 0.2 * u]; });
