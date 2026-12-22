'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/withTimeout';
import { useBusinessSession } from '@/lib/auth/useBusinessSession';
import { SessionRedirectNotice } from '@/components/SessionRedirectNotice';
import {
  defaultDashboardYtdRange,
  getDashboardKPIs,
  getMonthlyPerformance,
  getSaleChannelRows,
  getTopProducts,
  todayDashboardRange,
  type DashboardDateRange,
  type DashboardKPIs,
  type DashboardTagFilter,
  type MonthlyPerformanceRow,
  type TopProductsPayload,
} from '@/lib/queries/dashboard';
import { summarizeSaleChannels, type SaleChannelBreakdown } from '@/lib/dashboard/saleChannelBreakdown';
import { sortTagsForMenus } from '@/lib/events/sortEvents';
import { fetchDefaultSaleTagId, fetchSaleTags } from '@/lib/queries/saleTags';
import type { SaleTag } from '@/lib/types/saleTag';
import { formatInrDisplay, formatInrSigned } from '@/lib/formatInr';
import { KPICard } from '@/components/dashboard/KPICard';
import { TopProductsTable } from '@/components/dashboard/TopProductsTable';
import { SalesByCategoryTable } from '@/components/dashboard/SalesByCategoryTable';
import { MonthlyPerformanceChart } from '@/components/dashboard/MonthlyPerformanceChart';
import { SalesChannelBreakdownCard } from '@/components/dashboard/SalesChannelBreakdown';
import { DashboardDateRangeControl } from '@/components/dashboard/DashboardDateRangeControl';
import { DashboardRecordActions } from '@/components/dashboard/DashboardRecordActions';
import { TodayTotals } from '@/components/dashboard/TodayTotals';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { BarChart3, CircleDollarSign, TrendingUp, Wallet, Warehouse } from 'lucide-react';
import { toast } from 'sonner';

function DashboardSkeleton({ phase }: { phase: 'session' | 'data' }) {
  return (
    <div className="space-y-5 md:space-y-8">
      <p className="text-xs text-muted-foreground md:text-sm">
        {phase === 'session' ? 'Checking your session…' : 'Loading dashboard…'}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Skeleton className="h-[4.5rem] rounded-2xl md:h-20" />
        <Skeleton className="h-[4.5rem] rounded-2xl md:h-20" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    </div>
  );
}

