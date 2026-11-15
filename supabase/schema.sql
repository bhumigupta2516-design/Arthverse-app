-- ====================================================================
-- [LEGACY REFERENCE ONLY — OUTDATED]
-- Authoritative schema: supabase/migrations/20261113000000_init_arthverse_schema.sql
-- Do NOT use this file for new setups. Use the migration file above, which
-- includes updated indexes, idempotent triggers, and Google/Phone auth support.
-- ====================================================================

-- 1. PROFILES TABLE
-- Extends Supabase auth.users with user financial preferences & onboarding details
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

-- Enable RLS on profiles
alter table public.profiles enable row level security;

-- Profiles RLS Policies
create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can delete their own profile"
  on public.profiles for delete
  using (auth.uid() = id);


-- 2. CATEGORIES TABLE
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

-- Enable RLS on categories
alter table public.categories enable row level security;

-- Categories RLS Policies
create policy "Users can view own categories"
  on public.categories for select
  using (auth.uid() = user_id);

create policy "Users can insert own categories"
  on public.categories for insert
  with check (auth.uid() = user_id);

create policy "Users can update own categories"
  on public.categories for update
  using (auth.uid() = user_id);

create policy "Users can delete own categories"
  on public.categories for delete
  using (auth.uid() = user_id);


-- 3. TRANSACTIONS TABLE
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

-- Create indexes for performance
create index if not exists idx_transactions_user_id on public.transactions(user_id);
create index if not exists idx_transactions_date on public.transactions(date);
create index if not exists idx_transactions_type on public.transactions(type);

-- Enable RLS on transactions
alter table public.transactions enable row level security;

-- Transactions RLS Policies
create policy "Users can view own transactions"
  on public.transactions for select
  using (auth.uid() = user_id);

create policy "Users can insert own transactions"
  on public.transactions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own transactions"
  on public.transactions for update
  using (auth.uid() = user_id);

create policy "Users can delete own transactions"
  on public.transactions for delete
  using (auth.uid() = user_id);


-- 4. BUDGETS TABLE
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  month text not null, -- Format: YYYY-MM
  category text not null, -- 'Overall' or specific category name
  amount_limit numeric(12,2) not null check (amount_limit > 0),
  alert_threshold integer default 80 check (alert_threshold between 10 and 100),
  created_at timestamptz default timezone('utc'::text, now()) not null
);

create index if not exists idx_budgets_user_month on public.budgets(user_id, month);

-- Enable RLS on budgets
alter table public.budgets enable row level security;

-- Budgets RLS Policies
create policy "Users can view own budgets"
  on public.budgets for select
  using (auth.uid() = user_id);

create policy "Users can insert own budgets"
  on public.budgets for insert
  with check (auth.uid() = user_id);

create policy "Users can update own budgets"
  on public.budgets for update
  using (auth.uid() = user_id);

create policy "Users can delete own budgets"
  on public.budgets for delete
  using (auth.uid() = user_id);


-- 5. SAVINGS GOALS TABLE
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

-- Enable RLS on savings_goals
alter table public.savings_goals enable row level security;

-- Savings Goals RLS Policies
create policy "Users can view own savings goals"
  on public.savings_goals for select
  using (auth.uid() = user_id);

create policy "Users can insert own savings goals"
  on public.savings_goals for insert
  with check (auth.uid() = user_id);

create policy "Users can update own savings goals"
  on public.savings_goals for update
  using (auth.uid() = user_id);

create policy "Users can delete own savings goals"
  on public.savings_goals for delete
  using (auth.uid() = user_id);


-- 6. EMERGENCY FUND TABLE
create table if not exists public.emergency_fund (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null unique,
  target_amount numeric(12,2) not null default 10000.00 check (target_amount >= 0),
  current_amount numeric(12,2) not null default 0.00 check (current_amount >= 0),
  months_coverage numeric(4,1) default 3.0,
  updated_at timestamptz default timezone('utc'::text, now()) not null
);

-- Enable RLS on emergency_fund
alter table public.emergency_fund enable row level security;

-- Emergency Fund RLS Policies
create policy "Users can view own emergency fund"
  on public.emergency_fund for select
  using (auth.uid() = user_id);

create policy "Users can insert own emergency fund"
  on public.emergency_fund for insert
  with check (auth.uid() = user_id);

create policy "Users can update own emergency fund"
  on public.emergency_fund for update
  using (auth.uid() = user_id);

create policy "Users can delete own emergency fund"
  on public.emergency_fund for delete
  using (auth.uid() = user_id);


-- 7. BILLS & RECURRING REMINDERS TABLE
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

-- Enable RLS on bills
alter table public.bills enable row level security;

-- Bills RLS Policies
create policy "Users can view own bills"
  on public.bills for select
  using (auth.uid() = user_id);

create policy "Users can insert own bills"
  on public.bills for insert
  with check (auth.uid() = user_id);

create policy "Users can update own bills"
  on public.bills for update
  using (auth.uid() = user_id);

create policy "Users can delete own bills"
  on public.bills for delete
  using (auth.uid() = user_id);


-- 8. AUTOMATIC PROFILE AND DEFAULT CATEGORIES TRIGGER
-- Automatically creates a user profile and seeds default categories upon user registration
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Create Profile (idempotent, supports email, Google OAuth, and phone-only users)
  insert into public.profiles (id, full_name, display_name, currency, income_pattern, onboarding_completed)
  values (
    new.id,
    coalesce(
      nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data->>'name', '')), '')
    ),
    coalesce(
      nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data->>'name', '')), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Arthverse User'
    ),
    'INR',
    'irregular',
    false
  )
  on conflict (id) do nothing;

  -- 2. Create Default Categories
  insert into public.categories (user_id, name, type, icon, color, is_default) values
    (new.id, 'Food & Dining', 'expense', 'Utensils', '#f97316', true),
    (new.id, 'Travel & Transit', 'expense', 'Bus', '#3b82f6', true),
    (new.id, 'Education & Books', 'expense', 'graduation-cap', '#8b5cf6', true),
    (new.id, 'Hostel & Rent', 'expense', 'Home', '#ef4444', true),
    (new.id, 'Shopping', 'expense', 'ShoppingBag', '#ec4899', true),
    (new.id, 'Entertainment', 'expense', 'Film', '#eab308', true),
    (new.id, 'Health & Fitness', 'expense', 'HeartPulse', '#06b6d4', true),
    (new.id, 'Subscriptions', 'expense', 'Smartphone', '#6366f1', true),
    (new.id, 'Personal Care', 'expense', 'Sparkles', '#14b8a6', true),
    (new.id, 'Miscellaneous', 'expense', 'MoreHorizontal', '#64748b', true),
    (new.id, 'Pocket Money', 'income', 'Wallet', '#10b981', true),
    (new.id, 'Freelance & Gigs', 'income', 'Briefcase', '#059669', true),
    (new.id, 'Scholarship & Stipend', 'income', 'Award', '#047857', true),
    (new.id, 'Salary', 'income', 'CreditCard', '#065f46', true)
  on conflict do nothing;

  -- 3. Create Default Emergency Fund record
  insert into public.emergency_fund (user_id, target_amount, current_amount, months_coverage)
  values (new.id, 10000.00, 0.00, 3.0)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- Trigger execution on auth.users insert
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
