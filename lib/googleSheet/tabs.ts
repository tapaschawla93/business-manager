/** Tabs the copy is allowed to replace. Anything else on the spreadsheet is left alone. */
export const APP_WRITE_TABS = [
  'Sales',
  'Expenses',
  'Stock',
  'Customers',
  'Tags & Events',
  'Summary',
] as const;

export type AppWriteTab = (typeof APP_WRITE_TABS)[number];

/** Created on the first copy if it is missing. Never cleared or written after that. */
export const NOTES_TAB = 'Notes';

export const APP_OWNED_TABS = [...APP_WRITE_TABS, NOTES_TAB] as const;

export const SHEET_OVERWRITE_WARNING =
  "The app's tabs are fully replaced on every copy; anything you type in them will be overwritten. Use the Notes tab or your own tabs for notes.";

export function isAppWriteTab(title: string): title is AppWriteTab {
  return (APP_WRITE_TABS as readonly string[]).includes(title);
}
