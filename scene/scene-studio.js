// scene/scene-studio.js — SCENE 4: a studio with a bay window, and three black
// cats who live in it.
//
// This file is WIRING. The room, its camera and its perch graph are in
// studio-room.js; one cat's state and motion in studio-cat.js; its drawable
// skeleton in studio-rig.js; the cats together and their rules in studio-cats.js; every
// mark in studio-paint.js's terms — the street and the room in
// studio-backdrop.js, the rain in studio-rain.js, the furniture and cats in
// studio-draw.js, in the light of the hour, which is studio-light.js. All of
// those are DOM-free and the gate runs them in
// Node. The `?dev=1` harness is studio-dev.js and is the only DOM code here.
//
// TWO INPUTS. A click (or tap) ON A CAT triggers an action — never a teleport,
// never a costume change; a click on the room does nothing. Scrolling moves the
// hour, and letting go brings back now.
//
// FOUR PLANES, back to front: the street, when the light has moved; the rain and
// the water on the glass, every frame; the room, when the light has moved, and
// OPEN where the glass is; the furniture and the cats, in one painter's order
// every frame.
//
// THE SIMULATION IS STEPPED IN SLICES OF AT MOST 1/120 s, whatever the frame
// rate, so a slow frame cannot make a spring overshoot or a jump skip its
// contact; and the dev harness's slow motion is a time scale on the same steps.

import { createView, EDGES, NODES, LAMPS } from './studio-room.js';
import { createDirector, stepDirector, click, forceEdge, scrubLeg, legLength, traceLeg, moving } from './studio-cats.js';
import { createCat, stepCat, startAction, TIMING, CHANCE, APEX_FRAC, H_STAND } from './studio-cat.js';
import { solveRig } from './studio-rig.js';
import { drawStreet, drawPanes, drawRoom, lightStreet, lightRoom } from './studio-backdrop.js';
import { createClock, stepClock, scrub, clockTime, lightAt, isDay, createLightMap, mixLight } from './studio-light.js';
import { drawRain, intensity, REDUCED_RATE } from './studio-rain.js';
import { drawActors } from './studio-draw.js';
import { mountDev, drawOverlay } from './studio-dev.js';

export const meta = { title: 'Studio bay window' };

const MAX_SLICE = 1 / 120;

