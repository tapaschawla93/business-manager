import { describe, expect, it } from 'vitest';
import { formatInrDisplay, formatInrSigned } from '@/lib/formatInr';

describe('formatInrSigned', () => {
  it('keeps a leading minus before the rupee sign for losses', () => {
    expect(formatInrSigned(-1200)).toBe(`-${formatInrDisplay(1200)}`);
    expect(formatInrSigned(-1200)).toMatch(/^-₹/);
  });

  it('formats zero and profit without a minus', () => {
    expect(formatInrSigned(0)).toBe(formatInrDisplay(0));
    expect(formatInrSigned(450)).toBe(formatInrDisplay(450));
  });
});
