import { formatInrSigned } from '@/lib/formatInr';
import type { MonthlyPerformanceRow } from '@/lib/queries/dashboard';

export type MonthlyChartPoint = {
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
  profitLabel: string;
  profitTone: 'positive' | 'negative' | 'neutral';
};

function monthLabel(month: number, year: number): string {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleString('en-IN', { month: 'short' });
}

function nonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Chart series for monthly performance. Revenue and expenses stay on a zero
 * baseline. Profit is never clamped, so a loss month keeps its negative value.
 */
export function buildMonthlyChartPoints(rows: MonthlyPerformanceRow[]): MonthlyChartPoint[] {
  return rows.map((row) => {
    const profit = Number.isFinite(row.profit) ? row.profit : 0;
    return {
      label: monthLabel(row.month, row.year),
      revenue: nonNegative(row.revenue),
      expenses: nonNegative(row.expenses),
      profit,
      profitLabel: formatInrSigned(profit),
      profitTone: profit < 0 ? 'negative' : profit > 0 ? 'positive' : 'neutral',
    };
  });
}
