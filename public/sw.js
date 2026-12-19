/* Uncover service worker.
 * Built by Vite: the build step replaces the two placeholders below with a
 * content-derived build id and the list of files in dist/.
 * It only handles requests inside its own registration scope, only removes
 * caches whose names start with its own prefix, and never touches other apps
 * hosted on the same origin (for example other Purysho project sites).
 */
const CACHE_PREFIX = 'uncover-shell-'
const CACHE_NAME = CACHE_PREFIX + '__UNCOVER_BUILD__'
const PRECACHE = __UNCOVER_PRECACHE_JSON__
const scopeUrl = new URL(self.registration.scope)
const INDEX_URL = new URL('index.html', scopeUrl).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((path) => new URL(path, scopeUrl).href)))
      .then(() => {
        // The page decides when to activate, so HTML and hashed assets never mix.
      }),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

const inScope = (url) => url.origin === scopeUrl.origin && url.pathname.startsWith(scopeUrl.pathname)

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (!inScope(url)) return

  if (request.mode === 'navigate') {
    // Network first for the shell: a fresh index.html always matches its own
    // hashed assets. Fall back to the cached shell when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, copy)).catch(() => {})
          }
          return response
        })
        .catch(async () => {
          const cached = await caches.match(INDEX_URL)
          return cached || new Response('Uncover is offline and its shell is not cached yet.', {
            status: 503,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          })
        }),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
        }
        return response
      })
    }),
  )
})
