/* hand-capture.js — /hand capture mode: specimen prompts and the specimen
   export. Pure: no DOM, no storage (the page and tools/verify-hand.mjs both
   call it).

   WHAT CAPTURE IS FOR. The font. A specimen is a prompt written N times with no
   scoring at all: the raw samples, in the order the pen made them, are the
   whole point — stroke order and timing are what a scanned page can never give
   back. The export carries them untouched, plus DERIVED SVG paths that are the
   same raw polyline (one vertex per sample, never a curve, never thinned),
   converted to millimetres for a font tool to read.

   THE EXPORT SCHEMA is versioned (SPECIMEN_SCHEMA). Readers must refuse a
   newer version rather than half-read it. Version 2 (version 1 wrote a
   pressure column for every specimen, a constant one where the pen has no
   pressure sensing — the Apple Pencil (USB-C) has none):

   {
     checked: { written, accepted, corrected, checked, out, unseen, lettersMoved } — her word on the cuts, counted by
       written word (hand-fix.js saidReport; additive),
     format: 'em-hand-specimens', schemaVersion: 2, exportedAt (ISO),
     fields: ['x','y','t','pressure','tiltX','tiltY','twist'] — every column a
       specimen MAY carry; each specimen's own `fields` says which it does,
     units: { x, y, t, pressure, tiltX, tiltY, twist, svg } — what each means,
     rawStream: true | false — asked for with the raw pen stream; rawStreamLost: how many specimens had
       copies dropped before the stream was kept (additive),
     calibration: { pxPerMm, calibrated, xHeightMm, inkWidthMm, screenKey, screens } — the page's
       own at the export (`screens`: every screen measured, by key); NOT each specimen's,
     specimens: [{
       id, promptId, set, text, createdAt (ms epoch), timeOrigin (ms epoch of t = 0),
       variant: 'A' | 'B' | 'C' and form: 1 | 2 | 3 — only on an isolated form (set
         'variants'): the stored key and the form's number, the same thing twice
         (additive fields, so the schema stays 2),
       glyphs, cutVersion, cutModels — only on a word: its letters, cut apart, each with its
         pieces of the strokes below, its entry and exit vectors and whether the
         cut is flagged (the record is described in hand-cut.js; additive too). A failed
         repetition's letters have no pieces and null vectors. `by` 'her' on a letter: she cut or
         accepted that word. cutModels names what it was cut with,
       cuts — only on a word: her corrections, as hand-read.js holds them. On each: `how` 'accepted' (the page's
         cut, which she said is right) or 'corrected', the letters she `moved` and the cut `before` her; absent on
         one made before that was recorded. The letters carry it too: `by` 'her', `how` ('checked' where it was
         not recorded), `moved` true,
       repeats — pen samples the device sent twice, left out of `samples` (hand-samples.js),
       unusable: { why, at } — only on a sheet that does not hold the letter it is filed under,
       pressureSupported: true | false | null — did any stroke's pressure vary
         (hand-device.js); pressureInferred: true when the stored session
         predates the flag and it was read from its samples,
       sampleRateHz — measured from this specimen's samples (null if too few),
       fields — the columns of THIS specimen's samples: pressure is ABSENT
         unless pressureSupported is true (a dead column that looks like data is
         worse than an absent one),
       device: { userAgent, dpr, coalescedSupported },
       surface: { xh (px), baselines (px), cssWidth, cssHeight, pxPerMm },
       scale: { key, pxPerMm, source, from, at } — the screen it was written on and where its
         scale came from: 'measured' there, 'borrowed' from another (`from`), a 'guess', or 'unknown';
         `inferred: true` when an older record was worked out (hand-device.js calibrationOf); `later:
         true` when the screen was measured after this was written on it (`writtenAt`, the scale it
         was ruled by, so its xHeightMm is what the ruling really was). The
         millimetres below are pxPerMm's: only as good as that source,
       config — the layout it was written in, as stored,
       strokes: [{ order, pointerType, t0, t1, sampleCount, samples: [[…one row per sample, as `fields`], …],
         rawSamples — with rawStream, on a stroke that had copies: the stream as it came }],
       repetitions: [{
         index, row, strokes: [order, …]   (drawn order),
         svg: { unit: 'mm', viewBox: 'x y w h', baseline: 0, xHeightMm,
                paths: [{ stroke: order, d: 'M x y L x y …' }] }
       }]
     }]
   }

   `strokes` is AUTHORITATIVE. `repetitions` is derived (a word's by hand-read.js, everything
   else by the segmentation the scoring uses) and can be
   wrong for a mark made of side-by-side pieces (a double quote) — the raw
   strokes and their order are always there to regroup. SVG coordinates are in
   millimetres from the repetition's left edge (x) and its row's baseline (y,
   DOWN, as SVG draws: an ascender is negative, a descender positive). */

