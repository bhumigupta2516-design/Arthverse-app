import type { IncomingMessage, ServerResponse } from 'http';
import { getHealthStatus } from './_lib/aiInsights.js';

export interface HealthRequest extends IncomingMessage {
  method?: string;
}

export interface HealthResponse extends ServerResponse {
  status: (code: number) => HealthResponse;
  json: (data: unknown) => HealthResponse;
}

export default function handler(req: HealthRequest, res: HealthResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed. Use GET.' });
  }

  return res.status(200).json(getHealthStatus());
}
