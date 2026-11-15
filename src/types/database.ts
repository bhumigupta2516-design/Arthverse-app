/**
 * ARTHVERSE Database & Entity Definitions
 */

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CAD' | 'AUD' | 'SGD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  rateToInr: number;
}

export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', rateToInr: 1.0 },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', rateToInr: 85.0 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', rateToInr: 92.0 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', rateToInr: 108.0 },
  AED: { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', rateToInr: 23.1 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', rateToInr: 61.5 },
  AUD: { code: 'AUD', symbol: 'AU$', name: 'Australian Dollar', rateToInr: 54.8 },
  SGD: { code: 'SGD', symbol: 'SG$', name: 'Singapore Dollar', rateToInr: 63.4 },
};

export type IncomePattern = 'fixed' | 'irregular' | 'multiple';

export interface Profile {
  id: string;
  display_name: string;
  full_name: string | null;
  currency: CurrencyCode;
  income_pattern: IncomePattern;
  starting_balance: number;
  expected_next_income_date: string | null;
  expected_next_income_amount: number;
  preferred_monthly_budget: number;
  onboarding_completed: boolean;
  created_at?: string;
  updated_at?: string;
}

export type TransactionType = 'income' | 'expense';
export type PaymentMethod = 'Cash' | 'UPI' | 'Debit Card' | 'Credit Card' | 'Bank Transfer' | 'Other';

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  icon?: string;
  color?: string;
  is_default?: boolean;
  created_at?: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  category_id?: string | null;
  date: string; // YYYY-MM-DD
  payment_method: PaymentMethod;
  description?: string | null;
  tags?: string[];
  created_at?: string;
}

export interface Budget {
  id: string;
  user_id: string;
  month: string; // YYYY-MM
  category: string; // 'Overall' or category name
  amount_limit: number;
  alert_threshold: number; // percentage (e.g. 80)
  created_at?: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  category?: string;
  notes?: string | null;
  created_at?: string;
}

export interface EmergencyFund {
  id: string;
  user_id: string;
  target_amount: number;
  current_amount: number;
  months_coverage: number;
  updated_at?: string;
}

export type BillStatus = 'upcoming' | 'paid' | 'overdue';
export type RecurrencePattern = 'one-time' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Bill {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  due_date: string; // YYYY-MM-DD
  category: string;
  status: BillStatus;
  recurrence: RecurrencePattern;
  auto_remind: boolean;
  notes?: string | null;
  created_at?: string;
}

export interface RunwayAnalysis {
  liquidBalance: number;
  averageDailyBurn: number;
  rawRunwayDays: number | null; // null if burn <= 0
  unassistedRunwayDate: string | null;
  upcomingObligations30d: number;
  safeDailySpend: number;
  nextIncomeDays: number | null;
  expectedNextIncomeAmount: number;
  expectedNextIncomeDate: string | null;
  survivalStatus: 'comfortable' | 'stable' | 'caution' | 'critical' | 'insufficient_data';
  confidenceScore: 'low' | 'medium' | 'high';
  deficitProjectedDate: string | null;
  deficitAmount: number;
  assumptions: string[];
  projectionPoints: {
    dayOffset: number;
    date: string;
    projectedBalance: number;
    hasIncomeEvent?: boolean;
    hasBillEvent?: boolean;
  }[];
}

export interface AiInsightResponse {
  insights: {
    category: 'runway' | 'spending' | 'budget' | 'opportunity';
    title: string;
    description: string;
    urgency: 'low' | 'medium' | 'high';
    actionText?: string;
  }[];
  summary: string;
  timestamp: string;
  source?: 'gemini' | 'fallback';
  model?: string;
  warning?: string;
}
