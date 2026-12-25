import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readRepoFile(relativePath: string): string {
  return readFileSync(path.resolve(__dirname, '../..', relativePath), 'utf8');
}

describe('dashboard and home UI contracts', () => {
  it('renders Record Sales and Record Expenses as unpressed side-by-side tiles', () => {
    const source = readRepoFile('components/dashboard/DashboardRecordActions.tsx');
    expect(source).toContain('DASHBOARD_ACTION_GRID_CLASS');
    expect(source).toContain('Record Sales');
    expect(source).toContain('Record Expenses');
    expect(source).toContain('bg-card');
    expect(source).not.toMatch(/bg-primary px-4/);
    expect(source).not.toContain('text-primary-foreground');
  });

  it('shows only Today\'s Sales and Net on the Today summary', () => {
    const totals = readRepoFile('components/dashboard/TodayTotals.tsx');
    const page = readRepoFile('app/page.tsx');
    expect(totals).toContain('TODAY_SUMMARY_GRID_CLASS');
    expect(totals).toContain('buildTodaySummaryTiles');
    expect(totals).not.toContain("Today's Expenses");
    expect(page).toContain('<TodayTotals sales={todayKpis.total_revenue} net={todayKpis.gross_profit} />');
    expect(page).not.toContain('expenses={todayKpis.total_expenses}');
  });

  it('uses a stacked monthly chart and removes the profit tiles under it', () => {
    const source = readRepoFile('components/dashboard/MonthlyPerformanceChart.tsx');
    expect(source).toContain('stackId="month"');
    expect(source).toContain('MONTHLY_CHART_COLORS.sales');
    expect(source).toContain('MONTHLY_CHART_COLORS.expenses');
    expect(source).toContain('MONTHLY_CHART_COLORS.profit');
    expect(source).toContain('MONTHLY_CHART_COLORS.loss');
    expect(source).toContain('Profit / Loss');
    expect(source).toContain('monthlyChartTooltipRows');
    expect(source).not.toContain('profit tiles');
    expect(source).not.toMatch(/\{row\.label\} profit/);
  });

  it('puts a Home header button on non-dashboard signed-in pages', () => {
    const shell = readRepoFile('components/layout/AppShell.tsx');
    const button = readRepoFile('components/layout/HomeHeaderButton.tsx');
    expect(shell).toContain('shouldShowHomeButton');
    expect(shell).toContain('HomeHeaderButton');
    expect(button).toContain('aria-label="Home"');
    expect(button).toContain('href="/"');
    expect(button).toContain('title="Home"');
  });
});
