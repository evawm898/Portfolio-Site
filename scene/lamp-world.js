// scene/lamp-world.js — SCENE 5's REROLL: what can come up, the triple click that
// asks for it, and the dark beat it happens in. Pure: no DOM, no canvas.
//
// A WORLD is one draw of a weather, a kind of it, a sky, a place, a ground and a lamp.
// Nothing ramps between worlds and there is no storm here; scene 1's click-escalation
// is deliberately not imported.

import { KINDS } from './lamp-fall.js';
import { PLACES, placeFits } from './lamp-places.js';
import { SKIES, skyFits } from './lamp-sky.js';

export const TIMES = { night: 0.5, dusk: 0.28, dawn: 0.09, day: 0.13 };       // by day the lamp is off
export const WEATHERS = { rain: 0.33, clear: 0.23, snow: 0.16, petals: 0.1, mist: 0.1, leaves: 0.08 };

// WHICH GROUND CAN LIE UNDER WHICH WEATHER. `water` is a flooded pavement, a mirror.
//   rain leaves nothing dry; falling snow has already covered everything; clear + wet
//   is just after rain. What suits a place is in lamp-places.js, and what can hang
//   under a sky is in lamp-sky.js.
export const GROUNDS = {
  clear: 'dry wet brick cobble boards grass snow water',
  mist: 'dry wet brick cobble boards grass snow water',
  rain: 'wet brick cobble boards grass water',
  snow: 'snow',
  petals: 'dry wet cobble grass water',
  leaves: 'dry wet brick cobble grass water',
};
export const allowed = (w) => {
  const s = SKIES[w.sky], kinds = KINDS[w.weather];
  return w.weather in GROUNDS && !!s && s.time === w.time && placeFits(w.place, w.weather) && skyFits(w.sky, w.weather, w.place, w.kind)
    && GROUNDS[w.weather].split(' ').includes(w.ground) && PLACES[w.place].grounds.split(' ').includes(w.ground) && (kinds ? w.kind in kinds : w.kind === null);
};
export const isWet = (w) => w.ground === 'wet' || w.ground === 'water' || w.weather === 'rain';

// how many moths a world can have, fewest to most. NONE IN RAIN, and none in snow, over
// snow or by day.
const MOTHS = { clear: [3, 5], mist: [6, 9], petals: [3, 5], leaves: [1, 3], rain: [0, 0], snow: [0, 0] };
export const mothRange = (w) => (w.time === 'day' || w.ground === 'snow' ? [0, 0] : MOTHS[w.weather]);

// every legal world, by weather
const LEGAL = {};
function legal(weather) {
  if (LEGAL[weather]) return LEGAL[weather];
  const out = [];
  for (const kind of KINDS[weather] ? Object.keys(KINDS[weather]) : [null]) for (const sky of Object.keys(SKIES)) for (const place of Object.keys(PLACES)) for (const ground of GROUNDS[weather].split(' ')) {
    const w = { weather, kind, sky, place, ground, time: SKIES[sky].time }; if (allowed(w)) out.push(w);
  }
  return (LEGAL[weather] = out);
}

function weighted(rand, keys, share) {
  let u = rand.unit() * keys.reduce((s, k) => s + share(k), 0);
  for (const k of keys) { u -= share(k); if (u < 0) return k; }
  return keys[keys.length - 1];
}

// THE DEALER. The weather is drawn first and always changes; then the kind, the hour,
// the place, the sky and the ground, each from what the ones before it still allow.
// It remembers when it last dealt each thing and deals from the half it has not shown
// for longest, so a run of clicks goes through the set instead of circling in it.
// The first world is at night with the lamp lit: the lamp is the subject.
export function createDealer(rand, lamps) {
  const used = {}; let n = 0;
  const fresh = (field, keys, share = () => 1) => {
    const age = (k) => used[field + k] || 0, old = [...keys].sort((a, b) => age(a) - age(b));
    const cut = age(old[Math.floor((old.length - 1) / 2)]), k = weighted(rand, keys.filter(x => age(x) <= cut), share);
    used[field + k] = n; return k;
  };
  return function deal(last = null) {
    n++;
    const weather = weighted(rand, Object.keys(WEATHERS).filter(k => !last || k !== last.weather), k => WEATHERS[k]);
    let left = legal(weather).filter(x => !last || (x.place !== last.place && x.sky !== last.sky)); const w = { weather };
    const of = (f) => [...new Set(left.map(x => x[f]))], keep = (f, v) => { w[f] = v; left = left.filter(x => x[f] === v); };
    if (!last) keep('time', 'night');
    keep('kind', weather in KINDS ? fresh(weather, of('kind'), k => KINDS[weather][k].share || 1) : null);
    keep('time', weighted(rand, of('time'), k => TIMES[k]));
    keep('place', fresh('place', of('place'), k => PLACES[k].share || 1));
    keep('sky', fresh('sky', of('sky')));
    keep('ground', fresh('ground', of('ground')));
    w.lamp = rand.pick(lamps.length > 1 && last ? lamps.filter(x => x !== last.lamp) : lamps);
    w.seed = Math.floor(rand.unit() * 1e9);
    const [lo, hi] = mothRange(w); w.moths = hi ? rand.int(lo, hi) : 0;
    return w;
  };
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
