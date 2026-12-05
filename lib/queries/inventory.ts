import type { SupabaseClient } from '@supabase/supabase-js';
import type { Product } from '@/lib/types/product';

export type InventoryProductRow = Product & {
  quantity_on_hand: number;
  inventory_value: number;
};

/**
 * Active products with on-hand quantity from `inventory_items` (0 when that product has no line).
 * The Inventory page itself loads `inventory_items` via `fetchInventoryItems`.
 */
export async function fetchInventoryOverview(
  supabase: SupabaseClient,
  options?: { businessId?: string },
): Promise<{ data: InventoryProductRow[] | null; error: Error | null }> {
  let pq = supabase.from('products').select('*').is('deleted_at', null).order('name', { ascending: true });
  let iq = supabase.from('inventory_items').select('product_id, current_stock, unit_cost');

  if (options?.businessId) {
    pq = pq.eq('business_id', options.businessId);
    iq = iq.eq('business_id', options.businessId);
  }

  const [pr, ir] = await Promise.all([pq, iq]);

  if (pr.error) {
    return { data: null, error: new Error(pr.error.message) };
  }
  if (ir.error) {
    return { data: null, error: new Error(ir.error.message) };
  }

  const qtyByProduct = new Map<string, number>();
  const costByProduct = new Map<string, number>();
  for (const row of ir.data ?? []) {
    const r = row as { product_id: string | null; current_stock: number; unit_cost: number };
    if (!r.product_id) continue;
    qtyByProduct.set(r.product_id, Number(r.current_stock));
    costByProduct.set(r.product_id, Number(r.unit_cost));
  }

  const products = (pr.data ?? []) as Product[];
  const mapped: InventoryProductRow[] = products.map((p) => {
    const qoh = qtyByProduct.get(p.id) ?? 0;
    const cost = costByProduct.get(p.id) ?? Number(p.cost_price);
    const value = Number.isFinite(qoh) && Number.isFinite(cost) ? Math.round(qoh * cost * 100) / 100 : 0;
    return {
      ...p,
      quantity_on_hand: Number.isFinite(qoh) ? qoh : 0,
      inventory_value: value,
    };
  });

  return { data: mapped, error: null };
}

/** Map product id → manual `inventory_items.current_stock` (linked lines only). */
export async function fetchStockByProductId(
  supabase: SupabaseClient,
): Promise<{ data: Record<string, number> | null; error: Error | null }> {
  const { data, error } = await supabase
    .from('inventory_items')
    .select('product_id, current_stock')
    .not('product_id', 'is', null);

  if (error) {
    return { data: null, error: new Error(error.message) };
  }

  const map: Record<string, number> = {};
  for (const row of data ?? []) {
    const r = row as { product_id: string | null; current_stock: number };
    if (!r.product_id) continue;
    map[r.product_id] = Number(r.current_stock);
  }
  return { data: map, error: null };
}
