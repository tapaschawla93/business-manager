import type { SaleTag } from '@/lib/types/saleTag';

export type SaleTagCatalogSnapshot = {
  tags: SaleTag[];
  defaultTagId: string | null;
  version: number;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
};

export type SaleTagCatalogFetchResult = {
  tags: SaleTag[] | null;
  defaultTagId: string | null;
  error: Error | null;
};

export type SaleTagCatalog = {
  getSnapshot: () => SaleTagCatalogSnapshot;
  subscribe: (listener: () => void) => () => void;
  refresh: () => Promise<SaleTagCatalogSnapshot>;
};

const EMPTY_SNAPSHOT: SaleTagCatalogSnapshot = {
  tags: [],
  defaultTagId: null,
  version: 0,
  status: 'idle',
  error: null,
};

/**
 * Shared sale/expense tag list.
 * Create, rename, and delete call `refresh` so every subscriber sees the same rows
 * without waiting for a full page reload.
 */
export function createSaleTagCatalog(
  fetchCatalog: () => Promise<SaleTagCatalogFetchResult>,
): SaleTagCatalog {
  let snapshot: SaleTagCatalogSnapshot = EMPTY_SNAPSHOT;
  const listeners = new Set<() => void>();
  let requestSeq = 0;

  function commit(next: SaleTagCatalogSnapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  return {
    getSnapshot() {
      return snapshot;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async refresh() {
      const seq = ++requestSeq;
      if (snapshot.status === 'idle') {
        commit({ ...snapshot, status: 'loading', error: null });
      }
      let result: SaleTagCatalogFetchResult;
      try {
        result = await fetchCatalog();
      } catch (error) {
        result = {
          tags: null,
          defaultTagId: null,
          error: error instanceof Error ? error : new Error('Could not load tags'),
        };
      }
      if (seq !== requestSeq) return snapshot;
      if (result.error || !result.tags) {
        const message = result.error?.message ?? 'Could not load tags';
        const next: SaleTagCatalogSnapshot = {
          ...snapshot,
          status: snapshot.tags.length > 0 ? 'ready' : 'error',
          error: message,
        };
        commit(next);
        return next;
      }
      const next: SaleTagCatalogSnapshot = {
        tags: result.tags,
        defaultTagId: result.defaultTagId,
        version: snapshot.version + 1,
        status: 'ready',
        error: null,
      };
      commit(next);
      return next;
    },
  };
}
