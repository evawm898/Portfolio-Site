#!/usr/bin/env node
// notes.mjs — the numbered notes of /knitting-machines.html: every small number in the text leads to a note, every note is cited
// somewhere, and they are numbered in the order a reader meets them.
//   node tools/knitting-machines-proto/notes.mjs            check; lists what is wrong and exits 1
//   node tools/knitting-machines-proto/notes.mjs --write    drops notes nothing cites, renumbers the rest in reading order
// A citation is either a link in the page (<sup class="km-fn"><a href="#n-K">K</a></sup>) or, in a card's text written by a script,
// the note's own words in brackets, which cite() in knitting-machines.js turns into its number: those count at the place of the
// drawing the script fills.
import { readFileSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url), PAGE = new URL('knitting-machines.html', ROOT), CARDS = { 'knitting-machines.js': 'data-km="path-flat"', 'knitting-machines-families.js': 'data-km="xbed"' };
let html = readFileSync(PAGE, 'utf8'); const say = [], plain = s => s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&rsquo;/g, '’').replace(/&ndash;/g, '–');
const notes = [...html.matchAll(/^ *<li id="n-(\d+)" data-cite="([^"]*)">.*<\/li>\n/gm)].map(m => ({ n: +m[1], cite: plain(m[2]), line: m[0] })), at = new Map(), seen = (n, i) => { if (!at.has(n) || at.get(n) > i) at.set(n, i); };
for (const m of html.matchAll(/<a href="#n-(\d+)">(\d+)<\/a>/g)) { if (m[1] !== m[2]) say.push(`a link to note ${m[1]} reads ${m[2]}`); if (!notes.some(q => q.n === +m[1])) say.push(`a link to note ${m[1]}, which is not there`); seen(+m[1], m.index); }
for (const [file, host] of Object.entries(CARDS)) { const text = plain(readFileSync(new URL(file, ROOT), 'utf8')), here = html.indexOf(host); if (here < 0) throw new Error(`no ${host} in the page`); for (const q of notes) { const i = text.indexOf(`(${q.cite})`); if (i >= 0) seen(q.n, here + i / 1e7); } }
const idle = notes.filter(q => !at.has(q.n)), used = notes.filter(q => at.has(q.n)).sort((a, b) => at.get(a.n) - at.get(b.n)), to = new Map(used.map((q, i) => [q.n, i + 1])), moved = used.filter((q, i) => q.n !== i + 1).length;
for (const q of idle) say.push(`note ${q.n} (${q.cite}) is cited nowhere`); if (moved) say.push(`${moved} notes are not in reading order`);
if (process.argv.includes('--write')) {
  const first = html.indexOf(notes[0].line), all = notes.map(q => q.line).join(''); if (html.slice(first, first + all.length) !== all) throw new Error('the notes are not one unbroken list');
  html = html.slice(0, first) + used.map((q, i) => q.line.replace(`id="n-${q.n}"`, `id="n-${i + 1}"`)).join('') + html.slice(first + all.length);
  html = html.replace(/<a href="#n-(\d+)">\d+<\/a>/g, (_, n) => { const k = to.get(+n); if (!k) throw new Error('no note ' + n); return `<a href="#n-${k}">${k}</a>`; });
  writeFileSync(PAGE, html); console.log(`${idle.length} notes dropped, ${moved} renumbered; ${used.length} notes`);
} else { console.log(say.length ? say.join('\n') : `${notes.length} notes, all cited, in reading order`); process.exit(say.length ? 1 : 0); }
