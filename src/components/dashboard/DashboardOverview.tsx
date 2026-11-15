import React, { useState, useMemo } from 'react';
import {
  Profile,
  Transaction,
  Budget,
  SavingsGoal,
  EmergencyFund,
  Bill,
  RunwayAnalysis,
} from '../../types/database';
import {
  TrendingUp,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ArrowRight,
  ShieldCheck,
  Target,
  Clock,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  PiggyBank,
  Wallet,
} from 'lucide-react';
import { WorkspaceView } from '../layout/Sidebar';

interface DashboardOverviewProps {
  profile: Profile;
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  emergencyFund: EmergencyFund | null;
  bills: Bill[];
  runway: RunwayAnalysis;
  currencySymbol: string;
  onNavigate: (view: WorkspaceView) => void;
  onQuickAddTransaction: () => void;
  onMarkBillPaid: (bill: Bill, recordAsExpense: boolean) => Promise<boolean>;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  profile,
  transactions,
  budgets,
  savingsGoals,
  emergencyFund,
  bills,
  runway,
  currencySymbol,
  onNavigate,
  onQuickAddTransaction,
  onMarkBillPaid,
}) => {
  const [dateFilter, setDateFilter] = useState<'all' | 'month' | 'week'>('month');

  // Filtered transactions for KPIs
  const filteredTransactions = useMemo(() => {
    if (dateFilter === 'all') return transactions;
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    if (dateFilter === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return transactions.filter((t) => new Date(t.date) >= weekAgo);
    } else {
      const monthPrefix = now.toISOString().substring(0, 7);
      return transactions.filter((t) => t.date.startsWith(monthPrefix));
    }
  }, [transactions, dateFilter]);

  // Income / Expense totals
  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filteredTransactions) {
      const v = Number(t.amount) || 0;
      if (t.type === 'income') income += v;
      else expense += v;
    }
    return { income, expense, net: income - expense };
  }, [filteredTransactions]);

  // Overall budget for current month
  const currentMonthStr = new Date().toISOString().substring(0, 7);
  const overallBudget = budgets.find((b) => b.month === currentMonthStr && b.category === 'Overall');
  const monthlyExpenses = transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonthStr))
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  // Urgent upcoming bills within next 10 days
  const upcomingBills = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const inTenDays = new Date(today);
    inTenDays.setDate(inTenDays.getDate() + 10);

    return bills
      .filter((b) => {
        if (b.status === 'paid') return false;
        const d = new Date(b.due_date);
        return d <= inTenDays;
      })
      .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
  }, [bills]);

  // Recent 6 transactions
  const recentTransactions = useMemo(() => {
    return [...transactions]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);
  }, [transactions]);

  // Status badge styling helper
  const getStatusBadge = (status: RunwayAnalysis['survivalStatus']) => {
    switch (status) {
      case 'comfortable':
        return {
          bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          dot: 'bg-emerald-600',
          label: 'Comfortable Runway',
        };
      case 'stable':
        return {
          bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          dot: 'bg-emerald-600',
          label: 'Stable Horizon',
        };
      case 'caution':
        return {
          bg: 'bg-amber-50 text-amber-800 border-amber-200',
          dot: 'bg-amber-600',
          label: 'Attention Required',
        };
      case 'insufficient_data':
        return {
          bg: 'bg-gray-50 text-gray-700 border-gray-200',
          dot: 'bg-gray-400',
          label: 'Insufficient Data',
        };
      case 'critical':
      default:
        return {
          bg: 'bg-rose-50 text-rose-800 border-rose-200',
          dot: 'bg-rose-600',
          label: 'Critical Runway Alert',
        };
    }
  };

  const statusBadge = getStatusBadge(runway.survivalStatus);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Welcome back, {profile.display_name || 'Friend'}
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Financial summary for {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Period Filter Tabs */}
          <div className="flex p-1 bg-white border border-gray-200 rounded-lg text-xs font-medium shadow-2xs">
            {(['month', 'week', 'all'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setDateFilter(f)}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  dateFilter === f
                    ? 'bg-[#164E37] text-white font-semibold shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {f === 'month' ? 'This Month' : f === 'week' ? 'Past 7 Days' : 'All Time'}
              </button>
            ))}
          </div>

          <button
            onClick={onQuickAddTransaction}
            className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* Featured Primary Row: Balance & Money Runway (Hero Hierarchy) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Card: Available Balance & Cashflow Breakdown (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-gray-200/90 rounded-xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-1">
              <span>Total Available Liquidity</span>
              <span className="font-mono text-[11px] text-gray-400">Cash & Accounts</span>
            </div>
            <div className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight tabular-nums mt-1">
              {currencySymbol}{runway.liquidBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
              Immediate capital available across your bank accounts, wallets, and cash reserves.
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-gray-100 grid grid-cols-2 gap-4">
            <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-lg">
              <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-medium">
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                <span>Inflow ({dateFilter === 'month' ? 'Month' : dateFilter === 'week' ? '7D' : 'Total'})</span>
              </div>
              <div className="text-base font-bold text-emerald-900 tabular-nums mt-1">
                +{currencySymbol}{totals.income.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
              <div className="flex items-center gap-1.5 text-xs text-gray-700 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5 text-gray-500" />
                <span>Outflow ({dateFilter === 'month' ? 'Month' : dateFilter === 'week' ? '7D' : 'Total'})</span>
              </div>
              <div className="text-base font-bold text-gray-900 tabular-nums mt-1">
                -{currencySymbol}{totals.expense.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Card: Money Runway Visualization & Forecast (7 cols) */}
        <div
          onClick={() => onNavigate('runway')}
          className="lg:col-span-7 bg-white border border-gray-200/90 hover:border-[#164E37]/50 rounded-xl p-6 shadow-xs flex flex-col justify-between cursor-pointer transition-all group"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#EBF4EE] text-[#164E37] flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Money Runway Forecast</h3>
                  <span className="text-[11px] text-gray-500">Forward-looking cash depletion model</span>
                </div>
              </div>

              {/* Status Badge */}
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border ${statusBadge.bg}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                <span>{statusBadge.label}</span>
              </span>
            </div>

            {/* Main Runway Figure */}
            <div className="mt-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <span className="text-xs text-gray-500 font-medium">Estimated Financial Runway</span>
                <div className="text-3xl sm:text-4xl font-extrabold text-[#164E37] tracking-tight tabular-nums mt-0.5">
                  {runway.rawRunwayDays !== null ? `${runway.rawRunwayDays} Days` : 'Indefinite'}
                </div>
              </div>

              <div className="sm:text-right">
                <span className="text-xs text-gray-500 font-medium">Safe Daily Spending Limit</span>
                <div className="text-xl sm:text-2xl font-bold text-gray-900 tabular-nums mt-0.5">
                  {currencySymbol}{runway.safeDailySpend.toLocaleString()}<span className="text-xs text-gray-500 font-normal"> / day</span>
                </div>
              </div>
            </div>

            {/* Runway Progress / Horizon Gauge */}
            <div className="mt-4 pt-3 border-t border-gray-100">
              <div className="flex items-center justify-between text-xs text-gray-600 mb-1.5">
                <span>Weighted Burn Rate: <strong>{currencySymbol}{runway.averageDailyBurn}/day</strong></span>
                <span>
                  {runway.expectedNextIncomeDate
                    ? `Next Expected Income: ${runway.expectedNextIncomeDate}`
                    : 'No future income scheduled'}
                </span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    runway.survivalStatus === 'critical'
                      ? 'bg-rose-500'
                      : runway.survivalStatus === 'caution'
                      ? 'bg-amber-500'
                      : 'bg-[#164E37]'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(10, ((runway.rawRunwayDays || 60) / 60) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-[#164E37] group-hover:translate-x-0.5 transition-transform">
            <span>Explore Interactive Simulation & Scenario Dials</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* 3 Secondary Snapshot Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Emergency Fund / Savings */}
        <div
          onClick={() => onNavigate('savings')}
          className="bg-white border border-gray-200/90 hover:border-gray-300 rounded-xl p-5 shadow-xs transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-1">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Emergency Fund</span>
            </span>
            <span className="text-[11px] font-mono text-gray-400">
              {Math.min(100, Math.round(((emergencyFund?.current_amount || 0) / (emergencyFund?.target_amount || 25000)) * 100))}% Funded
            </span>
          </div>
          <div className="text-2xl font-bold text-gray-900 tabular-nums mt-1">
            {currencySymbol}{Number(emergencyFund?.current_amount || 0).toLocaleString()}
          </div>
          <div className="mt-2 text-xs text-gray-500">
            Target: {currencySymbol}{Number(emergencyFund?.target_amount || 25000).toLocaleString()} ({emergencyFund?.months_coverage || 3} mo. buffer)
          </div>
        </div>

        {/* Monthly Budget Progress */}
        <div
          onClick={() => onNavigate('budgets')}
          className="bg-white border border-gray-200/90 hover:border-gray-300 rounded-xl p-5 shadow-xs transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-1">
            <span className="flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#164E37]" />
              <span>Monthly Spending Ceiling</span>
            </span>
            <span className="text-[11px] font-semibold text-gray-500">
              {overallBudget
                ? `${Math.min(100, Math.round((monthlyExpenses / Number(overallBudget.amount_limit)) * 100))}% Used`
                : 'Not Set'}
            </span>
          </div>
          <div className="text-2xl font-bold text-gray-900 tabular-nums mt-1">
            {currencySymbol}{monthlyExpenses.toLocaleString()}{' '}
            <span className="text-sm font-normal text-gray-400">
              / {overallBudget ? `${currencySymbol}${Number(overallBudget.amount_limit).toLocaleString()}` : '—'}
            </span>
          </div>
          <div className="mt-2 text-xs text-gray-500">
            {overallBudget
              ? Number(overallBudget.amount_limit) - monthlyExpenses >= 0
                ? `${currencySymbol}${(Number(overallBudget.amount_limit) - monthlyExpenses).toLocaleString()} remaining this month`
                : `Budget exceeded by ${currencySymbol}${(monthlyExpenses - Number(overallBudget.amount_limit)).toLocaleString()}`
              : 'Click to configure a monthly ceiling'}
          </div>
        </div>

        {/* Upcoming Obligations Count */}
        <div
          onClick={() => onNavigate('bills')}
          className="bg-white border border-gray-200/90 hover:border-gray-300 rounded-xl p-5 shadow-xs transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-1">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>Upcoming Bills</span>
            </span>
            <span className="text-[11px] font-mono text-gray-400">Next 10 Days</span>
          </div>
          <div className="text-2xl font-bold text-gray-900 tabular-nums mt-1">
            {upcomingBills.length} Due
          </div>
          <div className="mt-2 text-xs text-gray-500">
            Totaling {currencySymbol}
            {upcomingBills
              .reduce((sum, b) => sum + (Number(b.amount) || 0), 0)
              .toLocaleString()}{' '}
            in upcoming commitments
          </div>
        </div>
      </div>

      {/* AI Financial Recommendation Banner */}
      <div className="p-4 bg-emerald-50/60 border border-emerald-200/70 rounded-xl flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#164E37] text-white flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="flex-1 text-xs leading-relaxed text-gray-700">
          <span className="font-semibold text-gray-900 block mb-0.5">Financial Intelligence Tip</span>
          {runway.survivalStatus === 'critical' ? (
            <span>
              Your runway is critically constrained. Consider pausing all non-essential discretionary expenses until your next scheduled inflow to protect your baseline obligations.
            </span>
          ) : runway.survivalStatus === 'caution' ? (
            <span>
              Your daily spend is running close to your safe threshold. Capping daily expenses at <strong>{currencySymbol}{runway.safeDailySpend}</strong> guarantees your cash will sustain you until your next payment.
            </span>
          ) : (
            <span>
              Your financial runway is healthy and well-calibrated. Maintaining your current spending pace allows you to allocate <strong>{currencySymbol}1,500–{currencySymbol}3,000</strong> toward your emergency reserves this cycle.
            </span>
          )}
        </div>
        <button
          onClick={() => onNavigate('ai')}
          className="text-xs font-semibold text-[#164E37] hover:underline shrink-0"
        >
          View Full Analysis
        </button>
      </div>

      {/* Two Column Split: Recent Transactions (7 cols) & Upcoming Obligations (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Transactions List (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Recent Transactions</h2>
              <p className="text-xs text-gray-500">Latest activity across your ledger</p>
            </div>
            <button
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-[#164E37] hover:underline"
            >
              View All ({transactions.length})
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-xs text-gray-500">
              <Receipt className="w-8 h-8 text-gray-300 mx-auto" />
              <p>No transactions recorded yet.</p>
              <button
                onClick={onQuickAddTransaction}
                className="text-[#164E37] font-semibold hover:underline"
              >
                + Add your first transaction
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 mt-2">
              {recentTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-4 hover:bg-gray-50/60 px-2 rounded-lg transition-colors">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                          isIncome
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-gray-600" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-gray-900">{tx.title}</div>
                        <div className="text-[11px] text-gray-500">
                          {tx.date} · {tx.category} · {tx.payment_method}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`text-xs font-bold font-mono tabular-nums ${
                        isIncome ? 'text-emerald-700' : 'text-gray-900'
                      }`}
                    >
                      {isIncome ? '+' : '-'}{currencySymbol}
                      {Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Upcoming Bills & Obligations (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Upcoming Bills</h2>
              <p className="text-xs text-gray-500">Obligations due in the next 10 days</p>
            </div>
            <button
              onClick={() => onNavigate('bills')}
              className="text-xs font-semibold text-[#164E37] hover:underline"
            >
              Manage Bills
            </button>
          </div>

          {upcomingBills.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-500 space-y-1">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
              <p className="font-medium text-gray-700">All caught up!</p>
              <p className="text-[11px]">No pending bills due in the next 10 days.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingBills.map((bill) => (
                <div
                  key={bill.id}
                  className="p-3 bg-gray-50 border border-gray-200/80 rounded-lg flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-gray-900">{bill.title}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5">
                      Due: {bill.due_date} · {bill.category}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-bold font-mono text-gray-900 tabular-nums">
                      {currencySymbol}{Number(bill.amount).toLocaleString()}
                    </span>
                    <button
                      onClick={() => onMarkBillPaid(bill, true)}
                      className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-100/80 hover:bg-emerald-200/80 rounded-md transition-colors cursor-pointer"
                    >
                      Mark Paid
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
