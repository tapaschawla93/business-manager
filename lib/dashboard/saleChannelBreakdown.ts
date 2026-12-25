export type SaleChannelKey = 'B2C' | 'B2B' | 'other';

export type SaleChannelInput = {
  sale_type: string | null | undefined;
  total_amount: number | string | null | undefined;
};

export type SaleChannelBucket = {
  key: SaleChannelKey;
  label: string;
  amount: number;
  count: number;
  share: number;
};

export type SaleChannelBreakdown = {
  buckets: SaleChannelBucket[];
  totalAmount: number;
  totalCount: number;
  hasOther: boolean;
};

function asAmount(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export function classifySaleChannel(raw: string | null | undefined): SaleChannelKey {
  const value = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (value === 'B2C') return 'B2C';
  if (value === 'B2B') return 'B2B';
  return 'other';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * B2B vs B2C totals for the dashboard. Legacy `B2B2C`, null, and unknown types
 * land in Other / legacy, and that row is omitted when no such sales exist.
 */
export function summarizeSaleChannels(rows: SaleChannelInput[]): SaleChannelBreakdown {
  const totals: Record<SaleChannelKey, { amount: number; count: number }> = {
    B2C: { amount: 0, count: 0 },
    B2B: { amount: 0, count: 0 },
    other: { amount: 0, count: 0 },
  };

  for (const row of rows) {
    const key = classifySaleChannel(row.sale_type);
    totals[key].amount += asAmount(row.total_amount);
    totals[key].count += 1;
  }

  const totalAmount = round2(totals.B2C.amount + totals.B2B.amount + totals.other.amount);
  const totalCount = totals.B2C.count + totals.B2B.count + totals.other.count;
  const hasOther = totals.other.count > 0;

  const keys: SaleChannelKey[] = hasOther ? ['B2C', 'B2B', 'other'] : ['B2C', 'B2B'];
  const labels: Record<SaleChannelKey, string> = {
    B2C: 'B2C',
    B2B: 'B2B',
    other: 'Other / legacy',
  };

  const buckets = keys.map((key) => {
    const amount = round2(totals[key].amount);
    const share = totalAmount > 0 ? amount / totalAmount : 0;
    return {
      key,
      label: labels[key],
      amount,
      count: totals[key].count,
      share,
    };
  });

  return { buckets, totalAmount, totalCount, hasOther };
}
