/* draper/page-toile.js — the "toile" tab: which way to fit this design before the real cloth is cut, the substitute toile (the
   pattern compensated for a stand-in cloth, what such a toile shows, and a correction measured on it carried back to the block),
   and the wearable toile (2.5 cm on the fitting seams). The rules are draper/toile.js. A toile is a copy that is printed: the
   design and the block are changed only by a correction, through the page's own block correction. Nothing leaves the device. */
import * as M from './model.js';
import { noteStep, viaNote } from './project.js';
import * as F from './fit.js';
import * as N from './nest.js';
import * as TO from './toile.js';
import { tiledPdf, PAPER } from './print.js';
import { exportBlock, LABEL, errorCount } from './rules.js';
import { walkSide } from './walk.js';

const K = { project: null, replaceable: undefined, paper: 'a4', also: '', form: { kind: 'take-in' }, list: [], result: null, said: '' };
let memo = { pat: null, key: '', out: null };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const safe = (fn) => { try { return { ok: true, value: fn() }; } catch (e) { if (!(e instanceof M.DraperError)) throw e; return { ok: false, text: e.message }; } };
/* Everything the tab shows, worked out once per pattern, cloth on hand and answer. */
function work(S) {
  const pr = S.pr, key = JSON.stringify([pr.stock || null, (pr.cards || []).map((c) => [c.role, c.card.name, c.card.stretch, c.card.weight_gsm]), K.replaceable, K.also, pr.block.version, (pr.fittings || []).length]);
  if (memo.pat === S.pat && memo.key === key) return memo.out;
  const laid = new Map(), lay = (p, role, stock) => { const k = `${p.name}|${role}`; if (!laid.has(k)) laid.set(k, N.nestRole(p, role, stock)); return laid.get(k); };
  const cards = TO.cardsOf(pr), out = { cards, decision: safe(() => TO.decide(S.pat, pr, { replaceable: K.replaceable }, { lay })), sub: cards.real && cards.standIn ? safe(() => TO.substitute(S.pat, cards.real, cards.standIn)) : null, wear: safe(() => TO.wearable(S.pat, { also: K.also ? [K.also] : [] })) };
  memo = { pat: S.pat, key, out }; return out;
}

/* Where on a seam, and which pieces share a length: as the fit tab asks (draper/page-fit.js). */
function places(pat, sid) {
  const s = (pat.seams || []).find((k) => k.id === sid); let names = [];
  if (s) { const r = safe(() => walkSide(pat, s.a).steps); if (r.ok) names = [r.value[0].fwd ? r.value[0].edge.from : r.value[0].edge.to, ...r.value.map((k) => (k.fwd ? k.edge.to : k.edge.from))]; }
  const word = (n) => n.split(/[_-]/).filter((w) => !/^(side|cf|cb|front|back|centre)$/.test(w)).pop() || n;
  return [['whole', 'all along'], ...names.map((n) => [word(n), `at the ${M.label(word(n))}`])];
}
function groups(pat) {
  const ids = Object.keys(pat.pieces), both = ['front', 'back'].every((w) => ids.includes(w)), out = both ? [['bodice', 'the bodice: front and back']] : [];
  for (const k of ids) if ((pat.pieces[k].lines || []).some((l) => l.kind === 'lengthen') || !both) out.push([k, `${pat.pieces[k].name || k} alone`]);
  return out;
}
/* What the form says was measured on the toile. */
function measured(pat) {
  const f = K.form, kind = F.KINDS[f.kind], c = { kind: f.kind };
  for (const x of kind.fields) {
    if (x.number) { if (!Number.isFinite(f.amount)) f.amount = x.value; c.amount = f.amount; }
    else if (x.options) { if (!x.options.some((o) => o[0] === f[x.key])) f[x.key] = x.options[0][0]; c[x.key] = f[x.key]; }
    else if (x.seams) { const ids = (pat.seams || []).map((s) => s.id); if (!ids.includes(f.seam)) f.seam = ids.includes('side') ? 'side' : ids[0]; c.seam = f.seam; }
    else if (x.places) { const ps = places(pat, f.seam); if (!ps.some((o) => o[0] === f.at)) f.at = ps[0][0]; c.at = f.at; }
    else if (x.groups) { const gs = groups(pat); if (!gs.some((o) => o[0] === f.group)) f.group = gs[0] ? gs[0][0] : 'bodice'; c.where = f.group; }
  }
  return c;
}
/* The correction as it goes on the block, and what it will do there, in words. */
function carried(block, c, sub) {
  const m = safe(() => TO.mapBack(c, sub, block)); if (!m.ok) return m;
  const pv = F.preview(block, m.value.correction); return { ok: pv.ok, map: m.value, text: `${m.value.text}\n${pv.ok ? pv.text : `! ${pv.text}`}` };
}
/* Apply what was measured: the amounts carried back, then the page's own block correction, as the fit tab does. */
async function apply(ctx, sub, standIn) {
  const { S, page } = ctx, block = S.pr.block.pattern; let fitting, planned;
  const made = safe(() => { fitting = TO.toileFitting(K.list, sub, standIn, block, { date: today() }); planned = F.plan(block, fitting); return true; });
  if (!made.ok) { K.result = [`! ${made.text}`]; ctx.panel(); return; }
  const lines = planned.results.map((r) => (r.status === 'done' ? `Done: ${r.text}.` : `! Not done: ${r.text}. ${r.why}`));
  if (!planned.steps.length) { K.result = [...lines, 'The block is as it was.']; ctx.panel(); return; }
  const was = S.pr.block.version; page.correctBlock();
  const ran = ctx.attempt(() => { for (const s of planned.steps) ctx.act(s, null); return true; });
  if (ran) await page.finishBlock();
  if (!ran || S.pr.draft) { if (S.pr.draft) page.leaveBlock(); K.result = ['! The corrections could not be applied; the block is as it was.', ...lines]; ctx.panel(); return; }
  F.record(S.pr, fitting, planned, S.pr.block.version); await ctx.keep();
  K.result = [`The block is now version ${S.pr.block.version} (was ${was}). Version ${was} is kept.`, ...lines, ctx.seamsPass()]; K.list = []; ctx.panel(); ctx.status(`Block version ${S.pr.block.version}. ${ctx.seamsPass()}`);
}

