/* draper/page-claude.js — the "claude" tab: copy the project as text for a chat, paste the answer's steps back, see what they
   would change, and accept or reject. Nothing is sent anywhere: the text goes to the clipboard, and the user carries it. */
import * as M from './model.js';
import * as O from './ops.js';
import * as G from './geom.js';
import * as T from './steps.js';
import { describe, readEdit, trial } from './claude.js';

const K = { text: '', trial: null, error: '', last: null };   // last: { n, id } the edit that was accepted, so it can be taken back whole
export default {
  id: 'claude', title: 'claude',
  panel(ctx) {
    const { S, h, button, field } = ctx, out = [], redraw = () => ctx.panel();
    const say = () => describe({ project: S.pr, pattern: S.pat, review: ctx.review ? ctx.review() : null });
    out.push(h('h2', {}, 'Copy for Claude'), h('p', { class: 'dp-note' }, 'The project as text: pieces, seams, steps so far, fabric cards, open warnings and what has been decided. Pictures are not included. It is copied to the clipboard and goes nowhere else.'),
      h('div', { class: 'dp-row' }, button('copy for Claude', () => ctx.copy(say(), 'The project is copied as text.'), { go: true, id: 'claudeCopy' }), button('show it', () => { K.show = !K.show; redraw(); }, { id: 'claudeShow' })), K.show && h('pre', { class: 'dp-order', id: 'claudeText' }, say()));
    const box = h('textarea', { id: 'claudeEdit', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: '```steps\nlengthen piece=front by=2\nlengthen piece=back by=2\n```', oninput: (e) => { K.text = e.target.value; } }); box.value = K.text;
    out.push(h('h2', {}, 'Apply Claude\'s edit'), h('p', { class: 'dp-note' }, 'Paste the answer. The steps in it are tried first; nothing changes until you accept.'), field('The answer, or its steps', box),
      h('div', { class: 'dp-row' }, button('try it', () => { K.error = ''; K.trial = null; try { const steps = readEdit(K.text); if (!steps.length) throw new M.DraperError('There is no step in that text.'); K.trial = trial(S.pat, steps); K.before = JSON.stringify(S.pat); } catch (e) { if (!(e instanceof M.DraperError)) throw e; K.error = e.message; } redraw(); }, { id: 'claudeTry' })));
    if (K.error) out.push(h('p', { class: 'dp-say', id: 'claudeSay' }, `! ${K.error}`));
    const t = K.trial && K.before === JSON.stringify(S.pat) ? K.trial : null;
    if (t) {
      out.push(h('h2', {}, 'What would change'), h('p', { class: 'dp-say', id: 'claudeSay' }, [t.ok ? `${t.done} step${t.done === 1 ? '' : 's'} can be done.` : `! Step ${t.failed.n} cannot be done: ${t.failed.error}\n  ${t.failed.text}\n${t.done ? `Only the ${t.done} before it would be done.` : 'Nothing would be done.'}`, t.walkOk ? 'Every seam matches afterwards.' : '! Some seams would not match afterwards.'].join('\n')),
        h('pre', { class: 'dp-order', id: 'claudeDiff' }, t.diff.lines.join('\n')), t.notes.length > 0 && h('p', { class: 'dp-note' }, t.notes.join('\n')),
        h('div', { class: 'dp-row' }, button(t.ok ? 'accept' : `accept the first ${t.done}`, () => { let n = 0; ctx.attempt(() => { for (const s of t.steps.slice(0, t.done)) { ctx.act(s, null); n++; } }); K.last = { n, after: JSON.stringify(S.pat) }; K.trial = null; K.text = ''; ctx.status(`${n} step${n === 1 ? '' : 's'} done. ${ctx.seamsPass()}`); redraw(); }, { go: true, id: 'claudeAccept', off: !t.done }), button('reject', () => { K.trial = null; ctx.status('Nothing was changed.'); redraw(); }, { id: 'claudeReject' })));
      /* the dashed outline of what the pieces would become, on the drawing */
      const ghost = [...t.diff.pieces.changed, ...t.diff.pieces.added].map((id) => O.cutLine(t.pattern.pieces[id], 0.03).map((q) => G.add(q, t.pattern.pieces[id].place || [0, 0])));
      queueMicrotask(() => ctx.view().set({ ghost }));
    }
    if (K.last && K.last.after === JSON.stringify(S.pat)) out.push(h('div', { class: 'dp-row' }, button(`undo that edit (${K.last.n} step${K.last.n === 1 ? '' : 's'})`, () => { const n = K.last.n; K.last = null; for (let i = 0; i < n; i++) document.getElementById('undo').click(); ctx.status(`The edit is undone: ${n} step${n === 1 ? '' : 's'}.`); redraw(); }, { id: 'claudeUndo' })));
    out.push(h('h2', {}, 'The steps so far'), h('pre', { class: 'dp-order', id: 'claudeSteps' }, (S.pr.draft ? S.pr.draft.steps : S.pr.steps).map((s, i) => `${i + 1}. ${T.format(s)}`).join('\n') || 'None yet.'));
    return out.filter(Boolean);
  },
};
