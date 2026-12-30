/* eslint-disable no-restricted-globals */
/**
 * CUCUBER — Firebase Cloud Messaging Background Service Worker
 *
 * Uses the standard Web Push `push` and `notificationclick` events delivered by FCM
 * so no external CDN scripts or hardcoded Firebase credentials are required.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function parsePushPayload(event) {
  if (!event.data) return {};
  try {
    return event.data.json() || {};
  } catch {
    try {
      return { notification: { title: 'CUCUBER', body: event.data.text() } };
    } catch {
      return {};
    }
  }
}

function sanitizeTargetUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '/';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) return '/';
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return '/';
  }
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event);
  const data = payload && typeof payload.data === 'object' && payload.data ? payload.data : {};
  const notif =
    payload && typeof payload.notification === 'object' && payload.notification
      ? payload.notification
      : {};

  const title =
    (typeof notif.title === 'string' && notif.title.trim()) ||
    (typeof data.title === 'string' && data.title.trim()) ||
    'CUCUBER';

  const body =
    (typeof notif.body === 'string' && notif.body.trim()) ||
    (typeof data.body === 'string' && data.body.trim()) ||
    '';

  const tag =
    (typeof data.tag === 'string' && data.tag.trim()) ||
    (typeof notif.tag === 'string' && notif.tag.trim()) ||
    'cucuber-push';

  const targetUrl = sanitizeTargetUrl(data.url || data.click_action || '/');
  const icon =
    (typeof notif.icon === 'string' && notif.icon.startsWith('/'))
      ? notif.icon
      : '/pwa-192x192.png';

  const hasExplicitNotificationBlock = Boolean(notif.title || notif.body);

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const visibleClients = clientList.filter(
        (client) =>
          client.visibilityState === 'visible' &&
          !client.url.startsWith('chrome-extension://')
      );

      // Forward to visible clients so Firebase SDK `onMessage()` fires natively.
      if (visibleClients.length > 0) {
        const forwardedPayload = {
          ...(payload && typeof payload === 'object' ? payload : {}),
          isFirebaseMessaging: true,
          messageType: 'push-received',
        };
        for (const client of visibleClients) {
          client.postMessage(forwardedPayload);
        }
        // For data-only messages, let the active CUCUBER tab render the foreground UI alert.
        if (!hasExplicitNotificationBlock) {
          return;
        }
      }

      const options = {
        body,
        icon,
        badge: '/pwa-192x192.png',
        tag,
        renotify: Boolean(data.renotify === 'true'),
        data: {
          url: targetUrl,
          type: typeof data.type === 'string' ? data.type : 'system',
          isDevTest: data.isDevTest === 'true',
          matchId: typeof data.matchId === 'string' ? data.matchId : '',
        },
      };

      await self.registration.showNotification(title, options);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification && event.notification.data ? event.notification.data.url : '/';
  const targetUrl = sanitizeTargetUrl(rawUrl);

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            await client.focus();
            if ('navigate' in client && targetUrl && targetUrl !== '/') {
              await client.navigate(targetUrl);
            }
            return;
          }
        } catch {
          // Skip unparseable client URLs
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
