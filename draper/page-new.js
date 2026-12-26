/* draper/page-new.js — the "new" tab: a new project from reference pictures (draper/reference.js).

   PRIVATE. The pictures chosen here are shown from this device's memory while the page is open. They are not kept, not put in the
   project and sent nowhere, and nothing reads them: the user looks and answers. The body is the PLACEHOLDER measurements or the
   ones kept on this device by the blocks tab ('draper.measurements'). */
import * as M from './model.js';
import * as F from './reference.js';
import { CARDS } from './sim/card.js';
import { walkAll } from './walk.js';

const BODY_KEY = 'draper.measurements', CARDS_KEY = 'draper.cards';
/* PLACEHOLDER: round numbers for testing. Not anyone's body. The same as tools/draper/demos/measurements.json. */
const PLACEHOLDER = { height: 170, bust: 88, underbust: 75, waist: 70, hip: 94, back_length: 42, front_length: 44, shoulder: 12.6, neck: 35, armhole_depth: 21, bust_height: 27, bust_span: 18.4, arm_length: 60, upper_arm: 28, wrist: 15.5, head: 56, waist_to_hip: 20 };
const DEMO_CARDS = { a: { main: 'Silk satin', overlay: 'Chiffon', other: 'Chiffon' }, b: { main: 'Viscose jersey' } };
/* What the tab remembers while the page is open. */
const N = { pics: [], answers: {}, tastes: {}, body: '', cards: { main: '', overlay: '', other: '', lining: '' }, name: '', why: '', error: '', done: null };
const ROLE_SAY = { main: 'Main cloth', overlay: 'Overlay cloth', other: 'Third cloth (the sleeves)', lining: 'Lining cloth (optional)' };

