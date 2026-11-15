-- ============================================================================
-- ARTHVERSE — Complete Supabase PostgreSQL Migration
-- Region: ap-south-1 (Mumbai, India)
-- Purpose: Creates all 7 application tables, constraints, indexes, triggers,
--          Row Level Security (RLS) policies, and existing-user backfill.
-- Note: Safe & idempotent — can be executed in Supabase SQL Editor.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- Helper Trigger Function: Automatically refresh updated_at timestamp
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES
-- Extends auth.users (1:1) with currency, income pattern, and Money Runway baseline
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  full_name text,
  currency text not null default 'INR'
    check (currency in ('INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD')),
  income_pattern text not null default 'irregular'
    check (income_pattern in ('fixed', 'irregular', 'multiple')),
  starting_balance numeric(12,2) not null default 0.00
    check (starting_balance >= 0),
  expected_next_income_date date,
  expected_next_income_amount numeric(12,2) not null default 0.00
    check (expected_next_income_amount >= 0),
  preferred_monthly_budget numeric(12,2) not null default 0.00
    check (preferred_monthly_budget >= 0),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can delete their own profile" on public.profiles;
create policy "Users can delete their own profile"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- ============================================================================
-- 2. CATEGORIES
-- Per-user expense and income categories (auto-seeded on signup)
-- ============================================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  type text not null check (type in ('expense', 'income')),
  icon text default 'Tag',
  color text default '#10b981',
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_categories_user_id
  on public.categories(user_id);

create unique index if not exists idx_categories_user_type_lower_name
  on public.categories(user_id, type, lower(name));

alter table public.categories enable row level security;

drop policy if exists "Users can view own categories" on public.categories;
create policy "Users can view own categories"
  on public.categories for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own categories" on public.categories;
create policy "Users can insert own categories"
  on public.categories for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own categories" on public.categories;
create policy "Users can update own categories"
  on public.categories for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own categories" on public.categories;
create policy "Users can delete own categories"
  on public.categories for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 3. TRANSACTIONS
