/* hand-device.js — what /hand knows about the device it runs on. Pure: no DOM,
   no storage (the page and tools/verify-hand.mjs both call it).

   The target is the iPhone Duo with the Apple Pencil (USB-C). That pencil has
   NO pressure sensitivity (tilt only), and nobody has measured what sample rate
   the Duo delivers. So both are measured from the samples themselves, never
   assumed, and recorded on every attempt and every capture session.

   A sample is [x, y, t, pressure, tiltX, tiltY, twist] (hand-ink.js FIELDS). */

export const PRESSURE = 3;   // the pressure column of a sample

/* Does the pen report pressure at all? A stroke "varies" when its pen-down
   samples carry more than one distinct pressure value. A sample with pressure
   exactly 0 is not counted: pointerup reports 0 on every device (the pen has
   left the glass), so counting it would make a constant stream look like it
   varies at every lift. Non-finite values are not counted either.
   Returns { supported, min, max, distinct, samples } over every stroke:
   supported is true if ANY stroke varies, false if none does, null when there
   is no pen-down sample to judge from. */
export function pressureSupport(strokes) {
  let min = Infinity, max = -Infinity, n = 0, varies = false;
  const all = new Set();
  for (const s of strokes || []) {
    const seen = new Set();
    for (const q of s.samples || []) {
      const p = q[PRESSURE];
      if (!Number.isFinite(p) || p === 0) continue;
      n++; seen.add(p); all.add(p);
      if (p < min) min = p;
      if (p > max) max = p;
    }
    if (seen.size > 1) varies = true;
  }
  return n ? { supported: varies, min, max, distinct: all.size, samples: n } : { supported: null, min: null, max: null, distinct: 0, samples: 0 };
}

/* The rate the samples actually arrived at, per stroke: (n − 1) samples over
   the stroke's own duration. A stroke under 3 samples or with no duration says
   nothing and is left out. Returns { hz (the median), perStroke, strokes }. */
export function sampleRate(strokes) {
  const per = [];
  for (const s of strokes || []) {
    const q = s.samples || [];
    if (q.length < 3) continue;
    const dt = q[q.length - 1][2] - q[0][2];
    if (!(dt > 0)) continue;
    per.push((1000 * (q.length - 1)) / dt);
  }
  if (!per.length) return { hz: null, perStroke: [], strokes: 0 };
  const s = [...per].sort((a, b) => a - b), m = s.length >> 1;
  return { hz: s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2, perStroke: per, strokes: per.length };
}

/* What a stored attempt or capture session records about its input, from its
   own strokes and the surface's counters. */
export function inputRecord(strokes, stats = {}) {
  const p = pressureSupport(strokes);
  const r = sampleRate(strokes);
  return {
    pressureSupported: p.supported,
    pressure: { min: p.min, max: p.max, distinct: p.distinct },
    sampleRateHz: r.hz == null ? null : Math.round(r.hz * 10) / 10,
    coalescedPerMove: stats.moves ? Math.round((100 * stats.coalesced) / stats.moves) / 100 : null,
  };
}

/* ------------------------------------------------------------ the screen

   THE FOLD (corrected Dec 22; this file had it the wrong way round). The inner
   screen is 669 × 951 and the outer 466 × 678 — half of it — so the crease
   halves the LONG side: sideways it runs DOWN the middle, across every ruled
   line; upright it runs ACROSS, between them. The writing canvas takes the
   whole window under the bar by default (Eva, Dec 22: give the writing surface
   the space); the `fold` setting can still keep it to one side of the crease.

   A screen is keyed by its CSS size (sorted: turning the phone keeps the key)
   and devicePixelRatio. Calibration (px per mm) belongs to a key. */

/* The two screens, in CSS px (short side first). */
export const DUO_SCREENS = { outer: [466, 678], inner: [669, 951] };
/* WHICH SCREEN THE PAGE IS ON. screen.width / height cannot be trusted alone:
   on the Duo Safari goes on reporting the OUTER screen's 466 × 678 with the
   phone open, so both screens used to share one key — and one calibration. A
   window cannot be larger than its screen: when the layout viewport does not
   fit the reported screen, the report is stale. On the Duo that means the inner
   screen, whichever way it is later reported; on anything else the key says
   "larger than" what was reported, which is stable through a rotation.
   Returns { key, w, h, stale }. */
