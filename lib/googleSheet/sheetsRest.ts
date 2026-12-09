import { JWT } from 'google-auth-library';
import { SheetCopyError, codeForGoogleStatus, messageForGoogleStatus } from '@/lib/googleSheet/errors';
import { chunkValueUpdates, type ValueUpdate } from '@/lib/googleSheet/planWrites';
import type { ServiceAccountCredentials } from '@/lib/googleSheet/serviceAccount';
import { businessIdFromMarkerSearch, businessMarkerSearchBody, businessMarkerStampBody } from '@/lib/googleSheet/sheetMarker';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
/** Many rows per values.batchUpdate call. Never one HTTP request per row. */
export const SHEETS_BATCH_ROW_LIMIT = 2000;

export type SheetsClient = {
  getTitles(spreadsheetId: string): Promise<string[]>;
  addSheets(spreadsheetId: string, titles: string[]): Promise<void>;
  batchClear(spreadsheetId: string, ranges: string[]): Promise<void>;
  batchUpdateValues(spreadsheetId: string, data: ValueUpdate[]): Promise<void>;
  getBusinessMarker(spreadsheetId: string): Promise<string | null>;
  stampBusinessMarker(spreadsheetId: string, businessId: string): Promise<void>;
};

export function addSheetBody(titles: string[]): { requests: Array<{ addSheet: { properties: { title: string } } }> } {
  return {
    requests: titles.map((title) => ({ addSheet: { properties: { title } } })),
  };
}

export function batchClearBody(ranges: string[]): { ranges: string[] } {
  return { ranges };
}

export function batchUpdateBody(data: ValueUpdate[]): { valueInputOption: 'RAW'; data: ValueUpdate[] } {
  return { valueInputOption: 'RAW', data };
}

type GoogleErrorBody = { error?: { status?: string } };

async function throwIfNotOk(res: Response): Promise<void> {
  if (res.ok) return;
  let googleStatus: string | null = null;
  try {
    const body = (await res.json()) as GoogleErrorBody;
    googleStatus = body.error?.status ?? null;
  } catch {
    googleStatus = null;
  }
  throw new SheetCopyError(messageForGoogleStatus(res.status, googleStatus), codeForGoogleStatus(res.status, googleStatus));
}

async function authorizationHeader(jwt: JWT, url: string): Promise<string> {
  const headers = (await jwt.getRequestHeaders(url)) as unknown as {
    get?: (name: string) => string | null;
    Authorization?: string;
    authorization?: string;
  };
  const fromHeaders = typeof headers.get === 'function' ? headers.get('authorization') ?? headers.get('Authorization') : null;
  const value = fromHeaders || headers.Authorization || headers.authorization;
  if (!value) {
    throw new SheetCopyError("Google Sheet copy isn't set up yet. Download the Excel file instead.", 'not_set_up');
  }
  return value;
}

async function sheetsFetch(jwt: JWT, url: string, init?: { method?: string; body?: string }): Promise<Response> {
  const authorization = await authorizationHeader(jwt, url);
  const res = await fetch(url, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: init?.body,
  });
  await throwIfNotOk(res);
  return res;
}

export function createSheetsClient(credentials: ServiceAccountCredentials): SheetsClient {
  const jwt = new JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  return {
    async getTitles(spreadsheetId) {
      const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent('sheets.properties.title')}`;
      const res = await sheetsFetch(jwt, url);
      const json = (await res.json()) as { sheets?: Array<{ properties?: { title?: string } }> };
      return (json.sheets ?? []).map((sheet) => sheet.properties?.title ?? '').filter((title) => title.length > 0);
    },
    async addSheets(spreadsheetId, titles) {
      if (titles.length === 0) return;
      const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
      await sheetsFetch(jwt, url, { method: 'POST', body: JSON.stringify(addSheetBody(titles)) });
    },
    async batchClear(spreadsheetId, ranges) {
      if (ranges.length === 0) return;
      const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`;
      await sheetsFetch(jwt, url, { method: 'POST', body: JSON.stringify(batchClearBody(ranges)) });
    },
    async batchUpdateValues(spreadsheetId, data) {
      const batches = chunkValueUpdates(data, SHEETS_BATCH_ROW_LIMIT);
      for (const batch of batches) {
        if (batch.length === 0) continue;
        const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
        await sheetsFetch(jwt, url, { method: 'POST', body: JSON.stringify(batchUpdateBody(batch)) });
      }
    },
    async getBusinessMarker(spreadsheetId) {
      const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/developerMetadata:search`;
      const res = await sheetsFetch(jwt, url, { method: 'POST', body: JSON.stringify(businessMarkerSearchBody()) });
      const json = (await res.json()) as Parameters<typeof businessIdFromMarkerSearch>[0];
      return businessIdFromMarkerSearch(json);
    },
    async stampBusinessMarker(spreadsheetId, businessId) {
      const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
      await sheetsFetch(jwt, url, { method: 'POST', body: JSON.stringify(businessMarkerStampBody(businessId)) });
    },
  };
}
