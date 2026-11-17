import { getSupabaseClient, isSupabaseConfigured, isMissingTableError } from './supabase';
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
  PushSubscriptionRecord,
} from '../types/database';
import { AlertCandidate, getDefaultNotificationPreferences } from './alerts';

export interface DbResult<T> {
  data: T | null;
  error: string | null;
  source: 'supabase' | 'sandbox';
}

export interface ProfileSeedMetadata {
  email?: string | null;
  fullName?: string | null;
  displayName?: string | null;
}

const SANDBOX_KEY_PREFIX = 'arthverse_sandbox_';
const SCHEMA_MISSING_MSG =
  'Database service is temporarily unavailable. Please try again later or contact support.';

export function isSandboxUserId(userId?: string | null): boolean {
  return Boolean(userId && userId.startsWith('sandbox_usr_'));
}

function shouldUseSupabase(userId?: string): boolean {
  if (isSandboxUserId(userId)) return false;
  return Boolean(getSupabaseClient() && isSupabaseConfigured());
}

function getSandboxItem<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const val = localStorage.getItem(SANDBOX_KEY_PREFIX + key);
    return val ? JSON.parse(val) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function setSandboxItem<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SANDBOX_KEY_PREFIX + key, JSON.stringify(value));
  } catch (err) {
    console.error('Failed to save to sandbox storage:', err);
  }
}

// Default Seed Categories
export const DEFAULT_CATEGORIES: Omit<Category, 'id' | 'user_id'>[] = [
  { name: 'Food & Dining', type: 'expense', icon: 'Utensils', color: '#f97316', is_default: true },
  { name: 'Travel & Transit', type: 'expense', icon: 'Bus', color: '#3b82f6', is_default: true },
  { name: 'Education & Books', type: 'expense', icon: 'GraduationCap', color: '#8b5cf6', is_default: true },
  { name: 'Hostel & Rent', type: 'expense', icon: 'Home', color: '#ef4444', is_default: true },
  { name: 'Shopping', type: 'expense', icon: 'ShoppingBag', color: '#ec4899', is_default: true },
  { name: 'Entertainment', type: 'expense', icon: 'Film', color: '#eab308', is_default: true },
  { name: 'Health & Fitness', type: 'expense', icon: 'HeartPulse', color: '#06b6d4', is_default: true },
  { name: 'Subscriptions', type: 'expense', icon: 'Smartphone', color: '#6366f1', is_default: true },
  { name: 'Personal Care', type: 'expense', icon: 'Sparkles', color: '#14b8a6', is_default: true },
  { name: 'Miscellaneous', type: 'expense', icon: 'MoreHorizontal', color: '#64748b', is_default: true },
  { name: 'Pocket Money', type: 'income', icon: 'Wallet', color: '#10b981', is_default: true },
  { name: 'Freelance & Gigs', type: 'income', icon: 'Briefcase', color: '#059669', is_default: true },
  { name: 'Scholarship & Stipend', type: 'income', icon: 'Award', color: '#047857', is_default: true },
  { name: 'Salary', type: 'income', icon: 'CreditCard', color: '#065f46', is_default: true },
];

