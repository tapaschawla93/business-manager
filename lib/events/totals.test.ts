import { describe, expect, it } from 'vitest';
import { eventProfitAndLoss } from '@/lib/events/totals';

describe('eventProfitAndLoss', () => {
  it('sums sales as revenue and expenses as cost', () => {
    const result = eventProfitAndLoss(
      [{ amount: 1000 }, { amount: 250.5 }],
      [{ amount: 400 }, { amount: 20 }],
    );
    expect(result).toEqual({ revenue: 1250.5, cost: 420, net: 830.5 });
  });

  it('returns zeros when there are no rows', () => {
    expect(eventProfitAndLoss([], [])).toEqual({ revenue: 0, cost: 0, net: 0 });
  });
});