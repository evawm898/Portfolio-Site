/* pwa.js — registers the service worker for the home-screen app. Included on every deployed page (see
   tools/pwa/apply-head.mjs). It does nothing anywhere but production: Netlify deploy previews and localhost must
   never be pinned to a cached copy of the site, so the worker is not registered there (and none is ever created). */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  var h = location.hostname;
  if (h !== 'eva-maskalenko.com' && h !== 'www.eva-maskalenko.com') return;
  if (location.protocol !== 'https:') return;
  var register = function () { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () { /* offline support is an extra, never an error */ }); };
  if (document.readyState === 'complete') register(); else window.addEventListener('load', register, { once: true });
}());
