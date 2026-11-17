-- ============================================================================
-- ARTHVERSE — Smart Financial Alerts & Notifications System Migration
-- Purpose: Creates notifications, notification_preferences, and
--          push_subscriptions tables with strict RLS policies and triggers.
-- Note: Safe & idempotent — preserves all existing tables and user data.
-- ============================================================================

begin;

-- ============================================================================
-- 1. NOTIFICATIONS
-- Persistent per-user financial alert history and read/unread status
-- ============================================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_key text not null check (char_length(trim(alert_key)) > 0),
  category text not null check (
    category in (
      'low_balance',
      'runway_warning',
      'unusual_spending',
      'budget_alert',
      'upcoming_payment',
      'negative_cash_flow'
    )
  ),
  severity text not null default 'warning' check (severity in ('info', 'warning', 'critical')),
  title text not null check (char_length(trim(title)) > 0),
  message text not null check (char_length(trim(message)) > 0),
  action_view text,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_notifications_user_created
  on public.notifications(user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications(user_id, is_read)
  where is_read = false;

create unique index if not exists idx_notifications_user_alert_key
  on public.notifications(user_id, alert_key);

drop trigger if exists trg_notifications_updated_at on public.notifications;
create trigger trg_notifications_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

alter table public.notifications enable row level security;

drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own notifications" on public.notifications;
create policy "Users can insert own notifications"
  on public.notifications for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own notifications" on public.notifications;
create policy "Users can delete own notifications"
  on public.notifications for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 2. NOTIFICATION PREFERENCES
-- User-configurable thresholds, enabled alert categories, frequency, and push opt-in
-- ============================================================================
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  low_balance_enabled boolean not null default true,
  runway_warning_enabled boolean not null default true,
  unusual_spending_enabled boolean not null default true,
  budget_alert_enabled boolean not null default true,
  upcoming_payment_enabled boolean not null default true,
  negative_cash_flow_enabled boolean not null default true,
  min_balance_threshold numeric(12,2) not null default 1000.00 check (min_balance_threshold >= 0),
  runway_warning_days integer not null default 7 check (runway_warning_days between 1 and 90),
  budget_alert_thresholds integer[] not null default '{80,90,100}',
  upcoming_payment_days integer not null default 7 check (upcoming_payment_days between 1 and 30),
  browser_push_enabled boolean not null default false,
  frequency text not null default 'realtime' check (frequency in ('realtime', 'daily_digest', 'weekly_summary')),
  alert_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

drop trigger if exists trg_notification_preferences_updated_at on public.notification_preferences;
create trigger trg_notification_preferences_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;

drop policy if exists "Users can view own notification preferences" on public.notification_preferences;
create policy "Users can view own notification preferences"
  on public.notification_preferences for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own notification preferences" on public.notification_preferences;
create policy "Users can insert own notification preferences"
  on public.notification_preferences for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own notification preferences" on public.notification_preferences;
create policy "Users can update own notification preferences"
  on public.notification_preferences for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own notification preferences" on public.notification_preferences;
create policy "Users can delete own notification preferences"
  on public.notification_preferences for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 3. PUSH SUBSCRIPTIONS
-- Per-device Web Push subscription endpoints for optional browser push alerts
-- ============================================================================
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (char_length(trim(endpoint)) > 0),
  p256dh text not null check (char_length(trim(p256dh)) > 0),
  auth text not null check (char_length(trim(auth)) > 0),
  user_agent text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create unique index if not exists idx_push_subscriptions_user_endpoint
  on public.push_subscriptions(user_id, endpoint);

drop trigger if exists trg_push_subscriptions_updated_at on public.push_subscriptions;
create trigger trg_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users can view own push subscriptions" on public.push_subscriptions;
create policy "Users can view own push subscriptions"
  on public.push_subscriptions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own push subscriptions" on public.push_subscriptions;
create policy "Users can insert own push subscriptions"
  on public.push_subscriptions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own push subscriptions" on public.push_subscriptions;
create policy "Users can update own push subscriptions"
  on public.push_subscriptions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own push subscriptions" on public.push_subscriptions;
create policy "Users can delete own push subscriptions"
  on public.push_subscriptions for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 4. EXTEND USER PROVISIONING & BACKFILL DEFAULTS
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

  -- 4. Initialize 1:1 notification preferences
  insert into public.notification_preferences (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
end;
$$;

revoke all on function public.initialize_user_workspace(uuid, text, jsonb) from public, anon, authenticated;

-- Backfill default notification preferences for existing users
insert into public.notification_preferences (user_id)
select id from auth.users
on conflict (user_id) do nothing;

grant select, insert, update, delete on
  public.notifications,
  public.notification_preferences,
  public.push_subscriptions
to authenticated;

commit;
