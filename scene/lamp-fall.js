// scene/lamp-fall.js — SCENE 5's rain, snow, petals and leaves. DOM-free; pixels.
//
// IT FALLS EVERYWHERE AND IS SEEN ONLY WHERE THERE IS LIGHT. Nothing here decides
// what is visible: every mark is stepped, and the drawing gives it what `airLight`
// says it receives plus the sky's own light, which on a black night is none.
//
// ONE KIND IS ONE RECORD:
//   per    one mark for this many square pixels    fall   speed, units a second, far to near
//   len    a drop's length, or a flake's radius    wide   stroke width, far to near
//   slant  sideways drift for each unit down       gust   how much that comes and goes
//   seen   how brightly it takes the light         hit    what it does when it lands
//   lie    how far each drop's slant differs       veil   it comes in sheets
//   sway   sideways wander                         dash   drawn as this many strokes in a line
//   dark   drawn in ink, not in light              on     needs a sky with this mark

export const KINDS = {
  rain: {
    steady:   { name: 'steady rain', per: 600, fall: [1.25, 2.0], len: [0.018, 0.068], wide: [0.75, 1.6], slant: 0.13, gust: 0.02, seen: 0.95, hit: { odds: 0.35, size: [2, 8], jump: 0.35 }, share: 0.9 },
    drizzle:  { name: 'fine drizzle', per: 330, fall: [0.42, 0.62], len: [0.006, 0.017], wide: [0.6, 0.95], slant: 0.06, gust: 0.1, seen: 0.85, hit: { odds: 0.1, size: [1, 3], jump: 0 } },
    downpour: { name: 'a downpour', per: 360, fall: [2.0, 2.9], len: [0.05, 0.14], wide: [0.8, 2.0], slant: 0.09, gust: 0.03, seen: 0.95, hit: { odds: 0.55, size: [3, 10], jump: 0.85, high: 2.2 } },
    wind:     { name: 'wind-driven rain', per: 420, fall: [1.5, 2.2], len: [0.03, 0.085], wide: [0.7, 1.5], slant: 0.62, gust: 0.3, seen: 0.95, hit: { odds: 0.3, size: [2, 7], jump: 0.5 } },
    fat:      { name: 'slow heavy drops', per: 3600, fall: [0.9, 1.2], len: [0.012, 0.026], wide: [1.6, 3.2], slant: 0.02, gust: 0.01, seen: 1.35, hit: { odds: 1, size: [9, 30], jump: 0.9, high: 1.7, last: 1.15 } },
    veils:    { name: 'rain in curtains', per: 330, fall: [1.4, 2.0], len: [0.03, 0.075], wide: [0.7, 1.3], slant: 0.24, gust: 0.05, seen: 1.1, veil: true, hit: { odds: 0.25, size: [2, 7], jump: 0.3 } },
    lines:    { name: 'woodblock rain', per: 2300, fall: [1.7, 2.3], len: [0.2, 0.42], wide: [0.55, 0.95], slant: 0.2, gust: 0, lie: 0.05, seen: 0.75, hit: { odds: 0.5, size: [3, 9], jump: 0 }, share: 1.4 },
    // the printmakers' rains: long hairlines, cut straight
    threads:  { name: 'rain like silk threads', per: 1500, fall: [2.2, 2.8], len: [0.45, 0.95], wide: [0.45, 0.75], slant: 0.035, gust: 0, lie: 0.006, seen: 0.62, on: 'block', hit: { odds: 0.35, size: [2, 6], jump: 0 }, share: 1.4 },
    crossed:  { name: 'crossed rain', per: 1650, fall: [1.8, 2.4], len: [0.24, 0.5], wide: [0.5, 0.95], slant: 0.13, gust: 0, lie: 0.2, seen: 0.7, on: 'block', hit: { odds: 0.5, size: [3, 8], jump: 0 }, share: 1.4 },
    squall:   { name: 'an evening squall', per: 950, fall: [2.2, 3.0], len: [0.13, 0.32], wide: [0.55, 1.15], slant: 0.72, gust: 0, lie: 0.03, seen: 0.85, veil: true, on: 'block', hit: { odds: 0.3, size: [2, 7], jump: 0.2 }, share: 1.4 },
    broken:   { name: 'rain in broken lines', per: 2000, fall: [1.5, 2.1], len: [0.18, 0.4], wide: [0.7, 1.3], slant: 0.3, gust: 0, lie: 0.02, dash: 4, seen: 0.85, on: 'block', hit: { odds: 0.5, size: [3, 9], jump: 0 }, share: 1.4 },
    inked:    { name: 'rain in ink', per: 1900, fall: [1.7, 2.3], len: [0.16, 0.42], wide: [0.65, 1.5], slant: 0.24, gust: 0, lie: 0.035, dark: true, seen: 1.1, on: 'pale', hit: { odds: 0.5, size: [3, 9], jump: 0 }, share: 1.4 },
    sun:      { name: 'a sun shower', per: 1500, fall: [0.95, 1.4], len: [0.016, 0.05], wide: [0.9, 1.7], slant: 0.16, gust: 0.04, seen: 1.1, bright: true, on: 'sunlit', hit: { odds: 0.6, size: [3, 10], jump: 0.6 } },
  },
  snow: {
    still:    { name: 'still snow', per: 750, fall: [0.045, 0.12], len: [0.0011, 0.0053], sway: 0.035, slant: 0, gust: 0, seen: 1 },
    flakes:   { name: 'big soft flakes', per: 2100, fall: [0.05, 0.1], len: [0.002, 0.0115], sway: 0.075, slant: 0, gust: 0, seen: 0.85, soft: true },
    blown:    { name: 'blowing snow', per: 420, fall: [0.14, 0.3], len: [0.0009, 0.0036], sway: 0.03, slant: 1.7, gust: 0.9, seen: 0.9 },
    dust:     { name: 'ice glitter', per: 1500, fall: [0.012, 0.035], len: [0.0007, 0.0018], sway: 0.03, slant: 0.1, gust: 0.2, seen: 0.75, glint: true },
    dots:     { name: 'woodblock snow', per: 2000, fall: [0.055, 0.085], len: [0.0026, 0.0062], sway: 0.028, slant: 0.05, gust: 0.1, seen: 1.15, flat: true, on: 'block' },
  },
  petals: { petals: { name: 'falling blossom', per: 10500, fall: [0.05, 0.1], len: [0.0045, 0.0095], sway: 0.11, slant: 0.5, gust: 0.5, seen: 1.1, turn: 1.5 } },
  leaves: { leaves: { name: 'falling leaves', per: 15000, fall: [0.07, 0.14], len: [0.007, 0.0145], sway: 0.16, slant: 0.55, gust: 0.6, seen: 1.1, turn: 2.2 } },
};
const MAX = 3400;
// how far past the frame's sides a mark has to go to be wholly out of it
const beyond = (U, h) => 40 + U * Math.max(0.1, h.wide ? 1.3 * h.len[1] * (h.slant + h.gust + (h.lie || 0)) : 0);
const lerp = (p, k) => p[0] + (p[1] - p[0]) * k;

