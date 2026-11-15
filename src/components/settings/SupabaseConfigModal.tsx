import React, { useState, useEffect } from 'react';
import { getSupabaseConfig, saveSupabaseConfig, clearSupabaseConfig, testSupabaseConnection } from '../../lib/supabase';
import { X, Database, CheckCircle2, AlertCircle, Copy, Check, ExternalLink, RefreshCw } from 'lucide-react';

interface SupabaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigChanged: () => void;
  defaultTab?: 'credentials' | 'sql';
}

export const SupabaseConfigModal: React.FC<SupabaseConfigModalProps> = ({
  isOpen,
  onClose,
  onConfigChanged,
  defaultTab = 'credentials',
}) => {
  const currentConfig = getSupabaseConfig();
  const [url, setUrl] = useState(currentConfig.url);
  const [anonKey, setAnonKey] = useState(currentConfig.anonKey);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'credentials' | 'sql'>(defaultTab);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const cfg = getSupabaseConfig();
      setUrl(cfg.url);
      setAnonKey(cfg.anonKey);
      setTestResult(null);
      setActiveTab(defaultTab);
    }
  }, [isOpen, defaultTab]);

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testSupabaseConnection(url.trim(), anonKey.trim());
    setTestResult(res);
    setTesting(false);
  };

  const handleSave = () => {
    if (!url.trim() || !anonKey.trim()) {
      setTestResult({
        success: false,
        message: 'Both Supabase Project URL and Anon Public Key are required.',
      });
      return;
    }
    saveSupabaseConfig(url.trim(), anonKey.trim());
    onConfigChanged();
    setTestResult({
      success: true,
      message: 'Supabase configuration saved! Reloading application...',
    });
    setTimeout(() => {
      onClose();
      window.location.reload();
    }, 1200);
  };

  const handleDisconnect = () => {
    clearSupabaseConfig();
    setUrl('');
    setAnonKey('');
    setTestResult(null);
    onConfigChanged();
    setTimeout(() => {
      onClose();
      window.location.reload();
    }, 500);
  };

  const handleCopySql = () => {
    const sqlCode = `-- ARTHVERSE Supabase Setup Script
-- Paste this into your Supabase Dashboard > SQL Editor > New query, then hit Run.

create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  display_name text,
  full_name text,
  currency text default 'INR',
  income_pattern text default 'irregular' check (income_pattern in ('fixed', 'irregular', 'multiple')),
  starting_balance numeric(12,2) default 0.00,
  expected_next_income_date date,
  expected_next_income_amount numeric(12,2) default 0.00,
  preferred_monthly_budget numeric(12,2) default 0.00,
  onboarding_completed boolean default false,
  created_at timestamptz default timezone('utc'::text, now()) not null,
  updated_at timestamptz default timezone('utc'::text, now()) not null
);

alter table public.profiles enable row level security;
create policy "profiles_select" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update" on public.profiles for update using (auth.uid() = id);
create policy "profiles_delete" on public.profiles for delete using (auth.uid() = id);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  icon text default 'tag',
  color text default '#10b981',
  is_default boolean default false,
  created_at timestamptz default timezone('utc'::text, now()) not null
);
alter table public.categories enable row level security;
create policy "categories_all" on public.categories for all using (auth.uid() = user_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  amount numeric(12,2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null,
  category_id uuid references public.categories(id) on delete set null,
  date date not null default current_date,
  payment_method text not null default 'UPI' check (payment_method in ('Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other')),
  description text,
  tags text[] default '{}',
  created_at timestamptz default timezone('utc'::text, now()) not null
);
alter table public.transactions enable row level security;
create policy "transactions_all" on public.transactions for all using (auth.uid() = user_id);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  month text not null,
  category text not null,
  amount_limit numeric(12,2) not null check (amount_limit > 0),
  alert_threshold integer default 80 check (alert_threshold between 10 and 100),
  created_at timestamptz default timezone('utc'::text, now()) not null
);
alter table public.budgets enable row level security;
create policy "budgets_all" on public.budgets for all using (auth.uid() = user_id);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  target_amount numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0.00 check (current_amount >= 0),
  target_date date,
  category text default 'Goal',
  notes text,
  created_at timestamptz default timezone('utc'::text, now()) not null
);
alter table public.savings_goals enable row level security;
create policy "savings_all" on public.savings_goals for all using (auth.uid() = user_id);

create table if not exists public.emergency_fund (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null unique,
  target_amount numeric(12,2) not null default 10000.00 check (target_amount >= 0),
  current_amount numeric(12,2) not null default 0.00 check (current_amount >= 0),
  months_coverage numeric(4,1) default 3.0,
  updated_at timestamptz default timezone('utc'::text, now()) not null
);
alter table public.emergency_fund enable row level security;
create policy "emergency_all" on public.emergency_fund for all using (auth.uid() = user_id);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  category text not null default 'Bills',
  status text not null default 'upcoming' check (status in ('upcoming', 'paid', 'overdue')),
  recurrence text not null default 'monthly' check (recurrence in ('one-time', 'weekly', 'monthly', 'quarterly', 'yearly')),
  auto_remind boolean default true,
  notes text,
  created_at timestamptz default timezone('utc'::text, now()) not null
);
alter table public.bills enable row level security;
create policy "bills_all" on public.bills for all using (auth.uid() = user_id);`;

    navigator.clipboard.writeText(sqlCode);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-xl max-h-[90vh] bg-white border border-gray-200 rounded-2xl shadow-xl flex flex-col overflow-hidden text-gray-900">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EBF4EE] text-[#164E37] flex items-center justify-center font-bold">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">Supabase Cloud Database Link</h2>
              <p className="text-xs text-gray-500">Connect your PostgreSQL project for persistent multi-device storage</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100 px-6 bg-white">
          <button
            onClick={() => setActiveTab('credentials')}
            className={`py-3 text-xs font-semibold border-b-2 mr-6 transition-colors cursor-pointer ${
              activeTab === 'credentials'
                ? 'border-[#164E37] text-[#164E37]'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            Connection Credentials
          </button>
          <button
            onClick={() => setActiveTab('sql')}
            className={`py-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'sql'
                ? 'border-[#164E37] text-[#164E37]'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            PostgreSQL SQL Schema
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto space-y-4 bg-white">
          {activeTab === 'credentials' ? (
            <>
              {/* Guidance Box */}
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-2 text-xs text-gray-600">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-900">How to obtain your Supabase API keys:</span>
                  <a
                    href="https://supabase.com/dashboard"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#164E37] hover:underline flex items-center gap-1 font-semibold text-[11px]"
                  >
                    <span>Supabase Dashboard</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-gray-500 text-[11px] leading-relaxed">
                  <li>Create a free database project on your Supabase dashboard.</li>
                  <li>In Project Settings, navigate to <strong>API</strong>.</li>
                  <li>Copy the <strong>Project URL</strong> and <strong>anon / public key</strong> into the fields below.</li>
                  <li>Run the SQL Schema from the second tab in your Supabase SQL Editor.</li>
                </ol>
              </div>

              {/* Form Fields */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://xyzabcdefghijkl.supabase.co"
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Supabase Publishable / Anon Public Key
                  </label>
                  <textarea
                    rows={2}
                    value={anonKey}
                    onChange={(e) => setAnonKey(e.target.value)}
                    placeholder="sb_publishable_... or eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37]"
                  />
                </div>
              </div>

              {/* Test Result Message */}
              {testResult && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                    testResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  )}
                  <span className="font-mono text-xs">{testResult.message}</span>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-gray-500">
                  Execute this SQL in Supabase to create the tables, indexes, and Row Level Security policies:
                </p>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#164E37] hover:bg-[#113E2C] text-white rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedSql ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy SQL</span>
                    </>
                  )}
                </button>
              </div>
              <div className="p-3.5 bg-gray-900 text-gray-200 rounded-xl max-h-60 overflow-y-auto">
                <pre className="text-[11px] font-mono whitespace-pre leading-relaxed">
                  {`-- 1. Profiles & RLS
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  display_name text,
  currency text default 'INR',
  income_pattern text default 'irregular',
  starting_balance numeric(12,2) default 0.00,
  expected_next_income_date date,
  expected_next_income_amount numeric(12,2) default 0.00,
  preferred_monthly_budget numeric(12,2) default 0.00,
  onboarding_completed boolean default false
);
alter table public.profiles enable row level security;
create policy "profiles_owner" on public.profiles for all using (auth.uid() = id);

-- 2. Transactions & RLS
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  amount numeric(12,2) not null,
  type text not null,
  category text not null,
  date date not null default current_date,
  payment_method text not null default 'UPI',
  description text,
  tags text[] default '{}'
);
alter table public.transactions enable row level security;
create policy "transactions_owner" on public.transactions for all using (auth.uid() = user_id);

-- 3. Budgets, Savings Goals, Bills (See full schema in /supabase/schema.sql)`}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <div>
            {currentConfig.isValid && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="text-xs text-rose-600 hover:underline cursor-pointer font-medium"
              >
                Disconnect & Use Sandbox
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={testing || !url || !anonKey}
              onClick={handleTest}
              className="px-3.5 py-1.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
              <span>Test Connection</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#164E37] hover:bg-[#113E2C] rounded-lg shadow-xs transition-all cursor-pointer"
            >
              Save & Connect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
