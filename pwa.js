/* pwa.js — registers the service worker for the home-screen app, and puts a small "Save site for offline" control in
   the page's <footer>. Included on every deployed page (see tools/pwa/apply-head.mjs).

   It does nothing anywhere but production: Netlify deploy previews and localhost must never be pinned to a cached copy
   of the site, so the worker is not registered there (and none is ever created). The control appears only while a
   worker CONTROLS the page, so it is never seen anywhere the worker is not. A page with no <footer> (the full-screen
   tools) has no control; the copy is site-wide, so saving from any page with a footer saves those tools too.

   Also: any element carrying data-needs-net="<note>" is disabled while the browser is offline, with the note beside it
   (no page uses it since the Flower gallery's Save button went; see docs/offline-precache-plan.md). */
(function () {
  'use strict';

  /* ---------- needs-a-connection controls (every host: harmless, and testable off production) ---------- */
  function needsNet() {
    var off = navigator.onLine === false;
    var els = document.querySelectorAll('[data-needs-net]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], note = el.nextElementSibling && el.nextElementSibling.classList.contains('em-net-note') ? el.nextElementSibling : null;
      if (off) {
        if (!el.hasAttribute('data-net-was')) el.setAttribute('data-net-was', el.disabled ? '1' : '0');
        el.disabled = true;
        if (!note) { note = document.createElement('span'); note.className = 'em-net-note'; note.textContent = el.getAttribute('data-needs-net') || 'Needs connection'; el.insertAdjacentElement('afterend', note); }
      } else {
        if (el.hasAttribute('data-net-was')) { el.disabled = el.getAttribute('data-net-was') === '1'; el.removeAttribute('data-net-was'); }
        if (note) note.remove();
      }
    }
  }
  window.addEventListener('online', needsNet);
  window.addEventListener('offline', needsNet);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', needsNet, { once: true }); else needsNet();

  if (!('serviceWorker' in navigator)) return;
  var h = location.hostname;
  if ((h === 'eva-maskalenko.com' || h === 'www.eva-maskalenko.com') && location.protocol === 'https:') {
    var register = function () { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () { /* offline support is an extra, never an error */ }); };
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register, { once: true });
  }
  /* Below runs on any host but shows nothing unless a worker controls the page — which, off production, only a test
     that registers /sw.js itself can arrange. */

  /* ---------- the footer control ---------- */
  var box = null, last = null, busy = false;
  var light = function () { var m = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'); return !!m && m.getAttribute('content') === 'default'; };
  var mb = function (b) { return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  var day = function (t) { return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  var send = function (type) { var c = navigator.serviceWorker.controller; if (c) c.postMessage({ type: type }); };

  function style() {
    if (document.getElementById('em-off-style')) return;
    var s = document.createElement('style'); s.id = 'em-off-style';
    s.textContent =
      '.em-off{--o-ink:var(--color-ink-2,#b4bcbc);--o-dim:var(--color-dim,#7d8888);--o-acc:var(--color-petrol,#2fa3a3);--o-line:var(--color-line,#1d2222);--o-hi:var(--color-seafoam,#7fd1c4);' +
      'margin:1.75rem 0 0;font-family:var(--type-mono,"IBM Plex Mono",ui-monospace,monospace);font-size:.6875rem;line-height:1.7;letter-spacing:.03em;color:var(--o-dim);' +
      'display:flex;flex-wrap:wrap;align-items:center;gap:.2rem .9rem}' +
      '.em-off--light{--o-ink:var(--light-ink-2,#5c6363);--o-dim:var(--light-faint,#8b9494);--o-acc:var(--light-petrol,#177a7a);--o-line:#d8dcdc;--o-hi:var(--light-ink,#17191a)}' +
      '.em-off__state{color:var(--o-ink)}' +
      '.em-off button{font:inherit;letter-spacing:inherit;color:var(--o-acc);background:none;border:0;border-bottom:1px solid var(--o-line);padding:0 0 1px;margin:0;cursor:pointer;border-radius:0}' +
      '.em-off button:hover,.em-off button:focus-visible{color:var(--o-hi);border-bottom-color:currentColor}' +
      '.em-off button:disabled{color:var(--o-dim);cursor:default;border-bottom-color:transparent}' +
      '.em-off__bar{flex:0 0 7rem;height:2px;background:var(--o-line);position:relative;overflow:hidden}' +
      '.em-off__bar i{position:absolute;inset:0 auto 0 0;background:var(--o-acc);width:0}' +
      '.em-off__meta{flex-basis:100%;color:var(--o-dim)}' +
      '@media (pointer:coarse){.em-off button{padding:.5rem 0 .15rem}}' +                 /* a finger-sized target, the look unchanged */
      '.em-net-note{margin-left:.5em;font-size:.75em;opacity:.75}';
    document.head.appendChild(s);
  }

  function mount() {
    if (box || !navigator.serviceWorker.controller) return;
    var footer = document.querySelector('footer');
    if (!footer) return;
    style();
    box = document.createElement('div');
    box.className = 'em-off' + (light() ? ' em-off--light' : '');
    box.setAttribute('aria-live', 'polite');
    footer.appendChild(box);
    send('status');
  }

  function render(s) {
    if (!box) return;
    last = s;
    var off = navigator.onLine === false, html = [], meta = '';
    var btn = function (act, label, dis) { return '<button type="button" data-act="' + act + '"' + (dis ? ' disabled' : '') + '>' + label + '</button>'; };
    if (s.state === 'saving') {
      var pct = s.total ? Math.round(100 * s.done / s.total) : 0;
      html.push('<span class="em-off__state">' + (s.quiet ? 'Updating offline copy… ' : 'Saving… ') + s.done + '/' + s.total + '</span>',
        '<span class="em-off__bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + s.total + '" aria-valuenow="' + s.done + '"><i style="width:' + pct + '%"></i></span>');
    } else if (s.state === 'saved') {
      html.push('<span class="em-off__state">Saved ✓ · ' + mb(s.bytes) + ' · ' + day(s.savedAt) + '</span>', btn('clear', 'Remove offline copy'));
    } else if (s.state === 'stale') {
      html.push('<span class="em-off__state">Update available</span>', btn('save', 'Update offline copy', off), btn('clear', 'Remove offline copy'));
      meta = 'Saved ' + day(s.savedAt) + ' · ' + mb(s.bytes);
    } else if (s.state === 'partial') {
      html.push('<span class="em-off__state">Saved ' + s.count + '/' + s.total + ' · ' + s.failed + ' missing</span>', btn('save', 'Try again', off), btn('clear', 'Remove offline copy'));
    } else {
      html.push(btn('save', 'Save site for offline', off));
      if (s.totalBytes) html.push('<span>about ' + mb(s.totalBytes) + '</span>');
      if (off) html.push('<span>needs connection</span>');
    }
    box.innerHTML = html.join('') + '<span class="em-off__meta" hidden></span>';
    storage(meta);
  }

  function storage(prefix) {
    var el = box && box.querySelector('.em-off__meta');
    if (!el) return;
    var parts = prefix ? [prefix] : [];
    var show = function () { if (parts.length) { el.textContent = parts.join(' · '); el.hidden = false; } };
    var saved = last && (last.state === 'saved' || last.state === 'stale');
    if (!saved || !navigator.storage || !navigator.storage.estimate) return show();
    Promise.all([navigator.storage.estimate(), navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false)]).then(function (r) {
      if (r[0] && r[0].usage) parts.push('this site uses ' + mb(r[0].usage) + (r[0].quota ? ' of ' + mb(r[0].quota) + ' allowed' : ''));
      parts.push(r[1] ? 'kept by the browser' : 'the browser may clear it if space runs low');
      show();
    }, show);
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('.em-off button[data-act]');
    if (!b || busy) return;
    var act = b.getAttribute('data-act');
    if (act === 'save') {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      render({ state: 'saving', done: 0, total: (last && last.total) || 0 });
      send('download-full');
    } else if (act === 'clear') {
      busy = true; b.disabled = true; send('clear-offline');
    }
  });

  navigator.serviceWorker.addEventListener('message', function (ev) {
    var d = ev.data || {};
    if (d.type === 'status') { busy = false; render(d); }
    else if (d.type === 'progress') render({ state: 'saving', done: d.done, total: d.total, bytes: d.bytes, quiet: d.quiet });
  });
  navigator.serviceWorker.addEventListener('controllerchange', mount);
  window.addEventListener('online', function () { if (last) render(last); send('status'); });
  window.addEventListener('offline', function () { if (last) render(last); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}());
