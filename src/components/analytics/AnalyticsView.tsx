import React, { useState, useMemo, useEffect } from 'react';
import {
  Transaction,
  Category,
  Budget,
  SavingsGoal,
  EmergencyFund,
  Profile,
} from '../../types/database';
import { db } from '../../lib/database';
import {
  buildFinancialReportPdf,
  computeFinancialReportData,
  getTodayIstDateKey,
  resolveReportPeriod,
  shiftCalendarDate,
  ReportPeriodType,
} from '../../lib/reportGenerator';
import {
  Download,
  FileText,
  Calendar,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Target,
  ShieldCheck,
} from 'lucide-react';

interface AnalyticsViewProps {
  userId: string;
  profile: Profile;
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  emergencyFund: EmergencyFund | null;
  currencySymbol: string;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  userId,
  profile,
  transactions,
  categories,
  budgets,
  savingsGoals,
  emergencyFund,
  currencySymbol,
}) => {
  const todayIst = useMemo(() => getTodayIstDateKey(), []);
  const currentMonthIst = todayIst.slice(0, 7);

  const [periodType, setPeriodType] = useState<ReportPeriodType>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthIst);
  const [customStartDate, setCustomStartDate] = useState<string>(() =>
    shiftCalendarDate(todayIst, -29)
  );
  const [customEndDate, setCustomEndDate] = useState<string>(todayIst);

  const [periodBudgets, setPeriodBudgets] = useState<Budget[]>(budgets);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const resolvedPeriod = useMemo(
    () =>
      resolveReportPeriod({
        type: periodType,
        selectedMonth,
        customStartDate,
        customEndDate,
        transactions,
      }),
    [periodType, selectedMonth, customStartDate, customEndDate, transactions]
  );

  // Sync budgets for all months covered by the selected reporting period
  useEffect(() => {
    let active = true;
    const loadBudgetsForPeriod = async () => {
      const res = await db.getBudgetsForMonths(userId, resolvedPeriod.monthsCovered);
      if (!active) return;
      if (res.data) {
        // Merge in-memory current-month budgets in case user updated them in this session
        const mergedMap = new Map<string, Budget>();
        for (const b of res.data) {
          mergedMap.set(b.id, b);
        }
        for (const b of budgets) {
          if (resolvedPeriod.monthsCovered.includes(b.month)) {
            mergedMap.set(b.id, b);
          }
        }
        setPeriodBudgets(Array.from(mergedMap.values()));
      } else {
        setPeriodBudgets(
          budgets.filter((b) => resolvedPeriod.monthsCovered.includes(b.month))
        );
      }
    };
    loadBudgetsForPeriod();
    return () => {
      active = false;
    };
  }, [userId, resolvedPeriod.monthsCovered.join(','), budgets]);

  const reportData = useMemo(
    () =>
      computeFinancialReportData({
        period: resolvedPeriod,
        profile,
        transactions,
        budgets: periodBudgets,
        savingsGoals,
        emergencyFund,
      }),
    [resolvedPeriod, profile, transactions, periodBudgets, savingsGoals, emergencyFund]
  );

  // Download Editorial PDF Financial Report
  const handleDownloadPdfReport = async () => {
    setGeneratingPdf(true);
    setDownloadNotice(null);

    try {
      // Refresh budgets for covered months right before PDF generation to ensure accuracy
      const freshBudgetsRes = await db.getBudgetsForMonths(
        userId,
        resolvedPeriod.monthsCovered
      );
      const mergedMap = new Map<string, Budget>();
      (freshBudgetsRes.data || []).forEach((b) => mergedMap.set(b.id, b));
      budgets.forEach((b) => {
        if (resolvedPeriod.monthsCovered.includes(b.month)) {
          mergedMap.set(b.id, b);
        }
      });

      const freshReport = computeFinancialReportData({
        period: resolvedPeriod,
        profile,
        transactions,
        budgets: Array.from(mergedMap.values()),
        savingsGoals,
        emergencyFund,
        generatedAt: new Date(),
      });

      const { doc, filename } = await buildFinancialReportPdf(freshReport);
      doc.save(filename);

      setDownloadNotice({
        type: 'success',
        message: `Downloaded ${filename} (${freshReport.transactions.length} transactions · Generated ${freshReport.metadata.generationTimestampIst})`,
      });
    } catch (err: any) {
      console.error('Failed to generate PDF report:', err);
      setDownloadNotice({
        type: 'error',
        message: err?.message || 'Could not generate PDF report. Please try again.',
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  // CSV Report Export (matches selected period & metadata)
  const handleExportCsvReport = () => {
    const m = reportData.metadata;
    const s = reportData.summary;

    const summaryBlock = [
      ['ARTHVERSE FINANCIAL REPORT SUMMARY'],
      ['Report Title', `"${m.reportTitle}"`],
      ['Report Type', `"${m.reportTypeLabel}"`],
      ['Reporting Period', `${m.startDate} to ${m.endDate}`],
      ['Generated Date (IST)', m.generationDateIst],
      ['Generated Time (IST)', m.generationTimeIst],
      ['Time Zone', m.timeZone],
      ['Currency', `${m.currencyCode} (${m.currencySymbol})`],
      ['Opening Balance', s.openingBalance],
      ['Total Income', s.totalIncome],
      ['Total Expenses', s.totalExpenses],
      ['Net Savings', s.netSavings],
      ['Closing Balance', s.closingBalance],
      [
        'Budget Utilisation',
        s.budgetSummary.available && s.budgetSummary.utilizationPct !== null
          ? `${s.budgetSummary.utilizationPct}%`
          : 'Unavailable',
      ],
      [''],
      ['Category', 'Total Expenditure', 'Percentage of Outflow', 'Transactions'],
      ...reportData.categoryBreakdown.map((c) => [
        `"${c.category.replace(/"/g, '""')}"`,
        c.amount,
        `${c.percentage}%`,
        c.txCount,
      ]),
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' + summaryBlock.map((r) => r.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', m.filename.replace(/\.pdf$/i, '.csv'));
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const chartColors = [
    '#164E37',
    '#10B981',
    '#3B82F6',
    '#F59E0B',
    '#8B5CF6',
    '#EC4899',
    '#64748B',
    '#06B6D4',
  ];

  const maxTrendVal = Math.max(
    ...reportData.monthlyTrends.points.map((p) => Math.max(p.income, p.expense)),
    1
  );

  return (
    <div className="space-y-6">
      {/* Header & Download Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Spending Analytics & Reports
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Examine cashflow, category concentration, budget adherence, and export comprehensive PDF financial statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportCsvReport}
            className="px-3.5 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-xs font-semibold rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-gray-500" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={handleDownloadPdfReport}
            disabled={generatingPdf}
            className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {generatingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            <span>{generatingPdf ? 'Building PDF Report...' : 'Download PDF Report'}</span>
          </button>
        </div>
      </div>

      {/* Download Confirmation / Error Banner */}
      {downloadNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            downloadNotice.type === 'success'
              ? 'bg-[#EBF4EE] border-[#C8E1D3] text-[#164E37]'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {downloadNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#164E37]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span className="font-medium">{downloadNotice.message}</span>
          </div>
          <button
            onClick={() => setDownloadNotice(null)}
            className="text-[11px] font-semibold hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Report Period Selector Bar */}
      <div className="p-4 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap p-1 bg-[#F8FAF9] border border-gray-200 rounded-lg text-xs font-medium gap-1">
            {(
              [
                ['monthly', 'Monthly'],
                ['weekly', 'Weekly (7D)'],
                ['30d', '30 Days'],
                ['90d', '90 Days'],
                ['custom', 'Custom Range'],
                ['all', 'All Time'],
              ] as [ReportPeriodType, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setPeriodType(id)}
                className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                  periodType === id
                    ? 'bg-[#164E37] text-white font-semibold shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Period-specific date pickers */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {periodType === 'monthly' && (
              <label className="flex items-center gap-2 text-gray-600 font-medium">
                <Calendar className="w-3.5 h-3.5 text-[#164E37]" />
                <span>Month:</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </label>
            )}

            {periodType === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-gray-600 font-medium">
                  <span>From:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-gray-600 font-medium">
                  <span>To:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Active Report Metadata Preview Strip */}
        <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-gray-700">{reportData.metadata.reportTypeLabel}</span>
            <span className="text-gray-300">·</span>
            <span>
              Period: <strong className="text-gray-800">{reportData.metadata.startDateFormatted}</strong> to{' '}
              <strong className="text-gray-800">{reportData.metadata.endDateFormatted}</strong>
            </span>
            <span className="text-gray-300">·</span>
            <span>{reportData.transactions.length} transactions</span>
          </div>
          <div className="font-mono text-gray-400">
            Time Zone: Asia/Kolkata (IST) · File: {reportData.metadata.filename}
          </div>
        </div>
      </div>

      {/* Financial Summary Cards (Exact match to PDF Summary) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <span className="text-xs font-medium text-gray-500">Opening Balance</span>
          <div className="text-xl font-extrabold text-gray-900 tracking-tight tabular-nums font-mono mt-1">
            {currencySymbol}
            {reportData.summary.openingBalance.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-gray-400 pt-0.5">
            As of {reportData.metadata.startDateFormatted}
          </div>
        </div>

        <div className="p-4 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <span className="text-xs font-medium text-gray-500">Total Income</span>
          <div className="text-xl font-extrabold text-emerald-800 tracking-tight tabular-nums font-mono mt-1">
            +{currencySymbol}
            {reportData.summary.totalIncome.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-gray-400 pt-0.5">Period inflows</div>
        </div>

        <div className="p-4 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <span className="text-xs font-medium text-gray-500">Total Expenses</span>
          <div className="text-xl font-extrabold text-gray-900 tracking-tight tabular-nums font-mono mt-1">
            -{currencySymbol}
            {reportData.summary.totalExpenses.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-gray-400 pt-0.5">Period outflows</div>
        </div>

        <div className="p-4 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <span className="text-xs font-medium text-gray-500">Net Savings</span>
          <div
            className={`text-xl font-extrabold tracking-tight tabular-nums font-mono mt-1 ${
              reportData.summary.netSavings >= 0 ? 'text-[#164E37]' : 'text-rose-600'
            }`}
          >
            {reportData.summary.netSavings >= 0 ? '+' : '-'}
            {currencySymbol}
            {Math.abs(reportData.summary.netSavings).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-gray-400 pt-0.5">
            {reportData.summary.savingsRatePct !== null
              ? `${reportData.summary.savingsRatePct}% retention rate`
              : 'Retention N/A (no income)'}
          </div>
        </div>

        <div className="p-4 bg-[#EBF4EE]/60 border border-[#C8E1D3] rounded-xl shadow-xs space-y-1">
          <span className="text-xs font-medium text-[#164E37]">Closing Balance</span>
          <div className="text-xl font-extrabold text-[#164E37] tracking-tight tabular-nums font-mono mt-1">
            {currencySymbol}
            {reportData.summary.closingBalance.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-[#164E37]/75 pt-0.5">
            As of {reportData.metadata.endDateFormatted}
          </div>
        </div>
      </div>

      {/* Category Breakdown & Payment Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Spending by Category</h2>
              <p className="text-xs text-gray-500">Distribution across expenditure types</p>
            </div>
            <span className="text-xs font-mono font-semibold text-gray-600">
              Total: {currencySymbol}
              {reportData.summary.totalExpenses.toLocaleString('en-IN')}
            </span>
          </div>

          {reportData.categoryBreakdown.length === 0 ? (
            <p className="text-xs text-gray-500 py-12 text-center">
              No expenses recorded in this reporting period.
            </p>
          ) : (
            <div className="space-y-3.5 pt-1">
              {reportData.categoryBreakdown.map((c, idx) => {
                const color = chartColors[idx % chartColors.length];
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="text-gray-800">{c.category}</span>
                      </div>
                      <div className="text-gray-600 font-mono">
                        {currencySymbol}
                        {c.amount.toLocaleString('en-IN')}{' '}
                        <span className="text-gray-400 font-sans">({c.percentage}%)</span>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, c.percentage)}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Payment Channels (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-gray-100">
            <h2 className="text-sm font-bold text-gray-900">Payment Methods</h2>
            <p className="text-xs text-gray-500">Distribution across payment instruments</p>
          </div>

          {reportData.paymentBreakdown.length === 0 ? (
            <p className="text-xs text-gray-500 py-12 text-center">
              No payment data recorded in this period.
            </p>
          ) : (
            <div className="space-y-2.5">
              {reportData.paymentBreakdown.map((p) => (
                <div
                  key={p.method}
                  className="p-3 bg-gray-50 border border-gray-200/80 rounded-lg flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-semibold text-gray-900">{p.method}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5">
                      {p.percentage}% of period throughput ({p.txCount} tx)
                    </div>
                  </div>
                  <div className="font-mono font-bold text-xs text-gray-900">
                    {currencySymbol}
                    {p.amount.toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Monthly Spending Trends + Budget & Savings Utilization Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Trends (6 cols) */}
        <div className="lg:col-span-6 bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#164E37]" />
              <div>
                <h2 className="text-sm font-bold text-gray-900">Monthly Spending Trends</h2>
                <p className="text-xs text-gray-500">Income vs expenses across recorded months</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {reportData.monthlyTrends.points.map((pt) => (
              <div key={pt.month} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-800">{pt.label}</span>
                  <span className="font-mono text-[11px] text-gray-600">
                    In: {currencySymbol}
                    {pt.income.toLocaleString('en-IN')} · Out: {currencySymbol}
                    {pt.expense.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#164E37] rounded-full"
                      style={{ width: `${Math.round((pt.income / maxTrendVal) * 100)}%` }}
                    />
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full"
                      style={{ width: `${Math.round((pt.expense / maxTrendVal) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-gray-500 pt-2 border-t border-gray-100">
            {reportData.monthlyTrends.note}
          </p>
        </div>

        {/* Budget & Savings Snapshot (6 cols) */}
        <div className="lg:col-span-6 bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Budget & Savings Progress</h2>
              <p className="text-xs text-gray-500">Included automatically in your PDF report</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 bg-[#F8FAF9] border border-gray-200/80 rounded-lg space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#164E37]" />
                  <span>Budget Utilisation</span>
                </span>
                <span className="font-mono font-bold text-[#164E37]">
                  {reportData.summary.budgetSummary.available &&
                  reportData.summary.budgetSummary.utilizationPct !== null
                    ? `${reportData.summary.budgetSummary.utilizationPct}%`
                    : 'Not Configured'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                {reportData.summary.budgetSummary.explanation}
              </p>
            </div>

            <div className="p-3.5 bg-[#F8FAF9] border border-gray-200/80 rounded-lg space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#164E37]" />
                  <span>Savings & Emergency Progress</span>
                </span>
                <span className="font-mono font-bold text-[#164E37]">
                  {reportData.summary.savingsSummary.available &&
                  reportData.summary.savingsSummary.goalsProgressPct !== null
                    ? `${reportData.summary.savingsSummary.goalsProgressPct}% Goals`
                    : reportData.summary.savingsSummary.emergencyProgressPct !== null
                    ? `${reportData.summary.savingsSummary.emergencyProgressPct}% Reserve`
                    : 'Not Recorded'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                {reportData.summary.savingsSummary.explanation}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