import { segment, unitsOf, distinguishability } from './hand-score.js';
import { FIELDS } from './hand-score.js';
import { isWordSpecimen, isCurrentCut, withCuts, wordReps } from './hand-cut.js';
import { parseWordId } from './hand-coverage.js';
import { rejoinDots } from './hand-context.js';
import { withoutRepeats, rawOf, rawKept } from './hand-samples.js';
import { saidReport, howOf } from './hand-fix.js';
import { correctionOf } from './hand-read.js';
import { marked } from './hand-quarantine.js';
import { pressureSupport, sampleRate, PRESSURE, calibrationOf } from './hand-device.js';

export const SPECIMEN_FORMAT = 'em-hand-specimens';
export const SPECIMEN_SCHEMA = 2;
/* The columns a specimen without pressure sensing carries. */
export const FIELDS_NO_PRESSURE = FIELDS.filter((f) => f !== 'pressure');
export const SPECIMEN_REPS = 6;

/* CAPTURE IS WHOLE WORDS (Eva, Dec 24; docs/hand-words-plan.md): the words are
   chosen by hand-coverage.js, and their prompts are `word-<text>`. The sets
   below are what was captured before that. Those marked `open` are not letters
   (figures, punctuation, her ampersand and signature) and can still be written;
   the rest are kept as the no-context reference and asked for no more.

   The prompt sets. Data: edit freely. A prompt id is stable (it keys the stored
   specimens), so rename the text, never the id. They mirror the three paper
   specimen sheets (Eva, Dec 4): the isolated letters are the easy half; the
   join contexts, the word endings and capital-into-lowercase are where the font
   lives. A confusable prompt names its PARTNER prompts (`pair`), and the
   capture page reads each pair with L7's own distinguishability. The signature
   prompt is cut at wide gaps, as L9 cuts it (`scoring: 'signature'`). */
