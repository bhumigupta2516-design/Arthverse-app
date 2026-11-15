import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  TrendingUp,
  Lock,
  ArrowRight,
  Database,
  Calendar,
  Compass,
  CheckCircle2,
  Sliders,
  Sparkles,
  Layers,
  Clock,
  BookOpen,
  AlertTriangle,
  ChevronRight,
  Wallet,
  Check,
} from 'lucide-react';

interface LandingPageProps {
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onOpenLegal: (type: 'privacy' | 'terms') => void;
  onOpenSupabaseConfig?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onOpenLegal,
  onOpenSupabaseConfig,
}) => {
  // Interactive Runway Simulator in Landing Page
  const [simBalance, setSimBalance] = useState<number>(24500);
  const [simDailyBurn, setSimDailyBurn] = useState<number>(450);
  const [simUpcomingBills, setSimUpcomingBills] = useState<number>(5500);
  const [simNextIncomeDays, setSimNextIncomeDays] = useState<number>(28);

  // Compute simulated runway
  const simRunwayResults = useMemo(() => {
    const rawDays = simDailyBurn > 0 ? Math.floor(simBalance / simDailyBurn) : 999;
    const remainingAfterBills = Math.max(0, simBalance - simUpcomingBills);
    const safeDaily = simNextIncomeDays > 0 ? Math.round(remainingAfterBills / simNextIncomeDays) : 0;
    const hasDeficit = rawDays < simNextIncomeDays;
    const deficitDay = hasDeficit ? rawDays : null;
    const projectedShortfall = hasDeficit
      ? Math.round((simNextIncomeDays - rawDays) * simDailyBurn + simUpcomingBills)
      : 0;

    return {
      rawDays,
      safeDaily,
      hasDeficit,
      deficitDay,
      projectedShortfall,
    };
  }, [simBalance, simDailyBurn, simUpcomingBills, simNextIncomeDays]);

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#111827] flex flex-col font-sans selection:bg-[#EBF4EE] selection:text-[#164E37]">
      {/* Top Banner */}
      <div className="bg-[#EBF4EE] border-b border-[#C8E1D3]/70 py-2.5 px-4 text-center">
        <p className="text-xs font-medium text-[#164E37] flex items-center justify-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
          <span>Forward-looking money management built for students & irregular earners</span>
          <span className="hidden sm:inline text-[#164E37]/60">·</span>
          <button
            onClick={() => onOpenAuth('signup')}
            className="hidden sm:inline-flex items-center gap-1 font-semibold underline hover:text-[#113E2C] transition-colors"
          >
            Start free workspace <ChevronRight className="w-3 h-3 inline" />
          </button>
        </p>
      </div>

      {/* Hero Section */}
      <section className="relative pt-12 pb-16 md:pt-20 md:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="text-center max-w-3xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white border border-gray-200/90 rounded-full text-xs font-medium text-gray-700 shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-[#164E37]"></span>
            <span>Intelligent Financial Runway Platform</span>
            <span className="text-gray-300">|</span>
            <span className="text-[#164E37] font-semibold">v2.4 Live</span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-[#111827] leading-[1.12]">
            Know exactly how long your money will last.
          </h1>

          <p className="text-base sm:text-lg text-gray-600 leading-relaxed font-normal max-w-2xl mx-auto">
            Standard budgeting apps assume a predictable monthly paycheck. ARTHVERSE is engineered for students, freelancers, and variable earners—forecasting your <strong>Money Runway</strong> and <strong>Safe Daily Spend</strong> so you never face unexpected shortfalls.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => onOpenAuth('signup')}
              className="w-full sm:w-auto px-7 py-3.5 bg-[#164E37] hover:bg-[#113E2C] text-white font-semibold text-sm rounded-xl shadow-sm transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              <span>Get Started Free</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                const el = document.getElementById('runway-preview');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="w-full sm:w-auto px-6 py-3.5 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200/90 font-medium text-sm rounded-xl transition-colors shadow-xs"
            >
              Simulate Your Runway
            </button>
          </div>

          {/* Trust Badges */}
          <div className="pt-4 flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-xs text-gray-500">
            <span className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#10B981]" /> Zero banking passwords required
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#10B981]" /> Row-Level Database Security
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#10B981]" /> Free & open SQL schema
            </span>
          </div>
        </div>

        {/* Hero Interactive Metric Showcase */}
        <div id="runway-preview" className="mt-14 max-w-5xl mx-auto">
          <div className="bg-white border border-gray-200/90 rounded-2xl p-6 sm:p-8 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-gray-100 gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#164E37]">Interactive Simulator</span>
                  <span className="text-[10px] bg-[#EBF4EE] text-[#164E37] px-2 py-0.5 rounded font-mono font-bold">LIVE ENGINE</span>
                </div>
                <h3 className="text-xl font-bold text-[#111827] mt-1">Calibrate Your Financial Runway</h3>
                <p className="text-xs text-gray-500 mt-0.5">Test how adjustments to your spending rate, scheduled dues, and liquid cash shift your survival timeline.</p>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-mono text-gray-400">DETERMINISTIC MODEL</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6">
              {/* Sliders Area (7 cols) */}
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <div className="flex justify-between items-center text-xs mb-1.5">
                    <span className="font-semibold text-gray-700">Available Liquid Cash</span>
                    <span className="font-mono font-bold text-sm text-[#111827]">₹{simBalance.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min="2000"
                    max="80000"
                    step="500"
                    value={simBalance}
                    onChange={(e) => setSimBalance(Number(e.target.value))}
                    className="w-full accent-[#164E37] cursor-pointer h-1.5 bg-gray-200 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-gray-400 mt-1">
                    <span>₹2,000</span>
                    <span>₹40,000</span>
                    <span>₹80,000</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs mb-1.5">
                    <span className="font-semibold text-gray-700">Daily Spending Burn Rate</span>
                    <span className="font-mono font-bold text-sm text-[#164E37]">₹{simDailyBurn}/day</span>
                  </div>
                  <input
                    type="range"
                    min="150"
                    max="2000"
                    step="25"
                    value={simDailyBurn}
                    onChange={(e) => setSimDailyBurn(Number(e.target.value))}
                    className="w-full accent-[#164E37] cursor-pointer h-1.5 bg-gray-200 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-gray-400 mt-1">
                    <span>₹150/day</span>
                    <span>₹1,000/day</span>
                    <span>₹2,000/day</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs mb-1.5">
                    <span className="font-semibold text-gray-700">Upcoming 30-Day Fixed Dues (Rent, Tuition, Bills)</span>
                    <span className="font-mono font-bold text-sm text-amber-600">₹{simUpcomingBills.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="30000"
                    step="500"
                    value={simUpcomingBills}
                    onChange={(e) => setSimUpcomingBills(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer h-1.5 bg-gray-200 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-gray-400 mt-1">
                    <span>₹0</span>
                    <span>₹15,000</span>
                    <span>₹30,000</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs mb-1.5">
                    <span className="font-semibold text-gray-700">Days Until Next Expected Income Inflow</span>
                    <span className="font-mono font-bold text-sm text-emerald-700">{simNextIncomeDays} Days</span>
                  </div>
                  <input
                    type="range"
                    min="3"
                    max="60"
                    step="1"
                    value={simNextIncomeDays}
                    onChange={(e) => setSimNextIncomeDays(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer h-1.5 bg-gray-200 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-gray-400 mt-1">
                    <span>3 Days</span>
                    <span>30 Days</span>
                    <span>60 Days</span>
                  </div>
                </div>
              </div>

              {/* Forecast Card (5 cols) */}
              <div className="lg:col-span-5 bg-[#F8FAF9] border border-gray-200/80 rounded-xl p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-gray-500">Runway Forecast</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                      simRunwayResults.hasDeficit
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}>
                      {simRunwayResults.hasDeficit ? 'Deficit Hazard' : 'Horizon Protected'}
                    </span>
                  </div>

                  <div className="mt-4">
                    <span className="text-xs text-gray-500">Unassisted Cash Runway</span>
                    <div className="text-4xl font-extrabold text-[#111827] font-mono tracking-tight mt-0.5">
                      {simRunwayResults.rawDays} <span className="text-lg font-normal text-gray-500">Days</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-gray-200/80">
                    <span className="text-xs text-gray-500">Safe Daily Spending Allowance</span>
                    <div className="text-2xl font-bold text-[#164E37] font-mono mt-0.5">
                      ₹{simRunwayResults.safeDaily.toLocaleString()} <span className="text-xs font-normal text-gray-500">/ day</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Protects ₹{simUpcomingBills.toLocaleString()} for scheduled dues while sustaining daily living for {simNextIncomeDays} days.
                    </p>
                  </div>

                  {simRunwayResults.hasDeficit ? (
                    <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Deficit warning</span>
                      </div>
                      <p className="text-[11px] mt-0.5 text-rose-700">
                        Funds exhaust on Day {simRunwayResults.deficitDay}, leaving a ₹{simRunwayResults.projectedShortfall.toLocaleString()} deficit prior to your next inflow.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs">
                      <div className="font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Runway safe</span>
                      </div>
                      <p className="text-[11px] mt-0.5 text-emerald-700">
                        Your liquidity covers all commitments with a {simRunwayResults.rawDays - simNextIncomeDays} day safety cushion.
                      </p>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => onOpenAuth('signup')}
                  className="w-full py-2.5 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Start Tracking Your Actual Runway</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Pillars */}
      <section id="features" className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#164E37]">Core Architecture</span>
          <h2 className="text-3xl sm:text-4xl font-bold text-[#111827]">
            Built for proactive decisions, not passive accounting.
          </h2>
          <p className="text-sm text-gray-600">
            Every feature in ARTHVERSE is purpose-built to help variable earners avoid cash-flow surprises and build durable independence.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1 */}
          <div className="p-6 bg-white border border-gray-200/90 rounded-xl hover:border-gray-300 transition-all shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#EBF4EE] text-[#164E37] flex items-center justify-center">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#111827]">60-Day Runway Trajectory</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Deterministic forward modeling calculating exactly when liquidity reaches zero based on your rolling daily burn.
              </p>
            </div>
            <div className="pt-2 border-t border-gray-100 text-[11px] font-medium text-[#164E37]">
              Continuous daily projection
            </div>
          </div>

          {/* Card 2 */}
          <div className="p-6 bg-white border border-gray-200/90 rounded-xl hover:border-gray-300 transition-all shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#EBF4EE] text-[#164E37] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#111827]">Ring-Fenced Bill Protection</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Hostel rent, tuition, internet packs, and loans are automatically ring-fenced from your daily spend allowance.
              </p>
            </div>
            <div className="pt-2 border-t border-gray-100 text-[11px] font-medium text-[#164E37]">
              Zero accidental debt defaults
            </div>
          </div>

          {/* Card 3 */}
          <div className="p-6 bg-white border border-gray-200/90 rounded-xl hover:border-gray-300 transition-all shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#EBF4EE] text-[#164E37] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#111827]">Emergency Buffer Shield</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                An isolated emergency reserve measured not just in rupees, but in months of unconditional financial autonomy.
              </p>
            </div>
            <div className="pt-2 border-t border-gray-100 text-[11px] font-medium text-[#164E37]">
              Months-of-living metrics
            </div>
          </div>

          {/* Card 4 */}
          <div className="p-6 bg-white border border-gray-200/90 rounded-xl hover:border-gray-300 transition-all shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#EBF4EE] text-[#164E37] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#111827]">AI Financial Insights</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Contextual ledger synthesis analyzing spending deviations, upcoming hazards, and realistic savings headroom.
              </p>
            </div>
            <div className="pt-2 border-t border-gray-100 text-[11px] font-medium text-[#164E37]">
              Server-side private intelligence
            </div>
          </div>
        </div>
      </section>

      {/* Comparison Section: Old vs Arthverse */}
      <section className="py-16 bg-white border-y border-gray-200/80 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-10 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#164E37]">Comparison</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827]">Why generic budget apps fail irregular earners</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-gray-50 border border-gray-200/80 rounded-xl space-y-4">
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Traditional Expense Trackers</div>
              <ul className="space-y-3 text-xs text-gray-600">
                <li className="flex items-start gap-2">
                  <span className="text-rose-500 font-bold shrink-0">✕</span>
                  <span><strong>Backward-looking:</strong> Shows what was already spent without calculating if remaining cash will survive the month.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-rose-500 font-bold shrink-0">✕</span>
                  <span><strong>Fixed-salary assumption:</strong> Relies on predictable 1st-of-the-month paychecks that freelancers and students don't have.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-rose-500 font-bold shrink-0">✕</span>
                  <span><strong>Intrusive bank scraping:</strong> Asks for internet banking passwords and sells anonymized spending patterns.</span>
                </li>
              </ul>
            </div>

            <div className="p-6 bg-[#EBF4EE]/50 border border-[#C8E1D3] rounded-xl space-y-4">
              <div className="text-xs font-semibold text-[#164E37] uppercase tracking-wider">The ARTHVERSE Advantage</div>
              <ul className="space-y-3 text-xs text-gray-700">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#164E37] shrink-0" />
                  <span><strong>Forward-looking Runway:</strong> Tells you exactly how many days of living your current cash supports.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#164E37] shrink-0" />
                  <span><strong>Variable Inflow Intelligence:</strong> Handles multi-source irregular pocket money, stipends, and freelance invoices.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#164E37] shrink-0" />
                  <span><strong>Zero banking passwords:</strong> Complete data ownership with cryptographic Row-Level Security in PostgreSQL.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Security Callout */}
      <section id="security" className="py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-[#EBF4EE] text-[#164E37] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#164E37]">Privacy & Architecture</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#111827]">Your financial data stays entirely yours.</h2>
          <p className="text-xs sm:text-sm text-gray-600 max-w-xl mx-auto leading-relaxed">
            Every record in ARTHVERSE is protected by PostgreSQL Row-Level Security (RLS). You can inspect the database schema, deploy your own Supabase instance, or export your full ledger as CSV and JSON at any time.
          </p>
        </div>

        {onOpenSupabaseConfig && (
          <div className="pt-2">
            <button
              onClick={onOpenSupabaseConfig}
              className="px-4 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200/90 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-2 shadow-xs"
            >
              <Database className="w-3.5 h-3.5 text-[#164E37]" />
              <span>Inspect Database Schema & RLS Setup</span>
            </button>
          </div>
        )}
      </section>

      {/* Final Call to Action */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
        <div className="bg-[#164E37] text-white rounded-2xl p-8 sm:p-12 text-center space-y-5 shadow-sm">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Take control of your financial runway today.
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-lg mx-auto leading-relaxed">
            Join thousands of college students, young earners, and independent professionals mastering their everyday finances.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => onOpenAuth('signup')}
              className="w-full sm:w-auto px-6 py-3 bg-white hover:bg-gray-50 text-[#164E37] font-semibold text-xs uppercase tracking-wider rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Create Free Account</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onOpenAuth('signin')}
              className="w-full sm:w-auto px-6 py-3 bg-transparent hover:bg-white/10 text-white border border-white/30 font-medium text-xs uppercase tracking-wider rounded-xl transition-colors text-center"
            >
              Sign In to Existing Account
            </button>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="mt-auto border-t border-gray-200/80 py-8 px-4 sm:px-6 lg:px-8 text-xs text-gray-500 bg-white">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-[#164E37] text-white flex items-center justify-center text-[10px] font-bold">A</div>
            <span className="font-bold text-[#111827] text-sm">ARTHVERSE</span>
            <span className="text-gray-300">·</span>
            <span>Personal Finance & Runway Intelligence</span>
          </div>

          <div className="flex items-center gap-5">
            <button
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-[#111827] transition-colors"
            >
              Privacy Policy
            </button>
            <button
              onClick={() => onOpenLegal('terms')}
              className="hover:text-[#111827] transition-colors"
            >
              Terms of Service
            </button>
            {onOpenSupabaseConfig && (
              <button
                onClick={onOpenSupabaseConfig}
                className="hover:text-[#111827] transition-colors"
              >
                Database Schema
              </button>
            )}
          </div>

          <div className="text-gray-400">
            © {new Date().getFullYear()} ARTHVERSE. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};

