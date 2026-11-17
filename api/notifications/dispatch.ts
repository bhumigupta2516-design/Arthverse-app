import type { IncomingMessage, ServerResponse } from 'http';
import { dispatchPushNotification } from '../_lib/pushNotifications.js';

export interface DispatchRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

export interface DispatchResponse extends ServerResponse {
  status: (code: number) => DispatchResponse;
  json: (data: unknown) => DispatchResponse;
}

async function parseRequestBody(req: DispatchRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    return req.body;
  }

  if (!req.readable) return {};

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req: DispatchRequest, res: DispatchResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  try {
    let parsedBody: unknown;
    try {
      parsedBody = await parseRequestBody(req);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }

    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const result = await dispatchPushNotification(authHeader, parsedBody);
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('Push notification dispatch error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to dispatch push notification.' });
  }
}
