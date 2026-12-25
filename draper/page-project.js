/* draper/page-project.js — the "project" panel of /draper: the design's name and notes, what it is after, its fabric cards, its
   block, its steps, and the projects on this device. The page hands in what it needs (draper.js, projectPanel). */
import * as M from './model.js';
import * as P from './project.js';
import * as T from './steps.js';
import { CARDS, readCard, unbundle } from './sim/card.js';
import { READ_ONLY, FREED } from './guard.js';

const pictures = new Map();                                          // addresses of the pictures on show, for as long as their project is open
export function forgetPictures() { for (const p of pictures.values()) URL.revokeObjectURL(p); pictures.clear(); }
/* A photo as it is kept: at most 2000 px on its long side, drawn afresh, which also leaves behind where and when it was taken. */
export async function shrink(file, most = 2000) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, most / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const blob = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.88); }); return { type: 'image/jpeg', w: c.width, h: c.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
}
/* −10 % ease on a knit (docs/draper-conventions.md) leaves half the stretch for moving in only if the cloth gives this much across. */
export const NEED_PCT = 22.2;
export function cardLine(card) {
  const c = readCard(card), s = c.stretch, line = `${c.kind || 'cloth'}, ${c.weight_gsm} g/m², stretches ${s.warp_pct} % along and ${s.weft_pct} % across`;
  return c.kind === 'knit' && s.weft_pct < NEED_PCT ? `${line}.\n! Too little stretch for −10 % ease, which needs ${NEED_PCT} % across. Draft it larger.` : `${line}.`;
}

