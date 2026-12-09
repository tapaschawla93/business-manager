import * as XLSX from 'xlsx';
import type { SheetGrids } from '@/lib/googleSheet/mapRows';
import { APP_WRITE_TABS, NOTES_TAB } from '@/lib/googleSheet/tabs';

const NOTES_LINE =
  'Use this tab for your own notes. On a live Google Sheet, the app creates Notes once and never changes it.';

/** Same tabs as the Google Sheet copy. Notes is a fresh instruction row because this file is new each download. */
export function workbookFromGrids(grids: SheetGrids): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  for (const title of APP_WRITE_TABS) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(grids[title]), title);
  }
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([[NOTES_LINE]]), NOTES_TAB);
  return workbook;
}
