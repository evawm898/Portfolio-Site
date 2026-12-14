/* site-resize.js — keeps the reader's place when the screen changes width.

   Folding or unfolding a foldable phone, or turning any phone, resizes the page mid-read. The text reflows to a
   new height, and WebKit (iOS Safari) keeps scrollY rather than the paragraph: measured in the Dec 14 phone audit
   (docs/mobile-audit.md), the paragraph at the top of the screen ended up 5.2 screens away on Textile 101 after
   turning sideways. Browsers with CSS scroll anchoring do this themselves; WebKit does not.

   What it does: while the reader scrolls, it notes the block of text near the top of the screen (a heading,
   paragraph, list item, figure …) and how far down the screen it sits. When the WIDTH changes, it scrolls so
   that block sits at the same place again — after layout, and again whenever the page's height changes during
   the next 1.5 s (figures redrawing at the new width, fonts, images).
   Height-only changes are ignored: iOS changes the height whenever its toolbars collapse during an ordinary
   scroll, and acting on those would fight the reader's own scrolling.

   Loaded with `defer` by the long public pages. No dependencies; does nothing on a page that is not scrolled. */
(function () {
  'use strict';
  var anchor = null, offset = 0, restoring = 0, pending = false, lastW = window.innerWidth;

  // The anchor is the SMALLEST block-level box under the point: the paragraph, not the section around it (a whole
  // section's top can be screens away and says nothing about where the reader is). Inline boxes, SVG internals,
  // fixed/sticky chrome and boxes taller than most of the screen are passed over on the way up.
  function blockAt(x, y) {
    var el = document.elementFromPoint(x, y), maxH = window.innerHeight * 0.6;
    while (el && el.ownerSVGElement) el = el.ownerSVGElement;
    for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      var s = getComputedStyle(el);
      if (s.position === 'fixed' || s.position === 'sticky') return null;
      if (s.display === 'inline' || s.display === 'contents') continue;
      var h = el.getBoundingClientRect().height;
      if (h > 0 && h <= maxH) return el;
    }
    return null;
  }

  function note() {
    pending = false;
    if (restoring) return;
    if (window.scrollY < 4) { anchor = null; return; }
    var y = Math.min(window.innerHeight * 0.25, 160), w = window.innerWidth;
    var el = blockAt(w * 0.5, y) || blockAt(w * 0.3, y) || blockAt(w * 0.7, y);
    if (!el) return;
    anchor = el;
    offset = el.getBoundingClientRect().top;
  }

  function restore() {
    if (!anchor || !anchor.isConnected) return;
    var delta = anchor.getBoundingClientRect().top - offset;
    if (Math.abs(delta) > 1) window.scrollBy(0, delta);
  }

  window.addEventListener('scroll', function () {
    if (!pending) { pending = true; requestAnimationFrame(note); }
  }, { passive: true });

  // After a width change the page keeps settling — figures redraw at the new width, images and fonts land — so
  // for SETTLE_MS the block is put back every time the document's height changes, not only once.
  var SETTLE_MS = 1500, settleUntil = 0;
  if ('ResizeObserver' in window) {
    new ResizeObserver(function () { if (Date.now() < settleUntil) restore(); }).observe(document.documentElement);
  }

  window.addEventListener('resize', function () {
    var w = window.innerWidth;
    if (w === lastW) return;
    lastW = w;
    if (!anchor) return;
    settleUntil = Date.now() + SETTLE_MS;
    clearTimeout(restoring);
    restoring = setTimeout(function () { restoring = 0; }, SETTLE_MS + 200);
    requestAnimationFrame(function () { restore(); setTimeout(restore, 300); setTimeout(restore, 900); });
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note); else note();
})();
