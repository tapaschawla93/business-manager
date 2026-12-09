'use client';

import { useMemo } from 'react';
import { sortTagsForMenus } from '@/lib/events/sortEvents';
import { buildEntryTagSelectModel } from '@/lib/tags/entryTagSelection';
import type { SaleTag } from '@/lib/types/saleTag';

type TagOption = Pick<SaleTag, 'id' | 'label' | 'is_event' | 'created_at'> & {
  event_date?: string | null;
};

type Props = {
  tags: readonly TagOption[];
  value: string;
  onChange: (tagId: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  defaultTagId?: string | null;
  /** Name stored on the sale or expense, used when `value` is not in `tags` yet. */
  recordLabel?: string | null;
};

/** Compact tag menu so a sale or expense can be moved, including back to General. */
export function EntryTagSelect({
  tags,
  value,
  onChange,
  disabled,
  ariaLabel = 'Tag',
  defaultTagId,
  recordLabel,
}: Props) {
  const ordered = useMemo(
    () => sortTagsForMenus(tags.map((t) => ({ ...t, event_date: t.event_date ?? null })), defaultTagId),
    [tags, defaultTagId],
  );
  const model = useMemo(
    () => buildEntryTagSelectModel({ tags: ordered, value, recordLabel }),
    [ordered, value, recordLabel],
  );
  const eventIds = useMemo(() => {
    const ids = new Set<string>();
    for (const tag of ordered) if (tag.is_event) ids.add(tag.id);
    return ids;
  }, [ordered]);

  return (
    <select
      aria-label={ariaLabel}
      className="h-9 w-full min-w-[8rem] max-w-full rounded-lg border border-input bg-background px-2 text-sm shadow-sm"
      value={value || ''}
      disabled={disabled || model.options.length === 0}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const next = e.target.value;
        if (next && next !== value) onChange(next);
      }}
    >
      {model.options.map((tag) => (
        <option key={tag.id} value={tag.id}>
          {tag.label}
          {eventIds.has(tag.id) ? ' (event)' : ''}
        </option>
      ))}
    </select>
  );
}
