import { sendNotification, setVapidDetails } from 'web-push';
import { createClient } from '@supabase/supabase-js';

export interface PushConfigStatus {
  pushConfigured: boolean;
  vapidPublicKey: string | null;
  reason?: string;
}

export interface DispatchPushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  category?: string;
  severity?: string;
}

export interface DispatchPushResult {
  status: number;
  body: {
    pushed: boolean;
    available: boolean;
    sentCount: number;
    failedCount: number;
    removedExpiredCount: number;
    reason?: string;
  };
}

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:alerts@arthverse.app').trim();
  return { publicKey, privateKey, subject };
}

function getSupabaseServerCredentials() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceRoleKey };
}

export function getPushConfigStatus(): PushConfigStatus {
  const { publicKey, privateKey } = getVapidConfig();
  const { url, anonKey, serviceRoleKey } = getSupabaseServerCredentials();

  if (!publicKey || !privateKey) {
    return {
      pushConfigured: false,
      vapidPublicKey: null,
      reason: 'Server push credentials (VAPID keys) are not configured for this environment.',
    };
  }

  if (!url || (!anonKey && !serviceRoleKey)) {
    return {
      pushConfigured: false,
      vapidPublicKey: null,
      reason: 'Supabase server configuration is unavailable for push subscription lookup.',
    };
  }

  return {
    pushConfigured: true,
    vapidPublicKey: publicKey,
  };
}

export async function dispatchPushNotification(
  authHeader: string | undefined,
  rawBody: unknown
): Promise<DispatchPushResult> {
  const configStatus = getPushConfigStatus();
  if (!configStatus.pushConfigured) {
    return {
      status: 200,
      body: {
        pushed: false,
        available: false,
        sentCount: 0,
        failedCount: 0,
        removedExpiredCount: 0,
        reason: configStatus.reason,
      },
    };
  }

  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return {
      status: 401,
      body: {
        pushed: false,
        available: true,
        sentCount: 0,
        failedCount: 0,
        removedExpiredCount: 0,
        reason: 'Authentication required to dispatch push notifications.',
      },
    };
  }

  const { url, anonKey, serviceRoleKey } = getSupabaseServerCredentials();
  const authClient = createClient(url, serviceRoleKey || anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return {
      status: 401,
      body: {
        pushed: false,
        available: true,
        sentCount: 0,
        failedCount: 0,
        removedExpiredCount: 0,
        reason: 'Invalid or expired authentication session.',
      },
    };
  }

  // Use service role (strictly scoped to verified user.id) or user-authenticated RLS client
  const dbClient = serviceRoleKey
    ? createClient(url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : createClient(url, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

  const { data: prefs } = await dbClient
    .from('notification_preferences')
    .select('browser_push_enabled')
    .eq('user_id', user.id)
    .maybeSingle();

  if (prefs && prefs.browser_push_enabled === false) {
    return {
      status: 200,
      body: {
        pushed: false,
        available: true,
        sentCount: 0,
        failedCount: 0,
        removedExpiredCount: 0,
        reason: 'Browser push notifications are disabled in user preferences.',
      },
    };
  }

  const { data: subscriptions, error: subError } = await dbClient
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', user.id);

  if (subError) {
    return {
      status: 500,
      body: {
        pushed: false,
        available: true,
        sentCount: 0,
        failedCount: 0,
        removedExpiredCount: 0,
        reason: 'Unable to query registered push subscriptions.',
      },
    };
  }

  if (!subscriptions || subscriptions.length === 0) {
    return {
      status: 200,
      body: {
        pushed: false,
        available: true,
        sentCount: 0,
        failedCount: 0,
        removedExpiredCount: 0,
        reason: 'No active browser push subscriptions registered for this account.',
      },
    };
  }

  const payloadObj = (typeof rawBody === 'object' && rawBody !== null ? rawBody : {}) as Partial<DispatchPushPayload>;
  const safePayload = JSON.stringify({
    title: String(payloadObj.title || 'ARTHVERSE Financial Alert').slice(0, 120),
    body: String(payloadObj.body || 'Check your Notification Centre for updated financial insights.').slice(0, 280),
    tag: String(payloadObj.tag || 'arthverse-alert').slice(0, 80),
    url: String(payloadObj.url || '/?view=notifications').slice(0, 200),
  });

  const { publicKey, privateKey, subject } = getVapidConfig();
  setVapidDetails(subject, publicKey, privateKey);

  let sentCount = 0;
  let failedCount = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          safePayload,
          { TTL: 3600 }
        );
        sentCount += 1;
      } catch (err: any) {
        failedCount += 1;
        const statusCode = Number(err?.statusCode);
        if ((statusCode === 404 || statusCode === 410) && sub.id) {
          expiredIds.push(sub.id);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await dbClient
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id)
      .in('id', expiredIds);
  }

  return {
    status: 200,
    body: {
      pushed: sentCount > 0,
      available: true,
      sentCount,
      failedCount,
      removedExpiredCount: expiredIds.length,
    },
  };
}
