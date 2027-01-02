/* hand-slots-view.js — the context slots on screen: under a letter in the
   chooser, and /hand#/picks, which shows what slots her letters have and what
   the system slant does to the letters she chose. What a slot is, hand-slots.js;
   what the slant does, hand-shear.js. Read docs/hand-slots-plan.md.

   NOTHING HERE ASKS HER ANYTHING. Every slot already has its form, the main
   one; a slot is opened only by a tap, and put back by another. */

import { slotsOf, slotText, slotsReport, wordsText, sidesText, gridOf, gridText, notFirst, ownAt, ownCount, giveOwn, backToMain, earlier, SLOT_N, SLOT_LEAST } from './hand-slots.js';
import { shearedPicks, shearText, leftAlone, leftText, stemRows, stemText, stemSays, pairSvg, SHEAR_SHOWN } from './hand-shear.js';
import { feetOf, footText, footSvg, clippedOf, clippedText } from './hand-foot.js';
import { classReport } from './hand-context.js';
import { noClass } from './hand-coverage.js';
import { examplesOf, kindsOf } from './hand-ideal.js';
import { unitOf } from './hand-choose.js';
import { slantTargets, targetText, wouldTurn, turnSays, turnsText } from './hand-slant.js';
import { twoSlants, bothTurns, testText, targetsText, sizesText, bothSays, bothText } from './hand-families.js';

const FIRST = 6;                       // slots drawn before the rest are folded away
export const ASKED_LETTERS = 'tfrs';   // the four she feels most strongly about: the small ones, which stand anywhere in a word (Eva, Jan 1)
const some = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const pause = () => new Promise((r) => setTimeout(r, 0));

/* here: { data(): the chooser's { glyphs, cc, sys }, picks(), own(), save(targetSlots), edit(ch, key), editing(): key | null,
   tile(canvas, strokes or example, box, k, chosen), scale(canvas, list) } */
