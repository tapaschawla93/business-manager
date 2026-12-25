'use client';

import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { formatInrDisplay } from '@/lib/formatInr';
import type { Expense } from '@/lib/types/expense';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ExpenseMobileList } from '@/app/expenses/components/ExpenseMobileList';
import { EntryTagSelect } from '@/components/EntryTagSelect';
import type { SaleTag } from '@/lib/types/saleTag';

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function ExpenseList({
  expenses,
  loading,
  onEdit,
  onArchive,
  onRefresh,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  tags = [],
  defaultTagId,
  onChangeTag,
}: {
  expenses: Expense[];
  loading: boolean;
  onEdit: (row: Expense) => void;
  onArchive: (row: Expense) => void;
  onRefresh: () => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string, checked: boolean) => void;
  onToggleSelectAll: (checked: boolean) => void;
  tags?: SaleTag[];
  defaultTagId?: string | null;
  onChangeTag?: (expenseId: string, tagId: string) => void;
}) {
  const allSelected = expenses.length > 0 && selectedIds.size === expenses.length;
  return (
    <Card className="overflow-hidden border-border/80 shadow-md">
      <CardContent className="p-0">
        <div className="flex items-center justify-end border-b border-border/60 px-4 py-2">
          <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg font-medium" onClick={onRefresh}>
            <RefreshCw className="mr-1 h-4 w-4" />
            Refresh
          </Button>
        </div>
        {loading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Loading expenses…</p>
        ) : expenses.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 p-8 text-center">
            <p className="text-sm font-semibold text-foreground">No expenses yet</p>
            <p className="text-sm text-muted-foreground">Add purchases with New expense or the + button.</p>
          </div>
        ) : (
          <>
            <div className="px-0.5 md:hidden">
              <ExpenseMobileList
                expenses={expenses}
                onArchive={onArchive}
                tags={tags}
                defaultTagId={defaultTagId}
                onChangeTag={onChangeTag}
              />
            </div>
            <div className="hidden md:block">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/60 bg-muted/50 hover:bg-muted/50">
                      <TableHead className="w-[44px] py-4 text-center">
                        <input
                          type="checkbox"
                          aria-label="Select all expenses"
                          checked={allSelected}
                          onChange={(e) => onToggleSelectAll(e.target.checked)}
                        />
                      </TableHead>
                      <TableHead className="ui-table-head py-4">Date</TableHead>
                      <TableHead className="ui-table-head py-4">Vendor</TableHead>
                      <TableHead className="ui-table-head py-4">Item</TableHead>
                      <TableHead className="ui-table-head py-4">Tag</TableHead>
                      <TableHead className="ui-table-head py-4">Category</TableHead>
                      <TableHead className="ui-table-head py-4 text-right">Units</TableHead>
                      <TableHead className="ui-table-head py-4 text-right">Amount</TableHead>
                      <TableHead className="ui-table-head py-4">Payment</TableHead>
                      <TableHead className="ui-table-head py-4">Stock</TableHead>
                      <TableHead className="ui-table-head py-4 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expenses.map((row) => (
                      <TableRow key={row.id} className="border-border/50">
                        <TableCell className="text-center">
                          <input
                            type="checkbox"
                            aria-label="Select expense"
                            checked={selectedIds.has(row.id)}
                            onChange={(e) => onToggleSelect(row.id, e.target.checked)}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {formatDateShort(row.date)}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">{row.vendor_name}</TableCell>
                        <TableCell className="max-w-[140px] truncate text-sm">{row.item_description}</TableCell>
                        <TableCell className="min-w-[9rem] max-w-[14rem]">
                          {onChangeTag ? (
                            <EntryTagSelect
                              tags={tags}
                              defaultTagId={defaultTagId}
                              value={row.expense_tag_id}
                              ariaLabel={`Tag for ${row.item_description}`}
                              onChange={(tagId) => onChangeTag(row.id, tagId)}
                            />
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="max-w-[120px] truncate text-sm text-muted-foreground">
                          {row.category?.trim() ? row.category : '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{row.quantity}</TableCell>
                        <TableCell className="text-right text-sm font-bold tabular-nums">
                          {formatInrDisplay(Number(row.total_amount))}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              row.payment_mode === 'online'
                                ? 'border-primary/25 bg-primary/5 font-semibold text-primary'
                                : 'font-semibold'
                            }
                          >
                            {row.payment_mode}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {row.update_inventory === true ? (
                            <Badge variant="secondary" className="font-semibold">
                              Stock
                            </Badge>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              aria-label="Edit"
                              onClick={() => onEdit(row)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-muted-foreground hover:text-destructive"
                              aria-label="Archive"
                              onClick={() => onArchive(row)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