export function resolveScreen({ screenW, screenH, viewW, viewH, dpr }) {
  const [a, b] = [Math.min(screenW, screenH), Math.max(screenW, screenH)].map(Math.round);
  const stale = !fitsScreen(viewW, viewH, [a, b]);
  if (!stale) return { key: screenKey(a, b, dpr), w: a, h: b, stale: false };
  if (a === DUO_SCREENS.outer[0] && b === DUO_SCREENS.outer[1]) {
    const [w, h] = DUO_SCREENS.inner;
    return { key: screenKey(w, h, dpr), w, h, stale: true };
  }
  return { key: `>${screenKey(a, b, dpr)}`, w: Math.max(a, Math.min(viewW, viewH)), h: Math.max(b, Math.max(viewW, viewH)), stale: true };
}
export function fitsScreen(w, h, [a, b]) { return Math.min(w, h) <= a + 1 && Math.max(w, h) <= b + 1; }
export function screenSizeOf(key) { const m = /^(\d+)x(\d+)@/.exec(key || ''); return m ? [Number(m[1]), Number(m[2])] : null; }
export function knownScreen(key) {
  const s = screenSizeOf(key);
  return s ? Object.keys(DUO_SCREENS).find((k) => DUO_SCREENS[k][0] === s[0] && DUO_SCREENS[k][1] === s[1]) || null : null;
}

/* THE SCALE IN USE, and where it came from (Eva, Dec 22). Recorded whole on
   every attempt and specimen, as `scale`:
     source 'measured' — this screen was measured against a ruler
            'borrowed' — another screen's measurement, or one made before screens
                         were told apart (adopted: which screen it was is unknown)
            'guess'    — nothing measured anywhere: 96 px to the inch
     from   the key whose measurement is in use (null for a guess). */
export function calibrationFor(key, calibrations = {}, guess = 96 / 25.4) {
  const own = calibrations[key];
  if (own && !own.adopted) return { key, pxPerMm: own.pxPerMm, source: 'measured', from: key, at: own.at ?? null };
  if (own) return { key, pxPerMm: own.pxPerMm, source: 'borrowed', from: null, adopted: true, at: null };
  const best = Object.entries(calibrations).filter(([, c]) => c && Number.isFinite(c.pxPerMm))
    .sort((a, b) => (a[1].adopted ? 1 : 0) - (b[1].adopted ? 1 : 0) || (b[1].at || 0) - (a[1].at || 0))[0];
  if (best) return { key, pxPerMm: best[1].pxPerMm, source: 'borrowed', from: best[0], ...(best[1].adopted ? { adopted: true } : {}), at: best[1].at ?? null };
  return { key, pxPerMm: guess, source: 'guess', from: null, at: null };
}
/* The same question of a STORED record. One written since Dec 22 carries its own
   answer. An older one is read from what it does hold: a writing surface that
   does not fit the screen its scale was measured on was written on another
   screen, so that scale was borrowed. `inferred` says it was worked out. */
export function calibrationOf(rec, calibrations = {}) {
  if (rec && rec.scale && rec.scale.source) return rec.scale;
  const s = (rec && rec.surface) || {};
  const stored = (rec && rec.config && rec.config.screenKey) || s.screenKey || null;
  const hit = Object.entries(calibrations || {}).find(([, c]) => c && Math.abs(c.pxPerMm - s.pxPerMm) < 1e-6);
  const from = hit ? hit[0] : stored;
  const size = screenSizeOf(from);
  const base = { pxPerMm: s.pxPerMm ?? null, at: hit ? hit[1].at ?? null : null, inferred: true };
  if (s.calibrated === false) return { key: stored, ...base, source: 'guess', from: null };
  if (!size || !Number.isFinite(s.cssWidth) || !Number.isFinite(s.cssHeight)) return { key: stored, ...base, source: 'unknown', from };
  if (!fitsScreen(s.cssWidth, s.cssHeight, size)) {
    return { key: resolveScreen({ screenW: size[0], screenH: size[1], viewW: s.cssWidth, viewH: s.cssHeight, dpr: s.dpr || Number(from.split('@')[1]) }).key, ...base, source: 'borrowed', from };
  }
  return { key: from, ...base, source: hit && hit[1].adopted ? 'unknown' : 'measured', from };
}

/* The fold margin when the browser reports no segments: this far either side
   of the middle is kept clear. An assumption about the crease, not a
   measurement — /hand#/diag shows the band so it can be checked by eye. */
