/* Halcyon alerts, loaded by the service worker: shows pushes and opens the app on tap. */

const text = (value, max, fallback) => (typeof value === 'string' && value.trim() ? value.slice(0, max) : fallback);

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const tag = text(data.tag, 32, 'halcyon');
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/';
  event.waitUntil(
    self.registration.showNotification(text(data.title, 80, 'Halcyon'), {
      body: text(data.body, 240, ''),
      tag,
      renotify: tag === 'rain' || tag === 'severe',
      icon: '/pwa-192x192.png',
      badge: '/badge-96x96.png',
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // The app lives at "/"; an open city page cannot answer the message below.
      const open = windows.find((client) => {
        const url = new URL(client.url);
        return url.origin === self.location.origin && url.pathname === '/';
      });
      if (open) {
        await open.focus();
        open.postMessage({ type: 'halcyon:open', search: target.search });
        return;
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
