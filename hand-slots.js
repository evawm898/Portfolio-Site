/* hand-slots.js — the slots a letter stands in, and the form each slot
   uses. Pure: no DOM, no storage. Read docs/hand-slots-plan.md first.

   A SLOT is how the letter before is left and how the letter after is entered
   (hand-coverage.js's cell), by the classes derived from her own letters
   (hand-context.js). Nothing here makes a class up.

   EVERY SLOT USES HER MAIN FORM until she gives it one of its own. The main
   form is what it always was, settings.targetPicks[letter], and is never moved
   or copied: a slot with nothing stored IS the main form. What she adds is in
   settings.targetSlots: { [letter]: { [key]: entry } }, and `{ main: true }`
   there says a slot was put back, so that a file that still holds its old form
   lets it go (hand-choose.js mergeSpec).

   THE KEY NAMES THE NEIGHBOURS, not the class: 'start>aeo' is a letter that
   begins the word with an a, e or o after it. Classes are numbered anew
   whenever they are derived; a form she chose must go on meaning the letters
   she chose it for. One whose letters are no longer a class is still hers, is
   still in the file, and is listed apart (`earlier`). */

import { classBefore, classAfter, CELL_N, WORD_REPS } from './hand-coverage.js';

export const SLOT_N = CELL_N;            // clean examples that make a slot solid (her own figure for a cell)
export const SLOT_LEAST = WORD_REPS;     // under this it is listed and not offered: less than one word, written its four times

/* ---------------------------------------------------------------- the key */
const members = (side, id) => { const c = side.classes.find((x) => x.id === id); return c ? [...c.letters, ...(c.capitals || [])].sort().join('') : ''; };
/* Letter i of `word` → the key of its slot. '?': that neighbour is in no clean example yet, so its class is not known.
   '*': too few words in this browser to class entries, so letters after are not told apart. */
