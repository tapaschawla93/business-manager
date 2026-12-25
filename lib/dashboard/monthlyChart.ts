import { formatInrDisplay, formatInrSigned } from '@/lib/formatInr';
import type { MonthlyPerformanceRow } from '@/lib/queries/dashboard';

export const MONTHLY_CHART_COLORS = {
  sales: '#3B82F6',
  expenses: '#F59E0B',
  profit: '#16A34A',
  loss: '#DC2626',
} as const;

export type MonthlyChartSegmentKey = 'sales' | 'expenses' | 'profitSegment' | 'lossSegment';

export type MonthlyChartPoint = {
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
  profitLabel: string;
  profitTone: 'positive' | 'negative' | 'neutral';
  /** Bottom stack segment (Sales). */
  sales: number;
  /** Middle stack segment (Expenses / scoped cost). */
  expensesSegment: number;
  /** Top stack segment when profit is zero or positive. */
  profitSegment: number;
  /** Top stack segment when profit is negative; uses absolute loss so the red cap is visible. */
  lossSegment: number;
  stackTotal: number;
};

export type MonthlyChartTooltipModel = {
  monthLabel: string;
  salesLabel: string;
  expensesLabel: string;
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
 * Chart series for monthly performance. Each month is one stacked bar:
 * Sales (bottom), Expenses (middle), then Profit or Loss (top).
 * Loss uses the absolute magnitude so a red cap is visible. Profit is never clamped.
 */
export function buildMonthlyChartPoints(rows: MonthlyPerformanceRow[]): MonthlyChartPoint[] {
  return rows.map((row) => {
    const profit = Number.isFinite(row.profit) ? row.profit : 0;
    const sales = nonNegative(row.revenue);
    const expensesSegment = nonNegative(row.expenses);
    const profitSegment = profit > 0 ? profit : 0;
    const lossSegment = profit < 0 ? Math.abs(profit) : 0;
    return {
      label: monthLabel(row.month, row.year),
      revenue: sales,
      expenses: expensesSegment,
      profit,
      profitLabel: formatInrSigned(profit),
      profitTone: profit < 0 ? 'negative' : profit > 0 ? 'positive' : 'neutral',
      sales,
      expensesSegment,
      profitSegment,
      lossSegment,
      stackTotal: sales + expensesSegment + profitSegment + lossSegment,
    };
  });
}

export function monthlyChartTopSegment(point: MonthlyChartPoint): MonthlyChartSegmentKey {
  if (point.lossSegment > 0) return 'lossSegment';
  if (point.profitSegment > 0) return 'profitSegment';
  if (point.expensesSegment > 0) return 'expenses';
  return 'sales';
}

export function buildMonthlyChartTooltip(point: MonthlyChartPoint): MonthlyChartTooltipModel {
  return {
    monthLabel: point.label,
    salesLabel: formatInrDisplay(point.revenue),
    expensesLabel: formatInrDisplay(point.expenses),
    profitLabel: point.profitLabel,
    profitTone: point.profitTone,
  };
}

export function monthlyChartTooltipRows(
  point: MonthlyChartPoint,
  expensesName = 'Expenses',
): Array<{ label: string; value: string; tone?: 'positive' | 'negative' | 'neutral' }> {
  const tooltip = buildMonthlyChartTooltip(point);
  return [
    { label: 'Revenue/Sales', value: tooltip.salesLabel },
    { label: expensesName, value: tooltip.expensesLabel },
    { label: 'Profit/Loss', value: tooltip.profitLabel, tone: tooltip.profitTone },
  ];
}
