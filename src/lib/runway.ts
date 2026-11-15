import { Transaction, Bill, Profile, RunwayAnalysis } from '../types/database';

/**
 * Calculates the Money Runway and forward-looking financial survival projection
 */
export function calculateRunway(
  profile: Profile,
  transactions: Transaction[],
  bills: Bill[],
  customBurnRateOverride?: number
): RunwayAnalysis {
  // 1. Calculate Current Net Liquid Balance
  // Starting balance + all historical income - all historical expenses
  let totalIncome = 0;
  let totalExpense = 0;

  for (const t of transactions) {
    const val = Number(t.amount) || 0;
    if (t.type === 'income') {
      totalIncome += val;
    } else if (t.type === 'expense') {
      totalExpense += val;
    }
  }

  const startingBalance = Number(profile.starting_balance) || 0;
  const liquidBalance = Math.round((startingBalance + totalIncome - totalExpense) * 100) / 100;

  // 2. Calculate Weighted Average Daily Spending (Burn Rate)
  const expenseTransactions = transactions.filter(t => t.type === 'expense');
  const assumptions: string[] = [];
  let confidenceScore: 'low' | 'medium' | 'high' = 'low';

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let averageDailyBurn = 0;

  if (customBurnRateOverride && customBurnRateOverride > 0) {
    averageDailyBurn = customBurnRateOverride;
    assumptions.push(`Using custom daily spending target of ₹${customBurnRateOverride.toLocaleString()}/day.`);
  } else if (expenseTransactions.length === 0) {
    // Fallback: If no expense history, estimate from preferred monthly budget or default
    if (profile.preferred_monthly_budget && profile.preferred_monthly_budget > 0) {
      averageDailyBurn = Math.round((profile.preferred_monthly_budget / 30) * 100) / 100;
      assumptions.push(`Derived baseline from your monthly budget target (₹${profile.preferred_monthly_budget.toLocaleString()}/mo).`);
    } else {
      averageDailyBurn = 300; // Sensible minimum student daily spend
      assumptions.push('Default baseline applied (₹300/day) until at least 3 transactions are recorded.');
    }
    confidenceScore = 'low';
  } else {
    // Sort transactions by date descending
    const sortedExpenses = [...expenseTransactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    // Look at past 30 days
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recent30DaysExpenses = sortedExpenses.filter(t => new Date(t.date) >= thirtyDaysAgo);

    if (recent30DaysExpenses.length >= 7) {
      confidenceScore = 'high';
      const recentTotal = recent30DaysExpenses.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      
      // Determine day span between oldest recent transaction and today (minimum 14 days to prevent 1-day spikes)
      const oldestDate = new Date(recent30DaysExpenses[recent30DaysExpenses.length - 1].date);
      const daysSpan = Math.max(14, Math.ceil((today.getTime() - oldestDate.getTime()) / (1000 * 60 * 60 * 24)));
      averageDailyBurn = Math.round((recentTotal / daysSpan) * 100) / 100;
      assumptions.push(`Burn rate calculated over your last ${daysSpan} days of active spending (${recent30DaysExpenses.length} transactions).`);
    } else if (sortedExpenses.length >= 3) {
      confidenceScore = 'medium';
      const totalAll = sortedExpenses.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      const oldestDate = new Date(sortedExpenses[sortedExpenses.length - 1].date);
      const daysSpan = Math.max(7, Math.ceil((today.getTime() - oldestDate.getTime()) / (1000 * 60 * 60 * 24)));
      averageDailyBurn = Math.round((totalAll / daysSpan) * 100) / 100;
      assumptions.push(`Burn rate estimated from initial ${sortedExpenses.length} transactions across ${daysSpan} days.`);
    } else {
      confidenceScore = 'low';
      const totalAll = sortedExpenses.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      averageDailyBurn = Math.max(200, Math.round((totalAll / Math.max(1, sortedExpenses.length * 2)) * 100) / 100);
      assumptions.push('Preliminary burn rate based on fewer than 3 expense records.');
    }
  }

  // 3. Upcoming Obligations in the next 30 days
  const thirtyDaysAhead = new Date(today);
  thirtyDaysAhead.setDate(thirtyDaysAhead.getDate() + 30);

  const upcomingBills = bills.filter(b => {
    if (b.status === 'paid') return false;
    const dueDate = new Date(b.due_date);
    return dueDate >= today && dueDate <= thirtyDaysAhead;
  });

  const upcomingObligations30d = upcomingBills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);
  if (upcomingObligations30d > 0) {
    assumptions.push(`Factored ₹${upcomingObligations30d.toLocaleString()} in ${upcomingBills.length} committed upcoming bills within 30 days.`);
  }

  // 4. Expected Next Income Details
  let nextIncomeDays: number | null = null;
  const expectedNextIncomeDate = profile.expected_next_income_date;
  const expectedNextIncomeAmount = Number(profile.expected_next_income_amount) || 0;

  if (expectedNextIncomeDate) {
    const incDate = new Date(expectedNextIncomeDate);
    const diffMs = incDate.getTime() - today.getTime();
    nextIncomeDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }

  // 5. Safe Daily Spending Allowance
  // If next income date is known: (Liquid Balance - upcoming bills before that income) / days until income
  // If not known: Liquid Balance / 30 days
  let safeDailySpend = 0;
  if (nextIncomeDays !== null && nextIncomeDays > 0) {
    const billsBeforeIncome = bills
      .filter(b => {
        if (b.status === 'paid') return false;
        const d = new Date(b.due_date);
        return d >= today && d <= new Date(expectedNextIncomeDate!);
      })
      .reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

    const availableForDiscretionary = Math.max(0, liquidBalance - billsBeforeIncome);
    safeDailySpend = Math.max(0, Math.round((availableForDiscretionary / nextIncomeDays) * 100) / 100);
    assumptions.push(`Safe Daily Spend bridges the next ${nextIncomeDays} days until expected income on ${expectedNextIncomeDate}.`);
  } else {
    const availableForDiscretionary = Math.max(0, liquidBalance - upcomingObligations30d);
    safeDailySpend = Math.max(0, Math.round((availableForDiscretionary / 30) * 100) / 100);
    assumptions.push('Safe Daily Spend computed on a standard 30-day runway window.');
  }

  // 6. Raw Runway Days (Unassisted: without considering future income)
  let rawRunwayDays: number | null = null;
  let unassistedRunwayDate: string | null = null;

  if (liquidBalance <= 0) {
    rawRunwayDays = 0;
    unassistedRunwayDate = today.toISOString().split('T')[0];
  } else if (averageDailyBurn > 0) {
    rawRunwayDays = Math.floor(liquidBalance / averageDailyBurn);
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + rawRunwayDays);
    unassistedRunwayDate = endDate.toISOString().split('T')[0];
  }

  // 7. 60-Day Day-by-Day Forward Simulation Points
  const projectionPoints: RunwayAnalysis['projectionPoints'] = [];
  let runningSimBalance = liquidBalance;
  let deficitProjectedDate: string | null = null;
  let deficitAmount = 0;

  for (let d = 0; d <= 60; d++) {
    const simDate = new Date(today);
    simDate.setDate(simDate.getDate() + d);
    const dateStr = simDate.toISOString().split('T')[0];

    let hasIncomeEvent = false;
    let hasBillEvent = false;

    if (d > 0) {
      // Deduct daily burn
      runningSimBalance -= averageDailyBurn;

      // Check for bills due on this date
      const dueOnDate = bills.filter(b => b.status !== 'paid' && b.due_date === dateStr);
      for (const bill of dueOnDate) {
        runningSimBalance -= Number(bill.amount) || 0;
        hasBillEvent = true;
      }

      // Check for expected income arrival
      if (expectedNextIncomeDate === dateStr && expectedNextIncomeAmount > 0) {
        runningSimBalance += expectedNextIncomeAmount;
        hasIncomeEvent = true;
      }
    }

    if (runningSimBalance < 0 && !deficitProjectedDate) {
      deficitProjectedDate = dateStr;
      deficitAmount = Math.abs(Math.round(runningSimBalance * 100) / 100);
    }

    projectionPoints.push({
      dayOffset: d,
      date: dateStr,
      projectedBalance: Math.round(runningSimBalance * 100) / 100,
      hasIncomeEvent,
      hasBillEvent,
    });
  }

  // 8. Overall Survival Status Determination
  let survivalStatus: RunwayAnalysis['survivalStatus'] = 'stable';

  if (transactions.length === 0 && liquidBalance <= 0) {
    survivalStatus = 'insufficient_data';
  } else if (liquidBalance < 0 || (rawRunwayDays !== null && rawRunwayDays <= 5)) {
    survivalStatus = 'critical';
  } else if (nextIncomeDays !== null && rawRunwayDays !== null && rawRunwayDays < nextIncomeDays) {
    // Current money runs out before next income arrives!
    survivalStatus = 'critical';
  } else if (rawRunwayDays !== null && rawRunwayDays < 14) {
    survivalStatus = 'caution';
  } else if (rawRunwayDays !== null && rawRunwayDays >= 45) {
    survivalStatus = 'comfortable';
  } else {
    survivalStatus = 'stable';
  }

  return {
    liquidBalance,
    averageDailyBurn,
    rawRunwayDays,
    unassistedRunwayDate,
    upcomingObligations30d,
    safeDailySpend,
    nextIncomeDays,
    expectedNextIncomeAmount,
    expectedNextIncomeDate,
    survivalStatus,
    confidenceScore,
    deficitProjectedDate,
    deficitAmount,
    assumptions,
    projectionPoints,
  };
}