export default function HomePage() {
  const session = useBusinessSession({ onMissingBusiness: 'error' });
  const sessionReady = session.kind === 'ready';

  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [appliedRange, setAppliedRange] = useState<DashboardDateRange | null>(null);

  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [todayKpis, setTodayKpis] = useState<DashboardKPIs | null>(null);
  const [topProducts, setTopProducts] = useState<TopProductsPayload | null>(null);
  const [monthlyPerformance, setMonthlyPerformance] = useState<MonthlyPerformanceRow[] | null>(null);
  const [channelBreakdown, setChannelBreakdown] = useState<SaleChannelBreakdown | null>(null);
  const [dashboardSaleTagId, setDashboardSaleTagId] = useState<DashboardTagFilter>(null);
  const [dashboardTags, setDashboardTags] = useState<SaleTag[]>([]);
  const [defaultSaleTagId, setDefaultSaleTagId] = useState<string | null>(null);

  const loadDashboardGenRef = useRef(0);

  useEffect(() => {
    if (!sessionReady) return;
    setAppliedRange(defaultDashboardYtdRange());
  }, [sessionReady]);

  useEffect(() => {
    if (!sessionReady) return;
    let cancelled = false;
    void (async () => {
      const supabase = getSupabaseClient();
      const [{ data, error: tErr }, defRes] = await Promise.all([
        fetchSaleTags(supabase),
        fetchDefaultSaleTagId(supabase),
      ]);
      if (cancelled) return;
      if (tErr) {
        toast.error(tErr.message);
        setDashboardTags([]);
        return;
      }
      if (defRes.error) toast.error(defRes.error.message);
      setDefaultSaleTagId(defRes.data);
      setDashboardTags(data ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionReady]);

  const loadDashboard = useCallback(async (range: DashboardDateRange, saleTagId: DashboardTagFilter) => {
    const gen = ++loadDashboardGenRef.current;
    const supabase = getSupabaseClient();
    setLoadingDashboard(true);
    setError(null);

    try {
      const todayRange = todayDashboardRange();
      const [kpiRes, todayRes, topRes, monthlyRes, channelRes] = await withTimeout(
        Promise.all([
          getDashboardKPIs(supabase, range, saleTagId),
          getDashboardKPIs(supabase, todayRange, saleTagId),
          getTopProducts(supabase, range, saleTagId),
          getMonthlyPerformance(supabase, range, saleTagId),
          getSaleChannelRows(supabase, range, saleTagId),
        ]),
        25_000,
        'Dashboard request timed out. Apply latest Supabase migrations (including dashboard + sale_tags), then refresh.',
      );
      if (gen !== loadDashboardGenRef.current) return;
      if (kpiRes.error) throw kpiRes.error;
      if (todayRes.error) throw todayRes.error;
      if (topRes.error) throw topRes.error;
      if (monthlyRes.error) throw monthlyRes.error;
      if (channelRes.error) throw channelRes.error;

      setKpis(kpiRes.data);
      setTodayKpis(todayRes.data);
      setTopProducts(topRes.data);
      setMonthlyPerformance(monthlyRes.data ?? []);
      setChannelBreakdown(summarizeSaleChannels(channelRes.data ?? []));
    } catch (e: unknown) {
      if (gen !== loadDashboardGenRef.current) return;
      const msg = e instanceof Error ? e.message : 'Failed to load dashboard';
      setError(msg);
      toast.error(msg);
      setKpis(null);
      setTodayKpis(null);
      setTopProducts(null);
      setMonthlyPerformance(null);
      setChannelBreakdown(null);
    } finally {
      if (gen === loadDashboardGenRef.current) {
        setLoadingDashboard(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!sessionReady || !appliedRange) return;
    void loadDashboard(appliedRange, dashboardSaleTagId);
  }, [sessionReady, appliedRange, dashboardSaleTagId, loadDashboard]);

  const scopeTags = useMemo(
    () => sortTagsForMenus(dashboardTags ?? [], defaultSaleTagId),
    [dashboardTags, defaultSaleTagId],
  );

  if (session.kind === 'loading') {
    return <DashboardSkeleton phase="session" />;
  }

  if (session.kind === 'redirect_login') {
    return <SessionRedirectNotice to="login" />;
  }

  if (session.kind === 'redirect_home') {
    return <SessionRedirectNotice to="home" />;
  }

  if (session.kind === 'error') {
    return (
      <div className="space-y-4 rounded-card border border-destructive/40 bg-card p-6 shadow-sm">
        <p className="text-sm font-semibold text-destructive">Something went wrong</p>
        <p className="text-sm text-muted-foreground">{session.message}</p>
        <Button type="button" variant="outline" className="rounded-xl" asChild>
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  if (loadingDashboard && !kpis) {
    return <DashboardSkeleton phase="data" />;
  }

  const dashboardTagScoped = dashboardSaleTagId !== null;
  const dashboardEventScoped = dashboardTags.some((t) => t.id === dashboardSaleTagId && t.is_event);

  return (
    <div className="space-y-5 md:space-y-8">
      <DashboardRecordActions />

      {todayKpis ? (
        <TodayTotals
          sales={todayKpis.total_revenue}
          expenses={todayKpis.total_expenses}
          net={todayKpis.gross_profit}
        />
      ) : null}

      <DashboardDateRangeControl
        className="w-full"
        appliedRange={appliedRange}
        onApply={setAppliedRange}
        onYtd={() => setAppliedRange(defaultDashboardYtdRange())}
        disabled={loadingDashboard}
        endSlot={
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label
              htmlFor="dashboard-sale-tag"
              className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
            >
              Scope
            </Label>
            <select
              id="dashboard-sale-tag"
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-11 md:text-base"
              value={dashboardSaleTagId ?? ''}
              onChange={(e) => setDashboardSaleTagId(e.target.value === '' ? null : e.target.value)}
              disabled={loadingDashboard}
            >
              <option value="">All tags</option>
              {scopeTags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                  {t.id === defaultSaleTagId ? ' (default)' : ''}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <span aria-live="polite" className="sr-only">
        {loadingDashboard && kpis ? 'Refreshing dashboard figures.' : ''}
      </span>

      {kpis ? (
        <div
          className="flex flex-col gap-5 md:gap-8"
          aria-busy={loadingDashboard}
          aria-label="Dashboard metrics"
        >
          <section className="grid gap-3 md:gap-4 lg:grid-cols-5">
            <div className="lg:col-span-3">
              {monthlyPerformance ? (
                <MonthlyPerformanceChart
                  rows={monthlyPerformance}
                  counterpartyBarName={
                    dashboardEventScoped ? 'Event costs' : dashboardTagScoped ? 'Product cost' : 'Expenses'
                  }
                />
              ) : null}
            </div>
            <div className="lg:col-span-2">
              {channelBreakdown ? <SalesChannelBreakdownCard breakdown={channelBreakdown} /> : null}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 md:gap-4 md:grid-cols-3">
            <KPICard
              icon={<CircleDollarSign className="h-5 w-5" aria-hidden />}
              label="Total Revenue"
              value={formatInrDisplay(kpis.total_revenue)}
              valueClassName="text-finance-positive"
              iconClassName="bg-primary/12 text-primary"
            />
            <KPICard
              icon={<CircleDollarSign className="h-5 w-5" aria-hidden />}
              label={dashboardEventScoped ? 'Event costs' : dashboardTagScoped ? 'Product cost' : 'Total Expenses'}
              value={formatInrDisplay(kpis.total_expenses)}
              valueClassName="text-finance-negative"
              iconClassName="bg-muted text-muted-foreground"
            />
            <KPICard
              icon={<TrendingUp className="h-5 w-5" aria-hidden />}
              label="Profit / Loss"
              value={formatInrSigned(kpis.gross_profit)}
              valueClassName={
                kpis.gross_profit >= 0 ? 'text-finance-positive' : 'text-finance-negative'
              }
              iconClassName="bg-primary/12 text-primary"
            />
            <KPICard
              icon={<Wallet className="h-5 w-5 shrink-0" aria-hidden />}
              label="Cash in Hand"
              value={formatInrDisplay(kpis.cash_in_hand_total)}
              iconClassName="bg-muted text-muted-foreground"
            />
            <KPICard
              icon={<Warehouse className="h-5 w-5 shrink-0" aria-hidden />}
              label="Inventory Value"
              value={formatInrDisplay(kpis.inventory_value)}
              iconClassName="bg-muted text-muted-foreground"
            />
            <KPICard
              icon={<BarChart3 className="h-5 w-5" aria-hidden />}
              label="Avg Order Value"
              value={formatInrDisplay(kpis.average_sale_value)}
              iconClassName="bg-muted text-muted-foreground"
            />
          </section>

          <section className="grid gap-3 md:gap-4">
            {topProducts ? <SalesByCategoryTable rows={topProducts.sales_by_category} /> : null}
          </section>

          {topProducts ? (
            <section>
              <TopProductsTable
                topByRevenue={topProducts.top_by_revenue}
                topByMargin={topProducts.top_by_margin}
                topByVolume={topProducts.top_by_volume}
              />
            </section>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No dashboard data yet.</p>
      )}
    </div>
  );
}
