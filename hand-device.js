/* hand-device.js — what /hand knows about the device it runs on. Pure: no DOM,
   no storage (the page and tools/verify-hand.mjs both call it).

   The target is the iPhone Duo with the Apple Pencil (USB-C). That pencil has
   NO pressure sensitivity (tilt only), and nobody has measured what sample rate
   the Duo delivers. So both are measured from the samples themselves, never
   assumed, and recorded on every attempt and every capture session.

   A sample is [x, y, t, pressure, tiltX, tiltY, twist] (hand-ink.js FIELDS). */

import { once } from './hand-samples.js';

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
    const q = once(s.samples || []);      // a sample handed over twice arrived once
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
  // a screen measured AFTER something was written on it: the ink is stored in pixels, so its scale is known now
  const then = rec && rec.scale && rec.scale.source ? rec.scale : null, since = then && then.source !== 'measured' && then.key ? (calibrations || {})[then.key] : null;
  if (since && !since.adopted && Number.isFinite(since.pxPerMm)) return { key: then.key, pxPerMm: since.pxPerMm, source: 'measured', from: then.key, at: since.at ?? null, later: true, writtenAt: then.pxPerMm };
  if (then) return then;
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

/* ONE SCALE FOR ALL OF HER INK (Eva, Dec 30). Letters are measured in x-heights of the RULING, and the ruling is drawn so
   many millimetres high by the px per mm in force that day: on a borrowed scale the lines were a few per cent off, and so
   is every height and width read against them. → what a length read on `rec` is multiplied by to be in x-heights of a
   ruling drawn at the true scale of its screen; 1 where that scale was measured then, or is still not known. */
export function toTrueScale(rec, calibrations = {}) {
  const c = calibrationOf(rec, calibrations), drawn = (c.later ? c.writtenAt : null) ?? (rec && rec.surface && rec.surface.pxPerMm);
  const since = c.source === 'borrowed' && c.key ? (calibrations || {})[c.key] : null, real = c.later ? c.pxPerMm : since && !since.adopted ? since.pxPerMm : null, k = drawn / real;
  return Number.isFinite(k) && k > 0.5 && k < 2 ? k : 1;
}

/* THE CREASE (Eva, Dec 27; docs/hand-screen-prompt-and-fold-plan.md). No browser
   on her phone reports the fold, so the page does not ask: she puts a line on
   the crease once (/hand#/fold) and that is where it is. Kept per screen key
   and per way up, as a fraction of the window's LONG side from its left (sideways)
   or its top (upright): settings.creases[key] = { landscape, portrait },
   each { f, at, angle, view: [w, h] }. Until then it is ASSUMED to be the middle.
   FOLD_MARGIN_MM either side is kept clear by the one-side layouts. */
export const FOLD_MARGIN_MM = 5;
export function creaseFor(key, creases, { landscape, angle = null } = {}) {
  const c = (creases || {})[key] || {};
  const own = c[landscape ? 'landscape' : 'portrait'], other = c[landscape ? 'portrait' : 'landscape'], from = own || other;
  if (!from || !(from.f > 0 && from.f < 1)) return { by: 'assumed', f: 0.5, at: null, turned: false };
  // the phone turned since it was measured: a quarter turn anticlockwise (+90) takes what pointed right to point up
  const turn = Number.isFinite(angle) && Number.isFinite(from.angle) ? (((angle - from.angle) % 360) + 360) % 360 : 0;
  const flip = own ? turn === 180 : landscape ? turn === 270 : turn === 90;
  return { by: 'measured', f: flip ? 1 - from.f : from.f, at: from.at ?? null, turned: !own };
}
/* THE CALIBRATION PROMPT lasts one sitting (Eva, Dec 27): "write anyway" holds
   while she keeps writing and for this long after, then it is asked again. A
   Home Screen app is resumed for days, so "this visit" meant for ever. */
export const SITTING_MS = 30 * 60 * 1000;
export function askToCalibrate({ source, skippedAt = null, now }) {
  return source !== 'measured' && !(Number.isFinite(skippedAt) && now - skippedAt >= 0 && now - skippedAt < SITTING_MS);
}
/* The outer screen is 5.4 in, the inner 7.6 in (diagonal). A calibrated screen
   whose diagonal is under the midpoint is the outer one. */
