/** Types offered when recording a new sale. Historical `B2B2C` stays readable. */
export const NEW_SALE_TYPES = ['B2C', 'B2B'] as const;
export type NewSaleType = (typeof NEW_SALE_TYPES)[number];

export const DEFAULT_NEW_SALE_TYPE: NewSaleType = 'B2C';

export type StoredSaleType = string | null | undefined;
/** Form value: current types, historical B2B2C, empty, or another stored string. */
export type FormSaleType = string;

export function defaultSaleTypeForNewSale(): NewSaleType {
  return DEFAULT_NEW_SALE_TYPE;
}

/** Keep the stored string so editing does not rewrite a historical type. */
export function saleTypeFromStored(raw: StoredSaleType): FormSaleType {
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * New sales: B2C and B2B only.
 * Editing a historical B2B2C or other stored type keeps that choice visible
 * so a save does not rewrite it.
 */
export function saleTypeChoicesForForm(
  current: FormSaleType,
  isEditing: boolean,
): ReadonlyArray<string> {
  if (isEditing && current && current !== 'B2C' && current !== 'B2B') {
    return ['B2C', 'B2B', current];
  }
  return NEW_SALE_TYPES;
}

export function saleTypePayload(form: FormSaleType): string | null {
  const value = form.trim();
  return value === '' ? null : value;
}

export function formatSaleTypeLabel(raw: StoredSaleType): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return '—';
  if (value === 'B2B2C') return 'B2B2C (legacy)';
  return value;
}
