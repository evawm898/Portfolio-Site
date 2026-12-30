/* hand-rescore.js — the one rescore event when the scoring version moves.
   Pure: no DOM, no storage (the page and tools/verify-hand.mjs both call it).

   Eva's ruling (Dec 4): when the engine changes, every stored attempt that
   still holds its raw samples is RESCORED under the current version, so one
   ruler measures the whole record; the first scores it was recorded with are
   KEPT on the attempt (`rescored`: [{ from, at, scores }], oldest first), so the
   seam stays visible (the progress charts draw it) and nothing is lost. An
   attempt with nothing to rescore from (no strokes, or a drill this page no
   longer knows) is left as it was and stays apart under its own version.

   The importer never re-stamps an attempt (hand-store.js): it stores what the
   file holds, and this event — run by the page after an import as after a
   load — is the one place a stored attempt's version moves. */

import { scoreAttempt, SCORING_VERSION, SIG_CALIBRATION_REPS } from './hand-score.js';
import { findDrill } from './hand-lessons.js';
import { versionOf } from './hand-store.js';
import { withoutRepeats } from './hand-samples.js';

/* The drill an attempt was written for: its lesson and drill ids, else its
   drill key, else what the attempt itself records (text, kind, reps). */
export function drillOf(a) {
  const [lk, dk] = String(a.drillKey || '').split('/');
  const d = findDrill(a.lessonId || lk, a.drillId || dk);
  if (d) return d;
  return a.text ? { kind: a.kind || 'letter', text: a.text, reps: a.repsAsked } : null;
}
/* The drill as it was scored: a signature carries the limit it was written
   against (none while calibrating). */
export function scoredDrill(drill, a, fallbackLimitMs = null) {
  if (drill.scoring !== 'signature') return drill;
  if (a.calibration) return { ...drill, reps: SIG_CALIBRATION_REPS, timeLimitMs: Infinity };
  return { ...drill, timeLimitMs: a.timeLimitMs || fallbackLimitMs || Infinity };
}
/* What an attempt stores of a result (the save and the rescore share it). */
export function scoresOf(result) {
  return {
    headline: result.headline,
    units: result.units.length,
    metrics: Object.fromEntries(Object.entries(result.metrics).map(([k, m]) => [k, { score: m.score, value: m.value }])),
    ...(result.bar ? { bar: { n: result.bar.n, through: result.bar.through, ticks: result.bar.ticks } } : {}),
  };
}
export function canRescore(a) {
  return !!(a && Array.isArray(a.strokes) && a.strokes.some((s) => s && s.samples && s.samples.length) &&
    a.surface && Array.isArray(a.surface.baselines) && Number.isFinite(a.surface.xh) && drillOf(a));
}
export function needsRescore(a, current = SCORING_VERSION) {
  return versionOf(a) < current && canRescore(a);
}
export function rescoreAttempt(stored, { current = SCORING_VERSION, now = Date.now(), fallbackLimitMs = null } = {}) {
  const a = withoutRepeats(stored);
  const r = scoreAttempt(a.strokes, { xh: a.surface.xh, baselines: a.surface.baselines }, scoredDrill(drillOf(a), a, fallbackLimitMs));
  if (r.version !== current) throw new Error(`the engine is v${r.version}, asked to rescore to v${current}`);
  return { ...a, scoringVersion: r.version, scores: scoresOf(r), rescored: [...(a.rescored || []), { from: versionOf(a), at: now, scores: a.scores }] };
}
/* Every attempt that needs it, rescored (a new list; the rest unchanged). */
export function rescoreAll(attempts, opts = {}) {
  const current = opts.current ?? SCORING_VERSION;
  const changed = [];
  const out = attempts.map((a) => { if (!needsRescore(a, current)) return a; const b = rescoreAttempt(a, opts); changed.push(b); return b; });
  return { attempts: out, changed };
}
