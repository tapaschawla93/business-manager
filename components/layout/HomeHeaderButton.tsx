'use client';

import Link from 'next/link';
import { Home } from 'lucide-react';
import { cn } from '@/lib/utils';

export function HomeHeaderButton({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Home"
      title="Home"
      className={cn(
        'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-card text-foreground shadow-sm transition-colors',
        'hover:border-primary/30 hover:bg-accent/70 hover:text-primary',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        'active:scale-[0.97] active:bg-accent',
        className,
      )}
    >
      <Home className="h-5 w-5" aria-hidden strokeWidth={2.15} />
    </Link>
  );
}
