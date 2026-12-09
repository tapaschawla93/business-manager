import { DUPLICATE_SHEET_MESSAGE } from '@/lib/googleSheet/copyAvailability';

export type SheetCopyCode =
  | 'unauthenticated'
  | 'no_business'
  | 'wrong_business'
  | 'not_configured'
  | 'not_set_up'
  | 'not_found'
  | 'not_shared'
  | 'google'
  | 'read';

export class SheetCopyError extends Error {
  readonly code: SheetCopyCode;

  constructor(message: string, code: SheetCopyCode) {
    super(message);
    this.name = 'SheetCopyError';
    this.code = code;
  }
}

export type DbErrorLike = { code?: string | null; message?: string | null };

const MISSING_COLUMN_MESSAGE =
  'The Google Sheet column is missing in the database. Run the migration SQL in Supabase, then try again.';

/** Unique violation, including the partial index on google_sheet_id. Checked before a missing-column guess. */
export function isDuplicateSheetError(error: DbErrorLike): boolean {
  const code = (error.code ?? '').trim();
  const message = (error.message ?? '').toLowerCase();
  return code === '23505' || message.includes('businesses_google_sheet_id_uidx');
}

/** Missing column only. A message that merely mentions google_sheet_id is not enough. */
export function isMissingSheetColumn(error: DbErrorLike): boolean {
  const code = (error.code ?? '').trim().toUpperCase();
  return code === '42703' || code === 'PGRST204';
}

export function sheetSaveFeedback(error: DbErrorLike): { message: string; hideLinkBox: boolean } {
  if (isDuplicateSheetError(error)) {
    return {
      message: DUPLICATE_SHEET_MESSAGE,
      hideLinkBox: false,
    };
  }
  if (isMissingSheetColumn(error)) {
    return { message: MISSING_COLUMN_MESSAGE, hideLinkBox: false };
  }
  const message = (error.message ?? '').trim();
  return { message: message || 'Could not save the sheet link.', hideLinkBox: false };
}

/** User-facing text for a PostgREST/Postgres read. Does not echo the raw error. */
export function plainReadError(error: string | DbErrorLike): string {
  const record: DbErrorLike = typeof error === 'string' ? { message: error } : error;
  if (isDuplicateSheetError(record)) {
    return DUPLICATE_SHEET_MESSAGE;
  }
  if (isMissingSheetColumn(record)) return MISSING_COLUMN_MESSAGE;
  const m = (record.message ?? '').toLowerCase();
  if (m.includes('permission') || m.includes('row-level') || m.includes('jwt') || m.includes('not authenticated')) {
    return 'You do not have access to this business.';
  }
  return "This business's data could not be read. Refresh and try again.";
}

export function messageForGoogleStatus(httpStatus: number, googleStatus: string | null): string {
  const status = (googleStatus ?? '').toUpperCase();
  if (httpStatus === 403 || status === 'PERMISSION_DENIED') {
    return 'This sheet is not shared with the app. In Google Sheets, click Share, add the service account email, and set it to Editor.';
  }
  if (httpStatus === 404 || status === 'NOT_FOUND') {
    return 'That Google Sheet was not found. Check the link in Settings. If the link is right, share the sheet as Editor with the service account email.';
  }
  if (httpStatus === 429 || status === 'RESOURCE_EXHAUSTED') {
    return 'Google Sheets is busy. Wait a minute and try the copy again.';
  }
  if (httpStatus === 400 || status === 'INVALID_ARGUMENT') {
    return 'Google Sheets rejected the update. Check that this is a normal Google Sheet you can edit, then try again.';
  }
  return 'Google Sheets could not be updated. Try again in a minute.';
}

export function codeForGoogleStatus(httpStatus: number, googleStatus: string | null): SheetCopyCode {
  const status = (googleStatus ?? '').toUpperCase();
  if (httpStatus === 403 || status === 'PERMISSION_DENIED') return 'not_shared';
  if (httpStatus === 404 || status === 'NOT_FOUND') return 'not_found';
  return 'google';
}

export function toUserMessage(error: unknown): string {
  if (error instanceof SheetCopyError) return error.message;
  return 'The copy did not finish. Try again in a minute.';
}
