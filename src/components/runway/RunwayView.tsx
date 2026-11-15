import React, { useState, useMemo } from 'react';
import { RunwayAnalysis, Profile, Transaction, Bill } from '../../types/database';
import {
  TrendingUp,
  AlertTriangle,
  Calendar,
  Sliders,
  ShieldCheck,
  ArrowRight,
  Clock,
  Compass,
  CheckCircle2,
  RefreshCw,
  Info,
} from 'lucide-react';

interface RunwayViewProps {
  runway: RunwayAnalysis;
  profile: Profile;
  transactions: Transaction[];
  bills: Bill[];
  currencySymbol: string;
  onUpdateExpectedIncome: (date: string, amount: number) => void;
}

export const RunwayView: React.FC<RunwayViewProps> = ({
  runway,
  profile,
  transactions,
  bills,
  currencySymbol,
  onUpdateExpectedIncome,
}) => {
  // What-If Simulation Controls
  const [burnRateAdjustment, setBurnRateAdjustment] = useState<number>(0);
  const [incomeDelayDays, setIncomeDelayDays] = useState<number>(0);
  const [oneTimeExpenseShock, setOneTimeExpenseShock] = useState<number>(0);

  // Quick edit expected income state
  const [isEditingIncome, setIsEditingIncome] = useState(false);
  const [editIncomeDate, setEditIncomeDate] = useState(profile.expected_next_income_date || '');
  const [editIncomeAmount, setEditIncomeAmount] = useState(String(profile.expected_next_income_amount || 0));

  // Recalculate simulation based on what-if parameters
  const simulatedResults = useMemo(() => {
    const adjustedBurn = Math.max(50, Math.round(runway.averageDailyBurn * (1 + burnRateAdjustment / 100)));
    const adjustedBalance = Math.max(0, runway.liquidBalance - oneTimeExpenseShock);
    const simRawDays = adjustedBurn > 0 ? Math.floor(adjustedBalance / adjustedBurn) : 999;

    let simNextIncomeDays = runway.nextIncomeDays;
    if (simNextIncomeDays !== null) {
      simNextIncomeDays += incomeDelayDays;
    }

    let simSafeDaily = 0;
    if (simNextIncomeDays !== null && simNextIncomeDays > 0) {
      const remainingAfterObligations = Math.max(0, adjustedBalance - runway.upcomingObligations30d);
      simSafeDaily = Math.round(remainingAfterObligations / simNextIncomeDays);
    } else {
      simSafeDaily = Math.round(Math.max(0, adjustedBalance - runway.upcomingObligations30d) / 30);
    }

    // Generate simulated 60-day curve
    const points: { day: number; balance: number }[] = [];
    let curBal = adjustedBalance;

    for (let d = 0; d <= 60; d++) {
      if (d > 0) {
        curBal -= adjustedBurn;
      }
      points.push({ day: d, balance: Math.round(curBal) });
    }

    return {
      adjustedBurn,
      adjustedBalance,
      simRawDays,
      simSafeDaily,
      simNextIncomeDays,
      points,
    };
  }, [runway, burnRateAdjustment, incomeDelayDays, oneTimeExpenseShock]);

  // SVG Chart Dimensions
  const chartWidth = 740;
  const chartHeight = 240;
  const padding = { top: 25, right: 35, bottom: 35, left: 60 };

  const minVal = Math.min(
    0,
    ...runway.projectionPoints.map((p) => p.projectedBalance),
    ...simulatedResults.points.map((p) => p.balance)
  );
  const maxVal = Math.max(
    1000,
    runway.liquidBalance * 1.12,
    ...runway.projectionPoints.map((p) => p.projectedBalance)
  );

  const scaleX = (day: number) => padding.left + (day / 60) * (chartWidth - padding.left - padding.right);
  const scaleY = (val: number) => {
    const range = maxVal - minVal || 1;
    return chartHeight - padding.bottom - ((val - minVal) / range) * (chartHeight - padding.top - padding.bottom);
  };

  const zeroY = scaleY(0);

  // SVG Path for baseline runway
  const baselinePath = runway.projectionPoints.reduce((acc, curr, idx) => {
    const x = scaleX(curr.dayOffset);
    const y = scaleY(curr.projectedBalance);
    return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
  }, '');

  // SVG Path for simulated runway
  const simulatedPath = simulatedResults.points.reduce((acc, curr, idx) => {
    const x = scaleX(curr.day);
    const y = scaleY(curr.balance);
    return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
  }, '');

  const handleSaveIncome = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateExpectedIncome(editIncomeDate, Math.max(0, parseFloat(editIncomeAmount) || 0));
    setIsEditingIncome(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Money Runway & Cash Horizon
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Deterministic forecasting measuring how long your capital sustains living obligations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 shadow-2xs">
            <span className="text-gray-400">Confidence:</span>
            <span className="font-bold text-[#164E37] uppercase">{runway.confidenceScore}</span>
          </div>

          <button
            onClick={() => setIsEditingIncome(true)}
            className="px-3.5 py-1.5 bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            Update Expected Inflow
          </button>
        </div>
      </div>

      {/* 4 Core Runway Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Estimated Runway */}
        <div className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <div className="text-xs font-medium text-gray-500">Unassisted Runway</div>
          <div className="text-3xl font-extrabold text-[#164E37] tracking-tight tabular-nums mt-1">
            {runway.rawRunwayDays !== null ? (
              <>
                {runway.rawRunwayDays} <span className="text-sm font-semibold text-gray-500">Days</span>
              </>
            ) : (
              'Indefinite'
            )}
          </div>
          <div className="text-[11px] text-gray-500 pt-1">
            {runway.unassistedRunwayDate ? `Zero cash date: ~${runway.unassistedRunwayDate}` : 'Zero active outflow'}
          </div>
        </div>

        {/* Safe Daily Spend */}
        <div className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <div className="text-xs font-medium text-gray-500">Safe Daily Spending Ceiling</div>
          <div className="text-3xl font-extrabold text-gray-900 tracking-tight tabular-nums mt-1">
            {currencySymbol}{runway.safeDailySpend.toLocaleString()}
          </div>
          <div className="text-[11px] text-gray-500 pt-1">
            Daily limit to prevent cash deficits
          </div>
        </div>

        {/* Daily Burn Rate */}
        <div className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <div className="text-xs font-medium text-gray-500">Weighted Daily Burn</div>
          <div className="text-3xl font-extrabold text-gray-900 tracking-tight tabular-nums mt-1">
            {currencySymbol}{runway.averageDailyBurn.toLocaleString()}
          </div>
          <div className="text-[11px] text-gray-500 pt-1">
            Based on recent expenditure patterns
          </div>
        </div>

        {/* Committed Obligations */}
        <div className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-1">
          <div className="text-xs font-medium text-gray-500">Ring-Fenced 30D Debts</div>
          <div className="text-3xl font-extrabold text-amber-700 tracking-tight tabular-nums mt-1">
            {currencySymbol}{runway.upcomingObligations30d.toLocaleString()}
          </div>
          <div className="text-[11px] text-gray-500 pt-1">
            Protected capital reserved for upcoming bills
          </div>
        </div>
      </div>

      {/* 60-Day Forward Trajectory Contour Chart */}
      <div className="bg-white border border-gray-200/90 rounded-xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900">60-Day Projected Cash Balance</h2>
            <p className="text-xs text-gray-500">Temporal visualization of liquid cash depletion</p>
          </div>
          <div className="flex items-center gap-5 text-xs">
            <span className="flex items-center gap-2 text-gray-700 font-medium">
              <span className="w-3 h-0.5 bg-[#164E37]" /> Current Baseline
            </span>
            {(burnRateAdjustment !== 0 || incomeDelayDays !== 0 || oneTimeExpenseShock !== 0) && (
              <span className="flex items-center gap-2 text-amber-600 font-medium">
                <span className="w-3 h-0.5 bg-amber-600 border-dashed" /> Simulated Scenario
              </span>
            )}
          </div>
        </div>

        {/* SVG Contour */}
        <div className="w-full overflow-x-auto py-2">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-64 text-[10px] font-mono"
          >
            {/* Zero Axis Warning Line */}
            <line
              x1={padding.left}
              y1={zeroY}
              x2={chartWidth - padding.right}
              y2={zeroY}
              stroke="#EF4444"
              strokeDasharray="3,3"
              strokeWidth="1.2"
            />
            <text x={padding.left - 8} y={zeroY + 3} fill="#EF4444" textAnchor="end">
              0
            </text>

            {/* Vertical Day Marker Grid Lines */}
            {[0, 15, 30, 45, 60].map((d) => {
              const x = scaleX(d);
              return (
                <g key={d}>
                  <line
                    x1={x}
                    y1={padding.top}
                    x2={x}
                    y2={chartHeight - padding.bottom}
                    stroke="#F1F5F9"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={chartHeight - padding.bottom + 16}
                    fill="#64748B"
                    textAnchor="middle"
                  >
                    Day {d}
                  </text>
                </g>
              );
            })}

            {/* Baseline Path */}
            <path
              d={baselinePath}
              fill="none"
              stroke="#164E37"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Simulated Stress Path */}
            {(burnRateAdjustment !== 0 || incomeDelayDays !== 0 || oneTimeExpenseShock !== 0) && (
              <path
                d={simulatedPath}
                fill="none"
                stroke="#D97706"
                strokeWidth="2"
                strokeDasharray="4,4"
              />
            )}

            {/* Event Markers on Points */}
            {runway.projectionPoints.map((pt) => {
              if (pt.hasIncomeEvent) {
                return (
                  <circle
                    key={pt.dayOffset}
                    cx={scaleX(pt.dayOffset)}
                    cy={scaleY(pt.projectedBalance)}
                    r="4.5"
                    fill="#10B981"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                );
              }
              if (pt.hasBillEvent) {
                return (
                  <circle
                    key={pt.dayOffset}
                    cx={scaleX(pt.dayOffset)}
                    cy={scaleY(pt.projectedBalance)}
                    r="4"
                    fill="#F59E0B"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                );
              }
              return null;
            })}
          </svg>
        </div>
      </div>

      {/* What-If Stress Testing Interactive Laboratory */}
      <div className="bg-white border border-gray-200/90 rounded-xl p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div>
            <h2 className="text-base font-bold text-gray-900">What-If Stress Testing Laboratory</h2>
            <p className="text-xs text-gray-500">Simulate variable shocks or delays to test financial resilience</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setBurnRateAdjustment(0);
              setIncomeDelayDays(0);
              setOneTimeExpenseShock(0);
            }}
            className="text-xs font-semibold text-gray-600 hover:text-gray-900 hover:underline cursor-pointer"
          >
            Reset Dials
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Dial 1: Burn Rate Adjustment */}
          <div className="p-4 bg-gray-50/70 border border-gray-200/80 rounded-xl space-y-2">
            <div className="flex justify-between text-xs font-medium">
              <span className="text-gray-700">Daily Spend Variation</span>
              <span className="font-bold text-[#164E37]">
                {burnRateAdjustment > 0 ? `+${burnRateAdjustment}%` : `${burnRateAdjustment}%`}
              </span>
            </div>
            <input
              type="range"
              min="-40"
              max="40"
              step="5"
              value={burnRateAdjustment}
              onChange={(e) => setBurnRateAdjustment(Number(e.target.value))}
              className="w-full accent-[#164E37] cursor-pointer"
            />
            <p className="text-[11px] text-gray-500 font-mono">
              Adjusted: {currencySymbol}{simulatedResults.adjustedBurn}/day
            </p>
          </div>

          {/* Dial 2: Inflow Delay */}
          <div className="p-4 bg-gray-50/70 border border-gray-200/80 rounded-xl space-y-2">
            <div className="flex justify-between text-xs font-medium">
              <span className="text-gray-700">Expected Income Delay</span>
              <span className="font-bold text-amber-700">+{incomeDelayDays} Days</span>
            </div>
            <input
              type="range"
              min="0"
              max="30"
              step="1"
              value={incomeDelayDays}
              onChange={(e) => setIncomeDelayDays(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
            <p className="text-[11px] text-gray-500">
              Simulates delayed pocket money or client invoice
            </p>
          </div>

          {/* Dial 3: Sudden Expense Shock */}
          <div className="p-4 bg-gray-50/70 border border-gray-200/80 rounded-xl space-y-2">
            <div className="flex justify-between text-xs font-medium">
              <span className="text-gray-700">One-Time Emergency Shock</span>
              <span className="font-bold text-rose-700">
                {currencySymbol}{oneTimeExpenseShock.toLocaleString()}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="15000"
              step="500"
              value={oneTimeExpenseShock}
              onChange={(e) => setOneTimeExpenseShock(Number(e.target.value))}
              className="w-full accent-rose-600 cursor-pointer"
            />
            <p className="text-[11px] text-gray-500">
              Simulates sudden repairs or medical expense
            </p>
          </div>
        </div>

        {/* Simulation Outcome Strip */}
        <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-gray-800 leading-relaxed">
            <span className="font-bold text-gray-900 block mb-0.5">Simulation Result:</span>
            Under these stress parameters, your runway shifts to{' '}
            <strong className="text-[#164E37] font-bold">{simulatedResults.simRawDays} Days</strong>, and your safe daily spend threshold adjusts to{' '}
            <strong className="text-[#164E37] font-bold">{currencySymbol}{simulatedResults.simSafeDaily}/day</strong>.
          </div>
        </div>
      </div>

      {/* Axioms & Assumptions Accordion */}
      <div className="p-5 bg-white border border-gray-200/90 rounded-xl space-y-2">
        <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
          Calculation Axioms & Methodology
        </h3>
        <ul className="space-y-1.5 text-xs text-gray-600">
          {runway.assumptions.map((assump, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="text-[#164E37] font-bold">·</span>
              <span>{assump}</span>
            </li>
          ))}
          <li className="flex items-start gap-2 text-gray-400 text-[11px] pt-1">
            <span>*</span>
            <span>
              All estimates are calculated deterministically from your recorded financial history and scheduled obligations.
            </span>
          </li>
        </ul>
      </div>

      {/* Edit Inflow Modal Dialog */}
      {isEditingIncome && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs">
          <div className="bg-white border border-gray-200 rounded-xl p-6 max-w-md w-full shadow-xl space-y-4">
            <h3 className="text-base font-bold text-gray-900">Update Expected Income</h3>
            <p className="text-xs text-gray-500">
              Enter the anticipated date and amount of your next pocket money, stipend, or client payout.
            </p>

            <form onSubmit={handleSaveIncome} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Expected Inflow Date
                </label>
                <input
                  type="date"
                  value={editIncomeDate}
                  onChange={(e) => setEditIncomeDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Expected Inflow Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={editIncomeAmount}
                  onChange={(e) => setEditIncomeAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingIncome(false)}
                  className="px-3 py-1.5 text-xs text-gray-600 hover:text-gray-900 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs"
                >
                  Save Inflow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
