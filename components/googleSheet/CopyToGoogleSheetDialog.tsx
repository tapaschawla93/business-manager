'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { copyToGoogleSheet } from '@/lib/googleSheet/copyClient';
import { SHEET_OVERWRITE_WARNING } from '@/lib/googleSheet/tabs';
import type { CopyDoneEvent, CopyProgressEvent } from '@/lib/googleSheet/progress';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const STEPS: Array<{ id: CopyProgressEvent['phase']; label: string }> = [
  { id: 'access', label: 'Checking your sign-in and this business' },
  { id: 'read', label: 'Reading this business' },
  { id: 'write', label: 'Replacing the app tabs' },
];

type Phase = 'confirm' | 'working' | 'success' | 'error';

export function CopyToGoogleSheetDialog({
  open,
  onOpenChange,
  onCopied,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCopied?: (copiedAtIso: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>('confirm');
  const [step, setStep] = useState<CopyProgressEvent['phase']>('access');
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<CopyDoneEvent | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhase('confirm');
    setStep('access');
    setMessage(null);
    setResult(null);
  }, [open]);

  async function startCopy() {
    setPhase('working');
    setStep('access');
    setMessage('Checking your sign-in and this business…');
    setResult(null);
    try {
      const { data, error } = await getSupabaseClient().auth.getSession();
      const token = data.session?.access_token;
      if (error || !token) {
        throw new Error('Sign in again, then try the copy.');
      }
      const done = await copyToGoogleSheet({
        accessToken: token,
        onProgress: (event) => {
          setStep(event.phase);
          setMessage(event.message);
        },
      });
      setResult(done);
      setPhase('success');
      onCopied?.(done.copiedAt);
    } catch (error) {
      setPhase('error');
      setMessage(error instanceof Error ? error.message : 'The copy did not finish. Try again in a minute.');
    }
  }

  const stepIndex = STEPS.findIndex((item) => item.id === step);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && phase === 'working') return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-w-lg"
        onInteractOutside={(event) => {
          if (phase === 'working') event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (phase === 'working') event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {phase === 'success' ? 'Copied to your Google Sheet' : phase === 'error' ? 'Copy did not finish' : 'Copy to Google Sheet now'}
          </DialogTitle>
          {phase === 'confirm' ? (
            <DialogDescription>
              This copies the business you are signed in to. Supabase stays the database. The sheet is a snapshot you can read.
            </DialogDescription>
          ) : null}
        </DialogHeader>

        {phase === 'confirm' ? (
          <p className="rounded-lg border border-amber-300/80 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
            {SHEET_OVERWRITE_WARNING}
          </p>
        ) : null}

        {phase === 'working' ? (
          <div className="space-y-3" aria-live="polite">
            <ol className="space-y-1 text-sm">
              {STEPS.map((item, index) => (
                <li key={item.id} className={index === stepIndex ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                  {index < stepIndex ? 'Done. ' : index === stepIndex ? 'Working. ' : ''}
                  {item.label}
                </li>
              ))}
            </ol>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
        ) : null}

        {phase === 'success' && result ? (
          <div className="space-y-2 text-sm">
            <p>The app tabs were replaced. Your other tabs were left as they are.</p>
            <p className="font-medium text-foreground">Last copied {result.copiedAtLabel}</p>
          </div>
        ) : null}

        {phase === 'error' ? (
          <div className="space-y-2 text-sm">
            <p>{message}</p>
            <p>
              <Link href="/settings#google-sheet" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => onOpenChange(false)}>
                Open Google Sheet settings
              </Link>
            </p>
          </div>
        ) : null}

        <DialogFooter>
          {phase === 'confirm' ? (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void startCopy()}>
                Copy to Google Sheet now
              </Button>
            </>
          ) : null}
          {phase === 'success' && result ? (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button asChild>
                <a href={result.sheetUrl} target="_blank" rel="noopener noreferrer">
                  Open sheet
                </a>
              </Button>
            </>
          ) : null}
          {phase === 'error' ? (
            <Button type="button" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
