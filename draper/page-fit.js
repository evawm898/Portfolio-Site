/* draper/page-fit.js — the "fit" tab: write down what a fitting showed as named corrections, see in words what each will do
   to the block, apply them (the page's own block correction: every design on the block is made again), and read the block's
   history. The corrections themselves are draper/fit.js. Nothing leaves the device. */
import * as M from './model.js';
import * as F from './fit.js';
import { walkSide } from './walk.js';

const K = { date: '', garment: 'toile', notes: '', list: [], form: { kind: 'back-neck' }, result: null };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* The correction the form describes, from its fields. */
function correctionOf(pat) {
  const f = K.form, kind = F.KINDS[f.kind], c = { kind: f.kind };
  for (const x of kind.fields) {
    if (x.number) { if (!Number.isFinite(f.amount)) f.amount = x.value; c.amount = f.amount; }
    else if (x.options) { if (!x.options.some((o) => o[0] === f[x.key])) f[x.key] = x.options[0][0]; c[x.key] = f[x.key]; }
    else if (x.seams) { const ids = (pat.seams || []).map((s) => s.id); if (!ids.includes(f.seam)) f.seam = ids.includes('side') ? 'side' : ids[0]; c.seam = f.seam; }
    else if (x.places) { const ps = places(pat, f.seam); if (!ps.some((o) => o[0] === f.at)) f.at = ps[0][0]; if (f.at === 'cm') { if (!Number.isFinite(f.atCm)) f.atCm = 8; c.at = f.atCm; } else c.at = f.at; }
    else if (x.groups) { const gs = groups(pat); if (!gs.some((o) => o[0] === f.group)) f.group = gs[0][0]; c.where = f.group; }
  }
  return c;
}
/* Where on a seam: its corners by name, all of it, or a distance. */
function places(pat, sid) {
  const s = (pat.seams || []).find((k) => k.id === sid); if (!s) return [['whole', 'all along']]; let names = [];
  try { const st = walkSide(pat, s.a).steps; names = [st[0].fwd ? st[0].edge.from : st[0].edge.to, ...st.map((k) => (k.fwd ? k.edge.to : k.edge.from))]; } catch (e) { if (!(e instanceof M.DraperError)) throw e; }
  const word = (n) => n.split(/[_-]/).filter((w) => !/^(side|cf|cb|front|back|centre)$/.test(w)).pop() || n;
  return [...names.map((n) => [word(n), `at the ${M.label(word(n))}`]), ['whole', 'all along'], ['cm', 'part-way: cm from its start']];
}
function groups(pat) {
  const ids = Object.keys(pat.pieces), both = ['front', 'back'].every((w) => ids.some((k) => k === w)), out = both ? [['bodice', 'the bodice: front and back']] : [];
  for (const k of ids) if ((pat.pieces[k].lines || []).some((l) => l.kind === 'lengthen') || !both) out.push([k, `${pat.pieces[k].name || k} alone`]);
  return out.length ? out : ids.map((k) => [k, pat.pieces[k].name || k]);
}

/* Apply the fitting through the page's own block correction, so the drawing, the undo list and every other design follow. */
async function apply(ctx) {
  const { S, page } = ctx, fitting = { date: K.date || today(), garment: K.garment, notes: K.notes.trim(), corrections: M.clone(K.list) }; let planned;
  try { planned = F.plan(S.pr.block.pattern, fitting); } catch (e) { if (!(e instanceof M.DraperError)) throw e; K.result = { lines: [`! ${e.message}`] }; ctx.panel(); return; }
  const lines = planned.results.map((r) => (r.status === 'done' ? [`Done: ${r.text}.`, ...r.notes.filter((n) => n.startsWith('!'))].join('\n  ') : `! Not done: ${r.text}. ${r.why}`));
  if (!planned.steps.length) { K.result = { lines: [...lines, 'The block is as it was.'] }; ctx.panel(); return; }
  const before = S.pat, was = S.pr.block.version;
  page.correctBlock();
  const ran = ctx.attempt(() => { for (const s of planned.steps) ctx.act(s, null); return true; });
  if (ran) await page.finishBlock();
  if (!ran || S.pr.draft) { if (S.pr.draft) page.leaveBlock(); K.result = { lines: ['! The corrections could not be applied; the block is as it was.', ...lines] }; ctx.panel(); return; }
  F.record(S.pr, fitting, planned, S.pr.block.version); await ctx.keep();
  const lost = F.lostSeams(before, S.pat).map((l) => `! ${l.text}`);
  K.result = { lines: [`The block is now version ${S.pr.block.version} (was ${was}). Version ${was} is kept.`, ...lines, ...(S.news ? [S.news] : []), ...lost, ctx.seamsPass()] };
  K.list = []; K.notes = ''; ctx.panel(); ctx.status(`Block version ${S.pr.block.version}. ${ctx.seamsPass()}`);
}

