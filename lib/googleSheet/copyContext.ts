import type { SupabaseClient } from '@supabase/supabase-js';
import { decideCopyAccess } from '@/lib/googleSheet/access';
import { SheetCopyError, plainReadError } from '@/lib/googleSheet/errors';
import { readServiceAccount, type ServiceAccountCredentials } from '@/lib/googleSheet/serviceAccount';
import { requireUserClient } from '@/lib/googleSheet/userClient';

export type PreparedSheetCopy = {
  supabase: SupabaseClient;
  businessId: string;
  businessName: string;
  sheetId: string;
  credentials: ServiceAccountCredentials;
};

/**
 * Resolves the signed-in user's own business and saved sheet.
 * Ignores any other business id. Does not read sales or expenses until the caller continues.
 */
export async function prepareSheetCopy(accessToken: string, requestedBusinessId: string | null): Promise<PreparedSheetCopy> {
  const { supabase, userId } = await requireUserClient(accessToken);
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('business_id')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) throw new SheetCopyError(plainReadError(profileError.message), 'read');
  const sessionBusinessId = (profile?.business_id as string | undefined) ?? null;

  const account = readServiceAccount(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  let sheetId: string | null = null;
  let businessName = 'Business';
  if (sessionBusinessId && (!requestedBusinessId || requestedBusinessId === sessionBusinessId)) {
    const { data: business, error: businessError } = await supabase
      .from('businesses')
      .select('id, name, google_sheet_id')
      .eq('id', sessionBusinessId)
      .maybeSingle();
    if (businessError) throw new SheetCopyError(plainReadError(businessError.message), 'read');
    if (!business || business.id !== sessionBusinessId) {
      throw new SheetCopyError('This account is not linked to a business.', 'no_business');
    }
    businessName = (business.name ?? '').trim() || 'Business';
    sheetId = (business.google_sheet_id as string | null) ?? null;
  }

  const decision = decideCopyAccess({
    userId,
    sessionBusinessId,
    requestedBusinessId,
    sheetId,
    googleConfigured: account.configured,
  });
  if (!decision.ok) throw new SheetCopyError(decision.message, decision.code);
  if (!account.credentials) {
    throw new SheetCopyError("Google Sheet copy isn't set up yet. Download the Excel file instead.", 'not_set_up');
  }
  return {
    supabase,
    businessId: decision.businessId,
    businessName,
    sheetId: decision.sheetId,
    credentials: account.credentials,
  };
}
