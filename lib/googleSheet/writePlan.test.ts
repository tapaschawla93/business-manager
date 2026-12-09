import { describe, expect, it } from 'vitest';
import { buildSheetGrids } from '@/lib/googleSheet/mapRows';
import { addSheetBody, batchClearBody, batchUpdateBody, type SheetsClient } from '@/lib/googleSheet/sheetsRest';
import {
  assertPlanOnlyTouchesOwnedTabs,
  chunkValueUpdates,
  planSheetWrites,
} from '@/lib/googleSheet/planWrites';
import { APP_WRITE_TABS, NOTES_TAB } from '@/lib/googleSheet/tabs';
import type { ExportData } from '@/lib/googleSheet/types';
import { writeOwnedTabs } from '@/lib/googleSheet/writeSheets';
import { SheetCopyError } from '@/lib/googleSheet/errors';
import { businessMarkerStampBody, decideSheetMarker, SHEET_OWNED_BY_OTHER_BUSINESS } from '@/lib/googleSheet/sheetMarker';
import { readFileSync } from 'node:fs';

const SHEET = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

function emptyGrids() {
  const data: ExportData = {
    businessId: 'biz-a',
    businessName: 'Mine',
    sales: [],
    saleItems: [],
    products: [],
    inventoryItems: [],
    expenses: [],
    customers: [],
    tags: [],
  };
  return buildSheetGrids(data, { copiedAt: new Date('2026-12-09T13:34:05.000Z'), businessId: 'biz-a' });
}

function fakeSheets(initial: string[], marker: string | null = null) {
  const titles = [...initial];
  const calls: string[] = [];
  let storedMarker = marker;
  const client: SheetsClient = {
    async getTitles() {
      calls.push('get');
      return [...titles];
    },
    async addSheets(_id, add) {
      calls.push(`add:${add.join('|')}`);
      for (const title of add) {
        if (titles.includes(title)) throw new Error(`duplicate ${title}`);
        titles.push(title);
      }
    },
    async batchClear(_id, ranges) {
      calls.push(`clear:${ranges.join('|')}`);
    },
    async batchUpdateValues(_id, data) {
      calls.push(`update:${data.map((item) => item.range).join('|')}`);
    },
    async getBusinessMarker() {
      calls.push('marker-get');
      return storedMarker;
    },
    async stampBusinessMarker(_id, businessId) {
      calls.push(`marker-stamp:${businessId}`);
      storedMarker = businessId;
    },
  };
  return { client, titles, calls, marker: () => storedMarker };
}