export default function createStudioScene(host) {
  const street = host.canvas2d();
  const wet = host.canvas2d();
  const room = host.canvas2d();
  const front = host.canvas2d();
  let view = createView(host.width, host.height);
  let D = createDirector({ seed: host.seed });
  // THE PAINT IS KEPT, AND LIT AS THE HOUR ASKS. The street and the room are
  // painted once per resize, by day; what the page shows is that paint in the
  // light of the hour, laid again only when the light has moved
  const paint = { street: host.scratch(), panes: host.scratch(), room: host.scratch(), map: host.scratch(), px: null };
  const clock = createClock(host.now());
  let roomDirty = true, map = null, light = null, laid = '';
  let rigs = D.cats.map(solveRig);
  // the rain's clock. It never stops; under reduced motion it runs far slower
  const rain = { t: 1000 + (host.seed % 997), rate: host.reducedMotion ? REDUCED_RATE : 1 };
  // EYES OR NONE IS NOT DECIDED (docs/studio-scene.md, "Open: the eyes"). Both
  // are drawn by the same code; `?eyes=0` in the address shows the other one
  const look = { eyes: !(host.param && host.param('eyes') === '0') };
  const dev = { on: !!host.dev, timeScale: 1, overlay: { graph: false, arc: true }, frozen: false };

  function advance(dt) {
    rain.t += dt * rain.rate;
    if (!clock.fixed) stepClock(clock, host.now(), dt);
    let rem = dt;
    while (rem > 1e-9) {
      const s = Math.min(MAX_SLICE, rem);
      stepDirector(D, s);
      rem -= s;
    }
  }

  function legEdges() {
    return D.cats.map((c) => (c.prog && c.prog.plan.edge ? EDGES.find(e => e.id === c.prog.plan.edge) : null));
  }

  function repaint() {
    for (const k of ['street', 'panes', 'room']) paint[k].size(view.w, view.h);
    drawStreet(paint.street.ctx, view); drawPanes(paint.panes.ctx, view); drawRoom(paint.room.ctx, view);
    map = createLightMap(view);
    paint.map.size(map.w, map.h, 1);
    paint.px = paint.map.ctx.createImageData(map.w, map.h);
    roomDirty = false; laid = '';
  }
  // the light is looked at every frame and laid when it has changed by as much
  // as could be seen: every minute or so on its own, every frame under the wheel
  function relight() {
    const now = lightAt(clockTime(clock));
    const key = [...now.amb, ...now.win, ...now.lamp, ...now.street, now.panes, now.post].map(x => Math.round(x * 400)).join() + now.lift.map(Math.round);
    if (key === laid) return;
    laid = key; light = now;
    if (!isDay(light)) { mixLight(map, light, paint.px.data); paint.map.ctx.putImageData(paint.px, 0, 0); }
    lightStreet(street.ctx, view, paint.street.canvas, light, paint.panes.canvas);
    lightRoom(room.ctx, view, paint.room.canvas, isDay(light) ? null : { ...map, canvas: paint.map.canvas }, light, LAMPS);
  }

  function render() {
    if (roomDirty) repaint();
    relight();
    drawRain(wet.ctx, view, rain.t, light);
    rigs = D.cats.map(solveRig);
    drawActors(front.ctx, view, D.cats, legEdges(), rigs, look, light);
    if (dev.on) drawOverlay(front.ctx, view, D, dev.overlay);
  }

  // THE CLICK HITS THE CAT THAT WAS DRAWN: its projected spine and head, the
  // nearest within its own radius plus a finger's slack.
  function hitCat(x, y) {
    let best = -1, bestD = Infinity;
    rigs.forEach((rig, i) => {
      for (const q of [...rig.spine, { p: rig.head.c, r: rig.head.r }]) {
        const p = view.p(q.p[0], q.p[1], q.p[2]);
        const d = Math.hypot(p.x - x, p.y - y) - q.r * p.s;
        if (d < 10 && d < bestD) { bestD = d; best = i; }
      }
    });
    return best;
  }

  const api = {
    get D() { return D; }, EDGES, NODES, TIMING, CHANCE, dev,
    force: (i, id) => { const r = forceEdge(D, i, id); return r; },
    scrub: (t) => { dev.frozen = true; const r = scrubLeg(D, t); render(); return r; },
    replay: () => { dev.frozen = false; scrubLeg(D, 0); return 'replaying'; },
    resume: () => { dev.frozen = false; },
    legLength: () => legLength(D),
    hold: (on) => { D.hold = !!on; },
  };
  if (dev.on) mountDev(host.panel(), api);

  // WHAT A FRAME COSTS: the director, routing, every cat's step and IK, and the
  // draw — the whole of this scene's work per frame, kept for the gate (which
  // reports the worst frame and the 99th percentile, never the mean)
  const cost = { ms: [], dt: [], max: 20000 };   // five minutes at 60 fps
  const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
  const scene = {
    frame(dt) {
      const t0 = now();
      if (!dev.frozen) advance(dt * dev.timeScale);
      render();
      if (dt > 0) {
        cost.ms.push(now() - t0); cost.dt.push(dt);
        if (cost.ms.length > cost.max) { cost.ms.shift(); cost.dt.shift(); }
      }
    },
    resize(w, h) { view = createView(w, h); roomDirty = true; },
    // SCROLL IS THE DAY (studio-light.js): held by the wheel, let go back to now
    wheel(dy, mode) { if (!clock.fixed) scrub(clock, dy * (mode === 1 ? 16 : mode === 2 ? view.h : 1)); },
    pointer(x, y, wall) {
      const i = hitCat(x, y);
      if (i >= 0) click(D, i, wall);
    },
    dispose() { D.cats.length = 0; },

    // TEST CHROME. The page has no panel outside ?dev=1, so this is the gate's
    // window in; it reports and never decides.
    __pump(seconds, step = 1 / 120) {
      const n = Math.max(0, Math.round(seconds / step));
      for (let i = 0; i < n; i++) stepDirector(D, step);
      rain.t += n * step * rain.rate;
      return D.t;
    },
    dev(cmd) {
      switch (cmd && cmd.op) {
        case 'force': return api.force(cmd.cat, cmd.edge);
        case 'hold': api.hold(cmd.on); return D.hold;
        case 'scrub': return api.scrub(cmd.t);
        case 'replay': return api.replay();
        case 'resume': return api.resume();
        case 'legLength': return { dur: api.legLength(), phases: D.lastLeg && D.lastLeg.phases, contacts: D.lastLeg && D.lastLeg.contacts, edge: D.lastLeg && D.lastLeg.edge, cat: D.lastLeg && D.lastLeg.i };
        case 'trace': return traceLeg(D, cmd.keys, cmd.dt, cmd.every);
        case 'overlay': Object.assign(dev.overlay, cmd.set || {}); dev.on = true; return dev.overlay;
        case 'timeScale': dev.timeScale = cmd.v; return dev.timeScale;
        case 'look': return Object.assign(look, cmd.set || {});
        // hold the clock at an instant (ms), or let it go
        case 'clock': clock.fixed = cmd.at != null; clock.now = cmd.at ?? host.now(); clock.off = clock.want = clock.v = 0; return lightAt(clockTime(clock));
        case 'wheel': scrub(clock, cmd.px); return clock.want;
        case 'light': return { ...lightAt(clockTime(clock)), at: clockTime(clock), off: clock.off };
        case 'screen': {
          // where a cat is on screen, for a gate that has to click one
          const rig = rigs[cmd.cat];
          const s = rig.spine[3];
          const p = view.p(s.p[0], s.p[1], s.p[2]);
          return { x: p.x, y: p.y };
        }
        case 'bounds': {
          const rig = rigs[cmd.cat];
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          const add = (q, r = 0) => { const p = view.p(q[0], q[1], q[2]); x0 = Math.min(x0, p.x - r * p.s); x1 = Math.max(x1, p.x + r * p.s); y0 = Math.min(y0, p.y - r * p.s); y1 = Math.max(y1, p.y + r * p.s); };
          rig.spine.forEach(s => add(s.p, s.r)); add(rig.head.c, rig.head.r);
          rig.legs.forEach(L => L.pts.forEach(q => add(q, 2))); rig.tail.forEach(t => add(t.p, t.r));
          rig.ears.forEach(e => add(e.tip));
          return { x0, y0, x1, y1 };
        }
        // for a recording: cat i standing at one spot, sent to walk to others
        case 'stage': {
          const [[x, z], ...to] = cmd.path, h = Math.atan2(to[0][1] - z, to[0][0] - x);
          const c = createCat({ id: D.cats[cmd.cat].id, seed: cmd.seed || 5, node: cmd.node || 'floor', x, z, heading: h, posture: 'stand' });
          for (let k = 0; k < 90; k++) stepCat(c, 1 / 120);
          D.cats[cmd.cat] = c;
          const end = to[to.length - 1];
          startAction(c, 'reposition', { target: { x: end[0], z: end[1], heading: cmd.heading != null ? cmd.heading : h }, via: to.slice(0, -1), posture: 'sit' });
          return true;
        }
        case 'project': { const p = view.p(cmd.x, cmd.y, cmd.z); return { x: p.x, y: p.y, s: p.s }; }
        case 'frameCost': {
          if (cmd.reset) { cost.ms.length = 0; cost.dt.length = 0; return true; }
          return { ms: cost.ms.slice(), dt: cost.dt.slice() };
        }
        default: return null;
      }
    },
    state() {
      return {
        t: D.t,
        rain: { t: rain.t, rate: rain.rate, intensity: intensity(rain.t) },
        hour: { off: clock.off, at: clockTime(clock), height: light && light.height, mix: light && light.mix, lamps: light && light.on },
        hold: D.hold,
        nextMove: D.nextMove,
        cats: D.cats.map((c, i) => ({
          id: c.id, node: c.node, pos: [...c.pos], h: c.h, posture: c.posture, asleep: c.asleep,
          action: c.action, phase: c.prog ? c.prog.plan.phases[c.prog.i]?.k : null,
          edge: c.prog && c.prog.plan.edge, moving: moving(D, i), airborne: !!c.free,
          events: c.events.slice(-40).map(e => [e.type, e.t, e.k || e.foot || '']),
        })),
        log: D.log.slice(-40),
        queue: D.queue.map(q => !!q),
        ignoreUntil: [...D.ignoreUntil],
        apexFrac: APEX_FRAC, H: H_STAND,
        width: view.w, height: view.h,
      };
    },
  };
  return scene;
}
