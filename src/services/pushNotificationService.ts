import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
  type MessagePayload,
} from 'firebase/messaging';
import app, { auth, authFetch } from '../lib/firebase';

export type BrowserNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface RegisteredDeviceMetadata {
  id: number;
  platform: string;
  deviceLabel: string | null;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceRegistrationResult {
  status:
    | 'registered'
    | 'denied'
    | 'default'
    | 'unsupported'
    | 'unauthenticated'
    | 'vapid-missing'
    | 'push-disabled'
    | 'error';
  permission: BrowserNotificationPermission;
  device?: RegisteredDeviceMetadata;
  message: string;
}

export interface DevTestPushResult {
  ok: boolean;
  sentCount?: number;
  failureCount?: number;
  cleanedInvalidCount?: number;
  code?: string;
  message: string;
}

export interface ForegroundPushMessage {
  id: string;
  title: string;
  body: string;
  type: 'dev-test' | 'system';
  isDevTest: boolean;
  matchId?: string;
  url?: string;
  receivedAt: string;
}

const SW_SCRIPT_PATH = '/firebase-messaging-sw.js';

let messagingInstance: Messaging | null = null;
// Held only in JS memory so raw FCM tokens are never written to localStorage/sessionStorage or logged.
let activeMemoryToken: string | null = null;
let activeMemoryTokenUid: string | null = null;

function getVapidKey(): string {
  const key = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_FIREBASE_VAPID_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

export function hasVapidKeyConfigured(): boolean {
  return getVapidKey().length > 0;
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isSecurePushContext(): boolean {
  if (typeof window === 'undefined') return false;
  return window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
}

export function detectClientPlatform(): { platform: string; deviceLabel: string } {
  if (typeof navigator === 'undefined') {
    return { platform: 'web', deviceLabel: 'Web Browser' };
  }
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isEdge = /Edg\//i.test(ua) || /EdgA\//i.test(ua);
  const isChrome = /Chrome\//i.test(ua) && !isEdge;
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  if (isAndroid) {
    if (isStandalone) {
      return { platform: 'android-pwa', deviceLabel: 'Android App (PWA)' };
    }
    return {
      platform: 'android-browser',
      deviceLabel: isEdge ? 'Android Edge' : isChrome ? 'Android Chrome' : 'Android Browser',
    };
  }
  if (isIOS && isStandalone) {
    return { platform: 'ios-pwa', deviceLabel: 'iOS Home Screen App' };
  }
  if (isEdge) {
    return { platform: 'desktop-edge', deviceLabel: 'Desktop Edge' };
  }
  if (isChrome) {
    return { platform: 'desktop-chrome', deviceLabel: 'Desktop Chrome' };
  }
  return { platform: 'desktop-browser', deviceLabel: 'Web Browser' };
}

export async function isPushRuntimeSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !isSecurePushContext()
  ) {
    return false;
  }
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

async function getMessagingClient(): Promise<Messaging | null> {
  const supported = await isPushRuntimeSupported();
  if (!supported) return null;
  if (!messagingInstance) {
    messagingInstance = getMessaging(app);
  }
  return messagingInstance;
}

export async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(SW_SCRIPT_PATH, {
    scope: '/',
  });

  if (registration.active) {
    return registration;
  }

  return await new Promise<ServiceWorkerRegistration>((resolve, reject) => {
    const worker = registration.installing || registration.waiting;
    if (!worker) {
      resolve(registration);
      return;
    }

    const timer = window.setTimeout(() => {
      resolve(registration);
    }, 5000);

    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        window.clearTimeout(timer);
        if (worker.state === 'redundant') {
          reject(new Error('Service worker failed to activate.'));
        } else {
          resolve(registration);
        }
      }
    });
  });
}

