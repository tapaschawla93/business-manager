import type { SupabaseClient } from '@supabase/supabase-js';
import { isGeneralTagLabel, normalizeTagLabel } from '@/lib/events/sortEvents';
import { SALE_TAG_COLUMNS, type SaleTag } from '@/lib/types/saleTag';

/** General, and the business default tag, cannot be deleted. */
export function isProtectedSaleTag(
  tag: { id: string; label: string },
  defaultTagId: string | null | undefined,
): boolean {
  return tag.id === defaultTagId || isGeneralTagLabel(tag.label);
}

export const GENERAL_EVENT_NAME_ERROR =
  'General is the default sales tag and cannot be an event. Choose another name.';

export const GENERAL_RENAME_ERROR = 'The General tag cannot be renamed.';

export const DUPLICATE_TAG_NAME_ERROR = 'A tag with that name already exists.';

/** True when a rename would take the label off General. Case and Unicode spaces do not count. */
export function generalLabelRenameBlocked(
  currentLabel: string | null | undefined,
  nextLabel: string,
): boolean {
  return isGeneralTagLabel(currentLabel) && !isGeneralTagLabel(nextLabel);
}

export function friendlySaleTagWriteError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes('duplicate key') ||
    lower.includes('unique constraint') ||
    lower.includes('23505')
  ) {
    return DUPLICATE_TAG_NAME_ERROR;
  }
  if (lower.includes('cannot be renamed')) return GENERAL_RENAME_ERROR;
  return message;
}

function mapTag(row: SaleTag): SaleTag {
  return {
    ...row,
    is_event: Boolean(row.is_event),
    event_date: row.event_date ?? null,
    venue: row.venue ?? null,
    notes: row.notes ?? null,
  };
}

/**
 * Tag pre-selected for a non-event sale or expense.
 * Uses the business default when that tag still exists, otherwise a tag labelled General
 * (any capitalization), otherwise the first tag. Does not create tags.
 */
export function pickBusinessDefaultTagId(
  tags: readonly { id: string; label: string }[],
  defaultId: string | null | undefined,
): string | null {
  if (defaultId && tags.some((t) => t.id === defaultId)) return defaultId;
  const general = tags.find((t) => isGeneralTagLabel(t.label));
  if (general) return general.id;
  return tags[0]?.id ?? null;
}

export async function fetchSaleTags(supabase: SupabaseClient): Promise<{
  data: SaleTag[] | null;
  error: Error | null;
}> {
  const { data, error } = await supabase
    .from('sale_tags')
    .select(SALE_TAG_COLUMNS)
    .is('deleted_at', null)
    .order('label', { ascending: true });
  if (error) return { data: null, error: new Error(error.message) };
  return { data: ((data ?? []) as SaleTag[]).map(mapTag), error: null };
}

/** `businesses.default_sale_tag_id` for the signed-in tenant. */
export async function fetchDefaultSaleTagId(supabase: SupabaseClient): Promise<{
  data: string | null;
  error: Error | null;
}> {
  const { data: prof, error: pErr } = await supabase.from('profiles').select('business_id').maybeSingle();
  if (pErr) return { data: null, error: new Error(pErr.message) };
  const bid = prof?.business_id as string | undefined;
  if (!bid) return { data: null, error: null };
  const { data: bus, error: bErr } = await supabase
    .from('businesses')
    .select('default_sale_tag_id')
    .eq('id', bid)
    .maybeSingle();
  if (bErr) return { data: null, error: new Error(bErr.message) };
  const id = bus?.default_sale_tag_id as string | null | undefined;
  return { data: id ?? null, error: null };
}

export async function createSaleTag(
  supabase: SupabaseClient,
  businessId: string,
  label: string,
): Promise<{ data: SaleTag | null; error: Error | null }> {
  const trimmed = normalizeTagLabel(label);
  if (!trimmed) return { data: null, error: new Error('Tag label is required') };
  const { data, error } = await supabase
    .from('sale_tags')
    .insert({ business_id: businessId, label: trimmed })
    .select(SALE_TAG_COLUMNS)
    .single();
  if (error) return { data: null, error: new Error(friendlySaleTagWriteError(error.message)) };
  return { data: mapTag(data as SaleTag), error: null };
}

