import {
  AlertCategory,
  AlertSeverity,
  AlertState,
  Bill,
  Budget,
  NotificationItem,
  NotificationPreferences,
  Profile,
  RunwayAnalysis,
  Transaction,
} from '../types/database';

export function getDefaultNotificationPreferences(userId: string): NotificationPreferences {
  return {
    user_id: userId,
    low_balance_enabled: true,
    runway_warning_enabled: true,
    unusual_spending_enabled: true,
    budget_alert_enabled: true,
    upcoming_payment_enabled: true,
    negative_cash_flow_enabled: true,
    min_balance_threshold: 1000,
    runway_warning_days: 7,
    budget_alert_thresholds: [80, 90, 100],
    upcoming_payment_days: 7,
    browser_push_enabled: false,
    frequency: 'realtime',
    alert_state: {},
  };
}

export interface AlertCandidate {
  alert_key: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  message: string;
  action_view: string;
  metadata: Record<string, any>;
  isUpdateToExisting?: boolean;
}

export interface AlertEvaluationOutput {
  toInsert: AlertCandidate[];
  toUpdate: AlertCandidate[];
  nextAlertState: AlertState;
}

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalYmd(ymd: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((ymd || '').trim());
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const fallback = new Date(ymd);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const a = parseLocalYmd(fromYmd);
  const b = parseLocalYmd(toYmd);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function addDaysYmd(baseYmd: string, deltaDays: number): string {
  const d = parseLocalYmd(baseYmd);
  d.setDate(d.getDate() + deltaDays);
  return toLocalYmd(d);
}

function formatShortDate(ymd: string): string {
  const d = parseLocalYmd(ymd);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMoney(amount: number, currencySymbol: string): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString();
  return rounded < 0 ? `-${currencySymbol}${absFormatted}` : `${currencySymbol}${absFormatted}`;
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function isFrequencyThrottled(
  category: AlertCategory,
  prefs: NotificationPreferences,
  lastSentByCategory: Record<string, string>,
  now: Date
): boolean {
  if (prefs.frequency === 'realtime') return false;
  const lastIso = lastSentByCategory[category];
  if (!lastIso) return false;
  const lastMs = new Date(lastIso).getTime();
  if (isNaN(lastMs)) return false;
  const elapsedMs = now.getTime() - lastMs;
  const cooldownMs =
    prefs.frequency === 'daily_digest'
      ? 24 * 60 * 60 * 1000
      : 7 * 24 * 60 * 60 * 1000;
  return elapsedMs < cooldownMs;
}

export function evaluateFinancialAlerts(params: {
  profile: Profile;
  transactions: Transaction[];
  budgets: Budget[];
  bills: Bill[];
  runway: RunwayAnalysis;
  preferences: NotificationPreferences;
  existingNotifications: NotificationItem[];
  currencySymbol: string;
  referenceDate?: Date;
}): AlertEvaluationOutput {
  const {
    profile,
    transactions,
    budgets,
    bills,
    runway,
    preferences,
    existingNotifications,
    currencySymbol,
    referenceDate = new Date(),
  } = params;

  const now = new Date(referenceDate);
  const todayStr = toLocalYmd(now);
  const currentMonth = todayStr.substring(0, 7);
  const monthLabel = parseLocalYmd(`${currentMonth}-01`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const existingByKey = new Map<string, NotificationItem>();
  for (const n of existingNotifications) {
    existingByKey.set(n.alert_key, n);
  }

  const prevState = preferences.alert_state || {};
  const activeEpisodes: Record<string, string> = { ...(prevState.active_episodes || {}) };
  const acknowledgedKeys: Record<string, string> = { ...(prevState.acknowledged_keys || {}) };
  const prevLastSentByCategory: Record<string, string> = prevState.last_sent_by_category || {};
  const lastSentByCategory: Record<string, string> = { ...prevLastSentByCategory };

  // Prune acknowledged keys older than 180 days to keep preferences compact
  const cutoffMs = now.getTime() - 180 * 86400000;
  for (const [k, ts] of Object.entries(acknowledgedKeys)) {
    const t = new Date(ts).getTime();
    if (!isNaN(t) && t < cutoffMs) {
      delete acknowledgedKeys[k];
    }
  }

  const toInsert: AlertCandidate[] = [];
  const toUpdate: AlertCandidate[] = [];

  const hasFinancialBaseline =
    transactions.length > 0 || Number(profile.starting_balance) > 0;

  const isAlreadyKnownKey = (key: string) =>
    existingByKey.has(key) || Boolean(acknowledgedKeys[key]);

  // -------------------------------------------------------------------------
  // A. LOW BALANCE ALERT
  // -------------------------------------------------------------------------
  const minBalance = Math.max(0, Number(preferences.min_balance_threshold) || 0);
  if (preferences.low_balance_enabled && hasFinancialBaseline && runway.liquidBalance < minBalance) {
    const existingEpisodeKey = activeEpisodes.low_balance;
    const episodeKey = existingEpisodeKey || `low_balance:${todayStr}:${now.getTime()}`;
    const existingNotif = existingByKey.get(episodeKey);

    const severity: AlertSeverity =
      runway.liquidBalance <= 0 || runway.liquidBalance < minBalance * 0.5
        ? 'critical'
        : 'warning';
    const title =
      runway.liquidBalance <= 0 ? 'Available Balance Depleted' : 'Low Balance Alert';
    const message = `Your available balance (${formatMoney(runway.liquidBalance, currencySymbol)}) has fallen below your configured safety threshold of ${formatMoney(minBalance, currencySymbol)}.`;
    const metadata = {
      liquidBalance: runway.liquidBalance,
      threshold: minBalance,
    };

    if (existingNotif) {
      if (
        !existingNotif.is_read &&
        (existingNotif.message !== message || existingNotif.severity !== severity)
      ) {
        toUpdate.push({
          alert_key: episodeKey,
          category: 'low_balance',
          severity,
          title,
          message,
          action_view: 'runway',
          metadata,
          isUpdateToExisting: true,
        });
      }
    } else if (
      !acknowledgedKeys[episodeKey] &&
      !isFrequencyThrottled('low_balance', preferences, prevLastSentByCategory, now)
    ) {
      activeEpisodes.low_balance = episodeKey;
      acknowledgedKeys[episodeKey] = now.toISOString();
      lastSentByCategory.low_balance = now.toISOString();
      toInsert.push({
        alert_key: episodeKey,
        category: 'low_balance',
        severity,
        title,
        message,
        action_view: 'runway',
        metadata,
      });
    }
  } else if (runway.liquidBalance >= minBalance) {
    delete activeEpisodes.low_balance;
  }

  // -------------------------------------------------------------------------
  // B. MONEY RUNWAY WARNING
  // -------------------------------------------------------------------------
  const runwayThresholdDays = Math.max(1, Number(preferences.runway_warning_days) || 7);
  const runwayApplicable =
    preferences.runway_warning_enabled &&
    hasFinancialBaseline &&
    runway.survivalStatus !== 'insufficient_data' &&
    runway.rawRunwayDays !== null;

  if (runwayApplicable && runway.rawRunwayDays! < runwayThresholdDays) {
    const existingEpisodeKey = activeEpisodes.runway_warning;
    const episodeKey = existingEpisodeKey || `runway_warning:${todayStr}:${now.getTime()}`;
    const existingNotif = existingByKey.get(episodeKey);

    const daysLeft = runway.rawRunwayDays!;
    const depletionDate = runway.unassistedRunwayDate || todayStr;
    const formattedDepletion = formatShortDate(depletionDate);
    const severity: AlertSeverity = daysLeft <= 3 ? 'critical' : 'warning';
    const title = `Money Runway Warning — ${daysLeft} ${daysLeft === 1 ? 'Day' : 'Days'} Left`;

    const deficitNote =
      runway.deficitProjectedDate && runway.deficitProjectedDate < depletionDate
        ? ` Upcoming bills may trigger an earlier shortfall on ${formatShortDate(runway.deficitProjectedDate)}.`
        : '';

    const message = `Based on your current burn rate (${formatMoney(runway.averageDailyBurn, currencySymbol)}/day), your funds are projected to deplete on ${formattedDepletion} (${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} remaining, below your ${runwayThresholdDays}-day threshold).${deficitNote}`;

    const metadata = {
      rawRunwayDays: daysLeft,
      unassistedRunwayDate: depletionDate,
      deficitProjectedDate: runway.deficitProjectedDate,
      averageDailyBurn: runway.averageDailyBurn,
      thresholdDays: runwayThresholdDays,
    };

    if (existingNotif) {
      if (
        !existingNotif.is_read &&
        (existingNotif.message !== message ||
          existingNotif.title !== title ||
          existingNotif.severity !== severity)
      ) {
        toUpdate.push({
          alert_key: episodeKey,
          category: 'runway_warning',
          severity,
          title,
          message,
          action_view: 'runway',
          metadata,
          isUpdateToExisting: true,
        });
      }
    } else if (
      !acknowledgedKeys[episodeKey] &&
      !isFrequencyThrottled('runway_warning', preferences, prevLastSentByCategory, now)
    ) {
      activeEpisodes.runway_warning = episodeKey;
      acknowledgedKeys[episodeKey] = now.toISOString();
      lastSentByCategory.runway_warning = now.toISOString();
      toInsert.push({
        alert_key: episodeKey,
        category: 'runway_warning',
        severity,
        title,
        message,
        action_view: 'runway',
        metadata,
      });
    }
  } else if (runway.rawRunwayDays !== null && runway.rawRunwayDays >= runwayThresholdDays) {
    delete activeEpisodes.runway_warning;
  }

  // -------------------------------------------------------------------------
  // C. UNUSUAL SPENDING ALERT
  // -------------------------------------------------------------------------
  if (preferences.unusual_spending_enabled) {
    const expenseTx = transactions.filter((t) => t.type === 'expense');
    const recentStartYmd = addDaysYmd(todayStr, -6);
    const historicalWindowStartYmd = addDaysYmd(todayStr, -62);

    const recentExpenses = expenseTx.filter(
      (t) => t.date >= recentStartYmd && t.date <= todayStr
    );
    const historicalExpenses = expenseTx.filter(
      (t) => t.date < recentStartYmd && t.date >= historicalWindowStartYmd
    );

    if (historicalExpenses.length >= 5 && recentExpenses.length > 0) {
      const oldestHistoricalYmd = historicalExpenses.reduce(
        (min, t) => (t.date < min ? t.date : min),
        historicalExpenses[0].date
      );
      const historicalSpanDays = diffDaysYmd(oldestHistoricalYmd, recentStartYmd);

      if (historicalSpanDays >= 14) {
        const priorWeeks = Math.max(2, Math.min(8, Math.ceil(historicalSpanDays / 7)));
        const historicalTotal = historicalExpenses.reduce(
          (acc, t) => acc + (Number(t.amount) || 0),
          0
        );
        const historicalWeeklyAvg = historicalTotal / priorWeeks;
        const recentTotal = recentExpenses.reduce(
          (acc, t) => acc + (Number(t.amount) || 0),
          0
        );
        const excessAmount = recentTotal - historicalWeeklyAvg;
        const minimumMaterialExcess = Math.max(500, minBalance * 0.5);

        if (
          historicalWeeklyAvg > 0 &&
          recentTotal >= historicalWeeklyAvg * 1.5 &&
          excessAmount >= minimumMaterialExcess
        ) {
          const weekKey = getIsoWeekKey(now);
          const alertKey = `unusual_spending:${weekKey}`;

          if (
            !isAlreadyKnownKey(alertKey) &&
            !isFrequencyThrottled('unusual_spending', preferences, prevLastSentByCategory, now)
          ) {
            const byCategory: Record<string, number> = {};
            for (const t of recentExpenses) {
              byCategory[t.category] = (byCategory[t.category] || 0) + (Number(t.amount) || 0);
            }
            const topEntry = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
            const pctAbove = Math.round(((recentTotal - historicalWeeklyAvg) / historicalWeeklyAvg) * 100);
            const severity: AlertSeverity = recentTotal >= historicalWeeklyAvg * 2 ? 'critical' : 'warning';
            const topCatPhrase = topEntry
              ? `, led by ${topEntry[0]} (${formatMoney(topEntry[1], currencySymbol)})`
              : '';

            acknowledgedKeys[alertKey] = now.toISOString();
            lastSentByCategory.unusual_spending = now.toISOString();
            toInsert.push({
              alert_key: alertKey,
              category: 'unusual_spending',
              severity,
              title: `Unusual Spending Spike (+${pctAbove}%)`,
              message: `Your last 7 days of spending (${formatMoney(recentTotal, currencySymbol)}) is ${pctAbove}% higher than your historical weekly average (${formatMoney(historicalWeeklyAvg, currencySymbol)})${topCatPhrase}.`,
              action_view: 'analytics',
              metadata: {
                recentTotal,
                historicalWeeklyAvg: Math.round(historicalWeeklyAvg),
                pctAbove,
                topCategory: topEntry?.[0] || null,
                topCategoryAmount: topEntry?.[1] || 0,
                weekKey,
              },
            });
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // D. BUDGET ALERTS (80%, 90%, 100% or custom percentages)
  // -------------------------------------------------------------------------
  if (preferences.budget_alert_enabled) {
    const thresholds = Array.from(
      new Set(
        (preferences.budget_alert_thresholds?.length
          ? preferences.budget_alert_thresholds
          : [80, 90, 100]
        )
          .map((n) => Math.round(Number(n)))
          .filter((n) => !isNaN(n) && n >= 10 && n <= 100)
      )
    ).sort((a, b) => a - b);

    const monthBudgets = budgets.filter((b) => b.month === currentMonth && Number(b.amount_limit) > 0);
    const monthExpenses = transactions.filter(
      (t) => t.type === 'expense' && t.date.startsWith(currentMonth)
    );

    for (const budget of monthBudgets) {
      const catLower = budget.category.trim().toLowerCase();
      const spent =
        catLower === 'overall'
          ? monthExpenses.reduce((acc, t) => acc + (Number(t.amount) || 0), 0)
          : monthExpenses
              .filter((t) => t.category.trim().toLowerCase() === catLower)
              .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

      const limit = Number(budget.amount_limit);
      if (limit <= 0 || spent <= 0) continue;

      const pct = (spent / limit) * 100;
      const crossedThresholds = thresholds.filter((th) => pct >= th);
      if (crossedThresholds.length === 0) continue;

      const newlyCrossed = crossedThresholds.filter(
        (th) => !isAlreadyKnownKey(`budget:${currentMonth}:${catLower}:${th}`)
      );

      if (newlyCrossed.length > 0) {
        if (isFrequencyThrottled('budget_alert', preferences, prevLastSentByCategory, now)) {
          continue;
        }

        const highestNew = newlyCrossed[newlyCrossed.length - 1];
        const alertKey = `budget:${currentMonth}:${catLower}:${highestNew}`;

        // Mark all crossed thresholds up to highestNew as acknowledged so lower ones don't fire later
        for (const th of newlyCrossed) {
          acknowledgedKeys[`budget:${currentMonth}:${catLower}:${th}`] = now.toISOString();
        }
        lastSentByCategory.budget_alert = now.toISOString();

        const severity: AlertSeverity =
          highestNew >= 100 || pct >= 100
            ? 'critical'
            : highestNew >= 90
            ? 'warning'
            : 'warning';
        const isExceeded = pct >= 100;
        const title = isExceeded
          ? `${budget.category} Budget Exceeded (${Math.round(pct)}%)`
          : `${budget.category} Budget Reached ${highestNew}%`;
        const message = `You have spent ${formatMoney(spent, currencySymbol)} of your ${formatMoney(limit, currencySymbol)} ${budget.category} budget for ${monthLabel} (${Math.round(pct)}% utilized).`;

        toInsert.push({
          alert_key: alertKey,
          category: 'budget_alert',
          severity,
          title,
          message,
          action_view: 'budgets',
          metadata: {
            budgetCategory: budget.category,
            month: currentMonth,
            threshold: highestNew,
            spent,
            limit,
            percentUsed: Math.round(pct),
          },
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // E. UPCOMING PAYMENTS (Recurring Expenses & Registered Bills)
  // -------------------------------------------------------------------------
  const reminderWindowDays = Math.max(1, Number(preferences.upcoming_payment_days) || 7);
  if (preferences.upcoming_payment_enabled) {
    const activeBills = bills.filter((b) => b.status !== 'paid' && b.auto_remind !== false);

    for (const bill of activeBills) {
      const daysUntilDue = diffDaysYmd(todayStr, bill.due_date);
      if (daysUntilDue > reminderWindowDays) continue;

      let stage: string;
      let severity: AlertSeverity;
      let title: string;
      let message: string;

      if (daysUntilDue < 0) {
        const overdueDays = Math.abs(daysUntilDue);
        stage = 'overdue';
        severity = 'critical';
        title = `Overdue Bill: ${bill.title}`;
        message = `${formatMoney(Number(bill.amount), currencySymbol)} (${bill.category}) was due ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'} ago on ${formatShortDate(bill.due_date)}.`;
      } else if (daysUntilDue === 0) {
        stage = 'due_today';
        severity = 'critical';
        title = `Payment Due Today: ${bill.title}`;
        message = `${formatMoney(Number(bill.amount), currencySymbol)} for ${bill.category} is due today (${formatShortDate(bill.due_date)}).`;
      } else if (daysUntilDue <= 3) {
        stage = 'due_3d';
        severity = 'warning';
        title = `Upcoming Payment in ${daysUntilDue} ${daysUntilDue === 1 ? 'Day' : 'Days'}: ${bill.title}`;
        message = `${formatMoney(Number(bill.amount), currencySymbol)} (${bill.category}) is due on ${formatShortDate(bill.due_date)}.`;
      } else {
        stage = 'due_window';
        severity = 'info';
        title = `Upcoming Payment: ${bill.title}`;
        message = `${formatMoney(Number(bill.amount), currencySymbol)} (${bill.category}) is scheduled in ${daysUntilDue} days on ${formatShortDate(bill.due_date)}.`;
      }

      const alertKey = `upcoming_payment:${bill.id}:${bill.due_date}:${stage}`;
      if (
        !isAlreadyKnownKey(alertKey) &&
        !isFrequencyThrottled('upcoming_payment', preferences, prevLastSentByCategory, now)
      ) {
        acknowledgedKeys[alertKey] = now.toISOString();
        lastSentByCategory.upcoming_payment = now.toISOString();
        toInsert.push({
          alert_key: alertKey,
          category: 'upcoming_payment',
          severity,
          title,
          message,
          action_view: 'bills',
          metadata: {
            billId: bill.id,
            billTitle: bill.title,
            amount: Number(bill.amount),
            dueDate: bill.due_date,
            daysUntilDue,
            stage,
          },
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // F. NEGATIVE CASH FLOW
  // -------------------------------------------------------------------------
  if (preferences.negative_cash_flow_enabled && transactions.length >= 4) {
    // Group by calendar month YYYY-MM
    const monthlyTotals = new Map<string, { income: number; expense: number; count: number }>();
    for (const t of transactions) {
      const m = (t.date || '').substring(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) continue;
      const entry = monthlyTotals.get(m) || { income: 0, expense: 0, count: 0 };
      const val = Number(t.amount) || 0;
      if (t.type === 'income') entry.income += val;
      else if (t.type === 'expense') entry.expense += val;
      entry.count += 1;
      monthlyTotals.set(m, entry);
    }

    const sortedMonths = Array.from(monthlyTotals.keys()).sort();
    let consecutiveNegative = false;
    let p1Label = '';
    let p2Label = '';
    let p1Net = 0;
    let p2Net = 0;

    if (sortedMonths.length >= 2) {
      const m1 = sortedMonths[sortedMonths.length - 2];
      const m2 = sortedMonths[sortedMonths.length - 1];
      const d1 = monthlyTotals.get(m1)!;
      const d2 = monthlyTotals.get(m2)!;

      if (
        d1.count >= 2 &&
        d2.count >= 2 &&
        d1.expense > 0 &&
        d2.expense > 0 &&
        d1.income - d1.expense < 0 &&
        d2.income - d2.expense < 0
      ) {
        consecutiveNegative = true;
        p1Label = parseLocalYmd(`${m1}-01`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        p2Label = parseLocalYmd(`${m2}-01`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        p1Net = Math.round(d1.income - d1.expense);
        p2Net = Math.round(d2.income - d2.expense);
      }
    } else {
      // Fallback: check two consecutive 30-day windows if history spans >= 30 days within single/partial month boundaries
      const w2Start = addDaysYmd(todayStr, -29);
      const w1Start = addDaysYmd(todayStr, -59);
      const w1Tx = transactions.filter((t) => t.date >= w1Start && t.date < w2Start);
      const w2Tx = transactions.filter((t) => t.date >= w2Start && t.date <= todayStr);

      if (w1Tx.length >= 2 && w2Tx.length >= 2) {
        const w1Inc = w1Tx.filter((t) => t.type === 'income').reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const w1Exp = w1Tx.filter((t) => t.type === 'expense').reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const w2Inc = w2Tx.filter((t) => t.type === 'income').reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const w2Exp = w2Tx.filter((t) => t.type === 'expense').reduce((a, b) => a + (Number(b.amount) || 0), 0);

        if (w1Exp > 0 && w2Exp > 0 && w1Inc - w1Exp < 0 && w2Inc - w2Exp < 0) {
          consecutiveNegative = true;
          p1Label = 'Prior 30 days';
          p2Label = 'Last 30 days';
          p1Net = Math.round(w1Inc - w1Exp);
          p2Net = Math.round(w2Inc - w2Exp);
        }
      }
    }

    const totalDeficit = Math.abs(p1Net + p2Net);
    if (consecutiveNegative && totalDeficit >= Math.max(200, minBalance * 0.2)) {
      const alertKey = `negative_cash_flow:${currentMonth}`;
      if (
        !isAlreadyKnownKey(alertKey) &&
        !isFrequencyThrottled('negative_cash_flow', preferences, prevLastSentByCategory, now)
      ) {
        acknowledgedKeys[alertKey] = now.toISOString();
        lastSentByCategory.negative_cash_flow = now.toISOString();
        toInsert.push({
          alert_key: alertKey,
          category: 'negative_cash_flow',
          severity: totalDeficit >= minBalance * 2 ? 'critical' : 'warning',
          title: 'Sustained Negative Cash Flow',
          message: `Expenses exceeded income across your last two periods (${p1Label}: ${formatMoney(p1Net, currencySymbol)}; ${p2Label}: ${formatMoney(p2Net, currencySymbol)}), reducing reserves by ${formatMoney(totalDeficit, currencySymbol)}.`,
          action_view: 'analytics',
          metadata: {
            period1Label: p1Label,
            period1Net: p1Net,
            period2Label: p2Label,
            period2Net: p2Net,
            totalDeficit,
          },
        });
      }
    }
  }

  return {
    toInsert,
    toUpdate,
    nextAlertState: {
      active_episodes: activeEpisodes,
      acknowledged_keys: acknowledgedKeys,
      last_sent_by_category: lastSentByCategory,
    },
  };
}
