/*
 * app.wivodent.com's service worker (served as /sw.js in the network-only
 * build, vite.mobile.config.ts): what makes Wivo Network installable on a
 * phone's home screen and open when the connection drops for a moment.
 *
 * Caches only the app's own files (this origin), never an answer from the
 * Network or a clinic: orders, messages and files come from their servers,
 * every time, and are not kept on the phone by this worker.
 *
 * No push here yet (a follow-up): a clinic's notices reach the client in the
 * app and by e-mail.
 */
const CACHE = 'wivo-network-shell-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    // The page: network first, the cached shell when offline.
    event.respondWith(fetch(req).then(res => {
      const copy = res.clone()
      caches.open(CACHE).then(c => c.put('/index.html', copy))
      return res
    }).catch(() => caches.match('/index.html')))
    return
  }
  if (url.pathname.startsWith('/assets/') || /^\/(icon-[a-z0-9-]+|apple-touch-icon)\.png$/.test(url.pathname)) {
    // Hashed or static files: cache first. Never keep the index.html that the
    // catch-all rewrite (_redirects) serves for a file that no longer exists.
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok && !(res.headers.get('content-type') || '').includes('text/html')) {
        const copy = res.clone()
        caches.open(CACHE).then(c => c.put(req, copy))
      }
      return res
    })))
  }
})