export function projectPanel({ S, h, button, field, pick, page }) {
  const pr = S.pr, out = [], add = (...k) => out.push(...k), edit = (fn) => { fn(); page.keep(); page.panel(); };
  // words are kept as they are typed, and the panel is left alone: rebuilding it when a field closes would swallow the tap that closed it
  const word = (fn) => (e) => { fn(e.target.value); page.keep(); page.typed(); };
  const file = (label, id, accept, on, many) => h('label', { class: 'dp-file' }, label, h('input', { type: 'file', id, accept, multiple: many, onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ''; await on(fs); } }));
  const area = (label, value, on, id, extra = {}) => field(label, h('textarea', { id, class: 'dp-words', value, oninput: word(on), ...extra }));

  /* a read-only tab may look, print, save a file and go to another project; everything else in this panel is switched off */
  const FREE = new Set(['exportProject', 'exportNow', 'importProject', 'copySteps', 'another', 'takeOver2']), free = (n) => { n.setAttribute('data-free', ''); return n; };
  if (page.readOnly) add(h('div', { class: 'dp-say', id: 'roSay' }, page.readOnly === 'freed' ? FREED : READ_ONLY, page.readOnly === 'freed' && h('div', { class: 'dp-row' }, button('take over editing', page.takeOver, { go: true, id: 'takeOver2' }))));
  const why = page.ask(); if (why) add(h('div', { class: 'dp-say', id: 'exportAsk' }, `${why} Save a project file: this browser may clear what it keeps.`, h('div', { class: 'dp-row' }, button('save a project file', page.exportProject, { go: true, id: 'exportNow' }), button('not now', page.later, { id: 'exportLater' }))));
  if (S.incoming) add(h('div', { class: 'dp-say', id: 'incoming' }, `"${S.incoming.project.name}" is already on this device, and the two are not the same.`), h('div', { class: 'dp-row' }, button('replace the one here', () => page.settle('replace'), { id: 'incomingReplace' }), button('keep both', () => page.settle('both'), { id: 'incomingBoth' }), button('cancel', () => page.settle(null))));
  if (S.news) add(h('p', { class: 'dp-say', id: 'news' }, S.news));

  add(field('Project', h('input', { type: 'text', value: pr.name, id: 'projectName', oninput: word((v) => { pr.name = v.trim() || 'Untitled'; }) })), area('Notes', pr.notes, (v) => { pr.notes = v; }, 'notes'));
  add(h('p', { class: 'dp-note dp-kept', id: 'kept' }, page.keptLine()), h('div', { class: 'dp-row' }, button('save a project file', page.exportProject, { go: true, id: 'exportProject' }), file('open a project file', 'importProject', '.json,application/json', page.openFiles)));

  add(h('h2', {}, 'What it is after'));
  for (const r of pr.references) {
    let picture = null; if (r.image && S.images.has(r.id)) { if (!pictures.has(r.id)) pictures.set(r.id, URL.createObjectURL(new Blob([S.images.get(r.id)], { type: r.image.type }))); picture = pictures.get(r.id); }
    add(h('div', { class: 'dp-ref', 'data-ref': r.id }, picture && h('img', { src: picture, alt: r.name, width: r.image.w, height: r.image.h }), r.image && !picture && h('p', { class: 'dp-say' }, '! This picture could not be read back.'), field('Reference', h('input', { type: 'text', value: r.name, oninput: word((v) => { r.name = v; }) })), area('What to take from it', r.text, (v) => { r.text = v; }), h('div', { class: 'dp-row' }, button('remove', () => { if (confirm(`Remove "${r.name}"?`)) page.dropReference(r); }))));
  }
  add(h('div', { class: 'dp-row' }, file('add pictures', 'addPictures', 'image/*', page.addPictures, true), button('add a description', () => edit(() => { pr.references.push({ id: P.newId('r'), name: `Reference ${pr.references.length + 1}`, text: '' }); }), { id: 'addWords' })));

  add(h('h2', {}, 'Fabric'));
  pr.cards.forEach((c, i) => add(h('div', { class: 'dp-ref' }, h('p', { class: 'dp-lead' }, c.card.name), h('p', { class: 'dp-note' }, cardLine(c.card)), pick('Used for', P.ROLES.map((k) => [k, k]), c.role, (v) => edit(() => { c.role = v; })), h('div', { class: 'dp-row' }, button('remove', () => edit(() => { pr.cards.splice(i, 1); }))))));
  const own = S.simCards || [], all = [...own.map((c) => [c, `${c.name} (yours)`]), ...CARDS.map((c) => [c, `${c.name} (invented)`])], f = (S.form.card ||= { i: '0' });
  add(pick('Add a fabric card', all.map(([, t], i) => [String(i), t]), f.i, (v) => { f.i = v; }, 'cardPick'), h('div', { class: 'dp-row' }, button('add it', () => edit(() => { pr.cards.push({ role: pr.cards.length ? 'other' : 'main', card: M.clone(all[Number(f.i)][0]) }); }), { id: 'cardAdd' }), file('open a card file', 'cardFile', '.json,application/json', page.openFiles)));

  const b = pr.block; add(h('h2', {}, 'Block'));
  if (pr.draft) add(h('p', { class: 'dp-say', id: 'blockSay' }, `The drawing is the block "${b.name}", version ${b.version}, being corrected. Change it with the pencil or under change. Your design comes back when you finish.`), h('div', { class: 'dp-row' }, button(`use it as version ${b.version + 1}`, page.finishBlock, { go: true, id: 'blockDone', off: !pr.draft.steps.length }), button('leave it as it was', page.leaveBlock, { id: 'blockLeave' })));
  else {
    add(h('p', { class: 'dp-note', id: 'blockSay' }, `${b.name}, version ${b.version}. The design is the ${pr.steps.length} step${pr.steps.length === 1 ? '' : 's'} below, done on this block. Correct the block, and every design on it is made again.`));
    const newer = S.list.filter((p) => p.id !== pr.id && p.block.id === b.id && p.block.version > b.version).sort((x, y) => y.block.version - x.block.version)[0];
    if (newer) add(h('p', { class: 'dp-say' }, `Version ${newer.block.version} of this block is on this device, in "${newer.name}".`), h('div', { class: 'dp-row' }, button(`use version ${newer.block.version}`, () => page.useBlock(newer.block), { id: 'blockNewer' })));
    add(h('div', { class: 'dp-row' }, button('correct the block', () => page.correctBlock(), { id: 'blockCorrect' }), b.past.slice().reverse().map((v) => button(`version ${v.version} again`, () => page.correctBlock(v.pattern)))));
  }

  add(h('h2', {}, pr.draft ? 'Steps of the correction' : 'Steps')); const steps = P.line(pr);
  if (steps.length) add(h('ol', { class: 'dp-steps', id: 'steps' }, S.log.map((l) => h('li', {}, T.format(l.step), !l.ok && h('p', { class: 'dp-say' }, `! Not done: ${l.error}`), l.ok && l.broken.length > 0 && h('small', {}, `! Broke ${[...new Set(l.broken.map((k) => M.label(k.seam)))].join(', ')}.`)))));
  else add(h('p', { class: 'dp-note' }, 'None yet.'));
  const more = h('textarea', { id: 'moreSteps', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: 'move-dart piece=front dart=waist_dart to=side@5' });
  add(field('Add steps from a chat, one to a line', more), h('div', { class: 'dp-row' }, button('do these steps', () => page.doSteps(more.value), { id: 'doSteps' }), steps.length > 0 && button('copy the steps', () => page.copy(`${steps.map(T.format).join('\n')}\n`, 'The steps are copied.'), { id: 'copySteps' })));

  add(h('h2', {}, 'On this device'), h('ul', { class: 'dp-list', id: 'projects' }, S.list.map((p) => h('li', { 'data-project': p.id }, h('p', { class: 'dp-lead' }, p.name, p.id === pr.id ? ' (open)' : ''), h('p', { class: 'dp-note' }, `${p.block.name}, version ${p.block.version}, ${p.steps.length} step${p.steps.length === 1 ? '' : 's'}`), h('p', { class: 'dp-note', 'data-file': '' }, page.fileLine(p)), h('div', { class: 'dp-row' }, p.id !== pr.id && free(button('open', () => page.openStored(p.id))), p.id !== pr.id ? free(button('delete', () => page.remove(p))) : button('delete', () => page.remove(p)))))),
    h('div', { class: 'dp-row' }, button('new design on this block', page.another, { id: 'another' })));
  const nodes = out.flat().filter(Boolean);
  if (page.readOnly) for (const n of nodes) for (const c of [n, ...n.querySelectorAll('*')]) if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(c.tagName) && !FREE.has(c.id) && !c.hasAttribute('data-free')) c.disabled = true;
  return nodes;
}
/* Fabric cards out of a file, or null if the text is not one. */
export function cardsIn(body) { let v; try { v = JSON.parse(body); } catch { return null; } if (!/^em-fabric-cards?$/.test(v && v.format)) return null; try { return unbundle(body); } catch (e) { throw new M.DraperError(e.message); } }
