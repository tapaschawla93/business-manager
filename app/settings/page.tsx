'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { Download, Package2, Upload } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/withTimeout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/PageHeader';
import { PageLoadingSkeleton } from '@/components/layout/PageLoadingSkeleton';
import { SessionRedirectNotice } from '@/components/SessionRedirectNotice';
import { downloadBackupWorkbook } from '@/lib/excel/downloadBackupWorkbook';
import { parseWorkbook } from '@/lib/excel/parseWorkbook';
import { uploadWorkbook, WORKBOOK_UPLOAD_PARTIAL_APPLY_NOTE } from '@/lib/excel/uploadWorkbook';
import { SaleTagsSettingsCard } from '@/app/settings/components/SaleTagsSettingsCard';
import { BusinessNameSettingsCard } from '@/app/settings/components/BusinessNameSettingsCard';
import { TeamMembersSettingsCard } from '@/app/settings/components/TeamMembersSettingsCard';
import { GoogleSheetBackupCard } from '@/app/settings/components/GoogleSheetBackupCard';
import { devError } from '@/lib/devLog';

export default function SettingsPage() {
  const router = useRouter();
  const [authGate, setAuthGate] = useState<'loading' | 'guest' | 'signed_in'>('loading');
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const restoreUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    void (async () => {
      try {
        const { data, error } = await withTimeout(
          supabase.auth.getUser(),
          25_000,
          'Sign-in check timed out. Check your network, then refresh.',
        );
        if (error || !data.user) {
          router.replace('/login');
          setAuthGate('guest');
          return;
        }
        setAuthGate('signed_in');
        const { data: prof } = await supabase.from('profiles').select('business_id').maybeSingle();
        setBusinessId((prof?.business_id as string | undefined) ?? null);
      } catch {
        setAuthGate('guest');
        router.replace('/login');
      }
    })();
  }, [router]);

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

  if (authGate === 'loading') {
    return <PageLoadingSkeleton />;
  }

  if (authGate === 'guest') {
    return <SessionRedirectNotice to="login" />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader
        title="Settings"
        description="Tags, defaults, a Google Sheet copy, and a local Excel file. CSV templates and uploads live on each module (⋮ menu)."
      />

      <BusinessNameSettingsCard businessId={businessId} />
      <SaleTagsSettingsCard businessId={businessId} />
      <TeamMembersSettingsCard />
      <GoogleSheetBackupCard businessId={businessId} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Products</CardTitle>
          <CardDescription>Catalog names, prices, and costs used when recording sales.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" variant="outline" className="h-12 w-full max-w-md justify-between px-4 font-medium" asChild>
            <Link href="/products">
              <span>Open products</span>
              <Package2 className="h-4 w-4 text-primary" aria-hidden />
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Backup workbook</CardTitle>
          <CardDescription>
            Download a full <code className="text-xs">.xlsx</code> backup, or restore from a backup file. For import
            order and per-sheet CSV, see{' '}
            <Link href="/help" className="font-semibold text-primary underline-offset-4 hover:underline">
              Help
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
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
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full max-w-md justify-between px-4 font-medium"
            disabled={busy !== null}
            onClick={() => void handleBackup()}
          >
            <span>{busy === 'backup' ? 'Downloading…' : 'Export backup (.xlsx)'}</span>
            <Download className="h-4 w-4 text-primary" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full max-w-md justify-between px-4 font-medium"
            disabled={busy !== null}
            onClick={() => restoreUploadRef.current?.click()}
          >
            <span>{busy === 'restore' ? 'Restoring…' : 'Restore'}</span>
            <Upload className="h-4 w-4 text-primary" aria-hidden />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
