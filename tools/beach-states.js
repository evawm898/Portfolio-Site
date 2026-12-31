// beach-states.js — the states the scene 3 audit looks at, built from the REAL
// scene code and nothing else. DOM-free, so tools/audit-beach.mjs runs it in
// Node (for the detectors) and in the page (for the contact sheets), and the
// two cannot be looking at different beaches.
//
// TWO FAMILIES, because "sweep the state space" is two questions:
//
//   lifeCells   ONE wave, built by the real `makeWave` at a pinned energy and
//               walked from birth to hand-over in even steps of its own BREAK
//               PHASE. This is "peel across its full reachable range": the wired
//               scene has no `peel` number, so its range is the one each
//               column's phase runs through, 0 to 1.
//   liveCells   the real scene factory, pumped in simulated time, with the
//               energy held the only way a visitor can hold it — by scrolling.
//
// Every module is handed in rather than imported, so the same file reads any
// tree (`--root <worktree>` in the tool that owns it).

export async function loadTree(imp) {
  const [brush, render, wave, swash, shore, sets, water, rng, scene] = await Promise.all([
    imp('scene/beach-brush.js'), imp('scene/beach-render.js'), imp('scene/beach-wave.js'),
    imp('scene/beach-swash.js'), imp('scene/beach-shore.js'), imp('scene/beach-sets.js'),
    imp('scene/beach-water.js'), imp('scene/rng.js'), imp('scene/scene-beach.js'),
  ]);
  return { brush, render, wave, swash, shore, sets, water, rng, scene };
}

/** The five shapes of frame, at sizes a visitor actually has. */
export const ASPECTS = [
  { id: '21x9', name: '21:9', W: 2560, H: 1097 },
  { id: '16x9', name: '16:9', W: 1920, H: 1080 },
  { id: '16x10', name: '16:10', W: 1440, H: 900 },
  { id: '4x3', name: '4:3', W: 1024, H: 768 },
  { id: '9x19', name: '9:19.5 (phone)', W: 390, H: 844 },
];

/** Every column's break phase, summarised: the one number the drawing reads. */
export function phaseSpan(T, w) {
  let lo = 1, hi = 0;
  for (let i = 0; i <= 40; i++) {
    const b = T.wave.drawPhaseAt(w, i / 40);
    if (b < lo) lo = b;
    if (b > hi) hi = b;
  }
  return [lo, hi];
}

/** The scene's own warm-up, over a real swash, so the shore under a pinned wave is a real shore. */
function realShoreUnder(T, seed, aspect) {
  const rand = T.rng.makeRandom(seed);
  const swash = T.swash.createSwash({ rand });
  // in units of the beach's reach, where the tree has one
  swash.setAspect(T.shore.zoomFor ? aspect / T.shore.zoomFor(aspect) : aspect);
  for (let i = 0; i < 1600; i++) swash.advance(1 / 40, { energy: 0, intervalScale: 1 });
  return swash;
}

/**
 * One wave at `energy`, at `n` moments evenly spaced in the phase of its LAST
 * column to break — so the steps are fine where the drawing changes and the
 * long unbroken approach is a few cells rather than most of them.
 */
export function lifeMoments(T, w, n) {
  // The whole reachable life: the approach is two moments, the break the rest.
  const end = w.preS * 0.999;
  const from = Math.max(0, w.breakAge - 1.2);
  const out = [];
  for (let i = 0; i < n; i++) out.push(from + (end - from) * (i / (n - 1)));
  return out;
}

export function pinnedWave(T, seed, energy, peelFrom) {
  const w = T.wave.makeWave({ rand: T.rng.makeRandom(seed), energy, waterline: T.shore.WATERLINE_S });
  if (peelFrom !== undefined) w.peelFrom = peelFrom;
  return w;
}

/** Draw a pinned list of waves over a real shore, through the real renderer. */
export function drawPinned(T, ctx, W, H, waves, { swash, drift = 4.4 }) {
  const shore = T.shore.createShore();
  shore.resize(W, H);
  const r = T.render.createRenderer(ctx, shore);
  r.draw({
    width: W, height: H,
    swashAt: (u) => swash.edgeAtU(u), wetAt: (u) => swash.wetAtU(u),
    waves: T.wave.sortWaves(waves), frontSeed: 7, drift,
  });
  return r;
}

/** The real scene, on a context somebody else made. */
export function liveScene(T, ctx, W, H, seed) {
  return T.scene.default({
    canvas2d: () => ({ ctx, canvas: null }), width: W, height: H, seed, reducedMotion: false,
  });
}

/**
 * Hold the set energy where a hand can hold it. `mid` is one notch and a half a
 * decay, repeated; `max` is three notches. Waves commit at birth, so the hold
 * runs a whole seaward life before anything is looked at.
 */
export function holdEnergy(scene, level, seconds) {
  const step = 0.5;
  for (let t = 0; t < seconds; t += step) {
    if (level !== 'rest') {
      const want = level === 'max' ? 1 : 0.5;
      while (scene.state().scrolled < want - 0.02) scene.wheel(30, 0);
    }
    scene.__pump(step, 1 / 40);
  }
}

/** Move a shore on in frame-sized steps. A big step dries the high-water mark by
 *  a visible amount at once and draws a second line the scene never draws. */
export function moveShore(swash, seconds, energy) {
  const n = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < n; i++) swash.advance(1 / 60, { energy, intervalScale: 1 });
}

export { realShoreUnder };
