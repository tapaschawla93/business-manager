'use client';

import { MoreVertical } from 'lucide-react';
import type { CustomerListRow } from '@/lib/types/customer';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type Props = {
  rows: CustomerListRow[];
  onOpen: (row: CustomerListRow) => void;
  onEdit: (row: CustomerListRow) => void;
  onDelete: (row: CustomerListRow) => void;
  onCreate: (row: CustomerListRow) => void;
};

export function CustomersMobileList({ rows, onOpen, onEdit, onDelete, onCreate }: Props) {
  return (
    <div className="space-y-2 px-0.5 pb-2 pt-1">
      {rows.map((row) => (
        <div key={row.id} className="rounded-lg border border-border/60 bg-card p-3 text-sm shadow-sm">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="font-semibold text-foreground">{row.name}</p>
              <p className="text-muted-foreground">{row.phone?.trim() || '—'}</p>
              <p className="text-muted-foreground">{row.address?.trim() || '—'}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Row actions">
                  <MoreVertical className="h-4 w-4" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem disabled={!row.customerId} onSelect={() => onEdit(row)}>
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!!row.customerId} onSelect={() => onCreate(row)}>
                  Create Record
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!row.customerId}
                  className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                  onSelect={() => onDelete(row)}
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={() => onOpen(row)}>
            Order history
          </Button>
        </div>
      ))}
    </div>
  );
}
