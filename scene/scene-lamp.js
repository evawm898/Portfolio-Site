// scene/scene-lamp.js — SCENE 5: a street lamp, and what the dark around it holds.
//
// The one file that wires it. docs/street-lamp-scene.md has the rulings.
//   lamp-world.js   what a reroll can draw, the triple click, the dark beat
//   lamp-light.js   the light, and the still picture it falls on
//   lamp-fall.js    rain and snow        lamp-moths.js   the moths
//   lamp-lamps.js   the lamps, as data
//
// THREE RAPID CLICKS ARE THE ONLY INTERACTION. One or two do nothing, and the wheel
// has no method here on purpose: scrolling does nothing in this scene.

import { makeRandom } from './rng.js';
import { allowed, createSwitch, createTriple, drawWorld, isWet } from './lamp-world.js';
import { LAMPS, LAMP_IDS } from './lamp-lamps.js';
import { AIR, GROUND, INK, LAMPLIGHT, airLight, bright, groundLight, layout, mix, paintWorld, rgb, warmth } from './lamp-light.js';
import { HIT_S, SLANT, createFall } from './lamp-fall.js';
import { createMoths } from './lamp-moths.js';

export const meta = { title: 'Street lamp' };

const CALM = 0.3;                              // reduced motion: how fast things fall and fly
const SKYLIGHT = { night: 0, dusk: 0.13, day: 0.3 };  // what falling marks show with no lamp at all
const STEPS = 12;                              // brightnesses the falling marks are batched into

// one wing pair, spread flat, about the body's own middle; the beat turns each wing in
// the picture's plane, and never narrows it
const WING = 'M0 -.5L1.55 .1Q1.75 .3 1.6 .55Q1 .55 .8 .5Q.75 .95 .3 .85L0 .4Z';