export function mount({ $, esc, here }) {
  const slotsFor = (ch) => slotsOf(here.data().glyphs.get(ch) || [], here.data().cc);
  const inkOf = (e) => e && (e.ink || e.median);
  const today = () => new Date().toISOString().slice(0, 10);

  async function forLetter(ch, gone) {
    const host = $('chooseSlots'), all = slotsFor(ch), main = (here.picks() || {})[ch], open = all.filter((s) => s.offered), few = all.filter((s) => s.n && !s.offered), old = earlier(here.own(), ch, open);
    host.hidden = !all.length;
    if (!all.length) return;
    const own = (s) => ownAt(here.own(), ch, s.key), list = [...open.filter(own), ...open.filter((s) => !own(s))], count = ownCount(here.own(), ch);
    const item = (s, i) => { const e = own(s), on = here.editing() === s.key; return `<li data-slot="${esc(s.key)}"${e ? ' data-own' : ''}${on ? ' aria-current="true"' : ''}>
      <div class="hd-slot-pair">${main || e ? `<figure><canvas data-slot-form="${i}"></canvas><figcaption>${e ? `its own, from “${esc(e.word || '')}”` : `your main ${esc(ch)}`}</figcaption></figure>` : ''}<figure><canvas data-slot-usual="${i}"></canvas><figcaption>what you usually write here</figcaption></figure></div>
      <p><b>${esc(slotText(s.key))}</b><br>${some(s.n, 'clean example')}${s.solid ? '' : ', thin'}: ${esc(wordsText(s, 4))}</p>
      ${main ? `<div class="hd-row"><button type="button" class="hd-btn" data-slot-edit="${esc(s.key)}">${e ? 'choose another' : 'give it its own form'}</button>${e ? `<button type="button" class="hd-btn" data-slot-main="${esc(s.key)}">back to my main ${esc(ch)}</button>` : ''}</div>` : ''}</li>`; };
    const moved = notFirst(all);
    host.innerHTML = `<h2>${esc(ch)} beside other letters</h2>
      <p class="hd-ideal-say">${!main ? `Choose your main ${esc(ch)} above first. It will stand in every slot below.` : count ? `${some(count, 'slot')} ${count === 1 ? 'has its' : 'have their'} own form. Every other slot uses your main ${esc(ch)}.` : `Every slot uses your main ${esc(ch)}. Give one its own form only where you want it; there is nothing you have to answer here.`}${ch !== ch.toLowerCase() && !moved ? ` Every ${esc(ch)} in your words begins its word, so only the letter after it differs.` : ''}</p>
      ${list.length ? `<ul class="hd-slots">${list.slice(0, FIRST).map(item).join('')}</ul>` : `<p class="hd-trend">No slot has ${SLOT_LEAST} clean examples yet.</p>`}
      ${list.length > FIRST ? `<details id="slotsMore"><summary>${some(list.length - FIRST, 'more slot')}</summary><ul class="hd-slots">${list.slice(FIRST).map((s, i) => item(s, i + FIRST)).join('')}</ul></details>` : ''}
      ${few.length ? `<p class="hd-trend" data-slot-few>Written too little to offer (under ${SLOT_LEAST}): ${few.map((s) => `${esc(slotText(s.key))} ${s.n}`).join('; ')}.</p>` : ''}
      ${old.length ? `<div data-slot-old><p class="hd-trend">Chosen for neighbours that are not grouped this way now, or have too few examples left. Kept, and in the file:</p>${old.map((x) => `<div class="hd-row"><span>${esc(slotText(x.key))}, from “${esc(x.entry.word || '')}”</span><button type="button" class="hd-btn" data-slot-main="${esc(x.key)}">back to my main ${esc(ch)}</button></div>`).join('')}</div>` : ''}`;
    host.querySelectorAll('[data-slot-edit]').forEach((b) => b.addEventListener('click', () => here.edit(ch, b.dataset.slotEdit)));
    host.querySelectorAll('[data-slot-main]').forEach((b) => b.addEventListener('click', () => here.save(backToMain(here.own(), ch, b.dataset.slotMain, today()), ch)));
    const draw = async (from, to) => {
      for (let i = from; i < Math.min(to, list.length); i++) {
        await pause();
        if (gone() || !host.querySelector(`[data-slot-usual="${i}"]`)) return;
        const s = list[i], ink = inkOf(own(s)) || inkOf(main), ex = examplesOf(s.glyphs, 40), usual = ex.length && kindsOf(ex, 1)[0].x;
        const a = host.querySelector(`[data-slot-form="${i}"]`), b = host.querySelector(`[data-slot-usual="${i}"]`), z = here.scale(b, [ink, usual].filter(Boolean));
        if (a) here.tile(a, ink, z.box, z.k, !!own(s));
        if (usual) here.tile(b, usual, z.box, z.k);
      }
    };
    const more = $('slotsMore');
    if (more) more.addEventListener('toggle', () => { if (more.open && !more.dataset.drawn) { more.dataset.drawn = '1'; draw(FIRST, Infinity); } });
    await draw(0, FIRST);
  }

  /* The slant from her stems, over everything she has written: worked out once for what is loaded. */
  let made = { of: null, t: null };
  const targets = () => { const { glyphs, sys } = here.data(); if (made.of !== sys) made = { of: sys, t: slantTargets(sys.natural, glyphs, unitOf) }; return made.t; };
  let both = { of: null, t: null };
  const twos = () => { const { glyphs, sys } = here.data(); if (both.of !== sys) both = { of: sys, t: twoSlants(sys.natural, glyphs, unitOf) }; return both.t; };
  async function slantPart() {
    const host = $('picksTarget'), { sys } = here.data();
    host.innerHTML = '<p class="hd-trend">Reading every stem you have written…</p>';
    await pause();
    if (here.data().sys !== sys) return;
    const t = targets(), rows = wouldTurn(here.picks(), t);
    host.innerHTML = `${targetText(t, sys).map((x) => `<p>${esc(x)}</p>`).join('')}${rows.length ? `<p>${esc(turnsText(rows))}</p><div class="hd-cat-scroll"><table class="hd-slot-table"><thead><tr><th>letter</th><th>its stem</th><th>turned today</th><th>would be turned</th></tr></thead><tbody>${rows.map((r) => `<tr data-would="${esc(r.ch)}"><td>${esc(r.ch)}</td>${turnSays(r).map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}`;
    await pause();
    if (here.data().sys !== sys) return;
    const two = twos(), list = bothTurns(here.picks(), two);
    $('picksTwo').innerHTML = `${testText(two).map((x) => `<p>${esc(x)}</p>`).join('')}${targetsText(two).map((x) => `<p>${esc(x)}</p>`).join('')}${list.length ? `<p>${esc(sizesText(list))} Below, by the middle half of each stem.</p><div class="hd-cat-scroll"><table class="hd-slot-table"><thead><tr><th>letter</th><th>group</th><th>its stem</th><th>turned today</th><th>with one slant</th><th>with two</th></tr></thead><tbody>${list.map((r) => `<tr data-both="${esc(r.ch)}"><td>${esc(r.ch)}</td>${bothSays(r).map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}`;
  }

  /* The classes the slots are made of, as the page and the copied text say them. */
  const classes = () => classReport(here.data().cc);
  const classText = () => { const c = classes(); return ['The classes:', `  ${c.head}`, ...c.exits.map((x) => `  ${x.lifted ? '' : 'left at '}${x.text}: ${x.letters.join(' ')}${x.note ? ` (${x.note})` : ''}`), ...c.entries.map((x) => `  climbs to ${x.text}: ${x.letters.join(' ')}`), `  ${noClass([...here.data().glyphs.values()].flat(), here.data().cc)}`, ...c.notes.map((x) => `  ${x}`)]; };
  const gridHtml = (slots) => { const g = gridOf(slots); return g.rows.length ? `<div class="hd-cat-scroll"><table class="hd-slot-table" data-grid><thead><tr><th>clean examples</th>${g.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${g.rows.map((r, i) => `<tr><th>${esc(r)}</th>${g.n[i].map((n) => `<td${n && n < SLOT_N ? ' class="hd-slot-thin"' : ''}>${n || ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''; };
  /* /hand#/picks */
  function report() {
    const { glyphs, sys } = here.data(), letters = [...ASKED_LETTERS].filter((ch) => glyphs.has(ch)), rows = shearedPicks(here.picks(), here.own()), would = wouldTurn(here.picks(), targets());
    const two = twos(), both = bothTurns(here.picks(), two);
    return [...letters.flatMap((ch) => { const s = slotsFor(ch); return [...gridText(ch, s), '', ...slotsReport(ch, s), ...sidesText(s).map((x) => `  ${x}`), '']; }), ...classText(), '', 'One slant, or two:', ...testText(two), ...targetsText(two), sizesText(both), ...bothText(both), '', `Turned ${SHEAR_SHOWN}° or more: ${rows.length}.`, ...rows.map((r) => `  ${r.ch}${r.key ? ` (${slotText(r.key)})` : ''}${r.word ? ` from “${r.word}”` : ''}: ${shearText(r)}`), ...leftText(leftAlone(here.picks())), '', ...stemText(stemRows(here.picks())), ...stemRows(here.picks()).map((r) => `  ${r.ch}: ${stemSays(r).join(', ')}`), '', ...clippedText(clippedOf(here.picks(), glyphs)), '', 'The last foot, before and after:', ...feetOf(here.picks()).map((r) => `  ${footText(r)}`), '', ...targetText(targets(), sys), turnsText(would), ...would.map((r) => `  ${r.ch}: stem ${turnSays(r).join(' | ')}`)].join('\n');
  }
  function picksPage() {
    const { glyphs } = here.data(), table = (ch) => {
      const s = slotsFor(ch).filter((x) => x.n || x.flagged);
      if (!s.length) return `<section data-slots-of="${esc(ch)}"><h3>${esc(ch)}</h3><p class="hd-trend">No ${esc(ch)} in your words yet.</p></section>`;
      return `<section data-slots-of="${esc(ch)}"><h3><a href="#/choose/${encodeURIComponent(ch)}">${esc(ch)}</a> <span class="hd-item-earlier">${some(s.reduce((a, x) => a + x.n, 0), 'clean example')} in ${some(s.filter((x) => x.n).length, 'slot')}</span></h3>
        ${gridHtml(s)}
        ${sidesText(s).map((x) => `<p class="hd-trend">${esc(x)}</p>`).join('')}
        <div class="hd-cat-scroll"><table class="hd-slot-table"><thead><tr><th>slot</th><th>clean</th><th>words</th><th>form</th></tr></thead><tbody>${s.map((x) => `<tr data-slot="${esc(x.key)}"${x.offered ? '' : ' class="hd-slot-thin"'}><td>${esc(slotText(x.key))}</td><td>${x.n}</td><td>${esc(wordsText(x))}${x.flagged ? ` <span class="hd-trend">${x.flagged} with a doubtful cut, not counted</span>` : ''}</td><td>${ownAt(here.own(), ch, x.key) ? 'its own' : x.offered ? (x.solid ? 'main' : 'main; thin') : 'too few to offer'}</td></tr>`).join('')}</tbody></table></div></section>`;
    };
    const rest = [...glyphs.keys()].filter((ch) => /^[A-Za-z]$/.test(ch) && !ASKED_LETTERS.includes(ch)).sort((a, b) => (a === a.toLowerCase()) - (b === b.toLowerCase()) || (a < b ? -1 : 1));
    $('picksClasses').innerHTML = classText().slice(1).map((x) => `<p>${esc(x.trim())}</p>`).join('');
    $('picksSlots').innerHTML = [...ASKED_LETTERS].map(table).join('') + (rest.length ? `<details id="picksRest"><summary>every other letter</summary></details>` : '');
    if ($('picksRest')) $('picksRest').addEventListener('toggle', (e) => { if (e.target.open && e.target.children.length === 1) e.target.insertAdjacentHTML('beforeend', rest.map(table).join('')); });
    const rows = shearedPicks(here.picks(), here.own());
    $('picksShear').innerHTML = rows.length ? rows.map((r) => `<figure class="hd-shear" data-shear="${esc(r.ch)}">${pairSvg(r)}<figcaption><b>${esc(r.ch)}</b>${r.word ? ` from “${esc(r.word)}”` : ''}${r.key ? `, for ${esc(slotText(r.key))}` : ''}: ${esc(shearText(r))}</figcaption></figure>`).join('') : `<p class="hd-trend">None of your picks is turned ${SHEAR_SHOWN}° or more.</p>`;
    $('picksFeet').innerHTML = feetOf(here.picks()).map((r) => `<figure class="hd-shear" data-foot-of="${esc(r.ch)}">${r.foot ? footSvg(r) : ''}<figcaption>${esc(footText(r))}</figcaption></figure>`).join('') || '<p class="hd-trend">None of these chosen yet.</p>';
    const stems = stemRows(here.picks()), ends = clippedText(clippedOf(here.picks(), glyphs));
    $('picksStems').innerHTML = `${stemText(stems).map((t) => `<p>${esc(t)}</p>`).join('')}<details><summary>every letter</summary><div class="hd-cat-scroll"><table class="hd-slot-table"><thead><tr><th>letter</th><th>stem</th><th>turned</th></tr></thead><tbody>${stems.map((r) => `<tr data-stem-of="${esc(r.ch)}"><td>${esc(r.ch)}</td>${stemSays(r).map((t) => `<td>${esc(t)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    $('picksEnds').innerHTML = `<p>${esc(ends[0])}</p>${ends.length > 1 ? `<ul>${ends.slice(1).map((t) => `<li>${esc(t.trim())}</li>`).join('')}</ul>` : ''}`;
    $('picksLeft').innerHTML = leftText(leftAlone(here.picks())).map((t) => `<p>${esc(t)}</p>`).join('');
    return slantPart();
  }
  const take = (ch, key, entry) => here.save(giveOwn(here.own(), ch, key, entry), ch);
  return { forLetter, picksPage, report, slotsFor, take };
}
