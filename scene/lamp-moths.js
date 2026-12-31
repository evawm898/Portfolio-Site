// scene/lamp-moths.js — SCENE 5's MOTHS. DOM-free; lengths are in the scene's units.
//
// SCENE 1's KOI WITH THE RIPPLE SWAPPED FOR A LIGHT: the same idea of an agent, a
// handful of traits drawn once in [0, 1] and used as sliders, never as types. What is
// not the koi's is the steering, because a school turns and a moth blunders.
//
//   speed    how fast it flies
//   pull     how hard the light draws it back
//   orbit    how far out it likes to circle
//   erratic  how much it jerks about
//   patience how long it stays before it breaks away for a while
//
// A MOTH NEVER LANDS and none appears or vanishes in the light: each is born past the
// lamp's reach and flies in, and when the lamp goes out there is nothing left to
// circle, so they scatter.

const BODY = 0.034;              // it bounces off the lantern at this distance from the flame
const MAX_SLICE = 1 / 60;

export function createMoths(rand) {
  const M = {
    list: [], bumps: 0, breaks: 0,
    set(n, at, reach) {
      M.list = [];
      for (let i = 0; i < n; i++) {
        const t = { speed: rand.unit(), pull: rand.unit(), orbit: rand.unit(), erratic: rand.unit(), patience: rand.unit() };
        const L = at.lights[i % at.lights.length], a = rand.unit() * Math.PI * 2, d = reach * rand.range(1.02, 1.3);
        M.list.push({
          traits: t, home: i % at.lights.length, x: L.x + Math.cos(a) * d, y: Math.min(at.fy - 0.1, L.y + Math.sin(a) * d), vx: 0, vy: 0,
          v: 0.17 + 0.2 * t.speed, way: rand.chance(0.5) ? 1 : -1, r: 0.055 + 0.13 * t.orbit, jx: 0, jy: 0, nextJ: 0,
          size: rand.range(0.0062, 0.0092), beat: rand.range(7, 11), phase: rand.unit() * 6.283, lean: 0, behind: rand.chance(0.5),
          stay: 0, tired: 5 + 14 * t.patience, away: 0, born: d,
        });
      }
    },
    advance(dt, at, level) {
      let left = dt;
      while (left > 1e-6) { const h = Math.min(MAX_SLICE, left); left -= h; for (const m of M.list) step(m, h, at, level); }
    },
  };

  function step(m, h, at, level) {
    const L = at.lights[m.home % at.lights.length], t = m.traits;
    const dx = m.x - L.x, dy = m.y - L.y, d = Math.max(1e-4, Math.sqrt(dx * dx + dy * dy)), nx = dx / d, ny = dy / d;
    if ((m.nextJ -= h) <= 0) {           // a jerk, held for a moment, then another
      m.nextJ = rand.range(0.07, 0.3) * (1.5 - t.erratic);
      const a = rand.unit() * 6.283, k = (0.25 + 1.35 * t.erratic) * m.v; m.jx = Math.cos(a) * k; m.jy = Math.sin(a) * k;
      if (rand.chance(0.03 + 0.08 * t.erratic)) m.way = -m.way;
    }
    let wx, wy;
    if (level < 0.12) { wx = nx * m.v * 1.6; wy = ny * m.v * 1.2; m.stay = 0; }         // no light: away
    else if (m.away > 0) { m.away -= h; wx = nx * m.v * 1.1 - ny * m.way * m.v * 0.8; wy = ny * m.v * 0.9 + nx * m.way * m.v * 0.8; if (d > 0.5) m.away = 0; }
    else {
      const off = Math.max(-1, Math.min(1, (m.r - d) / 0.07)), hold = 0.75 + 0.9 * t.pull;
      const round = 1 - 0.45 * Math.abs(off);
      wx = nx * off * hold * m.v - ny * m.way * round * m.v; wy = ny * off * hold * m.v + nx * m.way * round * m.v;
      if (d < m.r * 2 && (m.stay += h) > m.tired) { m.stay = 0; m.away = rand.range(0.8, 2.2); M.breaks++; }
      if (t.orbit < 0.45 && rand.chance(h * 0.5)) { m.jx = -nx * m.v * 2.6; m.jy = -ny * m.v * 2.6; m.nextJ = 0.22; }   // a run at the glass
    }
    const g = 1 - Math.exp(-h * (5 + 5 * t.erratic));
    m.vx += (wx + m.jx - m.vx) * g; m.vy += (wy + m.jy - m.vy) * g;
    m.x += m.vx * h; m.y += m.vy * h;
    // the glass is solid: it comes off it with a kick
    for (const l of at.lights) {
      const ex = m.x - l.x, ey = m.y - l.y, e = Math.sqrt(ex * ex + ey * ey);
      if (e < BODY) { const ux = e > 1e-5 ? ex / e : 1, uy = e > 1e-5 ? ey / e : 0; m.x = l.x + ux * BODY; m.y = l.y + uy * BODY; const into = m.vx * ux + m.vy * uy; if (into < 0) { m.vx -= 2.1 * into * ux; m.vy -= 2.1 * into * uy; } m.jx = ux * m.v * 1.4; m.jy = uy * m.v * 1.4; m.nextJ = 0.16; M.bumps++; }
    }
    if (m.y > at.fy - 0.06) { m.y = at.fy - 0.06; m.vy = -Math.abs(m.vy); }
    // which side of the lamp it is on changes only where the lamp is not in the way
    if (Math.abs(dx) > 0.075 && rand.chance(h * 1.2)) m.behind = !m.behind;
    m.phase += h * m.beat * 6.283 * (0.8 + 0.4 * Math.min(1.5, Math.sqrt(m.vx * m.vx + m.vy * m.vy) / m.v));
    m.lean += (Math.max(-0.9, Math.min(0.9, m.vx / m.v * 0.6)) - m.lean) * (1 - Math.exp(-h * 9));
  }
  return M;
}
