import { describe, expect, it } from 'vitest';
import { buildEntryTagSelectModel, resolveEntryTagSelection } from '@/lib/tags/entryTagSelection';

const general = { id: 'g', label: 'General' };
const stall = { id: 's', label: 'Stall' };

describe('resolveEntryTagSelection', () => {
  it('keeps a tag created in Add New Sale when the list reloads, so the sale saves with it', () => {
    const createdId = 'stall-new';
    const tagsAfterCreate = [general, { id: createdId, label: 'Stall A' }];
    const savedTagId = resolveEntryTagSelection({
      mode: 'create',
      entryTagId: null,
      currentSelection: createdId,
      userChoseTag: true,
      chosenTagRemoved: false,
      tags: tagsAfterCreate,
      defaultTagId: general.id,
    });
    expect(savedTagId).toBe(createdId);
    expect(savedTagId).not.toBe(general.id);
  });

  it('keeps the new id even when that tag has not landed in the list yet', () => {
    expect(
      resolveEntryTagSelection({
        mode: 'create',
        entryTagId: null,
        currentSelection: 'stall-new',
        userChoseTag: true,
        chosenTagRemoved: false,
        tags: [general],
        defaultTagId: general.id,
      }),
    ).toBe('stall-new');
  });

  it('still starts a new sale on General when the user has not chosen a tag', () => {
    expect(
      resolveEntryTagSelection({
        mode: 'create',
        entryTagId: null,
        currentSelection: null,
        userChoseTag: false,
        chosenTagRemoved: false,
        tags: [stall, general],
        defaultTagId: general.id,
      }),
    ).toBe(general.id);
  });

  it('keeps an edited sale on its own tag until the user picks another', () => {
    expect(
      resolveEntryTagSelection({
        mode: 'edit',
        entryTagId: stall.id,
        currentSelection: null,
        userChoseTag: false,
        chosenTagRemoved: false,
        tags: [general, stall],
        defaultTagId: general.id,
      }),
    ).toBe(stall.id);
  });

  it('drops a chosen tag only after a later refresh shows it was deleted', () => {
    expect(
      resolveEntryTagSelection({
        mode: 'create',
        entryTagId: null,
        currentSelection: stall.id,
        userChoseTag: true,
        chosenTagRemoved: true,
        tags: [general],
        defaultTagId: general.id,
      }),
    ).toBe(general.id);
  });
});

describe('buildEntryTagSelectModel', () => {
  it('selects the record tag name instead of a Current tag placeholder', () => {
    const model = buildEntryTagSelectModel({
      tags: [general],
      value: stall.id,
      recordLabel: 'Stall',
    });
    expect(model.selectedLabel).toBe('Stall');
    expect(model.options.find((option) => option.id === stall.id)?.label).toBe('Stall');
    expect(model.options.some((option) => option.label === 'Current tag')).toBe(false);
    expect(model.selectedLabel).not.toBe('Current tag');
  });

  it('uses the live tag name after a rename, not the stale name on the row', () => {
    const model = buildEntryTagSelectModel({
      tags: [{ id: 's', label: 'Stall B' }],
      value: 's',
      recordLabel: 'Stall A',
    });
    expect(model.selectedLabel).toBe('Stall B');
    expect(model.options).toEqual([{ id: 's', label: 'Stall B' }]);
  });

  it('does not add a second option once the shared list includes the tag', () => {
    const model = buildEntryTagSelectModel({
      tags: [general, stall],
      value: stall.id,
      recordLabel: stall.label,
    });
    expect(model.options.filter((option) => option.id === stall.id)).toHaveLength(1);
    expect(model.selectedLabel).toBe('Stall');
  });
});
