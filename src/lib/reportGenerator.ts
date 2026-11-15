import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Budget,
  EmergencyFund,
  Profile,
  SavingsGoal,
  SUPPORTED_CURRENCIES,
  Transaction,
} from '../types/database';

export type ReportPeriodType = 'monthly' | 'weekly' | '30d' | '90d' | 'custom' | 'all';

export interface ReportPeriodInput {
  type: ReportPeriodType;
  selectedMonth?: string; // YYYY-MM (for monthly)
  customStartDate?: string; // YYYY-MM-DD (for custom)
  customEndDate?: string; // YYYY-MM-DD (for custom)
  transactions?: Transaction[]; // used to resolve earliest date for 'all'
}

export interface ResolvedReportPeriod {
  type: ReportPeriodType;
  typeLabel: string;
  reportTitle: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  monthsCovered: string[]; // YYYY-MM[]
  filename: string;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
  txCount: number;
}

export interface PaymentBreakdownItem {
  method: string;
  amount: number;
  percentage: number;
  txCount: number;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  label: string; // e.g. Oct 2026
  income: number;
  expense: number;
  net: number;
}

export interface DailyTrendPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. 12 Oct
  income: number;
  expense: number;
}

export interface BudgetPerformanceItem {
  month: string;
  category: string;
  limit: number;
  spent: number;
  utilizationPct: number;
  alertThreshold: number;
  status: 'within_limit' | 'near_limit' | 'exceeded';
}

export interface SavingsGoalProgressItem {
  title: string;
  category: string;
  current: number;
  target: number;
  pct: number;
  targetDate: string | null;
}

export interface ComputedFinancialReport {
  metadata: {
    reportTitle: string;
    reportTypeLabel: string;
    periodType: ReportPeriodType;
    startDate: string;
    endDate: string;
    startDateFormatted: string;
    endDateFormatted: string;
    monthsCovered: string[];
    generationDateIst: string;
    generationTimeIst: string;
    generationTimestampIst: string;
    generationIso: string;
    timeZone: string;
    currencyCode: string;
    currencySymbol: string;
    accountHolder: string;
    filename: string;
  };
  summary: {
    hasStartingBalanceBaseline: boolean;
    profileStartingBalance: number;
    priorNetCashflow: number;
    openingBalance: number;
    totalIncome: number;
    totalExpenses: number;
    netSavings: number;
    savingsRatePct: number | null;
    closingBalance: number;
    budgetSummary: {
      available: boolean;
      overallLimit: number | null;
      overallSpent: number;
      utilizationPct: number | null;
      explanation: string;
    };
    savingsSummary: {
      available: boolean;
      totalGoalsCurrent: number;
      totalGoalsTarget: number;
      goalsProgressPct: number | null;
      emergencyCurrent: number | null;
      emergencyTarget: number | null;
      emergencyProgressPct: number | null;
      emergencyMonthsCoverage: number | null;
      explanation: string;
    };
  };
  transactions: Transaction[];
  categoryBreakdown: CategoryBreakdownItem[];
  paymentBreakdown: PaymentBreakdownItem[];
  monthlyTrends: {
    points: MonthlyTrendPoint[];
    isHistoricalContext: boolean;
    note: string;
  };
  dailyTrends: DailyTrendPoint[];
  budgetPerformance: BudgetPerformanceItem[];
  savingsGoalsProgress: SavingsGoalProgressItem[];
}

export interface FontAssetBuffers {
  regularBase64: string;
  boldBase64: string;
}

const IST_TIMEZONE = 'Asia/Kolkata';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Extracts a safe YYYY-MM-DD string in Asia/Kolkata from either a YYYY-MM-DD or ISO timestamp.
 */
