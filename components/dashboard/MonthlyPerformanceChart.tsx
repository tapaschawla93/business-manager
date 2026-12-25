'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import {
  MONTHLY_CHART_COLORS,
  buildMonthlyChartPoints,
  monthlyChartTooltipRows,
  monthlyChartTopSegment,
  type MonthlyChartPoint,
} from '@/lib/dashboard/monthlyChart';
import type { MonthlyPerformanceRow } from '@/lib/queries/dashboard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Props = {
  rows: MonthlyPerformanceRow[];
  /** Legend / tooltip label for the expense segment (`dataKey` stays `expensesSegment`). */
  counterpartyBarName?: string;
};

type ChartPointerState = {
  activeTooltipIndex?: number | string | null;
};

function readActiveIndex(state: ChartPointerState | null | undefined, rowCount: number): number | null {
  const raw = state?.activeTooltipIndex;
  const index = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= rowCount) {
    return null;
  }
  return index;
}

function StackedSegmentShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  payload?: MonthlyChartPoint;
  dataKey?: string;
}) {
  const { x = 0, y = 0, width = 0, height = 0, fill, payload, dataKey } = props;
  if (!payload || height <= 0 || width <= 0) return null;
  const topKey = monthlyChartTopSegment(payload);
  const isTop = dataKey === topKey || (dataKey === 'expensesSegment' && topKey === 'expenses');
  const radius = isTop ? 6 : 0;
  const r = Math.min(radius, width / 2, height);
  if (r <= 0) {
    return <rect x={x} y={y} width={width} height={height} fill={fill} />;
  }
  const path = [
    `M${x},${y + height}`,
    `L${x},${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `L${x + width - r},${y}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `L${x + width},${y + height}`,
    'Z',
  ].join(' ');
  return <path d={path} fill={fill} />;
}

export function MonthlyPerformanceChart({
  rows,
  counterpartyBarName = 'Expenses',
}: Props) {
  const chartRows = useMemo(() => buildMonthlyChartPoints(rows), [rows]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  const activeIndex = hoverIndex ?? pinnedIndex;
  const activePoint = activeIndex !== null ? chartRows[activeIndex] : null;

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const root = containerRef.current;
      if (!root) return;
      if (event.target instanceof Node && root.contains(event.target)) return;
      setPinnedIndex(null);
      setHoverIndex(null);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  function selectIndex(index: number | null, pin: boolean) {
    if (index === null) return;
    if (pin) setPinnedIndex(index);
    else setHoverIndex(index);
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base md:text-lg">Monthly performance</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {chartRows.length > 0 ? (
          <div ref={containerRef} className="relative">
            {activePoint ? (
              <div
                role="status"
                className="mb-3 min-h-[7.25rem] rounded-xl border border-border/80 bg-muted/30 px-3 py-2.5"
              >
                <p className="text-sm font-semibold text-foreground">{activePoint.label}</p>
                <ul className="mt-1.5 space-y-1">
                  {monthlyChartTooltipRows(activePoint, counterpartyBarName).map((row) => (
                    <li key={row.label} className="flex items-baseline justify-between gap-4 text-sm md:text-base">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span
                        className={cn(
                          'font-semibold tabular-nums',
                          row.tone === 'negative'
                            ? 'text-finance-negative'
                            : row.tone === 'positive'
                              ? 'text-finance-positive'
                              : 'text-foreground',
                        )}
                      >
                        {row.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="mb-3 flex min-h-[7.25rem] items-center rounded-xl border border-dashed border-border/70 px-3 py-2.5">
                <p className="text-sm text-muted-foreground">Hover or tap a month to see sales, expenses, and profit.</p>
              </div>
            )}

            <div className="h-[240px] w-full overflow-visible md:h-[300px] [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartRows}
                  accessibilityLayer={false}
                  margin={{ top: 12, right: 8, left: 4, bottom: 0 }}
                  onMouseMove={(state) => {
                    const index = readActiveIndex(state, chartRows.length);
                    if (index !== null) setHoverIndex(index);
                  }}
                  onMouseLeave={() => setHoverIndex(null)}
                  onClick={(state) => {
                    const index = readActiveIndex(state, chartRows.length);
                    selectIndex(index, true);
                    if (document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement) {
                      (document.activeElement as HTMLElement | SVGElement).blur();
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis
                    domain={[0, 'auto']}
                    width={68}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                  />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    stackId="month"
                    fill={MONTHLY_CHART_COLORS.sales}
                    shape={(props) => <StackedSegmentShape {...props} dataKey="sales" />}
                    cursor="pointer"
                  />
                  <Bar
                    dataKey="expensesSegment"
                    name={counterpartyBarName}
                    stackId="month"
                    fill={MONTHLY_CHART_COLORS.expenses}
                    shape={(props) => <StackedSegmentShape {...props} dataKey="expensesSegment" />}
                    cursor="pointer"
                  />
                  <Bar
                    dataKey="profitSegment"
                    name="Profit"
                    stackId="month"
                    fill={MONTHLY_CHART_COLORS.profit}
                    shape={(props) => <StackedSegmentShape {...props} dataKey="profitSegment" />}
                    cursor="pointer"
                  />
                  <Bar
                    dataKey="lossSegment"
                    name="Loss"
                    stackId="month"
                    fill={MONTHLY_CHART_COLORS.loss}
                    shape={(props) => <StackedSegmentShape {...props} dataKey="lossSegment" />}
                    cursor="pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Chart legend">
              <LegendSwatch color={MONTHLY_CHART_COLORS.sales} label="Sales" />
              <LegendSwatch color={MONTHLY_CHART_COLORS.expenses} label={counterpartyBarName} />
              <li className="flex items-center gap-2 text-sm text-foreground">
                <span className="flex items-center gap-0.5" aria-hidden>
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: MONTHLY_CHART_COLORS.profit }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: MONTHLY_CHART_COLORS.loss }}
                  />
                </span>
                Profit / Loss
              </li>
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No monthly figures for this period.</p>
        )}
      </CardContent>
    </Card>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm text-foreground">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </li>
  );
}
