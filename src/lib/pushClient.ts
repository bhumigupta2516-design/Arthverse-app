import { db } from './database';

export interface BrowserPushCapabilities {
  browserSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  serverPushConfigured: boolean;
  vapidPublicKey: string | null;
  hasActiveSubscription: boolean;
  reason?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function getBrowserPushCapabilities(): Promise<BrowserPushCapabilities> {
  const browserSupported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const permission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  let serverPushConfigured = false;
  let vapidPublicKey: string | null = null;
  let reason: string | undefined;

  try {
    const resp = await fetch('/api/notifications/config', { method: 'GET' });
    if (resp.ok) {
      const data = await resp.json();
      serverPushConfigured = Boolean(data?.pushConfigured && data?.vapidPublicKey);
      vapidPublicKey = data?.vapidPublicKey || null;
      reason = data?.reason;
    } else {
      reason = 'Push notification endpoint is unavailable.';
    }
  } catch {
    reason = 'Unable to verify server push notification configuration.';
  }

  let hasActiveSubscription = false;
  if (browserSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        hasActiveSubscription = Boolean(sub);
      }
    } catch {
      hasActiveSubscription = false;
    }
  }

  return {
    browserSupported,
    permission,
    serverPushConfigured,
    vapidPublicKey,
    hasActiveSubscription,
    reason,
  };
}

export async function enableBrowserPushNotifications(userId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const caps = await getBrowserPushCapabilities();
  if (!caps.browserSupported) {
    return {
      success: false,
      error: 'This browser does not support Service Workers or Web Push notifications.',
    };
  }

  if (!caps.serverPushConfigured || !caps.vapidPublicKey) {
    return {
      success: false,
      error:
        caps.reason ||
        'Browser push notifications are unavailable because push server credentials (VAPID keys) are not configured.',
    };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return {
      success: false,
      error:
        permission === 'denied'
          ? 'Browser notification permission was blocked. Please allow notifications in your browser site settings.'
          : 'Notification permission was not granted.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(caps.vapidPublicKey),
      });
    }

    const p256dh = arrayBufferToBase64Url(subscription.getKey('p256dh'));
    const auth = arrayBufferToBase64Url(subscription.getKey('auth'));
    if (!subscription.endpoint || !p256dh || !auth) {
      return {
        success: false,
        error: 'Browser generated an incomplete push subscription.',
      };
    }

    const saved = await db.savePushSubscription(userId, {
      endpoint: subscription.endpoint,
      p256dh,
      auth,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
    });

    if (saved.error) {
      return { success: false, error: saved.error };
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to subscribe to browser push notifications.',
    };
  }
}

export async function disableBrowserPushNotifications(userId: string): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await db.deletePushSubscription(userId, sub.endpoint);
        await sub.unsubscribe();
        return;
      }
    } catch {
      // fall through to clean DB rows
    }
  }
  await db.deletePushSubscription(userId);
}

export async function dispatchServerWebPush(
  accessToken: string | undefined,
  payload: { title: string; body: string; tag?: string; url?: string }
): Promise<{ pushed: boolean; available: boolean; reason?: string }> {
  if (!accessToken) {
    return { pushed: false, available: false, reason: 'No authenticated Supabase session token.' };
  }

  try {
    const resp = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    return {
      pushed: Boolean(data?.pushed),
      available: Boolean(data?.available),
      reason: data?.reason,
    };
  } catch {
    return { pushed: false, available: false, reason: 'Network error dispatching push notification.' };
  }
}
