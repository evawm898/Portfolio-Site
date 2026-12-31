// scene/scene-lamp.js — SCENE 5: a street lamp, and what the dark around it holds.
//
// The one file that wires it. docs/street-lamp-scene.md has the rulings.
//   lamp-world.js   what a reroll can draw, the triple click, the dark beat
//   lamp-light.js   the light, and the still picture it falls on
//   lamp-sky.js     the skies            lamp-places.js  what stands behind the lamp
//   lamp-prints.js  the woodblock places  lamp-land.js   shapes places share
//   lamp-fall.js    rain, snow, petals   lamp-moths.js   the moths
//   lamp-lamps.js   the lamps, as data   lamp-kit.js     colours and small tools
//
// THREE RAPID CLICKS ARE THE ONLY INTERACTION. One or two do nothing, and the wheel
// has no method here on purpose: scrolling does nothing in this scene.

import { makeRandom } from './rng.js';
import { allowed, createDealer, createSwitch, createTriple, isWet, mothRange } from './lamp-world.js';
import { LAMPS, LAMP_IDS } from './lamp-lamps.js';
import { GROUND, INK, LAMPLIGHT, clamp, mix, rgb } from './lamp-kit.js';
import { airLight, airOf, bright, groundLight, layout, paintWorld, warmth } from './lamp-light.js';
import { createFall } from './lamp-fall.js';
import { createMoths } from './lamp-moths.js';

export const meta = { title: 'Street lamp' };

const CALM = 0.3;                              // reduced motion: how fast things fall and fly
const STEPS = 12;                              // brightnesses the falling marks are batched into

// one wing pair, spread flat, about the body's own middle; the beat turns each wing in
// the picture's plane, and never narrows it
const PETAL = 'M0 1C-.9 .5 -.75 -.6 -.2 -.95L0 -.7L.2 -.95C.75 -.6 .9 .5 0 1Z', LEAF = 'M0 1.5L.05 .95C.75 .5 .7 -.35 0 -1.15C-.7 -.35 -.75 .5 -.05 .95Z';
const HUE = { petals: [250, 206, 216], leaves: [222, 116, 58] };
const WING = 'M0 -.5L1.55 .1Q1.75 .3 1.6 .55Q1 .55 .8 .5Q.75 .95 .3 .85L0 .4Z';

