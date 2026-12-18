/* pwa.js — registers the service worker for the home-screen app. Loaded (deferred) by every shipped page.

   Production only: eva-maskalenko.com and www. A deploy preview or localhost never registers, so a preview can never
   be stuck on a stale cache, and the service worker is only ever tested for real on the real domain after a merge.
   A browser without service workers (or a private window that refuses them) simply does nothing here. */
(function () {
  'use strict';
  var PRODUCTION = ['eva-maskalenko.com', 'www.eva-maskalenko.com'];
  if (!('serviceWorker' in navigator)) return;
  if (PRODUCTION.indexOf(location.hostname) === -1) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () { /* offline support is an extra, never an error */ });
  });
})();
