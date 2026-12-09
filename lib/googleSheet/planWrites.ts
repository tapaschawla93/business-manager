import { SheetCopyError } from '@/lib/googleSheet/errors';
import { APP_WRITE_TABS, NOTES_TAB, isAppWriteTab, type AppWriteTab } from '@/lib/googleSheet/tabs';
import type { Grid } from '@/lib/googleSheet/types';
import type { SheetGrids } from '@/lib/googleSheet/mapRows';

export type ValueUpdate = {
  range: string;
  values: Grid;
};

export type SheetWritePlan = {
  /** Missing app tabs, in order, then Notes if it does not exist yet. */
  createTitles: string[];
  clearRanges: string[];
  updates: ValueUpdate[];
};

const OWNED = new Set<string>([...APP_WRITE_TABS, NOTES_TAB]);

export function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function clearRangeFor(title: string): string {
  return `${quoteSheetTitle(title)}!A:ZZ`;
}

export function updateRangeFor(title: string, row = 1): string {
  return `${quoteSheetTitle(title)}!A${row}`;
}

export function titleFromRange(range: string): string {
  const match = /^'((?:[^']|'')*)'!/.exec(range);
  if (!match) return '';
  return match[1].replace(/''/g, "'");
}

/**
 * Plan a full replace of the six app tabs.
 * Notes is created when missing and is never cleared or written.
 * Every other existing title is absent from the plan.
 */
export type TitleClash = { appTab: string; existingTitle: string };

/** Google treats tab titles as case-insensitive. A different-case name is the user's tab. */
export function findTitleClashes(existingTitles: readonly string[]): TitleClash[] {
  const owned = [...APP_WRITE_TABS, NOTES_TAB];
  const clashes: TitleClash[] = [];
  for (const appTab of owned) {
    const folded = appTab.toLowerCase();
    for (const existingTitle of existingTitles) {
      if (existingTitle !== appTab && existingTitle.toLowerCase() === folded) {
        clashes.push({ appTab, existingTitle });
      }
    }
  }
  return clashes;
}

export function messageForTitleClashes(clashes: readonly TitleClash[]): string {
  if (clashes.length === 1) {
    const clash = clashes[0];
    return `A tab named "${clash.existingTitle}" uses the same name as the app tab "${clash.appTab}", apart from capital letters. Rename "${clash.existingTitle}" in your Google Sheet, then try the copy again. The app will not change that tab.`;
  }
  const list = clashes.map((clash) => `"${clash.existingTitle}" (same as "${clash.appTab}")`).join(', ');
  return `These tabs use the same names as the app tabs, apart from capital letters: ${list}. Rename them in your Google Sheet, then try the copy again. The app will not change them.`;
}

export function planSheetWrites(existingTitles: readonly string[], grids: SheetGrids): SheetWritePlan {
  const clashes = findTitleClashes(existingTitles);
  if (clashes.length > 0) {
    throw new SheetCopyError(messageForTitleClashes(clashes), 'google');
  }
  const existing = new Set(existingTitles);
  const createTitles: string[] = [];
  for (const title of APP_WRITE_TABS) {
    if (!existing.has(title)) createTitles.push(title);
  }
  if (!existing.has(NOTES_TAB)) createTitles.push(NOTES_TAB);
  return {
    createTitles,
    clearRanges: APP_WRITE_TABS.map((title) => clearRangeFor(title)),
    updates: APP_WRITE_TABS.map((title) => ({
      range: updateRangeFor(title),
      values: grids[title],
    })),
  };
}

const OWNED_RANGE = /^'(Sales|Expenses|Stock|Customers|Tags & Events|Summary)'!A(?::ZZ|\d+)$/;

export function assertPlanOnlyTouchesOwnedTabs(plan: SheetWritePlan): void {
  const seen = new Set<string>();
  for (const title of plan.createTitles) {
    if (!OWNED.has(title)) {
      throw new SheetCopyError(`Refusing to create the tab "${title}".`, 'google');
    }
    if (seen.has(title)) {
      throw new SheetCopyError(`Refusing to create the tab "${title}" twice.`, 'google');
    }
    seen.add(title);
  }
  const ranges = [...plan.clearRanges, ...plan.updates.map((update) => update.range)];
  for (const range of ranges) {
    if (!OWNED_RANGE.test(range)) {
      throw new SheetCopyError('Refusing to change a range outside the app tabs.', 'google');
    }
    const title = titleFromRange(range);
    if (title === NOTES_TAB || !isAppWriteTab(title)) {
      throw new SheetCopyError(`Refusing to change the tab "${title || range}".`, 'google');
    }
  }
  const writeTitles = new Set(plan.updates.map((update) => titleFromRange(update.range)));
  for (const title of APP_WRITE_TABS) {
    if (!writeTitles.has(title)) {
      throw new SheetCopyError(`Refusing to skip the ${title} tab.`, 'google');
    }
  }
}

export function chunkValueUpdates(updates: ValueUpdate[], maxRows: number): ValueUpdate[][] {
  const limit = Math.max(1, Math.floor(maxRows));
  const batches: ValueUpdate[][] = [];
  let current: ValueUpdate[] = [];
  let rows = 0;
  const flush = () => {
    if (current.length > 0) batches.push(current);
    current = [];
    rows = 0;
  };
  for (const update of updates) {
    let offset = 0;
    while (offset < update.values.length) {
      const take = Math.min(limit, update.values.length - offset);
      const piece: ValueUpdate = {
        range: rangeAtRow(update.range, offset),
        values: update.values.slice(offset, offset + take),
      };
      if (current.length > 0 && rows + piece.values.length > limit) flush();
      current.push(piece);
      rows += piece.values.length;
      offset += take;
    }
  }
  flush();
  return batches;
}

function rangeAtRow(range: string, rowOffset: number): string {
  if (rowOffset === 0) return range;
  const match = /^(.*)!A(\d+)$/.exec(range);
  if (!match) return range;
  const start = Number(match[2]) + rowOffset;
  return `${match[1]}!A${start}`;
}

export type { AppWriteTab };
