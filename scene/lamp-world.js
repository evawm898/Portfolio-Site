// scene/lamp-world.js — SCENE 5's REROLL: what can come up, the triple click that
// asks for it, and the dark beat it happens in. Pure: no DOM, no canvas.
//
// A WORLD is one draw from four pools: time, weather, ground and lamp. Nothing
// ramps between worlds and there is no storm here; scene 1's click-escalation is
// deliberately not imported.

export const TIMES = { night: 0.6, dusk: 0.3, day: 0.1 };       // day is the rare one: the lamp is off
export const WEATHERS = { clear: 0.25, overcast: 0.2, rain: 0.3, snow: 0.25 };

// WHICH GROUND CAN LIE UNDER WHICH WEATHER. The one compatibility table.
//   rain leaves nothing dry; falling snow has already covered everything;
//   clear + wet is just after rain; clear + snow is a cold night, and has no moths.
export const GROUNDS = {
  clear: ['dry', 'wet', 'brick', 'snow'],
  overcast: ['dry', 'wet', 'brick', 'snow'],
  rain: ['wet', 'brick'],
  snow: ['snow'],
};
export const allowed = (w) => !!GROUNDS[w.weather] && GROUNDS[w.weather].includes(w.ground) && w.time in TIMES;
export const isWet = (w) => w.ground === 'wet' || w.weather === 'rain';

// how many moths a world can have, fewest to most
const MOTHS = { clear: [3, 5], overcast: [6, 9], rain: [2, 3], snow: [0, 0] };
export const mothRange = (w) => (w.time === 'day' || w.ground === 'snow' ? [0, 0] : MOTHS[w.weather]);

function weighted(rand, table, skip) {
  const keys = Object.keys(table).filter(k => k !== skip);
  let u = rand.unit() * keys.reduce((s, k) => s + table[k], 0);
  for (const k of keys) { u -= table[k]; if (u < 0) return k; }
  return keys[keys.length - 1];
}
const other = (list, last) => { const l = list.filter(x => x !== last); return l.length ? l : list; };

// THE WEATHER IS DRAWN FIRST AND ALWAYS CHANGES, then the ground it allows. Drawing
// uniformly over the legal pairs instead would make snow one in eleven. The ground
// and the lamp also change wherever there is another to change to. With no `last`
// this is the opening world, and it opens at night: the lamp is the subject.
export function drawWorld(rand, lamps, last = null) {
  const time = last ? weighted(rand, TIMES) : 'night';
  const weather = weighted(rand, WEATHERS, last && last.weather);
  const ground = rand.pick(other(GROUNDS[weather], last && last.ground));
  const lamp = rand.pick(other(lamps, last && last.lamp));
  const w = { time, weather, ground, lamp, seed: Math.floor(rand.unit() * 1e9) };
  const [lo, hi] = mothRange(w);
  w.moths = hi ? rand.int(lo, hi) : 0;
  return w;
}

// THREE CLICKS, each within GAP_S of the one before. Counted here rather than from
// the browser's dblclick, whose timing is the system's. A fourth starts a new count.
export const GAP_S = 0.5;
export function createTriple() {
  let n = 0, at = -Infinity;
  return {
    click(wall) {
      n = wall - at <= GAP_S ? n + 1 : 1; at = wall;
      if (n < 3) return false;
      n = 0; at = -Infinity; return true;
    },
    reset() { n = 0; at = -Infinity; },
  };
}

// THE LAMP PERFORMS THE CHANGE. It falters and goes out, the dark closes over
// everything, the world is swapped while nothing at all is visible, the dark opens
// and the lamp catches. `level` is the lamp, `veil` the dark over the whole frame.
//
// The flicker dips twice, never three times in a second: the threshold at which
// flashing light is unsafe. Reduced motion takes the plain fades.
const OUT = [[0, 1], [0.14, 0.42], [0.34, 0.86], [0.62, 0.18], [0.80, 0.42], [1.15, 0]];
const IN = [[0, 0], [0.12, 0.5], [0.34, 0.24], [0.85, 1]];
const FADE_OUT = [[0, 1], [1.0, 0]], FADE_IN = [[0, 0], [1.0, 1]];
export const BEAT = { close: 0.4, hold: 0.55, open: 0.75 };

function curve(keys, t) {
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [a, u] = keys[i - 1], [b, v] = keys[i], k = (t - a) / (b - a);
    return u + (v - u) * k * k * (3 - 2 * k);
  }
  return keys[keys.length - 1][1];
}
const end = (keys) => keys[keys.length - 1][0];
const lights = (w) => w.time !== 'day';

export function createSwitch({ calm = false } = {}) {
  const outK = calm ? FADE_OUT : OUT, inK = calm ? FADE_IN : IN;
  const s = {
    phase: 'still', t: 0, level: 1, veil: 0,
    get busy() { return s.phase !== 'still'; },
    settle(world) { s.phase = 'still'; s.t = 0; s.level = lights(world) ? 1 : 0; s.veil = 0; },
    // by day there is no lamp to put out, so the sky darkens first
    start(world) { if (s.busy) return false; s.phase = lights(world) ? 'out' : 'close'; s.t = 0; return true; },
    // `swap()` is called exactly once, in full dark, and returns the new world
    advance(dt, swap) {
      if (!s.busy) return;
      s.t += dt;
      if (s.phase === 'out') { s.level = curve(outK, s.t); if (s.t >= end(outK)) { s.phase = 'close'; s.t = 0; s.level = 0; } }
      else if (s.phase === 'close') { s.veil = Math.min(1, s.t / BEAT.close); if (s.t >= BEAT.close) { s.phase = 'hold'; s.t = 0; s.veil = 1; s.next = swap(); } }
      else if (s.phase === 'hold') { if (s.t >= BEAT.hold) { s.phase = 'open'; s.t = 0; } }
      else if (s.phase === 'open') { s.veil = Math.max(0, 1 - s.t / BEAT.open); if (s.t >= BEAT.open) { s.veil = 0; s.t = 0; s.phase = lights(s.next) ? 'in' : 'still'; } }
      else if (s.phase === 'in') { s.level = curve(inK, s.t); if (s.t >= end(inK)) { s.phase = 'still'; s.level = 1; } }
    },
  };
  return s;
}
