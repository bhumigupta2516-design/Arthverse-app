import React, { useState, useEffect } from 'react';
import { RunwayAnalysis, Transaction, Bill, Category, AiInsightResponse } from '../../types/database';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

interface AiInsightsViewProps {
  runway: RunwayAnalysis;
  transactions: Transaction[];
  bills: Bill[];
  categories: Category[];
  currencySymbol: string;
}

export const AiInsightsView: React.FC<AiInsightsViewProps> = ({
  runway,
  transactions,
  bills,
  categories,
  currencySymbol,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [data, setData] = useState<AiInsightResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchInsights = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const categorySpend: Record<string, number> = {};
      const expenseTx = transactions.filter((t) => t.type === 'expense');
      for (const t of expenseTx) {
        categorySpend[t.category] = (categorySpend[t.category] || 0) + Number(t.amount);
      }
      const topCategories = Object.entries(categorySpend)
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5);

      const recentExpenses = expenseTx.slice(0, 8).map((t) => ({
        title: t.title,
        amount: t.amount,
        category: t.category,
        date: t.date,
      }));

      const upcomingBills = bills
        .filter((b) => b.status !== 'paid')
        .slice(0, 5)
        .map((b) => ({
          title: b.title,
          amount: b.amount,
          due_date: b.due_date,
        }));

      const payload = {
        liquidBalance: runway.liquidBalance,
        averageDailyBurn: runway.averageDailyBurn,
        rawRunwayDays: runway.rawRunwayDays,
        safeDailySpend: runway.safeDailySpend,
        survivalStatus: runway.survivalStatus,
        currencySymbol,
        topSpendingCategories: topCategories,
        recentExpenses,
        upcomingBills,
        expectedNextIncomeDate: runway.expectedNextIncomeDate,
        expectedNextIncomeAmount: runway.expectedNextIncomeAmount,
      };

      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with status ${res.status}`);
      }

      const json = await res.json();
      setData({
        ...json,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err: any) {
      console.error('Failed to load AI Insights:', err);
      setErrorMsg(err.message || 'Unable to communicate with the server AI insights engine.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, [runway.liquidBalance, runway.averageDailyBurn]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Financial Insights & Copilot
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Data-grounded financial intelligence analyzing your daily burn, upcoming bills, and runway preservation.
          </p>
        </div>

        <button
          onClick={fetchInsights}
          disabled={loading}
          className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-2 cursor-pointer self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Analyzing...' : 'Refresh Insights'}</span>
        </button>
      </div>

      {/* Error or Fallback Notice State */}
      {(errorMsg || data?.warning) && (
        <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                {errorMsg ? 'AI Service Unavailable' : 'AI Copilot Fallback Active'}
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">{errorMsg || data?.warning}</p>
            </div>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="space-y-4 animate-pulse">
          <div className="h-28 bg-white border border-gray-200 rounded-xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="h-40 bg-white border border-gray-200 rounded-xl" />
            <div className="h-40 bg-white border border-gray-200 rounded-xl" />
          </div>
        </div>
      )}

      {/* Results View */}
      {data && (
        <div className="space-y-6">
          {/* Executive Summary Card */}
          <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
              <span className="text-xs font-bold text-[#164E37] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Executive Synthesis</span>
                {data.source && (
                  <span className="text-[10px] font-mono font-medium text-gray-500 ml-1">
                    · {data.source === 'gemini' ? `Gemini (${data.model || 'AI'})` : 'Algorithmic Fallback'}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-mono text-gray-400">
                Generated at {data.timestamp}
              </span>
            </div>
            <p className="text-base font-medium text-gray-900 leading-relaxed">
              "{data.summary}"
            </p>
          </div>

          {/* Actionable Micro-Insights Grid */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-gray-900">
              Key Recommendations & Observations
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {data.insights.map((item, idx) => (
                <div
                  key={idx}
                  className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs flex flex-col justify-between space-y-4 hover:border-gray-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        {item.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          item.urgency === 'high'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : item.urgency === 'medium'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {item.urgency} priority
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-gray-900">{item.title}</h3>
                    <p className="text-xs text-gray-600 leading-relaxed">{item.description}</p>
                  </div>

                  {item.actionText && (
                    <div className="pt-3 border-t border-gray-100">
                      <div className="text-xs font-semibold text-[#164E37] flex items-start gap-1.5">
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#164E37]" />
                        <span>Recommendation: {item.actionText}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Privacy Guarantee Statement */}
      <div className="p-5 bg-white border border-gray-200/90 rounded-xl text-xs text-gray-600 flex items-start gap-3 shadow-xs">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-semibold text-gray-900 block">Strict Data Privacy & Accuracy Guarantee</span>
          <p className="text-gray-500 text-xs leading-relaxed">
            ARTHVERSE AI evaluates only your recorded balances, upcoming debts, and historical velocity. Your financial data is never shared with external advertisers or used to train third-party public models.
          </p>
        </div>
      </div>
    </div>
  );
};
