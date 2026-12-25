'use client';

import { useState } from 'react';
import { ChevronDown, MoreVertical, Plus } from 'lucide-react';
import type { SaleListLineDetail, SaleListRow } from '@/lib/queries/salesList';
import { formatSaleWhen } from '@/lib/sales/formatSaleWhen';
import { formatSaleTypeLabel } from '@/lib/sales/saleType';
import { EntryTagSelect } from '@/components/EntryTagSelect';
import { labelForEntryTag } from '@/lib/tags/entryTagSelection';
import type { SaleTag } from '@/lib/types/saleTag';
import { formatInrDisplay } from '@/lib/formatInr';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function formatDateShort(iso: string): string {
  return formatSaleWhen(iso);
}

function orderLabel(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 6).toUpperCase();
  return `ORD-${compact}`;
}

function lineLabel(name: string, variant: string | null): string {
  if (!variant || variant.trim() === '') return name;
  return `${name} — ${variant}`;
}

function profitToneClass(value: number): string {
  if (!Number.isFinite(value)) return 'text-muted-foreground';
  if (value > 0) return 'text-finance-positive';
  if (value < 0) return 'text-finance-negative';
  return 'text-muted-foreground';
}

function LineBlock({ line }: { line: SaleListLineDetail }) {
  return (
    <div className="space-y-1 rounded-lg border border-border/50 bg-background/80 px-2.5 py-2 text-xs">
      <p className="font-semibold text-foreground">{lineLabel(line.product_name, line.variant)}</p>
      <p className="text-[11px] text-muted-foreground">{line.category}</p>
      <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Qty</dt>
          <dd className="font-medium tabular-nums">{line.quantity}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Sale price</dt>
          <dd className="font-medium tabular-nums">{formatInrDisplay(line.sale_price)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Cost</dt>
          <dd className="font-medium tabular-nums">{formatInrDisplay(line.cost_price_snapshot)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">MRP</dt>
          <dd className="font-medium tabular-nums">{formatInrDisplay(line.mrp_snapshot)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">vs MRP</dt>
          <dd className={cn('font-medium tabular-nums', profitToneClass(-line.vs_mrp))}>
            {formatInrDisplay(line.vs_mrp)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Profit</dt>
          <dd className={cn('font-semibold tabular-nums', profitToneClass(line.profit))}>
            {formatInrDisplay(line.profit)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

type Props = {
  rows: SaleListRow[] | null;
  loading: boolean;
  onNewSale: () => void;
  onEditSale: (row: SaleListRow) => void;
  onArchiveSale: (saleId: string) => void;
  tags?: SaleTag[];
  defaultTagId?: string | null;
  onChangeTag?: (saleId: string, tagId: string) => void;
};

/** Accordion list below `md`; collapsed row shows customer, total, payment only (order # and detail in expanded). */
export function SalesMobileList({
  rows,
  loading,
  onNewSale,
  onEditSale,
  onArchiveSale,
  tags = [],
  defaultTagId,
  onChangeTag,
}: Props) {
  const [openSaleId, setOpenSaleId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-3 py-12 text-center text-sm text-muted-foreground">
        Loading sales…
      </div>
    );
  }

  if (!rows?.length) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-3 py-16 text-center">
        <p className="text-sm font-semibold text-foreground">No sales yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Record your first sale with New Sale.</p>
        <Button
          type="button"
          className="mt-4 h-10 rounded-xl text-sm font-semibold md:h-11 md:text-base"
          onClick={onNewSale}
        >
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          New Sale
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2 px-0">
      {rows.map((r) => {
        const open = openSaleId === r.sale.id;
        const customer = r.sale.customer_name?.trim() || '—';
        const tagLabel = labelForEntryTag(tags, r.sale.sale_tag_id, r.sale.sale_tag_label);

        const salePanelId = `sale-${r.sale.id}-detail`;

        return (
          <div
            key={r.sale.id}
            className="overflow-hidden rounded-lg border border-border/60 bg-card text-xs shadow-sm"
          >
            <div className="flex min-h-11 items-stretch">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-2 text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                aria-expanded={open}
                aria-controls={salePanelId}
                onClick={() => setOpenSaleId(open ? null : r.sale.id)}
              >
                <span className="min-w-0 flex-1 truncate">
                  <span className="block font-medium text-foreground">{customer}</span>
                  {tagLabel ? (
                    <span className="block truncate text-[10px] text-muted-foreground">{tagLabel}</span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">
                  {formatInrDisplay(Number(r.sale.total_amount))}
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0 px-1.5 py-0 text-[10px] font-semibold capitalize',
                    r.sale.payment_mode === 'online'
                      ? 'border-primary/25 bg-primary/5 text-primary'
                      : '',
                  )}
                >
                  {r.sale.payment_mode === 'online' ? 'Online' : 'Cash'}
                </Badge>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out motion-reduce:transition-none',
                    open && 'rotate-180',
                  )}
                  aria-hidden
                />
              </button>
              <div className="flex shrink-0 items-stretch border-l border-border/40">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-auto min-h-11 w-9 shrink-0 rounded-none"
                      aria-label="Row actions"
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem onSelect={() => onEditSale(r)}>Edit</DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                      onSelect={() => onArchiveSale(r.sale.id)}
                    >
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
                open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
              )}
              aria-hidden={!open}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  id={salePanelId}
                  role="region"
                  className="space-y-3 border-t border-border/50 bg-muted/40 px-2.5 pb-4 pt-3"
                >
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-muted-foreground">Order</p>
                    <p className="font-mono text-[10px] font-medium tabular-nums leading-tight text-foreground">
                      {orderLabel(r.sale.id)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-muted-foreground">Date</p>
                    <p className="text-xs font-medium text-foreground">{formatDateShort(r.sale.date)}</p>
                  </div>
                  {onChangeTag ? (
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium text-muted-foreground">Tag</p>
                      <EntryTagSelect
                        tags={tags}
                        defaultTagId={defaultTagId}
                        value={r.sale.sale_tag_id}
                        recordLabel={r.sale.sale_tag_label}
                        ariaLabel={`Tag for ${orderLabel(r.sale.id)}`}
                        onChange={(tagId) => onChangeTag(r.sale.id, tagId)}
                      />
                    </div>
                  ) : null}
                  {(r.sale.customer_phone || r.sale.customer_address || r.sale.sale_type) && (
                    <div className="space-y-1 text-xs text-muted-foreground">
                      {r.sale.customer_phone ? <p>Phone: {r.sale.customer_phone}</p> : null}
                      {r.sale.customer_address ? <p className="line-clamp-3">Address: {r.sale.customer_address}</p> : null}
                      {r.sale.sale_type ? <p>Type: {formatSaleTypeLabel(r.sale.sale_type)}</p> : null}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2 text-xs">
                    <span className="text-muted-foreground">Sale profit</span>
                    <span className={cn('font-bold tabular-nums', profitToneClass(Number(r.sale.total_profit)))}>
                      {formatInrDisplay(Number(r.sale.total_profit))}
                    </span>
                  </div>
                  {r.lines.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No line items.</p>
                  ) : (
                    <div className="space-y-2">
                      {r.lines.map((line) => (
                        <LineBlock key={line.id} line={line} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
