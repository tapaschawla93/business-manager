import { describe, expect, it } from 'vitest';
import { compareEntriesNewestFirst, compareEventsNewestFirst, isGeneralTagLabel, sortTagsForMenus } from '@/lib/events/sortEvents';

describe('compareEventsNewestFirst', () => {
  it('orders by event_date descending, then created_at, and uses created_at when event_date is missing', () => {
    const rows = [
      { label: 'older dated', event_date: '2024-01-01', created_at: '2026-01-01T00:00:00Z' },
      { label: 'no date, newer created', event_date: null, created_at: '2026-06-01T00:00:00Z' },
      { label: 'newer dated', event_date: '2026-12-01', created_at: '2025-01-01T00:00:00Z' },
      { label: 'same date, later created', event_date: '2026-12-01', created_at: '2026-12-02T00:00:00Z' },
    ];
    const labels = [...rows].sort(compareEventsNewestFirst).map((r) => r.label);
    expect(labels).toEqual([
      'same date, later created',
      'newer dated',
      'no date, newer created',
      'older dated',
    ]);
  });
});

describe('sortTagsForMenus', () => {
  const tags = [
    { id: 'e', label: 'Wedding', event_date: '2026-12-01', created_at: '2026-01-01T00:00:00Z' },
    { id: 'g', label: 'General', event_date: null, created_at: '2020-01-01T00:00:00Z' },
    { id: 'o', label: 'Older fair', event_date: '2024-01-01', created_at: '2024-01-01T00:00:00Z' },
    { id: 'd', label: 'Stall', event_date: null, created_at: '2026-06-01T00:00:00Z' },
  ];

  it('pins General first, then the business default when that is a different tag, then newest-first', () => {
    expect(sortTagsForMenus(tags, 'g').map((t) => t.id)).toEqual(['g', 'e', 'd', 'o']);
    expect(sortTagsForMenus(tags, 'd').map((t) => t.id)).toEqual(['g', 'd', 'e', 'o']);
  });

  it('pins General when the label uses a non-breaking space', () => {
    const rows = [
      { id: 'a', label: 'Alpha', event_date: '2026-08-01', created_at: '2026-08-01T00:00:00Z' },
      { id: 'g', label: '\u00A0General\u00A0', event_date: null, created_at: '2020-01-01T00:00:00Z' },
    ];
    expect(isGeneralTagLabel(rows[1].label)).toBe(true);
    expect(sortTagsForMenus(rows, null).map((t) => t.id)).toEqual(['g', 'a']);
  });

  it('treats a differently capitalized General label as the pinned tag', () => {
    const rows = [
      { id: 'a', label: 'Alpha', event_date: '2026-08-01', created_at: '2026-08-01T00:00:00Z' },
      { id: 'g', label: ' general ', event_date: null, created_at: '2020-01-01T00:00:00Z' },
    ];
    expect(sortTagsForMenus(rows, null).map((t) => t.id)).toEqual(['g', 'a']);
  });
});

describe('compareEntriesNewestFirst', () => {
  it('orders by entry date then created_at, falling back to the event date', () => {
    const rows = [
      { label: 'jan', date: '2026-01-02', event_date: '2026-12-01', created_at: '2026-01-02T01:00:00Z' },
      { label: 'dec early', date: '2026-12-01', event_date: null, created_at: '2026-12-01T01:00:00Z' },
      { label: 'dec later', date: '2026-12-01', event_date: null, created_at: '2026-12-01T05:00:00Z' },
      { label: 'fallback event date', date: null, event_date: '2026-06-01', created_at: '2026-01-01T00:00:00Z' },
    ];
    const labels = [...rows].sort(compareEntriesNewestFirst).map((r) => r.label);
    expect(labels).toEqual(['dec later', 'dec early', 'fallback event date', 'jan']);
  });
});
