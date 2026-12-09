'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { isGeneralTagLabel } from '@/lib/events/sortEvents';
import { archiveSaleTag, isProtectedSaleTag, renameSaleTag } from '@/lib/queries/saleTags';
import { refreshSaleTagCatalog } from '@/lib/tags/saleTagCatalogClient';
import type { SaleTag } from '@/lib/types/saleTag';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { useSaleTagCatalog } from '@/components/saleTags/useSaleTagCatalog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';

const DELETE_TAG_TITLE = 'Delete this tag?';
const DELETE_TAG_BODY =
  'Sales and expenses that use this tag move to General. Those entries stay; only the tag is removed.';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Reload records after a rename or delete so rows show the tag they now use. */
  onChanged?: () => void;
};

export function ManageSaleTagsDialog({ open, onOpenChange, onChanged }: Props) {
  const catalog = useSaleTagCatalog();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState<SaleTag | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setDraft('');
      setPendingDelete(null);
    }
  }, [open]);

  async function saveRename(tag: SaleTag) {
    const next = draft.trim();
    if (!next || busy) return;
    if (isProtectedSaleTag(tag, catalog.defaultTagId)) {
      toast.error(
        isGeneralTagLabel(tag.label) ? 'The General tag cannot be renamed.' : 'The default tag cannot be renamed.',
      );
      return;
    }
    setBusy(true);
    const { error } = await renameSaleTag(getSupabaseClient(), tag.id, next);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Tag renamed');
    setEditingId(null);
    await refreshSaleTagCatalog();
    onChanged?.();
  }

  async function confirmDelete() {
    const tag = pendingDelete;
    if (!tag || busy) return;
    if (isProtectedSaleTag(tag, catalog.defaultTagId)) {
      toast.error('General and the default tag cannot be deleted.');
      setPendingDelete(null);
      return;
    }
    setBusy(true);
    const { error } = await archiveSaleTag(getSupabaseClient(), tag.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Tag deleted. Its sales and expenses are on General.');
    setPendingDelete(null);
    await refreshSaleTagCatalog();
    onChanged?.();
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[min(92vh,40rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Manage tags</DialogTitle>
            <DialogDescription>
              Rename a tag, or delete one. Deleting moves its sales and expenses to General. General and the default
              tag cannot be renamed or deleted.
            </DialogDescription>
          </DialogHeader>
          {catalog.status === 'loading' && catalog.tags.length === 0 ? (
            <p className="text-sm text-muted-foreground">Loading tags…</p>
          ) : (
            <ul className="space-y-2">
              {catalog.tags.map((tag) => (
                <ManageTagRow
                  key={tag.id}
                  tag={tag}
                  protectedTag={isProtectedSaleTag(tag, catalog.defaultTagId)}
                  isDefault={catalog.defaultTagId === tag.id}
                  editing={editingId === tag.id}
                  draft={draft}
                  busy={busy}
                  onDraft={setDraft}
                  onStartEdit={() => {
                    setEditingId(tag.id);
                    setDraft(tag.label);
                  }}
                  onCancel={() => setEditingId(null)}
                  onSave={() => void saveRename(tag)}
                  onDelete={() => setPendingDelete(tag)}
                />
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            Set the default tag and event details in{' '}
            <Link href="/settings" className="font-medium text-primary underline" onClick={() => onOpenChange(false)}>
              Settings
            </Link>
            .
          </p>
        </DialogContent>
      </Dialog>

      <AlertDialog open={pendingDelete !== null} onOpenChange={(next) => !next && !busy && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{DELETE_TAG_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? `“${pendingDelete.label}”. ` : null}
              {DELETE_TAG_BODY}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {busy ? 'Deleting…' : 'Delete tag'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ManageTagRow({
  tag,
  protectedTag,
  isDefault,
  editing,
  draft,
  busy,
  onDraft,
  onStartEdit,
  onCancel,
  onSave,
  onDelete,
}: {
  tag: SaleTag;
  protectedTag: boolean;
  isDefault: boolean;
  editing: boolean;
  draft: string;
  busy: boolean;
  onDraft: (value: string) => void;
  onStartEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const reason = isGeneralTagLabel(tag.label)
    ? 'Cannot be renamed or deleted.'
    : isDefault
      ? 'The default tag cannot be renamed or deleted.'
      : null;

  return (
    <li className="rounded-xl border border-border/70 bg-muted/10 p-3">
      {editing ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            aria-label={`New name for ${tag.label}`}
            disabled={busy}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onSave();
              }
            }}
          />
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy || !draft.trim()} onClick={onSave}>
              Save
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{tag.label}</p>
            {reason ? <p className="text-xs text-muted-foreground">{reason}</p> : null}
          </div>
          {protectedTag ? null : (
            <div className="flex shrink-0 gap-2">
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onStartEdit}>
                Rename
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={busy}
                onClick={onDelete}
              >
                Delete
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
