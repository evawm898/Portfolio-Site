/* sw.js — offline for pages already visited. Registered by /pwa.js on the production domain only.

   HTML pages ........ NETWORK-FIRST. Never stale while the network answers; the last good copy when it does not;
                       /offline.html when there is neither.
   Same-origin files . STALE-WHILE-REVALIDATE (css, js, images, fonts, models). One consequence, accepted: the first
                       load after a deploy can pair new HTML with the previous css/js, and the next load is right.
   Allow-listed CDNs . STALE-WHILE-REVALIDATE in a capped cache (Google Fonts, jsDelivr, cdnjs, unpkg).
   NEVER cached ...... non-GET, /.netlify/functions/*, a same-origin URL with any query string other than
                       ?source=homescreen, range requests, map tiles and every other host, and /artist-tracker (a
                       private page: it always goes to the network).
   (The query-string rule is for this site's own URLs. A CDN URL's query is part of its identity — Google Fonts is
   css2?family=… — so the allow-listed hosts are cached whole.)

   Bump CACHE_VERSION to drop every older cache on the next activate. skipWaiting + clients.claim: a new deploy's
   worker takes over at once. */
'use strict';

const CACHE_VERSION = 'v1';
const PAGES = `em-pages-${CACHE_VERSION}`;
const ASSETS = `em-assets-${CACHE_VERSION}`;
const CDN = `em-cdn-${CACHE_VERSION}`;
const CURRENT = [PAGES, ASSETS, CDN];

const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/tokens.css', '/favicon.svg', '/icons/icon-192.png'];
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com'];
const PRIVATE_PAGES = ['/artist-tracker', '/artist-tracker.html'];
const MAX_ENTRIES = { [PAGES]: 80, [ASSETS]: 250, [CDN]: 60 };
const MAX_ASSET_BYTES = 6 * 1024 * 1024;   // a bigger file (a model bundle) is fetched, not kept

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(PAGES).then(c => c.addAll([OFFLINE])).then(() =>
      caches.open(ASSETS).then(c => Promise.all(PRECACHE.slice(1).map(u => c.add(u).catch(() => {}))))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('em-') && !CURRENT.includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') return;

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/.netlify/')) return;
    if (PRIVATE_PAGES.includes(url.pathname.replace(/\/$/, ''))) return;
    if (url.search && url.search !== '?source=homescreen') return;
    if (req.mode === 'navigate') return void event.respondWith(networkFirstPage(req, url));
    return void event.respondWith(staleWhileRevalidate(event, req, ASSETS, true));
  }
  if (CDN_HOSTS.includes(url.hostname)) return void event.respondWith(staleWhileRevalidate(event, req, CDN, false));
  // every other host (map tiles, geocoding, avatars …): the browser's own network path
});

// ---- pages -----------------------------------------------------------------------------------------------------

const keyFor = url => new Request(url.origin + url.pathname);          // the cache key drops ?source=homescreen
function variants(pathname) {                                          // /about, /about.html and /index.html are one page
  const v = [pathname];
  if (pathname.endsWith('/')) v.push(pathname + 'index.html');
  else if (pathname.endsWith('.html')) v.push(pathname.slice(0, -5));
  else v.push(pathname + '.html');
  return v;
}

async function networkFirstPage(req, url) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);                                       // navigations use redirect:'manual': a redirect comes back opaque and is handed on untouched
    const type = res.headers.get('content-type') || '';
    if (res.status === 200 && type.includes('text/html')) {
      cache.put(keyFor(url), res.clone()).then(() => trim(PAGES)).catch(() => {});
    }
    return res;
  } catch (err) {
    for (const p of variants(url.pathname)) {
      const hit = await cache.match(new Request(url.origin + p));
      if (hit) return hit;
    }
    const off = await cache.match(OFFLINE);
    return off || new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
}

// ---- files -----------------------------------------------------------------------------------------------------

async function staleWhileRevalidate(event, req, cacheName, sameOrigin) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const refresh = fetch(req).then(res => {
    if (cacheable(res, sameOrigin)) cache.put(req, res.clone()).then(() => trim(cacheName)).catch(() => {});
    return res;
  });
  if (hit) {
    event.waitUntil(refresh.catch(() => {}));
    return hit;
  }
  try { return await refresh; } catch (err) { return Response.error(); }
}

function cacheable(res, sameOrigin) {
  if (res.type === 'opaque') return !sameOrigin;                        // a CDN <script>/<link> arrives opaque: its size is unknowable, the entry cap is what bounds it
  if (!res.ok || res.status !== 200) return false;
  const len = Number(res.headers.get('content-length'));
  return !(len && len > MAX_ASSET_BYTES);
}

async function trim(cacheName) {                                        // oldest first (keys() is insertion order)
  const cache = await caches.open(cacheName), keys = await cache.keys(), max = MAX_ENTRIES[cacheName];
  for (let i = 0; i < keys.length - max; i++) {
    if (cacheName === PAGES && new URL(keys[i].url).pathname === OFFLINE) continue;
    await cache.delete(keys[i]);
  }
}
