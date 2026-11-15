import type { IncomingMessage, ServerResponse } from 'http';
import { generateAiInsights, type GenerateAiInsightsOptions } from '../_lib/aiInsights.js';

export interface ServerlessRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

export interface ServerlessResponse extends ServerResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => ServerlessResponse;
}

async function parseRequestBody(req: ServerlessRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    return req.body;
  }

  if (!req.readable) {
    return undefined;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  return JSON.parse(raw);
}

export async function handleAiInsightsRequest(
  req: ServerlessRequest,
  res: ServerlessResponse,
  options?: GenerateAiInsightsOptions
) {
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

    const result = await generateAiInsights(parsedBody, options);
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('Server AI Insights error:', err?.message || err);
    return res.status(500).json({
      error: err?.message || 'Failed to generate financial insights.',
    });
  }
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  return handleAiInsightsRequest(req, res);
}
