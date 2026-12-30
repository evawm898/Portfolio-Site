/* hand-coverage.js — which letters-in-context are still missing, and which
   words to write next. Pure: no DOM, no storage. Read docs/hand-words-plan.md.

   A CELL is a letter, how the letter before it is LEFT, and how the letter
   after it is ENTERED: 'n|x3|end' is an n after a letter of exit class x3, at
   the end of a word. The classes are DERIVED from her own isolated letters
   (hand-context.js), never listed here. Which neighbours a letter has is read
   from the WORD, not from what the pen did, so a cell a word is chosen for is a
   cell it can fill. Whether the pen lifted is on the glyph itself (hand-cut.js).

   A cell counts only UNFLAGGED glyphs. Words are chosen greedily: at each step
   the word that fills the most of what is missing for the letters it takes to
   write, with common and short words, and her own, preferred. */

import { glyphRecords, glyphUnit, isWordSpecimen, cutSummary, FLAGS } from './hand-cut.js';
import { shapePoints, shapeDistance } from './hand-score.js';
import { contextClasses } from './hand-context.js';

export const CELL_N = 8;           // clean instances wanted in a cell (Eva: start at 8)
export const WORD_REPS = 4;        // a word is written this many times
export const SESSION_WORDS = 12;
export const WORD_SET = 'word';
/* Asked for before anything the picker chooses (Eva, Dec 30): j q x z had never been in a word, f and k hardly. */
export const ASKED_WORDS = ['flax', 'quilt', 'size', 'just', 'silk', 'fabric', 'weft', 'zigzag', 'next', 'major', 'equal', 'dozen'];

/* The two sides of a cell, by the classes `cc` (contextClasses). 'none': that letter was never measured. 'any': no
   entry was measured at all, so letters after are not told apart. */
export const classBefore = (word, i, cc) => (i === 0 ? 'start' : cc.exit.of.get(word[i - 1]) || 'none');
export const classAfter = (word, i, cc) => (i === word.length - 1 ? 'end' : !cc.entry.classes.length ? 'any' : cc.entry.of.get(word[i + 1]) || 'none');
export function cellsOf(word, cc) { return [...word].map((ch, i) => `${ch}|${classBefore(word, i, cc)}|${classAfter(word, i, cc)}`); }
export function cellText(key, cc) {
  const [, b, a] = key.split('|'), name = (side, id) => side.classes.find((c) => c.id === id).text;
  return `${b === 'start' ? 'first letter' : b === 'none' ? 'after a letter whose exit is not measured' : `after an exit at ${name(cc.exit, b)}`}, ${
    a === 'end' ? 'last letter' : a === 'any' ? 'before another letter' : a === 'none' ? 'before a letter whose entry is not measured' : `before an entry at ${name(cc.entry, a)}`}`;
}

/* ----------------------------------------------------------------- prompts */
export const isWord = (w) => /^[A-Za-z][a-z]{1,13}$/.test(w);
export function wordPrompt(w) { return { id: `word-${w}`, set: WORD_SET, text: w, reps: WORD_REPS }; }
export function parseWordId(id) { const m = /^word-(.+)$/.exec(String(id)); return m && isWord(m[1]) ? wordPrompt(m[1]) : null; }

/* ---------------------------------------------------------- what is written */
const recCache = new WeakMap();
const recordsOf = (sp, models) => { let r = recCache.get(sp); if (!r) { r = glyphRecords(sp, models); recCache.set(sp, r); } return r; };
/* Every glyph of every captured word: { rec, sp, cell }. `models`: her letters in words (hand-models.js), for a
   word whose stored cut is not current. */
export function glyphsOf(specimens, models = null, cc = contextClasses(specimens)) {
  return specimens.filter(isWordSpecimen).flatMap((sp) => { const cells = cellsOf(sp.text, cc); return recordsOf(sp, models).map((rec) => ({ rec, sp, cell: cells[rec.i] })); });
}
/* { classes, have: Map cell → clean glyphs, flagged: Map cell → n, cut, words: Set of texts, glyphs }. `specimens` are ALL
   of hers: the isolated letters make the classes, the words fill the cells. */
export function coverageOf(specimens, models = null, classes = contextClasses(specimens)) {
  const glyphs = glyphsOf(specimens, models, classes), have = new Map(), flagged = new Map();
  for (const g of glyphs) {
    if (g.rec.why.includes('out')) continue;
    if (g.rec.flagged) flagged.set(g.cell, (flagged.get(g.cell) || 0) + 1);
    else have.set(g.cell, (have.get(g.cell) || 0) + 1);
  }
  return { classes, have, flagged, glyphs, cut: cutSummary(glyphs.map((g) => g.rec)), words: new Set(specimens.filter(isWordSpecimen).map((sp) => sp.text)) };
}

/* -------------------------------------------------------------- vocabulary */
/* tiers: [her own words, common, less common, rare] as lists. struck and added
   are hers; classes are coverageOf's. → [{ w, tier, cells }], no word twice, nothing struck. */
