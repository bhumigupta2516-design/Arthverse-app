import React, { useState, useMemo } from 'react';
import { Budget, Category, Transaction } from '../../types/database';
import { Target, Plus, ChevronLeft, ChevronRight, Edit2, Trash2, AlertCircle } from 'lucide-react';
import { BudgetModal } from './BudgetModal';

interface BudgetViewProps {
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  currencySymbol: string;
  onSaveBudget: (b: Omit<Budget, 'id' | 'user_id' | 'created_at'>, id?: string) => Promise<boolean>;
  onDeleteBudget: (id: string, month: string) => Promise<boolean>;
}

export const BudgetView: React.FC<BudgetViewProps> = ({
  budgets,
  categories,
  transactions,
  currencySymbol,
  onSaveBudget,
  onDeleteBudget,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().substring(0, 7));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  // Month navigation helpers
  const handlePrevMonth = () => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const d = new Date(year, month - 2, 1);
    setSelectedMonth(d.toISOString().substring(0, 7));
  };

  const handleNextMonth = () => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const d = new Date(year, month, 1);
    setSelectedMonth(d.toISOString().substring(0, 7));
  };

  // Compute spend per category for the selected month
  const categorySpending = useMemo(() => {
    const map: Record<string, number> = {};
    let overallExpense = 0;

    for (const t of transactions) {
      if (t.type === 'expense' && t.date.startsWith(selectedMonth)) {
        const val = Number(t.amount) || 0;
        overallExpense += val;
        map[t.category] = (map[t.category] || 0) + val;
      }
    }

    return { perCategory: map, overall: overallExpense };
  }, [transactions, selectedMonth]);

  // Current month's budgets
  const activeBudgets = budgets.filter((b) => b.month === selectedMonth);
  const overallBudget = activeBudgets.find((b) => b.category === 'Overall');
  const categoryBudgets = activeBudgets.filter((b) => b.category !== 'Overall');

  const formattedMonthName = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const d = new Date(year, month - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [selectedMonth]);

  return (
    <div className="space-y-6">
      {/* Header and Month Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Budgets & Spending Limits
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Establish discretionary ceilings to protect your Money Runway from unexpected burn.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Month Selector */}
          <div className="flex items-center bg-white border border-gray-200 rounded-lg p-1 text-xs shadow-2xs">
            <button
              onClick={handlePrevMonth}
              className="p-1 text-gray-500 hover:text-gray-900 rounded transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 font-semibold text-gray-800 whitespace-nowrap">
              {formattedMonthName}
            </span>
            <button
              onClick={handleNextMonth}
              className="p-1 text-gray-500 hover:text-gray-900 rounded transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => {
              setEditingBudget(null);
              setIsModalOpen(true);
            }}
            className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Budget</span>
          </button>
        </div>
      </div>

      {/* Overall Budget Hero Card */}
      {overallBudget ? (
        <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-gray-500">Total Monthly Spending Limit</div>
              <h2 className="text-xl font-bold text-gray-900 mt-0.5">
                Overall Budget — {formattedMonthName}
              </h2>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setEditingBudget(overallBudget);
                  setIsModalOpen(true);
                }}
                className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
                title="Edit Budget"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDeleteBudget(overallBudget.id, overallBudget.month)}
                className="p-1.5 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                title="Delete Budget"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Progress Bar & Numerical Breakdown */}
          {(() => {
            const spent = categorySpending.overall;
            const limit = Number(overallBudget.amount_limit);
            const pct = Math.min(100, Math.round((spent / limit) * 100));
            const remaining = limit - spent;
            const isExceeded = spent > limit;
            const isWarning = pct >= overallBudget.alert_threshold && !isExceeded;

            return (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between text-xs">
                  <div>
                    <span className="text-gray-500">Current Spend: </span>
                    <span className="font-extrabold font-mono text-gray-900 text-lg tabular-nums">
                      {currencySymbol}{spent.toLocaleString()}
                    </span>
                    <span className="text-gray-400 font-mono"> / {currencySymbol}{limit.toLocaleString()}</span>
                  </div>
                  <div className={`font-semibold ${isExceeded ? 'text-rose-600' : isWarning ? 'text-amber-600' : 'text-emerald-700'}`}>
                    {isExceeded ? (
                      `Exceeded by ${currencySymbol}${Math.abs(remaining).toLocaleString()}`
                    ) : (
                      `${currencySymbol}${remaining.toLocaleString()} remaining (${100 - pct}%)`
                    )}
                  </div>
                </div>

                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      isExceeded
                        ? 'bg-rose-500'
                        : isWarning
                        ? 'bg-amber-500'
                        : 'bg-[#164E37]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="p-6 bg-white border border-gray-200/90 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div>
            <h3 className="text-base font-bold text-gray-900">No Overall Budget Set for {formattedMonthName}</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Setting a monthly ceiling helps ARTHVERSE alert you before cash deficits emerge.
            </p>
          </div>
          <button
            onClick={() => {
              setEditingBudget(null);
              setIsModalOpen(true);
            }}
            className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
          >
            Set Overall Limit
          </button>
        </div>
      )}

      {/* Category Budgets Grid */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-gray-900">Category Budgets</h2>
        {categoryBudgets.length === 0 ? (
          <div className="py-12 bg-white border border-gray-200/90 rounded-xl text-center space-y-2 shadow-xs">
            <Target className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-xs text-gray-500">
              No category-specific limits configured for {formattedMonthName}.
            </p>
            <button
              onClick={() => {
                setEditingBudget(null);
                setIsModalOpen(true);
              }}
              className="text-xs font-semibold text-[#164E37] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Category Budget (e.g. Food, Transport)</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {categoryBudgets.map((b) => {
              const spent = categorySpending.perCategory[b.category] || 0;
              const limit = Number(b.amount_limit);
              const pct = Math.min(100, Math.round((spent / limit) * 100));
              const remaining = limit - spent;
              const isExceeded = spent > limit;
              const isWarning = pct >= b.alert_threshold && !isExceeded;

              return (
                <div
                  key={b.id}
                  className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-gray-900">{b.category}</h3>
                      <span className="text-[11px] text-gray-500">
                        Alert at {b.alert_threshold}% threshold
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingBudget(b);
                          setIsModalOpen(true);
                        }}
                        className="p-1 text-gray-400 hover:text-gray-800 rounded transition-colors cursor-pointer"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteBudget(b.id, b.month)}
                        className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between text-xs font-mono">
                      <span className="font-bold text-gray-900">
                        {currencySymbol}{spent.toLocaleString()}
                      </span>
                      <span className="text-gray-400">
                        / {currencySymbol}{limit.toLocaleString()}
                      </span>
                    </div>

                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 rounded-full ${
                          isExceeded
                            ? 'bg-rose-500'
                            : isWarning
                            ? 'bg-amber-500'
                            : 'bg-[#164E37]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span className="text-gray-500">{pct}% utilized</span>
                      <span
                        className={
                          isExceeded
                            ? 'text-rose-600 font-semibold'
                            : isWarning
                            ? 'text-amber-600 font-semibold'
                            : 'text-gray-600'
                        }
                      >
                        {isExceeded
                          ? `Over by ${currencySymbol}${Math.abs(remaining).toLocaleString()}`
                          : `${currencySymbol}${remaining.toLocaleString()} left`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Budget Modal */}
      <BudgetModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingBudget(null);
        }}
        onSave={onSaveBudget}
        categories={categories}
        initialBudget={editingBudget}
        currencySymbol={currencySymbol}
        currentMonth={selectedMonth}
      />
    </div>
  );
};
