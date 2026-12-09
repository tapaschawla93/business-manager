import { describe, expect, it } from 'vitest';
import { buildEntryTagSelectModel } from '@/lib/tags/entryTagSelection';
import { createSaleTagCatalog, type SaleTagCatalogFetchResult } from '@/lib/tags/saleTagCatalog';
import type { SaleTag } from '@/lib/types/saleTag';

function tag(id: string, label: string, createdAt = '2026-01-01T00:00:00Z'): SaleTag {
  return {
    id,
    business_id: 'biz',
    label,
    is_event: false,
    event_date: null,
    venue: null,
    notes: null,
    deleted_at: null,
    created_at: createdAt,
    updated_at: createdAt,
  };
}

describe('sale tag catalog', () => {
  it('shows a tag created after the first load, selected by its real name', async () => {
    let rows = [tag('g', 'General')];
    const catalog = createSaleTagCatalog(async (): Promise<SaleTagCatalogFetchResult> => ({
      tags: rows,
      defaultTagId: 'g',
      error: null,
    }));
    const seen: string[][] = [];
    catalog.subscribe(() => {
      seen.push(catalog.getSnapshot().tags.map((item) => item.label));
    });

    await catalog.refresh();
    expect(catalog.getSnapshot().tags.map((item) => item.id)).toEqual(['g']);

    rows = [tag('g', 'General'), tag('s', 'Stall', '2026-02-01T00:00:00Z')];
    await catalog.refresh();

    const model = buildEntryTagSelectModel({
      tags: catalog.getSnapshot().tags,
      value: 's',
      recordLabel: 'Stall',
    });
    expect(catalog.getSnapshot().tags.map((item) => item.label)).toEqual(['General', 'Stall']);
    expect(model.options.map((option) => option.label)).toContain('Stall');
    expect(model.selectedLabel).toBe('Stall');
    expect(JSON.stringify(model)).not.toContain('Current tag');
    expect(seen.some((labels) => labels.includes('Stall'))).toBe(true);
  });

  it('renames and deletes in the shared list without a page reload', async () => {
    let rows = [tag('g', 'General'), tag('s', 'Stall')];
    const catalog = createSaleTagCatalog(async () => ({
      tags: rows,
      defaultTagId: 'g',
      error: null,
    }));
    await catalog.refresh();

    rows = [tag('g', 'General'), tag('s', 'Market stall')];
    await catalog.refresh();
    expect(buildEntryTagSelectModel({ tags: catalog.getSnapshot().tags, value: 's' }).selectedLabel).toBe(
      'Market stall',
    );

    rows = [tag('g', 'General')];
    await catalog.refresh();
    expect(catalog.getSnapshot().tags.map((item) => item.id)).toEqual(['g']);
    const afterDelete = buildEntryTagSelectModel({
      tags: catalog.getSnapshot().tags,
      value: 's',
      recordLabel: 'Market stall',
    });
    expect(afterDelete.selectedLabel).toBe('Market stall');
    expect(afterDelete.selectedLabel).not.toBe('Current tag');
  });

  it('ignores an older refresh that finishes after a newer one', async () => {
    let releaseFirst: (result: SaleTagCatalogFetchResult) => void = () => {};
    const first = new Promise<SaleTagCatalogFetchResult>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    const catalog = createSaleTagCatalog(() => {
      calls += 1;
      if (calls === 1) return first;
      return Promise.resolve({ tags: [tag('s', 'Stall')], defaultTagId: null, error: null });
    });

    const older = catalog.refresh();
    const newer = catalog.refresh();
    await newer;
    releaseFirst({ tags: [tag('g', 'General')], defaultTagId: 'g', error: null });
    await older;

    expect(catalog.getSnapshot().tags.map((item) => item.id)).toEqual(['s']);
  });
});
