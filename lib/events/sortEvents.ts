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

/** NBSP and other Unicode spaces that `String.prototype.trim` and Postgres `btrim` do not treat the same way. */
const UNICODE_SPACES = /[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]/g;

/**
 * Replace Unicode spaces with ASCII spaces, collapse whitespace, then trim.
 * "General" with a leading or trailing non-breaking space stays "General".
 */
export function normalizeTagLabel(label: string | null | undefined): string {
  return (label ?? '').replace(UNICODE_SPACES, ' ').replace(/\s+/g, ' ').trim();
}

export function isGeneralTagLabel(label: string | null | undefined): boolean {
  return normalizeTagLabel(label).toLowerCase() === 'general';
}

/**
 * Menus that list tags (sales, expenses, dashboard Scope, customer event filter).
 * The tag labelled General is pinned first. If the business default is a different tag,
 * that default is pinned second. Every other tag is newest-first
 * (`event_date`, otherwise `created_at`, ties on `created_at`).
 */
export function sortTagsForMenus<T extends EventSortable & { id: string; label: string }>(
  tags: readonly T[],
  defaultTagId?: string | null,
): T[] {
  const general = tags.filter((t) => isGeneralTagLabel(t.label)).sort(compareEventsNewestFirst);
  const pinnedIds = new Set(general.map((t) => t.id));
  const defaultTag =
    defaultTagId && !pinnedIds.has(defaultTagId) ? tags.find((t) => t.id === defaultTagId) : undefined;
  if (defaultTag) pinnedIds.add(defaultTag.id);
  const rest = tags.filter((t) => !pinnedIds.has(t.id)).sort(compareEventsNewestFirst);
  return defaultTag ? [...general, defaultTag, ...rest] : [...general, ...rest];
}

export function compareEntriesNewestFirst(a: EntrySortable, b: EntrySortable): number {
  const aKey = timeOf(a.date || a.event_date);
  const bKey = timeOf(b.date || b.event_date);
  if (aKey !== bKey) return bKey - aKey;
  return timeOf(b.created_at) - timeOf(a.created_at);
}
