/* sw.js — offline for pages already visited. Registered by /pwa.js on eva-maskalenko.com only.

   Bump CACHE_VERSION to retire every cache this worker has made: activate deletes every `em-*` cache that is not of
   the current version. (Deploys need no bump for correctness — HTML is network-first and /sw.js itself is served
   no-cache, so a changed worker installs at the next launch; the bump is for changing what is cached or how.)

   WHAT IS CACHED, AND HOW
     HTML navigations   NETWORK-FIRST. A network answer is always preferred and stored; the cached copy is served only
                        when the network fails (or, if a copy exists, when it has not answered in NAV_PATIENCE_MS —
                        a half-dead mobile connection is not "available"), then /offline.html. Never stale when the
                        network is up.
     same-origin CSS / JS / images / fonts   STALE-WHILE-REVALIDATE.
     Google Fonts, jsDelivr (three.js), unpkg (Leaflet), cdnjs (jsPDF, JSZip)   STALE-WHILE-REVALIDATE, refetched in
                        CORS mode so the stored response is READABLE (an opaque one cannot be checked for success and
                        is padded to several MB of quota by Chrome); a response that comes back opaque is passed
                        through and not stored. Capped at CDN_MAX entries.
   WHAT IS NEVER CACHED (and never intercepted: the request goes straight to the network)
     /.netlify/functions/*, any non-GET, any same-origin URL with a query string other than ?source=homescreen,
     artist-tracker (private; always hits the network), range requests (audio / video), and every host not named
     above — map tiles included. */
const CACHE_VERSION = 'v1';
const PAGES = `em-pages-${CACHE_VERSION}`;
const ASSETS = `em-assets-${CACHE_VERSION}`;
const CDN = `em-cdn-${CACHE_VERSION}`;
const CURRENT = [PAGES, ASSETS, CDN];

const OFFLINE_URL = '/offline.html';
/* What /offline.html needs to look right with no network at all. */
const PRECACHE = [OFFLINE_URL, '/tokens.css', '/assets/fonts/hand/hand-fonts.css',
  '/assets/fonts/hand/fraunces-latin-opsz-normal.woff2', '/assets/fonts/hand/ibm-plex-mono-latin-400-normal.woff2',
  '/assets/fonts/hand/ibm-plex-mono-latin-500-normal.woff2', '/icons/favicon.svg', '/icons/icon-192.png'];

const PAGES_MAX = 80, ASSETS_MAX = 300, CDN_MAX = 40;
const CDN_ITEM_MAX_BYTES = 4 * 1024 * 1024;
const NAV_PATIENCE_MS = 10000;
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com'];
const NEVER_SAME_ORIGIN = [/^\/\.netlify\/functions\//, /^\/artist-tracker(\.html)?\/?$/];
const ASSET_DESTINATIONS = ['style', 'script', 'worker', 'image', 'font', 'manifest'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(ASSETS);
    // Fetched past the HTTP cache so a deploy's offline page is never an older copy.
    await Promise.all(PRECACHE.map(async u => { const r = await fetch(new Request(u, { cache: 'reload' })); if (r.ok) await cache.put(u, r); else throw new Error(`precache ${u}: ${r.status}`); }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('em-') && !CURRENT.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* The one place a request is judged. Returns 'page' | 'asset' | 'cdn' | null (null = not ours: let the network have it). */
function classify(req) {
  if (req.method !== 'GET' || req.headers.has('range')) return null;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.origin !== self.location.origin) return CDN_HOSTS.includes(url.hostname) ? 'cdn' : null;
  if (NEVER_SAME_ORIGIN.some(re => re.test(url.pathname))) return null;
  if (url.search && url.search !== '?source=homescreen') return null;
  if (req.mode === 'navigate') return 'page';
  return ASSET_DESTINATIONS.includes(req.destination) ? 'asset' : null;   // fetch()ed data, models, media: network only
}

/* A page is keyed by its path alone, so "/?source=homescreen" and "/" are one entry. */
const pageKey = url => { const u = new URL(url); return u.origin + u.pathname; };

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName), keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);   // oldest first (insertion order)
}

async function navigate(req, event) {
  const key = pageKey(req.url);
  const cache = await caches.open(PAGES);
  const network = fetch(req).then(res => {
    const html = (res.headers.get('content-type') || '').includes('text/html');
    if (res.ok && res.type === 'basic' && html) { const copy = res.clone(); event.waitUntil(cache.put(key, copy).then(() => trim(PAGES, PAGES_MAX))); }
    return res;
  });
  network.catch(() => {});                       // the race below may leave it unawaited; its failure is not news
  try {
    const cached = await cache.match(key);
    if (!cached) return await network;
    // A copy exists: prefer the network, but not for ever over a connection that is up in name only.
    const impatient = new Promise(resolve => setTimeout(() => resolve(cached), NAV_PATIENCE_MS));
    return await Promise.race([network, impatient]);
  } catch (_) {
    return (await cache.match(key)) || (await (await caches.open(ASSETS)).match(OFFLINE_URL)) || Response.error();
  }
}

async function staleWhileRevalidate(req, event, cacheName, max, { cors = false } = {}) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const refresh = (async () => {
    const res = await fetch(cors ? new Request(req.url, { mode: 'cors', credentials: 'omit' }) : req).catch(err => { if (cors) return fetch(req); throw err; });
    const len = Number(res.headers.get('content-length') || 0);
    if (res.ok && res.status === 200 && res.type !== 'opaque' && (!cors || len <= CDN_ITEM_MAX_BYTES)) {
      await cache.put(req, res.clone()); await trim(cacheName, max);
    }
    return res;
  })();
  if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
  return refresh;
}

self.addEventListener('fetch', event => {
  const req = event.request, kind = classify(req);
  if (!kind) return;                                              // not ours: the browser's own network path
  if (kind === 'page') event.respondWith(navigate(req, event));
  else if (kind === 'asset') event.respondWith(staleWhileRevalidate(req, event, ASSETS, ASSETS_MAX));
  else event.respondWith(staleWhileRevalidate(req, event, CDN, CDN_MAX, { cors: true }));
});
