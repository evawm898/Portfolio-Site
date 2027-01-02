/* hand-coverage.js — which letters-in-context are still missing, and which
   words to write next. Pure: no DOM, no storage. Read docs/hand-words-plan.md.

   A CELL is a letter, how the letter before it is LEFT, and how the letter
   after it is ENTERED: 'n|x3|end' is an n after a letter of exit class x3, at
   the end of a word. The classes are DERIVED from her own letters in words
   (hand-context.js), never listed here. Which neighbours a letter has is read
   from the WORD, not from what the pen did, so a cell a word is chosen for is a
   cell it can fill. Whether the pen lifted is on the glyph itself (hand-cut.js).

   A cell counts only UNFLAGGED glyphs. Words are chosen greedily: at each step
   the word that fills the most of what is missing for the letters it takes to
   write, with common and short words, and her own, preferred.

   A LETTER SHE HAS HARDLY WRITTEN COMES BEFORE ANY CONTEXT (Eva, Dec 30): while
   a word on the list holds a letter with fewer than LETTER_N clean examples in
   words, the word that brings the most of those is next, whatever its cells are
   worth. nextWords is the whole order: the words asked for by name, then the
   CAPITALS PASS (each capital beginning CAPITAL_WORDS different words), then
   the picker. */

import { glyphRecords, glyphUnit, isWordSpecimen, cutSummary, FLAGS } from './hand-cut.js';
import { shapePoints, shapeDistance } from './hand-score.js';
import { contextClasses, LIFTED } from './hand-context.js';

export const CELL_N = 8;           // clean instances wanted in a cell (Eva: start at 8)
export const WORD_REPS = 4;        // a word is written this many times
export const SESSION_WORDS = 12;
export const WORD_SET = 'word';
export const LETTER_N = 12;        // clean examples of a letter in words, in any context, before it can be judged: the chooser's bar too
export const CAPITAL_WORDS = 3;    // different words each capital is to begin
/* Asked for before anything the picker chooses (Eva, Dec 30): j q x z had never been in a word, f and k hardly. Then box,
   proxy, oxide: every x she had written came after a letter left at the baseline; an o is left at the top. */
export const ASKED_WORDS = ['flax', 'quilt', 'size', 'just', 'silk', 'fabric', 'weft', 'zigzag', 'next', 'major', 'equal', 'dozen', 'box', 'proxy', 'oxide'];

/* The two sides of a cell, by the classes `cc` (contextClasses). 'none': that letter was never measured. 'any': no
   entry was measured at all, so letters after are not told apart. */
export const classBefore = (word, i, cc) => (i === 0 ? 'start' : cc.exit.of.get(word[i - 1]) || 'none');
export const classAfter = (word, i, cc) => (i === word.length - 1 ? 'end' : !cc.entry.classes.length ? 'any' : cc.entry.of.get(word[i + 1]) || 'none');
/* Of the clean letters, how many stand beside one that has no class. */
export function noClass(glyphs, cc) {
  const clean = glyphs.filter((g) => !g.rec.flagged), n = clean.filter(({ rec }) => classBefore(rec.word, rec.i, cc) === 'none' || ['none', 'any'].includes(classAfter(rec.word, rec.i, cc))).length;
  return `${n} of ${clean.length} clean letters stand beside one with no class.`;
}
export function cellsOf(word, cc) { return [...word].map((ch, i) => `${ch}|${classBefore(word, i, cc)}|${classAfter(word, i, cc)}`); }
export function cellText(key, cc) {
  const [, b, a] = key.split('|'), name = (side, id) => side.classes.find((c) => c.id === id).text;
  return `${b === 'start' ? 'first letter' : b === 'none' ? 'after a letter whose exit is not measured' : b === LIFTED ? 'after a letter the pen is lifted from' : `after an exit at ${name(cc.exit, b)}`}, ${
    a === 'end' ? 'last letter' : a === 'any' ? 'before another letter' : a === 'none' ? 'before a letter whose entry is not measured' : `before a climb to ${name(cc.entry, a)}`}`;
}