export const db = {
  // -------------------------------------------------------------
  // PROFILES
  // -------------------------------------------------------------
  async getProfile(userId: string, seedMeta?: ProfileSeedMetadata): Promise<DbResult<Profile>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      if (data) {
        return { data, error: null, source: 'supabase' };
      }

      // Profile row is missing for a real authenticated Supabase user.
      // Provision safely & idempotently (ignoreDuplicates prevents overwriting an existing row).
      const derivedFullName = seedMeta?.fullName?.trim() || null;
      const derivedDisplayName =
        seedMeta?.displayName?.trim() ||
        derivedFullName ||
        (seedMeta?.email ? seedMeta.email.split('@')[0] : '') ||
        'Arthverse User';

      const initialProfilePayload = {
        id: userId,
        display_name: derivedDisplayName,
        full_name: derivedFullName,
        currency: 'INR',
        income_pattern: 'irregular',
        starting_balance: 0,
        expected_next_income_date: null,
        expected_next_income_amount: 0,
        preferred_monthly_budget: 0,
        onboarding_completed: false,
      };

      const { error: provisionErr } = await client
        .from('profiles')
        .upsert(initialProfilePayload, { onConflict: 'id', ignoreDuplicates: true });

      if (provisionErr && provisionErr.code !== '23505') {
        return {
          data: null,
          error: isMissingTableError(provisionErr) ? SCHEMA_MISSING_MSG : provisionErr.message,
          source: 'supabase',
        };
      }

      const { data: provisioned, error: refetchErr } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (refetchErr) {
        return {
          data: null,
          error: isMissingTableError(refetchErr) ? SCHEMA_MISSING_MSG : refetchErr.message,
          source: 'supabase',
        };
      }

      if (provisioned) {
        return { data: provisioned, error: null, source: 'supabase' };
      }

      return {
        data: null,
        error: 'Unable to load or initialize your user profile in Supabase.',
        source: 'supabase',
      };
    }

    // Genuine Sandbox / Demo Fallback
    const profile = getSandboxItem<Profile>(`profile_${userId}`, {
      id: userId,
      display_name: 'Student User',
      full_name: '',
      currency: 'INR',
      income_pattern: 'irregular',
      starting_balance: 15000,
      expected_next_income_date: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
      expected_next_income_amount: 10000,
      preferred_monthly_budget: 12000,
      onboarding_completed: true,
    });
    return { data: profile, error: null, source: 'sandbox' };
  },

  async updateProfile(userId: string, updates: Partial<Profile>): Promise<DbResult<Profile>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const payload = {
        ...updates,
        id: userId,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await client
        .from('profiles')
        .upsert(payload)
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    // Sandbox
    const existing = getSandboxItem<Profile>(`profile_${userId}`, {
      id: userId,
      display_name: 'Student User',
      full_name: '',
      currency: 'INR',
      income_pattern: 'irregular',
      starting_balance: 15000,
      expected_next_income_date: null,
      expected_next_income_amount: 0,
      preferred_monthly_budget: 12000,
      onboarding_completed: true,
    });
    const updated = { ...existing, ...updates, updated_at: new Date().toISOString() };
    setSandboxItem(`profile_${userId}`, updated);
    return { data: updated, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // CATEGORIES
  // -------------------------------------------------------------
  async getCategories(userId: string): Promise<DbResult<Category[]>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('categories')
        .select('*')
        .eq('user_id', userId)
        .order('name');

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }

      if (data && data.length > 0) {
        return { data, error: null, source: 'supabase' };
      }

      // Categories are empty for an authenticated Supabase user: idempotently seed real Supabase rows.
      const seedRows = DEFAULT_CATEGORIES.map((c) => ({
        ...c,
        user_id: userId,
      }));
      const { error: seedErr } = await client.from('categories').insert(seedRows);
      if (seedErr && seedErr.code !== '23505') {
        return {
          data: [],
          error: isMissingTableError(seedErr) ? SCHEMA_MISSING_MSG : seedErr.message,
          source: 'supabase',
        };
      }

      const { data: seededCats, error: refetchErr } = await client
        .from('categories')
        .select('*')
        .eq('user_id', userId)
        .order('name');

      if (refetchErr) {
        return {
          data: [],
          error: isMissingTableError(refetchErr) ? SCHEMA_MISSING_MSG : refetchErr.message,
          source: 'supabase',
        };
      }

      return { data: seededCats || [], error: null, source: 'supabase' };
    }

    // Sandbox
    let categories = getSandboxItem<Category[]>(`categories_${userId}`, []);
    if (categories.length === 0) {
      categories = DEFAULT_CATEGORIES.map((c, index) => ({
        ...c,
        id: `cat-${index + 1}`,
        user_id: userId,
        created_at: new Date().toISOString(),
      }));
      setSandboxItem(`categories_${userId}`, categories);
    }
    return { data: categories, error: null, source: 'sandbox' };
  },

  async createCategory(userId: string, category: Omit<Category, 'id' | 'user_id' | 'created_at'>): Promise<DbResult<Category>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('categories')
        .insert([{ ...category, user_id: userId }])
        .select('*')
        .single();

      if (error) {
        if (!isMissingTableError(error)) {
          return { data: null, error: error.message, source: 'supabase' };
        }
      } else {
        return { data, error: null, source: 'supabase' };
      }
    }

    const current = getSandboxItem<Category[]>(`categories_${userId}`, []);
    const newCat: Category = {
      ...category,
      id: `cat-${Date.now()}`,
      user_id: userId,
      created_at: new Date().toISOString(),
    };
    current.push(newCat);
    setSandboxItem(`categories_${userId}`, current);
    return { data: newCat, error: null, source: 'sandbox' };
  },

  async deleteCategory(userId: string, categoryId: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('categories')
        .delete()
        .eq('id', categoryId)
        .eq('user_id', userId);

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Category[]>(`categories_${userId}`, []);
    const filtered = current.filter(c => c.id !== categoryId);
    setSandboxItem(`categories_${userId}`, filtered);
    return { data: true, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // TRANSACTIONS
  // -------------------------------------------------------------
  async getTransactions(userId: string): Promise<DbResult<Transaction[]>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .order('date', { ascending: false });

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: data || [], error: null, source: 'supabase' };
    }

    // Initial Sandbox Transactions
    let transactions = getSandboxItem<Transaction[]>(`transactions_${userId}`, []);
    if (transactions.length === 0) {
      const now = new Date();
      const d = (daysAgo: number) => {
        const dt = new Date(now);
        dt.setDate(dt.getDate() - daysAgo);
        return dt.toISOString().split('T')[0];
      };

      transactions = [
        {
          id: 'tx-1',
          user_id: userId,
          title: 'Monthly Pocket Money',
          amount: 10000,
          type: 'income',
          category: 'Pocket Money',
          date: d(12),
          payment_method: 'UPI',
          description: 'Received from parents for semester expenses',
          tags: ['parents', 'stipend'],
        },
        {
          id: 'tx-2',
          user_id: userId,
          title: 'Freelance Web Design Gig',
          amount: 6500,
          type: 'income',
          category: 'Freelance & Gigs',
          date: d(5),
          payment_method: 'Bank Transfer',
          description: 'Landing page UI design for campus startup',
          tags: ['gig', 'freelance'],
        },
        {
          id: 'tx-3',
          user_id: userId,
          title: 'Campus Canteen & Groceries',
          amount: 850,
          type: 'expense',
          category: 'Food & Dining',
          date: d(2),
          payment_method: 'UPI',
          description: 'Weekly canteen lunch & snacks',
          tags: ['food'],
        },
        {
          id: 'tx-4',
          user_id: userId,
          title: 'Metro Smart Card Recharge',
          amount: 500,
          type: 'expense',
          category: 'Travel & Transit',
          date: d(3),
          payment_method: 'UPI',
          description: 'Monthly metro pass top-up',
          tags: ['travel'],
        },
        {
          id: 'tx-5',
          user_id: userId,
          title: 'Algorithms Textbook & Printouts',
          amount: 1200,
          type: 'expense',
          category: 'Education & Books',
          date: d(8),
          payment_method: 'Debit Card',
          description: 'CS textbook and course lab reader',
          tags: ['college', 'academics'],
        },
        {
          id: 'tx-6',
          user_id: userId,
          title: 'Spotify Student Subscription',
          amount: 59,
          type: 'expense',
          category: 'Subscriptions',
          date: d(10),
          payment_method: 'Credit Card',
          description: 'Monthly music streaming',
          tags: ['subscriptions'],
        },
      ];
      setSandboxItem(`transactions_${userId}`, transactions);
    }
    return { data: transactions, error: null, source: 'sandbox' };
  },

  async createTransaction(userId: string, tx: Omit<Transaction, 'id' | 'user_id' | 'created_at'>): Promise<DbResult<Transaction>> {
    const client = getSupabaseClient();
    const isUuid = (val: unknown): val is string =>
      typeof val === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());

    if (client && shouldUseSupabase(userId)) {
      let resolvedCategoryId: string | null = null;
      let resolvedCategoryName = tx.category;

      if (isUuid(tx.category_id)) {
        const { data: catRow, error: catError } = await client
          .from('categories')
          .select('id, name, type, user_id')
          .eq('id', tx.category_id.trim())
          .eq('user_id', userId)
          .maybeSingle();

        if (catError) {
          if (!isMissingTableError(catError)) {
            return { data: null, error: catError.message, source: 'supabase' };
          }
        } else if (catRow && catRow.user_id === userId && catRow.type === tx.type) {
          resolvedCategoryId = catRow.id;
          resolvedCategoryName = tx.category?.trim() || catRow.name;
        }
      } else if (tx.category_id === undefined && tx.category?.trim()) {
        const { data: userCats, error: listErr } = await client
          .from('categories')
          .select('id, name, type, user_id')
          .eq('user_id', userId)
          .eq('type', tx.type);

        if (!listErr && userCats) {
          const targetName = tx.category.trim().toLowerCase();
          const matched = userCats.find((c) => c.name.trim().toLowerCase() === targetName);
          if (matched) {
            resolvedCategoryId = matched.id;
            resolvedCategoryName = matched.name;
          }
        }
      }

      const insertPayload = {
        ...tx,
        category: resolvedCategoryName,
        category_id: resolvedCategoryId,
        user_id: userId,
      };

      const { data, error } = await client
        .from('transactions')
        .insert([insertPayload])
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const sandboxCats = getSandboxItem<Category[]>(`categories_${userId}`, []);
    let sandboxCategoryId: string | null = null;
    if (typeof tx.category_id === 'string' && tx.category_id.trim()) {
      const matched = sandboxCats.find(
        (c) => c.id === tx.category_id && c.user_id === userId && c.type === tx.type
      );
      sandboxCategoryId = matched ? matched.id : null;
    } else if (tx.category_id === undefined && tx.category?.trim()) {
      const targetName = tx.category.trim().toLowerCase();
      const matched = sandboxCats.find(
        (c) => c.user_id === userId && c.type === tx.type && c.name.trim().toLowerCase() === targetName
      );
      sandboxCategoryId = matched ? matched.id : null;
    }

    const current = getSandboxItem<Transaction[]>(`transactions_${userId}`, []);
    const newTx: Transaction = {
      ...tx,
      category_id: sandboxCategoryId,
      id: `tx-${Date.now()}`,
      user_id: userId,
      created_at: new Date().toISOString(),
    };
    current.unshift(newTx);
    setSandboxItem(`transactions_${userId}`, current);
    return { data: newTx, error: null, source: 'sandbox' };
  },

  async updateTransaction(userId: string, id: string, updates: Partial<Transaction>): Promise<DbResult<Transaction>> {
    const client = getSupabaseClient();
    const isUuid = (val: unknown): val is string =>
      typeof val === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());

    if (client && shouldUseSupabase(userId)) {
      const normalizedUpdates: Partial<Transaction> = { ...updates };
      delete normalizedUpdates.id;
      delete normalizedUpdates.user_id;

      let existingTx: { type: Transaction['type']; category_id: string | null } | null = null;
      const needsExistingType =
        (updates.category_id !== undefined && !updates.type) ||
        (updates.category_id === undefined && updates.type !== undefined);

      if (needsExistingType) {
        const { data: existingData, error: existingErr } = await client
          .from('transactions')
          .select('type, category_id')
          .eq('id', id)
          .eq('user_id', userId)
          .maybeSingle();

        if (existingErr) {
          if (!isMissingTableError(existingErr)) {
            return { data: null, error: existingErr.message, source: 'supabase' };
          }
        } else {
          existingTx = existingData;
        }
      }

      const effectiveType = updates.type || existingTx?.type;

      if (updates.category_id !== undefined) {
        if (isUuid(updates.category_id)) {
          const { data: catRow, error: catError } = await client
            .from('categories')
            .select('id, name, type, user_id')
            .eq('id', updates.category_id.trim())
            .eq('user_id', userId)
            .maybeSingle();

          if (catError) {
            if (!isMissingTableError(catError)) {
              return { data: null, error: catError.message, source: 'supabase' };
            }
            normalizedUpdates.category_id = null;
          } else if (
            catRow &&
            catRow.user_id === userId &&
            (!effectiveType || catRow.type === effectiveType)
          ) {
            normalizedUpdates.category_id = catRow.id;
            if (!normalizedUpdates.category?.trim()) {
              normalizedUpdates.category = catRow.name;
            }
          } else {
            normalizedUpdates.category_id = null;
          }
        } else {
          normalizedUpdates.category_id = null;
        }
      } else if (updates.type !== undefined && existingTx && existingTx.type !== updates.type) {
        normalizedUpdates.category_id = null;
      }

      const { data, error } = await client
        .from('transactions')
        .update(normalizedUpdates)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Transaction[]>(`transactions_${userId}`, []);
    const index = current.findIndex(t => t.id === id);
    if (index === -1) {
      return { data: null, error: 'Transaction not found', source: 'sandbox' };
    }

    const effectiveSandboxType = updates.type || current[index].type;
    const sandboxUpdates: Partial<Transaction> = { ...updates };
    if (updates.category_id !== undefined) {
      if (typeof updates.category_id === 'string' && updates.category_id.trim()) {
        const sandboxCats = getSandboxItem<Category[]>(`categories_${userId}`, []);
        const matched = sandboxCats.find(
          (c) => c.id === updates.category_id && c.user_id === userId && c.type === effectiveSandboxType
        );
        sandboxUpdates.category_id = matched ? matched.id : null;
      } else {
        sandboxUpdates.category_id = null;
      }
    } else if (updates.type !== undefined && current[index].type !== updates.type) {
      sandboxUpdates.category_id = null;
    }

    current[index] = { ...current[index], ...sandboxUpdates };
    setSandboxItem(`transactions_${userId}`, current);
    return { data: current[index], error: null, source: 'sandbox' };
  },

  async deleteTransaction(userId: string, id: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('transactions')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        return {
          data: false,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Transaction[]>(`transactions_${userId}`, []);
    const filtered = current.filter(t => t.id !== id);
    setSandboxItem(`transactions_${userId}`, filtered);
    return { data: true, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // BUDGETS
  // -------------------------------------------------------------
  async getBudgets(userId: string, month: string): Promise<DbResult<Budget[]>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('budgets')
        .select('*')
        .eq('user_id', userId)
        .eq('month', month);

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: data || [], error: null, source: 'supabase' };
    }

    let budgets = getSandboxItem<Budget[]>(`budgets_${userId}_${month}`, []);
    if (budgets.length === 0) {
      budgets = [
        {
          id: 'bg-1',
          user_id: userId,
          month,
          category: 'Overall',
          amount_limit: 12000,
          alert_threshold: 80,
        },
        {
          id: 'bg-2',
          user_id: userId,
          month,
          category: 'Food & Dining',
          amount_limit: 4500,
          alert_threshold: 85,
        },
        {
          id: 'bg-3',
          user_id: userId,
          month,
          category: 'Travel & Transit',
          amount_limit: 1500,
          alert_threshold: 75,
        },
        {
          id: 'bg-4',
          user_id: userId,
          month,
          category: 'Entertainment',
          amount_limit: 1800,
          alert_threshold: 80,
        },
      ];
      setSandboxItem(`budgets_${userId}_${month}`, budgets);
    }
    return { data: budgets, error: null, source: 'sandbox' };
  },

  async getBudgetsForMonths(userId: string, months: string[]): Promise<DbResult<Budget[]>> {
    const uniqueMonths = Array.from(new Set(months)).filter(Boolean);
    if (uniqueMonths.length === 0) {
      return { data: [], error: null, source: shouldUseSupabase(userId) ? 'supabase' : 'sandbox' };
    }

    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('budgets')
        .select('*')
        .eq('user_id', userId)
        .in('month', uniqueMonths);

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: data || [], error: null, source: 'supabase' };
    }

    // In sandbox mode, only return actually stored budgets (never fabricate defaults for unconfigured months)
    const collected: Budget[] = [];
    for (const m of uniqueMonths) {
      const stored = getSandboxItem<Budget[]>(`budgets_${userId}_${m}`, []);
      collected.push(...stored);
    }
    return { data: collected, error: null, source: 'sandbox' };
  },

  async createBudget(userId: string, budget: Omit<Budget, 'id' | 'user_id' | 'created_at'>): Promise<DbResult<Budget>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('budgets')
        .insert([{ ...budget, user_id: userId }])
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Budget[]>(`budgets_${userId}_${budget.month}`, []);
    const newBg: Budget = {
      ...budget,
      id: `bg-${Date.now()}`,
      user_id: userId,
      created_at: new Date().toISOString(),
    };
    current.push(newBg);
    setSandboxItem(`budgets_${userId}_${budget.month}`, current);
    return { data: newBg, error: null, source: 'sandbox' };
  },

  async updateBudget(userId: string, id: string, updates: Partial<Budget>): Promise<DbResult<Budget>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('budgets')
        .update(updates)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    // In sandbox, find in current month
    const month = updates.month || new Date().toISOString().substring(0, 7);
    const current = getSandboxItem<Budget[]>(`budgets_${userId}_${month}`, []);
    const idx = current.findIndex(b => b.id === id);
    if (idx !== -1) {
      current[idx] = { ...current[idx], ...updates };
      setSandboxItem(`budgets_${userId}_${month}`, current);
      return { data: current[idx], error: null, source: 'sandbox' };
    }
    return { data: null, error: 'Budget not found', source: 'sandbox' };
  },

  async deleteBudget(userId: string, id: string, month: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('budgets')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        return {
          data: false,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Budget[]>(`budgets_${userId}_${month}`, []);
    const filtered = current.filter(b => b.id !== id);
    setSandboxItem(`budgets_${userId}_${month}`, filtered);
    return { data: true, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // SAVINGS GOALS
  // -------------------------------------------------------------
  async getSavingsGoals(userId: string): Promise<DbResult<SavingsGoal[]>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('savings_goals')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: data || [], error: null, source: 'supabase' };
    }

    let goals = getSandboxItem<SavingsGoal[]>(`savings_${userId}`, []);
    if (goals.length === 0) {
      goals = [
        {
          id: 'sg-1',
          user_id: userId,
          title: 'Laptop Upgrade Fund',
          target_amount: 60000,
          current_amount: 22500,
          target_date: new Date(Date.now() + 120 * 86400000).toISOString().split('T')[0],
          category: 'Tech & Tools',
          notes: 'Saving for M-series development machine',
        },
        {
          id: 'sg-2',
          user_id: userId,
          title: 'Semester Break Goa Trip',
          target_amount: 15000,
          current_amount: 7800,
          target_date: new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0],
          category: 'Travel',
          notes: 'Hostel friends annual road trip',
        },
      ];
      setSandboxItem(`savings_${userId}`, goals);
    }
    return { data: goals, error: null, source: 'sandbox' };
  },

  async createSavingsGoal(userId: string, goal: Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>): Promise<DbResult<SavingsGoal>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('savings_goals')
        .insert([{ ...goal, user_id: userId }])
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<SavingsGoal[]>(`savings_${userId}`, []);
    const newGoal: SavingsGoal = {
      ...goal,
      id: `sg-${Date.now()}`,
      user_id: userId,
      created_at: new Date().toISOString(),
    };
    current.push(newGoal);
    setSandboxItem(`savings_${userId}`, current);
    return { data: newGoal, error: null, source: 'sandbox' };
  },

  async updateSavingsGoal(userId: string, id: string, updates: Partial<SavingsGoal>): Promise<DbResult<SavingsGoal>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('savings_goals')
        .update(updates)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<SavingsGoal[]>(`savings_${userId}`, []);
    const idx = current.findIndex(g => g.id === id);
    if (idx !== -1) {
      current[idx] = { ...current[idx], ...updates };
      setSandboxItem(`savings_${userId}`, current);
      return { data: current[idx], error: null, source: 'sandbox' };
    }
    return { data: null, error: 'Goal not found', source: 'sandbox' };
  },

  async deleteSavingsGoal(userId: string, id: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('savings_goals')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        return {
          data: false,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<SavingsGoal[]>(`savings_${userId}`, []);
    const filtered = current.filter(g => g.id !== id);
    setSandboxItem(`savings_${userId}`, filtered);
    return { data: true, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // EMERGENCY FUND
  // -------------------------------------------------------------
  async getEmergencyFund(userId: string): Promise<DbResult<EmergencyFund>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('emergency_fund')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: data || null, error: null, source: 'supabase' };
    }

    const fund = getSandboxItem<EmergencyFund>(`emergency_${userId}`, {
      id: `ef-${userId}`,
      user_id: userId,
      target_amount: 25000,
      current_amount: 11000,
      months_coverage: 3.0,
      updated_at: new Date().toISOString(),
    });
    return { data: fund, error: null, source: 'sandbox' };
  },

  async updateEmergencyFund(userId: string, updates: Partial<EmergencyFund>): Promise<DbResult<EmergencyFund>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const payload = {
        ...updates,
        user_id: userId,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await client
        .from('emergency_fund')
        .upsert(payload, { onConflict: 'user_id' })
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<EmergencyFund>(`emergency_${userId}`, {
      id: `ef-${userId}`,
      user_id: userId,
      target_amount: 25000,
      current_amount: 11000,
      months_coverage: 3.0,
      updated_at: new Date().toISOString(),
    });
    const updated = { ...current, ...updates, updated_at: new Date().toISOString() };
    setSandboxItem(`emergency_${userId}`, updated);
    return { data: updated, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // BILLS & REMINDERS
  // -------------------------------------------------------------
  async getBills(userId: string): Promise<DbResult<Bill[]>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('bills')
        .select('*')
        .eq('user_id', userId)
        .order('due_date', { ascending: true });

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: data || [], error: null, source: 'supabase' };
    }

    let bills = getSandboxItem<Bill[]>(`bills_${userId}`, []);
    if (bills.length === 0) {
      const now = new Date();
      const inDays = (n: number) => {
        const d = new Date(now);
        d.setDate(d.getDate() + n);
        return d.toISOString().split('T')[0];
      };

      bills = [
        {
          id: 'bill-1',
          user_id: userId,
          title: 'Hostel Maintenance & WiFi',
          amount: 2500,
          due_date: inDays(6),
          category: 'Hostel & Rent',
          status: 'upcoming',
          recurrence: 'monthly',
          auto_remind: true,
          notes: 'Pay through campus portal',
        },
        {
          id: 'bill-2',
          user_id: userId,
          title: 'Mobile 5G Data Recharge',
          amount: 719,
          due_date: inDays(11),
          category: 'Subscriptions',
          status: 'upcoming',
          recurrence: 'monthly',
          auto_remind: true,
          notes: 'Airtel quarterly pack renewal',
        },
        {
          id: 'bill-3',
          user_id: userId,
          title: 'Gym & Badminton Club Membership',
          amount: 1500,
          due_date: inDays(18),
          category: 'Health & Fitness',
          status: 'upcoming',
          recurrence: 'monthly',
          auto_remind: true,
        },
      ];
      setSandboxItem(`bills_${userId}`, bills);
    }
    return { data: bills, error: null, source: 'sandbox' };
  },

  async createBill(userId: string, bill: Omit<Bill, 'id' | 'user_id' | 'created_at'>): Promise<DbResult<Bill>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('bills')
        .insert([{ ...bill, user_id: userId }])
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Bill[]>(`bills_${userId}`, []);
    const newBill: Bill = {
      ...bill,
      id: `bill-${Date.now()}`,
      user_id: userId,
      created_at: new Date().toISOString(),
    };
    current.push(newBill);
    setSandboxItem(`bills_${userId}`, current);
    return { data: newBill, error: null, source: 'sandbox' };
  },

  async updateBill(userId: string, id: string, updates: Partial<Bill>): Promise<DbResult<Bill>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('bills')
        .update(updates)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Bill[]>(`bills_${userId}`, []);
    const idx = current.findIndex(b => b.id === id);
    if (idx !== -1) {
      current[idx] = { ...current[idx], ...updates };
      setSandboxItem(`bills_${userId}`, current);
      return { data: current[idx], error: null, source: 'sandbox' };
    }
    return { data: null, error: 'Bill not found', source: 'sandbox' };
  },

  async deleteBill(userId: string, id: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('bills')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        return {
          data: false,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<Bill[]>(`bills_${userId}`, []);
    const filtered = current.filter(b => b.id !== id);
    setSandboxItem(`bills_${userId}`, filtered);
    return { data: true, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // NOTIFICATIONS & ALERT PREFERENCES
  // -------------------------------------------------------------
  async getNotificationPreferences(userId: string): Promise<DbResult<NotificationPreferences>> {
    const defaults = getDefaultNotificationPreferences(userId);
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        if (isMissingTableError(error)) {
          return { data: defaults, error: null, source: 'supabase' };
        }
        return { data: defaults, error: error.message, source: 'supabase' };
      }

      if (data) {
        return {
          data: {
            ...defaults,
            ...data,
            min_balance_threshold: Number(data.min_balance_threshold ?? defaults.min_balance_threshold),
            runway_warning_days: Number(data.runway_warning_days ?? defaults.runway_warning_days),
            upcoming_payment_days: Number(data.upcoming_payment_days ?? defaults.upcoming_payment_days),
            budget_alert_thresholds: Array.isArray(data.budget_alert_thresholds)
              ? data.budget_alert_thresholds.map(Number)
              : defaults.budget_alert_thresholds,
            alert_state: data.alert_state || {},
          },
          error: null,
          source: 'supabase',
        };
      }

      const { data: inserted, error: insertErr } = await client
        .from('notification_preferences')
        .upsert(defaults, { onConflict: 'user_id', ignoreDuplicates: true })
        .select('*')
        .maybeSingle();

      if (insertErr && !isMissingTableError(insertErr)) {
        return { data: defaults, error: insertErr.message, source: 'supabase' };
      }

      return {
        data: inserted ? { ...defaults, ...inserted } : defaults,
        error: null,
        source: 'supabase',
      };
    }

    const stored = getSandboxItem<NotificationPreferences>(`notif_prefs_${userId}`, defaults);
    return {
      data: {
        ...defaults,
        ...stored,
        alert_state: stored.alert_state || {},
      },
      error: null,
      source: 'sandbox',
    };
  },

  async updateNotificationPreferences(
    userId: string,
    updates: Partial<NotificationPreferences>
  ): Promise<DbResult<NotificationPreferences>> {
    const defaults = getDefaultNotificationPreferences(userId);
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const payload = {
        ...updates,
        user_id: userId,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await client
        .from('notification_preferences')
        .upsert(payload, { onConflict: 'user_id' })
        .select('*')
        .single();

      if (error) {
        return {
          data: null,
          error: isMissingTableError(error) ? SCHEMA_MISSING_MSG : error.message,
          source: 'supabase',
        };
      }
      return {
        data: {
          ...defaults,
          ...data,
          min_balance_threshold: Number(data.min_balance_threshold ?? defaults.min_balance_threshold),
          runway_warning_days: Number(data.runway_warning_days ?? defaults.runway_warning_days),
          upcoming_payment_days: Number(data.upcoming_payment_days ?? defaults.upcoming_payment_days),
          budget_alert_thresholds: Array.isArray(data.budget_alert_thresholds)
            ? data.budget_alert_thresholds.map(Number)
            : defaults.budget_alert_thresholds,
          alert_state: data.alert_state || {},
        },
        error: null,
        source: 'supabase',
      };
    }

    const existing = getSandboxItem<NotificationPreferences>(`notif_prefs_${userId}`, defaults);
    const updated: NotificationPreferences = {
      ...defaults,
      ...existing,
      ...updates,
      user_id: userId,
      updated_at: new Date().toISOString(),
    };
    setSandboxItem(`notif_prefs_${userId}`, updated);
    return { data: updated, error: null, source: 'sandbox' };
  },

  async getNotifications(userId: string): Promise<DbResult<NotificationItem[]>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { data, error } = await client
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        if (isMissingTableError(error)) {
          return { data: [], error: null, source: 'supabase' };
        }
        return { data: null, error: error.message, source: 'supabase' };
      }
      return { data: data || [], error: null, source: 'supabase' };
    }

    const items = getSandboxItem<NotificationItem[]>(`notifications_${userId}`, []);
    items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return { data: items, error: null, source: 'sandbox' };
  },

  async syncEvaluatedAlerts(
    userId: string,
    toInsert: AlertCandidate[],
    toUpdate: AlertCandidate[]
  ): Promise<DbResult<NotificationItem[]>> {
    const createdItems: NotificationItem[] = [];
    const client = getSupabaseClient();

    if (client && shouldUseSupabase(userId)) {
      if (toInsert.length > 0) {
        const rows = toInsert.map((c) => ({
          user_id: userId,
          alert_key: c.alert_key,
          category: c.category,
          severity: c.severity,
          title: c.title,
          message: c.message,
          action_view: c.action_view,
          metadata: c.metadata,
          is_read: false,
        }));
        const { data, error } = await client
          .from('notifications')
          .upsert(rows, { onConflict: 'user_id,alert_key', ignoreDuplicates: true })
          .select('*');

        if (error && !isMissingTableError(error)) {
          return { data: null, error: error.message, source: 'supabase' };
        }
        if (data) createdItems.push(...data);
      }

      for (const upd of toUpdate) {
        await client
          .from('notifications')
          .update({
            severity: upd.severity,
            title: upd.title,
            message: upd.message,
            action_view: upd.action_view,
            metadata: upd.metadata,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId)
          .eq('alert_key', upd.alert_key)
          .eq('is_read', false);
      }

      return { data: createdItems, error: null, source: 'supabase' };
    }

    // Sandbox
    const current = getSandboxItem<NotificationItem[]>(`notifications_${userId}`, []);
    const nowIso = new Date().toISOString();

    for (const c of toInsert) {
      if (!current.some((n) => n.alert_key === c.alert_key)) {
        const item: NotificationItem = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          user_id: userId,
          alert_key: c.alert_key,
          category: c.category,
          severity: c.severity,
          title: c.title,
          message: c.message,
          action_view: c.action_view,
          metadata: c.metadata,
          is_read: false,
          read_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        current.unshift(item);
        createdItems.push(item);
      }
    }

    for (const upd of toUpdate) {
      const idx = current.findIndex((n) => n.alert_key === upd.alert_key && !n.is_read);
      if (idx !== -1) {
        current[idx] = {
          ...current[idx],
          severity: upd.severity,
          title: upd.title,
          message: upd.message,
          action_view: upd.action_view,
          metadata: upd.metadata,
          updated_at: nowIso,
        };
      }
    }

    setSandboxItem(`notifications_${userId}`, current.slice(0, 100));
    return { data: createdItems, error: null, source: 'sandbox' };
  },

  async markNotificationRead(userId: string, id: string, isRead = true): Promise<DbResult<boolean>> {
    const readAt = isRead ? new Date().toISOString() : null;
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('notifications')
        .update({ is_read: isRead, read_at: readAt })
        .eq('id', id)
        .eq('user_id', userId);

      if (error && !isMissingTableError(error)) {
        return { data: false, error: error.message, source: 'supabase' };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<NotificationItem[]>(`notifications_${userId}`, []);
    const updated = current.map((n) => (n.id === id ? { ...n, is_read: isRead, read_at: readAt } : n));
    setSandboxItem(`notifications_${userId}`, updated);
    return { data: true, error: null, source: 'sandbox' };
  },

  async markAllNotificationsRead(userId: string): Promise<DbResult<boolean>> {
    const readAt = new Date().toISOString();
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('notifications')
        .update({ is_read: true, read_at: readAt })
        .eq('user_id', userId)
        .eq('is_read', false);

      if (error && !isMissingTableError(error)) {
        return { data: false, error: error.message, source: 'supabase' };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<NotificationItem[]>(`notifications_${userId}`, []);
    const updated = current.map((n) => (n.is_read ? n : { ...n, is_read: true, read_at: readAt }));
    setSandboxItem(`notifications_${userId}`, updated);
    return { data: true, error: null, source: 'sandbox' };
  },

  async deleteNotification(userId: string, id: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('notifications')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error && !isMissingTableError(error)) {
        return { data: false, error: error.message, source: 'supabase' };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<NotificationItem[]>(`notifications_${userId}`, []);
    setSandboxItem(
      `notifications_${userId}`,
      current.filter((n) => n.id !== id)
    );
    return { data: true, error: null, source: 'sandbox' };
  },

  async clearNotifications(userId: string, mode: 'read' | 'all'): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      let query = client.from('notifications').delete().eq('user_id', userId);
      if (mode === 'read') {
        query = query.eq('is_read', true);
      }
      const { error } = await query;
      if (error && !isMissingTableError(error)) {
        return { data: false, error: error.message, source: 'supabase' };
      }
      return { data: true, error: null, source: 'supabase' };
    }

    const current = getSandboxItem<NotificationItem[]>(`notifications_${userId}`, []);
    const remaining = mode === 'all' ? [] : current.filter((n) => !n.is_read);
    setSandboxItem(`notifications_${userId}`, remaining);
    return { data: true, error: null, source: 'sandbox' };
  },

  async savePushSubscription(
    userId: string,
    sub: Omit<PushSubscriptionRecord, 'id' | 'user_id' | 'created_at' | 'updated_at'>
  ): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      const { error } = await client
        .from('push_subscriptions')
        .upsert(
          {
            user_id: userId,
            endpoint: sub.endpoint,
            p256dh: sub.p256dh,
            auth: sub.auth,
            user_agent: sub.user_agent || null,
          },
          { onConflict: 'user_id,endpoint' }
        );

      if (error && !isMissingTableError(error)) {
        return { data: false, error: error.message, source: 'supabase' };
      }
      return { data: true, error: null, source: 'supabase' };
    }
    return { data: true, error: null, source: 'sandbox' };
  },

  async deletePushSubscription(userId: string, endpoint?: string): Promise<DbResult<boolean>> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      let query = client.from('push_subscriptions').delete().eq('user_id', userId);
      if (endpoint) {
        query = query.eq('endpoint', endpoint);
      }
      const { error } = await query;
      if (error && !isMissingTableError(error)) {
        return { data: false, error: error.message, source: 'supabase' };
      }
      return { data: true, error: null, source: 'supabase' };
    }
    return { data: true, error: null, source: 'sandbox' };
  },

  // -------------------------------------------------------------
  // BULK EXPORT / CLEAR
  // -------------------------------------------------------------
  async exportUserData(userId: string) {
    const [profileRes, txRes, catRes, bgRes, sgRes, efRes, billRes] = await Promise.all([
      this.getProfile(userId),
      this.getTransactions(userId),
      this.getCategories(userId),
      this.getBudgets(userId, new Date().toISOString().substring(0, 7)),
      this.getSavingsGoals(userId),
      this.getEmergencyFund(userId),
      this.getBills(userId),
    ]);

    return {
      exported_at: new Date().toISOString(),
      user_id: userId,
      profile: profileRes.data,
      transactions: txRes.data || [],
      categories: catRes.data || [],
      budgets: bgRes.data || [],
      savings_goals: sgRes.data || [],
      emergency_fund: efRes.data,
      bills: billRes.data || [],
    };
  },

  async deleteAccountData(userId: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (client && shouldUseSupabase(userId)) {
      await Promise.all([
        client.from('notifications').delete().eq('user_id', userId),
        client.from('notification_preferences').delete().eq('user_id', userId),
        client.from('push_subscriptions').delete().eq('user_id', userId),
        client.from('transactions').delete().eq('user_id', userId),
        client.from('budgets').delete().eq('user_id', userId),
        client.from('savings_goals').delete().eq('user_id', userId),
        client.from('emergency_fund').delete().eq('user_id', userId),
        client.from('bills').delete().eq('user_id', userId),
        client.from('categories').delete().eq('user_id', userId),
        client.from('profiles').delete().eq('id', userId),
      ]);
    }
    // Clean sandbox keys
    if (typeof window !== 'undefined') {
      const keysToRemove = [
        `profile_${userId}`,
        `categories_${userId}`,
        `transactions_${userId}`,
        `savings_${userId}`,
        `emergency_${userId}`,
        `bills_${userId}`,
        `notifications_${userId}`,
        `notif_prefs_${userId}`,
      ];
      keysToRemove.forEach(k => localStorage.removeItem(SANDBOX_KEY_PREFIX + k));
    }
    return true;
  },
};
