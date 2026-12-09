import { pickBusinessDefaultTagId } from '@/lib/queries/saleTags';

export type EntryTagChoice = {
  id: string;
  label: string;
};

/**
 * Tag id to keep on a new or edited sale/expense after the tag list reloads.
 * A choice the user just made, including a tag created from the picker, wins
 * over the business default. That id is what save sends as the sale or expense tag.
 */
export function resolveEntryTagSelection(input: {
  mode: 'create' | 'edit';
  entryTagId: string | null;
  currentSelection: string | null;
  userChoseTag: boolean;
  /** True once the chosen id was in the catalog and a later refresh dropped it. */
  chosenTagRemoved: boolean;
  tags: readonly { id: string; label: string }[];
  defaultTagId: string | null | undefined;
}): string | null {
  if (input.mode === 'edit' && !input.userChoseTag && input.entryTagId) {
    return input.entryTagId;
  }
  if (input.userChoseTag && input.currentSelection && !input.chosenTagRemoved) {
    return input.currentSelection;
  }
  return pickBusinessDefaultTagId(input.tags, input.defaultTagId);
}

/**
 * Options for a per-record tag menu.
 * The selected label is the tag's current name, or the name stored on the record
 * when that tag has not reached this list yet. Never a "Current tag" placeholder.
 */
export function buildEntryTagSelectModel(input: {
  tags: readonly EntryTagChoice[];
  value: string;
  recordLabel?: string | null;
}): { options: EntryTagChoice[]; selectedLabel: string } {
  const match = input.tags.find((tag) => tag.id === input.value);
  const options = input.tags.map((tag) => ({ id: tag.id, label: tag.label }));
  if (match) {
    return { options, selectedLabel: match.label };
  }
  const fromRecord = input.recordLabel?.replace(/\s+/g, ' ').trim() ?? '';
  const selectedLabel = fromRecord || (input.value ? 'Tag' : 'Select tag');
  if (input.value) {
    return {
      options: [{ id: input.value, label: selectedLabel }, ...options],
      selectedLabel,
    };
  }
  return { options, selectedLabel };
}

/** Name to show for a record: the live catalog label, then the name saved on the row. */
export function labelForEntryTag(
  tags: readonly EntryTagChoice[],
  tagId: string | null | undefined,
  recordLabel?: string | null,
): string | null {
  if (tagId) {
    const match = tags.find((tag) => tag.id === tagId);
    if (match?.label) return match.label;
  }
  const fromRecord = recordLabel?.replace(/\s+/g, ' ').trim() ?? '';
  return fromRecord || null;
}