-- Core income and expense ledger
-- ============================================================================
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  amount numeric(12,2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null check (char_length(trim(category)) > 0),
  category_id uuid references public.categories(id) on delete set null,
  date date not null default current_date,
  payment_method text not null default 'UPI'
    check (payment_method in ('Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other')),
  description text,
  tags text[] not null default '{}',
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_transactions_user_date
  on public.transactions(user_id, date desc);

create index if not exists idx_transactions_user_type
  on public.transactions(user_id, type);

create index if not exists idx_transactions_category_id
  on public.transactions(category_id);

alter table public.transactions enable row level security;

drop policy if exists "Users can view own transactions" on public.transactions;
create policy "Users can view own transactions"
  on public.transactions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions"
  on public.transactions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions"
  on public.transactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own transactions" on public.transactions;
create policy "Users can delete own transactions"
  on public.transactions for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 4. BUDGETS
-- Monthly spending ceilings ('Overall' or per expense category)
-- ============================================================================
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  category text not null check (char_length(trim(category)) > 0),
  amount_limit numeric(12,2) not null check (amount_limit > 0),
  alert_threshold integer not null default 80 check (alert_threshold between 10 and 100),
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_budgets_user_month
  on public.budgets(user_id, month);

create unique index if not exists idx_budgets_user_month_category
  on public.budgets(user_id, month, lower(category));

alter table public.budgets enable row level security;

drop policy if exists "Users can view own budgets" on public.budgets;
create policy "Users can view own budgets"
  on public.budgets for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own budgets" on public.budgets;
create policy "Users can insert own budgets"
  on public.budgets for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own budgets" on public.budgets;
create policy "Users can update own budgets"
  on public.budgets for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own budgets" on public.budgets;
create policy "Users can delete own budgets"
  on public.budgets for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 5. SAVINGS GOALS
-- Target milestones and incremental deposits
-- ============================================================================
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  target_amount numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0.00 check (current_amount >= 0),
  target_date date,
  category text default 'General',
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_savings_goals_user_created
  on public.savings_goals(user_id, created_at desc);

alter table public.savings_goals enable row level security;

drop policy if exists "Users can view own savings goals" on public.savings_goals;
create policy "Users can view own savings goals"
  on public.savings_goals for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own savings goals" on public.savings_goals;
create policy "Users can insert own savings goals"
  on public.savings_goals for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own savings goals" on public.savings_goals;
create policy "Users can update own savings goals"
  on public.savings_goals for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own savings goals" on public.savings_goals;
create policy "Users can delete own savings goals"
  on public.savings_goals for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 6. EMERGENCY FUND
-- Single dedicated emergency living buffer per user (1:1 via unique user_id)
-- ============================================================================
create table if not exists public.emergency_fund (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  target_amount numeric(12,2) not null default 10000.00 check (target_amount >= 0),
  current_amount numeric(12,2) not null default 0.00 check (current_amount >= 0),
  months_coverage numeric(4,1) not null default 3.0 check (months_coverage >= 0),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

drop trigger if exists trg_emergency_fund_updated_at on public.emergency_fund;
create trigger trg_emergency_fund_updated_at
  before update on public.emergency_fund
  for each row execute function public.set_updated_at();

alter table public.emergency_fund enable row level security;

drop policy if exists "Users can view own emergency fund" on public.emergency_fund;
create policy "Users can view own emergency fund"
  on public.emergency_fund for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own emergency fund" on public.emergency_fund;
create policy "Users can insert own emergency fund"
  on public.emergency_fund for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own emergency fund" on public.emergency_fund;
create policy "Users can update own emergency fund"
  on public.emergency_fund for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own emergency fund" on public.emergency_fund;
create policy "Users can delete own emergency fund"
  on public.emergency_fund for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 7. BILLS
-- Upcoming, overdue, and settled recurring obligations factored into Money Runway
-- ============================================================================
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  category text not null default 'Rent & Accommodation',
  status text not null default 'upcoming'
    check (status in ('upcoming', 'paid', 'overdue')),
  recurrence text not null default 'monthly'
    check (recurrence in ('one-time', 'weekly', 'monthly', 'quarterly', 'yearly')),
  auto_remind boolean not null default true,
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_bills_user_due_date
  on public.bills(user_id, due_date asc);

alter table public.bills enable row level security;

drop policy if exists "Users can view own bills" on public.bills;
create policy "Users can view own bills"
  on public.bills for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own bills" on public.bills;
create policy "Users can insert own bills"
  on public.bills for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own bills" on public.bills;
create policy "Users can update own bills"
  on public.bills for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own bills" on public.bills;
create policy "Users can delete own bills"
  on public.bills for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 8. AUTHENTICATION SIGNUP TRIGGER & IDEMPOTENT SEED HELPER
-- Automatically initializes profile, default categories, and emergency fund
-- whenever a new user signs up via Supabase Auth.
-- ============================================================================
create or replace function public.initialize_user_workspace(
  p_user_id uuid,
  p_email text default null,
  p_raw_user_meta_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Create profile row if missing
  insert into public.profiles (
    id,
    full_name,
    display_name,
    currency,
    income_pattern,
    onboarding_completed
  )
  values (
    p_user_id,
    coalesce(
      nullif(trim(coalesce(p_raw_user_meta_data->>'full_name', '')), ''),
      nullif(trim(coalesce(p_raw_user_meta_data->>'name', '')), '')
    ),
    coalesce(
      nullif(trim(coalesce(p_raw_user_meta_data->>'display_name', '')), ''),
      nullif(trim(coalesce(p_raw_user_meta_data->>'full_name', '')), ''),
      nullif(trim(coalesce(p_raw_user_meta_data->>'name', '')), ''),
      nullif(split_part(coalesce(p_email, ''), '@', 1), ''),
      'Arthverse User'
    ),
    'INR',
    'irregular',
    false
  )
  on conflict (id) do nothing;

  -- 2. Seed default categories matching frontend DEFAULT_CATEGORIES
  insert into public.categories (user_id, name, type, icon, color, is_default)
  values
    (p_user_id, 'Food & Dining', 'expense', 'Utensils', '#f97316', true),
    (p_user_id, 'Travel & Transit', 'expense', 'Bus', '#3b82f6', true),
    (p_user_id, 'Education & Books', 'expense', 'GraduationCap', '#8b5cf6', true),
    (p_user_id, 'Hostel & Rent', 'expense', 'Home', '#ef4444', true),
    (p_user_id, 'Shopping', 'expense', 'ShoppingBag', '#ec4899', true),
    (p_user_id, 'Entertainment', 'expense', 'Film', '#eab308', true),
    (p_user_id, 'Health & Fitness', 'expense', 'HeartPulse', '#06b6d4', true),
    (p_user_id, 'Subscriptions', 'expense', 'Smartphone', '#6366f1', true),
    (p_user_id, 'Personal Care', 'expense', 'Sparkles', '#14b8a6', true),
    (p_user_id, 'Miscellaneous', 'expense', 'MoreHorizontal', '#64748b', true),
    (p_user_id, 'Pocket Money', 'income', 'Wallet', '#10b981', true),
    (p_user_id, 'Freelance & Gigs', 'income', 'Briefcase', '#059669', true),
    (p_user_id, 'Scholarship & Stipend', 'income', 'Award', '#047857', true),
    (p_user_id, 'Salary', 'income', 'CreditCard', '#065f46', true)
  on conflict do nothing;

  -- 3. Initialize 1:1 emergency fund record
  insert into public.emergency_fund (user_id, target_amount, current_amount, months_coverage)
  values (p_user_id, 10000.00, 0.00, 3.0)
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.initialize_user_workspace(new.id, new.email, new.raw_user_meta_data);
  return new;
end;
$$;

-- Restrict direct RPC execution of internal provisioning helpers
revoke all on function public.initialize_user_workspace(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 9. BACKFILL EXISTING AUTH USERS (if any signed up prior to this migration)
-- ============================================================================
do $$
declare
  u record;
begin
  for u in
    select id, email, raw_user_meta_data
    from auth.users
  loop
    perform public.initialize_user_workspace(u.id, u.email, u.raw_user_meta_data);
  end loop;
end;
$$;

-- Ensure authenticated role has table privileges (RLS still enforces row ownership)
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.categories,
  public.transactions,
  public.budgets,
  public.savings_goals,
  public.emergency_fund,
  public.bills
to authenticated;

commit;