/* ----------------------------------------------------------------- prompts */
export const isWord = (w) => /^[A-Za-z][a-z]{1,13}$/.test(w);
export function wordPrompt(w) { return { id: `word-${w}`, set: WORD_SET, text: w, reps: WORD_REPS }; }
export function parseWordId(id) { const m = /^word-(.+)$/.exec(String(id)); return m && isWord(m[1]) ? wordPrompt(m[1]) : null; }

/* ---------------------------------------------------------- what is written */
const recCache = new WeakMap();
const recordsOf = (sp, models) => { let r = recCache.get(sp); if (!r) { r = glyphRecords(sp, models); recCache.set(sp, r); } return r; };
/* Every glyph of every captured word: { rec, sp, cell }. `models`: her letters in words (hand-models.js), for a
   word whose stored cut is not current. The glyphs make the classes, and then fill the cells. */
function glyphsIn(specimens, models, cc) {
  const all = specimens.filter(isWordSpecimen).flatMap((sp) => recordsOf(sp, models).map((rec) => ({ rec, sp }))), classes = cc || contextClasses(all), cells = new Map();
  for (const g of all) { const w = g.rec.word; if (!cells.has(w)) cells.set(w, cellsOf(w, classes)); g.cell = cells.get(w)[g.rec.i]; }
  return { glyphs: all, classes };
}
export const glyphsOf = (specimens, models = null, cc = null) => glyphsIn(specimens, models, cc).glyphs;
/* { classes, have: Map cell → clean glyphs, flagged: Map cell → n, cut, words: Set of texts, glyphs }. */
export function coverageOf(specimens, models = null, cc = null) {
  const { glyphs, classes } = glyphsIn(specimens, models, cc), have = new Map(), flagged = new Map();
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
   writing uses more counts for more. `limit` Infinity runs it to the end. `planned`: words already on the list, whose
   letters and cells need not be asked for again. */
const LETTERS_FIRST = 1e6;               // no context gain comes near it
export function proposeWords(vocab, cov, limit = SESSION_WORDS, target = CELL_N, planned = []) {
  const use = cellUse(vocab);
  const need = new Map(), held = lettersHeld(cov), short = new Map();
  for (const c of use.keys()) need.set(c, Math.max(0, target - (cov.have.get(c) || 0)));
  for (const v of vocab) for (const ch of v.w) if (isSmall(ch) && !short.has(ch)) short.set(ch, Math.max(0, LETTER_N - (held.get(ch) || 0)));
  const written = new Set(cov.words), out = [];
  // the examples a word brings of letters hardly written, the emptiest letter counting most
  const lettersOf = (v) => {
    let g = 0;
    for (const ch of new Set(v.w)) { const s = short.get(ch) || 0; if (s) g += Math.min(s, WORD_REPS * (v.w.split(ch).length - 1)) * (s / LETTER_N); }
    return g / (v.w.length + 1) ** LENGTH_COST;
  };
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
    const { n, g } = gainOf(v), own = hers(v) ? OWN_FIRST : 0, letters = lettersOf(v);
    return n || own || letters ? LETTERS_FIRST * letters * PREFER[v.tier] * (written.has(v.w) ? 0.5 : 1) + ((g + own) / (v.w.length + 1) ** LENGTH_COST) * PREFER[v.tier] * (written.has(v.w) ? 0.5 : 1) : -1;
  };
  const spend = (v) => { for (const ch of new Set(v.w)) if (short.get(ch)) short.set(ch, Math.max(0, short.get(ch) - WORD_REPS * (v.w.split(ch).length - 1))); };
  // what a word is worth only ever falls, so its last known worth bounds it: only the leader is worked out again
  const bound = new Map(vocab.map((v) => [v, Infinity]));
  let ownLeft = vocab.filter(hers).length;
  for (const w of planned) { const cells = cellsOf(w, cov.classes), v = { w, tier: 1, cells }; for (const [c, t] of gainOf(v).took) need.set(c, need.get(c) - t); spend(v); written.add(w); }
  const leader = (turn) => {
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
    return best;
  };
  while (out.length < limit) {
    let best = leader(false);
    // one of her own words in turn, but never before a letter she has hardly written
    if (best && !lettersOf(best.v) && ownLeft > 0 && out.length % OWN_EVERY === 0) best = leader(true) || best;
    if (!best) break;
    const letters = [...new Set(best.v.w)].filter((ch) => short.get(ch) > 0);
    const { took, n } = gainOf(best.v);
    if (hers(best.v)) ownLeft--;
    for (const [c, t] of took) need.set(c, need.get(c) - t);
    spend(best.v);
    out.push({ w: best.v.w, tier: best.v.tier, adds: n, letters, cells: [...took.keys()], all: best.v.cells });
    written.add(best.v.w);
    if (limit !== Infinity) bound.delete(best.v);          // once in a list; run to the end, a word may come round again
  }
  return out;
}