export function createFall(rand) {
  const F = {
    kind: null, how: null, drops: [], hits: [], W: 0, H: 0, t: 0, slant: 0, landed: 0,
    set(weather, how, at) {
      F.kind = KINDS[weather] ? weather : null; F.name = F.kind && how; F.how = F.kind ? KINDS[weather][how] : null; F.hits.length = 0; F.drops.length = 0;
      F.slant = F.how ? F.how.slant * (F.way = rand.chance(0.5) ? 1 : -1) : 0;
      F.resize(at);
    },
    resize(at) {
      F.at = at; F.W = at.W; F.H = at.H;
      const n = F.how ? Math.min(MAX, Math.round(at.W * at.H / F.how.per)) : 0;
      while (F.drops.length > n) F.drops.pop();
      while (F.drops.length < n) { const d = {}; deal(d); d.y = rand.unit() * d.end; F.drops.push(d); }
    },
    advance(dt) {
      F.t += dt; if (!F.how) return;
      const h = F.how, U = F.at.U, rain = F.kind === 'rain', edge = beyond(U, h);
      F.slant = F.way * (h.slant + h.gust * (0.6 * Math.sin(F.t * 0.47) + 0.4 * Math.sin(F.t * 1.13 + 1)));
      for (const d of F.drops) {
        d.y += d.v * dt; d.x -= d.v * dt * (F.slant + d.lie);
        if (!rain) { d.x += (Math.sin(F.t * d.w + d.p) * 0.5 + 0.22 * Math.sin(F.t * 0.13)) * d.sway * dt; if (h.turn) { d.a += d.spin * dt * (0.6 + 0.4 * Math.sin(F.t * d.w * 1.7 + d.p)); d.y += Math.sin(F.t * d.w * 2 + d.p) * d.sway * 0.25 * dt; } }
        if (d.y > d.end) {
          if (h.hit && rand.chance(h.hit.odds)) { F.hits.push({ x: d.x, y: d.end, age: 0, last: h.hit.last || HIT_S, size: lerp(h.hit.size, rand.unit()), jump: rand.chance(h.hit.jump) ? (2 + rand.unit() * 5) * (h.hit.high || 1) : 0 }); F.landed++; }
          deal(d); d.y = -U * 0.07 * rand.unit() - d.len;
        }
        if (d.x < -edge) d.x += F.W + 2 * edge; else if (d.x > F.W + edge) d.x -= F.W + 2 * edge;
      }
      for (const k of F.hits) k.age += dt;
      F.hits = F.hits.filter(k => k.age < k.last);
    },
    // how much of a sheet of rain is over this spot, 0 to 1
    veil(x) { if (!F.how.veil) return 1; const u = x / F.at.U; const s = 0.5 + 0.5 * Math.sin(u * 3.1 + F.way * F.t * 0.55) * Math.sin(u * 1.3 + F.way * F.t * 0.31 + 2); return 0.06 + 0.94 * s * s * (3 - 2 * s); },
  };
  // every fall gets a new drop: size stands for nearness, and near ones fall faster
  function deal(d) {
    const { U, top, foot, H } = F.at, h = F.how, rain = F.kind === 'rain', near = rand.unit() ** (rain ? 3 : h.turn ? 1.5 : 4), e = beyond(U, h);
    d.near = near; d.x = rand.unit() * (F.W + 2 * e) - e;
    d.end = near > 0.5 ? foot + rand.unit() * (H - foot) : top + rand.unit() * (H - top);
    d.v = U * lerp(h.fall, near) * rand.range(0.88, 1.1); d.lie = h.lie ? rand.pick([-1, 1]) * h.lie : 0;
    if (rain) { d.len = U * lerp(h.len, near) * rand.range(0.7, 1.3); d.w = lerp(h.wide, near); d.a = 0.24 + 0.62 * near; }
    else {
      d.len = 0; d.r = U * lerp(h.len, near) * rand.range(0.8, 1.2); d.w = rand.range(0.4, 1.1); d.p = rand.unit() * 6.283; d.sway = U * h.sway * (0.6 + 0.8 * near);
      d.a = h.turn ? rand.unit() * 6.283 : near > 0.45 ? 0.5 : rand.range(0.35, 1); if (h.turn) { d.spin = rand.range(0.4, 1) * h.turn * (rand.chance(0.5) ? 1 : -1); d.hue = rand.unit(); }
    }
  }
  return F;
}
export const HIT_S = 0.34;
