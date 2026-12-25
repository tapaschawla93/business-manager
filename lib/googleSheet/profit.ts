/**
 * Same money rules as `get_dashboard_kpis` for the whole business (all tags, all dates).
 * Sales total is `sum(sales.total_amount)`.
 * Product cost is `sum(round(quantity * cost_price_snapshot, 2))` — the tag-scope COGS.
 * Expenses total is `sum(expenses.total_amount)` — the all-tags counterparty.
 * Gross profit is sales minus product cost. Net profit is sales minus expenses.
 * Postgres `numeric(12, 2)` rounds half away from zero.
 */
export const GROSS_PROFIT_LABEL = 'Gross profit (sales − product cost)';
export const NET_PROFIT_LABEL = 'Net profit (sales − expenses)';
export const PRODUCT_COST_LABEL = 'Product cost (INR)';
/** Whole-business copy, not the dashboard's selected period or tag. */
export const SUMMARY_SCOPE = 'All time, all tags';

function inrAmount(value: number | string | null | undefined): number | '' {
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : '';
  }
  return '';
}

export function roundInr(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const scaled = Math.round((Math.abs(value) + 1e-9) * 100);
  return (value < 0 ? -scaled : scaled) / 100;
}

export function sumInr(values: Array<number | string | null | undefined>): number {
  let total = 0;
  for (const value of values) {
    const amount = inrAmount(value);
    if (amount !== '') total += amount;
  }
  return roundInr(total);
}

export function productCostInr(
  items: Array<{ quantity: number | string | null; cost_price_snapshot: number | string | null }>,
): number {
  let total = 0;
  for (const item of items) {
    const qty = inrAmount(item.quantity);
    const cost = inrAmount(item.cost_price_snapshot);
    if (qty === '' || cost === '') continue;
    total += roundInr(qty * cost);
  }
  return roundInr(total);
}

export function grossProfitInr(salesTotal: number, productCost: number): number {
  return roundInr(salesTotal - productCost);
}

export function netProfitInr(salesTotal: number, expensesTotal: number): number {
  return roundInr(salesTotal - expensesTotal);
}
