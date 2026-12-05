import { describe, expect, it } from 'vitest';
import { expenseCalendarDate } from '@/lib/expenses/expenseDate';

describe('expenseCalendarDate', () => {
  it('keeps a calendar day as YYYY-MM-DD', () => {
    expect(expenseCalendarDate('2026-12-01')).toBe('2026-12-01');
    expect(expenseCalendarDate(' 2026-12-01 ')).toBe('2026-12-01');
  });

  it('does not shift 1 Dec to the previous UTC day the way IST local midnight does', () => {
    const saved = expenseCalendarDate('2026-12-01');
    const istLocalMidnightIso = new Date('2026-12-01T00:00:00+05:30').toISOString();
    expect(saved).toBe('2026-12-01');
    expect(istLocalMidnightIso.startsWith('2026-11-30')).toBe(true);
    expect(saved).not.toBe(istLocalMidnightIso);
  });

  it('rejects values that are not a real calendar date', () => {
    expect(expenseCalendarDate('')).toBeNull();
    expect(expenseCalendarDate('2026-02-31')).toBeNull();
    expect(expenseCalendarDate('01/12/2026')).toBeNull();
    expect(expenseCalendarDate('2026-11-30T18:30:00.000Z')).toBeNull();
  });
});
