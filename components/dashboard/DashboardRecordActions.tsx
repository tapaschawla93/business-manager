'use client';

import Link from 'next/link';
import { ShoppingCart, Wallet } from 'lucide-react';
import { DASHBOARD_ACTION_GRID_CLASS } from '@/lib/dashboard/layout';
import { cn } from '@/lib/utils';

const TILE_CLASS = cn(
  'group flex min-h-[5.25rem] flex-col items-start justify-center gap-1.5 rounded-2xl border border-border/80 bg-card px-3 py-3 text-foreground shadow-sm transition-[transform,box-shadow,background-color,border-color] sm:flex-row sm:items-center sm:gap-2.5',
  'hover:border-primary/30 hover:bg-accent/50 hover:shadow-md',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  'active:scale-[0.98] active:border-primary/35 active:bg-accent/70 active:shadow-sm',
  'md:min-h-[5.5rem] md:gap-3 md:px-5 md:py-3.5',
);

export function DashboardRecordActions() {
  return (
    <div className={DASHBOARD_ACTION_GRID_CLASS}>
      <Link href="/sales?new=1" className={TILE_CLASS}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary md:h-11 md:w-11">
          <ShoppingCart className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-tight tracking-tight md:text-lg">Record Sales</span>
          <span className="mt-0.5 hidden text-sm text-muted-foreground sm:block">Add a new sale</span>
        </span>
      </Link>

      <Link href="/expenses?new=1" className={TILE_CLASS}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-700 md:h-11 md:w-11">
          <Wallet className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-tight tracking-tight md:text-lg">Record Expenses</span>
          <span className="mt-0.5 hidden text-sm text-muted-foreground sm:block">Add a new expense</span>
        </span>
      </Link>
    </div>
  );
}
