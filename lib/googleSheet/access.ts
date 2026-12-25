import type { SheetCopyCode } from '@/lib/googleSheet/errors';
import { parseGoogleSheetId } from '@/lib/googleSheet/parseSheetId';

export type CopyAccessInput = {
  userId: string | null;
  sessionBusinessId: string | null;
  /** Sent by the client only as a check. The session business is the one that is copied. */
  requestedBusinessId?: string | null;
  sheetId: string | null;
  googleConfigured: boolean;
};

export type CopyAccessDecision =
  | { ok: true; businessId: string; sheetId: string }
  | { ok: false; code: SheetCopyCode; message: string };

const NOT_SET_UP = "Google Sheet copy isn't set up yet. Download the Excel file instead.";
const NOT_CONFIGURED = 'No Google Sheet is saved for this business yet. Paste the sheet link in Settings.';
const INVALID_SHEET = 'The saved Google Sheet link is not valid. Paste the link again in Settings.';

/**
 * Decides whether this signed-in user may copy one business.
 * A requested id that is not the session business is refused before any rows are read.
 */
export function decideCopyAccess(input: CopyAccessInput): CopyAccessDecision {
  if (!input.userId) {
    return { ok: false, code: 'unauthenticated', message: 'Sign in again, then try the copy.' };
  }
  if (!input.sessionBusinessId) {
    return { ok: false, code: 'no_business', message: 'This account is not linked to a business.' };
  }
  const requested = input.requestedBusinessId?.trim() ?? '';
  if (requested && requested !== input.sessionBusinessId) {
    return {
      ok: false,
      code: 'wrong_business',
      message: 'You can only copy the business you are signed in to.',
    };
  }
  if (!input.googleConfigured) {
    return { ok: false, code: 'not_set_up', message: NOT_SET_UP };
  }
  const sheetId = (input.sheetId ?? '').trim();
  if (!sheetId) {
    return { ok: false, code: 'not_configured', message: NOT_CONFIGURED };
  }
  const parsed = parseGoogleSheetId(sheetId);
  if (!parsed) {
    return { ok: false, code: 'not_configured', message: INVALID_SHEET };
  }
  return { ok: true, businessId: input.sessionBusinessId, sheetId: parsed };
}
