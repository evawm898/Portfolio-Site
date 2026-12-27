/* draper/page-review.js — the "review" tab: what stops printing, what to look at, and what only the user can decide
   (draper/rules.js). Tapping an item shows its piece or edge on the drawing; an item that a step can put right has "apply".
   An answer to a question is written into the steps as a `note` (so the history has it and undo takes it back), kept in the
   project's `choices`, and listed below as what is assumed. */
import * as M from './model.js';
import { noteStep, viaNote, TAKEN_BACK } from './project.js';
import { review, answer, unanswer, exportBlock, LABEL } from './rules.js';

export { exportBlock };
export default {
  id: 'review', title: 'review',
  panel(ctx) {
    const { S, h, button } = ctx, r = review(S.pat, S.pr), out = [];
    const go = (w) => { if (!w || !w.piece || !S.pat.pieces[w.piece]) return; S.sel = { piece: w.piece, ...(w.edge ? { edge: w.edge } : {}) }; ctx.view().set({ sel: S.sel }); };
    const item = (x, kind) => h('li', { class: `dp-rev dp-rev--${kind}`, 'data-code': x.code, 'data-level': kind === 'bad' ? 'error' : 'warning' }, h('span', { class: `dp-tag dp-tag--${kind === 'bad' ? 'block' : 'check'}` }, kind === 'bad' ? LABEL.error : LABEL.warning), h('button', { type: 'button', class: 'dp-rev-text', onclick: () => go(x.where) }, x.text),
      x.steps && x.steps.length > 0 && h('div', { class: 'dp-row' }, button(x.fix ? `apply: ${x.fix}` : 'apply', () => ctx.attempt(() => { for (const s of x.steps) ctx.act(M.clone(s)); }), { off: !!S.ro })),
      !(x.steps && x.steps.length) && x.fix && h('p', { class: 'dp-note' }, x.fix));
    const n = r.errors.length;
    out.push(h('p', { class: n ? 'dp-say dp-say--bad' : 'dp-say', id: 'reviewSay', role: 'status' }, n ? `${n} thing${n === 1 ? '' : 's'} to put right before printing. Each is marked "${LABEL.error}".` : 'Nothing stops printing.'));
    if (n) out.push(h('h2', {}, 'To put right'), h('ul', { class: 'dp-revs', id: 'reviewErrors' }, r.errors.map((x) => item(x, 'bad'))));
    if (r.warnings.length) out.push(h('h2', {}, 'To look at'), h('ul', { class: 'dp-revs', id: 'reviewWarnings' }, r.warnings.map((x) => item(x, 'warn'))));
    if (r.asks.length) out.push(h('h2', {}, 'To decide'), h('p', { class: 'dp-note' }, 'Nothing is chosen for you. Each answer is kept with the project.'), h('ul', { class: 'dp-revs', id: 'reviewAsks' }, r.asks.map((a) => h('li', { class: 'dp-rev dp-rev--ask', 'data-code': a.code },
      h('button', { type: 'button', class: 'dp-rev-text', onclick: () => go(a.where) }, a.question),
      a.options.map((o) => h('div', { class: 'dp-rev-opt' }, button(o.label, () => { if (S.ro) return; ctx.attempt(() => { S.pr.choices = viaNote(answer(S.pr, a, o.id), a.code); ctx.act(noteStep(a.code, o.id, `${a.question} Chosen: ${o.label}. ${o.consequence}`), `Noted in the steps: ${o.label}.`); }); }, { off: !!S.ro, id: `ask-${a.code}-${o.id}` }), h('p', { class: 'dp-note' }, o.consequence)))))));
    if (r.assumptions.length) out.push(h('h2', {}, 'Assumed'), h('ul', { class: 'dp-revs', id: 'reviewAssumed' }, r.assumptions.map((a) => h('li', { class: 'dp-rev', 'data-code': a.code }, h('button', { type: 'button', class: 'dp-rev-text', onclick: () => go(a.where) }, a.question), h('p', { class: 'dp-lead' }, a.label),
      h('div', { class: 'dp-row' }, button('ask again', () => { if (S.ro) return; ctx.attempt(() => { S.pr.choices = unanswer(S.pr, a.code); ctx.act(noteStep(a.code, TAKEN_BACK, `${a.question} Taken back: the question is open again.`), 'Noted in the steps: asked again.'); }); }, { off: !!S.ro }))))));
    if (!S.pr.cards.length) out.push(h('p', { class: 'dp-note' }, 'The project has no fabric card, so nothing about the cloth was checked. Add one under project.'));
    return out;
  },
};
