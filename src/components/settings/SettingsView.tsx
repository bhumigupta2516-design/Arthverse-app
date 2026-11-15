import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { formatPhoneForDisplay } from '../../lib/phone';
import { Profile, CurrencyCode, SUPPORTED_CURRENCIES, IncomePattern } from '../../types/database';
import { db } from '../../lib/database';
import {
  User,
  Database,
  Lock,
  Download,
  Trash2,
  Check,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  FileText,
} from 'lucide-react';

interface SettingsViewProps {
  currencySymbol: string;
  onOpenSupabaseConfig: () => void;
  onOpenLegal: (type: 'privacy' | 'terms') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currencySymbol,
  onOpenSupabaseConfig,
  onOpenLegal,
}) => {
  const { user, profile, updateProfile, resetPassword, signOut, isConfigured } = useAuth();

  // Profile Form state
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'INR');
  const [incomePattern, setIncomePattern] = useState<IncomePattern>(profile?.income_pattern || 'irregular');
  const [startingBalance, setStartingBalance] = useState<string>(String(profile?.starting_balance || 0));
  const [nextIncomeDate, setNextIncomeDate] = useState<string>(profile?.expected_next_income_date || '');
  const [nextIncomeAmount, setNextIncomeAmount] = useState<string>(String(profile?.expected_next_income_amount || 0));
  const [monthlyBudget, setMonthlyBudget] = useState<string>(String(profile?.preferred_monthly_budget || 0));

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setCurrency(profile.currency || 'INR');
      setIncomePattern(profile.income_pattern || 'irregular');
      setStartingBalance(String(profile.starting_balance ?? 0));
      setNextIncomeDate(profile.expected_next_income_date || '');
      setNextIncomeAmount(String(profile.expected_next_income_amount ?? 0));
      setMonthlyBudget(String(profile.preferred_monthly_budget ?? 0));
    }
  }, [profile]);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Password reset message
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);

  // Account deletion confirm
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSuccess(false);

    const success = await updateProfile({
      display_name: displayName.trim(),
      currency,
      income_pattern: incomePattern,
      starting_balance: parseFloat(startingBalance) || 0,
      expected_next_income_date: nextIncomeDate || null,
      expected_next_income_amount: parseFloat(nextIncomeAmount) || 0,
      preferred_monthly_budget: parseFloat(monthlyBudget) || 0,
    });

    setSavingProfile(false);
    if (success) {
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    setPasswordStatus(null);
    const res = await resetPassword(user.email);
    setSendingReset(false);
    if (res.success) {
      setPasswordStatus('Password reset link sent to your registered email address.');
    } else {
      setPasswordStatus(res.error || 'Failed to dispatch password reset email.');
    }
  };

  const handleExportAll = async () => {
    if (!user) return;
    setExporting(true);
    try {
      const allData = await db.exportUserData(user.id);
      const dataStr =
        'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(allData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute(
        'download',
        `arthverse_full_backup_${new Date().toISOString().split('T')[0]}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    if (!user) return;
    setIsDeleting(true);
    try {
      await db.deleteAccountData(user.id);
      await signOut();
      window.location.reload();
    } catch (err) {
      console.error('Account deletion failed:', err);
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="pb-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
          Account & Financial Settings
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Configure financial preferences, starting liquidity baseline, Supabase connectivity, and data exports.
        </p>
      </div>

      {/* Profile & Calibration Form */}
      <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-5">
        <div className="border-b border-gray-100 pb-3">
          <h2 className="text-base font-bold text-gray-900">Financial Profile & Assumptions</h2>
          <p className="text-xs text-gray-500">Parameters utilized by the Money Runway engine</p>
        </div>

        {profileSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>Profile and cash calibration settings saved successfully!</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Display Name / Handle
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Preferred Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
              >
                {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) - {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Liquid Cash Base ({currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={startingBalance}
                onChange={(e) => setStartingBalance(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Next Expected Inflow Date
              </label>
              <input
                type="date"
                value={nextIncomeDate}
                onChange={(e) => setNextIncomeDate(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Next Inflow Amount ({currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={nextIncomeAmount}
                onChange={(e) => setNextIncomeAmount(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Income Flow Dynamic
              </label>
              <select
                value={incomePattern}
                onChange={(e) => setIncomePattern(e.target.value as IncomePattern)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
              >
                <option value="irregular">Irregular Pocket Money / Allowance</option>
                <option value="multiple">Multiple Freelance / Gig Payouts</option>
                <option value="fixed">Fixed Monthly Salary / Stipend</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Target Monthly Spending Ceiling ({currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{savingProfile ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Database Connection Panel */}
      <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div>
            <h2 className="text-base font-bold text-gray-900">Database & Cloud Persistence</h2>
            <p className="text-xs text-gray-500">Supabase PostgreSQL integration status</p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
              isConfigured
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {isConfigured ? 'Supabase Connected' : 'Local Sandbox Mode'}
          </span>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          {isConfigured
            ? 'Your ARTHVERSE data is backed by your Supabase PostgreSQL database with Row Level Security enforcing user privacy.'
            : 'You are currently using browser sandbox storage. You can link your free Supabase database anytime to synchronize your financial data across devices.'}
        </p>

        <button
          onClick={onOpenSupabaseConfig}
          className="px-3.5 py-2 bg-gray-50 hover:bg-gray-100 text-gray-800 border border-gray-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <Database className="w-4 h-4 text-[#164E37]" />
          <span>Configure Supabase Credentials & View SQL Schema</span>
        </button>
      </div>

      {/* Password & Authentication */}
      <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-3">
        <div className="pb-3 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900">Security &amp; Credentials</h2>
          <p className="text-xs text-gray-500">Manage account access credentials</p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-gray-600">
            Logged in as:{' '}
            <strong className="font-mono text-gray-900">
              {user?.email || (user?.phone ? formatPhoneForDisplay(user.phone) : 'Authenticated User')}
            </strong>
          </p>
          <p className="text-xs text-gray-500">
            Sign-in method:{' '}
            <span className="font-semibold text-gray-800">
              {(() => {
                const providers = Array.isArray(user?.app_metadata?.providers)
                  ? (user.app_metadata.providers as string[])
                  : user?.app_metadata?.provider
                  ? [String(user.app_metadata.provider)]
                  : [];
                if (providers.length === 0) {
                  return user?.phone && !user?.email ? 'Phone (SMS OTP)' : 'Email & Password';
                }
                return providers
                  .map((p) =>
                    p === 'google'
                      ? 'Google'
                      : p === 'phone'
                      ? 'Phone (SMS OTP)'
                      : 'Email & Password'
                  )
                  .join(' · ');
              })()}
            </span>
          </p>
        </div>

        {passwordStatus && (
          <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-800">
            {passwordStatus}
          </div>
        )}

        {user?.email ? (
          <div className="space-y-3">
            {(() => {
              const providers = Array.isArray(user?.app_metadata?.providers)
                ? (user.app_metadata.providers as string[])
                : user?.app_metadata?.provider
                ? [String(user.app_metadata.provider)]
                : [];
              const isGoogleOnly = providers.includes('google') && !providers.includes('email');
              return isGoogleOnly ? (
                <p className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3 leading-relaxed">
                  You signed in with <strong>Google OAuth</strong>, so no separate ARTHVERSE password is required. Use the option below only if you want to set an optional backup email password.
                </p>
              ) : null;
            })()}
            <button
              onClick={handleSendPasswordReset}
              disabled={sendingReset}
              className="px-3.5 py-2 bg-gray-50 hover:bg-gray-100 text-gray-800 border border-gray-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${sendingReset ? 'animate-spin' : ''}`} />
              <span>Send Password Reset Email</span>
            </button>
          </div>
        ) : (
          <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg p-3">
            You are signed in via mobile SMS OTP. Email password reset is not needed for phone-authenticated accounts.
          </p>
        )}
      </div>

      {/* Data Export & Account Deletion */}
      <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-4">
        <div className="pb-3 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900">Data Portability & Management</h2>
          <p className="text-xs text-gray-500">Export your archive or permanently delete your account</p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-gray-50 border border-gray-200 rounded-lg">
          <div>
            <h3 className="text-xs font-bold text-gray-900">
              Export Full Financial Backup (JSON)
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Download all recorded transactions, categories, budgets, and savings milestones.
            </p>
          </div>
          <button
            onClick={handleExportAll}
            disabled={exporting}
            className="px-3.5 py-1.5 bg-white hover:bg-gray-100 text-gray-800 border border-gray-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-gray-500" />
            <span>{exporting ? 'Exporting...' : 'Download JSON'}</span>
          </button>
        </div>

        {/* Danger Zone: Account Deletion */}
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg space-y-3">
          <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>Danger Zone: Permanent Account Deletion</span>
          </div>
          <p className="text-xs text-rose-700 leading-relaxed">
            Deleting your account will permanently purge all transactions, budgets, savings goals, and profile settings from the database.
          </p>

          <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="px-3 py-1.5 bg-white border border-rose-200 rounded-lg text-xs font-mono text-rose-900 placeholder:text-rose-300 focus:outline-none max-w-xs"
            />
            <button
              onClick={handleDeleteAccount}
              disabled={deleteConfirmText !== 'DELETE' || isDeleting}
              className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDeleting ? 'Deleting...' : 'Delete Account'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Legal & Compliance Links */}
      <div className="flex items-center gap-4 text-xs text-gray-500 pt-1">
        <button
          onClick={() => onOpenLegal('privacy')}
          className="hover:text-gray-900 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Privacy Policy</span>
        </button>
        <span>·</span>
        <button
          onClick={() => onOpenLegal('terms')}
          className="hover:text-gray-900 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <FileText className="w-4 h-4 text-gray-500" />
          <span>Terms of Service</span>
        </button>
      </div>
    </div>
  );
};
