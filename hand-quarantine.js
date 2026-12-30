/* hand-quarantine.js — sheets that do not hold the letter they are filed under,
   and the choices made from them. Pure: no DOM, no storage, no imports. Read
   docs/hand-samples-and-sheets-plan.md first.

   THE SHEETS. The isolated forms asked for as lowercase a to j on Dec 24 were
   labelled so that the form's name ("form A", "form B") read as the thing to
   write. They hold capitals, an A or a B, and hardly any of the letters they are
   filed under (Eva, Dec 30). They are marked, never deleted, and nothing reads
   them as the letter: not her letters written alone, not the context classes,
   not the catalogue, not the chooser. `unusable` answers from the mark on the
   record or from the rule, so an old file is covered wherever it is read.

   THE CHOICES. A target-hand pick for one of those letters was judged on those
   sheets. A pick made since says what it was judged on (`source`); one for a to
   j that does not is from before, and is dropped: kept whole in `targetDropped`
   with the reason, and the letter is undecided again. */

export const MISFILED_LETTERS = 'abcdefghij';
export const MISFILED_DAY = [Date.UTC(2026, 11, 24), Date.UTC(2026, 11, 25, 12)];      // all of Dec 24 where she is; the labels were put right, and isolated capture ended, that day
export const MISFILED_WHY = 'the sheet does not hold the letter it is filed under: the form\'s name read as the letter to write';
export const DROPPED_WHY = 'it was chosen from sheets that do not hold this letter';

const isMisfiledLetter = (ch) => typeof ch === 'string' && ch.length === 1 && MISFILED_LETTERS.includes(ch);
function misfiled(sp) {
  const m = /^variants-([0-9a-f]+)-[A-Z]$/.exec(String(sp.promptId));
  return !!m && isMisfiledLetter(String.fromCodePoint(parseInt(m[1], 16))) && sp.createdAt >= MISFILED_DAY[0] && sp.createdAt < MISFILED_DAY[1];
}
/* Why a specimen may not be read as its letter, or null. */
export function unusable(sp) {
  if (!sp) return null;
  if (sp.unusable) return sp.unusable.why || MISFILED_WHY;
  return misfiled(sp) ? MISFILED_WHY : null;
}
/* The specimen with the mark on it (the same one where there is nothing to say, or it is there). */
export function marked(sp, now = Date.now()) { return sp && !sp.unusable && misfiled(sp) ? { ...sp, unusable: { why: MISFILED_WHY, at: now } } : sp; }

/* ------------------------------------------------------------- the choices */
const nameOf = (e) => `${e.letter}/${e.form ?? e.variant}/${e.date}`;
/* A pick from before: one of those letters, and nothing said about what it was judged on. */
export const isDroppedPick = (e) => !!e && isMisfiledLetter(e.letter) && !e.source;
/* Two lists of dropped choices as one, oldest first, each once. */
export function joinDropped(a = [], b = []) {
  return [...new Map([...(a || []), ...(b || [])].map((e) => [nameOf(e), e])).values()].sort((x, y) => (x.letter < y.letter ? -1 : x.letter > y.letter ? 1 : x.date < y.date ? -1 : 1));
}
/* settings → the same with those picks moved out of targetPicks into targetDropped; the very same object when there are none. */
export function dropPicks(settings, now = Date.now()) {
  const picks = Object.entries(settings.targetPicks || {}), gone = picks.filter(([ch, e]) => isDroppedPick({ ...e, letter: e && e.letter ? e.letter : ch }));
  if (!gone.length) return settings;
  const out = gone.map(([ch, e]) => ({ ...e, letter: ch, why: DROPPED_WHY, droppedAt: now }));
  return { ...settings, targetPicks: Object.fromEntries(picks.filter((x) => !gone.includes(x))), targetDropped: joinDropped(settings.targetDropped, out) };
}
/* The letters whose choice was dropped and has not been made again. */
export function toRedo(settings) {
  const picks = settings.targetPicks || {};
  return [...new Set((settings.targetDropped || []).map((e) => e.letter))].filter((ch) => !picks[ch]).sort();
}
