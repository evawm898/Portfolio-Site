/* hand-diag.js — the /hand#/diag instrument. It draws nothing: it wraps a
   canvas context's OWN path methods to count what the page draws on it, the
   way tools/verify-hand.mjs counts the ink canvas. It lives apart from the
   drawing code (hand.js, hand-ink.js), which the gate's S4 scan holds to never
   naming a curve method at all: naming them here is how a curve is caught.

   countVertices(ctx) → log { m, l, curves, pts, live, recording }:
     recording true  — moveTo / lineTo are counted and their points kept
     recording false — lineTo calls are counted as `live` (drawing as it comes)
     any curve call  — counted in `curves` (the ink must never make one) */
const CURVES = ['quadraticCurveTo', 'bezierCurveTo', 'arcTo', 'arc', 'ellipse', 'roundRect'];
export function countVertices(ctx) {
  const log = { m: 0, l: 0, curves: 0, pts: [], live: 0, recording: false };
  for (const name of ['moveTo', 'lineTo']) {
    const orig = ctx[name].bind(ctx);
    ctx[name] = (x, y) => {
      if (log.recording) { log[name === 'moveTo' ? 'm' : 'l']++; log.pts.push([name === 'moveTo' ? 'M' : 'L', x, y]); }
      else if (name === 'lineTo') log.live++;
      return orig(x, y);
    };
  }
  for (const name of CURVES) {
    if (typeof ctx[name] !== 'function') continue;
    const orig = ctx[name].bind(ctx);
    ctx[name] = (...a) => { log.curves++; return orig(...a); };
  }
  return log;
}
