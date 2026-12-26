/* draper/project.js — a project: one design and everything that belongs to it. Pure: no DOM, no storage.

     { format: 'draper-project', version: 1, id, name, notes, source?,
       references: [{ id, name, text, image?: { type, w, h, data } }],   what the design is after: a picture, a description, or both
       cards: [{ role, card }],                                          fabric cards, whole (docs/fabric-card.md)
       block: { id, name, version, pattern, past: [{ version, pattern }] },
       steps: [{ op, … }],                                               the design: done in order on block.pattern (draper/steps.js)
       draft?: { steps } }                                               a correction of the block, not yet finished

   The pattern on the table is never stored: it is always the steps done on the block. So a corrected block gives every design
   made on it again. On the device a picture's bytes are kept beside the project (draper/store.js); in a file they are inside. */
import * as M from './model.js';
import { OPS, replay } from './steps.js';
import { readCard } from './sim/card.js';

export const FORMAT = 'draper-project', VERSION = 1, SUFFIX = '.draper-project.json';
export const ROLES = ['main', 'overlay', 'lining', 'toile', 'other'];
const fail = (m) => { throw new M.DraperError(m); };
export const newId = (kind = 'p') => `${kind}-${Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => (b % 36).toString(36)).join('')}`;

export const newBlock = (pattern, name = pattern.name || 'Untitled') => ({ id: newId('b'), name, version: 1, pattern: M.clone(pattern), past: [] });
export const newProject = (block, name = block.name) => ({ format: FORMAT, version: VERSION, id: newId(), name, notes: '', references: [], cards: [], block: M.clone(block), steps: [] });
/* The steps being added to now, and the pattern they start from. While the block is being corrected, that is the block's own. */
export const line = (pr) => (pr.draft ? pr.draft.steps : pr.steps);
export const table = (pr) => replay(pr.block.pattern, line(pr));
export const untouched = (pr) => !pr.steps.length && !pr.draft && !pr.references.length && !pr.cards.length && !pr.notes && pr.block.version === 1;

/* The fabric card a piece is cut from: the card whose role is the piece's `fabric`, else the main one. null when the project has neither. */
export const cardFor = (pr, piece) => { const c = (pr.cards || []).find((k) => k.role === (piece.fabric || 'main')) || (pr.cards || []).find((k) => k.role === 'main'); return c ? c.card : null; };
/* Things a project keeps beside its block, steps, cards and references. Each belongs to one module, and none is needed to read the file:
     stock     { [role]: { width_cm, length_cm, nap, … } }   the cloth on hand            draper/nest.js
     choices   [{ id, question, choice, options, at }]        design reads and taste calls  draper/rules.js
     fittings  [{ id, date, … corrections }]                  what a muslin showed          draper/fit.js
     exported  { at, stamp }                                  the last file saved           draper/store.js */

/* ------------------------------------------------------------ choices and the notes that record them */
/* A taste choice is written into the list of steps as a `note` step (draper/make.js), so the history says what was chosen, and
   undo takes it back. `choices` is what stands now, worked out from those notes:
     an entry made through a note carries step: true and stands only while a note still says so;
     the last note about a question gives its choice; the choice "-" means it was taken back;
     an entry no note speaks of (a design read, or one from before notes were written) stays as it is.
   Returns the new list, or undefined when there is nothing to keep. */
export const TAKEN_BACK = '-';
export const noteStep = (about, choice, text) => ({ op: 'note', text: String(text).replace(/\s+/g, ' ').trim(), about, choice });
export function settleChoices(pr) {
  const last = new Map(); for (const s of [...(pr.steps || []), ...((pr.draft && pr.draft.steps) || [])]) if (s.op === 'note' && s.about && s.choice !== undefined) last.set(s.about, s);
  const had = Array.isArray(pr.choices) ? pr.choices : []; if (!had.length && !last.size) return undefined; const out = [];
  for (const c of had) { const n = last.get(c.id); if (!n) { if (!c.step) out.push(c); } else if (n.choice !== TAKEN_BACK) out.push(c.choice === n.choice && c.step ? c : { ...c, choice: n.choice, step: true }); }
  for (const [about, n] of last) if (n.choice !== TAKEN_BACK && !out.some((c) => c.id === about)) out.push({ id: about, question: n.text, choice: n.choice, step: true });
  return out;
}
/* The choices with this one marked as made through a note. */
export const viaNote = (choices, id) => choices.map((c) => (c.id === id ? { ...c, step: true } : c));

/* ------------------------------------------------------------ correcting the block */
export const beginCorrection = (pr) => { pr.draft = { steps: [] }; };
export const dropCorrection = (pr) => { delete pr.draft; };
/* The corrected block becomes the next version; the one before it is kept. Returns the block, to give to every other design on it. */
export function finishCorrection(pr) {
  const { pattern, log } = replay(pr.block.pattern, pr.draft.steps), bad = log.find((l) => !l.ok); if (bad) fail(`One step of the correction could not be done: ${bad.error}`);
  const b = pr.block; pr.block = { ...b, version: b.version + 1, pattern, past: [...b.past, { version: b.version, pattern: b.pattern }] }; delete pr.draft; return pr.block;
}
/* Put a design on another version of its block. Its steps stay as they were; what they give is worked out again.
   Returns { ok, lines }: what no longer works, in words. */
