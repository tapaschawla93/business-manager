import { SheetCopyError } from '@/lib/googleSheet/errors';

/** Hidden spreadsheet marker. One sheet belongs to one business. */
export const SHEET_BUSINESS_METADATA_KEY = 'bizmanager_business_id';

export const SHEET_OWNED_BY_OTHER_BUSINESS =
  'This Google Sheet is already linked to another business. Save a different sheet link in Settings. Nothing was changed.';

/** `stamp` on the first copy. `proceed` when the marker is already this business. */
export function decideSheetMarker(marker: string | null, businessId: string): 'stamp' | 'proceed' {
  const existing = (marker ?? '').trim();
  if (!existing) return 'stamp';
  if (existing === businessId) return 'proceed';
  throw new SheetCopyError(SHEET_OWNED_BY_OTHER_BUSINESS, 'wrong_business');
}

export function businessMarkerSearchBody(): {
  dataFilters: Array<{ developerMetadataLookup: { metadataKey: string } }>;
} {
  return {
    dataFilters: [{ developerMetadataLookup: { metadataKey: SHEET_BUSINESS_METADATA_KEY } }],
  };
}

export function businessMarkerStampBody(businessId: string): {
  requests: Array<{
    createDeveloperMetadata: {
      developerMetadata: {
        metadataKey: string;
        metadataValue: string;
        location: { spreadsheet: true };
        visibility: 'PROJECT';
      };
    };
  }>;
} {
  return {
    requests: [
      {
        createDeveloperMetadata: {
          developerMetadata: {
            metadataKey: SHEET_BUSINESS_METADATA_KEY,
            metadataValue: businessId,
            location: { spreadsheet: true },
            visibility: 'PROJECT',
          },
        },
      },
    ],
  };
}

export function businessIdFromMarkerSearch(body: {
  matchedDeveloperMetadata?: Array<{ developerMetadata?: { metadataKey?: string; metadataValue?: string } }>;
}): string | null {
  const values = (body.matchedDeveloperMetadata ?? [])
    .map((match) => match.developerMetadata)
    .filter((meta) => meta?.metadataKey === SHEET_BUSINESS_METADATA_KEY)
    .map((meta) => (meta?.metadataValue ?? '').trim())
    .filter((value) => value.length > 0);
  const unique = [...new Set(values)];
  if (unique.length === 0) return null;
  if (unique.length === 1) return unique[0];
  return unique.join('|');
}
