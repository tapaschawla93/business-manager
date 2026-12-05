import { describe, expect, it } from 'vitest';
import { formatSaleWhen, isMidnightUtc } from '@/lib/sales/formatSaleWhen';

describe('formatSaleWhen', () => {
  it('shows the date only when the stored instant is midnight UTC', () => {
    expect(isMidnightUtc('2026-12-01T00:00:00.000Z')).toBe(true);
    const formatted = formatSaleWhen('2026-12-01T00:00:00.000Z');
    expect(formatted).toMatch(/2026/);
    expect(formatted).toMatch(/Dec/);
    expect(formatted).not.toMatch(/\d:\d/);
    expect(formatted).not.toMatch(/5:30/);
  });

  it('keeps the time when the sale has a real time of day', () => {
    expect(isMidnightUtc('2026-12-01T09:15:00.000Z')).toBe(false);
    expect(formatSaleWhen('2026-12-01T09:15:00.000Z')).toMatch(/\d:\d/);
  });
});
