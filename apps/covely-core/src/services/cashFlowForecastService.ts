export type RecurringFrequency = 'weekly' | 'fortnightly' | 'monthly' | 'quarterly' | 'yearly';
export interface RecurringItem {
  label: string;
  type: 'expense' | 'income';
  frequency: RecurringFrequency;
  intervalDays: number;
  avgAmount: number;
  nextDates: string[];
  confidence: 'high' | 'medium' | 'low';
  categoryId: string | null;
}
export interface ForecastDay {
  date: string;
  projectedBalance: number;
  incoming: number;
  outgoing: number;
  isNegative: boolean;
}
export interface CashFlowForecast {
  todayBalance: number;
  items: RecurringItem[];
  forecast: ForecastDay[];
  lowestBalance: number;
  negativeDays: string[];
  accountNames: string[];
}
export async function buildCashFlowForecast(horizonDays: 30 | 60 | 90, accountIds?: string[]): Promise<CashFlowForecast> {
  return {
    todayBalance: 0,
    items: [],
    forecast: [],
    lowestBalance: 0,
    negativeDays: [],
    accountNames: []
  };
}
