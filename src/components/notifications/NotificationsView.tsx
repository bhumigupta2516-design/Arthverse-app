import React, { useMemo, useState } from 'react';
import {
  AlertCategory,
  AlertSeverity,
  NotificationItem,
  NotificationPreferences,
} from '../../types/database';
import {
  formatRelativeTime,
  getAlertCategoryIcon,
  getAlertCategoryLabel,
  getSeverityDisplay,
} from './NotificationBell';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  RefreshCw,
  Settings,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  preferences: NotificationPreferences;
  loading?: boolean;
  onMarkRead: (id: string, isRead: boolean) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearRead: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onReevaluate: () => Promise<void>;
  onNavigateView: (view: string) => void;
}

const CATEGORY_OPTIONS: { value: 'all' | AlertCategory; label: string }[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'low_balance', label: 'Low Balance' },
  { value: 'runway_warning', label: 'Money Runway' },
  { value: 'unusual_spending', label: 'Unusual Spending' },
  { value: 'budget_alert', label: 'Budget Alerts' },
  { value: 'upcoming_payment', label: 'Upcoming Payments' },
  { value: 'negative_cash_flow', label: 'Cash Flow' },
];

const FREQUENCY_LABELS: Record<NotificationPreferences['frequency'], string> = {
  realtime: 'Real-time',
  daily_digest: 'Daily Digest',
  weekly_summary: 'Weekly Summary',
};

function getActionLabel(view?: string | null): string {
  switch (view) {
    case 'runway':
      return 'Inspect Money Runway';
    case 'budgets':
      return 'Review Budgets';
    case 'bills':
      return 'View Bills';
    case 'analytics':
      return 'Open Analytics';
    case 'transactions':
      return 'View Transactions';
    default:
      return 'View Details';
  }
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  preferences,
  loading = false,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClearRead,
  onClearAll,
  onReevaluate,
  onNavigateView,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AlertCategory>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [refreshing, setRefreshing] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );
  const criticalCount = useMemo(
    () => notifications.filter((n) => !n.is_read && n.severity === 'critical').length,
    [notifications]
  );
  const readCount = notifications.length - unreadCount;

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (statusFilter === 'unread' && n.is_read) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (severityFilter !== 'all' && n.severity !== severityFilter) return false;
      return true;
    });
  }, [notifications, statusFilter, categoryFilter, severityFilter]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onReevaluate();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Notification Centre
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Automated financial intelligence alerts grounded in your balances, runway forecast, budgets, and recurring bills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3 py-2 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-gray-500 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Checking...' : 'Check Alerts'}</span>
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => onMarkAllRead()}
              className="px-3 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All Read</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigateView('settings')}
            className="px-3 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5 text-gray-500" />
            <span>Preferences</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-gray-200/90 rounded-xl">
          <div className="text-[11px] font-medium text-gray-500">Total History</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-gray-900 mt-1">
            {notifications.length}
          </div>
        </div>
        <div className="p-4 bg-white border border-gray-200/90 rounded-xl">
          <div className="text-[11px] font-medium text-gray-500">Unread Alerts</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#164E37] mt-1">
            {unreadCount}
          </div>
        </div>
        <div className="p-4 bg-white border border-gray-200/90 rounded-xl">
          <div className="text-[11px] font-medium text-gray-500">Unread Critical</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              criticalCount > 0 ? 'text-rose-700' : 'text-gray-900'
            }`}
          >
            {criticalCount}
          </div>
        </div>
        <div className="p-4 bg-white border border-gray-200/90 rounded-xl">
          <div className="text-[11px] font-medium text-gray-500">Alert Cadence</div>
          <div className="text-base font-bold text-gray-900 mt-2">
            {FREQUENCY_LABELS[preferences.frequency]}
          </div>
        </div>
      </div>

      {/* Filters & Bulk Clear Controls */}
      <div className="p-4 bg-white border border-gray-200/90 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status segmented control */}
          <div className="flex p-1 bg-gray-100 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'all'
                  ? 'bg-white text-gray-900 font-semibold shadow-2xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('unread')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'unread'
                  ? 'bg-white text-gray-900 font-semibold shadow-2xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | AlertCategory)}
            aria-label="Filter by alert category"
            className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-800 focus:outline-none focus:border-[#164E37]"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Severity Filter */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertSeverity)}
            aria-label="Filter by alert severity"
            className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-800 focus:outline-none focus:border-[#164E37]"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical Only</option>
            <option value="warning">Warnings Only</option>
            <option value="info">Notices Only</option>
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {readCount > 0 && (
            <button
              type="button"
              onClick={() => onClearRead()}
              className="text-gray-600 hover:text-gray-900 font-medium cursor-pointer whitespace-nowrap"
            >
              Clear Read ({readCount})
            </button>
          )}
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={() => onClearAll()}
              className="text-rose-700 hover:text-rose-800 font-semibold cursor-pointer whitespace-nowrap"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Notification List */}
      <div className="bg-white border border-gray-200/90 rounded-xl divide-y divide-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-gray-100 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-gray-100 rounded w-1/4" />
                  <div className="h-4 bg-gray-100 rounded w-1/2" />
                  <div className="h-3 bg-gray-100 rounded w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-[#EBF4EE] text-[#164E37] flex items-center justify-center mx-auto">
              <Bell className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-bold text-gray-900">
                {notifications.length === 0
                  ? 'No financial alerts triggered'
                  : 'No notifications match your filters'}
              </h2>
              <p className="text-xs text-gray-500 leading-relaxed">
                {notifications.length === 0
                  ? 'Your balance, Money Runway forecast, budgets, and upcoming bills are all within healthy thresholds.'
                  : 'Try resetting your active filters to inspect older or read alerts.'}
              </p>
            </div>
            {notifications.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setCategoryFilter('all');
                  setSeverityFilter('all');
                }}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateView('settings')}
                className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Configure Alert Thresholds</span>
              </button>
            )}
          </div>
        ) : (
          filteredNotifications.map((item) => {
            const Icon = getAlertCategoryIcon(item.category);
            const sev = getSeverityDisplay(item.severity);
            const exactDate = new Date(item.created_at).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });

            return (
              <div
                key={item.id}
                className={`p-5 transition-colors ${
                  !item.is_read ? 'bg-[#F8FAF9]/80' : 'bg-white'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${sev.iconBg}`}
                    >
                      <Icon className="w-4.5 h-4.5" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500">
                        <span className={`font-semibold ${sev.textClass}`}>
                          {sev.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-gray-700">
                          {getAlertCategoryLabel(item.category)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums" title={exactDate}>
                          {formatRelativeTime(item.created_at)} ({exactDate})
                        </span>
                        {!item.is_read && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#164E37]">Unread</span>
                          </>
                        )}
                      </div>

                      <h3
                        className={`text-sm ${
                          !item.is_read ? 'font-bold text-gray-900' : 'font-semibold text-gray-800'
                        }`}
                      >
                        {item.title}
                      </h3>

                      <p className="text-xs text-gray-600 leading-relaxed max-w-2xl">
                        {item.message}
                      </p>

                      {item.action_view && (
                        <div className="pt-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!item.is_read) {
                                await onMarkRead(item.id, true);
                              }
                              onNavigateView(item.action_view!);
                            }}
                            className="text-xs font-semibold text-[#164E37] hover:text-[#113E2C] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>{getActionLabel(item.action_view)}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id, !item.is_read)}
                      className="px-2.5 py-1.5 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 text-[11px] font-semibold rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5 text-gray-500" />
                      <span>{item.is_read ? 'Mark Unread' : 'Mark Read'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-gray-400 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors cursor-pointer"
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
