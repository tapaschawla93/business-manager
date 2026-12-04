/**
 * Newest-first ordering for events and their entries.
 *
 * An event is newest by `event_date` when that date is set, otherwise by `created_at`.
 * Equal dates break ties on `created_at`, both descending.
 *
 * An entry is newest by its own date (sale date or expense date). If that is missing,
 * the parent event date is used. `created_at` breaks ties, descending.
 */

export type EventSortable = {
  event_date?: string | null;
  created_at: string;
};

export type EntrySortable = {
  date?: string | null;
  event_date?: string | null;
  created_at: string;
};

function timeOf(value: string | null | undefined): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const raw = value.length === 10 ? `${value}T00:00:00` : value;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
}

export function compareEventsNewestFirst(a: EventSortable, b: EventSortable): number {
  const aKey = a.event_date ? timeOf(a.event_date) : timeOf(a.created_at);
  const bKey = b.event_date ? timeOf(b.event_date) : timeOf(b.created_at);
  if (aKey !== bKey) return bKey - aKey;
  return timeOf(b.created_at) - timeOf(a.created_at);
}

export function compareEntriesNewestFirst(a: EntrySortable, b: EntrySortable): number {
  const aKey = timeOf(a.date || a.event_date);
  const bKey = timeOf(b.date || b.event_date);
  if (aKey !== bKey) return bKey - aKey;
  return timeOf(b.created_at) - timeOf(a.created_at);
}
