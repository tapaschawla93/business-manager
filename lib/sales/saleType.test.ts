import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NEW_SALE_TYPE,
  NEW_SALE_TYPES,
  defaultSaleTypeForNewSale,
  formatSaleTypeLabel,
  saleTypeChoicesForForm,
  saleTypeFromStored,
  saleTypePayload,
} from '@/lib/sales/saleType';

describe('new sale type defaults', () => {
  it('defaults every new sale to B2C and offers only B2C and B2B', () => {
    expect(DEFAULT_NEW_SALE_TYPE).toBe('B2C');
    expect(defaultSaleTypeForNewSale()).toBe('B2C');
    expect([...NEW_SALE_TYPES]).toEqual(['B2C', 'B2B']);
    expect(saleTypeChoicesForForm('B2C', false)).toEqual(['B2C', 'B2B']);
    expect(saleTypeChoicesForForm('B2C', false)).not.toContain('B2B2C');
  });
});

describe('historical sale types', () => {
  it('keeps B2B2C when editing so a save does not rewrite the row', () => {
    expect(saleTypeFromStored('B2B2C')).toBe('B2B2C');
    expect(saleTypeChoicesForForm('B2B2C', true)).toEqual(['B2C', 'B2B', 'B2B2C']);
    expect(saleTypePayload('B2B2C')).toBe('B2B2C');
    expect(formatSaleTypeLabel('B2B2C')).toBe('B2B2C (legacy)');
  });

  it('renders null or unknown stored types without crashing', () => {
    expect(saleTypeFromStored(null)).toBe('');
    expect(saleTypeFromStored(undefined)).toBe('');
    expect(saleTypeFromStored('Wholesale')).toBe('Wholesale');
    expect(saleTypeChoicesForForm('Wholesale', true)).toEqual(['B2C', 'B2B', 'Wholesale']);
    expect(saleTypePayload('')).toBeNull();
    expect(saleTypePayload('Wholesale')).toBe('Wholesale');
    expect(formatSaleTypeLabel(null)).toBe('—');
    expect(formatSaleTypeLabel('Wholesale')).toBe('Wholesale');
  });
});