/* ------------------------------------------------- letters, and the whole order */
const isSmall = (ch) => ch !== ch.toUpperCase();
/* Clean examples in words, by letter. */
export function lettersHeld(cov) {
  const out = new Map();
  for (const g of cov.glyphs || []) if (!g.rec.flagged) out.set(g.rec.ch, (out.get(g.rec.ch) || 0) + 1);
  return out;
}
/* THE CAPITALS PASS: every capital that has begun fewer than CAPITAL_WORDS different words → the words that will make it
   so, the capital with the fewest first, so all of them come round once before any comes twice. For each, a word whose
   second letter is a new one after it, that brings letters she has hardly written, hers before others, short before long.
   → [{ w, ch }]. A struck word is not in `vocab`, so another takes its place. */
export function capitalWords(vocab, cov) {
  const pool = vocab.filter((v) => !isSmall(v.w[0])), have = new Map(), after = new Map(), held = lettersHeld(cov), out = [];
  const add = (w) => { const c = w[0]; have.set(c, (have.get(c) || 0) + 1); if (!after.has(c)) after.set(c, new Set()); after.get(c).add(w[1]); };
  for (const w of cov.words) if (!isSmall(w[0])) add(w);
  const used = new Set(cov.words), capitals = [...new Set(pool.map((v) => v.w[0]))].sort();
  for (let k = 0; k < CAPITAL_WORDS; k++) for (const c of capitals) {
    if ((have.get(c) || 0) > k) continue;
    const worth = (v) => (after.get(c) && after.get(c).has(v.w[1]) ? 0 : 4) + (v.tier === 0 ? 1.5 : 0) - 0.3 * v.w.length
      + [...new Set(v.w.slice(1))].reduce((a, ch) => a + Math.max(0, LETTER_N - (held.get(ch) || 0)) / LETTER_N, 0);
    const best = pool.filter((v) => v.w[0] === c && !used.has(v.w)).sort((a, b) => worth(b) - worth(a) || (a.w < b.w ? -1 : 1))[0];
    if (!best) continue;
    used.add(best.w); add(best.w); out.push({ w: best.w, ch: c });
    for (const ch of best.w.slice(1)) held.set(ch, (held.get(ch) || 0) + WORD_REPS);
  }
  return out;
}
/* The next words to write, and what each is there for: 'asked', 'capital', 'letter' (hardly written) or 'context'. Words she
   asked for are not padded out with contexts: they are a list of their own, however short. */
export function nextWords(vocab, cov, { struck = [], limit = SESSION_WORDS } = {}) {
  const out = ASKED_WORDS.filter((w) => !cov.words.has(w) && !struck.includes(w)).map((w) => ({ w, why: 'asked' }));
  for (const { w } of out.length < limit ? capitalWords(vocab, cov) : []) if (!out.some((x) => x.w === w)) out.push({ w, why: 'capital' });
  if (out.length < limit) for (const x of proposeWords(vocab.filter((v) => !out.some((o) => o.w === v.w)), cov, limit - out.length, CELL_N, out.map((x) => x.w))) out.push({ w: x.w, why: x.letters.length ? 'letter' : 'context' });
  return out.filter((x) => x.why !== 'context' || out[0].why !== 'asked').slice(0, limit);
}
/* How many capitals have begun their words. */
export function capitalsState(vocab, cov) {
  const left = new Map(), all = new Set(vocab.filter((v) => !isSmall(v.w[0])).map((v) => v.w[0]));
  for (const { ch } of capitalWords(vocab, cov)) left.set(ch, (left.get(ch) || 0) + 1);
  return { of: all.size, done: all.size - left.size, words: [...left.values()].reduce((a, b) => a + b, 0) };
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
