/* ---------------------------------------------------
   yarn-rail.js — the Yarn Characterization progress rail.

   The page is five stages (<section data-stage="1..5">). This marks the
   stage the reader is in on the rail ([data-yc-rail]): a slim vertical
   rail in the left margin on wide screens, a compact top bar below
   1200 px (yarn-rail.css decides which). The rail stays out of the way
   while the hero is on screen.

   IntersectionObserver only, no scroll listeners. With no JS the rail
   stays [hidden] and the hero's stage list does the job.
--------------------------------------------------- */
(function () {
  var rail = document.querySelector('[data-yc-rail]');
  var stages = [].slice.call(document.querySelectorAll('section[data-stage]'));
  if (!rail || !stages.length || !('IntersectionObserver' in window)) return;

  var links = [].slice.call(rail.querySelectorAll('[data-stage-link]'));
  var now = rail.querySelector('[data-yc-rail-now]');
  var fill = rail.querySelector('[data-yc-rail-fill]');
  var toggle = rail.querySelector('[data-yc-rail-toggle]');
  var hero = document.querySelector('.project__hero');
  var visible = {};
  var current = 0;

  rail.hidden = false;
  rail.classList.add('is-off');

  function set(n) {
    if (n === current) return;
    current = n;
    links.forEach(function (a) {
      if (Number(a.dataset.stageLink) === n) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
    var a = links[n - 1];
    var label = a ? a.querySelector('.yc-rail__long').textContent : '';
    if (now) now.textContent = n + ' / ' + stages.length + ' · ' + label;
    if (fill) fill.style.width = (100 * n / stages.length) + '%';
    rail.dataset.stage = String(n);
  }

  // A stage is "current" while it crosses a line a little above the middle of the screen.
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { visible[e.target.dataset.stage] = e.isIntersecting; });
    for (var i = stages.length - 1; i >= 0; i--) {
      var k = stages[i].dataset.stage;
      if (visible[k]) { set(Number(k)); return; }
    }
  }, { rootMargin: '-40% 0px -55% 0px' });
  stages.forEach(function (s) { io.observe(s); });

  // Off while the hero is on screen, and again past the last stage (the glossary).
  var last = stages[stages.length - 1];
  var heroOn = true, pastEnd = false;
  function show() { rail.classList.toggle('is-off', heroOn || pastEnd); }
  if (hero) new IntersectionObserver(function (e) { heroOn = e[0].isIntersecting; show(); }, { rootMargin: '0px 0px -30% 0px' }).observe(hero);
  new IntersectionObserver(function (e) {
    var r = e[0].boundingClientRect;
    pastEnd = !e[0].isIntersecting && r.bottom < 0;
    show();
  }).observe(last);

  if (toggle) {
    toggle.addEventListener('click', function () {
      var open = rail.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    links.forEach(function (a) {
      a.addEventListener('click', function () {
        rail.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && rail.classList.contains('is-open')) {
        rail.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  set(1);
  window.__ycRail = { stage: function () { return current; } };
})();
