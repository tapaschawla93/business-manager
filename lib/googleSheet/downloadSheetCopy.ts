import * as XLSX from 'xlsx';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { toIstYmd } from '@/lib/googleSheet/dates';
import { SheetCopyError } from '@/lib/googleSheet/errors';
import { loadExportData } from '@/lib/googleSheet/loadExport';
import { buildSheetGrids } from '@/lib/googleSheet/mapRows';
import { workbookFromGrids } from '@/lib/googleSheet/workbook';

function fileName(businessName: string, copiedAt: Date): string {
  const safe = (businessName.trim() || 'Business').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'Business';
  return `${safe}_Sheet_${toIstYmd(copiedAt.toISOString())}.xlsx`;
}

/** Readable workbook with the same tabs as the Google Sheet copy. Does not use the service account. */
export async function downloadSheetCopy(): Promise<void> {
  const supabase = getSupabaseClient();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) {
    throw new SheetCopyError('Sign in again, then try the download.', 'unauthenticated');
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('business_id')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profileError || !profile?.business_id) {
    throw new SheetCopyError('This account is not linked to a business.', 'no_business');
  }
  const businessId = profile.business_id as string;
  const data = await loadExportData(supabase, businessId);
  const copiedAt = new Date();
  const grids = buildSheetGrids(data, { copiedAt, businessId });
  XLSX.writeFile(workbookFromGrids(grids), fileName(data.businessName, copiedAt));
}
