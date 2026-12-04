export type MoneyRow = { amount: number };

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Event P&L from normal sales (revenue) and tagged expenses (cost). Net is revenue minus cost. */
export function eventProfitAndLoss(sales: MoneyRow[], costs: MoneyRow[]): {
  revenue: number;
  cost: number;
  net: number;
} {
  const revenue = round2(sales.reduce((s, r) => s + (Number.isFinite(r.amount) ? r.amount : 0), 0));
  const cost = round2(costs.reduce((s, r) => s + (Number.isFinite(r.amount) ? r.amount : 0), 0));
  return { revenue, cost, net: round2(revenue - cost) };
}
