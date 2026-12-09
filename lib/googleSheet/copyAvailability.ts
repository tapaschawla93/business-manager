import { parseGoogleSheetId } from '@/lib/googleSheet/parseSheetId';

export type CopyMenuState = 'loading' | 'ready' | 'needs_setup';

/** Copy is offered only when the server key is set and this business has a saved sheet id. */
export function copyMenuState(input: { googleConfigured: boolean; sheetId: string | null } | null): CopyMenuState {
  if (input == null) return 'loading';
  if (input.googleConfigured && parseGoogleSheetId(input.sheetId ?? '')) return 'ready';
  return 'needs_setup';
}

export const SHEET_SETUP_EXPLANATION =
  'Google Sheet copy needs the server key and a sheet link saved in Settings. Until then, use Download as Excel file.';

export function isDuplicateSheetId(message: string): boolean {
  return message.toLowerCase().includes('businesses_google_sheet_id_uidx');
}

export const DUPLICATE_SHEET_MESSAGE =
  'That Google Sheet is already used by another business. Pick a different sheet.';
