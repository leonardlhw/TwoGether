// Loaded into the app's service worker: shows notifications sent by the TwoGether server,
// and opens (or focuses) the app when one is tapped.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  // The red number on the home screen icon: unread chats, sent along by the server.
  const badge =
    typeof data.badge === 'number' && self.navigator.setAppBadge
      ? (data.badge > 0 ? self.navigator.setAppBadge(data.badge) : self.navigator.clearAppBadge()).catch(() => {})
      : Promise.resolve()
  // If the app is open, tell it too, so the new message shows even if its live connection dropped.
  const tellApp = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    for (const w of windows) w.postMessage({ type: 'push', tag: data.tag || '' })
  })
  event.waitUntil(
    Promise.all([tellApp.catch(() => {}), badge]).then(() => self.registration.showNotification(data.title || '💕', {
      body: data.body || '',
      tag: data.tag || 'twogether',
      renotify: true,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: data.url || '/' },
    })),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) if ('focus' in w) return w.focus()
      return self.clients.openWindow((event.notification.data && event.notification.data.url) || '/')
    }),
  )
})
