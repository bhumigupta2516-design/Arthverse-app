import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

export interface AiInsightsRequestPayload {
  liquidBalance?: number;
  averageDailyBurn?: number;
  rawRunwayDays?: number | null;
  safeDailySpend?: number;
  survivalStatus?: string;
  currencySymbol?: string;
  topSpendingCategories?: Array<{ name?: string; amount?: number }>;
  recentExpenses?: Array<{
    title?: string;
    amount?: number;
    category?: string;
    date?: string;
  }>;
  upcomingBills?: Array<{
    title?: string;
    amount?: number;
    due_date?: string;
  }>;
  expectedNextIncomeDate?: string | null;
  expectedNextIncomeAmount?: number;
}

export interface GeminiClientLike {
  models: {
    generateContent: (params: any) => Promise<{ text?: string }>;
  };
}

export interface GenerateAiInsightsOptions {
  apiKey?: string;
  timeoutMs?: number;
  createClient?: (apiKey: string) => GeminiClientLike;
}

export interface AiInsightsHandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export function isValidGeminiApiKey(apiKey: string | undefined): apiKey is string {
  return Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'MY_GEMINI_API_KEY');
}

export function getHealthStatus(env: NodeJS.ProcessEnv = process.env) {
  return {
    status: 'healthy',
    hasGeminiKey: isValidGeminiApiKey(env.GEMINI_API_KEY),
    geminiModel: GEMINI_MODEL,
    hasSupabaseEnv: Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY),
    timestamp: new Date().toISOString(),
  };
}