export default {
  id: 'toile', title: 'toile',
  panel(ctx) {
    const { S, h, button, field, pick } = ctx, pr = S.pr, pat = S.pat, out = [], redraw = () => ctx.panel();
    if (!pat || !Object.keys(pat.pieces).length) return [h('p', { class: 'dp-note' }, 'There is no pattern to make a toile of.')];
    if (K.project !== pr.id) Object.assign(K, { project: pr.id, replaceable: undefined, list: [], result: null, said: '' });
    const had = TO.chosen(pr); if (K.replaceable === undefined && had && typeof had.replaceable === 'boolean') K.replaceable = had.replaceable;
    const w = work(S), { cards, decision, sub, wear } = w, bad = (id, lines) => h('p', { class: 'dp-say dp-say--bad', id, role: 'status' }, lines.map((l) => (l.startsWith('!') ? l : `! ${l}`)).join('\n'));
    const pdf = (made, id, label) => {                               // the PDF of a derived pattern, held by the same hard errors as the print tab
      const held = exportBlock(made, pr), name = `${ctx.slug(made.name)}-${K.paper}.pdf`;
      /* as the print tab says it (draper.js): the count first, then every reason with the fixed label; the button points at the first line */
      const why = held.blocked && h('div', { class: 'dp-say dp-say--bad', id: `${id}Held` }, h('p', { class: 'dp-held-why', id: `${id}HeldWhy` }, `The PDF cannot be made: ${errorCount(held.count)}.`), h('ul', { class: 'dp-revs', id: `${id}HeldList` }, held.reasons.map((x) => h('li', { class: 'dp-rev dp-rev--bad', 'data-code': x.code, 'data-level': 'error' }, h('span', { class: 'dp-tag dp-tag--block' }, LABEL.error), h('p', { class: 'dp-rev-plain' }, x.text)))));
      return [why, h('div', { class: 'dp-row' }, button(label, () => { const r = safe(() => tiledPdf(made, { paper: K.paper })); if (!r.ok) { K.said = `! ${r.text}`; redraw(); return; } K.said = `${name}: ${r.value.layout.pages.length} pages.`; ctx.give(r.value.bytes, name, 'application/pdf'); redraw(); }, { go: true, id, off: held.blocked, describedby: held.blocked ? `${id}HeldWhy` : undefined }))];
    };

    /* 1. which way to fit */
    out.push(h('h2', {}, 'How to fit this design'), pick('Can the real cloth be bought again?', [['', 'not said'], ['yes', 'yes'], ['no', 'no, it cannot be replaced']], K.replaceable === true ? 'yes' : K.replaceable === false ? 'no' : '', (v) => { K.replaceable = v === 'yes' ? true : v === 'no' ? false : null; redraw(); }, 'toileReplace'));
    if (!decision.ok) out.push(bad('toileAdvice', [decision.text]));
    else if (decision.value.ask) out.push(h('p', { class: 'dp-note', id: 'toileAdvice' }, 'Say whether the cloth can be replaced, and this page says which way of fitting it would take, and why.'));
    else {
      const d = decision.value;
      out.push(h('p', { class: 'dp-say', id: 'toileAdvice', role: 'status', 'data-recommend': d.recommend }, [`Recommended: ${d.text}`, ...d.reasons].join('\n')));
      out.push(h('ul', { class: 'dp-list', id: 'toileOptions' }, d.options.map((o) => h('li', { 'data-option': o.id, style: 'padding:8px 2px' },
        h('p', { class: 'dp-lead' }, `${o.label}${o.id === d.recommend ? ' (recommended)' : ''}${had && had.choice === o.id ? ' (chosen)' : ''}${o.can ? '' : ' (not possible as things are)'}`),
        h('p', { class: 'dp-note' }, `Costs: ${o.cost}`), h('p', { class: 'dp-note' }, `Shows: ${o.shows}`),
        h('div', { class: 'dp-row' }, button(had && had.choice === o.id ? 'chosen' : 'choose this', () => ctx.attempt(() => { pr.choices = viaNote(TO.choose(pr, d, o.id), 'fitting-method'); ctx.act(noteStep('fitting-method', o.id, `How to fit before cutting. Chosen: ${o.label}. Costs: ${o.cost} Shows: ${o.shows}`), `Noted in the steps: ${o.label}.`); redraw(); }), { id: `toileChoose-${o.id}`, off: !!(had && had.choice === o.id) }))))));
    }
    out.push(pick('Paper for the toile PDFs', Object.entries(PAPER).map(([k, v]) => [k, v.name]), K.paper, (v) => { K.paper = v; redraw(); }, 'toilePaper'));
    if (K.said) out.push(h('p', { class: 'dp-note', id: 'toileSaid', role: 'status' }, K.said));

    /* 2. the substitute toile */
    out.push(h('h2', {}, 'Substitute toile'));
    if (!cards.real) out.push(h('p', { class: 'dp-note', id: 'toileCards' }, 'The project has no fabric card for the real cloth. Add it under project, used for "main".'));
    else if (!cards.standIn) out.push(h('p', { class: 'dp-note', id: 'toileCards' }, `Real cloth: ${cards.real.name}. No stand-in yet: add the test cloth's card under project, used for "toile".`), h('p', { class: 'dp-note', id: 'toileWant' }, TO.compatible(cards.real, cards.real).want));
    else {
      out.push(h('p', { class: 'dp-note', id: 'toileCards' }, `Real cloth: ${cards.real.name}. Stand-in: ${cards.standIn.name}.`));
      if (!sub.ok) out.push(bad('toileRefused', [sub.text]));
      else if (!sub.value.ok) out.push(bad('toileRefused', sub.value.lines));
      else {
        const s = sub.value, block = pr.block.pattern;
        out.push(h('p', { class: 'dp-say', id: 'toileComp' }, s.lines.join('\n')));
        out.push(h('p', { class: 'dp-lead' }, 'The toile shows'), h('ul', { class: 'dp-list', id: 'toileYes' }, s.transfer.yes.map((t) => h('li', {}, h('p', { class: 'dp-note' }, t)))));
        out.push(h('p', { class: 'dp-lead' }, 'The toile does not show'), h('ul', { class: 'dp-list', id: 'toileNo' }, s.transfer.no.map((t) => h('li', {}, h('p', { class: 'dp-note' }, `${t.what} ${t.why}`)))));
        out.push(h('p', { class: 'dp-note' }, `The toile is a pattern of its own, "${s.pattern.name}". The design is not changed.`), ...pdf(s.pattern, 'toilePdf', 'make the toile PDF'));

        /* what the toile showed, carried back */
        out.push(h('h2', {}, 'Measured on the toile'), h('p', { class: 'dp-note' }, 'Write an amount as it was pinched or measured on the toile. It is turned into the amount on the pattern, then corrects the block as any fitting does.'));
        const f = K.form, kind = F.KINDS[f.kind] || F.KINDS['take-in'], c = measured(block), cv = carried(block, c, s), say = h('p', { class: `dp-say${cv.ok ? '' : ' dp-say--bad'}`, id: 'toileMap', role: 'status' }, cv.ok ? cv.text : `! ${cv.text}`);
        const add = button('add it', () => { K.list.push(M.clone(measured(block))); K.result = null; redraw(); }, { id: 'toileAdd', off: !cv.ok });
        const again = () => { const k = carried(block, measured(block), s); say.textContent = k.ok ? k.text : `! ${k.text}`; say.classList.toggle('dp-say--bad', !k.ok); add.disabled = !k.ok; };
        out.push(pick('What the toile showed', Object.entries(F.KINDS).map(([k, v]) => [k, v.name]), f.kind, (v) => { f.kind = v; f.amount = NaN; redraw(); }, 'toileKind'));
        for (const x of kind.fields) {
          if (x.number) out.push(field(`${x.label}, on the toile`, h('input', { type: 'number', inputmode: 'decimal', step: '0.1', value: f.amount, id: 'toileAmount', oninput: (e) => { const v = parseFloat(e.target.value); f.amount = Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; again(); } })));
          else if (x.options) out.push(pick(x.label, x.options, f[x.key], (v) => { f[x.key] = v; again(); }, `toile-${x.key}`));
          else if (x.seams) out.push(pick(x.label, (block.seams || []).map((k) => [k.id, M.seamName(k)]), f.seam, (v) => { f.seam = v; redraw(); }, 'toileSeam'));
          else if (x.places) out.push(pick(x.label, places(block, f.seam), f.at, (v) => { f.at = v; again(); }, 'toileAt'));
          else if (x.groups) out.push(pick(x.label, groups(block), f.group, (v) => { f.group = v; again(); }, 'toileGroup'));
        }
        out.push(say, h('div', { class: 'dp-row' }, add));
        if (K.list.length) out.push(h('ul', { class: 'dp-list', id: 'toileList' }, K.list.map((k, i) => { const m = safe(() => TO.mapBack(k, s, block)); return h('li', {}, h('p', { class: 'dp-note' }, `${i + 1}. ${m.ok ? m.value.text : `! ${m.text}`}`), h('div', { class: 'dp-row' }, button('remove', () => { K.list.splice(i, 1); K.result = null; redraw(); }))); })));
        if (pr.draft) out.push(h('p', { class: 'dp-say' }, 'The block is being corrected by hand. Finish that, or leave it, under project; then these can be applied.'));
        out.push(h('div', { class: 'dp-row' }, button(`apply to the block: version ${pr.block.version + 1}`, () => apply(ctx, s, cards.standIn), { go: true, id: 'toileApply', off: !K.list.length || !!pr.draft })));
        if (K.result) out.push(h('p', { class: `dp-say${K.result.some((l) => l.startsWith('!')) ? ' dp-say--bad' : ''}`, id: 'toileResult', role: 'status' }, K.result.join('\n')));
      }
    }

    /* 3. the wearable toile */
    out.push(h('h2', {}, 'Wearable toile'), h('p', { class: 'dp-note' }, `The real pattern, in the real cloth or one close to it, with ${TO.LIMITS.wearable_sa} cm of allowance on the fitting seams so that they can be let out.`));
    out.push(pick(`Also ${TO.LIMITS.wearable_sa} cm on`, [['', 'nothing more'], ['hem', 'hems'], ['neck', 'necklines'], ['armhole', 'armholes']], K.also, (v) => { K.also = v; redraw(); }, 'wearAlso'));
    if (!wear.ok) out.push(bad('wearSay', [wear.text]));
    else out.push(h('p', { class: 'dp-say', id: 'wearSay' }, wear.value.lines.join('\n')), h('p', { class: 'dp-note' }, `Every widened piece says so in its name on the print. This is a pattern of its own, "${wear.value.pattern.name}". The design is not changed.`), ...pdf(wear.value.pattern, 'wearPdf', 'make the wearable toile PDF'));

    /* 4. what was decided and done */
    const hist = TO.history(pr);
    out.push(h('h2', {}, 'So far'), hist.length ? h('ul', { class: 'dp-list', id: 'toileHistory' }, hist.map((t) => h('li', {}, h('p', { class: 'dp-note' }, t)))) : h('p', { class: 'dp-note', id: 'toileHistory' }, 'No fitting method is chosen and no fitting is recorded.'));
    return out.flat().filter(Boolean);
  },
};
