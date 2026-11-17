import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { db } from './lib/database';
import { calculateRunway } from './lib/runway';
import { evaluateFinancialAlerts, getDefaultNotificationPreferences } from './lib/alerts';
import { dispatchServerWebPush } from './lib/pushClient';
import {
  Profile,
  Transaction,
  Category,
  Budget,
  SavingsGoal,
  EmergencyFund,
  Bill,
  NotificationItem,
  NotificationPreferences,
  SUPPORTED_CURRENCIES,
} from './types/database';

import { Navbar } from './components/layout/Navbar';
import { Sidebar, WorkspaceView } from './components/layout/Sidebar';
import { LandingPage } from './components/landing/LandingPage';
import { AuthModal } from './components/auth/AuthModal';
import { ResetPasswordView } from './components/auth/ResetPasswordView';
import { LogoutConfirmModal } from './components/auth/LogoutConfirmModal';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { LegalModal } from './components/modals/LegalModals';

import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { RunwayView } from './components/runway/RunwayView';
import { TransactionList } from './components/transactions/TransactionList';
import { TransactionModal } from './components/transactions/TransactionModal';
import { BudgetView } from './components/budgets/BudgetView';
import { SavingsView } from './components/savings/SavingsView';
import { BillsView } from './components/bills/BillsView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { AiInsightsView } from './components/ai/AiInsightsView';
import { SettingsView } from './components/settings/SettingsView';
import { NotificationBell } from './components/notifications/NotificationBell';
import { NotificationsView } from './components/notifications/NotificationsView';

import { Menu, AlertCircle, RefreshCw, CheckCircle2, X } from 'lucide-react';