/**
 * Event name is the sale_tags label. Reuses a tag when the name matches (case-insensitive)
 * and never changes businesses.default_sale_tag_id.
 */
export async function findOrCreateEventTag(
  supabase: SupabaseClient,
  businessId: string,
  input: { name: string; eventDate?: string | null; venue?: string | null; notes?: string | null },
): Promise<{ data: SaleTag | null; error: Error | null; reused: boolean }> {
  const label = normalizeTagLabel(input.name);
  if (!label) return { data: null, error: new Error('Event name is required'), reused: false };
  if (isGeneralTagLabel(label)) {
    return { data: null, error: new Error(GENERAL_EVENT_NAME_ERROR), reused: false };
  }

  const { data: tags, error: listErr } = await fetchSaleTags(supabase);
  if (listErr) return { data: null, error: listErr, reused: false };
  const existing = (tags ?? []).find((t) => normalizeTagLabel(t.label).toLowerCase() === label.toLowerCase());
  const patch = {
    is_event: true,
    event_date: input.eventDate?.trim() ? input.eventDate.trim() : null,
    venue: input.venue?.trim() ? input.venue.trim() : null,
    notes: input.notes?.trim() ? input.notes.trim() : null,
  };

  if (existing) {
    const { data, error } = await supabase
      .from('sale_tags')
      .update({
        is_event: true,
        event_date: patch.event_date ?? existing.event_date,
        venue: patch.venue ?? existing.venue,
        notes: patch.notes ?? existing.notes,
      })
      .eq('id', existing.id)
      .select(SALE_TAG_COLUMNS)
      .single();
    if (error) return { data: null, error: new Error(friendlySaleTagWriteError(error.message)), reused: true };
    return { data: mapTag(data as SaleTag), error: null, reused: true };
  }

  const { data, error } = await supabase
    .from('sale_tags')
    .insert({ business_id: businessId, label, ...patch })
    .select(SALE_TAG_COLUMNS)
    .single();
  if (error) return { data: null, error: new Error(friendlySaleTagWriteError(error.message)), reused: false };
  return { data: mapTag(data as SaleTag), error: null, reused: false };
}

export async function updateSaleTagEvent(
  supabase: SupabaseClient,
  tagId: string,
  patch: { is_event: boolean; event_date?: string | null; venue?: string | null; notes?: string | null },
): Promise<{ error: Error | null }> {
  if (patch.is_event) {
    const { data: existing, error: readErr } = await supabase
      .from('sale_tags')
      .select('label')
      .eq('id', tagId)
      .maybeSingle();
    if (readErr) return { error: new Error(readErr.message) };
    if (isGeneralTagLabel((existing as { label?: string } | null)?.label)) {
      return { error: new Error(GENERAL_EVENT_NAME_ERROR) };
    }
  }
  const { error } = await supabase
    .from('sale_tags')
    .update({
      is_event: patch.is_event,
      event_date: patch.event_date ?? null,
      venue: patch.venue?.trim() ? patch.venue.trim() : null,
      notes: patch.notes?.trim() ? patch.notes.trim() : null,
    })
    .eq('id', tagId);
  if (error) return { error: new Error(error.message) };
  return { error: null };
}

export async function updateBusinessDefaultSaleTag(
  supabase: SupabaseClient,
  businessId: string,
  tagId: string,
): Promise<{ error: Error | null }> {
  const { error } = await supabase
    .from('businesses')
    .update({ default_sale_tag_id: tagId })
    .eq('id', businessId);
  if (error) return { error: new Error(error.message) };
  return { error: null };
}

/**
 * Soft-deletes the tag or event via `delete_sale_tag`.
 * Sales and expenses move to General. The General tag and the business default cannot be deleted.
 */