const chars = (set, s, reps = SPECIMEN_REPS) => s.split('').map((c) => ({ id: `${set}-${c.codePointAt(0).toString(16)}`, set, text: c, reps }));
const words = (set, list, reps = 4) => list.map((w) => ({ id: `${set}-${w.toLowerCase()}`, set, text: w, reps }));
const CONFUSABLE = [['rn', 'm'], ['cl', 'd'], ['vv', 'w'], ['ri', 'n'], ['ii', 'n']];
const confusables = () => {
  const order = [];
  for (const pr of CONFUSABLE) for (const t of pr) if (!order.includes(t)) order.push(t);
  return order.map((t) => ({ id: `pairs-${t}`, set: 'pairs', text: t, reps: SPECIMEN_REPS,
    pair: CONFUSABLE.filter((pr) => pr.includes(t)).map((pr) => `pairs-${pr[0] === t ? pr[1] : pr[0]}`) }));
};
export const SPECIMEN_SETS = [
  { id: 'lower', title: 'Lowercase', prompts: chars('lower', 'abcdefghijklmnopqrstuvwxyz') },
  { id: 'upper', title: 'Capitals', prompts: chars('upper', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') },
  { id: 'figures', title: 'Figures', open: true, prompts: chars('figures', '0123456789') },
  { id: 'punct', title: 'Punctuation', open: true, prompts: chars('punct', '.,;:!?\'"-()&@/') },
  { id: 'words', title: 'Words (joins and spacing)', prompts: [
    'the', 'and', 'minimum', 'hand', 'sphinx', 'quartz', 'judge', 'vow', 'black', 'jumps',
  ].map((w) => ({ id: `words-${w}`, set: 'words', text: w, reps: 4 })) },
  { id: 'joins', title: 'Join contexts', prompts: words('joins', ['th', 'ch', 'sh', 'wh', 'ph', 'gh', 'ck', 'ng', 'nk', 'qu', 'fi', 'fl', 'ff', 'ffi', 'ti', 'ci', 'si'], SPECIMEN_REPS) },
  { id: 'pairs', title: 'Confusable pairs', prompts: confusables() },
  { id: 'endings', title: 'Word endings', prompts: words('endings', ['time', 'ones', 'many', 'hand', 'most', 'work', 'very', 'going', 'well', 'after', 'under', 'half']) },
  { id: 'caps', title: 'Capital into lowercase', prompts: words('caps', ['Th', 'Wh', 'Ch', 'Sh', 'Ph', 'London', 'Paris', 'Monday', 'January', 'Kyoto', 'Quebec'], SPECIMEN_REPS) },
  { id: 'marks', title: 'Your ampersand and signature', open: true, prompts: [
    { id: 'marks-amp', set: 'marks', text: '&', reps: 8 },
    { id: 'marks-signature', set: 'marks', text: 'your signature', reps: 8, scoring: 'signature' },
  ] },
];
export function findPrompt(id) {
  for (const s of SPECIMEN_SETS) { const p = s.prompts.find((x) => x.id === id); if (p) return p; }
  return parseWordId(id);
}
/* Can this prompt still be asked for: a word, or a mark that is not a letter. */
export function isOpenPrompt(p) { return p.set === 'word' || SPECIMEN_SETS.some((s) => s.open && s.id === p.set); }
/* The next open mark in sheet order (a word's next is its session's, the page's own). */
export function nextPrompt(id) {
  const all = SPECIMEN_SETS.filter((s) => s.open).flatMap((s) => s.prompts);
  const i = all.findIndex((p) => p.id === id);
  return i >= 0 && i + 1 < all.length ? all[i + 1] : null;
}
/* A prompt as the segmenter reads it: one character is a letter, more a word. */
export function promptDrill(p) {
  return { kind: p.text.length > 1 && !p.scoring ? 'word' : 'letter', text: p.text, reps: p.reps, ...(p.scoring ? { scoring: p.scoring } : {}) };
}
/* A stored specimen's repetitions, by the scoring's own segmentation. */
export function specimenUnits(sp) {
  const p = findPrompt(sp.promptId) || { text: sp.text, reps: sp.repsAsked };
  const drill = promptDrill(p);
  return rejoinDots(unitsOf(segment(sp.strokes, { xh: sp.surface.xh, baselines: sp.surface.baselines }, drill), drill), p.text);
}
/* The confusable pairs read from the latest specimen of each side, with L7's
   distinguishability: { a, b, state: 'missing' | 'few' | 'distinct' | 'same', r }. */
export function pairReadout(specimens) {
  const latest = new Map();
  for (const sp of specimens) { const cur = latest.get(sp.promptId); if (!cur || sp.createdAt > cur.createdAt) latest.set(sp.promptId, sp); }
  return CONFUSABLE.map(([a, b]) => {
    const A = latest.get(`pairs-${a}`), B = latest.get(`pairs-${b}`);
    if (!A || !B) return { a, b, state: 'missing', missing: [A ? null : a, B ? null : b].filter(Boolean) };
    const r = distinguishability(specimenUnits(A), specimenUnits(B));
    if (!r) return { a, b, state: 'few' };
    return { a, b, state: r.distinct ? 'distinct' : 'same', r };
  });
}

const r3 = (x) => Math.round(x * 1000) / 1000;
/* The raw polyline as SVG path data: M at the first sample, L at every other.
   One vertex per sample — the same polyline the page draws. */
export function svgPathOf(samples, toLocal) {
  let d = '';
  for (let i = 0; i < samples.length; i++) {
    const [x, y] = toLocal(samples[i]);
    d += `${i ? ' L' : 'M'} ${r3(x)} ${r3(y)}`;
  }
  return d;
}

/* A word's cut as exported: the stored one, or cut now where it is stale and there are models. */
function cutOf(sp, models) {
  if (!isWordSpecimen(sp)) return {};
  const c = isCurrentCut(sp, models) || !models ? sp : withCuts(sp, models);
  // an older mark says only that she checked it: what is known of which it was, is said
  const how = (g) => { const mine = g.by === 'her' && (!g.how || g.how === 'checked') && wordReps(sp)[g.rep] && correctionOf(sp, wordReps(sp)[g.rep]); return mine ? { ...g, how: howOf(mine, sp.cuts) } : g; };
  return { ...(Array.isArray(c.glyphs) ? { cutVersion: c.cutVersion, cutModels: c.cutModels || null, glyphs: c.glyphs.map(how) } : {}), ...(sp.cuts && sp.cuts.length ? { cuts: sp.cuts } : {}) };
}
/* One stored specimen → its export record. */
export function specimenRecord(stored, calibrations = {}, models = null, raw = false) {
  const sp = marked(withoutRepeats(stored));
  // the session's own flag; a session stored before the flag existed is read
  // from its samples, by the same rule, and says so
  const inferred = typeof sp.pressureSupported !== 'boolean';
  const pressure = inferred ? pressureSupport(sp.strokes).supported : sp.pressureSupported;
  const keep = pressure === true;
  const columns = (l) => (keep ? l : l.map((q) => q.filter((_, k) => k !== PRESSURE)));
  const strokes = sp.strokes.map((s, i) => ({
    order: i, pointerType: s.pointerType,
    t0: s.samples.length ? s.samples[0][2] : null,
    t1: s.samples.length ? s.samples[s.samples.length - 1][2] : null,
    sampleCount: s.samples.length,
    samples: columns(s.samples), ...(raw && rawOf(s) !== s.samples ? { rawSamples: columns(rawOf(s)) } : {}),
  }));
  const rate = sampleRate(sp.strokes).hz;
  const geom = { xh: sp.surface.xh, baselines: sp.surface.baselines };
  const scale = calibrationOf(sp, calibrations), ppm = scale.later ? scale.pxPerMm : sp.surface.pxPerMm;
  const drill = promptDrill(findPrompt(sp.promptId) || { text: sp.text, reps: sp.repsAsked });
  const seg = isWordSpecimen(sp) ? { reps: wordReps(sp) } : segment(sp.strokes, geom, drill);
  const reps = (drill.kind === 'word' ? seg.reps.map((r) => ({ row: r.row, strokes: r.strokes })) : unitsOf(seg, drill))
    .map((u, index) => {
      const orders = u.strokes.map((s) => s.index).sort((a, b) => a - b);
      const base = geom.baselines[u.row];
      let left = Infinity;
      for (const o of orders) for (const q of sp.strokes[o].samples) if (q[0] < left) left = q[0];
      const toLocal = (q) => [(q[0] - left) / ppm, (q[1] - base) / ppm];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const paths = orders.map((o) => {
        for (const q of sp.strokes[o].samples) {
          const [x, y] = toLocal(q);
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        return { stroke: o, d: svgPathOf(sp.strokes[o].samples, toLocal) };
      });
      const pad = 0.5;
      return {
        index, row: u.row, strokes: orders,
        svg: { unit: 'mm', viewBox: `${r3(x0 - pad)} ${r3(y0 - pad)} ${r3(x1 - x0 + 2 * pad)} ${r3(y1 - y0 + 2 * pad)}`, baseline: 0,
          xHeightMm: r3(geom.xh / ppm), paths },
      };
    });
  return {
    id: sp.id, promptId: sp.promptId, set: sp.set, text: sp.text, ...(sp.variant ? { variant: sp.variant, form: 'ABC'.indexOf(sp.variant) + 1 } : {}), createdAt: sp.createdAt, timeOrigin: sp.timeOrigin,
    repeats: sp.repeats || 0, ...(sp.unusable ? { unusable: sp.unusable } : {}),
    pressureSupported: pressure, ...(inferred ? { pressureInferred: true } : {}),
    sampleRateHz: rate == null ? null : Math.round(rate * 10) / 10,
    fields: keep ? FIELDS : FIELDS_NO_PRESSURE,
    scale, ...(sp.config ? { config: sp.config } : {}),
    device: sp.device, surface: { xh: geom.xh, baselines: geom.baselines, cssWidth: sp.surface.cssWidth, cssHeight: sp.surface.cssHeight, pxPerMm: ppm },
    strokes, repetitions: reps, ...cutOf(sp, models),
  };
}

export function specimenExport(specimens, settings, now = new Date(), models = null) {
  const raw = !!settings.exportRaw;
  return {
    format: SPECIMEN_FORMAT,
    schemaVersion: SPECIMEN_SCHEMA,
    exportedAt: now.toISOString(),
    rawStream: raw, ...(raw ? { rawStreamLost: specimens.filter((sp) => !rawKept(sp)).length } : {}),
    fields: FIELDS,
    units: {
      x: 'CSS px of the writing surface, from its left edge', y: 'CSS px, from its top, DOWN',
      t: 'ms since timeOrigin (performance.now() at capture)', pressure: '0..1; only in a specimen whose fields list it (pressureSupported true)',
      tiltX: 'degrees', tiltY: 'degrees', twist: 'degrees',
      svg: 'mm; x from the repetition\'s left edge, y from its row\'s baseline, DOWN; one vertex per raw sample',
    },
    calibration: { pxPerMm: settings.pxPerMm, calibrated: !!settings.calibrated, xHeightMm: settings.xHeightMm, inkWidthMm: settings.inkWidthMm,
      screenKey: settings.screenKey || null, screens: settings.calibrations || {} },
    count: specimens.length,
    checked: saidReport(specimens),
    specimens: [...specimens].sort((a, b) => a.createdAt - b.createdAt).map((sp) => specimenRecord(sp, settings.calibrations || {}, models, raw)),
  };
}

/* Read a specimen export back (for a future re-import or a font tool's own
   check): refuse a newer schema whole. */
export function readSpecimenExport(doc) {
  if (!doc || doc.format !== SPECIMEN_FORMAT) throw new Error('not a /hand specimen export');
  if (!(doc.schemaVersion <= SPECIMEN_SCHEMA)) throw new Error(`specimen schema ${doc.schemaVersion} is newer than this reader (${SPECIMEN_SCHEMA})`);
  return doc;
}
