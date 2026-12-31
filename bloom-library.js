/* bloom-library.js — the design library on /bloom: Save, Save as…, the Library panel, the unsaved-changes marker and the
   drafts kept on this device. The other half is netlify/functions/bloom-library/; read docs/bloom-library.md first.

   THREE RULES
   1. The file format is bloom-file.js's and opening is bloom.js's own load. This module never reads a control: the page
      hands it `text()` (the design file), `open(text, name)` and `thumb()`.
   2. NOTHING IS SILENTLY DISCARDED. Unsaved work is written to this device half a second after every change. Whatever is
      about to be replaced (by opening, loading a file, Reset or a restore) is put on the KEPT list first, and a save that
      fails leaves everything where it was and says so.
   3. The library asks the network nothing until it is used, so without it (no passphrase set, no connection, another
      host) the page is what it always was.

   Two devices: a save carries the revision it was opened at. If the library's is newer the server refuses and the page
   asks; the version you replace is put on the kept list. */

const TOKEN = 'bloom.library.token.v1', DRAFT = 'bloom.library.draft.v1.', KEPT = 'bloom.library.kept.v1', TAB = 'bloom.library.tab';
const KEPT_MAX = 20, SAVE_WAIT_MS = 25000, NOTICE_MS = 500;
const PATH = '/api/library';
/* The function lives on Netlify. If another host serves the domain, the page reaches the same library there. */
const OTHER_HOST = 'https://eva-maskalenko.netlify.app';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };
const btn = (label, onclick, cls = '') => el('button', { type: 'button', className: `bl-btn ${cls}`.trim(), textContent: label, onclick });
const $ = (id) => document.getElementById(id);
const when = (t) => { const d = new Date(t), n = new Date(); const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? `today ${time}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' })}, ${time}`; };
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
/* two files are the same design when they differ only in when they were written */
export function designKey(text) { try { const d = JSON.parse(text); delete d.savedAt; return JSON.stringify(d); } catch { return String(text); } }

const store = {                                         // localStorage may be full or refused: say so, never throw
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  drop(k) { try { localStorage.removeItem(k); } catch { /* nothing to do */ } },
};

class Refused extends Error { constructor(code, message, more = {}) { super(message); this.code = code; Object.assign(this, more); } }