export default function createLampScene(host) {
  const { ctx } = host.canvas2d();
  const calm = !!host.reducedMotion, accent = LAMPLIGHT;
  const draws = makeRandom(host.seed), fallRand = makeRandom((host.seed ^ 0x51ab3c7) >>> 0), mothRand = makeRandom((host.seed ^ 0x2f6e2b1) >>> 0);
  const wing = new Path2D(WING);
  const triple = createTriple(), sw = createSwitch({ calm });
  const fall = createFall(fallRand), moths = createMoths(mothRand);
  let world, at, still, parts, scale = 1, clock = 0, rerolls = 0;
  const pixels = () => ctx.getTransform().a || 1;

  function build() {        // the picture, for this world at this size
    at = layout(host.width, host.height, LAMPS[world.lamp]);
    still = paintWorld(at, world, { rand: makeRandom(world.seed), scale: (scale = pixels()), accent });
    parts = at.lamp.parts.map(p => ({ kind: p.kind, path: new Path2D(p.d) }));
  }
  function enter(w) {
    world = w; build();
    fall.set(world.weather, at);
    moths.set(world.moths, at, AIR[world.weather].reach);
  }
  enter(drawWorld(draws, LAMP_IDS)); sw.settle(world);
  for (let i = 0; i < 600; i++) moths.advance(1 / 60, at, 1);     // the page opens with them already there

  function advance(dt) {
    clock += dt;
    sw.advance(dt, () => { enter(drawWorld(draws, LAMP_IDS, world)); rerolls++; return world; });
    const k = calm ? CALM : 1;
    fall.advance(dt * k);
    moths.advance(dt * k, at, sw.level);
  }
  // a gas flame is never quite still
  const flame = () => sw.level * (calm ? 1 : 1 - 0.018 * (1 + Math.sin(clock * 2.3) * Math.sin(clock * 5.1 + 1)));

  function render() {
    const { W, H, U } = at, level = world.time === 'day' ? 0 : flame();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.drawImage(still.dark, 0, 0, W, H);
    if (level > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = level; ctx.drawImage(still.lit, 0, 0, W, H); drawSmear(level); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    drawMoths(true, level);
    drawLamp(level);
    drawMoths(false, level);
    drawFall(level);
    if (sw.veil > 0) { ctx.globalAlpha = sw.veil; ctx.fillStyle = rgb(GROUND); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  function drawLamp(level) {
    const { U } = at, body = rgb(mix(GROUND, INK, world.time === 'day' ? 0.1 : 0.02));
    ctx.save(); ctx.translate(at.x, at.foot); ctx.scale(U, U);
    for (const p of parts) {
      if (p.kind !== 'glass') { ctx.fillStyle = body; ctx.fill(p.path); continue; }
      ctx.fillStyle = rgb(mix(GROUND, INK, { night: 0.05, dusk: 0.2, day: 0.72 }[world.time])); ctx.fill(p.path);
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

  const steps = Array.from({ length: STEPS + 1 }, () => []);
  function drawFall(level) {
    if (!fall.kind) return;
    const { U, foot, top } = at, air = AIR[world.weather], snow = fall.kind === 'snow', sky = SKYLIGHT[world.time];
    const post = (x, y) => y < foot + 4 && Math.abs(x - at.x) < U * 0.03;
    ctx.lineCap = 'round';
    if (sky > 0) {                    // by the sky's light: faint, all of it, and dark against a pale day
      ctx.strokeStyle = ctx.fillStyle = rgb(world.time === 'day' && !snow ? GROUND : world.time === 'day' ? [255, 255, 255] : INK); ctx.globalAlpha = snow ? sky * 2.2 : sky; ctx.lineWidth = 1;
      ctx.beginPath(); for (const d of fall.drops) mark(d, snow); if (snow) ctx.fill(); else ctx.stroke();
    }
    if (level > 0) {                  // by the lamp's: only where it reaches
      for (const s of steps) s.length = 0;
      for (const d of fall.drops) {
        const mid = d.y + d.len * 0.5, glint = snow && !calm && Math.sin(fall.t * d.w * 5 + d.p * 7) > 0.985 ? 1.6 : 1;
        const v = bright(airLight(at, air, (d.x - d.len * 0.5 * SLANT) / U, mid / U), 2.6) * (snow ? d.a * glint : 0.22 + 0.6 * d.near) * level;
        const i = Math.min(STEPS, Math.round(v * STEPS * 1.15)); if (i > 0) steps[i].push(d); else if (v > 0.012) steps[0].push(d);
      }
      ctx.globalCompositeOperation = 'lighter';
      steps.forEach((s, i) => {
        if (!s.length) return;
        const v = i ? i / (STEPS * 1.15) : 0.025;
        ctx.strokeStyle = ctx.fillStyle = rgb(warmth(accent, Math.min(1, v * 1.3))); ctx.globalAlpha = Math.min(1, v); ctx.lineWidth = 0.75 + 0.9 * i / STEPS;
        ctx.beginPath(); for (const d of s) mark(d, snow); if (snow) ctx.fill(); else ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.lineWidth = 1;
    for (const h of fall.hits) {      // where it lands
      if (h.y < top + 3 || post(h.x, h.y)) continue;
      const k = h.age / HIT_S, v = level * bright(groundLight(at, h.x / U, h.y / U), 1.2) * 0.8, a = Math.max(v, sky * 0.8) * (1 - k);
      if (a < 0.02) continue;
      ctx.strokeStyle = rgb(v > sky * 0.8 ? accent : world.time === 'day' ? GROUND : INK); ctx.globalAlpha = a;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.size * (0.35 + 0.9 * k), h.size * (0.35 + 0.9 * k) * 0.3, 0, 0, 7); ctx.stroke();
      if (h.jump && k < 0.6) { const u = h.jump * Math.sin(k / 0.6 * Math.PI); ctx.beginPath(); ctx.moveTo(h.x, h.y - u); ctx.lineTo(h.x, h.y - u - 1.6); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
  function mark(d, snow) {
    if (snow) { ctx.moveTo(d.x + d.r, d.y); ctx.arc(d.x, d.y, d.r, 0, 7); }
    else { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * SLANT, d.y + d.len); }
  }

  // Lit like anything else in the air; over the glass, a dark shape.
  function drawMoths(behind, level) {
    const { U } = at, air = AIR[world.weather], sky = SKYLIGHT[world.time];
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
      const next = { ...world, ...w }; if (!allowed(next) || !LAMPS[next.lamp]) return null;
      enter(next); sw.settle(world); for (let i = 0; i < 600; i++) moths.advance(1 / 60, at, sw.level);
      return world;
    },
    state() {
      return {
        world: { ...world }, wet: isWet(world), phase: sw.phase, level: sw.level, veil: sw.veil, rerolls, clock,
        drops: fall.drops.length, landed: fall.landed, hits: fall.hits.length, kind: fall.kind,
        moths: moths.list.map(m => ({ x: m.x * at.U, y: m.y * at.U, traits: { ...m.traits } })), bumps: moths.bumps, breaks: moths.breaks,
        lamp: { x: at.x, foot: at.foot, top: at.top, U: at.U, lights: at.lights.map(l => ({ x: l.x * at.U, y: l.y * at.U })) },
        reach: AIR[world.weather].reach * at.U,
      };
    },
  };
  return scene;
}
