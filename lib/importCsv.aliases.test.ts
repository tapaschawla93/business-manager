import { describe, expect, it } from 'vitest';
import { getStringByAliases, saleCsvUnitPrice } from '@/lib/importCsv';

describe('getStringByAliases', () => {
  it('matches tag aliases case-insensitively', () => {
    expect(getStringByAliases({ 'Sale Tag': 'Wedding' }, ['tag', 'sale_tag', 'sale_tag_id'])).toBe('Wedding');
    expect(getStringByAliases({ event: 'Stall' }, ['expense_tag', 'tag', 'event'])).toBe('Stall');
  });
});

describe('saleCsvUnitPrice', () => {
  it('treats total_amount as a line total', () => {
    expect(
      saleCsvUnitPrice({
        quantity: 2,
        totalAmount: 3000,
        saleAmount: null,
        lineTotal: null,
        salePrice: 1500,
      }),
    ).toBe(1500);
  });

  it('treats sale_price as the unit price when no line total is present', () => {
    expect(
      saleCsvUnitPrice({
        quantity: 2,
        totalAmount: null,
        saleAmount: null,
        lineTotal: null,
        salePrice: 1500,
      }),
    ).toBe(1500);
  });

  it('accepts sale_amount and line_total as line totals', () => {
    expect(
      saleCsvUnitPrice({
        quantity: 4,
        totalAmount: null,
        saleAmount: 800,
        lineTotal: null,
        salePrice: null,
      }),
    ).toBe(200);
  });
});
