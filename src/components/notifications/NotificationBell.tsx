import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCategory,
  AlertSeverity,
  NotificationItem,
} from '../../types/database';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Wallet,
  Compass,
  TrendingUp,
  PieChart,
  CalendarClock,
  ArrowDownRight,
  Settings,
  ArrowRight,
} from 'lucide-react';

interface NotificationBellProps {
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkRead: (id: string, isRead?: boolean) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearRead: () => Promise<void>;
  onNavigateView: (view: string) => void;
}

export function getAlertCategoryLabel(category: AlertCategory): string {
  switch (category) {
    case 'low_balance':
      return 'Low Balance';
    case 'runway_warning':
      return 'Money Runway';
    case 'unusual_spending':
      return 'Unusual Spending';
    case 'budget_alert':
      return 'Budget Alert';
    case 'upcoming_payment':
      return 'Upcoming Payment';
    case 'negative_cash_flow':
      return 'Cash Flow';
  }
}

export function getAlertCategoryIcon(category: AlertCategory) {
  switch (category) {
    case 'low_balance':
      return Wallet;
    case 'runway_warning':
      return Compass;
    case 'unusual_spending':
      return TrendingUp;
    case 'budget_alert':
      return PieChart;
    case 'upcoming_payment':
      return CalendarClock;
    case 'negative_cash_flow':
      return ArrowDownRight;
  }
}

export function getSeverityDisplay(severity: AlertSeverity) {
  switch (severity) {
    case 'critical':
      return {
        label: 'Critical',
        textClass: 'text-rose-700',
        iconBg: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'warning':
      return {
        label: 'Warning',
        textClass: 'text-amber-700',
        iconBg: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'info':
    default:
      return {
        label: 'Notice',
        textClass: 'text-[#164E37]',
        iconBg: 'bg-[#EBF4EE] text-[#164E37] border-[#C8E1D3]',
      };
  }
}

export function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClearRead,
  onNavigateView,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasCriticalUnread = notifications.some(
    (n) => !n.is_read && n.severity === 'critical'
  );
  const hasReadItems = notifications.some((n) => n.is_read);
  const previewItems = notifications.slice(0, 6);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E37]"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <Bell className="w-4.5 h-4.5" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold tabular-nums text-white flex items-center justify-center shadow-2xs ${
              hasCriticalUnread ? 'bg-rose-600' : 'bg-[#164E37]'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notification Centre Preview"
          className="absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-1.5rem)] bg-white border border-gray-200 rounded-xl shadow-lg z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-bold text-gray-900">Notifications</h3>
              <span className="text-xs font-mono tabular-nums text-gray-500">
                {unreadCount} unread
              </span>
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => onMarkAllRead()}
                  className="px-2 py-1 text-[11px] font-semibold text-[#164E37] hover:bg-[#EBF4EE] rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onNavigateView('settings');
                }}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
                title="Alert Preferences"
                aria-label="Alert Preferences"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Notification Items */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-gray-100">
            {previewItems.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-2">
                <Bell className="w-6 h-6 text-gray-300 mx-auto" />
                <p className="text-xs font-semibold text-gray-800">
                  No financial alerts yet
                </p>
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  You will be alerted here when balance, runway, budgets, or upcoming bills require attention.
                </p>
              </div>
            ) : (
              previewItems.map((item) => {
                const Icon = getAlertCategoryIcon(item.category);
                const sev = getSeverityDisplay(item.severity);
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 transition-colors hover:bg-gray-50/80 ${
                      !item.is_read ? 'bg-[#F8FAF9]' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${sev.iconBg}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                          <span className={`font-semibold ${sev.textClass}`}>
                            {sev.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{getAlertCategoryLabel(item.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums whitespace-nowrap">
                            {formatRelativeTime(item.created_at)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!item.is_read) {
                              await onMarkRead(item.id, true);
                            }
                            if (item.action_view) {
                              onNavigateView(item.action_view);
                            }
                            setIsOpen(false);
                          }}
                          className="text-left w-full mt-0.5 cursor-pointer group"
                        >
                          <div
                            className={`text-xs leading-snug group-hover:text-[#164E37] transition-colors ${
                              !item.is_read
                                ? 'font-bold text-gray-900'
                                : 'font-semibold text-gray-700'
                            }`}
                          >
                            {item.title}
                          </div>
                          <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed line-clamp-2">
                            {item.message}
                          </p>
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {!item.is_read && (
                          <button
                            type="button"
                            onClick={() => onMarkRead(item.id, true)}
                            className="p-1 text-gray-400 hover:text-[#164E37] hover:bg-[#EBF4EE] rounded transition-colors cursor-pointer"
                            title="Mark as read"
                            aria-label="Mark notification as read"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                          title="Delete notification"
                          aria-label="Delete notification"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onNavigateView('notifications');
              }}
              className="text-xs font-semibold text-[#164E37] hover:text-[#113E2C] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Open Notification Centre</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {hasReadItems && (
              <button
                type="button"
                onClick={() => onClearRead()}
                className="text-[11px] font-medium text-gray-500 hover:text-gray-800 cursor-pointer whitespace-nowrap"
              >
                Clear read
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
