import { describe, expect, it } from 'vitest';
import { customerMatchesQuery, customerPhoneDedupeKey, normalizePhoneDigits } from '@/lib/queries/customers';

describe('normalizePhoneDigits', () => {
  it('strips non-digits and merges +91 / local 10-digit', () => {
    expect(normalizePhoneDigits('98765 43210')).toBe('9876543210');
    expect(normalizePhoneDigits('+91 98765 43210')).toBe('9876543210');
    expect(normalizePhoneDigits('098765 43210')).toBe('9876543210');
  });

  it('returns null for empty or too-short input', () => {
    expect(normalizePhoneDigits(null)).toBeNull();
    expect(normalizePhoneDigits('')).toBeNull();
    expect(normalizePhoneDigits('12345')).toBeNull();
  });
});

describe('customerPhoneDedupeKey', () => {
  it('uses normalized digits when possible so import formats collapse', () => {
    expect(customerPhoneDedupeKey('98765 43210')).toBe('9876543210');
    expect(customerPhoneDedupeKey('+91 98765 43210')).toBe('9876543210');
    expect(customerPhoneDedupeKey('098765 43210')).toBe('9876543210');
  });

  it('returns empty string for missing phone', () => {
    expect(customerPhoneDedupeKey(null)).toBe('');
    expect(customerPhoneDedupeKey('   ')).toBe('');
  });

  it('falls back to trimmed raw when normalization fails (short codes)', () => {
    expect(customerPhoneDedupeKey('  12345  ')).toBe('12345');
  });
});

describe('customerMatchesQuery', () => {
  const row = {
    name: 'Anita Sharma',
    phone: '+91 98765 43210',
    eventLabels: ['Wedding Fair'],
  };

  it('matches name, partial phone digits, and event label', () => {
    expect(customerMatchesQuery(row, '')).toBe(true);
    expect(customerMatchesQuery(row, 'anita')).toBe(true);
    expect(customerMatchesQuery(row, '98765')).toBe(true);
    expect(customerMatchesQuery(row, '+91 98765')).toBe(true);
    expect(customerMatchesQuery(row, '09876543210')).toBe(true);
    expect(customerMatchesQuery(row, 'wedding')).toBe(true);
  });

  it('matches a locally stored number from a partial +91 or leading 0 query', () => {
    const local = { name: 'Ravi', phone: '9876543210', eventLabels: [] as string[] };
    expect(customerMatchesQuery(local, '+91 98765')).toBe(true);
    expect(customerMatchesQuery(local, '098765')).toBe(true);
    expect(customerMatchesQuery(local, '9198765')).toBe(true);
  });

  it('does not match an unrelated query', () => {
    expect(customerMatchesQuery(row, 'mehta')).toBe(false);
    expect(customerMatchesQuery(row, '111')).toBe(false);
  });
});