export default {
  id: 'fit', title: 'fit',
  panel(ctx) {
    const { S, h, button, field, pick } = ctx, out = [], redraw = () => ctx.panel(), block = S.pr.block, base = block.pattern, f = K.form;
    if (!K.date) K.date = today();
    out.push(h('h2', {}, 'Record a fitting'), h('p', { class: 'dp-note', id: 'fitBlock' }, `${block.name}, version ${block.version}. What the fitting showed is written as corrections; they change the block, and every design on it is made again.`));
    if (!Object.keys(base.pieces).length) return [...out, h('p', { class: 'dp-say' }, 'There is no block yet. Open one under file.')];
    if (S.pr.draft) out.push(h('p', { class: 'dp-say', id: 'fitBusy' }, 'The block is being corrected by hand. Finish that, or leave it, under project; then a fitting can be applied.'));
    out.push(field('Date', h('input', { type: 'date', id: 'fitDate', value: K.date, onchange: (e) => { K.date = e.target.value; } })), pick('What was fitted', F.GARMENTS.map((g) => [g, g]), K.garment, (v) => { K.garment = v; }, 'fitGarment'),
      field('Notes', h('textarea', { id: 'fitNotes', class: 'dp-words', value: K.notes, oninput: (e) => { K.notes = e.target.value; } })));

    /* the corrections so far, each compiled on what the ones before it leave */
    out.push(h('h2', {}, 'Corrections'));
    let pat = base, planned = null; if (K.list.length) { try { planned = F.plan(base, { corrections: K.list }); pat = planned.pattern; } catch (e) { if (!(e instanceof M.DraperError)) throw e; } }
    if (!K.list.length) out.push(h('p', { class: 'dp-note' }, 'None yet. Add the first below.'));
    else out.push(h('ul', { class: 'dp-list', id: 'fitList' }, K.list.map((c, i) => { const r = planned && planned.results[i]; return h('li', {}, h('p', { class: 'dp-lead' }, `${i + 1}. ${F.describe(c)}`), h('p', { class: 'dp-note' }, r ? (r.status === 'done' ? r.notes.join('\n') : `! Cannot be done: ${r.why}`) : ''), h('div', { class: 'dp-row' }, button('remove', () => { K.list.splice(i, 1); K.result = null; redraw(); }))); })));

    /* one more */
    const kind = F.KINDS[f.kind] || F.KINDS['back-neck'], c = correctionOf(pat), pv = F.preview(pat, c), say = h('p', { class: 'dp-say', id: 'fitPreview', role: 'status' }, pv.ok ? pv.text : `! ${pv.text}`);
    const add = button('add it', () => { K.list.push(M.clone(correctionOf(pat))); K.result = null; redraw(); }, { id: 'fitAdd', off: !pv.ok });
    const again = () => { const k = correctionOf(pat), p = F.preview(pat, k); say.textContent = p.ok ? p.text : `! ${p.text}`; add.disabled = !p.ok; };
    out.push(h('h2', {}, 'Add a correction'), pick('What the fitting showed', Object.entries(F.KINDS).map(([k, v]) => [k, v.name]), f.kind, (v) => { f.kind = v; f.amount = NaN; redraw(); }, 'fitKind'), h('p', { class: 'dp-note' }, kind.says));
    for (const x of kind.fields) {
      if (x.number) out.push(field(x.label, h('input', { type: 'number', inputmode: 'decimal', step: '0.1', value: f.amount, id: 'fitAmount', oninput: (e) => { const v = parseFloat(e.target.value); f.amount = Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; again(); } })));
      else if (x.options) out.push(pick(x.label, x.options, f[x.key], (v) => { f[x.key] = v; again(); }, `fit-${x.key}`));
      else if (x.seams) out.push(pick(x.label, (pat.seams || []).map((s) => [s.id, M.seamName(s)]), f.seam, (v) => { f.seam = v; redraw(); }, 'fitSeam'));
      else if (x.places) { out.push(pick(x.label, places(pat, f.seam), f.at, (v) => { f.at = v; redraw(); }, 'fitAt')); if (f.at === 'cm') out.push(field('Cm from the start of the seam', h('input', { type: 'number', inputmode: 'decimal', step: '0.5', value: f.atCm, id: 'fitAtCm', oninput: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) { f.atCm = v; again(); } } }))); }
      else if (x.groups) out.push(pick(x.label, groups(pat), f.group, (v) => { f.group = v; again(); }, 'fitGroup'));
    }
    out.push(say, h('div', { class: 'dp-row' }, add));

    out.push(h('div', { class: 'dp-row' }, button(`apply to the block: version ${block.version + 1}`, () => apply(ctx), { go: true, id: 'fitApply', off: !K.list.length || !!S.pr.draft || !(planned && planned.steps.length) })));
    if (K.result) out.push(h('p', { class: 'dp-say', id: 'fitResult' }, K.result.lines.join('\n')));

    const hist = F.history(S.pr), m = F.maturity(S.pr);
    out.push(h('h2', {}, 'Fittings so far'), h('p', { class: 'dp-note', id: 'fitMaturity' }, hist.length ? `${m.fittings} fitting${m.fittings === 1 ? '' : 's'} changed this block; the last was on ${m.last}.${m.openIssues ? ` Open: ${m.issues.join(' ')}` : ' Nothing is open.'}` : 'No fitting is recorded for this block.'));
    if (hist.length) out.push(h('ul', { class: 'dp-list', id: 'fitHistory' }, hist.map((t) => h('li', {}, h('p', { class: 'dp-note' }, t)))));
    return out.flat().filter(Boolean);
  },
};
