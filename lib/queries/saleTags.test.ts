import { describe, expect, it } from 'vitest';
import { pickBusinessDefaultTagId } from '@/lib/queries/saleTags';

const tags = [
  { id: 'a', label: 'Alpha' },
  { id: 'g', label: 'General' },
  { id: 'w', label: 'Wedding' },
];

describe('pickBusinessDefaultTagId', () => {
  it('keeps a business default that still exists', () => {
    expect(pickBusinessDefaultTagId(tags, 'w')).toBe('w');
  });

  it('falls back to General, including a different capitalization, when the default is missing', () => {
    expect(pickBusinessDefaultTagId(tags, null)).toBe('g');
    expect(pickBusinessDefaultTagId([{ id: 'g2', label: ' general ' }], 'missing')).toBe('g2');
  });

  it('uses the first tag only when there is no General label', () => {
    expect(pickBusinessDefaultTagId([{ id: 'a', label: 'Alpha' }], null)).toBe('a');
  });
});
