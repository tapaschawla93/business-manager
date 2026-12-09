'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Copy, Download } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { formatIstTimestamp } from '@/lib/googleSheet/dates';
import { downloadSheetCopy } from '@/lib/googleSheet/downloadSheetCopy';
import { DUPLICATE_SHEET_MESSAGE, isDuplicateSheetId } from '@/lib/googleSheet/copyAvailability';
import { isMissingSheetColumn } from '@/lib/googleSheet/errors';
import { googleSheetUrl, parseGoogleSheetId } from '@/lib/googleSheet/parseSheetId';
import { SHEET_OVERWRITE_WARNING } from '@/lib/googleSheet/tabs';
import { CopyToGoogleSheetDialog } from '@/components/googleSheet/CopyToGoogleSheetDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type FeatureStatus = {
  configured: boolean;
  serviceAccountEmail: string | null;
  message: string | null;
};

export function GoogleSheetBackupCard({ businessId }: { businessId: string | null }) {
  const [status, setStatus] = useState<FeatureStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [sheetUrl, setSheetUrl] = useState('');
  const [savedSheetId, setSavedSheetId] = useState<string | null>(null);
  const [copiedAt, setCopiedAt] = useState<string | null>(null);
  const [columnMissing, setColumnMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);

  const load = useCallback(async () => {
    if (!businessId) {
      setLoading(false);
      return;
    }
    const supabase = getSupabaseClient();
    setLoading(true);
    const businessPromise = supabase
      .from('businesses')
      .select('google_sheet_id, google_sheet_copied_at')
      .eq('id', businessId)
      .maybeSingle();
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (token) {
      try {
        const res = await fetch('/api/google-sheet/status', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const body = (await res.json()) as FeatureStatus & { error?: string };
        if (!res.ok) {
          setStatus(null);
          setStatusError(body.error || 'Could not check Google Sheet setup.');
        } else {
          setStatus({
            configured: Boolean(body.configured),
            serviceAccountEmail: body.serviceAccountEmail ?? null,
            message: body.message ?? null,
          });
          setStatusError(null);
        }
      } catch {
        setStatus(null);
        setStatusError('Could not check Google Sheet setup. You can still download an Excel file.');
      }
    } else {
      setStatusError('Sign in again to set up the Google Sheet.');
    }

    const { data, error } = await businessPromise;
    if (error) {
      if (isMissingSheetColumn(error.message)) {
        setColumnMissing(true);
      } else {
        toast.error(error.message);
      }
    } else {
      setColumnMissing(false);
      const id = (data?.google_sheet_id as string | null) ?? null;
      const parsedId = id ? parseGoogleSheetId(id) : null;
      setSavedSheetId(parsedId);
      setSheetUrl(parsedId ? googleSheetUrl(parsedId) : '');
      const stamped = (data?.google_sheet_copied_at as string | null) ?? null;
      setCopiedAt(stamped && Number.isFinite(new Date(stamped).getTime()) ? stamped : null);
    }
    setLoading(false);
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function copyEmail() {
    const email = status?.serviceAccountEmail;
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      toast.success('Email copied');
    } catch {
      toast.error('Could not copy the email. Select it and copy it yourself.');
    }
  }

  async function saveLink() {
    if (!businessId || columnMissing) return;
    const trimmed = sheetUrl.trim();
    const id = trimmed ? parseGoogleSheetId(trimmed) : null;
    if (trimmed && !id) {
      toast.error('That does not look like a Google Sheet link. Paste the full URL from the browser.');
      return;
    }
    setSaving(true);
    const { error } = await getSupabaseClient().from('businesses').update({ google_sheet_id: id }).eq('id', businessId);
    setSaving(false);
    if (error) {
      if (isMissingSheetColumn(error.message)) {
        setColumnMissing(true);
        return;
      }
      if (isDuplicateSheetId(error.message)) {
        toast.error(DUPLICATE_SHEET_MESSAGE);
        return;
      }
      toast.error(error.message);
      return;
    }
    setSavedSheetId(id);
    setSheetUrl(id ? googleSheetUrl(id) : '');
    toast.success(id ? 'Sheet link saved' : 'Sheet link cleared');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('bizmanager:google-sheet-updated'));
    }
  }

  async function downloadExcel() {
    setDownloading(true);
    try {
      await downloadSheetCopy();
      toast.success('Excel file downloaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not download the Excel file');
    } finally {
      setDownloading(false);
    }
  }

  if (!businessId) return null;

  const configured = Boolean(status?.configured && status.serviceAccountEmail);
  const copiedLabel = copiedAt ? formatIstTimestamp(new Date(copiedAt)) : null;

  return (
    <Card id="google-sheet">
      <CardHeader>
        <CardTitle className="text-lg">Google Sheet backup</CardTitle>
        <CardDescription>
          Supabase stays the database. This copies a snapshot into a Google Sheet you can read, or downloads the same tabs as Excel.
          The Excel file is for reading. It is not the Restore workbook. Use Export backup for Restore.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}

        {!loading && columnMissing ? (
          <p className="text-sm text-foreground">
            The Google Sheet column is not in the database yet. Run the migration SQL in Supabase, then refresh this page. You can still download the Excel file.
          </p>
        ) : null}

        {!loading && !columnMissing && !configured ? (
          <p className="text-sm text-foreground">
            {status?.message || statusError || "Google Sheet copy isn't set up yet. Download the Excel file instead."}
          </p>
        ) : null}

        {!loading && configured && status?.serviceAccountEmail ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Share the sheet with this email</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 break-all rounded-md bg-muted px-2 py-2 text-xs">{status.serviceAccountEmail}</code>
              <Button type="button" variant="outline" onClick={() => void copyEmail()}>
                <Copy className="h-4 w-4" aria-hidden />
                Copy email
              </Button>
            </div>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Create a blank Google Sheet you own, or open one you already have.</li>
              <li>Click Share, add the email above, and set that person to Editor.</li>
              <li>Paste the sheet link below and save it. Supabase stays your database; the sheet is only a copy.</li>
            </ol>
          </div>
        ) : null}

        {!loading ? (
          <p className="rounded-lg border border-amber-300/80 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
            {SHEET_OVERWRITE_WARNING}
          </p>
        ) : null}

        {!loading && !columnMissing ? (
          <div className="space-y-2">
            <Label htmlFor="google-sheet-url">Google Sheet link</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id="google-sheet-url"
                value={sheetUrl}
                onChange={(event) => setSheetUrl(event.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/…/edit"
                disabled={saving}
                autoComplete="off"
              />
              <Button type="button" variant="outline" disabled={saving} onClick={() => void saveLink()}>
                {saving ? 'Saving…' : 'Save link'}
              </Button>
            </div>
          </div>
        ) : null}

        {!loading && copiedLabel ? <p className="text-sm text-muted-foreground">Last copied {copiedLabel}</p> : null}

        {!loading ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {configured && !columnMissing ? (
              <Button type="button" disabled={!savedSheetId} onClick={() => setCopyOpen(true)}>
                Copy to Google Sheet now
              </Button>
            ) : null}
            <Button type="button" variant="outline" disabled={downloading} onClick={() => void downloadExcel()}>
              <Download className="h-4 w-4" aria-hidden />
              {downloading ? 'Preparing Excel file…' : 'Download as Excel file'}
            </Button>
          </div>
        ) : null}

        {configured && !columnMissing && !savedSheetId && !loading ? (
          <p className="text-sm text-muted-foreground">Save a sheet link before copying.</p>
        ) : null}

        <CopyToGoogleSheetDialog
          open={copyOpen}
          onOpenChange={setCopyOpen}
          onCopied={(iso) => setCopiedAt(iso)}
        />
      </CardContent>
    </Card>
  );
}