export function vocabulary(tiers, { struck = [], added = [], classes = contextClasses() } = {}) {
  const no = new Set(struck), seen = new Set(), out = [];
  [[...tiers[0], ...added], ...tiers.slice(1)].forEach((list, tier) => {
    for (const w of list) if (isWord(w) && !seen.has(w) && !no.has(w)) { seen.add(w); out.push({ w, tier, cells: cellsOf(w, classes) }); }
  });
  return out;
}
/* The cells some word can fill → how often her words and the common ones hold it. */
export function cellUse(vocab) {
  const use = new Map();
  for (const v of vocab) for (const c of v.cells) use.set(c, (use.get(c) || 0) + (v.tier <= 1 ? 1 : 0));
  return use;
}

const PREFER = [1, 1, 0.7, 0.45];       // her own words, common, less common, rare
const LENGTH_COST = 1.3;                // a word's cost grows faster than its letters, so short words win ties
const OWN_EVERY = 3;                     // one word in three is one of hers, while any is unwritten
const OWN_FIRST = 4;                     // what writing one of her words for the first time is worth, in instances
/* The next words: a greedy set cover of what is missing. A word fills each of
   its cells by at most WORD_REPS a letter and never past CELL_N; a cell common
   writing uses more counts for more. `limit` Infinity runs it to the end. */
export function proposeWords(vocab, cov, limit = SESSION_WORDS, target = CELL_N) {
  const use = cellUse(vocab);
  const need = new Map();
  for (const c of use.keys()) need.set(c, Math.max(0, target - (cov.have.get(c) || 0)));
  const written = new Set(cov.words), out = [];
  const gainOf = (v) => {
    const took = new Map();
    let g = 0, n = 0;
    for (const c of v.cells) {
      const t = Math.min(WORD_REPS, need.get(c) - (took.get(c) || 0));
      if (t > 0) { took.set(c, (took.get(c) || 0) + t); n += t; g += t * Math.log2(2 + use.get(c)); }
    }
    return { n, g, took };
  };
  const hers = (v) => v.tier === 0 && !written.has(v.w);
  const worth = (v) => {
    const { n, g } = gainOf(v), own = hers(v) ? OWN_FIRST : 0;
    return n || own ? ((g + own) / (v.w.length + 1) ** LENGTH_COST) * PREFER[v.tier] * (written.has(v.w) ? 0.5 : 1) : -1;
  };
  // what a word is worth only ever falls, so its last known worth bounds it: only the leader is worked out again
  const bound = new Map(vocab.map((v) => [v, Infinity]));
  let ownLeft = vocab.filter(hers).length;
  while (out.length < limit) {
    const turn = ownLeft > 0 && out.length % OWN_EVERY === 0;
    let best = null;
    for (;;) {
      best = null;
      for (const [v, s] of bound) if ((!turn || hers(v)) && (!best || s > best.s || (s === best.s && v.w < best.v.w))) best = { v, s };
      if (!best) break;
      const s = worth(best.v);
      if (s < 0) { bound.delete(best.v); continue; }      // it can never help again
      if (s === best.s) break;
      bound.set(best.v, s);
    }
    if (!best) break;
    const { took, n } = gainOf(best.v);
    if (hers(best.v)) ownLeft--;
    for (const [c, t] of took) need.set(c, need.get(c) - t);
    out.push({ w: best.v.w, tier: best.v.tier, adds: n, cells: [...took.keys()], all: best.v.cells });
    written.add(best.v.w);
    if (limit !== Infinity) bound.delete(best.v);          // once in a list; run to the end, a word may come round again
  }
  return out;
}

/* How many of the planned words until the full cells hold `share` of common writing. */
export const MOST = 0.95;
function wordsToShare(plan, cells, target, share) {
  const by = new Map(cells.map((c) => [c.key, { use: c.use, have: c.have }])), all = cells.reduce((a, c) => a + c.use, 0);
  let held = cells.reduce((a, c) => a + (c.have >= target ? c.use : 0), 0), n = 0;
  for (const p of plan) {
    if (held >= share * all) break;
    n++;
    for (const k of p.all) { const c = by.get(k); if (c.have < target && (c.have += WORD_REPS) >= target) held += c.use; }
  }
  return n;
}
/* Where it stands: every cell a word on the list can fill, and what is still
   missing. `share`: how much of common writing the full cells hold. */
export function coverageState(vocab, cov, target = CELL_N) {
  const use = cellUse(vocab);
  const cells = [...use].map(([key, n]) => ({ key, ch: key[0], use: n, have: cov.have.get(key) || 0, flagged: cov.flagged.get(key) || 0 }));
  const full = cells.filter((c) => c.have >= target);
  const plan = proposeWords(vocab, cov, Infinity, target);
  const sum = (l) => l.reduce((a, c) => a + c.use, 0);
  const letters = [...new Set(cells.map((c) => c.ch))].sort((a, b) => (a === a.toLowerCase() ? 0 : 1) - (b === b.toLowerCase() ? 0 : 1) || (a < b ? -1 : 1));
  return {
    target, total: cells.length, full: full.length, started: cells.filter((c) => c.have > 0 && c.have < target).length, share: sum(cells) ? sum(full) / sum(cells) : 0,
    letters: letters.map((ch) => { const mine = cells.filter((c) => c.ch === ch); return { ch, total: mine.length, full: mine.filter((c) => c.have >= target).length, missing: mine.filter((c) => c.have < target).sort((a, b) => b.use - a.use) }; }),
    remaining: plan.length, toMost: wordsToShare(plan, cells, target, MOST),
  };
}

