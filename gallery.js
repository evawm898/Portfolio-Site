/* gallery.js — the gallery pages' one script: a click or Enter on a photo opens the whole image in a <dialog>.

   Each photo is already a link to its full image, so with no script (or no <dialog>) it still opens. The dialog is the
   browser's own modal: it keeps focus inside and Escape closes it. A tap on the image or on Close closes it too, and
   focus goes back to the photo that opened it. */
(function () {
  if (typeof HTMLDialogElement !== 'function' || !HTMLDialogElement.prototype.showModal) return;
  var links = document.querySelectorAll('.gallery__open');
  if (!links.length) return;

  var dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', 'Full image');
  var close = document.createElement('button');
  close.type = 'button';
  close.className = 'lightbox__close';
  close.textContent = 'Close';
  var full = document.createElement('img');
  full.alt = '';
  dialog.append(close, full);
  document.body.append(dialog);

  var opener = null;
  links.forEach(function (link) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;      // a new tab stays a new tab
      e.preventDefault();
      var img = link.querySelector('img');
      opener = link;
      full.src = img.currentSrc || link.href;                            // the format this browser already loaded
      full.alt = img.alt;
      document.documentElement.style.overflow = 'hidden';
      dialog.showModal();
      close.focus();
    });
  });

  close.addEventListener('click', function () { dialog.close(); });
  full.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('close', function () {
    document.documentElement.style.overflow = '';
    full.removeAttribute('src');
    if (opener) opener.focus({ preventScroll: true });
    opener = null;
  });
})();
