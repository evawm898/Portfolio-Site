/* draper/page-sew.js — the "sew" tab: pieces derived from the pattern (lining, interfacing, facing), a closure on a seam, the
   cutting list and the sewing instructions as text, to read, copy, save and print. Nothing here leaves the device. */
import * as M from './model.js';
import * as T from './steps.js';
import { instructions, instructionsText } from './instruct.js';
import { instructionsPdf } from './print-text.js';
import { CLOSURES } from './derive.js';

const F = { piece: '', edge: '', width: '4', seam: '', kind: 'hooks', why: '', strip: 'whole' };
export default {
  id: 'sew', title: 'sew',
  panel(ctx) {
    const { S, h, button, field, pick } = ctx, pat = S.pat, out = [], ids = Object.keys(pat.pieces), have = (op) => Object.hasOwn(T.OPS, op);
    const shell = ids.filter((id) => !['lining', 'interfacing', 'overlay'].includes(pat.pieces[id].fabric));
    if (!ids.length) return [h('p', { class: 'dp-note' }, 'No pattern is open.')];
    if (!shell.includes(F.piece)) F.piece = shell[0] || ids[0];
    const pc = pat.pieces[F.piece], edges = pc.edges.filter((e) => !M.isMouth(pc, e.id)); if (!edges.some((e) => e.id === F.edge)) F.edge = edges[0].id;
    const seams = pat.seams || []; if (!seams.some((s) => s.id === F.seam)) F.seam = (seams.find((s) => /cent(re|er)_back|opening/.test(s.id)) || seams[0] || {}).id || '';
    const go = (step, say) => ctx.attempt(() => { const r = ctx.act(step, null); ctx.status([say, ...(r.notes || [])].join(' ')); });
    const missing = (op) => !have(op) && h('p', { class: 'dp-note', 'data-missing': op }, `The step "${op}" is not installed on this page yet, so this button is off.`);

    out.push(h('h2', {}, 'Derived pieces'), pick('Piece', shell.map((id) => [id, M.pieceName(pat, id)]), F.piece, (v) => { F.piece = v; ctx.panel(); }, 'sewPiece'));
    out.push(h('div', { class: 'dp-row' }, button('make its lining', () => go({ op: 'lining', piece: F.piece }, 'The lining is made.'), { id: 'sewLining', off: !have('lining') }), button('interface the whole piece', () => go({ op: 'interfacing', piece: F.piece }, 'The interfacing is made.'), { id: 'sewInterface', off: !have('interfacing') })), missing('lining'), missing('interfacing'));
    const w = h('input', { type: 'number', inputmode: 'decimal', step: '0.5', min: '1', value: F.width, id: 'sewWidth', 'aria-label': 'Width, cm', oninput: (e) => { F.width = e.target.value; } });
    out.push(pick('Edge', edges.map((e) => [e.id, M.label(e.id)]), F.edge, (v) => { F.edge = v; }, 'sewEdge'), field('Width, cm', w),
      h('div', { class: 'dp-row' }, button('face this edge', () => go({ op: 'facing', piece: F.piece, edges: [F.edge], width: Number(F.width) }, 'The facing is made.'), { id: 'sewFacing', off: !have('facing') }), button('interface this edge', () => go({ op: 'interfacing', piece: F.piece, edges: [F.edge], width: Number(F.width) }, 'The strip is made.'), { id: 'sewStrip', off: !have('interfacing') })));

    out.push(h('h2', {}, 'Closure'));
    if (!seams.length) out.push(h('p', { class: 'dp-note' }, 'No seams are paired yet.'));
    else {
      const s = seams.find((k) => k.id === F.seam), why = h('input', { type: 'text', value: F.why, id: 'sewWhy', oninput: (e) => { F.why = e.target.value; } });
      out.push(pick('Seam that opens', seams.map((k) => [k.id, `${M.seamName(k)}${k.closure ? ` (${k.closure})` : ''}`]), F.seam, (v) => { F.seam = v; ctx.panel(); }, 'sewSeam'), pick('Closed with', CLOSURES.map((k) => [k, k]), F.kind, (v) => { F.kind = v; ctx.panel(); }, 'sewKind'));
      if (F.kind === 'zipper') out.push(h('p', { class: 'dp-say' }, 'Zippers are avoided. Say why only a zipper would work here.'), field('Why a zipper', why));
      out.push(h('div', { class: 'dp-row' }, button('set the closure', () => go({ op: 'closure', seam: F.seam, kind: F.kind, ...(F.kind === 'zipper' ? { why: F.why } : {}) }, 'The closure is set.'), { go: true, id: 'sewClosure', off: !have('closure') })), missing('closure'));
      if (s && s.closure) out.push(h('p', { class: 'dp-note', id: 'sewHardware' }, s.closure === 'zipper' ? `${M.seamName(s)}: a zipper. ${s.why || ''}` : `${M.seamName(s)}: ${s.hardware.length} ${s.closure}, at ${s.hardware.map((k) => k.at.toFixed(1)).join(', ')} cm from the top. Each is a cross on the pieces.`));
    }

    let I = null, text = ''; try { I = instructions(pat, S.pr); text = instructionsText(pat, S.pr, I); } catch (e) { if (!(e instanceof M.DraperError)) throw e; out.push(h('p', { class: 'dp-say' }, `! The instructions cannot be written: ${e.message}`)); }
    if (I) {
      const name = ctx.slug(pat.name);
      out.push(h('h2', {}, 'Instructions'), h('p', { class: 'dp-note', id: 'sewCount' }, `${I.steps.length} step${I.steps.length === 1 ? '' : 's'}, from the pattern as it is now. Every length is worked out from it. A regular sewing machine only.`),
        h('div', { class: 'dp-row' }, button('copy', () => ctx.copy(text, 'The instructions are copied.'), { id: 'sewCopy' }), button('save as text', () => ctx.give(text, `${name}-instructions.txt`, 'text/plain'), { id: 'sewSave' }), button('make the PDF', () => { const { bytes } = instructionsPdf(text, { paper: S.prefs.paper, title: `${I.name}: instructions` }); ctx.give(bytes, `${name}-instructions-${S.prefs.paper}.pdf`, 'application/pdf'); }, { go: true, id: 'sewPdf' })));
      for (const t of I.notes.filter((n) => n.startsWith('!'))) out.push(h('p', { class: 'dp-say' }, t));
      out.push(h('h2', {}, 'Cut'));
      for (const g of I.cut) out.push(h('p', { class: 'dp-lead' }, `${g.fabric}: ${g.cloth}`), h('ul', { class: 'dp-steps', 'data-cut': g.fabric }, g.pieces.map((p) => h('li', {}, `${p.name}: cut ${p.cut}${p.how ? ` ${p.how}` : ''}${p.blank ? `, ${p.blank === 'folded' ? 'a folded blank' : 'the face only'}` : ''}${p.interfacing.length ? ', interfaced' : ''}`))));
      out.push(h('h2', {}, 'Before sewing'), h('ul', { class: 'dp-steps' }, I.prepare.map((t) => h('li', {}, t))));
      out.push(h('h2', {}, 'Sew'), h('ol', { class: 'dp-steps', id: 'sewSteps' }, I.steps.map((s) => h('li', { 'data-step': s.id }, h('strong', {}, s.title), h('small', {}, s.what), s.stitch && h('small', {}, `Stitch: ${s.stitch}.`), s.finish && h('small', {}, `Seam finish: ${s.finish}.`), h('small', {}, `Why: ${s.why}`)))));
      out.push(h('h2', {}, 'Notes'), h('ul', { class: 'dp-steps', id: 'sewNotes' }, I.notes.map((t) => h('li', {}, t))));
    }
    return out.flat().filter(Boolean);
  },
};