export function extractIstDateKey(rawDate: string): string {
  if (!rawDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    return rawDate.trim();
  }
  const parsed = new Date(rawDate);
  if (isNaN(parsed.getTime())) {
    return rawDate.slice(0, 10);
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIstDateKey(referenceNow: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceNow);
}

/**
 * Adds/subtracts days from a YYYY-MM-DD calendar date deterministically without timezone drift.
 */
export function shiftCalendarDate(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Formats a YYYY-MM-DD calendar date as "15 Oct 2026".
 */
export function formatCalendarDate(dateKey: string): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey || '—';
  const [y, m, d] = dateKey.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${SHORT_MONTH_NAMES[m - 1] || ''} ${y}`;
}

/**
 * Formats YYYY-MM as "October 2026" or "Oct 2026".
 */
export function formatYearMonth(ym: string, short = false): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  const name = short ? SHORT_MONTH_NAMES[m - 1] : MONTH_NAMES[m - 1];
  return `${name} ${y}`;
}

/**
 * Formats a JS Date in Asia/Kolkata date, time, and timestamp strings.
 */
export function formatIstGenerationParts(now: Date = new Date()) {
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);

  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(now);

  const ymd = getTodayIstDateKey(now);
  const hms24 = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  return {
    dateStr: datePart,
    timeStr: `${timePart.toUpperCase()} IST`,
    fullTimestampIst: `${ymd} ${hms24} IST (UTC+05:30)`,
    iso: now.toISOString(),
  };
}

/**
 * Formats transaction time strictly from recorded data without fabricating missing timestamps.
 */
export function formatRecordedTransactionTime(tx: Transaction): string {
  // Check if tx.date itself carries a time component
  if (tx.date && tx.date.includes('T')) {
    const parsed = new Date(tx.date);
    if (!isNaN(parsed.getTime())) {
      const tStr = new Intl.DateTimeFormat('en-IN', {
        timeZone: IST_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(parsed);
      return `${tStr.toUpperCase()} IST`;
    }
  }

  // Otherwise check created_at recorded timestamp (labeled distinctly as Logged time)
  if (tx.created_at) {
    const parsed = new Date(tx.created_at);
    if (!isNaN(parsed.getTime())) {
      const tStr = new Intl.DateTimeFormat('en-IN', {
        timeZone: IST_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(parsed);
      return `Logged ${tStr.toUpperCase()}`;
    }
  }

  return 'Not recorded';
}

function listMonthsBetween(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate) return [];
  const [sy, sm] = startDate.slice(0, 7).split('-').map(Number);
  const [ey, em] = endDate.slice(0, 7).split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const result: string[] = [];
  let y = sy;
  let m = sm;
  let safety = 0;
  while ((y < ey || (y === ey && m <= em)) && safety < 120) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    safety += 1;
  }
  return result;
}

/**
 * Resolves exact startDate, endDate, report type label, title, and meaningful filename.
 */
export function resolveReportPeriod(
  input: ReportPeriodInput,
  referenceNow: Date = new Date()
): ResolvedReportPeriod {
  const todayIst = getTodayIstDateKey(referenceNow);

  if (input.type === 'monthly') {
    const ym = input.selectedMonth && /^\d{4}-\d{2}$/.test(input.selectedMonth)
      ? input.selectedMonth
      : todayIst.slice(0, 7);
    const [year, month] = ym.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startDate = `${ym}-01`;
    const endDate = `${ym}-${String(lastDay).padStart(2, '0')}`;
    const monthName = MONTH_NAMES[month - 1] || ym;
    return {
      type: 'monthly',
      typeLabel: 'Monthly Financial Report',
      reportTitle: `Monthly Financial Statement — ${monthName} ${year}`,
      startDate,
      endDate,
      monthsCovered: [ym],
      filename: `Arthverse_Monthly_Report_${monthName}_${year}.pdf`,
    };
  }

  if (input.type === 'weekly') {
    const endDate = todayIst;
    const startDate = shiftCalendarDate(endDate, -6);
    return {
      type: 'weekly',
      typeLabel: 'Weekly Financial Report (7 Days)',
      reportTitle: 'Weekly Financial Statement',
      startDate,
      endDate,
      monthsCovered: listMonthsBetween(startDate, endDate),
      filename: `Arthverse_Weekly_Report_${startDate}_to_${endDate}.pdf`,
    };
  }

  if (input.type === '30d') {
    const endDate = todayIst;
    const startDate = shiftCalendarDate(endDate, -29);
    return {
      type: '30d',
      typeLabel: '30-Day Rolling Financial Report',
      reportTitle: '30-Day Financial Performance Report',
      startDate,
      endDate,
      monthsCovered: listMonthsBetween(startDate, endDate),
      filename: `Arthverse_30Day_Report_${startDate}_to_${endDate}.pdf`,
    };
  }

  if (input.type === '90d') {
    const endDate = todayIst;
    const startDate = shiftCalendarDate(endDate, -89);
    return {
      type: '90d',
      typeLabel: 'Quarterly / 90-Day Financial Report',
      reportTitle: '90-Day Financial Performance Report',
      startDate,
      endDate,
      monthsCovered: listMonthsBetween(startDate, endDate),
      filename: `Arthverse_90Day_Report_${startDate}_to_${endDate}.pdf`,
    };
  }

  if (input.type === 'custom') {
    const s = input.customStartDate && /^\d{4}-\d{2}-\d{2}$/.test(input.customStartDate)
      ? input.customStartDate
      : shiftCalendarDate(todayIst, -29);
    const e = input.customEndDate && /^\d{4}-\d{2}-\d{2}$/.test(input.customEndDate)
      ? input.customEndDate
      : todayIst;
    const startDate = s <= e ? s : e;
    const endDate = s <= e ? e : s;
    return {
      type: 'custom',
      typeLabel: 'Custom Date Range Report',
      reportTitle: 'Custom Period Financial Statement',
      startDate,
      endDate,
      monthsCovered: listMonthsBetween(startDate, endDate),
      filename: `Arthverse_Custom_Report_${startDate}_to_${endDate}.pdf`,
    };
  }

  // 'all'
  const txDates = (input.transactions || [])
    .map((t) => extractIstDateKey(t.date))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const startDate = txDates.length > 0 && txDates[0] < todayIst ? txDates[0] : todayIst;
  const endDate =
    txDates.length > 0 && txDates[txDates.length - 1] > todayIst
      ? txDates[txDates.length - 1]
      : todayIst;

  return {
    type: 'all',
    typeLabel: 'All-Time Ledger Statement',
    reportTitle: 'Comprehensive All-Time Financial Statement',
    startDate,
    endDate,
    monthsCovered: listMonthsBetween(startDate, endDate),
    filename: `Arthverse_AllTime_Report_as_of_${endDate}.pdf`,
  };
}

/**
 * Formats currency using the report's currency symbol, e.g., "₹12,450.00".
 */
export function formatCurrencyAmount(amount: number, symbol = '₹'): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function formatCurrencyCompact(amount: number, symbol = '₹'): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    maximumFractionDigits: 0,
  });
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

/**
 * Pure computation engine for all report numbers, strictly grounded in stored user data.
 */
export function computeFinancialReportData(params: {
  period: ResolvedReportPeriod;
  profile: Profile | null;
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  emergencyFund: EmergencyFund | null;
  generatedAt?: Date;
}): ComputedFinancialReport {
  const {
    period,
    profile,
    transactions,
    budgets,
    savingsGoals,
    emergencyFund,
    generatedAt = new Date(),
  } = params;

  const currencyCode = profile?.currency || 'INR';
  const currencySymbol = SUPPORTED_CURRENCIES[currencyCode]?.symbol || '₹';
  const istParts = formatIstGenerationParts(generatedAt);

  const hasStartingBalanceBaseline =
    profile !== null &&
    profile.starting_balance !== undefined &&
    profile.starting_balance !== null &&
    !Number.isNaN(Number(profile.starting_balance));
  const profileStartingBalance = hasStartingBalanceBaseline ? Number(profile!.starting_balance) : 0;

  let priorIncome = 0;
  let priorExpense = 0;
  const periodTx: Transaction[] = [];

  for (const t of transactions) {
    const dKey = extractIstDateKey(t.date);
    const amt = Number(t.amount) || 0;
    if (dKey < period.startDate) {
      if (t.type === 'income') priorIncome += amt;
      else if (t.type === 'expense') priorExpense += amt;
    } else if (dKey >= period.startDate && dKey <= period.endDate) {
      periodTx.push(t);
    }
  }

  // Sort chronologically for statement presentation
  periodTx.sort((a, b) => {
    const da = extractIstDateKey(a.date);
    const db = extractIstDateKey(b.date);
    if (da !== db) return da.localeCompare(db);
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  const priorNetCashflow = Math.round((priorIncome - priorExpense) * 100) / 100;
  const openingBalance = Math.round((profileStartingBalance + priorNetCashflow) * 100) / 100;

  let totalIncome = 0;
  let totalExpenses = 0;
  const categoryMap: Record<string, { amount: number; count: number }> = {};
  const paymentMap: Record<string, { amount: number; count: number }> = {};
  const dailyMap: Record<string, { income: number; expense: number }> = {};

  for (const t of periodTx) {
    const amt = Number(t.amount) || 0;
    const dKey = extractIstDateKey(t.date);
    if (!dailyMap[dKey]) dailyMap[dKey] = { income: 0, expense: 0 };

    if (t.type === 'income') {
      totalIncome += amt;
      dailyMap[dKey].income += amt;
    } else {
      totalExpenses += amt;
      dailyMap[dKey].expense += amt;
      const catName = t.category || 'Uncategorized';
      if (!categoryMap[catName]) categoryMap[catName] = { amount: 0, count: 0 };
      categoryMap[catName].amount += amt;
      categoryMap[catName].count += 1;
    }

    const method = t.payment_method || 'Not specified';
    if (!paymentMap[method]) paymentMap[method] = { amount: 0, count: 0 };
    paymentMap[method].amount += amt;
    paymentMap[method].count += 1;
  }

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpenses = Math.round(totalExpenses * 100) / 100;
  const netSavings = Math.round((totalIncome - totalExpenses) * 100) / 100;
  const closingBalance = Math.round((openingBalance + totalIncome - totalExpenses) * 100) / 100;
  const savingsRatePct =
    totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : null;

  const categoryBreakdown: CategoryBreakdownItem[] = Object.entries(categoryMap)
    .map(([category, info]) => ({
      category,
      amount: Math.round(info.amount * 100) / 100,
      percentage: totalExpenses > 0 ? Math.round((info.amount / totalExpenses) * 1000) / 10 : 0,
      txCount: info.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  const totalThroughput = totalIncome + totalExpenses;
  const paymentBreakdown: PaymentBreakdownItem[] = Object.entries(paymentMap)
    .map(([method, info]) => ({
      method,
      amount: Math.round(info.amount * 100) / 100,
      percentage: totalThroughput > 0 ? Math.round((info.amount / totalThroughput) * 1000) / 10 : 0,
      txCount: info.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Daily trends across period
  const dailyTrends: DailyTrendPoint[] = Object.keys(dailyMap)
    .sort()
    .map((dateKey) => {
      const [_, m, d] = dateKey.split('-').map(Number);
      return {
        date: dateKey,
        label: `${d} ${SHORT_MONTH_NAMES[m - 1] || ''}`,
        income: Math.round(dailyMap[dateKey].income * 100) / 100,
        expense: Math.round(dailyMap[dateKey].expense * 100) / 100,
      };
    });

  // Monthly spending trends
  const allMonthTotals: Record<string, { income: number; expense: number }> = {};
  for (const t of transactions) {
    const ym = extractIstDateKey(t.date).slice(0, 7);
    if (!ym) continue;
    if (!allMonthTotals[ym]) allMonthTotals[ym] = { income: 0, expense: 0 };
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') allMonthTotals[ym].income += amt;
    else allMonthTotals[ym].expense += amt;
  }

  let trendMonths: string[] = [];
  let isHistoricalContext = false;
  if (period.monthsCovered.length > 1) {
    trendMonths = period.monthsCovered;
  } else {
    // Single-month or weekly report: pull up to 6 trailing months of actual stored history ending at period's end month
    const endYm = period.endDate.slice(0, 7);
    const availableMonths = Object.keys(allMonthTotals)
      .filter((m) => m <= endYm)
      .sort();
    trendMonths = availableMonths.slice(-6);
    if (trendMonths.length === 0 && endYm) {
      trendMonths = [endYm];
    }
    isHistoricalContext = trendMonths.length > 1;
  }

  const monthlyTrendPoints: MonthlyTrendPoint[] = trendMonths.map((ym) => {
    const row = allMonthTotals[ym] || { income: 0, expense: 0 };
    const inc = Math.round(row.income * 100) / 100;
    const exp = Math.round(row.expense * 100) / 100;
    return {
      month: ym,
      label: formatYearMonth(ym, true),
      income: inc,
      expense: exp,
      net: Math.round((inc - exp) * 100) / 100,
    };
  });

  const monthlyTrendNote =
    period.monthsCovered.length > 1
      ? `Monthly inflow and expenditure progression across the ${period.monthsCovered.length} months in your selected reporting period.`
      : monthlyTrendPoints.length > 1
      ? `Multi-month context showing up to ${monthlyTrendPoints.length} months of recorded ledger history ending ${formatYearMonth(period.endDate.slice(0, 7), true)}.`
      : `Only 1 calendar month (${formatYearMonth(period.endDate.slice(0, 7), true)}) of transaction history is currently stored; earlier months are not fabricated.`;

  // Budget performance for months covered by reporting period
  const relevantBudgets = budgets.filter((b) => period.monthsCovered.includes(b.month));
  const spendByMonthAndCat: Record<string, { overall: number; byCat: Record<string, number> }> = {};
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    const dKey = extractIstDateKey(t.date);
    const ym = dKey.slice(0, 7);
    if (!period.monthsCovered.includes(ym)) continue;
    if (!spendByMonthAndCat[ym]) spendByMonthAndCat[ym] = { overall: 0, byCat: {} };
    const amt = Number(t.amount) || 0;
    spendByMonthAndCat[ym].overall += amt;
    spendByMonthAndCat[ym].byCat[t.category] =
      (spendByMonthAndCat[ym].byCat[t.category] || 0) + amt;
  }

  const budgetPerformance: BudgetPerformanceItem[] = relevantBudgets
    .map((b) => {
      const limit = Number(b.amount_limit) || 0;
      const monthSpend = spendByMonthAndCat[b.month] || { overall: 0, byCat: {} };
      const spent =
        b.category === 'Overall' ? monthSpend.overall : monthSpend.byCat[b.category] || 0;
      const utilizationPct = limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0;
      const threshold = Number(b.alert_threshold) || 80;
      const status: BudgetPerformanceItem['status'] =
        utilizationPct > 100
          ? 'exceeded'
          : utilizationPct >= threshold
          ? 'near_limit'
          : 'within_limit';

      return {
        month: b.month,
        category: b.category,
        limit: Math.round(limit * 100) / 100,
        spent: Math.round(spent * 100) / 100,
        utilizationPct,
        alertThreshold: threshold,
        status,
      };
    })
    .sort((a, b) => {
      if (a.category === 'Overall' && b.category !== 'Overall') return -1;
      if (b.category === 'Overall' && a.category !== 'Overall') return 1;
      return b.utilizationPct - a.utilizationPct;
    });

  let budgetSummary: ComputedFinancialReport['summary']['budgetSummary'];
  const overallBudgets = budgetPerformance.filter((b) => b.category === 'Overall');
  if (budgetPerformance.length === 0) {
    budgetSummary = {
      available: false,
      overallLimit: null,
      overallSpent: totalExpenses,
      utilizationPct: null,
      explanation: `No monthly or category budget limits were stored for ${period.monthsCovered.map((m) => formatYearMonth(m, true)).join(', ')}.`,
    };
  } else if (overallBudgets.length > 0) {
    const overallLimit = overallBudgets.reduce((s, b) => s + b.limit, 0);
    const overallSpent = overallBudgets.reduce((s, b) => s + b.spent, 0);
    const pct = overallLimit > 0 ? Math.round((overallSpent / overallLimit) * 1000) / 10 : null;
    budgetSummary = {
      available: true,
      overallLimit: Math.round(overallLimit * 100) / 100,
      overallSpent: Math.round(overallSpent * 100) / 100,
      utilizationPct: pct,
      explanation: `Measured against ${overallBudgets.length} Overall monthly budget limit${overallBudgets.length > 1 ? 's' : ''} covering ${period.monthsCovered.map((m) => formatYearMonth(m, true)).join(', ')}.`,
    };
  } else {
    const catLimitTotal = budgetPerformance.reduce((s, b) => s + b.limit, 0);
    const catSpentTotal = budgetPerformance.reduce((s, b) => s + b.spent, 0);
    const pct = catLimitTotal > 0 ? Math.round((catSpentTotal / catLimitTotal) * 1000) / 10 : null;
    budgetSummary = {
      available: true,
      overallLimit: Math.round(catLimitTotal * 100) / 100,
      overallSpent: Math.round(catSpentTotal * 100) / 100,
      utilizationPct: pct,
      explanation: `No Overall budget set; aggregated across ${budgetPerformance.length} configured category budget limit${budgetPerformance.length > 1 ? 's' : ''}.`,
    };
  }

  // Savings Goals & Emergency Fund Progress
  const savingsGoalsProgress: SavingsGoalProgressItem[] = savingsGoals.map((g) => {
    const current = Number(g.current_amount) || 0;
    const target = Number(g.target_amount) || 0;
    return {
      title: g.title,
      category: g.category || 'General',
      current: Math.round(current * 100) / 100,
      target: Math.round(target * 100) / 100,
      pct: target > 0 ? Math.round((current / target) * 1000) / 10 : 0,
      targetDate: g.target_date || null,
    };
  });

  const totalGoalsCurrent = Math.round(
    savingsGoalsProgress.reduce((s, g) => s + g.current, 0) * 100
  ) / 100;
  const totalGoalsTarget = Math.round(
    savingsGoalsProgress.reduce((s, g) => s + g.target, 0) * 100
  ) / 100;
  const goalsProgressPct =
    totalGoalsTarget > 0 ? Math.round((totalGoalsCurrent / totalGoalsTarget) * 1000) / 10 : null;

  const hasEmergency =
    emergencyFund !== null &&
    (Number(emergencyFund.target_amount) > 0 || Number(emergencyFund.current_amount) > 0);
  const emergencyCurrent = hasEmergency ? Number(emergencyFund!.current_amount) || 0 : null;
  const emergencyTarget = hasEmergency ? Number(emergencyFund!.target_amount) || 0 : null;
  const emergencyProgressPct =
    hasEmergency && emergencyTarget && emergencyTarget > 0
      ? Math.round(((emergencyCurrent || 0) / emergencyTarget) * 1000) / 10
      : null;
  const emergencyMonthsCoverage = hasEmergency ? Number(emergencyFund!.months_coverage) || null : null;

  const hasAnySavingsData = savingsGoalsProgress.length > 0 || hasEmergency;
  const savingsSummary: ComputedFinancialReport['summary']['savingsSummary'] = {
    available: hasAnySavingsData,
    totalGoalsCurrent,
    totalGoalsTarget,
    goalsProgressPct,
    emergencyCurrent,
    emergencyTarget,
    emergencyProgressPct,
    emergencyMonthsCoverage,
    explanation: hasAnySavingsData
      ? `Reflects ${savingsGoalsProgress.length} active savings goal${savingsGoalsProgress.length === 1 ? '' : 's'}${hasEmergency ? ' and your Emergency Reserve buffer' : ''}.`
      : 'No savings goals or emergency fund records are currently stored in your account.',
  };

  return {
    metadata: {
      reportTitle: period.reportTitle,
      reportTypeLabel: period.typeLabel,
      periodType: period.type,
      startDate: period.startDate,
      endDate: period.endDate,
      startDateFormatted: formatCalendarDate(period.startDate),
      endDateFormatted: formatCalendarDate(period.endDate),
      monthsCovered: period.monthsCovered,
      generationDateIst: istParts.dateStr,
      generationTimeIst: istParts.timeStr,
      generationTimestampIst: istParts.fullTimestampIst,
      generationIso: istParts.iso,
      timeZone: 'Asia/Kolkata (IST, UTC+05:30)',
      currencyCode,
      currencySymbol,
      accountHolder: profile?.full_name || profile?.display_name || 'Arthverse Account Holder',
      filename: period.filename,
    },
    summary: {
      hasStartingBalanceBaseline,
      profileStartingBalance,
      priorNetCashflow,
      openingBalance,
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRatePct,
      closingBalance,
      budgetSummary,
      savingsSummary,
    },
    transactions: periodTx,
    categoryBreakdown,
    paymentBreakdown,
    monthlyTrends: {
      points: monthlyTrendPoints,
      isHistoricalContext,
      note: monthlyTrendNote,
    },
    dailyTrends,
    budgetPerformance,
    savingsGoalsProgress,
  };
}

// ---------------------------------------------------------------------------
// FONT LOADING & CACHING (Supports ₹ Indian Rupee U+20B9 cleanly in PDF)
// ---------------------------------------------------------------------------
let cachedFonts: FontAssetBuffers | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadPdfFonts(customFonts?: FontAssetBuffers): Promise<FontAssetBuffers | null> {
  if (customFonts) return customFonts;
  if (cachedFonts) return cachedFonts;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;

  try {
    const [regRes, boldRes] = await Promise.all([
      fetch('/fonts/DejaVuSans.ttf'),
      fetch('/fonts/DejaVuSans-Bold.ttf'),
    ]);
    if (!regRes.ok || !boldRes.ok) return null;
    const [regBuf, boldBuf] = await Promise.all([regRes.arrayBuffer(), boldRes.arrayBuffer()]);
    cachedFonts = {
      regularBase64: arrayBufferToBase64(regBuf),
      boldBase64: arrayBufferToBase64(boldBuf),
    };
    return cachedFonts;
  } catch (err) {
    console.warn('Could not load Unicode TTF fonts for PDF, falling back to built-in font:', err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// EDITORIAL PDF BUILDER (A4 Portrait, Vector Charts, AutoTable, Headers/Footers)
// ---------------------------------------------------------------------------
const PALETTE = {
  forest: [22, 78, 55] as [number, number, number], // #164E37
  forestDark: [17, 62, 44] as [number, number, number], // #113E2C
  sageBg: [235, 244, 238] as [number, number, number], // #EBF4EE
  sageBorder: [200, 225, 211] as [number, number, number], // #C8E1D3
  offWhite: [248, 250, 249] as [number, number, number], // #F8FAF9
  white: [255, 255, 255] as [number, number, number],
  charcoal: [17, 24, 39] as [number, number, number], // #111827
  slate: [75, 85, 99] as [number, number, number], // #4B5563
  muted: [107, 114, 128] as [number, number, number], // #6B7280
  border: [229, 231, 235] as [number, number, number], // #E5E7EB
  emerald: [16, 185, 129] as [number, number, number], // #10B981
  emeraldDark: [6, 95, 70] as [number, number, number],
  amber: [217, 119, 6] as [number, number, number], // #D97706
  amberBg: [254, 243, 199] as [number, number, number],
  crimson: [220, 38, 38] as [number, number, number], // #DC2626
  crimsonBg: [254, 226, 226] as [number, number, number],
  chartPalette: [
    [22, 78, 55],
    [16, 185, 129],
    [59, 130, 246],
    [217, 119, 6],
    [139, 92, 246],
    [236, 72, 153],
    [14, 116, 144],
    [100, 116, 139],
  ] as [number, number, number][],
};

export async function buildFinancialReportPdf(
  report: ComputedFinancialReport,
  options?: { fonts?: FontAssetBuffers }
): Promise<{ doc: jsPDF; filename: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const fonts = await loadPdfFonts(options?.fonts);
  let activeFont = 'helvetica';
  let moneySymbol = report.metadata.currencySymbol;

  if (fonts) {
    doc.addFileToVFS('DejaVuSans.ttf', fonts.regularBase64);
    doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
    doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.boldBase64);
    doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
    activeFont = 'DejaVuSans';
  } else if (moneySymbol === '₹') {
    // Built-in helvetica cannot render U+20B9; only fallback if custom TTF failed to load
    moneySymbol = 'INR ';
  }

  const setFont = (style: 'normal' | 'bold', size: number, color = PALETTE.charcoal) => {
    doc.setFont(activeFont, style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 15;
  const contentWidth = pageWidth - margin * 2; // 180
  const footerLimitY = pageHeight - 18;

  let cursorY = 14;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > footerLimitY) {
      doc.addPage();
      cursorY = 20; // leave room for running header on pages 2+
    }
  };

  const drawSectionHeading = (num: string, title: string, subtitle?: string) => {
    ensureSpace(18);
    setFont('bold', 8, PALETTE.forest);
    doc.text(`${num}  ·  ${title.toUpperCase()}`, margin, cursorY);
    cursorY += 1.8;
    doc.setDrawColor(...PALETTE.forest);
    doc.setLineWidth(0.45);
    doc.line(margin, cursorY, margin + 28, cursorY);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.2);
    doc.line(margin + 28, cursorY, margin + contentWidth, cursorY);
    cursorY += 4.5;
    if (subtitle) {
      setFont('normal', 8.5, PALETTE.muted);
      const lines = doc.splitTextToSize(subtitle, contentWidth);
      doc.text(lines, margin, cursorY);
      cursorY += lines.length * 4 + 2;
    }
  };

  // =========================================================================
  // PAGE 1 MASTHEAD & METADATA
  // =========================================================================
  // Top accent bar
  doc.setFillColor(...PALETTE.forest);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Brand block
  doc.setFillColor(...PALETTE.forest);
  doc.roundedRect(margin, cursorY, 9, 9, 2, 2, 'F');
  setFont('bold', 12, PALETTE.white);
  doc.text('A', margin + 4.5, cursorY + 6.3, { align: 'center' });

  setFont('bold', 15, PALETTE.charcoal);
  doc.text('ARTHVERSE', margin + 12, cursorY + 4.5);
  setFont('normal', 8, PALETTE.muted);
  doc.text('PERSONAL FINANCE & RUNWAY INTELLIGENCE', margin + 12, cursorY + 8.3);

  // Right report-type badge
  const badgeText = report.metadata.reportTypeLabel.toUpperCase();
  doc.setFont(activeFont, 'bold');
  doc.setFontSize(7.5);
  const badgeW = Math.min(82, doc.getTextWidth(badgeText) + 8);
  doc.setFillColor(...PALETTE.sageBg);
  doc.setDrawColor(...PALETTE.sageBorder);
  doc.roundedRect(margin + contentWidth - badgeW, cursorY + 0.5, badgeW, 7, 1.5, 1.5, 'FD');
  setFont('bold', 7.5, PALETTE.forest);
  doc.text(badgeText, margin + contentWidth - badgeW / 2, cursorY + 5, { align: 'center' });

  cursorY += 14;

  // Report Title
  setFont('bold', 16, PALETTE.charcoal);
  const titleLines = doc.splitTextToSize(report.metadata.reportTitle, contentWidth);
  doc.text(titleLines, margin, cursorY);
  cursorY += titleLines.length * 6.5 + 1;

  setFont('normal', 9, PALETTE.slate);
  doc.text(
    `Prepared for ${report.metadata.accountHolder}  ·  Period: ${report.metadata.startDateFormatted} to ${report.metadata.endDateFormatted}`,
    margin,
    cursorY
  );
  cursorY += 6;

  // Report Metadata Card (2-column grid with exact dates, time, timezone, currency, timestamp)
  const metaBoxH = 31;
  doc.setFillColor(...PALETTE.offWhite);
  doc.setDrawColor(...PALETTE.border);
  doc.roundedRect(margin, cursorY, contentWidth, metaBoxH, 2.5, 2.5, 'FD');

  const metaCols = [
    [
      ['Report Type', report.metadata.reportTypeLabel],
      ['Reporting Period', `${report.metadata.startDateFormatted} – ${report.metadata.endDateFormatted} (${report.metadata.startDate} to ${report.metadata.endDate})`],
      ['Currency', `${report.metadata.currencyCode} (${moneySymbol.trim()})`],
      ['Account Holder', report.metadata.accountHolder],
    ],
    [
      ['Generation Date', report.metadata.generationDateIst],
      ['Generation Time', report.metadata.generationTimeIst],
      ['Time Zone', report.metadata.timeZone],
      ['Generation Timestamp', report.metadata.generationTimestampIst],
    ],
  ];

  const colStartX = [margin + 4, margin + contentWidth / 2 + 2];
  metaCols.forEach((colItems, cIdx) => {
    let my = cursorY + 6;
    colItems.forEach(([label, value]) => {
      setFont('bold', 7.2, PALETTE.muted);
      doc.text(`${label}:`, colStartX[cIdx], my);
      setFont('normal', 7.5, PALETTE.charcoal);
      const valMaxW = contentWidth / 2 - 34;
      const valText = doc.splitTextToSize(value, valMaxW)[0] || value;
      doc.text(valText, colStartX[cIdx] + 29, my);
      my += 6.2;
    });
  });

  cursorY += metaBoxH + 7;

  // =========================================================================
  // 01 · EXECUTIVE FINANCIAL SUMMARY
  // =========================================================================
  drawSectionHeading(
    '01',
    'Executive Financial Summary',
    'Balances and cashflow figures derived strictly from your stored account baseline and ledger transactions.'
  );

  // 5 KPI Cards across 2 rows (Row 1: Opening, Income, Expenses | Row 2: Net Savings, Closing Balance)
  const sym = moneySymbol;
  const kpiRow1 = [
    {
      label: 'OPENING BALANCE',
      value: formatCurrencyAmount(report.summary.openingBalance, sym),
      sub: report.summary.hasStartingBalanceBaseline
        ? `Baseline ${formatCurrencyCompact(report.summary.profileStartingBalance, sym)} + prior net ${formatCurrencyCompact(report.summary.priorNetCashflow, sym)}`
        : 'From prior recorded transactions',
      color: PALETTE.charcoal,
    },
    {
      label: 'TOTAL INCOME',
      value: `+${formatCurrencyAmount(report.summary.totalIncome, sym)}`,
      sub: `${report.transactions.filter((t) => t.type === 'income').length} inflow record(s) in period`,
      color: PALETTE.emeraldDark,
    },
    {
      label: 'TOTAL EXPENSES',
      value: `-${formatCurrencyAmount(report.summary.totalExpenses, sym)}`,
      sub: `${report.transactions.filter((t) => t.type === 'expense').length} outflow record(s) in period`,
      color: PALETTE.crimson,
    },
  ];

  const cardGap = 4;
  const cardW3 = (contentWidth - cardGap * 2) / 3;
  const cardH = 21;

  kpiRow1.forEach((kpi, idx) => {
    const x = margin + idx * (cardW3 + cardGap);
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(x, cursorY, cardW3, cardH, 2, 2, 'FD');
    setFont('bold', 7, PALETTE.muted);
    doc.text(kpi.label, x + 3.5, cursorY + 5.2);
    setFont('bold', 11.5, kpi.color);
    doc.text(kpi.value, x + 3.5, cursorY + 12.2);
    setFont('normal', 6.8, PALETTE.muted);
    const subLine = doc.splitTextToSize(kpi.sub, cardW3 - 7)[0] || '';
    doc.text(subLine, x + 3.5, cursorY + 17.5);
  });

  cursorY += cardH + 3.5;

  const cardW2 = (contentWidth - cardGap) / 2;
  const kpiRow2 = [
    {
      label: 'NET SAVINGS (PERIOD SURPLUS / DEFICIT)',
      value: `${report.summary.netSavings >= 0 ? '+' : ''}${formatCurrencyAmount(report.summary.netSavings, sym)}`,
      sub:
        report.summary.savingsRatePct !== null
          ? `Savings Retention Rate: ${report.summary.savingsRatePct}% of period income`
          : 'Savings rate N/A (no income recorded in this period)',
      color: report.summary.netSavings >= 0 ? PALETTE.forest : PALETTE.crimson,
      bg: report.summary.netSavings >= 0 ? PALETTE.sageBg : PALETTE.crimsonBg,
    },
    {
      label: `CLOSING BALANCE (AS OF ${report.metadata.endDateFormatted.toUpperCase()})`,
      value: formatCurrencyAmount(report.summary.closingBalance, sym),
      sub: 'Opening Balance + Total Income - Total Expenses',
      color: PALETTE.charcoal,
      bg: PALETTE.offWhite,
    },
  ];

  kpiRow2.forEach((kpi, idx) => {
    const x = margin + idx * (cardW2 + cardGap);
    doc.setFillColor(...kpi.bg);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(x, cursorY, cardW2, cardH, 2, 2, 'FD');
    setFont('bold', 7, PALETTE.slate);
    doc.text(kpi.label, x + 3.5, cursorY + 5.2);
    setFont('bold', 12, kpi.color);
    doc.text(kpi.value, x + 3.5, cursorY + 12.2);
    setFont('normal', 7, PALETTE.slate);
    const subLine = doc.splitTextToSize(kpi.sub, cardW2 - 7)[0] || '';
    doc.text(subLine, x + 3.5, cursorY + 17.5);
  });

  cursorY += cardH + 3.5;

  // Budget Utilisation & Savings Progress Strip
  const statusCardH = 23;
  const budgetCard = report.summary.budgetSummary;
  const savingsCard = report.summary.savingsSummary;

  const statusItems = [
    {
      title: 'BUDGET UTILISATION',
      headline:
        budgetCard.available && budgetCard.utilizationPct !== null
          ? `${budgetCard.utilizationPct}% Utilised (${formatCurrencyCompact(budgetCard.overallSpent, sym)} / ${formatCurrencyCompact(budgetCard.overallLimit || 0, sym)})`
          : 'Unavailable for Period',
      note: budgetCard.explanation,
      color:
        budgetCard.utilizationPct !== null && budgetCard.utilizationPct > 100
          ? PALETTE.crimson
          : PALETTE.forest,
    },
    {
      title: 'SAVINGS & RESERVE PROGRESS',
      headline: savingsCard.available
        ? [
            savingsCard.goalsProgressPct !== null
              ? `Goals: ${savingsCard.goalsProgressPct}% (${formatCurrencyCompact(savingsCard.totalGoalsCurrent, sym)}/${formatCurrencyCompact(savingsCard.totalGoalsTarget, sym)})`
              : null,
            savingsCard.emergencyProgressPct !== null
              ? `Emergency: ${savingsCard.emergencyProgressPct}%`
              : null,
          ]
            .filter(Boolean)
            .join('  ·  ') || 'Configured (0 target)'
        : 'Unavailable / Not Recorded',
      note: savingsCard.explanation,
      color: PALETTE.forest,
    },
  ];

  statusItems.forEach((item, idx) => {
    const x = margin + idx * (cardW2 + cardGap);
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(x, cursorY, cardW2, statusCardH, 2, 2, 'FD');
    setFont('bold', 7, PALETTE.muted);
    doc.text(item.title, x + 3.5, cursorY + 5);
    setFont('bold', 9.2, item.color);
    const hLine = doc.splitTextToSize(item.headline, cardW2 - 7)[0] || item.headline;
    doc.text(hLine, x + 3.5, cursorY + 11.2);
    setFont('normal', 6.9, PALETTE.muted);
    const nLines = doc.splitTextToSize(item.note, cardW2 - 7).slice(0, 2);
    doc.text(nLines, x + 3.5, cursorY + 16);
  });

  cursorY += statusCardH + 7;

  // =========================================================================
  // 02 · VISUAL FINANCIAL ANALYSIS (5 CHARTS + EXPLANATIONS)
  // =========================================================================
  drawSectionHeading(
    '02',
    'Visual Financial Analysis',
    'Charts and analytical breakdowns computed directly from your transactions, budgets, and savings records.'
  );

  // --- CHART 1: INCOME VS EXPENSES ---
  const drawIncomeVsExpenseChart = () => {
    const boxH = 54;
    ensureSpace(boxH + 4);
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 2.5, 2.5, 'FD');

    setFont('bold', 9.5, PALETTE.charcoal);
    doc.text('1. Income vs. Expenses Comparison', margin + 4, cursorY + 6.5);

    const inc = report.summary.totalIncome;
    const exp = report.summary.totalExpenses;
    const net = report.summary.netSavings;
    const maxVal = Math.max(inc, exp, Math.abs(net), 1);

    const bars = [
      { label: 'Total Income', val: inc, color: PALETTE.forest },
      { label: 'Total Expenses', val: exp, color: PALETTE.crimson },
      {
        label: net >= 0 ? 'Net Surplus' : 'Net Deficit',
        val: Math.abs(net),
        raw: net,
        color: net >= 0 ? PALETTE.emerald : PALETTE.amber,
      },
    ];

    const barStartX = margin + 36;
    const barMaxW = contentWidth - 82;
    let by = cursorY + 12.5;

    bars.forEach((b) => {
      setFont('bold', 7.5, PALETTE.slate);
      doc.text(b.label, margin + 4, by + 4.2);

      // Track
      doc.setFillColor(243, 244, 246);
      doc.roundedRect(barStartX, by, barMaxW, 5.5, 1, 1, 'F');

      // Filled bar
      const fillW = b.val > 0 ? Math.max(2, (b.val / maxVal) * barMaxW) : 0;
      if (fillW > 0) {
        doc.setFillColor(...b.color);
        doc.roundedRect(barStartX, by, fillW, 5.5, 1, 1, 'F');
      }

      setFont('bold', 8, PALETTE.charcoal);
      const displayVal = b.raw !== undefined ? b.raw : b.val;
      doc.text(formatCurrencyAmount(displayVal, sym), barStartX + barMaxW + 4, by + 4.2);
      by += 9;
    });

    // Analytical commentary
    let explanation = '';
    if (inc === 0 && exp === 0) {
      explanation = 'No income or expense activity was recorded during this reporting period.';
    } else if (inc === 0) {
      explanation = `All period cashflow consisted of outflows (${formatCurrencyAmount(exp, sym)}) with zero recorded income; expenses were funded from prior opening liquidity.`;
    } else {
      const ratio = Math.round((exp / inc) * 100);
      explanation =
        net >= 0
          ? `Expenses absorbed ${ratio}% of period income, leaving a positive net retention of ${formatCurrencyAmount(net, sym)} (${report.summary.savingsRatePct}% savings rate).`
          : `Expenses exceeded period income (${ratio}% outflow-to-inflow ratio), drawing down opening reserves by ${formatCurrencyAmount(Math.abs(net), sym)}.`;
    }

    setFont('normal', 7.5, PALETTE.muted);
    const expLines = doc.splitTextToSize(explanation, contentWidth - 8).slice(0, 2);
    doc.text(expLines, margin + 4, cursorY + 43.5);

    cursorY += boxH + 5;
  };
  drawIncomeVsExpenseChart();

  // --- CHART 2: CATEGORY-WISE EXPENDITURE ---
  const drawCategoryBreakdownChart = () => {
    const cats = report.categoryBreakdown;
    const displayCats =
      cats.length <= 7
        ? cats
        : [
            ...cats.slice(0, 6),
            {
              category: `Other (${cats.length - 6} categories)`,
              amount: cats.slice(6).reduce((s, c) => s + c.amount, 0),
              percentage: Math.round(cats.slice(6).reduce((s, c) => s + c.percentage, 0) * 10) / 10,
              txCount: cats.slice(6).reduce((s, c) => s + c.txCount, 0),
            },
          ];

    const boxH = displayCats.length === 0 ? 30 : 28 + displayCats.length * 8.2;
    ensureSpace(boxH + 4);

    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 2.5, 2.5, 'FD');

    setFont('bold', 9.5, PALETTE.charcoal);
    doc.text('2. Category-Wise Expenditure Breakdown', margin + 4, cursorY + 6.5);

    if (displayCats.length === 0) {
      setFont('normal', 8, PALETTE.muted);
      doc.text(
        'No expense transactions recorded in this reporting period to categorize.',
        margin + 4,
        cursorY + 16
      );
      cursorY += boxH + 5;
      return;
    }

    const barStartX = margin + 44;
    const barMaxW = contentWidth - 95;
    let cy = cursorY + 12.5;

    displayCats.forEach((c, idx) => {
      const color = PALETTE.chartPalette[idx % PALETTE.chartPalette.length];
      doc.setFillColor(...color);
      doc.circle(margin + 5.5, cy + 2.8, 1.3, 'F');

      setFont('normal', 7.5, PALETTE.charcoal);
      const label = doc.splitTextToSize(c.category, 34)[0] || c.category;
      doc.text(label, margin + 8.5, cy + 3.8);

      doc.setFillColor(243, 244, 246);
      doc.roundedRect(barStartX, cy + 0.5, barMaxW, 4.5, 1, 1, 'F');

      const fillW = c.percentage > 0 ? Math.max(2, (c.percentage / 100) * barMaxW) : 0;
      if (fillW > 0) {
        doc.setFillColor(...color);
        doc.roundedRect(barStartX, cy + 0.5, fillW, 4.5, 1, 1, 'F');
      }

      setFont('bold', 7.3, PALETTE.charcoal);
      doc.text(
        `${formatCurrencyCompact(c.amount, sym)} (${c.percentage}%)`,
        barStartX + barMaxW + 3.5,
        cy + 3.8
      );
      cy += 8.2;
    });

    const top = cats[0];
    const comment = `Highest expenditure driver: ${top.category} at ${formatCurrencyAmount(top.amount, sym)} (${top.percentage}% of total period outflow across ${top.txCount} transaction${top.txCount === 1 ? '' : 's'}).`;
    setFont('normal', 7.5, PALETTE.muted);
    const cLines = doc.splitTextToSize(comment, contentWidth - 8).slice(0, 2);
    doc.text(cLines, margin + 4, cy + 3);

    cursorY += boxH + 5;
  };
  drawCategoryBreakdownChart();

  // --- CHART 3: MONTHLY SPENDING TRENDS ---
  const drawMonthlyTrendsChart = () => {
    const pts = report.monthlyTrends.points;
    const boxH = 68;
    ensureSpace(boxH + 4);

    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 2.5, 2.5, 'FD');

    setFont('bold', 9.5, PALETTE.charcoal);
    doc.text('3. Monthly Spending & Income Trends', margin + 4, cursorY + 6.5);

    // Legend
    doc.setFillColor(...PALETTE.forest);
    doc.rect(margin + contentWidth - 52, cursorY + 3.5, 3, 3, 'F');
    setFont('normal', 7, PALETTE.slate);
    doc.text('Income', margin + contentWidth - 47.5, cursorY + 6);

    doc.setFillColor(...PALETTE.crimson);
    doc.rect(margin + contentWidth - 28, cursorY + 3.5, 3, 3, 'F');
    doc.text('Expenses', margin + contentWidth - 23.5, cursorY + 6);

    const chartLeft = margin + 22;
    const chartRight = margin + contentWidth - 6;
    const chartTop = cursorY + 13;
    const chartBottom = cursorY + 46;
    const chartW = chartRight - chartLeft;
    const chartH = chartBottom - chartTop;

    const maxTrend = Math.max(
      ...pts.map((p) => Math.max(p.income, p.expense)),
      1
    );

    // Horizontal gridlines (0, 50%, 100%)
    [0, 0.5, 1].forEach((ratio) => {
      const gy = chartBottom - ratio * chartH;
      doc.setDrawColor(235, 238, 240);
      doc.setLineWidth(0.2);
      doc.line(chartLeft, gy, chartRight, gy);
      setFont('normal', 6.5, PALETTE.muted);
      doc.text(formatCurrencyCompact(Math.round(maxTrend * ratio), sym), chartLeft - 2, gy + 1.5, {
        align: 'right',
      });
    });

    // Plot bars for each month
    const slotW = chartW / Math.max(1, pts.length);
    const barW = Math.min(10, Math.max(4, slotW * 0.28));

    pts.forEach((p, idx) => {
      const centerX = chartLeft + slotW * (idx + 0.5);
      const incH = p.income > 0 ? Math.max(1.5, (p.income / maxTrend) * chartH) : 0;
      const expH = p.expense > 0 ? Math.max(1.5, (p.expense / maxTrend) * chartH) : 0;

      if (incH > 0) {
        doc.setFillColor(...PALETTE.forest);
        doc.rect(centerX - barW - 0.8, chartBottom - incH, barW, incH, 'F');
      }
      if (expH > 0) {
        doc.setFillColor(...PALETTE.crimson);
        doc.rect(centerX + 0.8, chartBottom - expH, barW, expH, 'F');
      }

      setFont('normal', 6.8, PALETTE.slate);
      doc.text(p.label, centerX, chartBottom + 4.5, { align: 'center' });
    });

    // Note below chart
    setFont('normal', 7.5, PALETTE.muted);
    const trendLines = doc.splitTextToSize(report.monthlyTrends.note, contentWidth - 8).slice(0, 2);
    doc.text(trendLines, margin + 4, cursorY + 56.5);

    cursorY += boxH + 5;
  };
  drawMonthlyTrendsChart();

  // --- CHART 4: BUDGET PERFORMANCE ---
  const drawBudgetPerformanceChart = () => {
    const items = report.budgetPerformance.slice(0, 7);
    const boxH = items.length === 0 ? 32 : 28 + items.length * 9.5;
    ensureSpace(boxH + 4);

    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 2.5, 2.5, 'FD');

    setFont('bold', 9.5, PALETTE.charcoal);
    doc.text('4. Budget Performance & Limit Utilisation', margin + 4, cursorY + 6.5);

    if (items.length === 0) {
      setFont('normal', 8, PALETTE.muted);
      doc.text(
        report.summary.budgetSummary.explanation,
        margin + 4,
        cursorY + 16
      );
      setFont('normal', 7.3, PALETTE.muted);
      doc.text(
        'Tip: Create monthly overall or category spending ceilings in the Budgets workspace to monitor adherence.',
        margin + 4,
        cursorY + 23
      );
      cursorY += boxH + 5;
      return;
    }

    const barStartX = margin + 50;
    const barMaxW = contentWidth - 102;
    let by = cursorY + 12.5;

    items.forEach((b) => {
      const labelText =
        report.metadata.monthsCovered.length > 1
          ? `${b.category} (${formatYearMonth(b.month, true)})`
          : b.category;
      setFont(b.category === 'Overall' ? 'bold' : 'normal', 7.4, PALETTE.charcoal);
      doc.text(doc.splitTextToSize(labelText, 44)[0] || labelText, margin + 4, by + 3.8);

      // Track
      doc.setFillColor(243, 244, 246);
      doc.roundedRect(barStartX, by + 0.5, barMaxW, 4.5, 1, 1, 'F');

      // Threshold tick line
      const tickX = barStartX + (Math.min(100, b.alertThreshold) / 100) * barMaxW;
      doc.setDrawColor(156, 163, 175);
      doc.setLineWidth(0.3);
      doc.line(tickX, by - 0.3, tickX, by + 5.8);

      // Bar
      const fillColor =
        b.status === 'exceeded'
          ? PALETTE.crimson
          : b.status === 'near_limit'
          ? PALETTE.amber
          : PALETTE.forest;
      const clampedPct = Math.min(100, b.utilizationPct);
      if (clampedPct > 0) {
        doc.setFillColor(...fillColor);
        doc.roundedRect(barStartX, by + 0.5, Math.max(2, (clampedPct / 100) * barMaxW), 4.5, 1, 1, 'F');
      }

      setFont('bold', 7.2, fillColor);
      doc.text(
        `${formatCurrencyCompact(b.spent, sym)} / ${formatCurrencyCompact(b.limit, sym)} (${b.utilizationPct}%)`,
        barStartX + barMaxW + 3.5,
        by + 3.8
      );
      by += 9.5;
    });

    const exceededCount = report.budgetPerformance.filter((b) => b.status === 'exceeded').length;
    const nearCount = report.budgetPerformance.filter((b) => b.status === 'near_limit').length;
    const summaryText =
      exceededCount > 0
        ? `${exceededCount} budget ceiling(s) exceeded and ${nearCount} approaching alert threshold. Vertical tick marks indicate configured alert thresholds.`
        : `All ${report.budgetPerformance.length} tracked budget limit(s) remain within configured caps (${nearCount} near alert threshold).`;

    setFont('normal', 7.4, PALETTE.muted);
    doc.text(doc.splitTextToSize(summaryText, contentWidth - 8).slice(0, 2), margin + 4, by + 2.5);

    cursorY += boxH + 5;
  };
  drawBudgetPerformanceChart();

  // --- CHART 5: SAVINGS PROGRESS ---
  const drawSavingsProgressChart = () => {
    const progressRows: { label: string; current: number; target: number; pct: number; meta: string }[] = [];

    if (
      report.summary.savingsSummary.emergencyCurrent !== null &&
      report.summary.savingsSummary.emergencyTarget !== null
    ) {
      progressRows.push({
        label: 'Emergency Reserve Fund',
        current: report.summary.savingsSummary.emergencyCurrent,
        target: report.summary.savingsSummary.emergencyTarget,
        pct: report.summary.savingsSummary.emergencyProgressPct || 0,
        meta: report.summary.savingsSummary.emergencyMonthsCoverage
          ? `${report.summary.savingsSummary.emergencyMonthsCoverage} mo target`
          : 'Safety buffer',
      });
    }

    report.savingsGoalsProgress.slice(0, 5).forEach((g) => {
      progressRows.push({
        label: g.title,
        current: g.current,
        target: g.target,
        pct: g.pct,
        meta: g.targetDate ? `Target: ${formatCalendarDate(g.targetDate)}` : g.category,
      });
    });

    const boxH = progressRows.length === 0 ? 30 : 28 + progressRows.length * 10;
    ensureSpace(boxH + 4);

    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(margin, cursorY, contentWidth, boxH, 2.5, 2.5, 'FD');

    setFont('bold', 9.5, PALETTE.charcoal);
    doc.text('5. Savings Goals & Emergency Reserve Progress', margin + 4, cursorY + 6.5);

    if (progressRows.length === 0) {
      setFont('normal', 8, PALETTE.muted);
      doc.text(report.summary.savingsSummary.explanation, margin + 4, cursorY + 16);
      cursorY += boxH + 5;
      return;
    }

    const barStartX = margin + 50;
    const barMaxW = contentWidth - 104;
    let sy = cursorY + 12.5;

    progressRows.forEach((row, idx) => {
      setFont(idx === 0 ? 'bold' : 'normal', 7.4, PALETTE.charcoal);
      doc.text(doc.splitTextToSize(row.label, 44)[0] || row.label, margin + 4, sy + 3.2);
      setFont('normal', 6.4, PALETTE.muted);
      doc.text(row.meta, margin + 4, sy + 6.8);

      doc.setFillColor(243, 244, 246);
      doc.roundedRect(barStartX, sy + 1, barMaxW, 4.5, 1, 1, 'F');

      const fillPct = Math.min(100, Math.max(0, row.pct));
      if (fillPct > 0) {
        doc.setFillColor(...(idx === 0 ? PALETTE.forest : PALETTE.emerald));
        doc.roundedRect(barStartX, sy + 1, Math.max(2, (fillPct / 100) * barMaxW), 4.5, 1, 1, 'F');
      }

      setFont('bold', 7.2, PALETTE.forest);
      doc.text(
        `${formatCurrencyCompact(row.current, sym)} / ${formatCurrencyCompact(row.target, sym)} (${row.pct}%)`,
        barStartX + barMaxW + 3.5,
        sy + 4.2
      );

      sy += 10;
    });

    setFont('normal', 7.4, PALETTE.muted);
    doc.text(
      doc.splitTextToSize(report.summary.savingsSummary.explanation, contentWidth - 8)[0] || '',
      margin + 4,
      sy + 2.5
    );

    cursorY += boxH + 7;
  };
  drawSavingsProgressChart();

  // =========================================================================
  // 03 · DETAILED TRANSACTION LEDGER
  // =========================================================================
  drawSectionHeading(
    '03',
    'Detailed Transaction Records',
    `Chronological ledger of ${report.transactions.length} recorded transaction(s) from ${report.metadata.startDateFormatted} to ${report.metadata.endDateFormatted}. Time reflects recorded Asia/Kolkata (IST) timestamp where stored.`
  );

  if (report.transactions.length === 0) {
    ensureSpace(24);
    doc.setFillColor(...PALETTE.offWhite);
    doc.setDrawColor(...PALETTE.border);
    doc.roundedRect(margin, cursorY, contentWidth, 20, 2, 2, 'FD');
    setFont('bold', 9, PALETTE.charcoal);
    doc.text('No Transactions Recorded in Selected Period', margin + 5, cursorY + 8);
    setFont('normal', 8, PALETTE.muted);
    doc.text(
      `No income or expense entries match dates between ${report.metadata.startDateFormatted} and ${report.metadata.endDateFormatted}. Opening and closing balances remain ${formatCurrencyAmount(report.summary.closingBalance, sym)}.`,
      margin + 5,
      cursorY + 13.5,
      { maxWidth: contentWidth - 10 }
    );
    cursorY += 26;
  } else {
    const tableBody = report.transactions.map((t) => {
      const dateFormatted = formatCalendarDate(extractIstDateKey(t.date));
      const timeFormatted = formatRecordedTransactionTime(t);
      const desc = t.description ? `${t.title}\n${t.description}` : t.title;
      const typeLabel = t.type === 'income' ? 'Income' : 'Expense';
      const payment = t.payment_method || 'Not recorded';
      const amtStr =
        t.type === 'income'
          ? `+${formatCurrencyAmount(Number(t.amount) || 0, sym)}`
          : `-${formatCurrencyAmount(Number(t.amount) || 0, sym)}`;

      return [dateFormatted, timeFormatted, desc, t.category, typeLabel, payment, amtStr];
    });

    // Totals row
    const netStr =
      report.summary.netSavings >= 0
        ? `+${formatCurrencyAmount(report.summary.netSavings, sym)}`
        : formatCurrencyAmount(report.summary.netSavings, sym);

    autoTable(doc, {
      startY: cursorY,
      margin: { top: 20, bottom: 20, left: margin, right: margin },
      head: [['Date', 'Time (IST)', 'Description', 'Category', 'Type', 'Method', `Amount (${sym.trim()})`]],
      body: tableBody,
      foot: [
        [
          'Period Totals',
          `${report.transactions.length} entries`,
          `Inflow: +${formatCurrencyCompact(report.summary.totalIncome, sym)}  |  Outflow: -${formatCurrencyCompact(report.summary.totalExpenses, sym)}`,
          '',
          'Net',
          '',
          netStr,
        ],
      ],
      styles: {
        font: activeFont,
        fontSize: 7.4,
        cellPadding: { top: 2.4, right: 2.2, bottom: 2.4, left: 2.2 },
        textColor: PALETTE.charcoal,
        lineColor: PALETTE.border,
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: PALETTE.forest,
        textColor: PALETTE.white,
        fontStyle: 'bold',
        fontSize: 7.3,
      },
      footStyles: {
        fillColor: PALETTE.sageBg,
        textColor: PALETTE.forestDark,
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      alternateRowStyles: {
        fillColor: PALETTE.offWhite,
      },
      columnStyles: {
        0: { cellWidth: 21 },
        1: { cellWidth: 23, textColor: PALETTE.muted },
        2: { cellWidth: 46 },
        3: { cellWidth: 26 },
        4: { cellWidth: 16 },
        5: { cellWidth: 20 },
        6: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          const rawVal = String(data.cell.raw || '');
          data.cell.styles.textColor = rawVal.startsWith('+')
            ? PALETTE.emeraldDark
            : PALETTE.crimson;
        }
        if (data.section === 'body' && data.column.index === 4) {
          const rawVal = String(data.cell.raw || '');
          data.cell.styles.textColor =
            rawVal === 'Income' ? PALETTE.emeraldDark : PALETTE.slate;
        }
      },
    });

    cursorY = (doc as any).lastAutoTable.finalY + 8;
  }

  // =========================================================================
  // 04 · METRIC DEFINITIONS & METHODOLOGY GUIDE
  // =========================================================================
  drawSectionHeading(
    '04',
    'Metric Definitions & Methodology',
    'Plain-language definitions of the financial metrics and timestamp rules used in this statement.'
  );

  const definitions = [
    [
      'Opening Balance',
      'Liquid balance at the start of the reporting period: your profile starting baseline plus all recorded income minus expenses strictly prior to the report start date.',
    ],
    [
      'Total Income & Expenses',
      'Exact sum of all inflow and outflow transactions whose ledger dates fall within the selected reporting period (inclusive of start and end dates).',
    ],
    [
      'Net Savings & Retention Rate',
      'Total Income minus Total Expenses for the period. Savings Retention Rate expresses Net Savings as a percentage of Total Income (marked N/A if period income is zero).',
    ],
    [
      'Closing Balance',
      'Ending liquid balance at the close of the reporting period (Opening Balance + Total Income - Total Expenses).',
    ],
    [
      'Budget Utilisation',
      'Percentage of configured monthly spending limits consumed by actual expenses in the covered month(s). Marked unavailable when no budget ceiling is stored.',
    ],
    [
      'Savings & Emergency Progress',
      'Cumulative funded ratio across stored Savings Goals and your isolated Emergency Reserve buffer relative to their configured targets.',
    ],
    [
      'Timestamp Policy (Asia/Kolkata)',
      'Report generation timestamps use Asia/Kolkata (IST, UTC+05:30). Transaction rows display the stored transaction time when captured, logged entry time when recorded, or "Not recorded" if only a calendar date exists.',
    ],
  ];

  definitions.forEach(([term, desc]) => {
    const descLines = doc.splitTextToSize(desc, contentWidth - 46);
    const needed = Math.max(7, descLines.length * 3.8 + 2.5);
    ensureSpace(needed);
    setFont('bold', 7.5, PALETTE.forest);
    doc.text(term, margin, cursorY);
    setFont('normal', 7.5, PALETTE.slate);
    doc.text(descLines, margin + 45, cursorY);
    cursorY += needed;
  });

  // =========================================================================
  // STAMP RUNNING HEADERS (PAGES 2+) & MANDATORY FOOTERS (ALL PAGES)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    if (i > 1) {
      doc.setFillColor(...PALETTE.forest);
      doc.rect(0, 0, pageWidth, 2.5, 'F');
      setFont('bold', 7.5, PALETTE.forest);
      doc.text('ARTHVERSE', margin, 11);
      setFont('normal', 7.5, PALETTE.muted);
      doc.text(
        `${report.metadata.reportTitle}  ·  ${report.metadata.startDateFormatted} – ${report.metadata.endDateFormatted}`,
        margin + 22,
        11
      );
      doc.setDrawColor(...PALETTE.border);
      doc.setLineWidth(0.2);
      doc.line(margin, 13.5, margin + contentWidth, 13.5);
    }

    // Footer on every page
    const footerY = pageHeight - 10;
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.2);
    doc.line(margin, footerY - 4.5, margin + contentWidth, footerY - 4.5);

    setFont('normal', 7.5, PALETTE.muted);
    doc.text(
      'Generated by Arthverse — Confidential Personal Financial Report.',
      margin,
      footerY
    );
    setFont('bold', 7.5, PALETTE.slate);
    doc.text(`Page ${i} of ${totalPages}`, margin + contentWidth, footerY, {
      align: 'right',
    });
  }

  return { doc, filename: report.metadata.filename };
}
