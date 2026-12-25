import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { loadExportData } from '@/lib/googleSheet/loadExport';

function createQueryMock(sales: Array<{ id: string; business_id: string; deleted_at?: string | null }>) {
  const eqs: Array<{ table: string; column: string; value: string }> = [];
  const ins: Array<{ table: string; column: string; values: unknown[] }> = [];
  const tables: string[] = [];
  const supabase = {
    from(name: string) {
      tables.push(name);
      const table = name;
      const api = {
        select() {
          return api;
        },
        eq(column: string, value: string) {
          eqs.push({ table, column, value });
          return api;
        },
        is() {
          return api;
        },
        in(column: string, values: unknown[]) {
          ins.push({ table, column, values });
          return api;
        },
        order() {
          return api;
        },
        range() {
          if (table === 'sales') return Promise.resolve({ data: sales, error: null });
          return Promise.resolve({ data: [], error: null });
        },
        maybeSingle() {
          return Promise.resolve({ data: { id: 'biz-a', name: 'Mine' }, error: null });
        },
      };
      return api;
    },
  };
  return { supabase: supabase as unknown as SupabaseClient, eqs, ins, tables };
}

describe('loadExportData', () => {
  it('queries only the current business and drops leaked rows', async () => {
    const { supabase, eqs, ins, tables } = createQueryMock([
      { id: 'sale-a', business_id: 'biz-a', deleted_at: null },
      { id: 'sale-b', business_id: 'biz-b', deleted_at: null },
    ]);
    const data = await loadExportData(supabase, 'biz-a');
    expect(eqs.every((filter) => filter.value === 'biz-a')).toBe(true);
    expect(eqs.map((filter) => filter.value)).not.toContain('biz-b');
    expect(eqs.filter((filter) => filter.column === 'business_id').map((filter) => filter.table).sort()).toEqual(
      ['customers', 'expenses', 'inventory_items', 'products', 'sale_tags', 'sales'].sort(),
    );
    expect(ins).toEqual([{ table: 'sale_items', column: 'sale_id', values: ['sale-a'] }]);
    expect(tables).toContain('sale_items');
    expect(data.sales.map((sale) => sale.id)).toEqual(['sale-a']);
    expect(data.businessId).toBe('biz-a');
    expect(JSON.stringify(data)).not.toContain('biz-b');
    expect(JSON.stringify(data)).not.toContain('sale-b');
  });
});
