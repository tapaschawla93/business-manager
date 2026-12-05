'use client';

import { formatInrDisplay } from '@/lib/formatInr';
import type { CustomerListRow, CustomerOrderHistoryRow } from '@/lib/types/customer';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customer: CustomerListRow | null;
  orders: CustomerOrderHistoryRow[];
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' });
  } catch {
    return iso;
  }
}

export function CustomerDetailDialog({ open, onOpenChange, customer, orders }: Props) {
  if (!customer) return null;
  const totalSaleValue = customer.totalSpent;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{customer.name}</DialogTitle>
          <DialogDescription className="space-y-1 text-left text-sm text-foreground">
            <span className="block">
              <span className="text-muted-foreground">Phone </span>
              {customer.phone?.trim() || '—'}
            </span>
            <span className="block">
              <span className="text-muted-foreground">Address </span>
              {customer.address?.trim() || '—'}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border/70 p-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total sale value</p>
          <p className="text-xl font-semibold tabular-nums text-foreground">{formatInrDisplay(totalSaleValue)}</p>
          <p className="text-xs text-muted-foreground">Sum of non-archived sales with this customer.</p>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-sm text-muted-foreground">
                    No orders yet.
                  </TableCell>
                </TableRow>
              ) : (
                orders.map((o) => (
                  <TableRow key={o.saleId}>
                    <TableCell className="whitespace-nowrap">{formatDate(o.date)}</TableCell>
                    <TableCell className="tabular-nums">{formatInrDisplay(o.amount)}</TableCell>
                    <TableCell className="capitalize">{o.paymentMode}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{o.notes?.trim() || '—'}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