export const FOLD_MARGIN_MM = 5;
/* The outer screen is 5.4 in, the inner 7.6 in (diagonal). A calibrated screen
   whose diagonal is under the midpoint is the outer one. */
export const SCREEN_DIAGONAL_IN = { outer: 5.4, inner: 7.6 };
export const OUTER_INNER_SPLIT_MM = 25.4 * (SCREEN_DIAGONAL_IN.outer + SCREEN_DIAGONAL_IN.inner) / 2;

export function screenKey(w, h, dpr) {
  const a = Math.round(Math.min(w, h)), b = Math.round(Math.max(w, h));
  return `${a}x${b}@${Math.round((dpr || 1) * 1000) / 1000}`;
}
export function screenDiagonalMm(w, h, pxPerMm) { return Math.hypot(w, h) / pxPerMm; }

/* Which screen this is: a mark Eva set on /diag wins; reported segments mean
   the inner (folding) screen; else the Duo's own two sizes; else the calibrated
   diagonal; else unknown. */
export function screenRole({ mark = null, segments = 0, known = null, diagMm = null } = {}) {
  if (mark === 'outer' || mark === 'inner') return { role: mark, by: 'mark' };
  if (segments > 1) return { role: 'inner', by: 'segments' };
  if (known) return { role: known, by: 'known size' };
  if (Number.isFinite(diagMm)) return { role: diagMm < OUTER_INNER_SPLIT_MM ? 'outer' : 'inner', by: 'size' };
  return { role: 'unknown', by: null };
}

const R = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h) });
function clipTo(a, v) {
  const x0 = Math.max(a.x, v.x), y0 = Math.max(a.y, v.y), x1 = Math.min(a.x + a.w, v.x + v.w), y1 = Math.min(a.y + a.h, v.y + v.h);
  return R(x0, y0, x1 - x0, y1 - y0);
}
function between(a, b) {
  const [p, q] = a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6 ? (a.y <= b.y ? [a, b] : [b, a]) : (a.x <= b.x ? [a, b] : [b, a]);
  if (p.y + p.h <= q.y + 1e-6) return R(Math.min(p.x, q.x), p.y + p.h, Math.max(p.x + p.w, q.x + q.w) - Math.min(p.x, q.x), q.y - (p.y + p.h));
  return R(p.x + p.w, Math.min(p.y, q.y), q.x - (p.x + p.w), Math.max(p.y + p.h, q.y + q.h) - Math.min(p.y, q.y));
}

/* Where the writing view goes.
   view     the layout viewport { x, y, w, h } (CSS px) — read off a fixed
            element, never off an event's idea of it
   insets   safe-area insets { top, right, bottom, left }
   segments the viewport segments [{ x, y, w, h }] if the browser reports them
   touch    a touch screen (the fallback applies only there: a desktop window
            has no fold)
   panel    'whole' (the default) | 'first' | 'second' — which side of the crease
            takes the canvas, if only one does
   marginPx FOLD_MARGIN_MM in px, for the fallback
   Returns { rule, landscape, canvas, chrome, fold, panel }:
     'whole'   — canvas null: it fills what the bar leaves, laid out by CSS;
     'segment' — the canvas is exactly one reported segment (clipped to the
                 safe area), the prompt and buttons the other;
     'half'    — no segments on a touch screen: the crease is taken to halve the
                 long side, and each half loses marginPx on the crease side.
   `fold` is the crease band wherever one is known or assumed, in every rule. */
