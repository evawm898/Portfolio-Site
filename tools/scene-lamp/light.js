// The street lamp's light, as a MOCKUP: static, and wired into nothing.
//
// Flat elevation. No object here is drawn with a camera: the post, the slabs and
// the bricks are straight-on, and the ground is a plain band. The only thing that
// says "depth" is how light falls.
//
// ONE FIELD LIGHTS EVERYTHING. `airLight` and `groundLight` are the only places that
// know where the lamp reaches. Marks (rain, snow, joints, moths) are drawn plain on a layer of
// their own and then multiplied by it, so a drop outside the light is invisible by
// construction and not by a rule somebody keeps.
//
// Lengths are fractions of the frame's height. A lamp says where its own lights are
// (`lights`), so a post with two lanterns is two entries.

export const INK = [226, 232, 238];       // the section's ink (scene.css)
export const GROUND = [8, 9, 11];         // the section's ground
export const LAMPLIGHT = [255, 190, 104]; // the ONE accent; pass INK for monochrome

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`;
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// haze: how much of the light the air itself shows. fade: how fast it dies.
// reach: past this nothing is lit at all.
export const AIR = {
  clear:    { haze: 0.016, fade: 3.6, reach: 0.95 },
  overcast: { haze: 0.026, fade: 3.0, reach: 0.90 },
  rain:     { haze: 0.044, fade: 2.6, reach: 0.82 },
  snow:     { haze: 0.066, fade: 2.3, reach: 0.78 },
};

// The lantern's solid roof and floor. Angle from straight down: a soft dark wedge
// at the post, open to the sides, dimmer above the roof.
function lantern(dx, dy, floor) {
  const a = Math.abs(Math.atan2(dx, dy)) * 180 / Math.PI;
  return floor + (1 - floor) * smooth(7, 30, a) * (1 - 0.72 * smooth(112, 150, a));
}

// what a mark hanging in the air receives
export function airLight(lamp, air, x, y) {
  let e = 0;
  for (const L of lamp.lights) {
    const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy);
    e += lantern(dx, dy, 0.3) * (1 - smooth(air.reach * 0.35, air.reach, d)) / (1 + (d / 0.2) ** 2);
  }
  return e;
}
// what the air itself gives back
export function hazeLight(lamp, air, x, y) {
  let e = 0;
  for (const L of lamp.lights) {
    const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy);
    e += lantern(dx, dy, 0.55) * air.haze / (d + 0.035) * Math.exp(-air.fade * d);
  }
  return e;
}
// What the ground receives. The band's height stands for distance across it, at one
// fixed ratio everywhere. Shade: a disc at the foot from the lantern's floor, and
// the four frame bars as soft spokes.
export function groundLight(lamp, x, y, soft = 0) {
  let e = 0;
  for (const L of lamp.lights) {
    const h = lamp.foot - L.y, dx = x - L.x, dz = (y - lamp.foot) / 0.34, r = Math.hypot(dx, dz);
    let k = (1 + (r / (h * (0.62 + 0.35 * soft))) ** 2) ** -1.5;
    k *= 1 - (1 - soft) * 0.62 * (1 - smooth(0.05, 0.17, r));
    const az = Math.atan2(dz, dx);
    for (const b of lamp.bars) {
      let q = Math.abs(((az - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      k *= 1 - (1 - soft) * 0.5 * Math.exp(-((q / 0.1) ** 2)) * smooth(0.06, 0.2, r);
    }
    e += k;
  }
  return e;
}

// Paint a scalar field as light: warm, going pale only where it is strong. Dithered,
// because a slow gradient on near-black shows its steps.
function field(W, H, s, accent, f, strength) {
  const q = 2, w = Math.ceil(W * s / q), h = Math.ceil(H * s / q);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), r = rng(9);
  for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p += 4) {
    const v = 1 - Math.exp(-strength * f((i + 0.5) / w * W / H, (j + 0.5) / h));
    const col = mix(accent, [255, 250, 240].map((t, n) => accent === INK ? INK[n] : t), clamp(v * 1.5 - 0.75) * 0.7);
    im.data[p] = col[0]; im.data[p + 1] = col[1]; im.data[p + 2] = col[2];
    im.data[p + 3] = clamp(v * 255 + r() - 0.5, 0, 255);
  }
  g.putImageData(im, 0, 0);
  return c;
}

function layer(W, H, s) { const c = new OffscreenCanvas(W * s, H * s), g = c.getContext('2d'); g.scale(s, s); return { c, g }; }

export function drawWorld(ctx, W, H, s, world) {
  const { time, weather, ground, accent = LAMPLIGHT, seed = 5 } = world;
  const lit = time !== 'day', air = AIR[weather], r = rng(seed);
  const lamp = world.lamp, foot = lamp.foot * H, top = lamp.ground * H;
  const put = (c, mode = 'source-over', a = 1) => { ctx.globalCompositeOperation = mode; ctx.globalAlpha = a; ctx.drawImage(c, 0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; };

  // SKY AND BAND, before any lamp. Day swaps the two tones: pale air, dark marks.
  const pen = time === 'day' ? GROUND : INK;
  const sky = ctx.createLinearGradient(0, 0, 0, top);
  const tone = { night: [0.0, 0.025], dusk: [0.09, 0.30], day: [0.80, 0.70] }[time];
  const cloud = weather === 'overcast' && time === 'night' ? 0.035 : 0;
  sky.addColorStop(0, rgb(mix(GROUND, INK, tone[0] + cloud))); sky.addColorStop(1, rgb(mix(GROUND, INK, tone[1] + cloud)));
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const bandTone = { night: 0.012, dusk: 0.075, day: 0.58 }[time] + (ground === 'snow' ? 0.07 : 0);
  ctx.fillStyle = rgb(mix(GROUND, INK, bandTone));

  const edge = [];
  for (let x = 0; x <= W; x += 6) edge.push([x, top - (ground === 'snow' ? H * (0.012 + 0.008 * Math.sin(x / H * 4.1 + 1) + 0.005 * Math.sin(x / H * 9.7)) : 0)]);
  const band = (g) => { g.beginPath(); g.moveTo(0, H); for (const p of edge) g.lineTo(...p); g.lineTo(W, H); g.closePath(); };
  band(ctx); ctx.fill();

  // GROUND MARKS, on their own layer
  const G = layer(W, H, s), g = G.g;
  g.save(); band(g); g.clip(); g.strokeStyle = '#fff'; g.lineCap = 'round';
  const wob = (x0, y0, x1, y1, w) => { g.lineWidth = w; g.beginPath(); const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 26)); for (let i = 0; i <= n; i++) { const k = i / n; g.lineTo(x0 + (x1 - x0) * k + (r() - 0.5) * 1.1, y0 + (y1 - y0) * k + (r() - 0.5) * 1.1); } g.stroke(); };
  if (ground === 'brick') {
    const bh = H * 0.0235, bw = H * 0.092;
    for (let j = 0, y = top; y < H; j++, y += bh) {
      for (let x = -((j % 2) * bw / 2) - bw; x < W; x += bw) {
        g.globalAlpha = 0.16 + r() * 0.2; g.fillStyle = '#fff'; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        g.globalAlpha = 0.8; wob(x + 2, y + 2, x + bw - 3, y + 2, 1);
      }
    }
  } else if (ground !== 'snow') {
    const rows = [0, 0.06, 0.128, 0.2].map(v => top + v * H);
    g.globalAlpha = 0.75;
    rows.forEach((y, j) => { if (j) wob(0, y, W, y, 1.2); for (let x = (j % 2 ? 0.1 : 0.27) * H; x < W; x += 0.34 * H) wob(x, y, x, rows[j + 1] ?? H, 1.2); });
    for (let i = 0; i < 1500; i++) { g.globalAlpha = 0.1 + r() * 0.4; g.fillStyle = '#fff'; g.fillRect(r() * W, top + r() * (H - top), 1 + r() * 1.3, 1); }
  } else {
    for (let i = 0; i < 900; i++) { g.globalAlpha = 0.15 + r() ** 6; g.fillStyle = '#fff'; const z = 0.7 + r() * 0.9; g.fillRect(r() * W, top + r() * (H - top), z, z); }
  }
  g.restore(); g.globalAlpha = 1;
  // the joints as the sky alone shows them
  { const A = layer(W, H, s); A.g.drawImage(G.c, 0, 0, W, H); A.g.globalCompositeOperation = 'source-in'; A.g.fillStyle = rgb(pen); A.g.fillRect(0, 0, W, H); put(A.c, 'source-over', { night: 0.05, dusk: 0.16, day: 0.5 }[time]); }
  ctx.strokeStyle = rgb(pen, { night: 0.12, dusk: 0.3, day: 0.7 }[time]); ctx.lineWidth = 1.4; ctx.beginPath(); edge.forEach(p => ctx.lineTo(...p)); ctx.stroke();

  if (lit) {
    // THE POOL. Dry ground scatters it; wet ground keeps little and mirrors the
    // rest; snow gives it all back, wide and without edges.
    const wet = ground === 'wet' || weather === 'rain', snow = ground === 'snow';
    const pool = field(W, H, s, snow && accent !== INK ? mix(accent, INK, 0.32) : accent, (x, y) => groundLight(lamp, x, y, snow ? 0.8 : 0), 1);
    const P = layer(W, H, s); band(P.g); P.g.fill(); P.g.globalCompositeOperation = 'source-in'; P.g.imageSmoothingQuality = 'high'; P.g.drawImage(pool, 0, 0, W, H);
    put(P.c, 'lighter', snow ? 0.72 : wet ? 0.17 : 0.34);
    const M = layer(W, H, s); M.g.drawImage(G.c, 0, 0, W, H); M.g.globalCompositeOperation = 'source-in'; M.g.drawImage(pool, 0, 0, W, H);
    put(M.c, 'lighter', wet ? 0.55 : 0.85);

    if (wet) {   // THE SMEAR: the lamp upside down in water, broken by the joints
      const S = layer(W, H, s), q = S.g; q.save(); band(q); q.clip(); q.lineCap = 'round'; q.strokeStyle = '#fff';
      for (const L of lamp.lights) {
        const p1 = r() * 6, p2 = r() * 6;
        for (let y = top + 3; y < H; y += 1.7) {
          const k = (y - top) / (H - top), u = y / H;
          const swell = 0.5 + 0.5 * Math.sin(u * 95 + p1) * Math.sin(u * 37 + p2), wide = H * (0.006 + 0.03 * k ** 0.8) * (0.3 + 1.1 * swell);
          const cx = L.x * H + H * 0.012 * k * (Math.sin(u * 61 + p2) + 0.7 * Math.sin(u * 143 + p1));
          const n = r() < 0.3 - 0.25 * swell ? 0 : 1 + (r() < 0.4) + (r() < 0.25);
          for (let i = 0; i < n; i++) { const off = (r() + r() + r() - 1.5) * wide * (i ? 2 : 0.7), len = wide * (0.12 + r() ** 1.6 * (i ? 0.45 : 0.9)); q.globalAlpha = (0.15 + 0.75 * r()) * (1 - 0.5 * k); q.lineWidth = 0.7 + r() * 1.5; const lean = (r() - 0.5) * 2.2; q.beginPath(); q.moveTo(cx + off - len, y); q.quadraticCurveTo(cx + off, y + lean, cx + off + len, y + lean * 0.4); q.stroke(); }
          for (let i = 0; i < 2; i++) { const off = (r() - 0.5) * H * 0.8; q.globalAlpha = 0.5 * r() ** 2 * Math.exp(-Math.abs(off) / (H * 0.15)); q.lineWidth = 0.9; q.beginPath(); q.moveTo(L.x * H + off, y); q.lineTo(L.x * H + off + 3 + r() * 11, y); q.stroke(); }
        }
      }
      q.restore(); q.globalAlpha = 1; q.globalCompositeOperation = 'source-in'; q.fillStyle = rgb(mix(accent, accent === INK ? INK : [255, 246, 226], 0.35)); q.fillRect(0, 0, W, H);
      ctx.filter = `blur(${5 * s}px)`; put(S.c, 'lighter', 0.55); ctx.filter = 'none'; put(S.c, 'lighter', 0.8);
    }
    // THE AIR
    put(field(W, H, s, accent, (x, y) => hazeLight(lamp, air, x, y), time === 'dusk' ? 1.1 : 1.5), 'lighter', 1);
    if (weather === 'rain') for (const L of lamp.lights) { // the glow splits, barely, at its edge
      const R = 0.265 * H, h = ctx.createRadialGradient(L.x * H, L.y * H, R * 0.55, L.x * H, L.y * H, R * 1.5);
      h.addColorStop(0, rgb(accent, 0)); h.addColorStop(0.4, rgb(accent, 0.022)); h.addColorStop(0.62, rgb(INK, 0.02)); h.addColorStop(1, rgb(INK, 0));
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = h; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    }
  }

  drawStandIn(ctx, H, lamp, { time, lit, accent, pen });

  // WHAT FALLS, and what flies. Drawn everywhere, seen only where it is lit.
  const F = layer(W, H, s), f = F.g; f.strokeStyle = f.fillStyle = '#fff'; f.lineCap = 'round';
  if (weather === 'rain') for (let i = 0; i < 1500; i++) {
    const near = r() ** 3, x = r() * (W + 80) - 40, y = r() * lamp.foot * H * 1.08, len = H * (0.018 + 0.05 * near) * (0.7 + 0.6 * r());
    f.globalAlpha = 0.22 + 0.6 * near; f.lineWidth = 0.7 + 1.0 * near; f.beginPath(); f.moveTo(x, y); f.lineTo(x - len * 0.13, y + len); f.stroke();
  }
  if (weather === 'snow') for (let i = 0; i < 1500; i++) {
    const near = r() ** 4, x = r() * W, y = r() * H, z = H * (0.0011 + 0.0042 * near) * (0.8 + 0.4 * r());
    f.globalAlpha = near > 0.45 ? 0.5 : 0.35 + 0.65 * r(); f.beginPath(); f.arc(x, y, z, 0, 7); f.fill();
  }
  if (lit) {
    f.globalAlpha = 1; f.globalCompositeOperation = 'source-in'; f.drawImage(field(W, H, s, accent, (x, y) => airLight(lamp, air, x, y), 2.6), 0, 0, W, H);
    put(F.c, 'lighter', 1);
    if (weather === 'rain') {   // where it lands
      const T = layer(W, H, s), t = T.g; t.strokeStyle = '#fff'; t.lineWidth = 1;
      for (let i = 0; i < 150; i++) { const x = r() * W, y = top + 6 + r() * (H - top), w = 2 + r() * 6; if (y < foot + 4 && lamp.lights.some(L => Math.abs(x - L.x * H) < H * 0.03)) continue; t.globalAlpha = 0.25 + 0.6 * r(); t.beginPath(); t.ellipse(x, y, w, w * 0.3, 0, 0, 7); t.stroke(); if (r() < 0.3) { t.beginPath(); t.moveTo(x, y); t.lineTo(x, y - 2 - r() * 5); t.stroke(); } }
      t.globalAlpha = 1; t.globalCompositeOperation = 'source-in'; t.drawImage(field(W, H, s, accent, (x, y) => groundLight(lamp, x, y), 1.2), 0, 0, W, H); put(T.c, 'lighter', 0.8);
    }
    drawMoths(ctx, W, H, s, lamp, air, accent, world.moths || 0, r);
  }
}

// NOT A DESIGN. A bar and a box where the lamp drawing will go.
function drawStandIn(ctx, H, lamp, { time, lit, accent, pen }) {
  const foot = lamp.foot * H, body = time === 'day' ? mix(GROUND, INK, 0.1) : mix(GROUND, INK, 0.02);
  for (const L of lamp.lights) {
    const x = L.x * H, y = L.y * H, u = H * 0.045, b = y + u * 1.05;
    const box = () => { ctx.beginPath(); ctx.rect(x - u * 0.72, y - u, u * 1.44, u * 2); };
    if (lit) {
      ctx.globalCompositeOperation = 'lighter';
      const bl = ctx.createRadialGradient(x, y, 0, x, y, H * 0.17); // bloom on the glass
      bl.addColorStop(0, rgb(accent, 0.85)); bl.addColorStop(0.22, rgb(accent, 0.34)); bl.addColorStop(0.55, rgb(accent, 0.08)); bl.addColorStop(1, rgb(accent, 0));
      ctx.fillStyle = bl; ctx.fillRect(x - H * 0.2, y - H * 0.2, H * 0.4, H * 0.4); ctx.globalCompositeOperation = 'source-over';
      const gl = ctx.createRadialGradient(x, y + u * 0.1, 0, x, y, u * 1.3), hot = accent === INK ? [255, 255, 255] : [255, 249, 230];
      gl.addColorStop(0, rgb(hot)); gl.addColorStop(0.45, rgb(mix(hot, accent, 0.35))); gl.addColorStop(1, rgb(mix(accent, GROUND, 0.12)));
      box(); ctx.fillStyle = gl; ctx.fill();
    } else { box(); ctx.fillStyle = rgb(INK, 0.35); ctx.fill(); }
    ctx.strokeStyle = rgb(body); ctx.lineWidth = H * 0.006; box(); ctx.stroke();
    ctx.lineWidth = H * 0.0035; ctx.beginPath(); ctx.moveTo(x, y - u); ctx.lineTo(x, y + u); ctx.stroke();
    ctx.fillStyle = rgb(body); ctx.fillRect(x - u * 0.95, y - u * 1.22, u * 1.9, u * 0.24); ctx.fillRect(x - u * 0.8, b - u * 0.05, u * 1.6, u * 0.2);
    ctx.fillRect(x - H * 0.0075, b, H * 0.015, foot - b); ctx.fillRect(x - H * 0.019, foot - H * 0.05, H * 0.038, H * 0.054);
    // the light catching the post's two edges, dying on the way down
    for (const e of [-1, 1]) {
      const gr = ctx.createLinearGradient(0, b, 0, foot);
      gr.addColorStop(0, lit ? rgb(accent, 0.55) : rgb(pen, 0.8)); gr.addColorStop(1, lit ? rgb(accent, time === 'dusk' ? 0.22 : 0.16) : rgb(pen, 0.8));
      ctx.strokeStyle = gr; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + e * H * 0.0078, b + u * 0.15); ctx.lineTo(x + e * H * 0.0078, foot - H * 0.05); ctx.lineTo(x + e * H * 0.019, foot - H * 0.05); ctx.lineTo(x + e * H * 0.019, foot + H * 0.004); ctx.stroke();
    }
  }
}

// flat silhouettes: two wings and a body, lit like any other mark
function drawMoths(ctx, W, H, s, lamp, air, accent, n, r) {
  for (let i = 0; i < n; i++) {
    const L = lamp.lights[i % lamp.lights.length], a = r() * Math.PI * 2, d = H * (0.075 + 0.15 * r() ** 1.4);
    const x = L.x * H + Math.cos(a) * d * 1.1, y = L.y * H + Math.sin(a) * d * 0.8, z = H * (0.0075 + 0.0045 * r()), open = 0.35 + 0.65 * r();
    const e = 1 - Math.exp(-2.6 * airLight(lamp, air, x / H, y / H));
    ctx.save(); ctx.translate(x, y); ctx.rotate((r() - 0.5) * 2.6); ctx.fillStyle = rgb(mix(accent, INK, 0.45), 0.35 + 0.65 * e);
    for (const m of [-1, 1]) {
      const X = m * z * (0.55 + 0.75 * open);
      ctx.beginPath(); ctx.moveTo(0, -z * 0.55); ctx.quadraticCurveTo(X * 0.6, -z * 0.95, X * 1.35, -z * 0.85); ctx.quadraticCurveTo(X * 1.2, -z * 0.1, X * 0.75, z * 0.12); ctx.lineTo(0, z * 0.1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -z * 0.1); ctx.lineTo(X * 0.78, z * 0.1); ctx.quadraticCurveTo(X * 0.75, z * 0.85, X * 0.3, z * 0.8); ctx.lineTo(0, z * 0.35); ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(0, z * 0.05, z * 0.15, z * 0.75, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
}
