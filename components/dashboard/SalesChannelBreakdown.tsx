'use client';

import { formatInrDisplay } from '@/lib/formatInr';
import type { SaleChannelBreakdown } from '@/lib/dashboard/saleChannelBreakdown';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const BAR_CLASS: Record<string, string> = {
  B2C: 'bg-primary',
  B2B: 'bg-sky-600',
  other: 'bg-muted-foreground/50',
};

export function SalesChannelBreakdownCard({ breakdown }: { breakdown: SaleChannelBreakdown }) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-base md:text-lg">B2B vs B2C sales</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total sales</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground md:text-3xl">
            {formatInrDisplay(breakdown.totalAmount)}
          </p>
          <p className="text-sm text-muted-foreground">
            {breakdown.totalCount} sale{breakdown.totalCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
          {breakdown.totalAmount > 0
            ? breakdown.buckets.map((bucket) => (
                <div
                  key={bucket.key}
                  className={cn('h-full', BAR_CLASS[bucket.key] ?? 'bg-muted-foreground/40')}
                  style={{ width: `${Math.max(bucket.share * 100, bucket.amount > 0 ? 2 : 0)}%` }}
                />
              ))
            : null}
        </div>

        <ul className="space-y-3">
          {breakdown.buckets.map((bucket) => (
            <li key={bucket.key} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span
                    className={cn('h-2.5 w-2.5 shrink-0 rounded-full', BAR_CLASS[bucket.key] ?? 'bg-muted-foreground/40')}
                    aria-hidden
                  />
                  {bucket.label}
                </p>
                <p className="pl-4 text-xs text-muted-foreground">
                  {bucket.count} sale{bucket.count === 1 ? '' : 's'} · {Math.round(bucket.share * 100)}%
                </p>
              </div>
              <p className="shrink-0 text-base font-bold tabular-nums text-foreground">
                {formatInrDisplay(bucket.amount)}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
