import { describe, expect, it } from 'vitest';
import {
  DUPLICATE_TAG_NAME_ERROR,
  GENERAL_EVENT_NAME_ERROR,
  GENERAL_RENAME_ERROR,
  friendlySaleTagWriteError,
  generalLabelRenameBlocked,
  isProtectedSaleTag,
  pickBusinessDefaultTagId,
} from '@/lib/queries/saleTags';
import { isGeneralTagLabel, normalizeTagLabel } from '@/lib/events/sortEvents';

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

describe('isProtectedSaleTag', () => {
  it('protects General and the business default', () => {
    expect(isProtectedSaleTag({ id: 'g', label: '\u00A0General' }, 'w')).toBe(true);
    expect(isProtectedSaleTag({ id: 'w', label: 'Wedding' }, 'w')).toBe(true);
    expect(isProtectedSaleTag({ id: 's', label: 'Stall' }, 'w')).toBe(false);
  });
});

describe('generalLabelRenameBlocked', () => {
  it('blocks a rename that leaves General, including a non-breaking space', () => {
    expect(generalLabelRenameBlocked('General', 'Everything Else')).toBe(true);
    expect(generalLabelRenameBlocked('\u00A0General\u00A0', 'Stall')).toBe(true);
    expect(generalLabelRenameBlocked('General', ' general ')).toBe(false);
    expect(generalLabelRenameBlocked('Wedding', 'General')).toBe(false);
    expect(GENERAL_RENAME_ERROR).toMatch(/cannot be renamed/i);
  });
});

describe('friendlySaleTagWriteError', () => {
  it('replaces a unique-constraint failure with a plain message', () => {
    expect(
      friendlySaleTagWriteError(
        'duplicate key value violates unique constraint "sale_tags_business_label_active_uidx"',
      ),
    ).toBe(DUPLICATE_TAG_NAME_ERROR);
    expect(friendlySaleTagWriteError('Tag not found')).toBe('Tag not found');
  });
});

describe('General cannot be an event name', () => {
  it('matches General after trim and without regard to case', () => {
    expect(isGeneralTagLabel('General')).toBe(true);
    expect(isGeneralTagLabel('  general  ')).toBe(true);
    expect(isGeneralTagLabel('GENERAL')).toBe(true);
    expect(isGeneralTagLabel('General stall')).toBe(false);
    expect(isGeneralTagLabel('\u00A0General\u00A0')).toBe(true);
    expect(isGeneralTagLabel('\u2003GENERAL')).toBe(true);
    expect(isGeneralTagLabel('\u202Fgeneral\uFEFF')).toBe(true);
    expect(normalizeTagLabel('\u00A0Wedding\u00A0Fair\u00A0')).toBe('Wedding Fair');
    expect(GENERAL_EVENT_NAME_ERROR).toMatch(/cannot be an event/i);
  });
});
