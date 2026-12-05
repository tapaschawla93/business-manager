/** Row in `sale_tags` (tenant dictionary for sales, expenses, and events). */
export type SaleTag = {
  id: string;
  business_id: string;
  /** Event name when `is_event` is true. The same label is the dashboard Scope option. */
  label: string;
  is_event: boolean;
  event_date: string | null;
  venue: string | null;
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export const SALE_TAG_COLUMNS =
  'id, business_id, label, is_event, event_date, venue, notes, deleted_at, created_at, updated_at';
