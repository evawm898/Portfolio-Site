/* ---------------------------------------------------
   yarn-texturing.js — the arithmetic behind stage 3 "From Spinneret to
   Texture" on the Yarn Characterization field note. Pure: no DOM.
   The DOM, the animations and the glossary tooltips are in
   yarn-texturing-ui.js; the gate is tools/verify-yarn-texturing.mjs.

   Two kinds of number live here, and the page says which is which:
     * catalogue numbers, quoted as published (the air-consumption
       constants, the pressure and overfeed windows), each with its page
       in the Heberlein Product Catalogue 07.26 — [HEB p.X];
     * illustrative models (nip density, chain alignment, loop size),
       shaped to the catalogue's stated ranges and rules but NOT fitted to
       any jet. They exist to make a cause and effect visible.
--------------------------------------------------- */

/* ---------- Diagram A: which station each process passes through ----------
   y = passes through it, o = optional / depends on the line, n = no.
   Redrawn from the idea of the catalogue's Fig. 1 [HEB p.2]; the cells
   are this page's own reading of the processes as stage 3 explains
   them, not a copy of the figure. */
export const MAP_STAGES = ['Spinning', 'Drawing', 'Texturing', 'Air interlacing', 'Winding'];

export const MAP_PROCESSES = [
  { id: 'POY',     name: 'Partially oriented yarn',      target: 'tex-spin',    cells: 'yonyy', note: 'spun fast and only partly drawn; interlaced on the spinning line and wound as feedstock' },
  { id: 'SDY/FDY', name: 'Spin-drawn / fully drawn',      target: 'tex-spin',    cells: 'yynyy', note: 'spinning and drawing in one line; comes off flat and finished' },
  { id: 'BCF',     name: 'Bulked continuous filament',    target: 'tex-spin',    cells: 'yyyyy', note: 'spin, draw, bulk and interlace in one line, for carpet' },
  { id: 'Staple',  name: 'Staple fibre',                  target: 'staple',      cells: 'yyynn', note: 'a tow is drawn, crimped and cut, not wound' },
  { id: 'ATY',     name: 'Air-textured yarn',             target: 'tex-aty',     cells: 'noyoy', note: 'overfed into an air jet that blows loops; a POY feed is drawn first' },
  { id: 'DTY',     name: 'Draw-textured yarn',            target: 'tex-dty',     cells: 'nyyyy', note: 'POY drawn and false-twisted in one zone, then intermingled' },
  { id: 'DT/DW',   name: 'Draw-twisting / draw-winding',  target: 'tex-spin',    cells: 'nynyy', note: 'POY drawn flat on a separate machine and interlaced' },
  { id: 'DSY',     name: 'Differential-shrinkage yarn',   target: 'tex-combine', cells: 'nonyy', note: 'a high-shrink and a low-shrink yarn commingled in a jet' },
  { id: 'AC',      name: 'Air covering',                  target: 'tex-ac',      cells: 'nnnyy', note: 'a stretched elastane core and a sheath yarn nipped together' },
];

/* ---------- air consumption: q = k × (p + 1) ----------
   Published per thread in m³/h at standard conditions (DIN 1343), p the
   overpressure in bar. These are the catalogue's own constants, one jet
   per channel diameter. */
export const AIR_JETS = [
  { d: 0.9, k: 0.376, jet: 'HP090A',  page: 7 },
  { d: 1.1, k: 0.562, jet: 'HP113A',  page: 7 },
  { d: 1.2, k: 0.669, jet: 'HP122A',  page: 7 },
  { d: 1.4, k: 0.911, jet: 'HP142A',  page: 7 },
  { d: 1.6, k: 1.190, jet: 'HP165A',  page: 7 },
  { d: 2.0, k: 1.859, jet: 'HP203A',  page: 7 },
  { d: 2.2, k: 2.250, jet: 'P331-2',  page: 40 },
  { d: 2.5, k: 2.905, jet: 'HP252A',  page: 7 },
];

/** m³/h of air per thread at overpressure p (bar). */
export function airPerThread(k, pBar) { return k * (pBar + 1); }

