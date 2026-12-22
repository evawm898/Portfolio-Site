/* about.js — the About page's one script.

   A tap or click on the headshot opens /more. It is a plain click handler on the image itself, not a link: the photo
   has no pointer cursor, hover state, tooltip or status-bar URL (about.css), and nothing else on the site links to
   /more. The handler sits directly on the element rather than on the document because iOS Safari only delivers a tap
   as a click to an element that is interactive or has a handler of its own. */
(function () {
  var portrait = document.getElementById('portrait');
  if (!portrait) return;
  portrait.addEventListener('click', function () { window.location.href = '/more'; });
})();
