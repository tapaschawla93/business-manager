'use client';

import { formatInrDisplay, formatInrSigned } from '@/lib/formatInr';
import { cn } from '@/lib/utils';

export function TodayTotals({
  sales,
  expenses,
  net,
}: {
  sales: number;
  expenses: number;
  net: number;
}) {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Today">
      <TodayStat label="Today's Sales" value={formatInrDisplay(sales)} valueClassName="text-finance-positive" />
      <TodayStat label="Today's Expenses" value={formatInrDisplay(expenses)} valueClassName="text-finance-negative" />
      <TodayStat
        label="Net"
        value={formatInrSigned(net)}
        valueClassName={net < 0 ? 'text-finance-negative' : 'text-finance-positive'}
      />
    </section>
  );
}

function TodayStat({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card px-4 py-4 shadow-sm md:px-5 md:py-5">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold tabular-nums tracking-tight md:text-3xl', valueClassName)}>{value}</p>
    </div>
  );
}
