/* draper/page-blocks.js — the "blocks" tab: the body's measurements, and a block drafted from them (draper/blocks.js).
   The measurements are kept on this device only, under 'draper.measurements' in the browser's own storage. They are sent nowhere,
   and they are not part of any file until a block is drafted, which writes the ones it used into the pattern. */
import * as M from './model.js';
import { MEASURES, KINDS, SUGGESTED, SUGGESTED_LOOK, needed, draftBlock, reportLines } from './blocks.js';
import { walkAll } from './walk.js';

const KEY = 'draper.measurements';
/* PLACEHOLDER: round numbers for testing. Not anyone's body. The same as tools/draper/demos/measurements.json. */
const PLACEHOLDER = { height: 170, bust: 88, underbust: 75, waist: 70, hip: 94, back_length: 42, front_length: 44, shoulder: 12.6, neck: 35, armhole_depth: 21, bust_height: 27, bust_span: 18.4, arm_length: 60, upper_arm: 28, wrist: 15.5, head: 56, waist_to_hip: 20 };
/* What the tab remembers while the page is open: the choices, and the report of the last draft. */
const K = { kind: 'set', fabric: 'woven', ease: { bust: '', waist: '', hip: '' }, report: null, error: '', showAll: false };
const KIND_NAMES = { bodice: 'bodice', skirt: 'skirt', sleeve: 'bodice and sleeve', set: 'set: bodice, sleeve and skirt' };

