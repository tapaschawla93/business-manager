'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { resolveEntryTagSelection } from '@/lib/tags/entryTagSelection';
import type { SaleTagCatalogSnapshot } from '@/lib/tags/saleTagCatalog';
import { refreshSaleTagCatalog, saleTagCatalog } from '@/lib/tags/saleTagCatalogClient';

const SERVER_SNAPSHOT: SaleTagCatalogSnapshot = {
  tags: [],
  defaultTagId: null,
  version: 0,
  status: 'idle',
  error: null,
};

function getServerSaleTagCatalog(): SaleTagCatalogSnapshot {
  return SERVER_SNAPSHOT;
}

/** Live tag list. Create, rename, and delete refresh this snapshot for every subscriber. */
export function useSaleTagCatalog(): SaleTagCatalogSnapshot {
  return useSyncExternalStore(saleTagCatalog.subscribe, saleTagCatalog.getSnapshot, getServerSaleTagCatalog);
}

/** One refetch per navigation. Screens subscribe with `useSaleTagCatalog` and do not each fetch. */
export function SaleTagCatalogRefresh() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === '/login' || pathname === '/set-password') return;
    void refreshSaleTagCatalog();
  }, [pathname]);
  return null;
}

/**
 * Selection for the add/edit sale and expense forms.
 * Reloading tags must not put the selection back on General after the user picks or creates one.
 */
export function useEntryTagSelection(input: {
  mode: 'create' | 'edit';
  entryTagId: string | null;
  tags: readonly { id: string; label: string }[];
  defaultTagId: string | null;
  recordKey: string;
}): { tagId: string | null; chooseTag: (id: string) => void } {
  const { mode, entryTagId, tags, defaultTagId, recordKey } = input;
  const [userChoice, setUserChoice] = useState<string | null>(null);
  const [userChoseTag, setUserChoseTag] = useState(false);
  const seenRef = useRef<string | null>(null);
  const recordKeyRef = useRef(recordKey);

  let resettingRecord = false;
  if (recordKeyRef.current !== recordKey) {
    recordKeyRef.current = recordKey;
    seenRef.current = null;
    resettingRecord = true;
    if (userChoice !== null || userChoseTag) {
      setUserChoice(null);
      setUserChoseTag(false);
    }
  }

  if (!resettingRecord && userChoice && tags.some((tag) => tag.id === userChoice)) {
    seenRef.current = userChoice;
  }
  const chosenTagRemoved = Boolean(
    userChoseTag &&
      userChoice &&
      seenRef.current === userChoice &&
      tags.length > 0 &&
      !tags.some((tag) => tag.id === userChoice),
  );
  const tagId = resolveEntryTagSelection({
    mode,
    entryTagId,
    currentSelection: userChoice,
    userChoseTag,
    chosenTagRemoved,
    tags,
    defaultTagId,
  });

  const chooseTag = useCallback((id: string) => {
    seenRef.current = null;
    setUserChoseTag(true);
    setUserChoice(id);
  }, []);

  return { tagId, chooseTag };
}