export function planLayout({ view, insets = {}, segments = null, touch = false, panel = 'whole', marginPx = 0 }) {
  const landscape = view.w >= view.h;
  const ins = { top: insets.top || 0, right: insets.right || 0, bottom: insets.bottom || 0, left: insets.left || 0 };
  const v = R(view.x + ins.left, view.y + ins.top, view.w - ins.left - ins.right, view.h - ins.top - ins.bottom);
  const pick = panel === 'first' ? 0 : 1;
  const count = segments ? segments.length : 0;
  const whole = (fold) => ({ rule: 'whole', landscape, canvas: null, chrome: R(view.x, view.y, view.w, view.h), fold, panel: null, count });
  if (segments && segments.length > 1) {
    const crease = between(segments[0], segments[1]);
    if (panel === 'whole') return whole(crease);
    const segs = segments.map((s) => clipTo(R(s.x, s.y, s.w, s.h), v));
    const others = segs.filter((_, i) => i !== pick).sort((a, b) => b.w * b.h - a.w * a.h);
    return { rule: 'segment', landscape, canvas: segs[pick], chrome: others[0], fold: crease, panel: pick + 1, count };
  }
  if (!touch) return whole(null);
  let a, b, fold;
  if (landscape) {
    const mid = view.x + view.w / 2;
    a = R(v.x, v.y, mid - marginPx - v.x, v.h); b = R(mid + marginPx, v.y, v.x + v.w - mid - marginPx, v.h);
    fold = R(mid - marginPx, view.y, 2 * marginPx, view.h);
  } else {
    const mid = view.y + view.h / 2;
    a = R(v.x, v.y, v.w, mid - marginPx - v.y); b = R(v.x, mid + marginPx, v.w, v.y + v.h - mid - marginPx);
    fold = R(view.x, mid - marginPx, view.w, 2 * marginPx);
  }
  if (panel === 'whole') return whole(fold);
  return { rule: 'half', landscape, canvas: pick ? b : a, chrome: pick ? a : b, fold, panel: pick + 1, count: 0 };
}

/* NOTHING STANDS BETWEEN THE HAND AND THE CANVAS (Eva, Dec 16). The drill gate
   that refused the outer screen, an upright phone, a zoom and an uncalibrated
   screen is GONE: device detection is a guess, and a page that refuses to let
   her practise on a wrong guess is worse than a cramped line, every time. It
   fails OPEN. What is left is two things that never block:
   - layoutHint: a dismissible note when the line would be short;
   - configRecord: what the layout was, stamped on every attempt, so the
     catalogue can check later whether configuration predicts scatter. */
export const HINT_SHORT_FRACTION = 0.9;   // of PANEL_TARGET.widthMm, as panelReport's "short"
export function layoutHint({ landscape, widthMm }) {
  // portrait AND a short line: turning sideways is the only thing the note offers
  return !landscape && Number.isFinite(widthMm) && widthMm < PANEL_TARGET.widthMm * HINT_SHORT_FRACTION;
}
export function configRecord({ role = 'unknown', roleBy = null, key = null, landscape = true, segments = 0, rule = null, panel = null, canvasWidthMm = null, canvasHeightMm = null } = {}) {
  const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
  return {
    folded: role === 'outer' ? true : role === 'inner' ? false : null,   // null: not known
    screen: role, screenBy: roleBy, screenKey: key,
    orientation: landscape ? 'landscape' : 'portrait',
    segments, layout: rule, panel,
    canvasWidthMm: r1(canvasWidthMm), canvasHeightMm: r1(canvasHeightMm),
  };
}

export function rectsMeet(a, b) { return !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }

/* ------------------------------------------------------------ two modes

   Eva's amendment (Dec 14), SUPERSEDED Dec 16 for what it blocked: the mode is
   now only a class on <html> and the diag line. Nothing is refused in either
   mode — drills, capture and review are open on both screens, in any
   orientation. */
export const TABLET_VIEWS = ['drill', 'feedback'];
export function modeOf(role) { return role === 'outer' ? 'phone' : 'tablet'; }

/* THE WRITING PANEL against its working target (Eva, to be confirmed on the
   device): about 135 mm wide after margins, about 3 ruled lines at a 4 mm
   x-height. The x-height is a SCORING INPUT, never a layout variable: this
   reports how the panel measures and never changes the ruling to fit. */
export const PANEL_TARGET = { widthMm: 135, rows: 3, xHeightMm: 4 };
export function panelReport(widthPx, heightPx, pxPerMm, xHeightMm, rowsFor) {
  const widthMm = widthPx / pxPerMm, heightMm = heightPx / pxPerMm;
  const rows = rowsFor(heightPx, xHeightMm * pxPerMm).length;
  // judged at the TARGET's x-height (whatever the setting): "materially smaller"
  // is more than 10 % short of the width, or fewer rows than the target
  const rowsAtTarget = rowsFor(heightPx, PANEL_TARGET.xHeightMm * pxPerMm).length;
  const short = widthMm < PANEL_TARGET.widthMm * 0.9 || rowsAtTarget < PANEL_TARGET.rows;
  return { widthMm, heightMm, rows, rowsAtTarget, xHeightMm, xhPx: xHeightMm * pxPerMm, short };
}
