import { describe, expect, it } from 'vitest';
import { buildMonthlyChartPoints } from '@/lib/dashboard/monthlyChart';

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
});
