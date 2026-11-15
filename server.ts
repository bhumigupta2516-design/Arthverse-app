import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Verified supported Gemini model for this SDK and configured API
const GEMINI_MODEL = 'gemini-4-hydrogen';

function classifyGeminiError(err: any, modelUsed: string): string {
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

  if (status === 403 || status === 400 || combined.includes('PERMISSION_DENIED') || combined.includes('API_KEY_INVALID')) {
    return `Gemini API authentication or request validation failed (${apiStatus || status}). Please verify GEMINI_API_KEY in Settings > Secrets. Showing data-grounded algorithmic insights instead.`;
  }
  if (status === 429 || combined.includes('RESOURCE_EXHAUSTED') || combined.toLowerCase().includes('quota')) {
    return 'Gemini API rate limit or quota reached. Showing data-grounded algorithmic insights instead.';
  }
  if (status === 404 || combined.includes('NOT_FOUND')) {
    return `Gemini model "${modelUsed}" was unavailable on the API endpoint (${apiStatus || 404}). Showing data-grounded algorithmic insights instead.`;
  }
  return `Gemini AI service is temporarily unavailable (${apiStatus || status || apiMessage.slice(0, 80)}). Showing data-grounded algorithmic insights instead.`;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  // Health and environment status
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'healthy',
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      geminiModel: GEMINI_MODEL,
      hasSupabaseEnv: Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // Server-side secure AI Insights endpoint
  app.post('/api/ai/insights', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return res.status(503).json({
          error: 'AI Insights service is unconfigured. Set a valid GEMINI_API_KEY in Settings > Secrets to activate Gemini copilot.',
        });
      }

      const {
        liquidBalance,
        averageDailyBurn,
        rawRunwayDays,
        safeDailySpend,
        survivalStatus,
        currencySymbol = '₹',
        topSpendingCategories,
        recentExpenses,
        upcomingBills,
        expectedNextIncomeDate,
        expectedNextIncomeAmount,
      } = req.body;

      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            timeout: 20000,
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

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

        const response = await withTimeout(
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summary: {
                    type: Type.STRING,
                    description: 'A 2-sentence executive assessment of the current financial runway and upcoming hazard point.',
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
              },
            },
          }),
          20000,
          `Gemini (${GEMINI_MODEL})`
        );

        let rawText = (response.text || '').trim();
        if (rawText.startsWith('```json')) {
          rawText = rawText.replace(/^```json/, '').replace(/```$/, '').trim();
        } else if (rawText.startsWith('```')) {
          rawText = rawText.replace(/^```/, '').replace(/```$/, '').trim();
        }

        const parsed = JSON.parse(rawText);
        return res.json({
          ...parsed,
          source: 'gemini',
          model: GEMINI_MODEL,
        });
      } catch (geminiErr: any) {
        const warning = classifyGeminiError(geminiErr, GEMINI_MODEL);
        console.warn(`Gemini API call failed (${GEMINI_MODEL}), generating data-grounded algorithmic financial report:`, geminiErr?.message || geminiErr);

        // Grounded analytical calculation strictly from real parameters
        const topCat = topSpendingCategories?.[0]?.name || 'Discretionary';
        const topCatAmt = topSpendingCategories?.[0]?.amount || 0;
        const billsCount = upcomingBills?.length || 0;

        return res.json({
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
        });
      }
    } catch (err: any) {
      console.error('Server AI Insights error:', err);
      return res.status(500).json({
        error: err.message || 'Failed to generate financial insights.',
      });
    }
  });

  // Serve static files in production or Vite middleware in dev
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false } : {}),
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay {}
`);
      });
    }

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARTHVERSE server active on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Fatal server boot failure:', err);
  process.exit(1);
});
