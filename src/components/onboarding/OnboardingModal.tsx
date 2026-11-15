import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { IncomePattern, CurrencyCode, SUPPORTED_CURRENCIES } from '../../types/database';
import { ArrowRight, Check } from 'lucide-react';

interface OnboardingModalProps {
  isOpen: boolean;
  onComplete: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onComplete }) => {
  const { profile, updateProfile } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);

  // Form states
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'INR');
  const [incomePattern, setIncomePattern] = useState<IncomePattern>(profile?.income_pattern || 'irregular');
  const [startingBalance, setStartingBalance] = useState<string>(String(profile?.starting_balance || '10000'));
  const [expectedNextIncomeDate, setExpectedNextIncomeDate] = useState<string>(
    profile?.expected_next_income_date || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
  );
  const [expectedNextIncomeAmount, setExpectedNextIncomeAmount] = useState<string>(
    String(profile?.expected_next_income_amount || '8000')
  );
  const [preferredMonthlyBudget, setPreferredMonthlyBudget] = useState<string>(
    String(profile?.preferred_monthly_budget || '12000')
  );
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleFinish = async (skip = false) => {
    setSaving(true);
    try {
      if (skip) {
        await updateProfile({
          onboarding_completed: true,
        });
      } else {
        await updateProfile({
          display_name: displayName.trim() || 'User',
          currency,
          income_pattern: incomePattern,
          starting_balance: Math.max(0, parseFloat(startingBalance) || 0),
          expected_next_income_date: expectedNextIncomeDate || null,
          expected_next_income_amount: Math.max(0, parseFloat(expectedNextIncomeAmount) || 0),
          preferred_monthly_budget: Math.max(0, parseFloat(preferredMonthlyBudget) || 0),
          onboarding_completed: true,
        });
      }
      onComplete();
    } catch (err) {
      console.error('Failed to complete onboarding calibration:', err);
    } finally {
      setSaving(false);
    }
  };

  const currSymbol = SUPPORTED_CURRENCIES[currency]?.symbol || '₹';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden text-gray-900 p-6 sm:p-8">
        {/* Step Progress Header */}
        <div className="flex items-center justify-between pb-3 mb-5 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-md bg-[#164E37] text-white flex items-center justify-center font-bold text-xs">
              AV
            </span>
            <span className="text-xs font-bold text-gray-700">
              Welcome Setup
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className={step === 1 ? 'text-[#164E37]' : 'text-gray-400'}>1. Identity</span>
            <span className="text-gray-300">/</span>
            <span className={step === 2 ? 'text-[#164E37]' : 'text-gray-400'}>2. Cash Baseline</span>
          </div>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-gray-900">
                Let's personalize ARTHVERSE
              </h2>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                Money Runway calculates differently based on whether your income is a fixed salary or irregular allowance.
              </p>
            </div>

            {/* Display Name */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Your Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Maya Sharma"
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>

            {/* Currency */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Primary Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
              >
                {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Income Pattern */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Income Flow Dynamic
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'irregular' as IncomePattern,
                    title: 'Irregular Allowance',
                    desc: 'Students receiving allowance on varying dates',
                  },
                  {
                    id: 'multiple' as IncomePattern,
                    title: 'Freelance & Gigs',
                    desc: 'Variable payments from clients or campus jobs',
                  },
                  {
                    id: 'fixed' as IncomePattern,
                    title: 'Fixed Monthly',
                    desc: 'Predictable salary or monthly stipend',
                  },
                ].map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => setIncomePattern(pat.id)}
                    className={`p-3 text-left rounded-xl border transition-all cursor-pointer ${
                      incomePattern === pat.id
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950 ring-1 ring-emerald-300'
                        : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <div className="text-xs font-bold text-gray-900">{pat.title}</div>
                    <div className="text-[11px] text-gray-500 mt-1 leading-snug">{pat.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleFinish(true)}
                className="text-xs text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
              >
                Skip for now
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-gray-900">
                Initial Cash Baseline
              </h2>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                Establish the liquid cash you currently hold so your Money Runway calculates immediately.
              </p>
            </div>

            {/* Starting Balance */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Current Available Liquid Cash ({currSymbol})
              </label>
              <p className="text-[11px] text-gray-500 mb-1.5">
                Bank balance + UPI wallet + physical cash in hand right now.
              </p>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-mono text-sm">
                  {currSymbol}
                </span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={startingBalance}
                  onChange={(e) => setStartingBalance(e.target.value)}
                  placeholder="10000"
                  className="w-full pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>
            </div>

            {/* Next Income Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Expected Next Inflow Date
                </label>
                <input
                  type="date"
                  value={expectedNextIncomeDate}
                  onChange={(e) => setExpectedNextIncomeDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Expected Amount ({currSymbol})
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={expectedNextIncomeAmount}
                  onChange={(e) => setExpectedNextIncomeAmount(e.target.value)}
                  placeholder="8000"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>
            </div>

            {/* Target Monthly Budget */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Monthly Spending Ceiling ({currSymbol})
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={preferredMonthlyBudget}
                onChange={(e) => setPreferredMonthlyBudget(e.target.value)}
                placeholder="12000"
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>

            <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish(false)}
                className="px-5 py-2.5 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Calibrating...' : 'Launch ARTHVERSE'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
