import type { SupabaseClient } from '@supabase/supabase-js';
import { isPostgrestMissingRpcError, saleRpcUserHint } from '@/lib/saleRpcUserHint';

/**
 * Permanently removes a sale via `archive_sale` RPC (deletes `sale_items` + `sales`).
 * Inventory is not changed — counts are manual.
 *
 * **Production:** If the RPC is missing from PostgREST, returns an error — no client-side multi-step fallback.
 *
 * **Development:** Same missing-RPC detection may still delete the sale rows for local work without migrations.
 */
export async function archiveSaleWithClientFallback(
  supabase: SupabaseClient,
  opts: { saleId: string; businessId: string },
): Promise<{ error: string | null; usedClientFallback: boolean }> {
  const { error: rpcErr } = await supabase.rpc('archive_sale', { p_sale_id: opts.saleId });
  if (!rpcErr) return { error: null, usedClientFallback: false };

  if (!isPostgrestMissingRpcError(rpcErr.message, rpcErr.code)) {
    return { error: saleRpcUserHint(rpcErr.message, rpcErr.code), usedClientFallback: false };
  }

  if (process.env.NODE_ENV === 'production') {
    return {
      error:
        'Cannot remove sale: the database function archive_sale is not available. Apply the latest Supabase migrations, reload the API schema cache if needed, and try again.',
      usedClientFallback: false,
    };
  }

  const { data: sale, error: saleErr } = await supabase
    .from('sales')
    .select('id')
    .eq('id', opts.saleId)
    .is('deleted_at', null)
    .maybeSingle();

  if (saleErr) return { error: saleErr.message, usedClientFallback: false };
  if (!sale) return { error: 'Sale not found, already removed, or access denied.', usedClientFallback: false };

  const { error: delLinesErr } = await supabase.from('sale_items').delete().eq('sale_id', opts.saleId);
  if (delLinesErr) return { error: delLinesErr.message, usedClientFallback: false };

  const { error: delSaleErr } = await supabase
    .from('sales')
    .delete()
    .eq('id', opts.saleId)
    .eq('business_id', opts.businessId);

  if (delSaleErr) return { error: delSaleErr.message, usedClientFallback: false };

  const { data: stillThere, error: verErr } = await supabase
    .from('sales')
    .select('id')
    .eq('id', opts.saleId)
    .maybeSingle();

  if (verErr) return { error: verErr.message, usedClientFallback: false };
  if (stillThere) return { error: 'Sale not found, already removed, or access denied.', usedClientFallback: false };

  return { error: null, usedClientFallback: true };
}