export function slotKey(word, i, cc) {
  const b = classBefore(word, i, cc), a = classAfter(word, i, cc);
  return `${b === 'start' ? 'start' : b === 'none' ? '?' : members(cc.exit, b)}>${a === 'end' ? 'end' : a === 'none' ? '?' : a === 'any' ? '*' : members(cc.entry, a)}`;
}
export const isSlotKey = (k) => /^(start|\?|[A-Za-z]+)>(end|\*|\?|[A-Za-z]+)$/.test(k);
const LOWER = [...'abcdefghijklmnopqrstuvwxyz'];
const list = (s) => { const l = [...s], rest = LOWER.filter((ch) => !l.includes(ch)); if (l.length > LOWER.length / 2 && rest.length && l.every((ch) => LOWER.includes(ch))) return `any letter but ${rest.join(' ')}`; return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(' ')} or ${l[l.length - 1]}`; };
/* 'start>aeo' → 'first in the word, before a e or o'. Capitals among the letters before are left out while there are others; more
   than half the alphabet is said by what is missing. */
export function slotText(key) {
  const [b, a] = key.split('>'), low = b.replace(/[A-Z]/g, '');
  return `${b === 'start' ? 'first in the word' : b === '?' ? 'after a letter not measured' : `after ${list(low || b)}`}, ${a === 'end' ? 'last in the word' : a === '?' ? 'before a letter not measured' : a === '*' ? 'before any letter' : `before ${list(a)}`}`;
}

/* ------------------------------------------------------------- the slots */
/* glyphs of ONE letter (hand-coverage.js glyphsOf) → its slots, the most written first:
   [{ key, n, flagged, glyphs, words: [[word, n]], solid, offered }]. n counts clean cuts only. */
export function slotsOf(glyphs, cc) {
  const by = new Map();
  for (const g of glyphs) {
    const key = slotKey(g.rec.word, g.rec.i, cc);
    if (!by.has(key)) by.set(key, { key, n: 0, flagged: 0, glyphs: [], words: new Map() });
    const p = by.get(key);
    if (g.rec.flagged) { p.flagged++; continue; }
    p.n++; p.glyphs.push(g); p.words.set(g.rec.word, (p.words.get(g.rec.word) || 0) + 1);
  }
  return [...by.values()].map((p) => ({ ...p, words: [...p.words].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), solid: p.n >= SLOT_N, offered: p.n >= SLOT_LEAST }))
    .sort((a, b) => b.n - a.n || b.flagged - a.flagged || (a.key < b.key ? -1 : 1));
}
/* How often the letter stands anywhere but first: her words begin with their capital and hold no other. */
export const notFirst = (slots) => slots.filter((p) => !p.key.startsWith('start>')).reduce((a, p) => a + p.n, 0);

/* ------------------------------------------------------------- her choices */
const isOwn = (e) => !!e && !e.main;
/* The form a slot has of its own, or null: then it is the main one. */
export const ownAt = (all, ch, key) => { const e = all && all[ch] && all[ch][key]; return isOwn(e) ? e : null; };
export const ownCount = (all, ch) => Object.values((all && all[ch]) || {}).filter(isOwn).length;
const put = (all, ch, key, e) => ({ ...(all || {}), [ch]: { ...((all || {})[ch] || {}), [key]: e } });
export const giveOwn = (all, ch, key, entry) => put(all, ch, key, entry);
export const backToMain = (all, ch, key, date) => put(all, ch, key, { main: true, date });
/* Forms chosen for a slot that is not one of `slots` now: [{ key, entry }]. */
export function earlier(all, ch, slots) {
  const now = new Set(slots.map((p) => p.key));
  return Object.entries((all && all[ch]) || {}).filter(([k, e]) => isOwn(e) && !now.has(k)).map(([key, entry]) => ({ key, entry }));
}
/* ---------------------------------------------------------------- in words */
const wordsText = (p, most = 6) => p.words.slice(0, most).map(([w, n]) => `${w} ${n}`).join(', ') + (p.words.length > most ? `, and ${p.words.length - most} more` : '');
/* One letter's slots as lines of text: what the page's report and tools/hand-target.mjs print. */
export function slotsReport(ch, slots) {
  const n = slots.reduce((a, p) => a + p.n, 0), flagged = slots.reduce((a, p) => a + p.flagged, 0);
  return [`${ch}: ${n} clean examples in ${slots.filter((p) => p.n).length} slots${flagged ? `, ${flagged} more with a doubtful cut, not counted` : ''}.`,
    ...slots.map((p) => `  ${String(p.n).padStart(3)}  ${slotText(p.key)}${p.n ? ` (${wordsText(p)})` : ''}${p.solid ? '' : p.offered ? ` · thin, under ${SLOT_N}` : ` · too few to offer, under ${SLOT_LEAST}`}`)];
}
/* The same examples counted by one neighbour at a time: how the letter before is left, then how the letter after is entered. */
export function sidesText(slots) {
  const count = (k, name) => { const by = new Map(); for (const p of slots) if (p.n) { const x = slotText(p.key).split(', ')[k]; by.set(x, (by.get(x) || 0) + p.n); } return `By the letter ${name}: ${[...by].sort((a, b) => b[1] - a[1]).map(([x, n]) => `${x} ${n}`).join('; ')}.`; };
  return slots.some((p) => p.n) ? [count(0, 'before'), count(1, 'after')] : [];
}
/* THE CELLS of one letter: how the one before is left down the side, how the one after is entered across the top →
   { rows: [name], cols: [name], n: [[clean]], ready }, ready the keys with SLOT_N or more. Only what occurs. */
export function gridOf(slots) {
  const on = slots.filter((p) => p.n), part = (k) => (p) => p.key.split('>')[k], order = (k) => {
    const all = [...new Set(on.map(part(k)))], n = (x) => on.filter((p) => part(k)(p) === x).reduce((a, p) => a + p.n, 0), last = (x) => (['start', 'end'].includes(x) ? 1 : 0);
    return all.sort((a, b) => last(a) - last(b) || n(b) - n(a));
  };
  const rows = order(0), cols = order(1), words = (k) => slotText(k).split(', ');
  return { rows: rows.map((r) => words(`${r}>end`)[0]), cols: cols.map((c) => words(`start>${c}`)[1]), n: rows.map((r) => cols.map((c) => (on.find((p) => p.key === `${r}>${c}`) || { n: 0 }).n)), ready: on.filter((p) => p.solid).map((p) => p.key) };
}
/* The same as lines of text. */
export function gridText(ch, slots) {
  const g = gridOf(slots), pad = (x, w) => String(x).padStart(w), w = Math.max(0, ...g.rows.map((r) => r.length));
  if (!g.rows.length) return [];
  return [`${ch}, ${g.ready.length} cell${g.ready.length === 1 ? '' : 's'} of ${g.n.flat().filter(Boolean).length} with ${SLOT_N} or more:`, ...g.cols.map((c, i) => `  [${i + 1}] ${c}`), `  ${' '.repeat(w)}${g.cols.map((_, i) => pad(`[${i + 1}]`, 6)).join('')}`, ...g.rows.map((r, i) => `  ${r.padEnd(w)}${g.n[i].map((n) => pad(n || '·', 6)).join('')}`)];
}
export { wordsText };
