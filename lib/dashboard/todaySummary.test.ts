import { describe, expect, it } from 'vitest';
import { buildTodaySummaryTiles } from '@/lib/dashboard/todaySummary';
import { formatInrDisplay } from '@/lib/formatInr';

describe('buildTodaySummaryTiles', () => {
  it('shows only Today\'s Sales and Net', () => {
    const tiles = buildTodaySummaryTiles(1500, 400);
    expect(tiles.map((tile) => tile.label)).toEqual(["Today's Sales", 'Net']);
    expect(tiles).toHaveLength(2);
    expect(tiles.some((tile) => tile.label.includes('Expenses'))).toBe(false);
  });

  it('keeps Net green at zero and positive, and red with a leading minus when negative', () => {
    expect(buildTodaySummaryTiles(0, 0)[1]).toMatchObject({
      value: formatInrDisplay(0),
      tone: 'positive',
    });
    expect(buildTodaySummaryTiles(200, 50)[1]?.tone).toBe('positive');
    const loss = buildTodaySummaryTiles(100, -80)[1];
    expect(loss?.tone).toBe('negative');
    expect(loss?.value).toMatch(/^-₹/);
  });
});