export default function createLampScene(host) {
  const { ctx } = host.canvas2d();
  const calm = !!host.reducedMotion, accent = LAMPLIGHT;
  const draws = makeRandom(host.seed), fallRand = makeRandom((host.seed ^ 0x51ab3c7) >>> 0), mothRand = makeRandom((host.seed ^ 0x2f6e2b1) >>> 0);
  const wing = new Path2D(WING), shapes = { petals: new Path2D(PETAL), leaves: new Path2D(LEAF) }, deal = createDealer(draws, LAMP_IDS);
  const triple = createTriple(), sw = createSwitch({ calm });
  const fall = createFall(fallRand), moths = createMoths(mothRand);
  let world, at, still, parts, glass = null, scale = 1, clock = 0, rerolls = 0;
  const pixels = () => ctx.getTransform().a || 1;

  function build() {        // the picture, for this world at this size
    at = layout(host.width, host.height, LAMPS[world.lamp], world.ground);
    still = paintWorld(at, world, { rand: makeRandom(world.seed), scale: (scale = pixels()), accent, calm });
    parts = at.lamp.parts.map(p => ({ kind: p.kind, path: new Path2D(p.d) }));
    glass = world.ground === 'water' ? new OffscreenCanvas(Math.ceil(at.W * scale / 2), Math.ceil(at.top * scale / 2)) : null;
  }
  function enter(w) {
    world = w; build();
    fall.set(world.weather, world.kind, at);
    moths.set(Math.min(world.moths, mothRange(world)[1]), at, airOf(world).reach);      // whatever was asked: none in rain
  }
  enter(deal()); sw.settle(world);
  for (let i = 0; i < 600; i++) moths.advance(1 / 60, at, 1);     // the page opens with them already there

  function advance(dt) {
    clock += dt;
    sw.advance(dt, () => { enter(deal(world)); rerolls++; return world; });
    const k = calm ? CALM : 1;
    fall.advance(dt * k);
    moths.advance(dt * k, at, sw.level);
  }
  // a gas flame is never quite still
  const flame = () => sw.level * (calm ? 1 : 1 - 0.018 * (1 + Math.sin(clock * 2.3) * Math.sin(clock * 5.1 + 1)));

  function render() {
    const { W, H } = at, level = world.time === 'day' ? 0 : flame(), t = calm ? clock * CALM : clock;
    const go = (list) => { for (const f of list) { f(ctx, t, level); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } };
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.drawImage(still.sky, 0, 0, W, H); go(still.skyMoves);
    ctx.drawImage(still.land, 0, 0, W, H); go(still.moves);
    if (level > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = level; ctx.drawImage(still.lit, 0, 0, W, H); drawSmear(level); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    drawMoths(true, level);
    drawLamp(level);
    drawMoths(false, level);
    if (glass) drawMirror(t);
    go(still.front);
    drawFall(level);
    if (sw.veil > 0) { ctx.globalAlpha = sw.veil; ctx.fillStyle = rgb(GROUND); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  // A FLOODED PAVEMENT: everything above it, upside down, in slices that slide past each
  // other. Rain breaks it up; still water only breathes.
  function drawMirror(t) {
    const { W, H, U, top } = at, g = glass.getContext('2d'), k = ctx.getTransform().a, rain = fall.kind === 'rain', deep = H - top, span = Math.min(top, Math.max(deep, U * 0.62));
    g.drawImage(ctx.canvas, 0, 0, W * k, top * k, 0, 0, glass.width, glass.height);
    const n = Math.min(150, Math.ceil(deep / 2.2)), h = deep / n, q = glass.height / top;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, y = top - u * span, s = U * (rain ? 0.0026 : 0.0012) * (0.3 + 1.5 * u) * (Math.sin(u * 31 - t * 1.3) + 0.45 * Math.sin(u * 67 - t * 2.3 + 1));
      ctx.drawImage(glass, 0, Math.max(0, (y - span / n / 2) * q), glass.width, Math.max(1, span / n * q), s, top + i * h, W, h + 0.7);
    }
    const f = ctx.createLinearGradient(0, top, 0, H), c = still.look.land; f.addColorStop(0, rgb(c, 0.1)); f.addColorStop(1, rgb(c, 0.3)); ctx.fillStyle = f; ctx.fillRect(0, top, W, deep);
    ctx.fillStyle = rgb(mix(c, INK, 0.3), 0.5); ctx.fillRect(0, top - 0.5, W, 1);
  }

  function drawLamp(level) {
    const { U } = at, body = rgb(world.time === 'night' ? mix(GROUND, INK, 0.02) : mix(still.look.land, GROUND, 0.78));
    ctx.save(); ctx.translate(at.x, at.foot); ctx.scale(U, U);
    for (const p of parts) {
      if (p.kind !== 'glass') { ctx.fillStyle = body; ctx.fill(p.path); continue; }
      ctx.fillStyle = rgb(mix(GROUND, INK, { night: 0.05, dusk: 0.2, dawn: 0.5, day: 0.72 }[world.time])); ctx.fill(p.path);
      if (level > 0) for (const L of at.lamp.lights) {
        const hot = accent === INK ? [255, 255, 255] : [255, 249, 230], g = ctx.createRadialGradient(L.x, L.y + 0.004, 0, L.x, L.y, 0.058);
        g.addColorStop(0, rgb(hot)); g.addColorStop(0.45, rgb(mix(hot, accent, 0.35))); g.addColorStop(0.98, rgb(mix(accent, GROUND, 0.12))); g.addColorStop(1, rgb(accent, 0));
        ctx.globalAlpha = level; ctx.fillStyle = g; ctx.fill(p.path); ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    if (level > 0) { ctx.globalAlpha = level; ctx.drawImage(still.rims, 0, 0, at.W, at.H); ctx.globalAlpha = 1; }
  }

  // the reflection shivers under rain and barely stirs in standing water
  function drawSmear(level) {
    if (!still.smear) return;
    const rain = world.weather === 'rain', rate = (rain ? 5.5 : 0.9) * (calm ? CALM : 1), sway = at.U * (rain ? 0.0035 : 0.0014);
    ctx.lineCap = 'round'; ctx.strokeStyle = rgb(mix(accent, accent === INK ? INK : [255, 246, 226], 0.35));
    for (const [x, y, half, w, a, p] of still.smear) {
      const q = clock * rate + p, cx = x + Math.sin(q + y * 0.05) * sway, k = half * (0.8 + 0.3 * Math.sin(q * 0.83));
      ctx.globalAlpha = level * a * (0.62 + 0.38 * Math.sin(q * 1.31)); ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(cx - k, y); ctx.lineTo(cx + k, y); ctx.stroke();
    }
  }

  const steps = Array.from({ length: STEPS + 1 }, () => []), thirds = [[], [], []];
  const by = (p, k) => p[0] + (p[1] - p[0]) * k;
  function drawFall(level) {
    const how = fall.how; if (!how) return;
    if (how.turn) return drawTurning(level);
    const { U, foot, top } = at, air = airOf(world), snow = fall.kind === 'snow', day = world.time === 'day', sky = still.look.amb;
    const post = (x, y) => y < foot + 4 && Math.abs(x - at.x) < U * 0.03, veil = (d) => (how.veil ? fall.veil(d.x) : 1);
    const wink = (d) => (how.glint ? Math.max(0, Math.sin(fall.t * d.w * 3 + d.p * 7)) ** 6 * 2.2 : snow && !calm && Math.sin(fall.t * d.w * 5 + d.p * 7) > 0.985 ? 1.6 : 1);
    const plain = how.dark ? mix(still.look.land, GROUND, 0.7) : how.bright ? [255, 248, 224] : snow && (day || world.time === 'dawn') ? [255, 255, 255] : day ? mix(still.look.land, GROUND, 0.75) : INK;
    ctx.lineCap = how.wide && how.wide[1] > 2.4 ? 'round' : 'butt';      // a round end on a hairline is unseen, and dear
    ctx.strokeStyle = ctx.fillStyle = rgb(plain);
    if (sky > 0) {                    // by the sky's light: all of it, the near ones plainer
      for (const s of thirds) s.length = 0;
      for (const d of fall.drops) { const k = veil(d) * (how.glint ? wink(d) : 1); if (k > 0.25) thirds[Math.min(2, Math.floor((d.near * 0.75 + 0.35 * k) * 3))].push(d); }
      thirds.forEach((s, i) => {
        if (!s.length) return; const k = i / 2;
        ctx.globalAlpha = Math.min(1, sky * (snow ? 1.6 - 0.35 * i : 0.6 + 0.75 * k) * how.seen); ctx.lineWidth = snow ? 1 : by(how.wide, k);
        ctx.beginPath(); for (const d of s) mark(d, snow); if (snow) ctx.fill(); else ctx.stroke();
      });
    }
    if (level > 0) {                  // by the lamp's: only where it reaches
      for (const s of steps) s.length = 0;
      const gain = level * how.seen * still.look.gain;
      for (const d of fall.drops) {
        const v = bright(airLight(at, air, (d.x - d.len * 0.5 * (fall.slant + d.lie)) / U, (d.y + d.len * 0.5) / U), 2.6) * d.a * (snow ? wink(d) : 1.06 * veil(d)) * gain;
        const i = Math.min(STEPS, Math.round(v * STEPS * 1.15)); if (i > 0) steps[i].push(d); else if (v > 0.012) steps[0].push(d);
      }
      ctx.globalCompositeOperation = 'lighter';
      steps.forEach((s, i) => {
        if (!s.length) return;
        const v = i ? i / (STEPS * 1.15) : 0.025;
        ctx.strokeStyle = ctx.fillStyle = rgb(warmth(accent, Math.min(1, v * 1.3))); ctx.globalAlpha = Math.min(1, v); ctx.lineWidth = snow ? 1 : by(how.wide, i / STEPS);
        ctx.beginPath(); for (const d of s) mark(d, snow); if (snow) ctx.fill(); else ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.lineWidth = 1; const flood = world.ground === 'water' ? 1.7 : 1, grassy = world.ground === 'grass';
    for (const h of fall.hits) {      // where it lands
      if (h.y < top + 3 || post(h.x, h.y)) continue;
      const k = h.age / h.last, v = level * bright(groundLight(at, h.x / U, h.y / U), 1.2) * 0.8, a = Math.max(v, sky * 0.8) * (1 - k);
      if (a < 0.02) continue;
      ctx.strokeStyle = rgb(v > sky * 0.8 ? accent : plain); ctx.globalAlpha = a;
      if (!grassy) for (const [z, o] of h.size > 9 ? [[1, 0], [1, 0.3]] : [[1, 0]]) { const u = k - o; if (u < 0) continue; const R = h.size * flood * z * (0.3 + 1.0 * u); ctx.beginPath(); ctx.ellipse(h.x, h.y, R, R * 0.3, 0, 0, 7); ctx.stroke(); }
      const j = h.age / 0.34; if (h.jump && j < 0.6) { const u = h.jump * Math.sin(j / 0.6 * Math.PI), w = h.jump * 0.55 * j; ctx.beginPath(); for (const x of h.jump > 7 ? [-w, 0, w] : [0]) { ctx.moveTo(h.x + x, h.y - u * (x ? 0.7 : 1)); ctx.lineTo(h.x + x, h.y - u * (x ? 0.7 : 1) - 1.6); } ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
  function mark(d, snow) {
    if (snow) { ctx.moveTo(d.x + d.r, d.y); ctx.arc(d.x, d.y, d.r, 0, 7); }
    else if (fall.how.dash) { const n = fall.how.dash, s = d.len * (fall.slant + d.lie); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 0.45 + 0.35 * ((d.w * 97 + i * 0.37) % 1)) / n; ctx.moveTo(d.x - s * a, d.y + d.len * a); ctx.lineTo(d.x - s * b, d.y + d.len * b); } }
    else { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * (fall.slant + d.lie), d.y + d.len); }
  }
  // Petals and leaves: flat shapes that turn in the picture's plane, each by what lights it.
  function drawTurning(level) {
    const { U } = at, air = airOf(world), sky = still.look.amb, hue = accent === INK ? INK : HUE[fall.kind], path = shapes[fall.kind], shade = mix(still.look.land, hue, clamp(0.2 + sky * 1.1));
    for (const d of fall.drops) {
      const v = level && level * still.look.gain * bright(airLight(at, air, d.x / U, d.y / U), 2.8), a = Math.min(1, v * 1.5 + (sky > 0 ? 0.25 + sky * 1.4 : 0)); if (a < 0.03) continue;
      const c = mix(hue, fall.kind === 'petals' ? [255, 246, 246] : d.hue < 0.5 ? accent : [150, 44, 34], 0.5 * d.hue);
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a); ctx.scale(d.r, d.r); ctx.globalAlpha = a; ctx.fillStyle = rgb(mix(shade, c, clamp(v * 1.6))); ctx.fill(path); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // Lit like anything else in the air; over the glass, a dark shape.
  function drawMoths(behind, level) {
    const { U } = at, air = airOf(world), sky = Math.min(0.2, still.look.amb);
    for (const m of moths.list) {
      if (m.behind !== behind) continue;
      const v = level * bright(airLight(at, air, m.x, m.y), 2.6), a = Math.min(0.9, v * 1.05 + sky * 1.2);
      if (a < 0.03) continue;
      const over = !behind && level > 0.3 && at.lights.some(l => Math.abs(m.x - l.x) < 0.032 && Math.abs(m.y - l.y) < 0.045);
      const z = m.size * U, beat = Math.sin(m.phase) * 0.5;
      ctx.save(); ctx.translate(m.x * U, m.y * U); ctx.rotate(m.lean); ctx.globalAlpha = over ? 0.85 : a;
      ctx.fillStyle = rgb(over ? GROUND : mix(warmth(accent, v), INK, 0.35 * (1 - v)));
      for (const s of [-1, 1]) { ctx.save(); ctx.scale(s * z, z); ctx.rotate(beat); ctx.fill(wing); ctx.restore(); }
      ctx.beginPath(); ctx.ellipse(0, z * 0.05, z * 0.15, z * 0.75, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  const scene = {
    frame(dt) { advance(dt); render(); },
    resize() {
      if (at.W === host.width && at.H === host.height && scale === pixels()) return;
      build(); fall.resize(at);
    },
    pointer(x, y, wall) { if (!sw.busy && triple.click(wall)) sw.start(world); },
    dispose() { moths.list.length = 0; fall.drops.length = 0; fall.hits.length = 0; still = null; },

    // --- test chrome: no control on the page reaches these ---
    __pump(seconds, step = 1 / 60) { for (let i = 0, n = Math.round(seconds / step); i < n; i++) advance(step); return clock; },
    setWorld(w) {
      const next = { ...world, kind: null, ...w }; if (!allowed(next) || !LAMPS[next.lamp]) return null;
      enter(next); sw.settle(world); for (let i = 0; i < 600; i++) moths.advance(1 / 60, at, sw.level);
      return world;
    },
    state() {
      return {
        world: { ...world }, wet: isWet(world), phase: sw.phase, level: sw.level, veil: sw.veil, rerolls, clock,
        drops: fall.drops.length, landed: fall.landed, hits: fall.hits.length, kind: fall.kind,
        moths: moths.list.map(m => ({ x: m.x * at.U, y: m.y * at.U, traits: { ...m.traits } })), bumps: moths.bumps, breaks: moths.breaks,
        lamp: { x: at.x, foot: at.foot, top: at.top, U: at.U, lights: at.lights.map(l => ({ x: l.x * at.U, y: l.y * at.U })) },
        reach: airOf(world).reach * at.U, slant: fall.slant,
      };
    },
  };
  return scene;
}