export const SCREEN_DIAGONAL_IN = { outer: 5.4, inner: 7.6 };
export const OUTER_INNER_SPLIT_MM = 25.4 * (SCREEN_DIAGONAL_IN.outer + SCREEN_DIAGONAL_IN.inner) / 2;

export function screenKey(w, h, dpr) {
  const a = Math.round(Math.min(w, h)), b = Math.round(Math.max(w, h));
  return `${a}x${b}@${Math.round((dpr || 1) * 1000) / 1000}`;
}
export function screenDiagonalMm(w, h, pxPerMm) { return Math.hypot(w, h) / pxPerMm; }

/* Which screen this is: a mark Eva set on /diag wins; else the Duo's own two
   sizes; else the calibrated diagonal; else unknown. */
export function screenRole({ mark = null, known = null, diagMm = null } = {}) {
  if (mark === 'outer' || mark === 'inner') return { role: mark, by: 'mark' };
  if (known) return { role: known, by: 'known size' };
  if (Number.isFinite(diagMm)) return { role: diagMm < OUTER_INNER_SPLIT_MM ? 'outer' : 'inner', by: 'size' };
  return { role: 'unknown', by: null };
}

const R = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h) });

/* Where the writing view goes.
   view     the layout viewport { x, y, w, h } (CSS px) — read off a fixed
            element, never off an event's idea of it
   insets   safe-area insets { top, right, bottom, left }
   folds    this screen may have a crease: a touch screen that is not the outer
            one (a desktop window and the outer screen have none)
   crease   creaseFor()'s answer: where along the long side it runs
   panel    'whole' (the default) | 'first' | 'second' — which side of the crease
            takes the canvas, if only one does
   marginPx FOLD_MARGIN_MM in px
   Returns { rule, landscape, canvas, chrome, fold, foldBy, panel }:
     'whole' — canvas null: it fills what the bar leaves, laid out by CSS;
     'half'  — one side of the crease, each side losing marginPx to it.
   `fold` is the crease band, told in every rule; `foldBy` says whether it was
   measured or assumed. */
export function planLayout({ view, insets = {}, folds = false, crease = null, panel = 'whole', marginPx = 0 }) {
  const landscape = view.w >= view.h;
  const ins = { top: insets.top || 0, right: insets.right || 0, bottom: insets.bottom || 0, left: insets.left || 0 };
  const v = R(view.x + ins.left, view.y + ins.top, view.w - ins.left - ins.right, view.h - ins.top - ins.bottom);
  const whole = (fold, foldBy) => ({ rule: 'whole', landscape, canvas: null, chrome: R(view.x, view.y, view.w, view.h), fold, foldBy, panel: null });
  if (!folds) return whole(null, null);
  const { by, f } = crease || { by: 'assumed', f: 0.5 };
  let a, b, fold;
  if (landscape) {
    const mid = view.x + view.w * f;
    a = R(v.x, v.y, mid - marginPx - v.x, v.h); b = R(mid + marginPx, v.y, v.x + v.w - mid - marginPx, v.h);
    fold = R(mid - marginPx, view.y, 2 * marginPx, view.h);
  } else {
    const mid = view.y + view.h * f;
    a = R(v.x, v.y, v.w, mid - marginPx - v.y); b = R(v.x, mid + marginPx, v.w, v.y + v.h - mid - marginPx);
    fold = R(view.x, mid - marginPx, view.w, 2 * marginPx);
  }
  if (panel === 'whole') return whole(fold, by);
  const pick = panel === 'first' ? 0 : 1;
  return { rule: 'half', landscape, canvas: pick ? b : a, chrome: pick ? a : b, fold, foldBy: by, panel: pick + 1 };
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
export function configRecord({ role = 'unknown', roleBy = null, key = null, landscape = true, crease = null, creaseMm = null, rule = null, panel = null, canvasWidthMm = null, canvasHeightMm = null } = {}) {
  const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
  return {
    folded: role === 'outer' ? true : role === 'inner' ? false : null,   // null: not known
    screen: role, screenBy: roleBy, screenKey: key,
    orientation: landscape ? 'landscape' : 'portrait',
    layout: rule, panel,
    // the crease in force: measured by her line, or assumed; mm from the left (sideways) or the top; null on a screen without one
    fold: crease ? { by: crease.by, f: Math.round(crease.f * 1e4) / 1e4, mm: r1(creaseMm), at: crease.at ?? null } : null,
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
