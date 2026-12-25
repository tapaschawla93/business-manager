import { describe, expect, it } from 'vitest';
import { copyMenuState } from '@/lib/googleSheet/copyAvailability';
import { buildSheetGrids } from '@/lib/googleSheet/mapRows';
import { grossProfitInr, netProfitInr, productCostInr, roundInr } from '@/lib/googleSheet/profit';
import type { ExportData } from '@/lib/googleSheet/types';

describe('dashboard profit formulas', () => {
  it('rounds product cost per line the way the dashboard does, then subtracts from sale totals', () => {
    expect(roundInr(1.005)).toBe(1.01);
    expect(roundInr(1.004)).toBe(1);
    expect(roundInr(-1.005)).toBe(-1.01);
    expect(productCostInr([{ quantity: 1, cost_price_snapshot: 1.005 }, { quantity: 2, cost_price_snapshot: 10 }])).toBe(21.01);

    const data: ExportData = {
      businessId: 'biz-a',
      businessName: 'Mine',
      sales: [
        {
          id: 's1',
          business_id: 'biz-a',
          date: '2026-12-09',
          customer_id: null,
          customer_name: 'A',
          customer_phone: null,
          customer_address: null,
          sale_type: 'B2C',
          payment_mode: 'cash',
          total_amount: 100,
          sale_tag_id: null,
          deleted_at: null,
        },
      ],
      saleItems: [
        {
          id: 'i1',
          sale_id: 's1',
          product_id: 'p1',
          quantity: 1,
          sale_price: 80,
          cost_price_snapshot: 30,
          mrp_snapshot: 90,
          profit: 50,
        },
      ],
      products: [],
      inventoryItems: [],
      expenses: [
        {
          id: 'e1',
          business_id: 'biz-a',
          date: '2026-12-09',
          vendor_name: 'V',
          item_description: 'Rent',
          category: null,
          quantity: 1,
          unit_cost: 40,
          total_amount: 40,
          payment_mode: 'cash',
          expense_tag_id: null,
          deleted_at: null,
        },
      ],
      customers: [],
      tags: [],
    };
    const summary = buildSheetGrids(data, { copiedAt: new Date('2026-12-09T13:34:05.000Z'), businessId: 'biz-a' }).Summary;
    const value = (field: string) => summary.find((row) => row[0] === field)?.[1];
    expect(value('Scope')).toBe('All time, all tags');
    expect(value('Product cost (INR)')).toBe(30);
    expect(value('Gross profit (sales − product cost)')).toBe(grossProfitInr(100, 30));
    expect(value('Gross profit (sales − product cost)')).toBe(70);
    expect(value('Net profit (sales − expenses)')).toBe(netProfitInr(100, 40));
    expect(value('Net profit (sales − expenses)')).toBe(60);
    expect(value('Gross profit (sales − product cost)')).not.toBe(50);
  });
});

describe('copy menu', () => {
  const sheetId = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

  it('offers copy only when the server key and a saved sheet are both present', () => {
    expect(copyMenuState(null)).toBe('loading');
    expect(copyMenuState({ googleConfigured: false, sheetId })).toBe('needs_setup');
    expect(copyMenuState({ googleConfigured: true, sheetId: null })).toBe('needs_setup');
    expect(copyMenuState({ googleConfigured: true, sheetId: 'not-a-sheet' })).toBe('needs_setup');
    expect(copyMenuState({ googleConfigured: true, sheetId })).toBe('ready');
  });
});