/** The area law the catalogue's constants follow: k ∝ d², anchored at 1.1 mm. */
export function kFromDiameter(dMm) { return 0.562 * (dMm / 1.1) ** 2; }

/** A whole machine, running non-stop for a year (8,760 h). */
export function airMachine(k, pBar, threads) {
  const perThread = airPerThread(k, pBar);
  const perHour = perThread * threads;
  return { perThread, perHour, perYear: perHour * 8760 };
}

/* ---------- interlacing: an ILLUSTRATIVE nip model ----------
   Shaped to the catalogue's draw-twist table [HEB p.39]: fine yarns
   (≤ 167 dtex) reach about 75 nips per metre with short nips; coarse
   yarns (≤ 2,400 dtex) get 30–40 with long nips. Pressure moves density
   and stability up together, and air use with them [HEB p.17]. */
export const NIP_PRESSURE = [1.5, 6];     // bar, the interlacing window [HEB p.10, 19]
export const NIP_COUNT = [50, 2400];      // dtex

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = t => Math.max(0, Math.min(1, t));

/** 0..1 position of a count on a log scale between 167 and 2,400 dtex. */
function countPos(dtex) { return clamp01(Math.log(dtex / 167) / Math.log(2400 / 167)); }
/** 0..1 position of a pressure inside the interlacing window. */
function pressurePos(p) { return clamp01((p - NIP_PRESSURE[0]) / (NIP_PRESSURE[1] - NIP_PRESSURE[0])); }

export function nipModel(pressureBar, countDtex) {
  const c = countPos(countDtex), f = pressurePos(pressureBar);
  const ceiling = lerp(75, 38, c);              // the best this count gets, nips/m
  const fpm = lerp(30, ceiling, f);              // lower pressure, fewer nips; never below the table's 30
  const nipMm = lerp(6, 16, c) * lerp(1.15, 0.85, f);   // coarse: longer; harder air: tighter
  const stability = lerp(0.25, 0.8, f) * lerp(1, 0.85, c); // median share holding at the pull test
  return { fpm, nipMm, stability, airRel: airPerThread(1, pressureBar) / airPerThread(1, NIP_PRESSURE[1]) };
}

/* ---------- drawing (Animation 1) ---------- */
/** A filament keeps its volume as it is drawn, so its diameter falls as 1/√DR. */
export function drawnDiameterRatio(dr) { return 1 / Math.sqrt(dr); }
/** Illustrative chain alignment: 0 a random coil, toward 1 lined up. */
export function chainAlignment(dr) { const s = Math.max(0, dr - 1); return s / (s + 0.9); }

/* ---------- crimp and buckling: one arc-length solver ----------
   y = A · sin(π · halves · x / span) over [0, span]. */
export function sineArcLength(A, span, halves) {
  const N = 240, k = Math.PI * halves / span;
  let s = 0;
  for (let i = 0; i <= N; i++) {
    const x = span * i / N;
    const dy = A * k * Math.cos(k * x);
    const w = (i === 0 || i === N) ? 1 : (i % 2 ? 4 : 2);
    s += w * Math.sqrt(1 + dy * dy);
  }
  return s * (span / N) / 3;
}

/** The amplitude that makes a sine of `halves` half-waves over `span` exactly `length` long. */
export function amplitudeFor(length, span, halves) {
  if (length <= span) return 0;
  let lo = 0, hi = length;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (sineArcLength(mid, span, halves) < length) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Crimp elongation in %, from the relaxed end-to-end length x0 to x. */
export function crimpElongation(x, x0) { return (x / x0 - 1) * 100; }

/* ---------- air texturing (Animation 5) ---------- */
export const ATY_OUT = 500;   // m/min delivery; ATY winds at roughly 400–1,200 [HEB p.48]

export function atyModel(overfeed) {     // overfeed as a fraction, 0..1
  return {
    vIn: ATY_OUT * (1 + overfeed),
    vOut: ATY_OUT,
    loopsPerUnit: overfeed <= 0 ? 0 : lerp(0.35, 1, clamp01(overfeed)), // relative
    loopSize: overfeed <= 0 ? 0 : lerp(0.25, 1, clamp01(overfeed)),     // relative
  };
}

/* ---------- a seeded random stream (deterministic drawings) ---------- */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