export function rebase(pr, block) {
  const before = replay(pr.block.pattern, pr.steps); pr.block = M.clone(block); const after = replay(pr.block.pattern, pr.steps), lines = [];
  after.log.forEach((l, i) => { const was = before.log[i]; if (!l.ok && was.ok) lines.push(`Step ${i + 1} can no longer be done: ${l.error}`); else if (l.ok && l.broken.length > was.broken.length) lines.push(`Step ${i + 1} now breaks ${[...new Set(l.broken.map((b) => M.label(b.seam)))].join(', ')}.`); });
  const cover = pr.steps.findLastIndex((s) => s.op === 'replace'); if (cover >= 0) lines.push(`Step ${cover + 1} put in a whole new pattern, so nothing of the block comes through it.`);
  return { ok: !lines.length, lines };
}

/* ------------------------------------------------------------ reading and writing */
const text = (v) => typeof v === 'string', ID = /^[\w-]{1,60}$/;
export function validate(pr) {
  const bad = [], E = (m) => bad.push(m);
  if (!pr || typeof pr !== 'object' || pr.format !== FORMAT) return ['This is not a draper project.'];
  if (!(pr.version >= 1)) E('version is missing.'); else if (pr.version > VERSION) return [`This project is version ${pr.version}; this page reads version ${VERSION}.`];
  if (!text(pr.id) || !ID.test(pr.id)) E('id is missing.'); if (!text(pr.name)) E('name is missing.'); if (!text(pr.notes)) E('notes must be text.');
  const pat = (p, what) => { const { errors } = M.validate(p); if (errors.length) E(`${what}: ${errors[0]}`); };
  const steps = (l, what) => { if (!Array.isArray(l)) return E(`${what} must be a list.`); l.forEach((s, i) => { if (!s || !Object.hasOwn(OPS, s.op)) E(`${what}, step ${i + 1}: there is no operation "${s && s.op}".`); }); return 0; };
  const b = pr.block; if (!b || typeof b !== 'object') E('block is missing.'); else { if (!text(b.id) || !ID.test(b.id) || !text(b.name) || !(Number.isInteger(b.version) && b.version > 0)) E('block needs an id, a name and a version.'); pat(b.pattern, 'The block'); if (!Array.isArray(b.past)) E('block.past must be a list.'); else b.past.forEach((p) => pat(p && p.pattern, `Block version ${p && p.version}`)); }
  steps(pr.steps, 'steps'); if (pr.draft) steps(pr.draft.steps, 'draft.steps');
  if (!Array.isArray(pr.references)) E('references must be a list.'); else { const ids = new Set(); pr.references.forEach((r, i) => { if (!r || !text(r.id) || !ID.test(r.id) || ids.has(r.id)) return E(`Reference ${i + 1} needs an id of its own.`); ids.add(r.id); if (!text(r.name) || !text(r.text)) E(`Reference ${i + 1} needs a name and a text.`); if (r.image && !(/^image\/(jpeg|png|webp)$/.test(r.image.type) && r.image.w > 0 && r.image.h > 0)) E(`Reference ${i + 1}: the picture is not one this page reads.`); return 0; }); }
  if (!Array.isArray(pr.cards)) E('cards must be a list.'); else pr.cards.forEach((c, i) => { try { readCard(c && c.card); } catch (e) { E(`Fabric card ${i + 1}: ${e.message}`); } if (!c || !ROLES.includes(c.role)) E(`Fabric card ${i + 1}: role is one of ${ROLES.join(', ')}.`); });
  return bad;
}
const CHUNK = 0x8000;
export const toBase64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK)); return btoa(s); };
export const fromBase64 = (t) => { let s; try { s = atob(t); } catch { return fail('A picture in the file is damaged.'); } return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
/* The whole project as one text. images: Map of reference id -> bytes. */
export function write(pr, images = new Map()) {
  const refs = pr.references.map((r) => { if (!r.image) return r; const b = images.get(r.id); if (!b) fail(`The picture "${r.name}" is not here, so the file would be incomplete.`); return { ...r, image: { ...r.image, data: toBase64(b) } }; });
  return `${JSON.stringify({ ...pr, references: refs }, null, 1)}\n`;
}
/* { project, images }. Refuses the file if anything in it is wrong; never fills a gap with a guess. */
export function read(source) {
  let pr; try { pr = JSON.parse(source); } catch (e) { fail(`The file is not whole: ${e.message}`); }
  const bad = validate(pr); if (bad.length) fail(bad.slice(0, 6).join('\n'));
  const images = new Map(); for (const r of pr.references) if (r.image) { if (!text(r.image.data)) fail(`The picture "${r.name}" is missing from the file.`); images.set(r.id, fromBase64(r.image.data)); delete r.image.data; }
  return { project: pr, images };
}
