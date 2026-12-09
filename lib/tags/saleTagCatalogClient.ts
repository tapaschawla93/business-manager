'use client';

import { toast } from 'sonner';
import { fetchDefaultSaleTagId, fetchSaleTags } from '@/lib/queries/saleTags';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { createSaleTagCatalog } from '@/lib/tags/saleTagCatalog';

/**
 * Browser cache of sale_tags for the signed-in business.
 * Refresh runs in the browser only so one visitor's tags are not reused for the next request.
 */
export const saleTagCatalog = createSaleTagCatalog(async () => {
  const supabase = getSupabaseClient();
  const [tagsRes, defRes] = await Promise.all([fetchSaleTags(supabase), fetchDefaultSaleTagId(supabase)]);
  if (tagsRes.error) {
    return { tags: null, defaultTagId: defRes.data, error: tagsRes.error };
  }
  return { tags: tagsRes.data ?? [], defaultTagId: defRes.data, error: defRes.error };
});

let lastToastedError: string | null = null;

/**
 * Reload tags after a create, rename, or delete and notify every open screen.
 * Overlapping reloads stay independent so a tag created during an earlier load is not dropped.
 */
export async function refreshSaleTagCatalog() {
  if (typeof window === 'undefined') return saleTagCatalog.getSnapshot();
  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return saleTagCatalog.getSnapshot();
  const snap = await saleTagCatalog.refresh();
  if (snap.error && snap.error !== lastToastedError) {
    lastToastedError = snap.error;
    toast.error(snap.error);
  } else if (!snap.error) {
    lastToastedError = null;
  }
  return snap;
}
