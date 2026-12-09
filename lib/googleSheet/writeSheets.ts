import { SheetCopyError } from '@/lib/googleSheet/errors';
import type { SheetGrids } from '@/lib/googleSheet/mapRows';
import { assertPlanOnlyTouchesOwnedTabs, planSheetWrites } from '@/lib/googleSheet/planWrites';
import { parseGoogleSheetId } from '@/lib/googleSheet/parseSheetId';
import type { SheetsClient } from '@/lib/googleSheet/sheetsRest';

/**
 * Replaces the six app tabs. Creates Notes the first time it is missing and does not write it.
 * Does not delete, clear, or update any other tab.
 */
export async function writeOwnedTabs(client: SheetsClient, spreadsheetId: string, grids: SheetGrids): Promise<void> {
  const sheetId = parseGoogleSheetId(spreadsheetId);
  if (!sheetId) {
    throw new SheetCopyError('The saved Google Sheet link is not valid. Paste the link again in Settings.', 'not_configured');
  }
  const titles = await client.getTitles(sheetId);
  const plan = planSheetWrites(titles, grids);
  assertPlanOnlyTouchesOwnedTabs(plan);
  if (plan.createTitles.length > 0) {
    await client.addSheets(sheetId, plan.createTitles);
  }
  await client.batchClear(sheetId, plan.clearRanges);
  await client.batchUpdateValues(sheetId, plan.updates);
}
