'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInrDisplay } from '@/lib/formatInr';
import { buildMonthlyChartPoints } from '@/lib/dashboard/monthlyChart';
import type { MonthlyPerformanceRow } from '@/lib/queries/dashboard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Props = {
  rows: MonthlyPerformanceRow[];
  /** Legend / tooltip label for the expense bar (`dataKey` stays `expenses`). */
  counterpartyBarName?: string;
};

export function MonthlyPerformanceChart({
  rows,
  counterpartyBarName = 'Expenses',
}: Props) {
  const chartRows = buildMonthlyChartPoints(rows);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base md:text-lg">Monthly performance</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-[260px] w-full md:h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis
                domain={[0, 'auto']}
                tick={{ fontSize: 12 }}
                tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatInrDisplay(Number(value ?? 0)),
                  name === 'expenses' ? counterpartyBarName : 'Revenue',
                ]}
              />
              <Legend
                formatter={(value) => (value === 'expenses' ? counterpartyBarName : 'Revenue')}
              />
              <Bar dataKey="revenue" name="revenue" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar
                name="expenses"
                dataKey="expenses"
                fill="#dc2626"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {chartRows.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {chartRows.map((row) => (
              <div
                key={`${row.label}-${row.profitLabel}`}
                className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {row.label} profit
                </p>
                <p
                  className={cn(
                    'mt-0.5 text-base font-bold tabular-nums md:text-lg',
                    row.profitTone === 'negative'
                      ? 'text-finance-negative'
                      : row.profitTone === 'positive'
                        ? 'text-finance-positive'
                        : 'text-foreground',
                  )}
                >
                  {row.profitLabel}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No monthly figures for this period.</p>
        )}
      </CardContent>
    </Card>
  );
}