export default {
  id: 'new', title: 'new',
  panel(ctx) {
    const { h, button, field, pick, local } = ctx, out = [], redraw = () => ctx.panel();
    /* the cards to choose from: the open project's, the ones made in the fabric tab, the ones from /draper-sim, the invented examples */
    const seen = new Set(), list = [];
    for (const [card, from] of [...(ctx.S.pr.cards || []).map((k) => [k.card, 'this project']), ...local.get(CARDS_KEY, []).map((k) => [k, 'yours']), ...(ctx.S.simCards || []).map((k) => [k, 'yours']), ...CARDS.map((k) => [k, 'invented'])]) { if (!card || seen.has(card.name)) continue; seen.add(card.name); list.push({ card, text: `${card.name} (${from})` }); }
    const cardNamed = (name) => (list.find((k) => k.card.name === name) || {}).card || null;
    const a = Object.fromEntries(Object.entries(N.answers).map(([k, v]) => [k, v.choice]));
    const roles = ['main', a.layers === 'overlay' && 'overlay', a.sleeve_cloth === 'other' && 'other', a.layers === 'lining' && 'lining'].filter(Boolean);
    const cards = roles.map((role) => ({ role, card: cardNamed(N.cards[role]) })).filter((k) => k.card), cx = { cards };
    const kept = local.get(BODY_KEY, null), own = kept && kept.values && Object.keys(kept.values).length ? kept : null;
    const body = N.body === 'placeholder' ? { values: PLACEHOLDER, placeholder: true } : N.body === 'own' && own ? { values: own.values, placeholder: !!own.placeholder } : null;
    const views = [...new Set(N.pics.map((p) => p.view).filter(Boolean))];

    out.push(h('h2', {}, 'New from reference'), h('p', { class: 'dp-note' }, 'Five parts: the pictures, the cloth and the body, what the pictures show, the taste calls, the draft. The page does not read a picture. You look and answer, and say how sure each answer is. Whatever is guessed, or cannot be seen in the pictures given, is listed on the project as an assumption.'));
    out.push(h('div', { class: 'dp-row' }, button('fill in Demo A (invented)', () => demo('a'), { id: 'newDemoA' }), button('fill in Demo B (invented)', () => demo('b'), { id: 'newDemoB' }), button('start again', () => { for (const p of N.pics) URL.revokeObjectURL(p.url); Object.assign(N, { pics: [], answers: {}, tastes: {}, body: '', cards: { main: '', overlay: '', other: '', lining: '' }, name: '', why: '', error: '', done: null }); redraw(); }, { id: 'newReset' })));
    function demo(k) { N.answers = F.demoAnswers(k); N.tastes = { ...F.DEMO[k].tastes }; N.body = 'placeholder'; N.cards = { main: '', overlay: '', other: '', lining: '', ...DEMO_CARDS[k] }; N.name = F.DEMO[k].name; N.error = ''; N.done = null; redraw(); ctx.status(`${F.DEMO[k].name}: the answers are filled in. The body is the PLACEHOLDER one and the cards are invented.`); }

    /* 1 */
    out.push(h('h2', {}, '1. Pictures'), h('p', { class: 'dp-note' }, 'They stay on this device, in this page, until it is closed. They are not kept with the project: add them under project if they should be.'));
    out.push(h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, 'add pictures', h('input', { type: 'file', id: 'newPics', accept: 'image/*', multiple: true, onchange: (e) => { for (const f of [...e.target.files]) { const url = URL.createObjectURL(f); N.pics.push({ url, name: f.name, view: '' }); } e.target.value = ''; redraw(); } }))));
    if (N.pics.length) {
      const strip = h('div', { id: 'newStrip' }); strip.style.cssText = 'display:flex;gap:8px;overflow-x:auto;position:sticky;top:-18px;z-index:1;padding:6px 0;background:var(--color-ground)';
      N.pics.forEach((p, i) => { const url = p.url, img = h('img', { src: url, alt: `Reference ${i + 1}${p.view ? `, ${p.view}` : ''}` }); img.style.cssText = `display:block;height:${globalThis.innerHeight < 760 ? 64 : 120}px;width:auto;max-width:none`; const cell = h('div', {}, img, h('p', { class: 'dp-note' }, `${i + 1}${p.view ? `: ${p.view}` : ''}`)); cell.style.cssText = 'flex:none'; strip.append(cell); });
      out.push(strip);
      N.pics.forEach((p, i) => out.push(h('div', { class: 'dp-pair' }, pick(`Picture ${i + 1} shows`, [['', 'choose…'], ...F.VIEWS.map(([v, t]) => [v, `the ${t}`]), ['other', 'something else']], p.view, (v) => { p.view = v; redraw(); }, `newView${i}`), button('remove', () => { URL.revokeObjectURL(p.url); N.pics.splice(i, 1); redraw(); }, { id: `newDrop${i}` }))));
    }
    { const miss = F.VIEWS.filter(([v]) => !views.includes(v)).map(([, t]) => t);
      out.push(h('p', { class: miss.length ? 'dp-say' : 'dp-note', id: 'newViews' }, miss.length ? `No ${miss.join(', ')} view yet. Add one if you have it. Without it, every answer that needs that view is marked low confidence, whatever you say.` : 'Front, back, side and a close-up are all here.')); }

    /* 2 */
    out.push(h('h2', {}, '2. Cloth and body'), h('p', { class: 'dp-note' }, 'The main cloth decides the block: from 10 % stretch across it is drafted as a knit, under that as a woven. Make a card of your own cloth under fabric.'));
    for (const role of roles) out.push(pick(ROLE_SAY[role], [['', 'choose…'], ...list.map((k) => [k.card.name, k.text])], N.cards[role], (v) => { N.cards[role] = v; N.done = null; redraw(); }, `newCard-${role}`));
    { const m = cards.find((k) => k.role === 'main'); if (m) out.push(h('p', { class: 'dp-note', id: 'newCloth' }, `${m.card.name} stretches ${m.card.stretch.weft_pct} % across: ${F.isStretch(m.card) ? 'a knit block, a tenth smaller than the body' : 'a woven block, with ease'}.${/invented/.test(m.card.source || '') ? ' This card is invented.' : ''}`)); }
    out.push(pick('Body', [['', 'choose…'], ['placeholder', 'the PLACEHOLDER body (round numbers, not a body)'], ['own', own ? `the measurements on this device${own.placeholder ? ' (they are the PLACEHOLDER ones)' : ''}` : 'my measurements (none entered yet: blocks tab)']], N.body, (v) => { N.body = v; N.done = null; redraw(); }, 'newBody'));
    if (N.body === 'own' && !own) out.push(h('p', { class: 'dp-say', id: 'newBodySay' }, '! No measurements are kept on this device. Enter them under blocks, then come back.'));
    if (body && body.placeholder) out.push(h('p', { class: 'dp-say', id: 'newBodySay' }, '! PLACEHOLDER measurements: round numbers for testing, not a body. The project will say so. Replace them before cutting cloth.'));

    /* 3 */
    out.push(h('h2', {}, '3. What the pictures show'));
    if (!cards.some((k) => k.role === 'main')) out.push(h('p', { class: 'dp-say', id: 'newNeedCard' }, 'Choose the main cloth first: the questions depend on it.'));
    else {
      const R = F.read(N.answers, views, cx), qs = F.questions(N.answers, cx);
      for (const q of qs) {
        const none = q.views.every((v) => !views.includes(v)), o = q.options.find((k) => k.id === q.choice), put = (patch) => { N.answers[q.id] = { choice: q.choice, confidence: q.confidence, ...patch }; N.done = null; N.error = ''; redraw(); };
        out.push(h('div', { class: 'dp-ref', 'data-question': q.id },
          pick(q.question, [['', 'choose…'], ...q.options.map((k) => [k.id, k.label])], q.choice || '', (v) => { if (v) put({ choice: v }); else { delete N.answers[q.id]; redraw(); } }, `newQ-${q.id}`),
          o && o.note && h('p', { class: 'dp-note' }, o.note),
          q.id === 'closure' && h('p', { class: 'dp-note', id: 'newClosureWhy' }, F.closures(N.answers, cx).why),
          q.id === 'closure' && q.choice === 'zipper' && field('Why only a zipper will do', h('input', { type: 'text', id: 'newWhy', value: N.why, oninput: (e) => { N.why = e.target.value; } })),
          pick('How sure', [['', 'choose…'], ...F.CONFIDENCE], q.confidence || '', (v) => put({ confidence: v || null }), `newSure-${q.id}`),
          h('p', { class: 'dp-note', 'data-low': none ? 'yes' : null }, none ? `! Read from the ${q.views.map((v) => Object.fromEntries(F.VIEWS)[v]).join(' or ')} view, and none is here: low confidence.` : `Read from the ${q.views.map((v) => Object.fromEntries(F.VIEWS)[v]).join(' or ')} view.`)));
      }
      out.push(h('p', { class: 'dp-note', id: 'newLeft' }, R.unanswered.length ? `${R.unanswered.length} of ${qs.length} still to answer.` : `All ${qs.length} answered.`));
      if (R.assumptions.length) out.push(h('p', { class: 'dp-say', id: 'newAssumed' }, `Assumptions so far:\n${R.assumptions.map((x) => `! ${x}`).join('\n')}`));

      /* 4 */
      out.push(h('h2', {}, '4. Taste calls'), h('p', { class: 'dp-note' }, 'Nothing is chosen for you. Each choice is kept with the project, with what it costs.'));
      const calls = body ? F.tradeoffs({ answers: N.answers, tastes: N.tastes, body, cards }) : [];
      if (!body) out.push(h('p', { class: 'dp-note' }, 'Choose the body first: the numbers come from it.'));
      else if (!calls.length) out.push(h('p', { class: 'dp-note', id: 'newNoCalls' }, a.garment ? 'This design has none yet.' : 'Answer what it is first.'));
      for (const t of calls) out.push(h('div', { class: 'dp-rev dp-rev--ask', 'data-taste': t.id }, h('p', { class: 'dp-lead' }, t.question),
        t.options.map((o) => h('div', { class: 'dp-rev-opt' }, button(`${N.tastes[t.id] === o.id ? '● ' : ''}${o.label}${t.suggested === o.id ? ' (matches the fit you read)' : ''}`, () => { N.tastes[t.id] = o.id; N.done = null; N.error = ''; redraw(); }, { go: N.tastes[t.id] === o.id, id: `newT-${t.id}-${o.id}` }), h('p', { class: 'dp-note' }, o.consequence)))));

      /* 5 */
      out.push(h('h2', {}, '5. Draft'), field('Name of the project', h('input', { type: 'text', id: 'newName', value: N.name, oninput: (e) => { N.name = e.target.value; } })));
      out.push(h('div', { class: 'dp-row' }, button('draft the project', async () => {
        N.error = ''; N.done = null; let r = null;
        try { r = F.draft({ answers: N.answers, tastes: N.tastes, views, body, cards, name: N.name, why: N.why }); } catch (e) { if (!(e instanceof M.DraperError)) throw e; N.error = e.message; redraw(); ctx.status('! Not drafted. The reason is under the button.'); return; }
        const w = walkAll(r.pattern), bad = w.filter((x) => !x.ok).length;
        N.done = { name: r.project.name, pieces: Object.keys(r.pattern.pieces).length, steps: r.project.steps.length, walk: `${w.length} seams checked, ${bad ? `! ${bad} do not match` : 'all match'}.`, errors: r.review.errors.map((x) => x.text), warnings: r.review.warnings.length, asks: r.review.asks.length, assumptions: r.assumptions, lines: r.lines };
        await ctx.keep(r.project); await ctx.open(r.project, new Map(), `${r.project.name}: drafted from the checklist. ${N.done.walk}`);
      }, { go: true, id: 'newDraft' })));
      if (N.error) out.push(h('p', { class: 'dp-say dp-say--bad', id: 'newError' }, `! ${N.error}`));
    }
    if (N.done) {
      const D = N.done;
      out.push(h('h2', {}, `Drafted: ${D.name}`), h('p', { class: 'dp-say', id: 'newDone' }, [`${D.pieces} pieces from the block and ${D.steps} steps. ${D.walk}`, D.errors.length ? `! The review has ${D.errors.length} thing${D.errors.length === 1 ? '' : 's'} to put right:\n${D.errors.map((x) => `! ${x}`).join('\n')}` : 'The review has nothing that stops printing.', `${D.warnings} to look at and ${D.asks} still to decide, under review.`, ...D.lines].join('\n')),
        h('p', { class: 'dp-say', id: 'newDoneAssumed' }, D.assumptions.length ? `Assumed:\n${D.assumptions.map((x) => `! ${x}`).join('\n')}` : 'Nothing was assumed.'),
        h('p', { class: 'dp-note' }, 'The project is open. Its steps are under project, its choices and assumptions under review and in its notes.'));
    }
    return out.flat().filter(Boolean);
  },
};
