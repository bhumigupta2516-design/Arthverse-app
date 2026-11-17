import type { IncomingMessage, ServerResponse } from 'http';
import { getPushConfigStatus } from '../_lib/pushNotifications.js';

export interface ConfigRequest extends IncomingMessage {
  method?: string;
}

export interface ConfigResponse extends ServerResponse {
  status: (code: number) => ConfigResponse;
  json: (data: unknown) => ConfigResponse;
}

export default function handler(req: ConfigRequest, res: ConfigResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed. Use GET.' });
  }

  return res.status(200).json(getPushConfigStatus());
}