describe('non-app tabs stay untouched', () => {
  it('creates Notes once, replaces only the app tabs, and leaves every other tab alone', async () => {
    const { client, titles, calls, marker } = fakeSheets(['Sheet1', 'Budget 2026', 'Archive']);
    await writeOwnedTabs(client, SHEET, emptyGrids(), 'biz-a');

    expect(titles).toEqual([
      'Sheet1',
      'Budget 2026',
      'Archive',
      'Sales',
      'Expenses',
      'Stock',
      'Customers',
      'Tags & Events',
      'Summary',
      'Notes',
    ]);
    expect(marker()).toBe('biz-a');

    const add = calls.find((call) => call.startsWith('add:')) ?? '';
    const clear = calls.find((call) => call.startsWith('clear:')) ?? '';
    const update = calls.find((call) => call.startsWith('update:')) ?? '';
    expect(add).toContain('Notes');
    expect(add).not.toContain('Sheet1');
    expect(add).not.toContain('Budget');
    expect(add).not.toContain('Archive');
    for (const foreign of ['Sheet1', 'Budget', 'Archive', 'Notes']) {
      expect(clear).not.toContain(foreign);
      expect(update).not.toContain(foreign);
    }
    expect(calls.filter((call) => call === 'marker-get')).toHaveLength(1);
    expect(calls.some((call) => call === 'marker-stamp:biz-a')).toBe(true);
    const stampAt = calls.findIndex((call) => call.startsWith('marker-stamp'));
    expect(stampAt).toBeLessThan(calls.findIndex((call) => call.startsWith('clear')));
    for (const title of APP_WRITE_TABS) {
      expect(clear).toContain(`'${title}'!A:ZZ`);
      expect(update).toContain(`'${title}'!A1`);
    }
    const ops = calls.map((call) => call.split(':')[0]);
    expect(ops[0]).toBe('get');
    expect(ops.indexOf('add')).toBeLessThan(ops.indexOf('clear'));
    expect(ops.indexOf('clear')).toBeLessThan(ops.indexOf('update'));
    expect(calls.join('\n')).not.toContain('delete');
  });

  it('does not write Notes again when it already exists', async () => {
    const existing = [...APP_WRITE_TABS, NOTES_TAB, 'Budget 2026'];
    const { client, titles, calls } = fakeSheets([...existing], 'biz-a');
    await writeOwnedTabs(client, SHEET, emptyGrids(), 'biz-a');
    expect(titles).toEqual(existing);
    expect(calls.some((call) => call.startsWith('add:'))).toBe(false);
    const clear = calls.find((call) => call.startsWith('clear:')) ?? '';
    const update = calls.find((call) => call.startsWith('update:')) ?? '';
    expect(clear).not.toContain('Notes');
    expect(update).not.toContain('Notes');
    expect(clear).not.toContain('Budget');
    expect(update).not.toContain('Budget');
    expect(calls.some((call) => call.startsWith('marker-stamp'))).toBe(false);
  });

  it('refuses a tab whose name differs only by capital letters and does not write it', async () => {
    const { client, titles, calls } = fakeSheets(['stock', 'Budget 2026']);
    await expect(writeOwnedTabs(client, SHEET, emptyGrids(), 'biz-a')).rejects.toThrow(/Rename "stock"/);
    expect(titles).toEqual(['stock', 'Budget 2026']);
    expect(calls.some((call) => call.startsWith('clear') || call.startsWith('update') || call.startsWith('add') || call.startsWith('marker'))).toBe(
      false,
    );
    expect(JSON.stringify(calls)).not.toContain('stock');
  });

  it('refuses a sheet stamped for another business and does not clear any tab', async () => {
    const { client, titles, calls } = fakeSheets(['Sheet1'], 'biz-other');
    await expect(writeOwnedTabs(client, SHEET, emptyGrids(), 'biz-a')).rejects.toThrow(SHEET_OWNED_BY_OTHER_BUSINESS);
    expect(titles).toEqual(['Sheet1']);
    expect(calls.some((call) => call.startsWith('clear') || call.startsWith('update') || call.startsWith('add') || call.startsWith('marker-stamp'))).toBe(
      false,
    );
    expect(SHEET_OWNED_BY_OTHER_BUSINESS).not.toContain('biz-other');
    expect(() => decideSheetMarker('biz-other', 'biz-a')).toThrow(SHEET_OWNED_BY_OTHER_BUSINESS);
    expect(decideSheetMarker(null, 'biz-a')).toBe('stamp');
    expect(decideSheetMarker('biz-a', 'biz-a')).toBe('proceed');
    const stamp = businessMarkerStampBody('biz-a');
    expect(JSON.stringify(stamp)).not.toContain('addSheet');
    expect(JSON.stringify(stamp)).not.toContain('delete');
    expect(stamp.requests[0].createDeveloperMetadata.developerMetadata.metadataValue).toBe('biz-a');
    expect(stamp.requests[0].createDeveloperMetadata.developerMetadata.visibility).toBe('PROJECT');
  });

  it('refuses a plan that would clear or create another tab', () => {
    expect(() =>
      assertPlanOnlyTouchesOwnedTabs({
        createTitles: ['Budget 2026'],
        clearRanges: ["'Budget 2026'!A:ZZ"],
        updates: [{ range: "'Budget 2026'!A1", values: [['x']] }],
      }),
    ).toThrow(SheetCopyError);
    const safe = planSheetWrites(['Sheet1'], emptyGrids());
    expect(safe.createTitles).toContain(NOTES_TAB);
    expect(safe.clearRanges.join(' ')).not.toContain('Sheet1');
    expect(safe.updates.map((update) => update.range).join(' ')).not.toContain('Notes');
    expect(() => assertPlanOnlyTouchesOwnedTabs(safe)).not.toThrow();
  });
});

describe('batch writes', () => {
  it('sends RAW values in batches instead of one row at a time', () => {
    const rows = [['h'], ['1'], ['2'], ['3'], ['4']];
    const batches = chunkValueUpdates([{ range: "'Sales'!A1", values: rows }], 2);
    expect(batches.map((batch) => batch.map((piece) => ({ range: piece.range, n: piece.values.length })))).toEqual([
      [{ range: "'Sales'!A1", n: 2 }],
      [{ range: "'Sales'!A3", n: 2 }],
      [{ range: "'Sales'!A5", n: 1 }],
    ]);
    expect(chunkValueUpdates([{ range: "'Sales'!A1", values: rows }], 2000)).toHaveLength(1);
    expect(batchUpdateBody([{ range: "'Sales'!A1", values: rows }]).valueInputOption).toBe('RAW');
    const created = addSheetBody(['Stock', 'Notes']);
    expect(JSON.stringify(created)).not.toContain('delete');
    expect(created.requests).toEqual([
      { addSheet: { properties: { title: 'Stock' } } },
      { addSheet: { properties: { title: 'Notes' } } },
    ]);
    expect(batchClearBody(["'Sales'!A:ZZ"]).ranges).toEqual(["'Sales'!A:ZZ"]);
  });
});

describe('sheet id is unique per business', () => {
  it('keeps an idempotent partial unique index in the migration', () => {
    const sql = readFileSync('supabase/migrations/20261209120000_businesses_google_sheet_id.sql', 'utf8');
    expect(sql).toContain('add column if not exists google_sheet_id');
    expect(sql).toContain('create unique index if not exists businesses_google_sheet_id_uidx');
    expect(sql).toContain('where google_sheet_id is not null');
  });
});
