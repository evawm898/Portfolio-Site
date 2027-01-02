/* hand-index.js — the letter list: one row for every letter cut out of her
   words, with no ink in it. Pure: no DOM, no storage. Read
   docs/hand-stem-and-height-plan.md.

   The full export holds every pen sample and passed 30 MB, more than can be
   handed over. Most questions about her letters ("how many T's stand before an
   h?") need none of it. This is the small file that answers those: which
   letter, in which word, at which place, after and before which class of
   letter (hand-context.js), and whether the cut is clean. tools/hand-target.mjs
   reads it. */

import { classBefore, classAfter } from './hand-coverage.js';
import { joinsOf } from './hand-context.js';
import { stemOf, downsOf, leanBetween } from './hand-stand.js';
import { STEM } from './hand-slant.js';
import { MID } from './hand-families.js';

export const INDEX_FORMAT = 'em-hand-letters';
export const INDEX_VERSION = 1;
export const COLUMNS = ['letter', 'word', 'at', 'entry', 'exit', 'clean', 'sheet', 'copy', 'lean', 'mid', 'along', 'downs', 'into', 'left'];
const NOTE = 'One row a letter cut from her words; no ink. at: its place in the word, from 0. entry: the class of the letter before, by how that is left ("start": none before). exit: the class of the letter after, by how that is entered ("end": none after). "none": that neighbour is not in a clean example yet, so it has no class; "any": too few words to class entries at all. The classes come from `into` and `left` of every clean row (hand-context.js). Classes are listed under `classes`. clean: 1 when nothing about the cut is in doubt; a 0 is not to be counted as an example. sheet: its place in `sheets`, and copy: which writing of the word on that sheet, from 0. lean: of its stem, in degrees from vertical, + to the right; null when it has none to read; `leanRead` names how it was measured (hand-stand.js STEM_DEFS). mid: the same stem by its middle half (`midRead`). along: its lean in five equal stretches, top to bottom. downs: the lean, by its middle half, of every stroke pulled down in the letter, in the order written. into: how this letter is entered from the one before, [how high the pen climbs before it turns, the direction it sets off in]; the direction is null unless the join came up from the baseline. left: how it is left for the one after, [height of the join, direction through it], or 0 when the pen was lifted. Heights in the word\'s own x-height from where it rests, directions in degrees, 0 to the right, 90 up; null where there is no such neighbour.';
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, whole = (d) => (d == null ? null : Math.round(d)), FIFTHS = [0, 1, 2, 3, 4];

const side = (s) => s.classes.map((c) => ({ id: c.id, letters: c.letters.join(''), capitals: (c.capitals || []).join(''), text: c.text }));
const joins = (g) => { const { into, left } = (g.rec.pieces || []).length ? joinsOf(g) : {}; return [into ? [r2(into.h), whole(into.dir)] : null, left ? (left.lift ? 0 : [r2(left.h), whole(left.dir)]) : null]; };
/* glyphs: hand-coverage.js { rec, sp }; cc: the classes; unitOf: a glyph's ink (only its lean is kept). */
export function letterIndex(glyphs, cc, unitOf, now) {
  const at = new Map(), sheets = [], rows = glyphs.filter((g) => !g.rec.why.includes('out')).map((g) => {
    if (!at.has(g.sp.id)) { at.set(g.sp.id, sheets.length); sheets.push(g.sp.id); }
    const { ch, word, i, rep, flagged } = g.rec, unit = unitOf(g), ink = unit && unit.strokes.map((s) => s.uv), stem = ink && stemOf(ink, ch, STEM);
    return [ch, word, i, classBefore(word, i, cc), classAfter(word, i, cc), flagged ? 0 : 1, at.get(g.sp.id), rep, ...(stem ? [r1(stem.lean), r1(stemOf(ink, ch, MID).lean), FIFTHS.map((k) => Math.round(leanBetween(stem.stems[0].pts, k / 5, (k + 1) / 5))), downsOf(ink).map((d) => Math.round(d.mid))] : [null, null, null, null]), ...joins(g)];
  });
  return { format: INDEX_FORMAT, version: INDEX_VERSION, exportedAt: new Date(now).toISOString(), note: NOTE, leanRead: STEM, midRead: MID, classes: { source: cc.source, exit: side(cc.exit), entry: side(cc.entry) }, sheets, columns: COLUMNS, rows };
}
/* As text, a row to a line: it can be read, and a line added. */
export function indexText(doc) {
  const { rows, ...head } = doc;
  return `${JSON.stringify(head).slice(0, -1)},"rows":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`;
}
/* The file back as what hand-slots.js counts: { glyphs: Map letter → [{ rec, sp, lean }], classes, leanRead }. A list from before Jan 1's second change does not say how its leans were measured: it was stem-1. */
export function readIndex(doc) {
  if (!doc || doc.format !== INDEX_FORMAT) throw new Error('not a letter list (em-hand-letters)');
  if (!(doc.version <= INDEX_VERSION)) throw new Error(`letter list version ${doc.version} is newer than this reader (${INDEX_VERSION})`);
  const back = (l) => { const classes = l.map((c) => ({ id: c.id, text: c.text, letters: [...c.letters], capitals: [...c.capitals] })); return { classes, of: new Map(classes.flatMap((c) => [...c.letters, ...c.capitals].map((ch) => [ch, c.id]))) }; };
  const col = Object.fromEntries(doc.columns.map((c, i) => [c, i])), glyphs = new Map();
  for (const r of doc.rows) {
    const ch = r[col.letter];
    if (!glyphs.has(ch)) glyphs.set(ch, []);
    glyphs.get(ch).push({ rec: { ch, word: r[col.word], i: r[col.at], rep: r[col.copy], flagged: !r[col.clean] }, sp: { id: doc.sheets[r[col.sheet]] }, lean: r[col.lean], mid: r[col.mid] ?? null, along: r[col.along] ?? null, downs: r[col.downs] ?? null });
  }
  return { glyphs, leanRead: doc.leanRead || 'stem-1', classes: { source: doc.classes.source, exit: back(doc.classes.exit), entry: back(doc.classes.entry) } };
}
