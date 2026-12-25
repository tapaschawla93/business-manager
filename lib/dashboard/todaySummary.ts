import { formatInrDisplay, formatInrSigned } from '@/lib/formatInr';

export type TodaySummaryTile = {
  key: 'sales' | 'net';
  label: string;
  value: string;
  tone: 'positive' | 'negative';
};

/**
 * Dashboard Today strip: sales and net only. Expenses stay off this summary.
 * Net is green at zero or above, and red with a leading minus when negative.
 */
export function buildTodaySummaryTiles(sales: number, net: number): TodaySummaryTile[] {
  return [
    {
      key: 'sales',
      label: "Today's Sales",
      value: formatInrDisplay(sales),
      tone: 'positive',
    },
    {
      key: 'net',
      label: 'Net',
      value: formatInrSigned(net),
      tone: net < 0 ? 'negative' : 'positive',
    },
  ];
}
