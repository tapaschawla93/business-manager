import { describe, expect, it } from 'vitest';
import { decideCopyAccess } from '@/lib/googleSheet/access';
import { isDuplicateSheetError, isMissingSheetColumn, messageForGoogleStatus, plainReadError, sheetSaveFeedback } from '@/lib/googleSheet/errors';
import { googleSheetUrl, parseGoogleSheetId, safeGoogleSheetUrl } from '@/lib/googleSheet/parseSheetId';
import { parseServiceAccount, serviceAccountPublicStatus } from '@/lib/googleSheet/serviceAccount';
import { fetchWithUserAccessToken } from '@/lib/googleSheet/userClient';

const SHEET = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
const SECRET = 'SUPER-SECRET-KEY-MATERIAL';

describe('decideCopyAccess', () => {
  const base = {
    userId: 'user-1',
    sessionBusinessId: 'biz-a',
    sheetId: SHEET,
    googleConfigured: true,
  };

  it('allows only the signed-in business', () => {
    const decision = decideCopyAccess(base);
    expect(decision).toEqual({ ok: true, businessId: 'biz-a', sheetId: SHEET });
  });

  it('refuses a request for a different business before any export', () => {
    const decision = decideCopyAccess({ ...base, requestedBusinessId: 'biz-b' });
    expect(decision.ok).toBe(false);
    if (!decision.ok) {
      expect(decision.code).toBe('wrong_business');
      expect(decision.message).toMatch(/signed in/);
      expect(JSON.stringify(decision)).not.toContain(SHEET);
    }
  });

  it('refuses a signed-out user, a missing business, a missing sheet, and a missing service account', () => {
    expect(decideCopyAccess({ ...base, userId: null }).ok).toBe(false);
    const noBusiness = decideCopyAccess({ ...base, sessionBusinessId: null });
    expect(noBusiness.ok).toBe(false);
    if (!noBusiness.ok) expect(noBusiness.code).toBe('no_business');
    const missingSheet = decideCopyAccess({ ...base, sheetId: null });
    expect(missingSheet.ok).toBe(false);
    if (!missingSheet.ok) expect(missingSheet.message).toMatch(/Paste the sheet link/);
    const notSetUp = decideCopyAccess({ ...base, googleConfigured: false });
    expect(notSetUp.ok).toBe(false);
    if (!notSetUp.ok) expect(notSetUp.message).toMatch(/isn't set up yet/);
  });

  it('rejects a saved id that is not a spreadsheet id', () => {
    const decision = decideCopyAccess({ ...base, sheetId: 'not a sheet' });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.message).toMatch(/not valid/);
  });
});

