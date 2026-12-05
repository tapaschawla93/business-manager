'use client';

import { useMemo } from 'react';
import { sortTagsForMenus } from '@/lib/events/sortEvents';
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
};

/** Compact tag menu so a sale or expense can be moved, including back to General. */
export function EntryTagSelect({ tags, value, onChange, disabled, ariaLabel = 'Tag', defaultTagId }: Props) {
  const ordered = useMemo(
    () => sortTagsForMenus(tags.map((t) => ({ ...t, event_date: t.event_date ?? null })), defaultTagId),
    [tags, defaultTagId],
  );
  const known = ordered.some((t) => t.id === value);

  return (
    <select
      aria-label={ariaLabel}
      className="h-9 w-full min-w-[8rem] max-w-full rounded-lg border border-input bg-background px-2 text-sm shadow-sm"
      value={known ? value : value || ''}
      disabled={disabled || ordered.length === 0}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const next = e.target.value;
        if (next && next !== value) onChange(next);
      }}
    >
      {!known && value ? <option value={value}>Current tag</option> : null}
      {ordered.map((t) => (
        <option key={t.id} value={t.id}>
          {t.label}
          {t.is_event ? ' (event)' : ''}
        </option>
      ))}
    </select>
  );
}