async function postTokenToBackend(token: string): Promise<RegisteredDeviceMetadata> {
  const { platform, deviceLabel } = detectClientPlatform();
  const res = await authFetch('/api/push/tokens', {
    method: 'POST',
    body: JSON.stringify({
      token,
      platform,
      deviceLabel,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    device?: RegisteredDeviceMetadata;
    error?: string;
  };
  if (!res.ok || !data.device) {
    throw new Error(data.error || 'Could not register this device for notifications.');
  }
  return data.device;
}

/**
 * Explicit user-gesture flow to request permission and register this device's FCM token.
 * Never re-prompts if permission is already denied.
 */
export async function requestAndRegisterDeviceNotifications(
  pushEnabled: boolean
): Promise<DeviceRegistrationResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      status: 'unauthenticated',
      permission: getBrowserNotificationPermission(),
      message: 'Sign in to register this device for push notifications.',
    };
  }

  if (!pushEnabled) {
    return {
      status: 'push-disabled',
      permission: getBrowserNotificationPermission(),
      message: 'Enable the Push Notifications preference toggle first.',
    };
  }

  const supported = await isPushRuntimeSupported();
  if (!supported) {
    return {
      status: 'unsupported',
      permission: getBrowserNotificationPermission(),
      message: 'This browser or connection does not support web push notifications.',
    };
  }

  let permission = getBrowserNotificationPermission();
  if (permission === 'denied') {
    return {
      status: 'denied',
      permission: 'denied',
      message:
        'Notifications are blocked in your browser settings. Allow notifications for this site to enable device alerts.',
    };
  }

  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return {
        status: 'error',
        permission: getBrowserNotificationPermission(),
        message: 'Could not request notification permission in this browser.',
      };
    }
  }

  if (permission === 'denied') {
    return {
      status: 'denied',
      permission: 'denied',
      message:
        'Notifications were blocked. You can allow them anytime in your browser site settings.',
    };
  }

  if (permission !== 'granted') {
    return {
      status: 'default',
      permission,
      message: 'Notification permission was dismissed. Click Enable Device Notifications when ready.',
    };
  }

  const vapidKey = getVapidKey();
  if (!vapidKey) {
    return {
      status: 'vapid-missing',
      permission: 'granted',
      message:
        'Browser permission is granted, but VITE_FIREBASE_VAPID_KEY is not configured yet. Add your Firebase Web Push certificate key to complete device registration.',
    };
  }

  try {
    const messaging = await getMessagingClient();
    if (!messaging) {
      return {
        status: 'unsupported',
        permission,
        message: 'Firebase Cloud Messaging is not supported in this browser.',
      };
    }

    const registration = await registerMessagingServiceWorker();
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return {
        status: 'error',
        permission,
        message: 'No push registration token was returned by the browser.',
      };
    }

    const device = await postTokenToBackend(token);
    activeMemoryToken = token;
    activeMemoryTokenUid = currentUser.uid;

    return {
      status: 'registered',
      permission: 'granted',
      device,
      message: 'This device is registered for push notifications.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Device notification registration failed.';
    console.warn('[Push] Device registration did not complete.');
    return {
      status: 'error',
      permission,
      message: msg,
    };
  }
}

/**
 * Silent token refresh on startup/auth restore ONLY if permission is already granted
 * and the user has Push Notifications enabled. Never prompts the user.
 */
export async function syncDeviceTokenIfPermitted(
  pushEnabled: boolean
): Promise<DeviceRegistrationResult | null> {
  const currentUser = auth.currentUser;
  if (!currentUser || !pushEnabled) return null;
  if (getBrowserNotificationPermission() !== 'granted') return null;

  const vapidKey = getVapidKey();
  if (!vapidKey) return null;

  const supported = await isPushRuntimeSupported();
  if (!supported) return null;

  try {
    const messaging = await getMessagingClient();
    if (!messaging) return null;

    const registration = await registerMessagingServiceWorker();
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) return null;

    if (activeMemoryToken === token && activeMemoryTokenUid === currentUser.uid) {
      return null;
    }

    const device = await postTokenToBackend(token);
    activeMemoryToken = token;
    activeMemoryTokenUid = currentUser.uid;

    return {
      status: 'registered',
      permission: 'granted',
      device,
      message: 'Device notification token refreshed.',
    };
  } catch {
    return null;
  }
}

export async function listRegisteredDevices(): Promise<RegisteredDeviceMetadata[]> {
  if (!auth.currentUser) return [];
  const res = await authFetch('/api/push/tokens');
  if (!res.ok) {
    throw new Error('Could not load registered devices.');
  }
  const data = (await res.json()) as { devices?: RegisteredDeviceMetadata[] };
  return Array.isArray(data.devices) ? data.devices : [];
}

export async function removeRegisteredDevice(deviceId: number): Promise<boolean> {
  if (!auth.currentUser) return false;
  const res = await authFetch(`/api/push/tokens/${encodeURIComponent(String(deviceId))}`, {
    method: 'DELETE',
  });
  return res.ok;
}