export function classifyGeminiError(err: any, modelUsed: string): string {
  const rawMsg = String(err?.message || err || '');
  let status = err?.status ?? err?.code;
  let apiStatus = '';
  let apiMessage = rawMsg;

  try {
    const parsed = JSON.parse(rawMsg);
    if (parsed?.error) {
      status = status ?? parsed.error.code;
      apiStatus = parsed.error.status || '';
      apiMessage = parsed.error.message || rawMsg;
    }
  } catch {
    // rawMsg is plain text
  }

  const combined = `${status || ''} ${apiStatus} ${apiMessage}`;

  if (
    status === 403 ||
    status === 400 ||
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('API_KEY_INVALID')
  ) {
    return `Gemini API authentication or request validation failed (${apiStatus || status}). Please verify GEMINI_API_KEY in server environment variables or Settings > Secrets. Showing data-grounded algorithmic insights instead.`;
  }
  if (
    status === 429 ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.toLowerCase().includes('quota')
  ) {
    return 'Gemini API rate limit or quota reached. Showing data-grounded algorithmic insights instead.';
  }
  if (status === 404 || combined.includes('NOT_FOUND')) {
    return `Gemini model "${modelUsed}" was unavailable on the API endpoint (${apiStatus || 404}). Showing data-grounded algorithmic insights instead.`;
  }
  return `Gemini AI service is temporarily unavailable (${apiStatus || status || apiMessage.slice(0, 80)}). Showing data-grounded algorithmic insights instead.`;
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function buildAlgorithmicInsightsFallback(
  payload: AiInsightsRequestPayload,
  warning: string
) {
  const liquidBalance = payload.liquidBalance ?? 0;
  const averageDailyBurn = payload.averageDailyBurn ?? 0;
  const rawRunwayDays = payload.rawRunwayDays ?? null;
  const safeDailySpend = payload.safeDailySpend ?? 0;
  const currencySymbol = payload.currencySymbol || '₹';
  const topSpendingCategories = payload.topSpendingCategories;
  const upcomingBills = payload.upcomingBills;

  const topCat = topSpendingCategories?.[0]?.name || 'Discretionary';
  const topCatAmt = Number(topSpendingCategories?.[0]?.amount || 0);
  const billsCount = upcomingBills?.length || 0;

  return {
    source: 'fallback',
    model: GEMINI_MODEL,
    warning,
    summary: `Based on your liquid balance of ${currencySymbol}${liquidBalance} and a daily burn of ${currencySymbol}${averageDailyBurn}/day, your unassisted runway is ${rawRunwayDays !== null ? `${rawRunwayDays} days` : 'indefinite'}. Your current safe spending rate is ${currencySymbol}${safeDailySpend}/day.`,
    insights: [
      {
        category: 'runway',
        title: `Maintain Safe Spend at ${currencySymbol}${safeDailySpend}/day`,
        description: `At ${currencySymbol}${averageDailyBurn}/day, your liquidity covers ${rawRunwayDays !== null ? rawRunwayDays : 'all'} days. Keeping daily outflow at or below ${currencySymbol}${safeDailySpend} preserves cash for obligations.`,
        urgency: rawRunwayDays !== null && rawRunwayDays < 14 ? 'high' : 'low',
        actionText: `Log every transaction immediately after payment to maintain daily calibration.`,
      },
      {
        category: 'spending',
        title: `Primary Outflow: ${topCat} (${currencySymbol}${topCatAmt.toLocaleString()})`,
        description: `${topCat} represents your highest expenditure category across recent active records.`,
        urgency: 'medium',
        actionText: `Set a category budget limit for ${topCat} to protect your runway margin.`,
      },
      {
        category: 'budget',
        title: `${billsCount} Upcoming Bills Scheduled in Next 30 Days`,
        description: `Scheduled obligations are already partitioned away from your safe daily spending allowance so rent and subscriptions are safeguarded.`,
        urgency: billsCount > 0 ? 'medium' : 'low',
        actionText: `Review due dates in the Bills tab and confirm payment on time.`,
      },
    ],
  };
}

function defaultCreateClient(apiKey: string, timeoutMs = 30000): GeminiClientLike {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isModelTimeoutOrTransientError(err: any): boolean {
  const rawMsg = String(err?.message || err || '');
  const status = err?.status ?? err?.code;
  const upper = rawMsg.toUpperCase();
  return (
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    upper.includes('DEADLINE_EXCEEDED') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('TIMED OUT') ||
    upper.includes('ABORT') ||
    upper.includes('RESOURCE_EXHAUSTED')
  );
}

function parseGeminiJsonResponse(rawTextInput: string | undefined) {
  let rawText = (rawTextInput || '').trim();
  if (rawText.startsWith('```json')) {
    rawText = rawText.replace(/^```json/, '').replace(/```$/, '').trim();
  } else if (rawText.startsWith('```')) {
    rawText = rawText.replace(/^```/, '').replace(/```$/, '').trim();
  }
  return JSON.parse(rawText);
}

export async function generateAiInsights(
  rawBody: unknown,
  options: GenerateAiInsightsOptions = {}
): Promise<AiInsightsHandlerResult> {
  const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.GEMINI_API_KEY;
  if (!isValidGeminiApiKey(apiKey)) {
    return {
      status: 503,
      body: {
        error:
          'AI Insights service is unconfigured. Set a valid GEMINI_API_KEY in your server environment variables (Vercel Environment Variables or AI Studio Settings > Secrets) to activate Gemini copilot.',
      },
    };
  }

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {
      status: 400,
      body: {
        error: 'Invalid request body. Expected a JSON object containing financial metrics.',
      },
    };
  }

  const payload = rawBody as AiInsightsRequestPayload;
  const {
    liquidBalance = 0,
    averageDailyBurn = 0,
    rawRunwayDays = null,
    safeDailySpend = 0,
    survivalStatus = 'unknown',
    currencySymbol = '₹',
    topSpendingCategories,
    recentExpenses,
    upcomingBills,
    expectedNextIncomeDate,
    expectedNextIncomeAmount,
  } = payload;

  const timeoutMs = options.timeoutMs ?? 15000;
  const createClient = options.createClient ?? ((key: string) => defaultCreateClient(key, Math.max(timeoutMs + 15000, 30000)));

  const ai = createClient(apiKey);

  const prompt = `You are ARTHVERSE AI, an intelligent, empathetic and rigorous financial copilot tailored specifically for students, young adults and irregular income earners.

Analyze the user's real financial metrics:
- Current Liquid Balance: ${currencySymbol}${liquidBalance}
- Average Daily Burn Rate: ${currencySymbol}${averageDailyBurn}/day
- Estimated Runway: ${rawRunwayDays !== null ? `${rawRunwayDays} days` : 'Indefinite / No burn'}
- Survival Status: ${survivalStatus}
- Safe Daily Spending Allowance: ${currencySymbol}${safeDailySpend}/day
- Expected Next Income: ${expectedNextIncomeDate ? `${currencySymbol}${expectedNextIncomeAmount} on ${expectedNextIncomeDate}` : 'Unscheduled / Irregular'}
- Upcoming Bills in 30 Days: ${JSON.stringify(upcomingBills || [])}
- Top Expense Categories: ${JSON.stringify(topSpendingCategories || [])}
- Recent Expense Transactions: ${JSON.stringify(recentExpenses || [])}

Instructions:
1. Ground every statement STRICTLY in these figures. Do NOT hallucinate loans, salaries or figures not provided.
2. Provide a 2-sentence executive summary of their current financial runway and upcoming hazard point, and 3-4 actionable insights.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: {
        type: Type.STRING,
        description:
          'A 2-sentence executive assessment of the current financial runway and upcoming hazard point.',
      },
      insights: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: 'One of: runway, spending, budget, opportunity',
            },
            title: {
              type: Type.STRING,
              description: 'Short compelling punchline citing real numbers.',
            },
            description: {
              type: Type.STRING,
              description: 'Concrete 1-2 sentence breakdown citing real spending or bills.',
            },
            urgency: {
              type: Type.STRING,
              description: 'One of: low, medium, high',
            },
            actionText: {
              type: Type.STRING,
              description: 'Immediate practical micro-action the user can execute today.',
            },
          },
          required: ['category', 'title', 'description', 'urgency', 'actionText'],
        },
      },
    },
    required: ['summary', 'insights'],
  };

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema,
        },
      }),
      timeoutMs,
      `Gemini (${GEMINI_MODEL})`
    );

    const parsed = parseGeminiJsonResponse(response.text);
    return {
      status: 200,
      body: {
        ...parsed,
        source: 'gemini',
        model: GEMINI_MODEL,
      },
    };
  } catch (primaryErr: any) {
    if (isModelTimeoutOrTransientError(primaryErr)) {
      console.warn(
        `Primary Gemini model (${GEMINI_MODEL}) failed with transient/timeout error, retrying with ${FALLBACK_GEMINI_MODEL}:`,
        primaryErr?.message || primaryErr
      );
      try {
        const fallbackResponse = await withTimeout(
          ai.models.generateContent({
            model: FALLBACK_GEMINI_MODEL,
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              responseMimeType: 'application/json',
              responseSchema,
            },
          }),
          Math.max(timeoutMs, 18000),
          `Gemini (${FALLBACK_GEMINI_MODEL})`
        );

        const parsedFallback = parseGeminiJsonResponse(fallbackResponse.text);
        return {
          status: 200,
          body: {
            ...parsedFallback,
            source: 'gemini',
            model: FALLBACK_GEMINI_MODEL,
          },
        };
      } catch (secondaryErr: any) {
        const warning = classifyGeminiError(secondaryErr, FALLBACK_GEMINI_MODEL);
        console.warn(
          `Secondary Gemini model (${FALLBACK_GEMINI_MODEL}) failed, generating data-grounded algorithmic financial report:`,
          secondaryErr?.message || secondaryErr
        );
        return {
          status: 200,
          body: buildAlgorithmicInsightsFallback(payload, warning),
        };
      }
    }

    const warning = classifyGeminiError(primaryErr, GEMINI_MODEL);
    console.warn(
      `Gemini API call failed (${GEMINI_MODEL}), generating data-grounded algorithmic financial report:`,
      primaryErr?.message || primaryErr
    );

    return {
      status: 200,
      body: buildAlgorithmicInsightsFallback(payload, warning),
    };
  }
}
