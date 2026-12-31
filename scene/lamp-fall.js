// scene/lamp-fall.js — SCENE 5's rain and snow. DOM-free; positions are in pixels.
//
// IT FALLS EVERYWHERE AND IS SEEN ONLY WHERE THERE IS LIGHT. Nothing here decides
// what is visible: every drop is stepped, and the drawing gives it what `airLight`
// says it receives plus the sky's own light, which at night is none.

const RATE = { rain: 1 / 600, snow: 1 / 750 };   // marks per square pixel
const MAX = 2600;

export function createFall(rand) {
  const F = {
    kind: null, drops: [], hits: [], W: 0, H: 0, t: 0, landed: 0,
    set(kind, at) {
      F.kind = kind === 'rain' || kind === 'snow' ? kind : null; F.hits.length = 0; F.drops.length = 0;
      F.resize(at);
    },
    resize(at) {
      F.at = at; F.W = at.W; F.H = at.H;
      const n = F.kind ? Math.min(MAX, Math.round(at.W * at.H * RATE[F.kind])) : 0;
      while (F.drops.length > n) F.drops.pop();
      while (F.drops.length < n) { const d = {}; deal(d); d.y = rand.unit() * d.end; F.drops.push(d); }
    },
    advance(dt) {
      F.t += dt;
      const U = F.at ? F.at.U : 1;
      for (const d of F.drops) {
        if (F.kind === 'rain') { d.y += d.v * dt; d.x -= d.v * dt * SLANT; }
        else { d.y += d.v * dt; d.x += (Math.sin(F.t * d.w + d.p) * 0.5 + 0.22 * Math.sin(F.t * 0.13)) * d.sway * dt; }
        if (d.y > d.end) {
          if (F.kind === 'rain' && rand.chance(0.35)) { F.hits.push({ x: d.x, y: d.end, age: 0, size: 2 + rand.unit() * 6, jump: rand.chance(0.35) ? 2 + rand.unit() * 5 : 0 }); F.landed++; }
          deal(d); d.y = -U * 0.07 * rand.unit() - d.len;
        }
        if (d.x < -40) d.x += F.W + 80; else if (d.x > F.W + 40) d.x -= F.W + 80;
      }
      for (const h of F.hits) h.age += dt;
      F.hits = F.hits.filter(h => h.age < HIT_S);
    },
  };
  // every fall gets a new drop: size stands for nearness, and near ones fall faster
  function deal(d) {
    const { U, top, foot, H } = F.at, near = rand.unit() ** (F.kind === 'rain' ? 3 : 4);
    d.near = near; d.x = rand.unit() * (F.W + 80) - 40;
    d.end = near > 0.5 ? foot + rand.unit() * (H - foot) : top + rand.unit() * (H - top);
    if (F.kind === 'rain') { d.v = U * (1.25 + 0.75 * near) * rand.range(0.92, 1.08); d.len = U * (0.018 + 0.05 * near) * rand.range(0.7, 1.3); }
    else { d.v = U * (0.045 + 0.075 * near) * rand.range(0.8, 1.2); d.len = 0; d.r = U * (0.0011 + 0.0042 * near) * rand.range(0.8, 1.2); d.w = rand.range(0.4, 1.1); d.p = rand.unit() * 6.283; d.sway = U * (0.02 + 0.03 * near); d.a = near > 0.45 ? 0.5 : rand.range(0.35, 1); }
  }
  return F;
}
export const SLANT = 0.13;
export const HIT_S = 0.34;
