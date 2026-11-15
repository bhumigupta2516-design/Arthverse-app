import React, { useState, useEffect } from 'react';
import { Budget, Category } from '../../types/database';
import { X, Check } from 'lucide-react';

interface BudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (b: Omit<Budget, 'id' | 'user_id' | 'created_at'>, id?: string) => Promise<boolean>;
  categories: Category[];
  initialBudget?: Budget | null;
  currencySymbol: string;
  currentMonth: string;
}

export const BudgetModal: React.FC<BudgetModalProps> = ({
  isOpen,
  onClose,
  onSave,
  categories,
  initialBudget,
  currencySymbol,
  currentMonth,
}) => {
  const [category, setCategory] = useState(initialBudget?.category || 'Overall');
  const [amountLimit, setAmountLimit] = useState(initialBudget ? String(initialBudget.amount_limit) : '');
  const [alertThreshold, setAlertThreshold] = useState(initialBudget ? initialBudget.alert_threshold : 80);
  const [month, setMonth] = useState(initialBudget?.month || currentMonth);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory(initialBudget?.category || 'Overall');
      setAmountLimit(initialBudget ? String(initialBudget.amount_limit) : '');
      setAlertThreshold(initialBudget ? initialBudget.alert_threshold : 80);
      setMonth(initialBudget?.month || currentMonth);
      setErrorMsg(null);
    }
  }, [isOpen, initialBudget, currentMonth]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedLimit = parseFloat(amountLimit);
    if (isNaN(parsedLimit) || parsedLimit <= 0) {
      setErrorMsg('Please specify a positive budget limit.');
      return;
    }

    setSaving(true);
    const success = await onSave(
      {
        month,
        category,
        amount_limit: parsedLimit,
        alert_threshold: alertThreshold,
      },
      initialBudget ? initialBudget.id : undefined
    );
    setSaving(false);

    if (success) {
      onClose();
    } else {
      setErrorMsg('Failed to save budget limit to database.');
    }
  };

  const expenseCategories = categories.filter((c) => c.type === 'expense');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-xl p-6 sm:p-7 text-gray-900">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-5">
          <h2 className="text-lg font-bold text-gray-900">
            {initialBudget ? 'Edit Spending Budget' : 'Set Spending Budget'}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Define a limit to receive warning alerts when expenses approach your threshold.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Target Month
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Category Scope
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
            >
              <option value="Overall">Overall Total Monthly Spend</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Budget Limit ({currencySymbol})
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-gray-400">
                {currencySymbol}
              </span>
              <input
                type="number"
                step="100"
                min="100"
                required
                value={amountLimit}
                onChange={(e) => setAmountLimit(e.target.value)}
                placeholder="5000"
                className="w-full pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium mb-1">
              <span className="text-gray-700">Warning Alert Threshold</span>
              <span className="font-bold text-[#164E37]">{alertThreshold}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="5"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(Number(e.target.value))}
              className="w-full accent-[#164E37] cursor-pointer"
            />
            <p className="text-[11px] text-gray-500 mt-1">
              Warn me when spending reaches {alertThreshold}% of this budget.
            </p>
          </div>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white font-semibold text-xs rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : initialBudget ? 'Update Budget' : 'Save Budget'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
