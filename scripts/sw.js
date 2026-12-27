self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(files.map((f) => new Request(f, { cache: 'reload' }))),
      )
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // Open tabs can still request lazy chunks from the previous release.
      const older = (await caches.keys()).filter(
        (key) => key.startsWith('nutriq-') && key !== version,
      )
      for (const key of older.slice(0, -1)) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (
    url.origin !== location.origin ||
    e.request.method !== 'GET' ||
    url.pathname.startsWith('/api/')
  )
    return
  const path = e.request.mode === 'navigate' ? '/index.html' : url.pathname
  if (path.startsWith('/assets/') && !files.includes(path)) {
    e.respondWith(
      (async () => {
        for (const key of await caches.keys()) {
          if (!key.startsWith('nutriq-') || key === version) continue
          const hit = await caches.match(path, { cacheName: key })
          if (hit) return hit
        }
        return fetch(e.request)
      })(),
    )
    return
  }
  if (files.includes(path))
    e.respondWith(
      caches.open(version).then(async (cache) => {
        const hit = await cache.match(path)
        if (hit) return hit
        const response = await fetch(path, { cache: 'no-cache' })
        if (response.ok && !response.redirected)
          await cache.put(path, response.clone()).catch(() => {})
        return response
      }),
    )
})

self.addEventListener('message', (e) => {
  if (!['nutriq-status', 'nutriq-repair'].includes(e.data) || !e.ports[0])
    return
  e.waitUntil(
    caches.open(version).then(async (cache) => {
      const keys = new Set(
        (await cache.keys()).map((req) => new URL(req.url).pathname),
      )
      const missing = files.filter((file) => !keys.has(file))
      let ready = missing.length === 0
      if (
        !ready &&
        e.data === 'nutriq-repair' &&
        !self.registration.installing &&
        !self.registration.waiting
      ) {
        try {
          await cache.addAll(
            missing.map(
              (path) =>
                new Request(path, { cache: 'reload', redirect: 'error' }),
            ),
          )
          ready = true
        } catch {
          /* Missing files are reported below. Keep all existing entries. */
        }
      }
      e.ports[0].postMessage({ release, ready })
    }),
  )
})
