'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { PageLoadingSkeleton } from '@/components/layout/PageLoadingSkeleton';
import { SessionRedirectNotice } from '@/components/SessionRedirectNotice';
import { useBusinessSession } from '@/lib/auth/useBusinessSession';
import { compareEventsNewestFirst } from '@/lib/events/sortEvents';
import { eventProfitAndLoss } from '@/lib/events/totals';
import { formatInrDisplay } from '@/lib/formatInr';
import { archiveSaleTag, findOrCreateEventTag, fetchSaleTags, updateEventDetails } from '@/lib/queries/saleTags';
import { refreshSaleTagCatalog } from '@/lib/tags/saleTagCatalogClient';
import { getSupabaseClient } from '@/lib/supabaseClient';
import type { SaleTag } from '@/lib/types/saleTag';

type Totals = { revenue: number; cost: number; net: number };
type EventDraft = { name: string; eventDate: string; venue: string; notes: string };

function draftFrom(event: SaleTag): EventDraft {
  return {
    name: event.label,
    eventDate: event.event_date ?? '',
    venue: event.venue ?? '',
    notes: event.notes ?? '',
  };
}

export default function EventsPage() {
  const session = useBusinessSession({ onMissingBusiness: 'redirect-home' });
  const [events, setEvents] = useState<SaleTag[]>([]);
  const [totals, setTotals] = useState<Record<string, Totals>>({});
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [venue, setVenue] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EventDraft>({ name: '', eventDate: '', venue: '', notes: '' });
  const [deleteTarget, setDeleteTarget] = useState<SaleTag | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    setLoading(true);
    const { data: tags, error } = await fetchSaleTags(supabase);
    if (error) {
      setLoading(false);
      toast.error(error.message);
      return;
    }
    const list = (tags ?? []).filter((t) => t.is_event);
    list.sort(compareEventsNewestFirst);
    setEvents(list);
    const ids = list.map((t) => t.id);
    if (ids.length === 0) {
      setTotals({});
      setLoading(false);
      return;
    }
    const [salesRes, expRes] = await Promise.all([
      supabase.from('sales').select('sale_tag_id, total_amount').in('sale_tag_id', ids).is('deleted_at', null),
      supabase.from('expenses').select('expense_tag_id, total_amount').in('expense_tag_id', ids).is('deleted_at', null),
    ]);
    setLoading(false);
    if (salesRes.error || expRes.error) {
      toast.error(salesRes.error?.message ?? expRes.error?.message ?? 'Could not load event totals');
      return;
    }
    const next: Record<string, Totals> = {};
    for (const id of ids) {
      const sales = ((salesRes.data ?? []) as Array<{ sale_tag_id: string; total_amount: number }>)
        .filter((r) => r.sale_tag_id === id)
        .map((r) => ({ amount: Number(r.total_amount) }));
      const costs = ((expRes.data ?? []) as Array<{ expense_tag_id: string; total_amount: number }>)
        .filter((r) => r.expense_tag_id === id)
        .map((r) => ({ amount: Number(r.total_amount) }));
      next[id] = eventProfitAndLoss(sales, costs);
    }
    setTotals(next);
  }, []);

  useEffect(() => {
    if (session.kind !== 'ready') return;
    void load();
  }, [session.kind, load]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (session.kind !== 'ready') return;
    setSaving(true);
    const supabase = getSupabaseClient();
    const { data, error, reused } = await findOrCreateEventTag(supabase, session.businessId, {
      name,
      eventDate,
      venue,
      notes,
    });
    setSaving(false);
    if (error || !data) {
      toast.error(error?.message ?? 'Could not save event');
      return;
    }
    toast.success(reused ? `Using existing tag “${data.label}”` : `Event “${data.label}” created`);
    setName('');
    setEventDate('');
    setVenue('');
    setNotes('');
    void refreshSaleTagCatalog();
    await load();
  }

  async function onSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await updateEventDetails(supabase, editingId, draft);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Event updated');
    setEditingId(null);
    void refreshSaleTagCatalog();
    await load();
  }

  async function confirmDeleteEvent() {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await archiveSaleTag(supabase, target.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`“${target.label}” deleted. Its sales and expenses are on General.`);
    if (editingId === target.id) setEditingId(null);
    void refreshSaleTagCatalog();
    await load();
  }

  if (session.kind === 'loading' || (session.kind === 'ready' && loading && events.length === 0)) {
    return <PageLoadingSkeleton />;
  }
  if (session.kind === 'redirect_login') return <SessionRedirectNotice to="login" />;
  if (session.kind === 'redirect_home') return <SessionRedirectNotice to="home" />;
  if (session.kind === 'error') return <p className="text-sm text-destructive">{session.message}</p>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Events"
        description="Each event is a tag. Its name is stored on every sale and purchase you add here, and it shows up in Dashboard Scope under that same name."
      />

      <Card>
        <CardContent className="p-4 md:p-5">
          <form onSubmit={(e) => void onCreate(e)} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="event-name">Event name</Label>
              <Input
                id="event-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Wedding Fair"
                required
              />
              <p className="text-xs text-muted-foreground">
                If a tag with this name already exists, it is reused and marked as an event. The business default tag
                stays General unless you changed it in Settings.
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="event-date">Date</Label>
              <Input id="event-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="event-venue">Venue</Label>
              <Input id="event-venue" value={venue} onChange={(e) => setVenue(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="event-notes">Notes</Label>
              <Input id="event-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <Button type="submit" disabled={saving || !name.trim()} className="sm:col-span-2">
              {saving ? 'Saving…' : 'Add event'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">No events yet.</p>
      ) : (
        <ul className="grid gap-3">
          {events.map((event) => {
            const t = totals[event.id] ?? { revenue: 0, cost: 0, net: 0 };
            const editing = editingId === event.id;
            return (
              <li key={event.id} className="rounded-xl border border-border/70 bg-card p-4 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <Link href={`/events/${event.id}`} className="font-semibold text-foreground hover:underline">
                      {event.label}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {event.event_date ?? 'No date'}
                      {event.venue ? ` · ${event.venue}` : ''}
                    </p>
                  </div>
                  <dl className="grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="text-[11px] text-muted-foreground">Revenue</dt>
                      <dd className="tabular-nums">{formatInrDisplay(t.revenue)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-muted-foreground">Cost</dt>
                      <dd className="tabular-nums">{formatInrDisplay(t.cost)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-muted-foreground">Net</dt>
                      <dd className="tabular-nums font-semibold">{formatInrDisplay(t.net)}</dd>
                    </div>
                  </dl>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/events/${event.id}`}>Open</Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => {
                      setEditingId(event.id);
                      setDraft(draftFrom(event));
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    disabled={saving}
                    onClick={() => setDeleteTarget(event)}
                  >
                    Delete
                  </Button>
                </div>
                {editing ? (
                  <form onSubmit={(e) => void onSaveEdit(e)} className="mt-3 grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor={`edit-name-${event.id}`}>Name</Label>
                      <Input
                        id={`edit-name-${event.id}`}
                        value={draft.name}
                        onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`edit-date-${event.id}`}>Date</Label>
                      <Input
                        id={`edit-date-${event.id}`}
                        type="date"
                        value={draft.eventDate}
                        onChange={(e) => setDraft((d) => ({ ...d, eventDate: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`edit-venue-${event.id}`}>Venue</Label>
                      <Input
                        id={`edit-venue-${event.id}`}
                        value={draft.venue}
                        onChange={(e) => setDraft((d) => ({ ...d, venue: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor={`edit-notes-${event.id}`}>Notes</Label>
                      <Input
                        id={`edit-notes-${event.id}`}
                        value={draft.notes}
                        onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <Button type="submit" size="sm" disabled={saving || !draft.name.trim()}>
                        {saving ? 'Saving…' : 'Save'}
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteTarget?.label}” is removed from the events list. Sales and expenses that used it move to General,
              so nothing is lost. Inventory counts are not changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmDeleteEvent()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
