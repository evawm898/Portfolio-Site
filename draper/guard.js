/* draper/guard.js — when a project should be saved to a file again, and the words for it. Pure: no DOM, no storage, no clock
   of its own (the time is handed in).

   A project lives in this browser, and a browser may clear it (Safari does, after about a week without a visit). The only
   copy that is safe is a project file. So the page writes down what was last saved to a file, and asks for a new one when
   much has changed since or the file has grown old.

     record  { at, stamp, steps, block }   what was saved last: when (ms), a stamp of the project, its step count, its block version.
                                           A bare text is a stamp alone, from before the time was written down.
     now     { t, stamp, steps, block, touched }   the project as it stands (see facts) */
export const PROMPT_STEPS = 10;   // this many steps since the last file: ask
export const PROMPT_DAYS = 3;     // the last file is older than this, and the project has changed: ask
export const AGAIN_STEPS = 5;     // after "not now", ask again once this many more steps are done (or the block is corrected)
export const DAY_MS = 86400000;

const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/* The project as the guard sees it. `stamp` is any text that changes when the project does. */
export function facts(pr, stamp, t) {
  const steps = pr.steps.length + (pr.draft ? pr.draft.steps.length : 0);
  return { t, stamp, steps, block: pr.block.version, touched: steps > 0 || !!pr.draft || pr.references.length > 0 || pr.cards.length > 0 || !!pr.notes || pr.block.version > 1 };
}
export const record = (now) => ({ at: now.t, stamp: now.stamp, steps: now.steps, block: now.block });
/* What has happened since the record: { never, changed, steps, block, age }. age is ms, or null when it was not written down. */
export function since(rec, now) {
  const r = typeof rec === 'string' ? { stamp: rec } : rec;
  if (!r) return { never: true, changed: now.touched, steps: now.steps, block: now.block > 1, age: null };
  const changed = r.stamp !== now.stamp;
  return { never: false, changed, steps: changed && Number.isFinite(r.steps) ? Math.max(0, now.steps - r.steps) : 0, block: changed && Number.isFinite(r.block) && now.block > r.block, age: Number.isFinite(r.at) ? Math.max(0, now.t - r.at) : null };
}
/* "3 days ago" */
export function ago(ms) {
  const min = Math.floor(ms / 60000), hours = Math.floor(ms / 3600000), days = Math.floor(ms / DAY_MS);
  return min < 1 ? 'just now' : min < 60 ? `${many(min, 'minute')} ago` : hours < 24 ? `${many(hours, 'hour')} ago` : `${many(days, 'day')} ago`;
}
/* One line for the panel. */
export function exportedLine(rec, now) {
  const s = since(rec, now); if (s.never) return 'Never saved to a file.';
  const when = s.age === null ? 'Saved to a file before, the day was not written down' : `Last saved to a file: ${ago(s.age)}`;
  return !s.changed ? `${when}. The file is up to date.` : s.steps > 0 ? `${when}, ${many(s.steps, 'step')} since.` : `${when}, changed since.`;
}
/* Why a file should be saved now, or ''. */
export function due(rec, now) {
  const s = since(rec, now), file = s.never ? 'and the project is in no file' : 'since the last project file'; if (!s.changed) return '';
  if (s.block) return `The block was corrected ${file}.`;
  if (s.steps >= PROMPT_STEPS) return `${many(s.steps, 'step')} ${file}.`;
  if (s.age !== null && s.age > PROMPT_DAYS * DAY_MS) return `The last project file is ${many(Math.floor(s.age / DAY_MS), 'day')} old and the project has changed.`;
  return '';
}
/* The same, unless it was put off (`later` is the facts at the moment of "not now") and little has been done since. */
export function ask(rec, now, later = null) {
  const why = due(rec, now); if (!why || !later) return why;
  return now.steps >= later.steps + AGAIN_STEPS || now.block > later.block ? why : '';
}
/* What the browser has said about keeping the page's data: true (it will), false (it may clear it), null (it does not say). */
export function keptWords(promised) {
  return promised === true ? 'This browser has agreed not to clear it.' : promised === false ? 'This browser may clear it: Safari clears a page that has not been opened for about a week. Keep a project file.' : 'This browser does not say whether it may clear it. Keep a project file.';
}
export const READ_ONLY = 'This project is open in another tab. This tab is read-only.';
export const FREED = 'The other tab has closed. This tab is still read-only.';
