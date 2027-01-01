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
import { stemOf } from './hand-stand.js';

export const INDEX_FORMAT = 'em-hand-letters';
export const INDEX_VERSION = 1;
export const COLUMNS = ['letter', 'word', 'at', 'entry', 'exit', 'clean', 'sheet', 'copy', 'lean'];
const NOTE = 'One row a letter cut from her words; no ink. at: its place in the word, from 0. entry: the class of the letter before, by how that is left ("start": none before). exit: the class of the letter after, by how that is entered ("end": none after). "none": that neighbour was never written alone, so it has no class; "any": no entry was measured. Classes are listed under `classes`. clean: 1 when nothing about the cut is in doubt; a 0 is not to be counted as an example. sheet: its place in `sheets`, and copy: which writing of the word on that sheet, from 0. lean: of its stem, in degrees from vertical, + to the right; null when it has none to read.';

const side = (s) => s.classes.map((c) => ({ id: c.id, letters: c.letters.join(''), capitals: (c.capitals || []).join(''), text: c.text }));
/* glyphs: hand-coverage.js { rec, sp }; cc: the classes; unitOf: a glyph's ink (only its lean is kept). */
export function letterIndex(glyphs, cc, unitOf, now) {
  const at = new Map(), sheets = [], rows = glyphs.filter((g) => !g.rec.why.includes('out')).map((g) => {
    if (!at.has(g.sp.id)) { at.set(g.sp.id, sheets.length); sheets.push(g.sp.id); }
    const { ch, word, i, rep, flagged } = g.rec, unit = unitOf(g), stem = unit && stemOf(unit.strokes.map((s) => s.uv), ch);
    return [ch, word, i, classBefore(word, i, cc), classAfter(word, i, cc), flagged ? 0 : 1, at.get(g.sp.id), rep, stem ? Math.round(stem.lean * 10) / 10 : null];
  });
  return { format: INDEX_FORMAT, version: INDEX_VERSION, exportedAt: new Date(now).toISOString(), note: NOTE, classes: { source: cc.source, exit: side(cc.exit), entry: side(cc.entry) }, sheets, columns: COLUMNS, rows };
}
/* As text, a row to a line: it can be read, and a line added. */
export function indexText(doc) {
  const { rows, ...head } = doc;
  return `${JSON.stringify(head).slice(0, -1)},"rows":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`;
}
/* The file back as what hand-slots.js counts: { glyphs: Map letter → [{ rec, sp }], classes }. */
export function readIndex(doc) {
  if (!doc || doc.format !== INDEX_FORMAT) throw new Error('not a letter list (em-hand-letters)');
  if (!(doc.version <= INDEX_VERSION)) throw new Error(`letter list version ${doc.version} is newer than this reader (${INDEX_VERSION})`);
  const back = (l) => { const classes = l.map((c) => ({ id: c.id, text: c.text, letters: [...c.letters], capitals: [...c.capitals] })); return { classes, of: new Map(classes.flatMap((c) => [...c.letters, ...c.capitals].map((ch) => [ch, c.id]))) }; };
  const col = Object.fromEntries(doc.columns.map((c, i) => [c, i])), glyphs = new Map();
  for (const r of doc.rows) {
    const ch = r[col.letter];
    if (!glyphs.has(ch)) glyphs.set(ch, []);
    glyphs.get(ch).push({ rec: { ch, word: r[col.word], i: r[col.at], rep: r[col.copy], flagged: !r[col.clean] }, sp: { id: doc.sheets[r[col.sheet]] }, lean: r[col.lean] });
  }
  return { glyphs, classes: { source: doc.classes.source, exit: back(doc.classes.exit), entry: back(doc.classes.entry) } };
}
/* The stems of her capitals in words, clean cuts only: [{ ch, n, slant }], with n, the middle and the range over all. */
export function stemsIn(glyphs, keep = (ch) => /^[A-Z]$/.test(ch)) {
  const mid = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
  const rows = [...glyphs].filter(([ch]) => keep(ch)).map(([ch, l]) => { const a = l.filter((g) => !g.rec.flagged && g.lean != null).map((g) => g.lean); return { ch, n: a.length, slant: mid(a), all: a }; }).filter((r) => r.n).sort((a, b) => (a.ch < b.ch ? -1 : 1)), all = rows.flatMap((r) => r.all);
  return { rows: rows.map(({ all: _a, ...r }) => r), n: all.length, slant: mid(all), range: all.length ? [Math.min(...all), Math.max(...all)] : null };
}