export async function archiveSaleTag(supabase: SupabaseClient, tagId: string): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc('delete_sale_tag', { p_tag_id: tagId });
  if (error) return { error: new Error(error.message) };
  return { error: null };
}

/** Saves name, date, venue, and notes on an event tag. Does not change the business default. */
export async function updateEventDetails(
  supabase: SupabaseClient,
  tagId: string,
  input: { name: string; eventDate?: string | null; venue?: string | null; notes?: string | null },
): Promise<{ error: Error | null }> {
  const label = normalizeTagLabel(input.name);
  if (!label) return { error: new Error('Event name is required') };
  if (isGeneralTagLabel(label)) return { error: new Error(GENERAL_EVENT_NAME_ERROR) };
  const { data: existing, error: readErr } = await supabase
    .from('sale_tags')
    .select('label')
    .eq('id', tagId)
    .maybeSingle();
  if (readErr) return { error: new Error(readErr.message) };
  const currentLabel = (existing as { label?: string } | null)?.label;
  if (generalLabelRenameBlocked(currentLabel, label)) return { error: new Error(GENERAL_RENAME_ERROR) };
  const { data: defaultId, error: defErr } = await fetchDefaultSaleTagId(supabase);
  if (defErr) return { error: defErr };
  if (defaultId === tagId && normalizeTagLabel(currentLabel) !== label) {
    return { error: new Error('The default tag cannot be renamed.') };
  }
  const { error } = await supabase
    .from('sale_tags')
    .update({
      label,
      is_event: true,
      event_date: input.eventDate?.trim() ? input.eventDate.trim() : null,
      venue: input.venue?.trim() ? input.venue.trim() : null,
      notes: input.notes?.trim() ? input.notes.trim() : null,
    })
    .eq('id', tagId);
  if (error) return { error: new Error(friendlySaleTagWriteError(error.message)) };
  return { error: null };
}

/** Points an existing sale at another tag in this business. RLS scopes the row. */
export async function assignSaleTag(
  supabase: SupabaseClient,
  saleId: string,
  tagId: string,
): Promise<{ error: Error | null }> {
  const { error } = await supabase.from('sales').update({ sale_tag_id: tagId }).eq('id', saleId);
  if (error) return { error: new Error(error.message) };
  return { error: null };
}

/** Points an existing expense at another tag in this business. RLS scopes the row. */
export async function assignExpenseTag(
  supabase: SupabaseClient,
  expenseId: string,
  tagId: string,
): Promise<{ error: Error | null }> {
  const { error } = await supabase.from('expenses').update({ expense_tag_id: tagId }).eq('id', expenseId);
  if (error) return { error: new Error(error.message) };
  return { error: null };
}

export async function renameSaleTag(
  supabase: SupabaseClient,
  tagId: string,
  label: string,
): Promise<{ error: Error | null }> {
  const trimmed = normalizeTagLabel(label);
  if (!trimmed) return { error: new Error('Label is required') };
  const { data: existing, error: readErr } = await supabase
    .from('sale_tags')
    .select('label, is_event')
    .eq('id', tagId)
    .maybeSingle();
  if (readErr) return { error: new Error(readErr.message) };
  const row = existing as { label?: string; is_event?: boolean } | null;
  if (generalLabelRenameBlocked(row?.label, trimmed)) {
    return { error: new Error(GENERAL_RENAME_ERROR) };
  }
  const { data: defaultId, error: defErr } = await fetchDefaultSaleTagId(supabase);
  if (defErr) return { error: defErr };
  if (defaultId === tagId && normalizeTagLabel(row?.label) !== trimmed) {
    return { error: new Error('The default tag cannot be renamed.') };
  }
  if (row?.is_event && isGeneralTagLabel(trimmed)) {
    return { error: new Error(GENERAL_EVENT_NAME_ERROR) };
  }
  const { error } = await supabase.from('sale_tags').update({ label: trimmed }).eq('id', tagId);
  if (error) return { error: new Error(friendlySaleTagWriteError(error.message)) };
  return { error: null };
}
