import { describe, expect, it } from 'vitest';
import {
  MONTHLY_CHART_COLORS,
  buildMonthlyChartPoints,
  monthlyChartTooltipRows,
  monthlyChartTopSegment,
} from '@/lib/dashboard/monthlyChart';

describe('buildMonthlyChartPoints', () => {
  it('keeps a loss month negative and labels it in red-ready signed rupees', () => {
    const [point] = buildMonthlyChartPoints([
      { month: 3, year: 2026, revenue: 1000, expenses: 1600, profit: -600 },
    ]);
    expect(point?.profit).toBe(-600);
    expect(point?.profit).toBeLessThan(0);
    expect(point?.profitLabel).toMatch(/^-₹/);
    expect(point?.profitTone).toBe('negative');
    expect(point?.revenue).toBe(1000);
    expect(point?.expenses).toBe(1600);
  });

  it('does not clamp negative profit to zero even if the stored profit is already negative', () => {
    const points = buildMonthlyChartPoints([
      { month: 1, year: 2026, revenue: 200, expenses: 50, profit: 150 },
      { month: 2, year: 2026, revenue: 80, expenses: 140, profit: -60 },
    ]);
    expect(points[1]?.profit).toBe(-60);
    expect(points[1]?.profitLabel).toContain('-₹');
    expect(points[0]?.profitTone).toBe('positive');
  });

  it('stacks Sales, Expenses, then Profit or absolute Loss for each month', () => {
    const [profitMonth, lossMonth, flatMonth] = buildMonthlyChartPoints([
      { month: 1, year: 2026, revenue: 200, expenses: 50, profit: 150 },
      { month: 2, year: 2026, revenue: 80, expenses: 140, profit: -60 },
      { month: 3, year: 2026, revenue: 90, expenses: 90, profit: 0 },
    ]);

    expect(profitMonth?.sales).toBe(200);
    expect(profitMonth?.expensesSegment).toBe(50);
    expect(profitMonth?.profitSegment).toBe(150);
    expect(profitMonth?.lossSegment).toBe(0);
    expect(monthlyChartTopSegment(profitMonth!)).toBe('profitSegment');

    expect(lossMonth?.sales).toBe(80);
    expect(lossMonth?.expensesSegment).toBe(140);
    expect(lossMonth?.profitSegment).toBe(0);
    expect(lossMonth?.lossSegment).toBe(60);
    expect(monthlyChartTopSegment(lossMonth!)).toBe('lossSegment');

    expect(flatMonth?.profitSegment).toBe(0);
    expect(flatMonth?.lossSegment).toBe(0);
    expect(monthlyChartTopSegment(flatMonth!)).toBe('expenses');
  });

  it('uses blue, orange, green, and red tones for the stacked series', () => {
    expect(MONTHLY_CHART_COLORS.sales).toMatch(/^#3B82F6$/i);
    expect(MONTHLY_CHART_COLORS.expenses).toMatch(/^#F59E0B$/i);
    expect(MONTHLY_CHART_COLORS.profit).toMatch(/^#16A34A$/i);
    expect(MONTHLY_CHART_COLORS.loss).toMatch(/^#DC2626$/i);
  });
});

describe('monthlyChartTooltipRows', () => {
  it('shows sales, expenses, and signed profit or loss for a tapped month', () => {
    const [lossMonth] = buildMonthlyChartPoints([
      { month: 4, year: 2026, revenue: 500, expenses: 800, profit: -300 },
    ]);
    const rows = monthlyChartTooltipRows(lossMonth!);
    expect(rows.map((row) => row.label)).toEqual(['Revenue/Sales', 'Expenses', 'Profit/Loss']);
    expect(rows[0]?.value).toMatch(/^₹/);
    expect(rows[2]?.value).toMatch(/^-₹/);
    expect(rows[2]?.tone).toBe('negative');
  });
});
