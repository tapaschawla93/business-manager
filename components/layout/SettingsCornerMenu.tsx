'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Download, FileSpreadsheet, Package2, Settings, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { downloadBackupWorkbook } from '@/lib/excel/downloadBackupWorkbook';
import { parseWorkbook } from '@/lib/excel/parseWorkbook';
import { uploadWorkbook, WORKBOOK_UPLOAD_PARTIAL_APPLY_NOTE } from '@/lib/excel/uploadWorkbook';
import { downloadSheetCopy } from '@/lib/googleSheet/downloadSheetCopy';
import type { CopyMenuState } from '@/lib/googleSheet/copyAvailability';
import { GoogleSheetCopyEntry } from '@/components/googleSheet/GoogleSheetCopyEntry';
import { devError } from '@/lib/devLog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function SettingsCornerMenu({
  onNavigate,
  sheetCopyState,
  onCopySheet,
}: {
  onNavigate?: () => void;
  sheetCopyState: CopyMenuState;
  onCopySheet: () => void;
}) {
  const restoreUploadRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'backup' | 'restore' | 'sheet' | null>(null);

  async function handleBackup() {
    setBusy('backup');
    try {
      await downloadBackupWorkbook(getSupabaseClient());
      toast.success('Backup downloaded');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Backup failed');
    } finally {
      setBusy(null);
    }
  }

  async function handleSheetExcel() {
    setBusy('sheet');
    try {
      await downloadSheetCopy();
      toast.success('Excel file downloaded');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not download the Excel file');
    } finally {
      setBusy(null);
    }
  }

  async function handleRestoreWorkbook(file: File) {
    setBusy('restore');
    try {
      const wb = await parseWorkbook(file);
      const summary = await uploadWorkbook(getSupabaseClient(), wb);
      let msg = `Restore: ${summary.added} added, ${summary.skipped} skipped, ${summary.errors.length} errors.`;
      if (summary.errors.length > 0) {
        msg += ` ${WORKBOOK_UPLOAD_PARTIAL_APPLY_NOTE}`;
        devError('settingsRestoreWorkbook', summary.errors);
      }
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Restore failed');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <input
        ref={restoreUploadRef}
        type="file"
        className="sr-only"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        aria-hidden
        tabIndex={-1}
        disabled={busy !== null}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleRestoreWorkbook(file);
          e.currentTarget.value = '';
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-10 w-full justify-start font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Settings menu"
          >
            <Settings className="mr-2 h-4 w-4" aria-hidden />
            Settings
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem asChild>
            <Link href="/settings" onClick={onNavigate}>
              <Settings className="mr-2 h-4 w-4" aria-hidden />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/products" onClick={onNavigate}>
              <Package2 className="mr-2 h-4 w-4" aria-hidden />
              Products
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={busy !== null}
            onSelect={(e) => {
              e.preventDefault();
              void handleBackup();
            }}
          >
            <Download className="mr-2 h-4 w-4" aria-hidden />
            {busy === 'backup' ? 'Downloading…' : 'Export backup'}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={busy !== null}
            onSelect={(e) => {
              e.preventDefault();
              restoreUploadRef.current?.click();
            }}
          >
            <Upload className="mr-2 h-4 w-4" aria-hidden />
            {busy === 'restore' ? 'Restoring…' : 'Restore'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <GoogleSheetCopyEntry
            presentation="menu"
            state={sheetCopyState}
            onCopy={() => {
              window.setTimeout(() => onCopySheet(), 0);
            }}
            onNavigate={onNavigate}
          />
          <DropdownMenuItem
            disabled={busy !== null}
            onSelect={() => void handleSheetExcel()}
          >
            <FileSpreadsheet className="mr-2 h-4 w-4" aria-hidden />
            {busy === 'sheet' ? 'Preparing Excel file…' : 'Download as Excel file'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