/**
 * Removes the current device token before sign-out completes so shared devices stop
 * receiving alerts for the previous account. Never blocks logout on failure.
 */
export async function cleanupCurrentDeviceTokenOnLogout(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    activeMemoryToken = null;
    activeMemoryTokenUid = null;
    return;
  }

  let tokenToRemove =
    activeMemoryToken && activeMemoryTokenUid === currentUser.uid ? activeMemoryToken : null;

  if (!tokenToRemove && getBrowserNotificationPermission() === 'granted' && hasVapidKeyConfigured()) {
    try {
      const messaging = await getMessagingClient();
      const existingReg = await navigator.serviceWorker.getRegistration('/');
      if (messaging && existingReg) {
        tokenToRemove = await Promise.race([
          getToken(messaging, {
            vapidKey: getVapidKey(),
            serviceWorkerRegistration: existingReg,
          }),
          new Promise<string>((_, reject) =>
            window.setTimeout(() => reject(new Error('timeout')), 1500)
          ),
        ]);
      }
    } catch {
      tokenToRemove = null;
    }
  }

  if (tokenToRemove) {
    try {
      await Promise.race([
        authFetch('/api/push/tokens', {
          method: 'DELETE',
          body: JSON.stringify({ token: tokenToRemove }),
        }),
        new Promise<Response>((_, reject) =>
          window.setTimeout(() => reject(new Error('timeout')), 2000)
        ),
      ]);
    } catch {
      // Never block logout on transient network cleanup failure
    }

    try {
      const messaging = await getMessagingClient();
      if (messaging) {
        await Promise.race([
          deleteToken(messaging),
          new Promise<boolean>((_, reject) =>
            window.setTimeout(() => reject(new Error('timeout')), 1500)
          ),
        ]);
      }
    } catch {
      // Ignore client token revoke errors
    }
  }

  activeMemoryToken = null;
  activeMemoryTokenUid = null;
}

export async function sendDevTestPushNotification(
  pushEnabled: boolean
): Promise<DevTestPushResult> {
  if (!auth.currentUser) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'Sign in to send a development test push notification.',
    };
  }
  if (!pushEnabled) {
    return {
      ok: false,
      code: 'PUSH_DISABLED_PREF',
      message: 'Push Notifications preference is currently turned off.',
    };
  }

  try {
    const res = await authFetch('/api/push/test', {
      method: 'POST',
      body: JSON.stringify({ pushEnabled }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      sentCount?: number;
      failureCount?: number;
      cleanedInvalidCount?: number;
      error?: string;
      code?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        code: data.code,
        message: data.error || 'Could not send development test notification.',
      };
    }

    return {
      ok: Boolean(data.success),
      sentCount: data.sentCount ?? 0,
      failureCount: data.failureCount ?? 0,
      cleanedInvalidCount: data.cleanedInvalidCount ?? 0,
      message: data.success
        ? `[DEV TEST] Sent to ${data.sentCount ?? 0} registered device(s).`
        : 'Test push was attempted but no devices succeeded.',
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: 'Network error while requesting development test push.',
    };
  }
}

function normalizeForegroundPayload(payload: MessagePayload): ForegroundPushMessage | null {
  const data = payload.data || {};
  const notif = payload.notification || {};
  const title = (notif.title || data.title || '').trim();
  const body = (notif.body || data.body || '').trim();

  if (!title && !body) return null;

  const isDevTest = data.isDevTest === 'true' || data.type === 'dev-test';
  return {
    id: payload.messageId || `fg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: title || 'CUCUBER',
    body,
    type: isDevTest ? 'dev-test' : 'system',
    isDevTest,
    matchId: data.matchId || undefined,
    url: data.url || undefined,
    receivedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

/**
 * Subscribes to foreground FCM messages via Firebase `onMessage`.
 * Never generates fake messages.
 */
export async function subscribeToForegroundPushMessages(
  onReceive: (message: ForegroundPushMessage) => void
): Promise<() => void> {
  const messaging = await getMessagingClient();
  if (!messaging) {
    return () => {};
  }

  return onMessage(messaging, (payload) => {
    const normalized = normalizeForegroundPayload(payload);
    if (normalized) {
      onReceive(normalized);
    }
  });
}