export default {
  id: 'blocks', title: 'blocks',
  panel(ctx) {
    const { h, button, field, pick, local } = ctx, out = [], redraw = () => ctx.panel();
    const kept = local.get(KEY, null) || { units: 'cm', values: {}, placeholder: false }, save = () => local.set(KEY, kept);
    const need = needed(K.kind, K.fabric), woven = K.fabric === 'woven', hasSkirt = K.kind === 'skirt' || K.kind === 'set', hasBodice = K.kind !== 'skirt';

    out.push(h('h2', {}, 'Block'), pick('What to draft', KINDS.map((k) => [k, KIND_NAMES[k]]), K.kind, (v) => { K.kind = v; redraw(); }, 'blockKind'), pick('Fabric', [['woven', 'woven'], ['knit', 'knit']], K.fabric, (v) => { K.fabric = v; redraw(); }, 'blockFabric'));

    out.push(h('h2', {}, 'Measurements'), h('p', { class: 'dp-note' }, 'In cm. They stay on this device: they are kept in this browser and sent nowhere.'));
    if (kept.placeholder) out.push(h('p', { class: 'dp-say', id: 'placeholderSay' }, '! These are PLACEHOLDER measurements: round numbers for testing, not a body. Replace every one before cutting cloth.'));
    const offer = (m) => (m.id === 'skirt_length' ? hasSkirt : m.id === 'head' ? !woven && hasBodice : m.derive ? hasBodice && woven : false);   // optional ones this block can use
    const one = (m) => {
      const must = need.includes(m.id), input = h('input', { type: 'number', step: '0.1', min: String(m.range[0]), max: String(m.range[1]), inputmode: 'decimal', id: `m-${m.id}`, value: kept.values[m.id] == null ? '' : String(kept.values[m.id]), oninput: (e) => { const t = e.target.value.trim(); if (t === '' || !Number.isFinite(Number(t))) delete kept.values[m.id]; else kept.values[m.id] = Number(t); if (kept.placeholder) kept.placeholder = false; save(); } });
      return h('div', { 'data-measure': m.id }, field(`${m.label}, cm${must ? '' : offer(m) ? ' (optional)' : ' (not needed for this block)'}`, input), h('p', { class: 'dp-note' }, `${m.how}${m.derive ? ` Left empty, it is derived ${m.derive}, and the report says so.` : ''}`));
    };
    const shown = MEASURES.filter((m) => K.showAll || need.includes(m.id) || offer(m));
    out.push(...shown.map(one));
    out.push(h('div', { class: 'dp-row' }, button('load the placeholder body', () => { kept.units = 'cm'; kept.values = { ...PLACEHOLDER }; kept.placeholder = true; save(); redraw(); ctx.status('PLACEHOLDER measurements are filled in. They are not a body.'); }, { id: 'placeholderBody' }), button(K.showAll ? 'show only what this block needs' : 'show every measurement', () => { K.showAll = !K.showAll; redraw(); }, { id: 'measuresAll' }), button('clear them', () => { if (!confirm('Clear every measurement on this device?')) return; local.drop(KEY); redraw(); }, { id: 'measuresClear' })));

    out.push(h('h2', {}, 'Ease'));
    if (woven) {
      const keys = [hasBodice && 'bust', 'waist', hasSkirt && 'hip'].filter(Boolean);
      out.push(h('p', { class: 'dp-note' }, 'Woven ease is a choice, and has no default. Type it, or take the suggestion.'));
      for (const k of keys) out.push(field(`${k[0].toUpperCase()}${k.slice(1)} ease, cm`, h('input', { type: 'number', step: '0.5', min: '0', max: '30', inputmode: 'decimal', id: `ease-${k}`, value: K.ease[k], oninput: (e) => { K.ease[k] = e.target.value.trim(); } })));
      out.push(h('div', { class: 'dp-row' }, button(`use the suggestion ${SUGGESTED.bust} / ${SUGGESTED.waist}`, () => { K.ease = { bust: String(SUGGESTED.bust), waist: String(SUGGESTED.waist), hip: String(SUGGESTED.hip) }; redraw(); }, { id: 'easeSuggest' })), h('p', { class: 'dp-note' }, `${SUGGESTED_LOOK} The other choices (shoulder, sleeve cap, wrist) are listed in the report under "chosen".`));
    } else out.push(h('p', { class: 'dp-note' }, 'Knit: −10 % across, the garment a tenth smaller than the body. Lengths are not reduced.'));

    out.push(h('div', { class: 'dp-row' }, button('draft the block', async () => {
      K.error = ''; let done = null;
      try { done = draftBlock({ kind: K.kind, fabric: K.fabric, measurements: { units: kept.units, values: kept.values }, ease: woven ? { ...K.ease } : {} }); } catch (e) { if (!(e instanceof M.DraperError)) throw e; K.error = e.message; K.report = null; redraw(); ctx.status('! Not drafted. The reason is under the button.'); return; }
      if (kept.placeholder) done.pattern.notes = `PLACEHOLDER measurements. ${done.pattern.notes}`;
      const w = walkAll(done.pattern), bad = w.filter((x) => !x.ok).length;
      K.report = { lines: reportLines(done.report), name: done.pattern.name, placeholder: kept.placeholder, walk: `${w.length} seams checked, ${bad ? `! ${bad} do not match` : 'all match'}.` };
      await ctx.start(done.pattern, `${done.pattern.name}: drafted. ${K.report.walk}`);
    }, { go: true, id: 'draftBlock' })));
    if (K.error) out.push(h('p', { class: 'dp-say', id: 'blockError' }, `! ${K.error}`));

    if (K.report) {
      const R = K.report, part = (title, id, lines, none) => [h('h2', {}, title), lines.length ? h('p', { class: 'dp-say', id }, lines.join('\n')) : h('p', { class: 'dp-note', id }, none)];
      out.push(h('h2', {}, `Report: ${R.name}`), h('p', { class: 'dp-note', id: 'reportWalk' }, `${R.placeholder ? 'Drafted from PLACEHOLDER measurements. ' : ''}${R.walk}`),
        ...part('Measured', 'reportMeasured', R.lines.measured, 'Nothing.'), ...part('Chosen', 'reportChosen', R.lines.chosen, 'Nothing.'), ...part('Worked out', 'reportWorked', R.lines.worked, 'Nothing.'), ...part('Assumed, not measured', 'reportAssumed', R.lines.assumed, 'Nothing was assumed.'));
    }
    return out.flat().filter(Boolean);
  },
};