export function mountLibrary(page) {
  const bar = $('libBar'), note = $('libNote'), dialog = $('libDialog'), view = $('libView'), title = $('libTitle'), said = $('libSaid');
  let entry = null;                                     // the library design on the page: { id, name, rev }
  let baseKey = designKey(page.text());                 // the design as last saved or opened
  let dirty = false, busy = false, timer = 0, base = null, lostId = null, lists = null;
  let tab = null; try { tab = sessionStorage.getItem(TAB) || newId(); sessionStorage.setItem(TAB, tab); } catch { tab = newId(); }

  /* ---------- what is on the page, and the draft ---------- */
  function paintBar() {
    $('libName').textContent = entry ? entry.name : 'Untitled';
    $('libMark').hidden = !dirty;
    bar.dataset.dirty = String(dirty);
    $('libSave').textContent = busy ? 'Saving…' : 'Save';
    for (const b of ['libSave', 'libSaveAs']) $(b).disabled = busy;
  }
  function look() {                                     // compare, mark, keep the draft
    clearTimeout(timer); timer = 0;
    const text = page.text();
    dirty = designKey(text) !== baseKey;
    if (!dirty) store.drop(DRAFT + tab);
    else if (!store.set(DRAFT + tab, { text, at: Date.now(), entry })) tell('! This browser has no room to keep a draft. Save or download the design before you leave.');
    paintBar();
    return text;
  }
  function changed() { if (!timer) timer = setTimeout(look, NOTICE_MS); }

  const kept = () => store.get(KEPT) || [];
  function keep(item) {                                 // -> true once it is safely on this device
    const k = designKey(item.text), list = kept().filter((x) => designKey(x.text) !== k);
    list.unshift({ id: newId(), ...item });
    return store.set(KEPT, list.slice(0, KEPT_MAX));
  }
  /* before the page's design is replaced. Returns the kept item, null when there was nothing unsaved. */
  function setAside(why) {
    const text = look();
    if (!dirty) return null;
    const item = { text, at: Date.now(), entry, name: entry ? entry.name : 'Untitled', why };
    if (!keep(item)) throw new Refused('no-room', 'There are unsaved changes and this browser has no room to keep them. Save or download the design first.');
    store.drop(DRAFT + tab);
    return kept()[0];
  }
  function settle(next, text) { entry = next; baseKey = designKey(text); store.drop(DRAFT + tab); dirty = false; paintBar(); changed(); }

  /* ---------- saying things ---------- */
  function tell(message, ...actions) {
    note.replaceChildren(el('span', { textContent: message }), ...actions);
    note.hidden = !message;
  }
  const say = (m, ...actions) => { said.replaceChildren(...(m ? [el('span', { textContent: m }), ...actions] : [])); said.hidden = !m; };
  const keptNote = (k) => (k ? ' Your unsaved changes were kept on this device.' : '');
  const bringBack = (k) => (k ? [btn('Bring them back', () => restoreKept(k.id), 'bl-btn--small')] : []);

  /* ---------- the network ---------- */
  async function once(method, url, body, token) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), SAVE_WAIT_MS);
    try {
      const res = await fetch(url, { method, signal: stop.signal, cache: 'no-store', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
      let data = null; try { data = JSON.parse(await res.text()); } catch { /* not the library answering */ }
      return { res, data };
    } catch { throw new Refused('offline', 'The library could not be reached.'); } finally { clearTimeout(t); }
  }
  async function findBase() {
    if (base !== null) return base;
    const hosts = [''].concat(/(^|\.)eva-maskalenko\.com$/.test(location.hostname) ? [OTHER_HOST] : []);
    for (const h of hosts) {
      const { data } = await once('GET', `${h}${PATH}/status`);
      if (data && data.library === 'bloom') { base = h; return h; }
    }
    throw new Refused('absent', 'This copy of the site has no design library.');
  }
  async function call(method, path = '', body = null) {
    const h = await findBase();
    const saved = store.get(TOKEN);
    if (path !== '/login' && (!saved || !(saved.expires > Date.now()))) throw new Refused('signed-out', '');
    const { res, data } = await once(method, `${h}${PATH}${path}`, body, path === '/login' ? null : saved.token);
    if (res.ok && data) return data;
    if (data && data.code === 'signed-out') store.drop(TOKEN);
    throw new Refused((data && data.code) || 'server', (data && data.error) || `The library answered with an error (${res.status}).`, data || {});
  }

  /* ---------- the dialog ---------- */
  function show(heading, ...content) { title.textContent = heading; view.replaceChildren(...content.filter(Boolean)); if (!dialog.open) dialog.showModal(); }
  $('libClose').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (!dialog.open) { say(''); view.replaceChildren(); } });   // the event comes late: it may be open again

  /* asks for the passphrase, then does `then`. The passphrase is sent once and never stored. */
  function signIn(then) {
    const input = el('input', { type: 'password', id: 'libPass', autocomplete: 'current-password', required: true });
    const go = el('button', { type: 'submit', className: 'bl-btn bl-btn--primary', textContent: 'Open the library' });
    const form = el('form', { className: 'bl-lib-form' },
      el('input', { type: 'text', name: 'username', autocomplete: 'username', value: 'bloom-library', hidden: true }),
      el('label', { htmlFor: 'libPass', textContent: 'Passphrase' }), input,
      el('p', { className: 'bl-lib-small', textContent: 'Asked once on each device.' }), go);
    form.onsubmit = async (e) => {
      e.preventDefault(); go.disabled = true; say('');
      try { store.set(TOKEN, await call('POST', '/login', { passphrase: input.value })); await then(); }
      catch (x) { say(`✕ ${x.message}`); go.disabled = false; input.select(); }
    };
    say(''); show('Library', form); input.focus();
  }
  /* run a library action; sign in first if it needs that, then carry on with it */
  async function withLibrary(fn, onFail) {
    try { return await fn(); } catch (e) {
      if (!(e instanceof Refused)) throw e;
      if (e.code === 'signed-out') { signIn(() => withLibrary(fn, onFail)); return null; }
      onFail(e); return null;
    }
  }
  function nameForm(heading, label, value, action) {
    const input = el('input', { type: 'text', id: 'libNameField', value, maxLength: 80, required: true, autocomplete: 'off' });
    const form = el('form', { className: 'bl-lib-form' }, el('label', { htmlFor: 'libNameField', textContent: 'Name' }), input,
      el('div', { className: 'bl-actions' }, btn('Cancel', () => dialog.close()), el('button', { type: 'submit', className: 'bl-btn bl-btn--primary', textContent: label })));
    form.onsubmit = (e) => { e.preventDefault(); if (input.value.trim()) action(input.value.trim()); };
    say(''); show(heading, form); input.focus(); input.select();
  }

  /* ---------- saving ---------- */
  async function saving(fn, what) {
    if (busy) return;
    busy = true; paintBar(); tell('');
    const text = look();
    try {
      await withLibrary(() => fn(text), (e) => {
        look();
        const m = e.code === 'offline'
          ? `✕ Not saved: the library could not be reached. ${dirty ? 'The design is kept on this device.' : 'The design is still on the page.'}`
          : e.code === 'not-configured' ? '✕ Not saved: the library is not set up yet (BLOOM_LIBRARY_PASSPHRASE is missing in Netlify). The design is kept on this device.'
            : `✕ Not saved. ${e.message} The design is still here.`;
        tell(m, btn('Try again', () => saving(fn, what), 'bl-btn--small'));
        if (dialog.open) say(m);
      });
    } finally { busy = false; paintBar(); }
  }
  function saved(e, text, message) { lostId = null; if (dialog.open) dialog.close(); settle({ id: e.id, name: e.name, rev: e.rev }, text); tell(message); }
  const create = (name) => saving(async (text) => {
    lostId = lostId || newId();                         // kept across a retry, so a save whose answer was lost is not saved twice
    let r;
    try { r = await call('POST', '', { id: lostId, name, design: text, thumb: page.thumb() }); }
    catch (e) {
      if (e.code !== 'changed') throw e;
      const there = await call('GET', `/${lostId}`);
      if (designKey(there.design) !== designKey(text)) { lostId = newId(); r = await call('POST', '', { id: lostId, name, design: text, thumb: page.thumb() }); } else r = there;
    }
    saved(r.entry, text, `Saved as ${r.entry.name}.`);
  });
  const saveAs = () => nameForm('Save as', 'Save', entry ? `${entry.name} copy` : '', create);
  function save() {
    if (!entry) return nameForm('Save to the library', 'Save', '', create);
    return saving(async (text) => {
      const at = entry;
      try { saved((await call('PUT', `/${at.id}`, { design: text, rev: at.rev, thumb: page.thumb() })).entry, text, `Saved ${at.name}.`); }
      catch (e) {
        if (e.code === 'gone') { entry = null; paintBar(); tell(`! ${at.name} is no longer in the library. Save this one under a name.`); nameForm('Save to the library', 'Save', at.name, create); return; }
        if (e.code !== 'changed' && e.code !== 'in-trash') throw e;
        const there = await call('GET', `/${at.id}`);
        if (e.code === 'changed' && designKey(there.design) === designKey(text)) { saved(there.entry, text, `Saved ${at.name}.`); return; }
        clash(e, there);
      }
    });
  }
  /* the library's copy moved on: her choice, and the copy that loses is kept */
  function clash(e, there) {
    const trash = e.code === 'in-trash';
    const replace = btn(trash ? 'Restore it and save' : 'Replace it with this one', () => saving(async (text) => {
      if (trash) await call('POST', `/${there.entry.id}/restore`, {});
      if (!keep({ text: there.design, at: there.entry.updated, entry: null, name: there.entry.name, why: 'replaced in the library' })) throw new Refused('no-room', 'This browser has no room to keep the version you are replacing.');
      saved((await call('PUT', `/${there.entry.id}`, { design: text, rev: there.entry.rev, thumb: page.thumb() })).entry, text, `Saved ${there.entry.name}. The version it replaced was kept on this device.`);
    }));
    show(trash ? 'This design is in the trash' : 'Changed on another device',
      el('p', { textContent: trash ? `${there.entry.name} was put in the trash. Your design is still here and not saved yet.` : `${there.entry.name} was saved from somewhere else ${when(there.entry.updated)}, after you opened it here. Your design is still here and not saved yet.` }),
      el('div', { className: 'bl-actions bl-actions--stack' }, btn('Save this one as a copy', () => nameForm('Save as', 'Save', `${there.entry.name} copy`, create), 'bl-btn--primary'), replace, btn('Cancel', () => dialog.close())));
  }

  /* ---------- opening ---------- */
  function put(text, name, next, why) {                 // the one place the page's design is replaced by this module
    const problem = page.refuses(text);
    if (problem) throw new Refused('unreadable', problem);
    const k = setAside(why);
    page.open(text, name);
    return k;
  }
  const openEntry = (id) => withLibrary(async () => {
    say('Opening…');
    const r = await call('GET', `/${id}`);
    const k = put(r.design, r.entry.name, null, `you opened ${r.entry.name}`);
    settle({ id: r.entry.id, name: r.entry.name, rev: r.entry.rev }, page.text());
    dialog.close();
    tell(`Opened ${r.entry.name}.${keptNote(k)}`, ...bringBack(k));
  }, (e) => say(`✕ Not opened. ${e.message}`));
  function restoreKept(id) {
    const item = kept().find((x) => x.id === id);
    if (!item) return;
    try {
      const k = put(item.text, item.name, null, 'you brought back an earlier design');
      settle(item.entry || null, '');                   // it is unsaved work again: nothing in the library equals it
      store.set(KEPT, kept().filter((x) => x.id !== id));
      look();
      if (dialog.open) dialog.close();
      tell(`Brought back ${item.name}, from ${when(item.at)}. It is not saved.${keptNote(k)}`, ...bringBack(k));
    } catch (e) { if (!(e instanceof Refused)) throw e; tell(`✕ ${e.message}`); say(`✕ ${e.message}`); }
  }

  /* ---------- the panel ---------- */
  function openLibrary() {
    say(''); show('Library', el('p', { className: 'bl-lib-small', textContent: 'Reading the library…' }));
    return withLibrary(async () => { lists = await call('GET'); paintLibrary(); }, (e) => {
      const m = e.code === 'not-configured' ? '✕ The library is not set up yet: BLOOM_LIBRARY_PASSPHRASE is missing in Netlify. The rest of the page works as before, and unsaved work is kept on this device.'
        : `✕ ${e.message}${e.code === 'offline' ? ' Check the connection and try again.' : ''} Unsaved work is kept on this device.`;
      show('Library', el('p', { textContent: m }), e.code === 'absent' || e.code === 'not-configured' ? null : btn('Try again', openLibrary), keptSection());
    });
  }
  const change = (fn, done) => withLibrary(async () => { say(''); const r = await fn(); lists = await call('GET'); paintLibrary(); if (done) done(r); }, (e) => say(`✕ Nothing was changed. ${e.message}`));
  function card(e) {
    const pic = el('span', { className: 'bl-lib-pic' }, e.thumb ? el('img', { src: e.thumb, alt: '', loading: 'lazy' }) : null);
    const open = el('button', { type: 'button', className: 'bl-lib-open', onclick: () => openEntry(e.id) }, pic, el('span', { className: 'bl-lib-title', textContent: e.name }), el('span', { className: 'bl-lib-when', textContent: `saved ${when(e.updated)}${entry && entry.id === e.id ? ' · on the page' : ''}` }));
    open.setAttribute('aria-label', `Open ${e.name}`);
    return el('li', { className: 'bl-lib-card' }, open, el('div', { className: 'bl-lib-acts' },
      btn('Rename', () => nameForm('Rename', 'Rename', e.name, (name) => change(async () => { const r = await call('PUT', `/${e.id}`, { name }); if (entry && entry.id === e.id) { entry.name = r.entry.name; paintBar(); } }))),
      btn('Duplicate', () => change(() => call('POST', `/${e.id}/duplicate`, { id: newId() }))),
      btn('Delete', () => change(() => call('DELETE', `/${e.id}`), () => say(`${e.name} is in the trash for ${lists.limits.trashDays} days.`, btn('Undo', () => change(() => call('POST', `/${e.id}/restore`, {})), 'bl-btn--small'))))));
  }
  const row = (name, detail, ...actions) => el('li', { className: 'bl-lib-row' }, el('span', {}, el('span', { className: 'bl-lib-title', textContent: name }), el('span', { className: 'bl-lib-when', textContent: detail })), ...actions);
  function keptSection() {
    const list = kept();
    if (!list.length) return null;
    return el('section', { className: 'bl-lib-more', id: 'libKept' }, el('h3', { textContent: `Kept on this device (${list.length})` }),
      el('p', { className: 'bl-lib-small', textContent: `Unsaved designs this browser set aside. It keeps the last ${KEPT_MAX}.` }),
      el('ul', {}, ...list.map((x) => row(x.name, `${when(x.at)}${x.why ? `, when ${x.why}` : ''}`, btn('Bring back', () => restoreKept(x.id)), btn('Remove', () => { store.set(KEPT, kept().filter((y) => y.id !== x.id)); if (lists) paintLibrary(); else $('libKept').remove(); })))));
  }
  /* The three starter designs (designs/seed/), offered while the library is empty. Their ids are fixed, so adding them twice
     — or again after a connection dropped half way — never makes a second copy; one that is in the trash comes back out. */
  const starters = () => withLibrary(async () => {
    say('Adding…');
    const get = async (f) => { const r = await fetch(`designs/seed/${f}`, { cache: 'no-store' }).catch(() => null); if (!r || !r.ok) throw new Refused('offline', 'The starter designs could not be read.'); return r.text(); };
    for (const d of JSON.parse(await get('index.json')).designs.reverse()) {        // the list is newest first: the first one is saved last
      const id = `starter${d.file.replace(/\.bloom-design\.json$/, '').replace(/[^a-z0-9]/g, '')}`.padEnd(20, '0');
      const { entry: e } = await call('POST', '', { id, name: d.name, design: await get(d.file), thumb: d.thumb }).catch((x) => { if (x.code === 'changed' && x.entry) return x; throw x; });
      if (e.trashedAt) await call('POST', `/${id}/restore`, {});
    }
    say(''); lists = await call('GET'); paintLibrary();
  }, (e) => say(`✕ Not all of them were added. ${e.message}`, btn('Try again', starters, 'bl-btn--small')));
  function paintLibrary() {
    const { entries, trash, limits, now } = lists;
    const left = (t) => Math.max(1, Math.ceil(limits.trashDays - (now - t) / 86400000));
    show('Library',
      entries.length ? el('ul', { className: 'bl-lib-grid', id: 'libGrid' }, ...entries.map(card)) : el('div', {}, el('p', { textContent: 'No designs yet. Close this and press Save, or start with three made for the library.' }), btn('Add the starter designs', starters)),
      keptSection(),
      trash.length ? el('section', { className: 'bl-lib-more', id: 'libTrash' }, el('h3', { textContent: `Trash (${trash.length})` }), el('ul', {}, ...trash.map((e) => row(e.name, `deleted for good in ${left(e.trashedAt)} days`, btn('Restore', () => change(() => call('POST', `/${e.id}/restore`, {}))))))) : null,
      el('footer', { className: 'bl-lib-foot' },
        el('p', { className: 'bl-lib-small', textContent: `${entries.length + trash.length} of ${limits.maxEntries} designs. A design can be up to ${limits.entryMaxBytes / 1024} KB; a usual one is about 10 KB.` }),
        btn('Sign out on this device', () => { store.drop(TOKEN); dialog.close(); tell('Signed out of the library on this device.'); }, 'bl-btn--small')));
  }

  /* ---------- wiring ---------- */
  $('libSave').onclick = save;
  $('libSaveAs').onclick = saveAs;
  $('libOpen').onclick = openLibrary;
  /* Reset by hand is a new design: what was unsaved is kept, and Save will ask for a name rather than write the default
     bloom over the design that was open. Capture, so it runs before the page's own handler. */
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !(e.target instanceof Element) || !e.target.closest('#resetBtn')) return;
    try { replacing('you pressed Reset', ''); } catch (x) { if (!(x instanceof Refused)) throw x; e.stopImmediatePropagation(); e.preventDefault(); tell(`✕ ${x.message}`); }
  }, true);
  /* a file load or a Reset is about to replace the design */
  function replacing(why, message = '') { const k = setAside(why); entry = null; lostId = null; paintBar(); tell(`${message}${keptNote(k)}`.trim(), ...bringBack(k)); }
  const flush = () => { if (timer) look(); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  /* Work left unsaved by an earlier visit (or another tab) goes on the kept list; the newest is offered. */
  let left = null;
  try {
    for (const k of Object.keys(localStorage).filter((x) => x.startsWith(DRAFT))) {
      const d = store.get(k);
      if (!d || typeof d.text !== 'string') { store.drop(k); continue; }
      const item = { ...d, name: d.entry ? d.entry.name : 'Untitled', why: 'the page was closed' };
      if (!keep(item)) continue;                        // no room: leave the draft where it is
      store.drop(k);
      if (!left || d.at > left.at) left = { at: d.at, name: item.name, key: designKey(d.text) };
    }
  } catch { /* storage refused: there is nothing to bring back */ }
  paintBar();
  if (left) { const item = kept().find((x) => designKey(x.text) === left.key); if (item) tell(`Unsaved work from ${when(item.at)} (${item.name}) was kept on this device.`, btn('Bring it back', () => restoreKept(item.id), 'bl-btn--small')); }

  return { changed, replacing, state: () => ({ entry: entry && { ...entry }, dirty, busy, kept: kept().map(({ id, name, at, why }) => ({ id, name, at, why })), note: note.hidden ? '' : note.textContent }), look, openEntry, save };
}