describe('parseGoogleSheetId', () => {
  it('reads an id from a sheet URL and rejects other text', () => {
    expect(parseGoogleSheetId(`https://docs.google.com/spreadsheets/d/${SHEET}/edit?usp=sharing`)).toBe(SHEET);
    expect(parseGoogleSheetId(`https://docs.google.com/spreadsheets/u/0/d/${SHEET}/edit#gid=0`)).toBe(SHEET);
    expect(parseGoogleSheetId(SHEET)).toBe(SHEET);
    expect(parseGoogleSheetId('https://example.com/not-a-sheet')).toBeNull();
    expect(parseGoogleSheetId('Sales')).toBeNull();
    expect(googleSheetUrl(SHEET)).toBe(`https://docs.google.com/spreadsheets/d/${SHEET}/edit`);
    expect(safeGoogleSheetUrl(`https://docs.google.com/spreadsheets/d/${SHEET}/edit?usp=sharing`)).toBe(
      `https://docs.google.com/spreadsheets/d/${SHEET}/edit`,
    );
    expect(safeGoogleSheetUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('service account status', () => {
  it('returns the email and never the private key', () => {
    const raw = JSON.stringify({
      client_email: 'sheets-bot@project.iam.gserviceaccount.com',
      private_key: `-----BEGIN PRIVATE KEY-----\n${SECRET}\n-----END PRIVATE KEY-----\n`,
    });
    const parsed = parseServiceAccount(raw);
    expect(parsed?.client_email).toBe('sheets-bot@project.iam.gserviceaccount.com');
    expect(parsed?.private_key).toContain(SECRET);
    expect(parsed?.private_key).toContain('\n');
    const status = serviceAccountPublicStatus(raw);
    expect(status.configured).toBe(true);
    expect(status.serviceAccountEmail).toBe('sheets-bot@project.iam.gserviceaccount.com');
    expect(JSON.stringify(status)).not.toContain(SECRET);
    expect(JSON.stringify(status)).not.toContain('PRIVATE KEY');
  });

  it('says the feature is not set up when the env var is missing or unreadable', () => {
    expect(serviceAccountPublicStatus(undefined).configured).toBe(false);
    expect(serviceAccountPublicStatus(undefined).message).toMatch(/isn't set up yet/);
    expect(serviceAccountPublicStatus(undefined).serviceAccountEmail).toBeNull();
    const broken = `not-json ${SECRET}`;
    const status = serviceAccountPublicStatus(broken);
    expect(status.configured).toBe(false);
    expect(JSON.stringify(status)).not.toContain(SECRET);
  });
});

describe('Google and database errors', () => {
  it('uses plain English for sharing, missing sheets, and a missing column', () => {
    expect(messageForGoogleStatus(403, 'PERMISSION_DENIED')).toMatch(/not shared/);
    expect(messageForGoogleStatus(404, 'NOT_FOUND')).toMatch(/not found/);
    expect(messageForGoogleStatus(429, null)).toMatch(/busy/);
    expect(
      plainReadError({
        code: 'PGRST204',
        message: "Could not find the 'google_sheet_id' column of 'businesses' in the schema cache",
      }),
    ).toMatch(/migration SQL/);
    expect(
      plainReadError({
        code: '42703',
        message: 'column google_sheet_id of relation businesses does not exist',
      }),
    ).toMatch(/migration SQL/);
    expect(
      plainReadError({
        message: "Could not find the 'google_sheet_id' column of 'businesses' in the schema cache",
      }),
    ).not.toMatch(/migration SQL/);
    expect(plainReadError('permission denied for table sales')).toMatch(/do not have access/);
    expect(plainReadError('connection reset')).not.toMatch(/connection reset/);
  });
});

describe('saving a sheet link', () => {
  const uniqueViolation = {
    code: '23505',
    message:
      'duplicate key value violates unique constraint "businesses_google_sheet_id_uidx"',
  };

  it('treats a unique violation as a duplicate sheet, not a missing column, and keeps the link box', () => {
    expect(isDuplicateSheetError(uniqueViolation)).toBe(true);
    expect(isMissingSheetColumn(uniqueViolation)).toBe(false);
    const feedback = sheetSaveFeedback(uniqueViolation);
    expect(feedback.message).toMatch(/already used by another business/);
    expect(feedback.message).not.toMatch(/migration SQL/);
    expect(feedback.hideLinkBox).toBe(false);
    expect(
      sheetSaveFeedback({
        message: 'duplicate key value violates unique constraint "businesses_google_sheet_id_uidx"',
      }).message,
    ).toMatch(/already used by another business/);
    expect(isMissingSheetColumn({ code: '42703', message: 'column google_sheet_id does not exist' })).toBe(true);
    expect(
      isMissingSheetColumn({
        code: 'PGRST204',
        message: "Could not find the 'google_sheet_id' column of 'businesses' in the schema cache",
      }),
    ).toBe(true);
    expect(
      isMissingSheetColumn({
        message: "Could not find the 'google_sheet_id' column of 'businesses' in the schema cache",
      }),
    ).toBe(false);
    expect(sheetSaveFeedback({ message: 'network down' }).hideLinkBox).toBe(false);
  });
});

describe('user access token', () => {
  it('sends the user JWT and not the anon key as Authorization', async () => {
    const calls: Array<{ authorization: string | null; apikey: string | null }> = [];
    const wrapped = fetchWithUserAccessToken('user-token', 'anon-key', (async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({ authorization: headers.get('authorization'), apikey: headers.get('apikey') });
      void input;
      return new Response('ok');
    }) as typeof fetch);
    await wrapped('https://example.test/rest', { headers: { Authorization: 'Bearer anon-key' } });
    expect(calls).toEqual([{ authorization: 'Bearer user-token', apikey: 'anon-key' }]);
  });
});
