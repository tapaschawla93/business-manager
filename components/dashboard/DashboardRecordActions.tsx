'use client';

import Link from 'next/link';
import { ShoppingCart, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';

export function DashboardRecordActions() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Link
        href="/sales?new=1"
        className={cn(
          'group flex min-h-[4.5rem] items-center gap-3 rounded-2xl border border-primary/15 bg-primary px-4 py-3.5 text-primary-foreground shadow-sm shadow-primary/20 transition-colors',
          'hover:bg-primary/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          'md:min-h-[5rem] md:px-5',
        )}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <ShoppingCart className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-semibold tracking-tight md:text-lg">Record Sales</span>
          <span className="block text-sm text-primary-foreground/80">Add a new sale</span>
        </span>
      </Link>

      <Link
        href="/expenses?new=1"
        className={cn(
          'group flex min-h-[4.5rem] items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3.5 text-foreground shadow-sm transition-colors',
          'hover:border-primary/25 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          'md:min-h-[5rem] md:px-5',
        )}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Wallet className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-semibold tracking-tight md:text-lg">Record Expenses</span>
          <span className="block text-sm text-muted-foreground">Add a new expense</span>
        </span>
      </Link>
    </div>
  );
}
