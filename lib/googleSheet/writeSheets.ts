import { SheetCopyError } from '@/lib/googleSheet/errors';
import type { SheetGrids } from '@/lib/googleSheet/mapRows';
import { assertPlanOnlyTouchesOwnedTabs, findTitleClashes, messageForTitleClashes, planSheetWrites } from '@/lib/googleSheet/planWrites';
import { parseGoogleSheetId } from '@/lib/googleSheet/parseSheetId';
import { decideSheetMarker } from '@/lib/googleSheet/sheetMarker';
import type { SheetsClient } from '@/lib/googleSheet/sheetsRest';

/**
 * Replaces the six app tabs for one business. Creates Notes the first time it is missing and does not write it.
 * Does not delete, clear, or update any other tab, including a tab whose name differs only by capital letters.
 * Stamps the spreadsheet with this business id on the first copy and refuses a sheet already stamped for another business.
 */
export async function writeOwnedTabs(
  client: SheetsClient,
  spreadsheetId: string,
  grids: SheetGrids,
  businessId: string,
): Promise<void> {
  const sheetId = parseGoogleSheetId(spreadsheetId);
  if (!sheetId) {
    throw new SheetCopyError('The saved Google Sheet link is not valid. Paste the link again in Settings.', 'not_configured');
  }
  if (!businessId.trim()) {
    throw new SheetCopyError('This account is not linked to a business.', 'no_business');
  }
  const titles = await client.getTitles(sheetId);
  const clashes = findTitleClashes(titles);
  if (clashes.length > 0) {
    throw new SheetCopyError(messageForTitleClashes(clashes), 'google');
  }
  const marker = await client.getBusinessMarker(sheetId);
  if (decideSheetMarker(marker, businessId) === 'stamp') {
    await client.stampBusinessMarker(sheetId, businessId);
  }
  const plan = planSheetWrites(titles, grids);
  assertPlanOnlyTouchesOwnedTabs(plan);
  if (plan.createTitles.length > 0) {
    await client.addSheets(sheetId, plan.createTitles);
  }
  await client.batchClear(sheetId, plan.clearRanges);
  await client.batchUpdateValues(sheetId, plan.updates);
}