/* ------------------------------------------------------------- how many? */
export const ADVICE_MIN_CELLS = 5;     // cells with ADVICE_MIN_N or more before anything is said
export const ADVICE_MIN_N = 3;
const PER_CELL = 5, PER_LETTER = 8;
/* What her own variance says about CELL_N. For letters written in two or more
   contexts: `within`, the rms shape distance between two instances of one cell;
   `across`, between two instances of different cells of the same letter. What
   the neighbours do to a letter is what is left: effect² = across² − within².
   A cell's average of n instances carries noise within²/2n, a difference of two
   such averages within²/n; n is enough when that noise is at most half the
   effect: n ≥ 4 within² / effect². */
export function adviseN(cov) {
  const by = new Map();
  for (const g of cov.glyphs) {
    if (g.rec.flagged) continue;
    if (!by.has(g.rec.ch)) by.set(g.rec.ch, new Map());
    const m = by.get(g.rec.ch);
    if (!m.has(g.cell)) m.set(g.cell, []);
    m.get(g.cell).push(g);
  }
  let w2 = 0, wn = 0, a2 = 0, an = 0, cells = 0, letters = 0;
  for (const m of by.values()) {
    const groups = [...m.values()].filter((l) => l.length >= ADVICE_MIN_N).slice(0, PER_LETTER);
    if (groups.length < 2) continue;
    letters++; cells += groups.length;
    const pts = groups.map((l) => l.slice(0, PER_CELL).map((g) => glyphUnit(g.sp, g.rec)).filter(Boolean).map((u) => shapePoints(u, 40)));
    for (let i = 0; i < pts.length; i++) for (let j = i; j < pts.length; j++) for (let x = 0; x < pts[i].length; x++) for (let y = i === j ? x + 1 : 0; y < pts[j].length; y++) {
      const d = shapeDistance(pts[i][x], pts[j][y]) ** 2;
      if (i === j) { w2 += d; wn++; } else { a2 += d; an++; }
    }
  }
  if (cells < ADVICE_MIN_CELLS) return { ready: false, cells, need: ADVICE_MIN_CELLS };
  w2 /= wn; a2 /= an;
  const effect2 = a2 - w2;
  return { ready: true, cells, letters, within: Math.sqrt(w2), across: Math.sqrt(a2), effect: effect2 > 0 ? Math.sqrt(effect2) : 0, n: effect2 > 0 ? Math.max(1, Math.ceil((4 * w2) / effect2)) : null };
}

/* ------------------------------------------------------------------ words */
const pc = (x) => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)}%`;
export function stateLine(st) {
  return `${st.full} of ${st.total} letter-in-context cells have ${st.target} clean examples (they hold ${pc(st.share)} of the letters in common words) · ${st.total - st.full} still uncovered${st.started ? `, ${st.started} of them started` : ''} · about ${st.remaining} more word${st.remaining === 1 ? '' : 's'} to fill every one, ${WORD_REPS} times each${st.toMost && st.toMost < st.remaining ? `; the first ${st.toMost} of them bring it to ${pc(MOST)} of common writing` : ''}`;
}
export function cutLine(cut) {
  if (!cut.glyphs) return 'No words captured yet, so nothing has been cut.';
  const why = Object.entries(cut.why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${FLAGS[k]} (${n})`);
  return `${cut.glyphs} letters cut out of your words; ${cut.flagged} (${pc(cut.share)}) flagged and not counted${why.length ? `: ${why.join('; ')}` : ''}.${cut.failed ? ` Of ${cut.reps} written repetitions, ${cut.failed} could not be lined up at all.` : ''}`;
}
export function adviceLine(a, target = CELL_N) {
  if (!a.ready) return `How many examples a cell needs: ${target}, to start. Your own variance can speak once ${a.need} cells hold ${ADVICE_MIN_N} or more clean examples (${a.cells} so far).`;
  const base = `How many examples a cell needs: ${target} now. Two of your letters in the same context differ by ${pc(a.within)} of letter size, in different contexts by ${pc(a.across)} (${a.cells} cells, ${a.letters} letters)`;
  if (a.n == null) return `${base}: the neighbours change nothing that shows above your own scatter yet, so more examples per cell would not help.`;
  return `${base}, so the neighbours themselves account for ${pc(a.effect)}. To see that clearly takes ${a.n} a cell${a.n > target ? `: more than ${target}` : a.n < target ? `: ${target} is more than enough` : `: ${target} is right`}.`;
}
