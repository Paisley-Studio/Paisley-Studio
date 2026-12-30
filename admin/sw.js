// Paisley Studio Desk (admin app) Service Worker. Registered by admin/index.html with scope /admin/
// Caches the site shell so the app opens fast. Never caches Firebase calls.

const CACHE_NAME = 'paisley-admin-v2'; // admin app (installable Studio Desk); scope /admin/
const CACHE_URLS = ['./'];

// Hosts that must NEVER be intercepted by the service worker.
// Cloud Functions (cloudfunctions.net) MUST be here or CORS will fail.
const BYPASS_HOSTS = [
  'firebase',
  'cloudfunctions.net',
  'firebaseio.com',
  'firebaseapp.com',
  'googleapis.com',
  'gstatic.com',
  'identitytoolkit',
  'firebasestorage',
  'flagcdn.com'
];

function shouldBypass(url) {
  for (var i = 0; i < BYPASS_HOSTS.length; i++) {
    if (url.indexOf(BYPASS_HOSTS[i]) !== -1) return true;
  }
  return false;
}

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CACHE_URLS).catch(() => {}))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.indexOf('paisley-admin-') === 0 && k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = event.request.url;

  // 1) Never touch Firebase / Google APIs / flag CDN — always go live
  if (shouldBypass(url)) {
    return;
  }

  // 2) Only handle requests to our own origin. Anything cross-origin
  //    is left to the browser so we can never interfere with CORS preflights.
  let origin;
  try {
    origin = new URL(url).origin;
  } catch (e) {
    return;
  }
  if (origin !== self.location.origin) {
    return;
  }

  // 3) Only cache safe GET requests. Let POST/PUT/etc go straight to network.
  if (event.request.method !== 'GET') {
    return;
  }

  // 4) Network-first for HTML so pages stay fresh
  if (event.request.destination === 'document') {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request).then(c => c || caches.match('./')))
    );
    return;
  }

  // 5a) Network-first for scripts/styles so helper files (lms-helpers.js etc.) never go stale
  if (/\.(js|css|json)(\?|$)/.test(new URL(url).pathname + new URL(url).search)) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)); }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 5) Other same-origin assets: the kept copy at once, and a fresh one fetched for next time
  event.respondWith(
    caches.match(event.request).then(cached => {
      const fresh = fetch(event.request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return response;
      });
      if (cached) { fresh.catch(() => {}); return cached; }
      return fresh;
    })
  );
});