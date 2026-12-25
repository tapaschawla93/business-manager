const SHEET_ID = /^[A-Za-z0-9_-]{20,128}$/;
const SHEET_URL = /\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/;

/** Spreadsheet id from a full Google Sheets URL or from the id itself. */
export function parseGoogleSheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const fromUrl = SHEET_URL.exec(trimmed);
  if (fromUrl && SHEET_ID.test(fromUrl[1])) return fromUrl[1];
  if (SHEET_ID.test(trimmed)) return trimmed;
  return null;
}

export function googleSheetUrl(sheetId: string): string {
  if (!SHEET_ID.test(sheetId)) {
    throw new Error('Invalid sheet id');
  }
  return `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;
}

/** Rebuilds a docs.google.com edit link. Rejects any other URL. */
export function safeGoogleSheetUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') return null;
    const id = parseGoogleSheetId(parsed.pathname);
    if (!id) return null;
    return googleSheetUrl(id);
  } catch {
    return null;
  }
}
