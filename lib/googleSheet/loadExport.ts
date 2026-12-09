import type { SupabaseClient } from '@supabase/supabase-js';
import { SheetCopyError, plainReadError } from '@/lib/googleSheet/errors';
import { scopeExportData } from '@/lib/googleSheet/mapRows';
import type {
  ExportCustomer,
  ExportData,
  ExportExpense,
  ExportInventoryItem,
  ExportProduct,
  ExportSale,
  ExportSaleItem,
  ExportTag,
} from '@/lib/googleSheet/types';

const PAGE_SIZE = 1000;
const SALE_ITEM_CHUNK = 200;

type PageResult<T> = { data: T[] | null; error: { message: string; code?: string | null } | null };

async function fetchPages<T>(run: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await run(from, from + PAGE_SIZE - 1);
    if (error) throw new SheetCopyError(plainReadError(error), 'read');
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

async function fetchSaleItems(supabase: SupabaseClient, saleIds: string[]): Promise<ExportSaleItem[]> {
  const items: ExportSaleItem[] = [];
  for (let index = 0; index < saleIds.length; index += SALE_ITEM_CHUNK) {
    const ids = saleIds.slice(index, index + SALE_ITEM_CHUNK);
    const page = await fetchPages<ExportSaleItem>(
      (from, to) =>
        supabase
          .from('sale_items')
          .select('id, sale_id, product_id, quantity, sale_price, cost_price_snapshot, mrp_snapshot, profit')
          .in('sale_id', ids)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportSaleItem>>,
    );
    items.push(...page);
  }
  return items;
}

/**
 * Reads one business with the caller's Supabase client (the user JWT, so RLS applies).
 * Every tenant table is also filtered by that business id. Rows that still do not match are dropped.
 */
export async function loadExportData(supabase: SupabaseClient, businessId: string): Promise<ExportData> {
  const { data: business, error: businessError } = await supabase
    .from('businesses')
    .select('id, name')
    .eq('id', businessId)
    .maybeSingle();
  if (businessError) throw new SheetCopyError(plainReadError(businessError), 'read');
  if (!business || business.id !== businessId) {
    throw new SheetCopyError('This account is not linked to a business.', 'no_business');
  }

  const sales = await fetchPages<ExportSale>(
    (from, to) =>
      supabase
        .from('sales')
        .select(
          'id, business_id, date, customer_id, customer_name, customer_phone, customer_address, sale_type, payment_mode, total_amount, sale_tag_id, deleted_at',
        )
        .eq('business_id', businessId)
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to) as unknown as PromiseLike<PageResult<ExportSale>>,
  );
  const ownSales = sales.filter((sale) => sale.business_id === businessId && sale.deleted_at == null);
  const [saleItems, products, inventoryItems, expenses, customers, tags] = await Promise.all([
    fetchSaleItems(
      supabase,
      ownSales.map((sale) => sale.id),
    ),
    fetchPages<ExportProduct>(
      (from, to) =>
        supabase
          .from('products')
          .select('id, business_id, name, variant, category, mrp, cost_price, deleted_at')
          .eq('business_id', businessId)
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportProduct>>,
    ),
    fetchPages<ExportInventoryItem>(
      (from, to) =>
        supabase
          .from('inventory_items')
          .select('id, business_id, name, unit, current_stock, unit_cost, reorder_level, product_id, last_counted_at')
          .eq('business_id', businessId)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportInventoryItem>>,
    ),
    fetchPages<ExportExpense>(
      (from, to) =>
        supabase
          .from('expenses')
          .select(
            'id, business_id, date, vendor_name, item_description, category, quantity, unit_cost, total_amount, payment_mode, expense_tag_id, deleted_at',
          )
          .eq('business_id', businessId)
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportExpense>>,
    ),
    fetchPages<ExportCustomer>(
      (from, to) =>
        supabase
          .from('customers')
          .select('id, business_id, name, phone, address, deleted_at')
          .eq('business_id', businessId)
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportCustomer>>,
    ),
    fetchPages<ExportTag>(
      (from, to) =>
        supabase
          .from('sale_tags')
          .select('id, business_id, label, is_event, event_date, venue, notes, deleted_at')
          .eq('business_id', businessId)
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportTag>>,
    ),
  ]);

  return scopeExportData(
    {
      businessId,
      businessName: (business.name ?? '').trim() || 'Business',
      sales: ownSales,
      saleItems,
      products,
      inventoryItems,
      expenses,
      customers,
      tags,
    },
    businessId,
  );
}