function WorkspaceContent() {
  const {
    user,
    session,
    profile,
    profileError,
    loading: authLoading,
    authNotification,
    clearAuthNotification,
    isPasswordRecovery,
    signOut,
    refreshProfile,
    updateProfile,
    isSandboxAuth,
  } = useAuth();

  // Navigation State
  const [currentView, setCurrentView] = useState<WorkspaceView>(() => {
    if (typeof window !== 'undefined') {
      const viewParam = new URLSearchParams(window.location.search).get('view');
      if (viewParam === 'notifications') return 'notifications';
    }
    return 'overview';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Modals
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signup');
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Core Data States
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [emergencyFund, setEmergencyFund] = useState<EmergencyFund | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences | null>(null);
  const [dataInitialized, setDataInitialized] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const isEvaluatingAlertsRef = useRef(false);

  // Currency
  const currencySymbol = useMemo(() => {
    const code = profile?.currency || 'INR';
    return SUPPORTED_CURRENCIES[code]?.symbol || '₹';
  }, [profile?.currency]);

  // Guaranteed non-null Profile so child views never throw on null profile
  const activeProfile: Profile = useMemo(
    () =>
      profile || {
        id: user?.id || 'guest',
        display_name:
          (user?.user_metadata?.display_name as string) ||
          (user?.user_metadata?.full_name as string) ||
          (user?.user_metadata?.name as string) ||
          user?.email?.split('@')[0] ||
          'Arthverse User',
        full_name: null,
        currency: 'INR',
        income_pattern: 'irregular',
        starting_balance: isSandboxAuth ? 15000 : 0,
        expected_next_income_date: isSandboxAuth
          ? new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
          : null,
        expected_next_income_amount: isSandboxAuth ? 10000 : 0,
        preferred_monthly_budget: isSandboxAuth ? 12000 : 0,
        onboarding_completed: true,
      },
    [profile, user, isSandboxAuth]
  );

  // Load all user records from database
  const loadUserData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setDbError(null);

    const currentMonth = new Date().toISOString().substring(0, 7);

    try {
      const [txRes, catRes, bgRes, sgRes, efRes, billRes, notifRes, notifPrefRes] =
        await Promise.all([
          db.getTransactions(user.id),
          db.getCategories(user.id),
          db.getBudgets(user.id, currentMonth),
          db.getSavingsGoals(user.id),
          db.getEmergencyFund(user.id),
          db.getBills(user.id),
          db.getNotifications(user.id),
          db.getNotificationPreferences(user.id),
        ]);

      const firstError =
        txRes.error ||
        catRes.error ||
        bgRes.error ||
        sgRes.error ||
        efRes.error ||
        billRes.error;
      if (firstError) {
        setDbError(firstError);
      }
      setTransactions(txRes.data || []);
      setCategories(catRes.data || []);
      setBudgets(bgRes.data || []);
      setSavingsGoals(sgRes.data || []);
      setEmergencyFund(efRes.data);
      setBills(billRes.data || []);
      setNotifications(notifRes.data || []);
      setNotificationPrefs(notifPrefRes.data || getDefaultNotificationPreferences(user.id));
      setDataInitialized(true);
    } catch (err: any) {
      console.error('Error loading database records:', err);
      setDbError(err.message || 'Failed to sync with database');
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      setIsAuthModalOpen(false);
      loadUserData();
    } else {
      setTransactions([]);
      setCategories([]);
      setBudgets([]);
      setSavingsGoals([]);
      setEmergencyFund(null);
      setBills([]);
      setNotifications([]);
      setNotificationPrefs(null);
      setDataInitialized(false);
    }
  }, [user, loadUserData]);

  // Listen for Service Worker notification click navigation events
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'ARTHVERSE_NAVIGATE' && event.data?.view === 'notifications') {
        setCurrentView('notifications');
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  useEffect(() => {
    if (!user && authNotification?.openMode) {
      setAuthModalMode(authNotification.openMode);
      setIsAuthModalOpen(true);
    }
  }, [user, authNotification]);

  // Money Runway Computation
  const runway = useMemo(() => {
    return calculateRunway(activeProfile, transactions, bills);
  }, [activeProfile, transactions, bills]);

  const effectivePreferences = useMemo(
    () => notificationPrefs || getDefaultNotificationPreferences(user?.id || 'guest'),
    [notificationPrefs, user?.id]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const evaluateAndSyncAlerts = useCallback(async () => {
    if (!user || !dataInitialized || isEvaluatingAlertsRef.current) return;
    isEvaluatingAlertsRef.current = true;
    try {
      const evaluation = evaluateFinancialAlerts({
        profile: activeProfile,
        transactions,
        budgets,
        bills,
        runway,
        preferences: effectivePreferences,
        existingNotifications: notifications,
        currencySymbol,
      });

      const stateChanged =
        JSON.stringify(evaluation.nextAlertState) !==
        JSON.stringify(effectivePreferences.alert_state || {});

      if (
        evaluation.toInsert.length > 0 ||
        evaluation.toUpdate.length > 0 ||
        stateChanged
      ) {
        if (evaluation.toInsert.length > 0 || evaluation.toUpdate.length > 0) {
          await db.syncEvaluatedAlerts(
            user.id,
            evaluation.toInsert,
            evaluation.toUpdate
          );
        }

        if (stateChanged) {
          const prefRes = await db.updateNotificationPreferences(user.id, {
            alert_state: evaluation.nextAlertState,
          });
          if (prefRes.data) {
            setNotificationPrefs(prefRes.data);
          }
        }

        if (evaluation.toInsert.length > 0 || evaluation.toUpdate.length > 0) {
          const refreshed = await db.getNotifications(user.id);
          if (refreshed.data) {
            setNotifications(refreshed.data);
          }
        }

        // Dispatch optional server Web Push for highest-priority newly created alert
        if (
          evaluation.toInsert.length > 0 &&
          effectivePreferences.browser_push_enabled &&
          session?.access_token
        ) {
          const priorityRank = { critical: 3, warning: 2, info: 1 };
          const topAlert = [...evaluation.toInsert].sort(
            (a, b) => priorityRank[b.severity] - priorityRank[a.severity]
          )[0];
          void dispatchServerWebPush(session.access_token, {
            title: topAlert.title,
            body: topAlert.message,
            tag: topAlert.alert_key,
            url: '/?view=notifications',
          });
        }
      }
    } catch (err) {
      console.error('Failed to evaluate financial alerts:', err);
    } finally {
      isEvaluatingAlertsRef.current = false;
    }
  }, [
    user,
    dataInitialized,
    activeProfile,
    transactions,
    budgets,
    bills,
    runway,
    effectivePreferences,
    notifications,
    currencySymbol,
    session?.access_token,
  ]);

  // Re-evaluate alerts automatically whenever financial state or preferences update
  useEffect(() => {
    if (!user || !dataInitialized) return;
    void evaluateAndSyncAlerts();
  }, [
    user,
    dataInitialized,
    transactions,
    budgets,
    bills,
    activeProfile.starting_balance,
    activeProfile.preferred_monthly_budget,
    activeProfile.expected_next_income_date,
    activeProfile.expected_next_income_amount,
    effectivePreferences.low_balance_enabled,
    effectivePreferences.runway_warning_enabled,
    effectivePreferences.unusual_spending_enabled,
    effectivePreferences.budget_alert_enabled,
    effectivePreferences.upcoming_payment_enabled,
    effectivePreferences.negative_cash_flow_enabled,
    effectivePreferences.min_balance_threshold,
    effectivePreferences.runway_warning_days,
    effectivePreferences.upcoming_payment_days,
    effectivePreferences.frequency,
    effectivePreferences.budget_alert_thresholds,
  ]);

  // Notification Actions
  const handleMarkNotificationRead = async (id: string, isRead = true) => {
    if (!user) return;
    const res = await db.markNotificationRead(user.id, id, isRead);
    if (res.data) {
      const readAt = isRead ? new Date().toISOString() : null;
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: isRead, read_at: readAt } : n))
      );
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!user) return;
    const res = await db.markAllNotificationsRead(user.id);
    if (res.data) {
      const readAt = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.is_read ? n : { ...n, is_read: true, read_at: readAt }))
      );
    }
  };

  const handleDeleteNotification = async (id: string) => {
    if (!user) return;
    const res = await db.deleteNotification(user.id, id);
    if (res.data) {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }
  };

  const handleClearNotifications = async (mode: 'read' | 'all') => {
    if (!user) return;
    const res = await db.clearNotifications(user.id, mode);
    if (res.data) {
      setNotifications((prev) => (mode === 'all' ? [] : prev.filter((n) => !n.is_read)));
    }
  };

  const handleSaveNotificationPreferences = async (
    updates: Partial<NotificationPreferences>
  ): Promise<boolean> => {
    if (!user) return false;
    const res = await db.updateNotificationPreferences(user.id, updates);
    if (res.data) {
      setNotificationPrefs(res.data);
      return true;
    }
    return false;
  };

  const handleNavigateFromNotification = (view: string) => {
    const validViews: WorkspaceView[] = [
      'overview',
      'runway',
      'transactions',
      'budgets',
      'savings',
      'bills',
      'analytics',
      'ai',
      'notifications',
      'settings',
    ];
    if (validViews.includes(view as WorkspaceView)) {
      setCurrentView(view as WorkspaceView);
    }
  };

  // -------------------------------------------------------------
  // CRUD Action Handlers with Database Verification
  // -------------------------------------------------------------

  // Transactions
  const handleSaveTransaction = async (
    txData: Omit<Transaction, 'id' | 'user_id' | 'created_at'>,
    id?: string
  ): Promise<boolean> => {
    if (!user) return false;
    let success = false;
    if (id) {
      const res = await db.updateTransaction(user.id, id, txData);
      if (res.data) {
        setTransactions((prev) => prev.map((t) => (t.id === id ? res.data! : t)));
        success = true;
      }
    } else {
      const res = await db.createTransaction(user.id, txData);
      if (res.data) {
        setTransactions((prev) => [res.data!, ...prev]);
        success = true;
      }
    }
    return success;
  };

  const handleDeleteTransaction = async (id: string): Promise<boolean> => {
    if (!user) return false;
    const res = await db.deleteTransaction(user.id, id);
    if (res.data) {
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      return true;
    }
    return false;
  };

  const handleCreateCategory = async (
    catData: Omit<Category, 'id' | 'user_id' | 'created_at'>
  ): Promise<Category | null> => {
    if (!user) return null;
    const res = await db.createCategory(user.id, catData);
    if (res.data) {
      setCategories((prev) => [...prev, res.data!]);
      return res.data;
    }
    return null;
  };

  // Budgets
  const handleSaveBudget = async (
    bgData: Omit<Budget, 'id' | 'user_id' | 'created_at'>,
    id?: string
  ): Promise<boolean> => {
    if (!user) return false;
    if (id) {
      const res = await db.updateBudget(user.id, id, bgData);
      if (res.data) {
        setBudgets((prev) => prev.map((b) => (b.id === id ? res.data! : b)));
        return true;
      }
    } else {
      const res = await db.createBudget(user.id, bgData);
      if (res.data) {
        setBudgets((prev) => [...prev, res.data!]);
        return true;
      }
    }
    return false;
  };

  const handleDeleteBudget = async (id: string, month: string): Promise<boolean> => {
    if (!user) return false;
    const res = await db.deleteBudget(user.id, id, month);
    if (res.data) {
      setBudgets((prev) => prev.filter((b) => b.id !== id));
      return true;
    }
    return false;
  };

  // Savings Goals
  const handleSaveGoal = async (
    gData: Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>,
    id?: string
  ): Promise<boolean> => {
    if (!user) return false;
    if (id) {
      const res = await db.updateSavingsGoal(user.id, id, gData);
      if (res.data) {
        setSavingsGoals((prev) => prev.map((g) => (g.id === id ? res.data! : g)));
        return true;
      }
    } else {
      const res = await db.createSavingsGoal(user.id, gData);
      if (res.data) {
        setSavingsGoals((prev) => [res.data!, ...prev]);
        return true;
      }
    }
    return false;
  };

  const handleDeleteGoal = async (id: string): Promise<boolean> => {
    if (!user) return false;
    const res = await db.deleteSavingsGoal(user.id, id);
    if (res.data) {
      setSavingsGoals((prev) => prev.filter((g) => g.id !== id));
      return true;
    }
    return false;
  };

  const handleContributeGoal = async (id: string, addition: number): Promise<boolean> => {
    if (!user) return false;
    const goal = savingsGoals.find((g) => g.id === id);
    if (!goal) return false;
    const newCurrent = Number(goal.current_amount) + addition;
    const res = await db.updateSavingsGoal(user.id, id, { current_amount: newCurrent });
    if (res.data) {
      setSavingsGoals((prev) => prev.map((g) => (g.id === id ? res.data! : g)));
      return true;
    }
    return false;
  };

  const handleUpdateEmergencyFund = async (
    target: number,
    current: number,
    months: number
  ): Promise<boolean> => {
    if (!user) return false;
    const res = await db.updateEmergencyFund(user.id, {
      target_amount: target,
      current_amount: current,
      months_coverage: months,
    });
    if (res.data) {
      setEmergencyFund(res.data);
      return true;
    }
    return false;
  };

  // Bills
  const handleSaveBill = async (
    billData: Omit<Bill, 'id' | 'user_id' | 'created_at'>,
    id?: string
  ): Promise<boolean> => {
    if (!user) return false;
    if (id) {
      const res = await db.updateBill(user.id, id, billData);
      if (res.data) {
        setBills((prev) => prev.map((b) => (b.id === id ? res.data! : b)));
        return true;
      }
    } else {
      const res = await db.createBill(user.id, billData);
      if (res.data) {
        setBills((prev) => [...prev, res.data!]);
        return true;
      }
    }
    return false;
  };

  const handleDeleteBill = async (id: string): Promise<boolean> => {
    if (!user) return false;
    const res = await db.deleteBill(user.id, id);
    if (res.data) {
      setBills((prev) => prev.filter((b) => b.id !== id));
      return true;
    }
    return false;
  };

  const handleMarkBillPaid = async (bill: Bill, recordAsExpense: boolean): Promise<boolean> => {
    if (!user) return false;
    const updatedRes = await db.updateBill(user.id, bill.id, { status: 'paid' });
    if (updatedRes.data) {
      setBills((prev) => prev.map((b) => (b.id === bill.id ? updatedRes.data! : b)));

      if (recordAsExpense) {
        const normalizedBillCategory = bill.category.trim().toLowerCase();
        const matchedCategory = categories.find(
          (c) =>
            c.type === 'expense' &&
            c.name.trim().toLowerCase() === normalizedBillCategory
        );
        await handleSaveTransaction({
          title: `Bill: ${bill.title}`,
          amount: Number(bill.amount),
          type: 'expense',
          category: matchedCategory ? matchedCategory.name : bill.category,
          category_id: matchedCategory ? matchedCategory.id : null,
          date: new Date().toISOString().split('T')[0],
          payment_method: 'UPI',
          description: `Settled bill obligation`,
          tags: ['bill-paid'],
        });
      }
      return true;
    }
    return false;
  };

  // Expected Income Quick Update from Runway View
  const handleUpdateExpectedIncome = async (date: string, amount: number) => {
    if (!user) return;
    await updateProfile({
      expected_next_income_date: date || null,
      expected_next_income_amount: amount,
    });
  };

  // If auth is loading, render crisp spinner
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center text-gray-500">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border border-gray-200 bg-white rounded-xl flex items-center justify-center shadow-xs">
            <RefreshCw className="w-4 h-4 animate-spin text-[#164E37]" />
          </div>
          <span className="text-xs font-medium text-gray-600">Loading ARTHVERSE...</span>
        </div>
      </div>
    );
  }

  // Handle Supabase password recovery flow BEFORE entering dashboard or landing page
  if (isPasswordRecovery) {
    return (
      <ResetPasswordView
        onReturnToSignIn={() => {
          setAuthModalMode('signin');
          setIsAuthModalOpen(true);
        }}
      />
    );
  }

  // If user is unauthenticated, render the public Landing Page
  if (!user) {
    return (
      <>
        <Navbar
          onOpenAuth={(mode) => {
            setAuthModalMode(mode || 'signup');
            setIsAuthModalOpen(true);
          }}
          onNavigateLandingSection={(secId) => {
            const el = document.getElementById(secId);
            el?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthModalMode(mode || 'signup');
            setIsAuthModalOpen(true);
          }}
          onOpenLegal={(type) => setLegalModalType(type)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          defaultMode={authModalMode}
          onOpenLegal={(type) => setLegalModalType(type)}
        />
        <LegalModal
          isOpen={Boolean(legalModalType)}
          onClose={() => setLegalModalType(null)}
          type={legalModalType || 'privacy'}
        />
      </>
    );
  }

  // If user is authenticated, render workspace
  const showOnboarding = profile && !profile.onboarding_completed;

  const viewTitles: Record<WorkspaceView, string> = {
    overview: 'Dashboard',
    runway: 'Money Runway',
    transactions: 'Transactions',
    budgets: 'Budgets',
    savings: 'Savings & Goals',
    bills: 'Bills & Obligations',
    analytics: 'Analytics',
    ai: 'AI Insights',
    notifications: 'Notifications',
    settings: 'Settings',
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#111827] flex flex-col lg:flex-row selection:bg-[#164E37]/15">
      {/* Sidebar for Desktop & Mobile Overlay */}
      <Sidebar
        currentView={currentView}
        onSelectView={setCurrentView}
        onQuickAddTransaction={() => {
          setEditingTx(null);
          setIsTxModalOpen(true);
        }}
        onRequestSignOut={() => {
          setMobileSidebarOpen(false);
          setIsLogoutModalOpen(true);
        }}
        unreadNotificationCount={unreadNotificationCount}
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header Bar */}
        <header className="lg:hidden h-14 bg-white border-b border-gray-200 px-4 flex items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-gray-900 tracking-tight">ARTHVERSE</span>
              <span className="text-gray-300">/</span>
              <span className="text-xs font-semibold text-[#164E37]">{viewTitles[currentView]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onDelete={handleDeleteNotification}
              onClearRead={() => handleClearNotifications('read')}
              onNavigateView={handleNavigateFromNotification}
            />
            <button
              onClick={() => {
                setEditingTx(null);
                setIsTxModalOpen(true);
              }}
              className="px-2.5 py-1.5 bg-[#164E37] text-white text-xs font-semibold rounded-lg hover:bg-[#113E2C] transition-colors cursor-pointer"
            >
              + Add
            </button>
          </div>
        </header>

        {/* Desktop Top Header Bar */}
        <header className="hidden lg:flex h-16 bg-white border-b border-gray-200/80 px-8 items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-400 font-medium">ARTHVERSE</span>
            <span className="text-gray-300">/</span>
            <h1 className="text-sm font-semibold text-gray-900 m-0">{viewTitles[currentView]}</h1>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Actions */}
            <button
              onClick={() => {
                setEditingTx(null);
                setIsTxModalOpen(true);
              }}
              className="px-3.5 py-1.5 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <span>+ Add Transaction</span>
            </button>

            <NotificationBell
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onDelete={handleDeleteNotification}
              onClearRead={() => handleClearNotifications('read')}
              onNavigateView={handleNavigateFromNotification}
            />

            {/* Profile Avatar / Quick Link */}
            <div className="flex items-center gap-2.5 pl-3 border-l border-gray-200">
              <div className="w-8 h-8 rounded-full bg-[#EBF4EE] text-[#164E37] border border-[#C8E1D3] flex items-center justify-center text-xs font-bold">
                {(
                  profile?.display_name ||
                  (user?.user_metadata?.full_name as string) ||
                  (user?.user_metadata?.name as string) ||
                  user?.email ||
                  'A'
                )[0].toUpperCase()}
              </div>
              <span className="text-xs font-semibold text-gray-800">
                {profile?.display_name ||
                  (user?.user_metadata?.full_name as string) ||
                  (user?.user_metadata?.name as string) ||
                  user?.email?.split('@')[0] ||
                  'Arthverse User'}
              </span>
            </div>
          </div>
        </header>

        {/* Email Verification Success Banner */}
        {authNotification && (
          <div
            className={`mx-4 sm:mx-8 mt-4 p-3 text-xs rounded-xl flex items-center justify-between gap-3 border ${
              authNotification.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {authNotification.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              )}
              <span className="font-medium">{authNotification.message}</span>
            </div>
            <button
              onClick={clearAuthNotification}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Global DB / Profile Error Alert if present */}
        {(dbError || profileError) && (
          <div className="mx-4 sm:mx-8 mt-4 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{profileError || dbError}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => {
                  refreshProfile();
                  loadUserData();
                }}
                className="text-xs font-semibold text-[#164E37] hover:underline cursor-pointer"
              >
                Retry Sync
              </button>
            </div>
          </div>
        )}

        {/* Viewport Router Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {currentView === 'overview' && (
            <DashboardOverview
              profile={activeProfile}
              transactions={transactions}
              budgets={budgets}
              savingsGoals={savingsGoals}
              emergencyFund={emergencyFund}
              bills={bills}
              runway={runway}
              currencySymbol={currencySymbol}
              onNavigate={setCurrentView}
              onQuickAddTransaction={() => {
                setEditingTx(null);
                setIsTxModalOpen(true);
              }}
              onMarkBillPaid={handleMarkBillPaid}
            />
          )}

          {currentView === 'runway' && (
            <RunwayView
              runway={runway}
              profile={activeProfile}
              transactions={transactions}
              bills={bills}
              currencySymbol={currencySymbol}
              onUpdateExpectedIncome={handleUpdateExpectedIncome}
            />
          )}

          {currentView === 'transactions' && (
            <TransactionList
              transactions={transactions}
              categories={categories}
              currencySymbol={currencySymbol}
              onAddTransaction={() => {
                setEditingTx(null);
                setIsTxModalOpen(true);
              }}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setIsTxModalOpen(true);
              }}
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {currentView === 'budgets' && (
            <BudgetView
              budgets={budgets}
              categories={categories}
              transactions={transactions}
              currencySymbol={currencySymbol}
              onSaveBudget={handleSaveBudget}
              onDeleteBudget={handleDeleteBudget}
            />
          )}

          {currentView === 'savings' && (
            <SavingsView
              goals={savingsGoals}
              emergencyFund={emergencyFund}
              currencySymbol={currencySymbol}
              onSaveGoal={handleSaveGoal}
              onDeleteGoal={handleDeleteGoal}
              onContributeGoal={handleContributeGoal}
              onUpdateEmergencyFund={handleUpdateEmergencyFund}
            />
          )}

          {currentView === 'bills' && (
            <BillsView
              bills={bills}
              categories={categories}
              currencySymbol={currencySymbol}
              onSaveBill={handleSaveBill}
              onDeleteBill={handleDeleteBill}
              onMarkPaid={handleMarkBillPaid}
            />
          )}

          {currentView === 'analytics' && (
            <AnalyticsView
              userId={user.id}
              profile={activeProfile}
              transactions={transactions}
              categories={categories}
              budgets={budgets}
              savingsGoals={savingsGoals}
              emergencyFund={emergencyFund}
              currencySymbol={currencySymbol}
            />
          )}

          {currentView === 'ai' && (
            <AiInsightsView
              runway={runway}
              transactions={transactions}
              bills={bills}
              categories={categories}
              currencySymbol={currencySymbol}
            />
          )}

          {currentView === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              preferences={effectivePreferences}
              loading={loadingData && !dataInitialized}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onDelete={handleDeleteNotification}
              onClearRead={() => handleClearNotifications('read')}
              onClearAll={() => handleClearNotifications('all')}
              onReevaluate={evaluateAndSyncAlerts}
              onNavigateView={handleNavigateFromNotification}
            />
          )}

          {currentView === 'settings' && (
            <SettingsView
              currencySymbol={currencySymbol}
              notificationPreferences={effectivePreferences}
              onSaveNotificationPreferences={handleSaveNotificationPreferences}
              onOpenLegal={(type) => setLegalModalType(type)}
            />
          )}
        </main>
      </div>

      {/* Transaction Modal (Add / Edit) */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
        categories={categories}
        onCreateCategory={handleCreateCategory}
        initialTransaction={editingTx}
        currencySymbol={currencySymbol}
      />

      {/* Legal Modals */}
      <LegalModal
        isOpen={Boolean(legalModalType)}
        onClose={() => setLegalModalType(null)}
        type={legalModalType || 'privacy'}
      />

      {/* First-time Onboarding Modal */}
      {showOnboarding && (
        <OnboardingModal
          isOpen={true}
          onComplete={() => {
            refreshProfile();
            loadUserData();
          }}
        />
      )}

      {/* Logout Confirmation Dialog */}
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onCancel={() => setIsLogoutModalOpen(false)}
        onConfirmLogout={signOut}
        onSuccess={() => {
          setIsLogoutModalOpen(false);
          setAuthModalMode('signin');
          setIsAuthModalOpen(true);
        }}
      />
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ARTHVERSE UI error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center p-6 text-gray-900">
          <div className="max-w-md w-full bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4 text-center">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-gray-900">Something went wrong</h2>
              <p className="text-xs text-gray-500">
                {this.state.errorMessage || 'An unexpected error interrupted this view.'}
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
            >
              Reload ARTHVERSE
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <WorkspaceContent />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
