import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { formatPhoneForDisplay } from '../../lib/phone';
import { LogoutConfirmModal } from '../auth/LogoutConfirmModal';
import {
  LayoutDashboard,
  TrendingUp,
  Receipt,
  PieChart,
  PiggyBank,
  CalendarDays,
  BarChart3,
  Sparkles,
  Settings,
  Plus,
  Database,
  LogOut,
  ChevronRight,
} from 'lucide-react';

export type WorkspaceView =
  | 'overview'
  | 'runway'
  | 'transactions'
  | 'budgets'
  | 'savings'
  | 'bills'
  | 'analytics'
  | 'ai'
  | 'settings';

interface SidebarProps {
  currentView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onQuickAddTransaction: () => void;
  onOpenSupabaseConfig: () => void;
  onRequestSignOut?: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  onQuickAddTransaction,
  onOpenSupabaseConfig,
  onRequestSignOut,
  isOpenMobile,
  onCloseMobile,
}) => {
  const { user, profile, isConfigured, isSandboxAuth, signOut } = useAuth();
  const [showLocalLogoutModal, setShowLocalLogoutModal] = useState(false);

  const navItems: { id: WorkspaceView; label: string; icon: React.ElementType; badge?: string }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'runway', label: 'Money Runway', icon: TrendingUp, badge: 'Core' },
    { id: 'transactions', label: 'Transactions', icon: Receipt },
    { id: 'budgets', label: 'Budgets', icon: PieChart },
    { id: 'savings', label: 'Savings & Goals', icon: PiggyBank },
    { id: 'bills', label: 'Bills & Obligations', icon: CalendarDays },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'ai', label: 'AI Insights', icon: Sparkles },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-gray-900/30 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar Rail */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-gray-200/90 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#164E37] text-white flex items-center justify-center font-bold text-sm shadow-xs">
              AV
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-gray-900">
                ARTHVERSE
              </span>
              <span className="text-[10px] text-gray-500 font-medium tracking-wide -mt-0.5">
                Financial Platform
              </span>
            </div>
          </div>
        </div>

        {/* Quick Add Action Button */}
        <div className="p-4 shrink-0">
          <button
            onClick={() => {
              onQuickAddTransaction();
              onCloseMobile();
            }}
            className="w-full py-2.5 px-3.5 bg-[#164E37] hover:bg-[#113E2C] text-white font-medium text-xs rounded-lg shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 px-3 py-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#EBF4EE] text-[#164E37] font-semibold'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-[#164E37]' : 'text-gray-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-[10px] font-medium text-[#164E37] bg-white border border-[#C8E1D3] px-1.5 py-0.5 rounded">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Database Connection Pill */}
        <div className="p-3 mx-3 mb-3 bg-gray-50 border border-gray-200/80 rounded-lg shrink-0 space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-gray-500 font-medium text-[10px]">Data Storage</span>
            <button
              onClick={() => {
                onOpenSupabaseConfig();
                onCloseMobile();
              }}
              className="text-[11px] text-[#164E37] hover:underline font-semibold"
            >
              Configure
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-900">
            <Database className="w-3.5 h-3.5 text-[#164E37]" />
            <span>{isConfigured ? 'Supabase Cloud (PostgreSQL)' : 'Local Sandbox Storage'}</span>
          </div>
          <p className="text-[10px] text-gray-500">
            {isConfigured ? 'Live Row-Level Security active' : 'Data stored safely in browser'}
          </p>
        </div>

        {/* User Identity Footer */}
        <div className="p-3 border-t border-gray-200/80 shrink-0 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-[#EBF4EE] text-[#164E37] border border-[#C8E1D3] flex items-center justify-center text-xs font-bold shrink-0">
              {(
                profile?.display_name ||
                (user?.user_metadata?.full_name as string) ||
                (user?.user_metadata?.name as string) ||
                user?.email ||
                'A'
              )[0].toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <div className="text-xs font-semibold text-gray-900 truncate">
                {profile?.display_name ||
                  (user?.user_metadata?.full_name as string) ||
                  (user?.user_metadata?.name as string) ||
                  'My Profile'}
              </div>
              <div className="text-[10px] text-gray-500 truncate font-mono">
                {user?.email || (user?.phone ? formatPhoneForDisplay(user.phone) : 'Authenticated')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              if (onRequestSignOut) {
                onRequestSignOut();
              } else {
                setShowLocalLogoutModal(true);
              }
            }}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
            title="Log Out"
            aria-label="Log Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {!onRequestSignOut && (
        <LogoutConfirmModal
          isOpen={showLocalLogoutModal}
          onCancel={() => setShowLocalLogoutModal(false)}
          onConfirmLogout={signOut}
          onSuccess={() => setShowLocalLogoutModal(false)}
        />
      )}
    </>
  );
};
