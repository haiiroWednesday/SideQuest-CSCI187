// SideQuest service worker: public static assets and an offline notice only.
// The app page always comes from the network; API requests and the live socket
// are never intercepted or cached. A student must not see stale private data.
const PREFIX = 'sq-shell-'
const SHELL = PREFIX + 'v2'
const OFFLINE = ['/offline.html', '/offline.js', '/icons/bird-192.png', '/fonts/instrument-serif-latin-400-normal.woff2', '/fonts/urbanist-latin-wght-normal.woff2']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(OFFLINE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})

async function publicAsset(req) {
  let cache
  try {
    cache = await caches.open(SHELL)
    const hit = await cache.match(req)
    if (hit) return hit
  } catch { /* an online asset must still load if storage is unavailable */ }
  const res = await fetch(req)
  if (cache && res.ok && (res.type === 'basic' || res.type === 'default')) {
    // A failed cache write must not turn a valid online response into a failure.
    try { await cache.put(req, res.clone()) } catch { /* storage may be unavailable */ }
  }
  return res
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws')) return
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.open(SHELL)).match('/offline.html')))
    return
  }
  // Never accumulate arbitrary query-string variants. The precached retry script
  // and fonts must also be available to the offline page, not just its icon.
  if (!url.search && (OFFLINE.includes(url.pathname) ||
      url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/'))) {
    event.respondWith(publicAsset(req))
  }
})
