'use client';

import Link from 'next/link';
import { FileSpreadsheet } from 'lucide-react';
import { SHEET_SETUP_EXPLANATION, type CopyMenuState } from '@/lib/googleSheet/copyAvailability';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

export function GoogleSheetCopyEntry({
  presentation,
  state,
  onCopy,
  onNavigate,
}: {
  presentation: 'sidebar' | 'menu';
  state: CopyMenuState;
  onCopy: () => void;
  onNavigate?: () => void;
}) {
  if (state === 'loading') return null;

  if (state === 'needs_setup') {
    if (presentation === 'menu') {
      return (
        <DropdownMenuItem asChild>
          <Link href="/settings#google-sheet" onClick={onNavigate}>
            Set up Google Sheet copy
          </Link>
        </DropdownMenuItem>
      );
    }
    return (
      <Button asChild variant="outline" className="h-auto w-full justify-start whitespace-normal py-2 text-left font-semibold">
        <Link href="/settings#google-sheet" onClick={onNavigate}>
          <FileSpreadsheet className="mr-2 h-4 w-4 shrink-0" aria-hidden />
          <span className="flex min-w-0 flex-col items-start">
            <span>Set up Google Sheet</span>
            <span className="text-xs font-normal text-muted-foreground">{SHEET_SETUP_EXPLANATION}</span>
          </span>
        </Link>
      </Button>
    );
  }

  if (presentation === 'menu') {
    return <DropdownMenuItem onSelect={onCopy}>Copy to Google Sheet now</DropdownMenuItem>;
  }

  return (
    <Button type="button" variant="outline" className="h-10 w-full justify-start font-semibold" onClick={onCopy}>
      <FileSpreadsheet className="mr-2 h-4 w-4" aria-hidden />
      Copy to Google Sheet now
    </Button>
  );
}
