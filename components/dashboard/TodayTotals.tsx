'use client';

import { TODAY_SUMMARY_GRID_CLASS } from '@/lib/dashboard/layout';
import { buildTodaySummaryTiles } from '@/lib/dashboard/todaySummary';
import { cn } from '@/lib/utils';

export function TodayTotals({ sales, net }: { sales: number; net: number }) {
  const tiles = buildTodaySummaryTiles(sales, net);

  return (
    <section className={TODAY_SUMMARY_GRID_CLASS} aria-label="Today">
      {tiles.map((tile) => (
        <div
          key={tile.key}
          className="flex aspect-square max-h-44 flex-col justify-center rounded-2xl border border-border/70 bg-card px-4 py-4 shadow-sm sm:aspect-auto sm:max-h-none sm:min-h-[8.5rem] md:min-h-[9.5rem] md:px-5 md:py-5"
        >
          <p className="text-sm font-semibold text-muted-foreground md:text-base">{tile.label}</p>
          <p
            className={cn(
              'mt-1 text-2xl font-bold tabular-nums tracking-tight md:text-4xl',
              tile.tone === 'negative' ? 'text-finance-negative' : 'text-finance-positive',
            )}
          >
            {tile.value}
          </p>
        </div>
      ))}
    </section>
  );
}
