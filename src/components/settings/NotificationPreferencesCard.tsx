import React, { useEffect, useState } from 'react';
import {
  NotificationFrequency,
  NotificationPreferences,
} from '../../types/database';
import {
  BrowserPushCapabilities,
  disableBrowserPushNotifications,
  dispatchServerWebPush,
  enableBrowserPushNotifications,
  getBrowserPushCapabilities,
} from '../../lib/pushClient';
import { Bell, Check, AlertCircle, Send } from 'lucide-react';

interface NotificationPreferencesCardProps {
  userId: string;
  accessToken?: string;
  currencySymbol: string;
  preferences: NotificationPreferences;
  onSavePreferences: (updates: Partial<NotificationPreferences>) => Promise<boolean>;
}

const PRESET_BUDGET_THRESHOLDS = [75, 80, 90, 100];

export const NotificationPreferencesCard: React.FC<NotificationPreferencesCardProps> = ({
  userId,
  accessToken,
  currencySymbol,
  preferences,
  onSavePreferences,
}) => {
  const [lowBalanceEnabled, setLowBalanceEnabled] = useState(preferences.low_balance_enabled);
  const [runwayWarningEnabled, setRunwayWarningEnabled] = useState(preferences.runway_warning_enabled);
  const [unusualSpendingEnabled, setUnusualSpendingEnabled] = useState(preferences.unusual_spending_enabled);
  const [budgetAlertEnabled, setBudgetAlertEnabled] = useState(preferences.budget_alert_enabled);
  const [upcomingPaymentEnabled, setUpcomingPaymentEnabled] = useState(preferences.upcoming_payment_enabled);
  const [negativeCashFlowEnabled, setNegativeCashFlowEnabled] = useState(preferences.negative_cash_flow_enabled);

  const [minBalanceThreshold, setMinBalanceThreshold] = useState(
    String(preferences.min_balance_threshold)
  );
  const [runwayWarningDays, setRunwayWarningDays] = useState(
    String(preferences.runway_warning_days)
  );
  const [upcomingPaymentDays, setUpcomingPaymentDays] = useState(
    String(preferences.upcoming_payment_days)
  );
  const [budgetThresholdsInput, setBudgetThresholdsInput] = useState(
    (preferences.budget_alert_thresholds || [80, 90, 100]).join(', ')
  );
  const [frequency, setFrequency] = useState<NotificationFrequency>(preferences.frequency);
  const [browserPushEnabled, setBrowserPushEnabled] = useState(preferences.browser_push_enabled);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [pushCaps, setPushCaps] = useState<BrowserPushCapabilities | null>(null);
  const [togglingPush, setTogglingPush] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  useEffect(() => {
    setLowBalanceEnabled(preferences.low_balance_enabled);
    setRunwayWarningEnabled(preferences.runway_warning_enabled);
    setUnusualSpendingEnabled(preferences.unusual_spending_enabled);
    setBudgetAlertEnabled(preferences.budget_alert_enabled);
    setUpcomingPaymentEnabled(preferences.upcoming_payment_enabled);
    setNegativeCashFlowEnabled(preferences.negative_cash_flow_enabled);
    setMinBalanceThreshold(String(preferences.min_balance_threshold));
    setRunwayWarningDays(String(preferences.runway_warning_days));
    setUpcomingPaymentDays(String(preferences.upcoming_payment_days));
    setBudgetThresholdsInput((preferences.budget_alert_thresholds || [80, 90, 100]).join(', '));
    setFrequency(preferences.frequency);
    setBrowserPushEnabled(preferences.browser_push_enabled);
  }, [preferences]);

  useEffect(() => {
    let mounted = true;
    getBrowserPushCapabilities().then((caps) => {
      if (mounted) setPushCaps(caps);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const parseBudgetThresholds = (raw: string): number[] => {
    const parsed = raw
      .split(',')
      .map((s) => Math.round(Number(s.trim())))
      .filter((n) => !isNaN(n) && n >= 10 && n <= 100);
    const unique = Array.from(new Set(parsed)).sort((a, b) => a - b);
    return unique.length > 0 ? unique : [80, 90, 100];
  };

  const currentThresholdList = parseBudgetThresholds(budgetThresholdsInput);

  const togglePresetThreshold = (pct: number) => {
    const exists = currentThresholdList.includes(pct);
    const next = exists
      ? currentThresholdList.filter((v) => v !== pct)
      : [...currentThresholdList, pct].sort((a, b) => a - b);
    setBudgetThresholdsInput((next.length > 0 ? next : [80]).join(', '));
  };

  const handleToggleBrowserPush = async () => {
    setPushFeedback(null);
    setTogglingPush(true);
    try {
      if (browserPushEnabled) {
        await disableBrowserPushNotifications(userId);
        const ok = await onSavePreferences({ browser_push_enabled: false });
        if (ok) {
          setBrowserPushEnabled(false);
          setPushFeedback('Browser push notifications disabled for this device.');
        }
      } else {
        const res = await enableBrowserPushNotifications(userId);
        if (!res.success) {
          setPushFeedback(res.error || 'Unable to enable browser push notifications.');
        } else {
          const ok = await onSavePreferences({ browser_push_enabled: true });
          if (ok) {
            setBrowserPushEnabled(true);
            setPushFeedback('Browser push notifications enabled for this device.');
          }
        }
      }
      const refreshed = await getBrowserPushCapabilities();
      setPushCaps(refreshed);
    } finally {
      setTogglingPush(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushFeedback(null);
    setSendingTestPush(true);
    try {
      const res = await dispatchServerWebPush(accessToken, {
        title: 'ARTHVERSE Alert Test',
        body: 'Browser push notifications are active and connected to your account.',
        tag: 'arthverse-test-push',
        url: '/?view=notifications',
      });
      if (res.pushed) {
        setPushFeedback('Test push notification delivered via Service Worker.');
      } else {
        setPushFeedback(res.reason || 'Push notification could not be delivered.');
      }
    } finally {
      setSendingTestPush(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    setErrorNotice(null);

    const minBal = Math.max(0, Number(minBalanceThreshold) || 0);
    const runwayDays = Math.min(90, Math.max(1, Math.round(Number(runwayWarningDays) || 7)));
    const paymentDays = Math.min(30, Math.max(1, Math.round(Number(upcomingPaymentDays) || 7)));
    const budgetThresholds = parseBudgetThresholds(budgetThresholdsInput);

    const ok = await onSavePreferences({
      low_balance_enabled: lowBalanceEnabled,
      runway_warning_enabled: runwayWarningEnabled,
      unusual_spending_enabled: unusualSpendingEnabled,
      budget_alert_enabled: budgetAlertEnabled,
      upcoming_payment_enabled: upcomingPaymentEnabled,
      negative_cash_flow_enabled: negativeCashFlowEnabled,
      min_balance_threshold: minBal,
      runway_warning_days: runwayDays,
      upcoming_payment_days: paymentDays,
      budget_alert_thresholds: budgetThresholds,
      frequency,
      browser_push_enabled: browserPushEnabled,
    });

    setSaving(false);
    if (ok) {
      setSavedNotice('Notification preferences saved and alerts re-evaluated.');
      setTimeout(() => setSavedNotice(null), 3500);
    } else {
      setErrorNotice('Unable to save alert preferences. Please try again.');
    }
  };

  const categoryToggles: {
    id: string;
    label: string;
    desc: string;
    checked: boolean;
    onChange: (v: boolean) => void;
  }[] = [
    {
      id: 'low-balance',
      label: 'Low Balance Alert',
      desc: `Notify when available balance drops below ${currencySymbol}${Number(minBalanceThreshold || 0).toLocaleString()}.`,
      checked: lowBalanceEnabled,
      onChange: setLowBalanceEnabled,
    },
    {
      id: 'runway-warning',
      label: 'Money Runway Warning',
      desc: `Warn when projected cash runway drops below ${runwayWarningDays || 7} days.`,
      checked: runwayWarningEnabled,
      onChange: setRunwayWarningEnabled,
    },
    {
      id: 'unusual-spending',
      label: 'Unusual Spending Alert',
      desc: 'Compare recent 7-day spending against your historical weekly average.',
      checked: unusualSpendingEnabled,
      onChange: setUnusualSpendingEnabled,
    },
    {
      id: 'budget-alert',
      label: 'Budget Threshold Alerts',
      desc: `Notify at ${currentThresholdList.join('%, ')}% of monthly category budgets.`,
      checked: budgetAlertEnabled,
      onChange: setBudgetAlertEnabled,
    },
    {
      id: 'upcoming-payment',
      label: 'Upcoming Payment Reminders',
      desc: `Remind before recurring obligations within ${upcomingPaymentDays || 7} days of due date.`,
      checked: upcomingPaymentEnabled,
      onChange: setUpcomingPaymentEnabled,
    },
    {
      id: 'negative-cash-flow',
      label: 'Negative Cash Flow Trend',
      desc: 'Alert when expenses consistently exceed income across consecutive periods.',
      checked: negativeCashFlowEnabled,
      onChange: setNegativeCashFlowEnabled,
    },
  ];

  const pushAvailable = Boolean(pushCaps?.browserSupported && pushCaps?.serverPushConfigured);

  return (
    <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-5">
      <div className="border-b border-gray-100 pb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Smart Alerts &amp; Notification Preferences
          </h2>
          <p className="text-xs text-gray-500">
            Control alert categories, safety thresholds, cadence, and optional browser push delivery
          </p>
        </div>
        <Bell className="w-4 h-4 text-[#164E37] shrink-0" />
      </div>

      {savedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Alert Category Toggles */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-gray-800">Alert Categories</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {categoryToggles.map((item) => (
              <label
                key={item.id}
                className="flex items-start justify-between gap-3 p-3.5 bg-gray-50/70 border border-gray-200/80 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-gray-900">{item.label}</div>
                  <div className="text-[11px] text-gray-500 leading-relaxed">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.onChange(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#164E37] rounded cursor-pointer shrink-0"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Thresholds & Frequency */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Minimum Balance ({currencySymbol})
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={minBalanceThreshold}
              onChange={(e) => setMinBalanceThreshold(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono tabular-nums text-gray-900 focus:outline-none focus:border-[#164E37]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Runway Warning (Days)
            </label>
            <input
              type="number"
              min="1"
              max="90"
              step="1"
              value={runwayWarningDays}
              onChange={(e) => setRunwayWarningDays(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono tabular-nums text-gray-900 focus:outline-none focus:border-[#164E37]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Bill Reminder Lead (Days)
            </label>
            <input
              type="number"
              min="1"
              max="30"
              step="1"
              value={upcomingPaymentDays}
              onChange={(e) => setUpcomingPaymentDays(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono tabular-nums text-gray-900 focus:outline-none focus:border-[#164E37]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Notification Frequency
            </label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as NotificationFrequency)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
            >
              <option value="realtime">Real-time (Immediate)</option>
              <option value="daily_digest">Daily Digest (24h window)</option>
              <option value="weekly_summary">Weekly Summary (7d window)</option>
            </select>
          </div>
        </div>

        {/* Budget Alert Percentages */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-semibold text-gray-700">
              Budget Alert Percentages (%)
            </label>
            <div className="flex items-center gap-1.5">
              {PRESET_BUDGET_THRESHOLDS.map((pct) => {
                const active = currentThresholdList.includes(pct);
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => togglePresetThreshold(pct)}
                    className={`px-2.5 py-1 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EBF4EE] text-[#164E37] border-[#C8E1D3] font-bold'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          </div>
          <input
            type="text"
            value={budgetThresholdsInput}
            onChange={(e) => setBudgetThresholdsInput(e.target.value)}
            placeholder="80, 90, 100"
            className="w-full sm:max-w-xs px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono tabular-nums text-gray-900 focus:outline-none focus:border-[#164E37]"
          />
          <p className="text-[11px] text-gray-500">
            Comma-separated percentages between 10% and 100%. Each threshold alerts once per category per month.
          </p>
        </div>

        {/* Browser Push Notifications */}
        <div className="p-4 bg-gray-50 border border-gray-200/90 rounded-lg space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-900">
                <span>Browser Push Notifications</span>
                <span className="text-[11px] font-mono text-gray-500">
                  · {pushAvailable ? (browserPushEnabled ? 'Active' : 'Available') : 'Unavailable'}
                </span>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                {pushCaps === null
                  ? 'Checking browser and push server capabilities...'
                  : !pushCaps.browserSupported
                  ? 'Browser push is unavailable because this browser does not support Service Workers or PushManager. In-app alerts remain fully active.'
                  : !pushCaps.serverPushConfigured
                  ? 'Browser push is unavailable because push server credentials (VAPID keys) are not configured for this deployment, so alerts cannot be pushed when the browser is closed. In-app financial alerts remain active.'
                  : pushCaps.permission === 'denied'
                  ? 'Browser notification permission is currently blocked in your browser settings. In-app alerts remain active.'
                  : 'Optional background alerts delivered via Service Worker even when Arthverse is closed.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {pushAvailable && browserPushEnabled && (
                <button
                  type="button"
                  onClick={handleSendTestPush}
                  disabled={sendingTestPush}
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-800 border border-gray-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5 text-gray-500" />
                  <span>{sendingTestPush ? 'Sending...' : 'Test Push'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleBrowserPush}
                disabled={!pushAvailable || togglingPush || pushCaps?.permission === 'denied'}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  !pushAvailable || pushCaps?.permission === 'denied'
                    ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                    : browserPushEnabled
                    ? 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200 cursor-pointer'
                    : 'bg-[#164E37] hover:bg-[#113E2C] text-white border-transparent cursor-pointer'
                }`}
              >
                {togglingPush
                  ? 'Updating...'
                  : browserPushEnabled
                  ? 'Disable Push'
                  : 'Enable Browser Push'}
              </button>
            </div>
          </div>

          {pushFeedback && (
            <div className="text-[11px] text-gray-700 bg-white border border-gray-200 rounded-md px-3 py-2">
              {pushFeedback}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Saving Preferences...' : 'Save Alert Preferences'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
