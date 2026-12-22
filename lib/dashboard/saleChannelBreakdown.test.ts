import { describe, expect, it } from 'vitest';
import { classifySaleChannel, summarizeSaleChannels } from '@/lib/dashboard/saleChannelBreakdown';

describe('classifySaleChannel', () => {
  it('maps B2C and B2B, and sends legacy or empty types to other', () => {
    expect(classifySaleChannel('B2C')).toBe('B2C');
    expect(classifySaleChannel('b2b')).toBe('B2B');
    expect(classifySaleChannel('B2B2C')).toBe('other');
    expect(classifySaleChannel(null)).toBe('other');
    expect(classifySaleChannel('')).toBe('other');
    expect(classifySaleChannel('Wholesale')).toBe('other');
  });
});

describe('summarizeSaleChannels', () => {
  it('shows only B2C and B2B when every sale has a current type', () => {
    const summary = summarizeSaleChannels([
      { sale_type: 'B2C', total_amount: 100 },
      { sale_type: 'B2B', total_amount: 50 },
      { sale_type: 'B2C', total_amount: 25 },
    ]);
    expect(summary.hasOther).toBe(false);
    expect(summary.buckets.map((b) => b.key)).toEqual(['B2C', 'B2B']);
    expect(summary.totalAmount).toBe(175);
    expect(summary.totalCount).toBe(3);
    expect(summary.buckets[0]).toMatchObject({ amount: 125, count: 2 });
    expect(summary.buckets[1]).toMatchObject({ amount: 50, count: 1 });
  });

  it('adds Other / legacy for B2B2C and unspecified rows so totals still match sales', () => {
    const rows = [
      { sale_type: 'B2C', total_amount: 80 },
      { sale_type: 'B2B', total_amount: 40 },
      { sale_type: 'B2B2C', total_amount: 30 },
      { sale_type: null, total_amount: 10 },
      { sale_type: 'Wholesale', total_amount: 5 },
    ];
    const summary = summarizeSaleChannels(rows);
    expect(summary.hasOther).toBe(true);
    expect(summary.buckets.map((b) => b.label)).toEqual(['B2C', 'B2B', 'Other / legacy']);
    expect(summary.totalAmount).toBe(165);
    expect(summary.totalCount).toBe(5);
    const other = summary.buckets.find((b) => b.key === 'other');
    expect(other).toMatchObject({ amount: 45, count: 3 });
    const bucketSum = summary.buckets.reduce((sum, b) => sum + b.amount, 0);
    expect(bucketSum).toBe(summary.totalAmount);
    const salesSum = rows.reduce((sum, r) => sum + Number(r.total_amount), 0);
    expect(summary.totalAmount).toBe(salesSum);
  });
});
