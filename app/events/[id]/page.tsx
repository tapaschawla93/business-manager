'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ProductPicker } from '@/app/sales/components/ProductPicker';
import { EntryTagSelect } from '@/components/EntryTagSelect';
import { PaymentToggle } from '@/components/PaymentToggle';
import { PageHeader } from '@/components/PageHeader';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLoadingSkeleton } from '@/components/layout/PageLoadingSkeleton';
import { SessionRedirectNotice } from '@/components/SessionRedirectNotice';
import { useBusinessSession } from '@/lib/auth/useBusinessSession';
import { compareEntriesNewestFirst } from '@/lib/events/sortEvents';
import { eventProfitAndLoss } from '@/lib/events/totals';
import { expenseCalendarDate } from '@/lib/expenses/expenseDate';
import { formatInrDisplay } from '@/lib/formatInr';
import { archiveSaleTag, assignExpenseTag, assignSaleTag, fetchSaleTags, updateEventDetails } from '@/lib/queries/saleTags';
import { refreshSaleTagCatalog } from '@/lib/tags/saleTagCatalogClient';
import { getSupabaseClient } from '@/lib/supabaseClient';
import type { Product } from '@/lib/types/product';
import type { SaleTag } from '@/lib/types/saleTag';

type SaleLine = { product_id: string; quantity: number; sale_price: number };
type SoldEntry = {
  id: string;
  date: string;
  customer_name: string | null;
  customer_phone: string | null;
  payment_mode: 'cash' | 'online';
  total_amount: number;
  created_at: string;
  sale_items: SaleLine[];
};
type CostEntry = {
  id: string;
  date: string;
  vendor_name: string;
  item_description: string;
  total_amount: number;
  payment_mode: 'cash' | 'online';
  created_at: string;
};

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function productLabel(p: Product): string {
  return p.variant?.trim() ? `${p.name} (${p.variant})` : p.name;
}

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const eventId = params.id;
  const session = useBusinessSession({ onMissingBusiness: 'redirect-home' });
  const [event, setEvent] = useState<SaleTag | null>(null);
  const [tags, setTags] = useState<SaleTag[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SoldEntry[]>([]);
  const [costs, setCosts] = useState<CostEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  const [saleDate, setSaleDate] = useState(todayYmd);
  const [productId, setProductId] = useState<string | null>(null);
  const [productName, setProductName] = useState<string | undefined>(undefined);
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [pay, setPay] = useState<'cash' | 'online'>('cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const saleClientRef = useRef<string | null>(null);

  const [costDate, setCostDate] = useState(todayYmd);
  const [costDesc, setCostDesc] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [costPay, setCostPay] = useState<'cash' | 'online'>('cash');
  const [vendor, setVendor] = useState('');
  const [editingCostId, setEditingCostId] = useState<string | null>(null);
  const costClientRef = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'sale' | 'cost'; id: string } | null>(null);
  const [editingEvent, setEditingEvent] = useState(false);
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventVenue, setEventVenue] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState(false);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    setLoading(true);
    const { data: tags, error: tagErr } = await fetchSaleTags(supabase);
    if (tagErr) {
      setLoading(false);
      toast.error(tagErr.message);
      return;
    }
    const list = tags ?? [];
    setTags(list);
    const tag = list.find((t) => t.id === eventId && t.is_event) ?? null;
    setEvent(tag);
    if (tag) {
      setEventName(tag.label);
      setEventDate(tag.event_date ?? '');
      setEventVenue(tag.venue ?? '');
      setEventNotes(tag.notes ?? '');
    }
    setMissing(!tag);
    if (!tag) {
      setLoading(false);
      return;
    }
    const [prodRes, salesRes, costRes] = await Promise.all([
      supabase.from('products').select('*').is('deleted_at', null).order('name'),
      supabase
        .from('sales')
        .select('id, date, customer_name, customer_phone, payment_mode, total_amount, created_at, sale_items(product_id, quantity, sale_price)')
        .eq('sale_tag_id', eventId)
        .is('deleted_at', null),
      supabase
        .from('expenses')
        .select('id, date, vendor_name, item_description, total_amount, payment_mode, created_at')
        .eq('expense_tag_id', eventId)
        .is('deleted_at', null),
    ]);
    setLoading(false);
    if (prodRes.error || salesRes.error || costRes.error) {
      toast.error(prodRes.error?.message ?? salesRes.error?.message ?? costRes.error?.message ?? 'Load failed');
      return;
    }
    setProducts((prodRes.data as Product[]) ?? []);
    setSales((salesRes.data ?? []) as SoldEntry[]);
    setCosts((costRes.data ?? []) as CostEntry[]);
  }, [eventId]);

  useEffect(() => {
    if (session.kind !== 'ready') return;
    void load();
  }, [session.kind, load]);

  const sortedSales = useMemo(
    () =>
      [...sales].sort((a, b) =>
        compareEntriesNewestFirst(
          { date: a.date, event_date: event?.event_date, created_at: a.created_at },
          { date: b.date, event_date: event?.event_date, created_at: b.created_at },
        ),
      ),
    [sales, event?.event_date],
  );
  const sortedCosts = useMemo(
    () =>
      [...costs].sort((a, b) =>
        compareEntriesNewestFirst(
          { date: a.date, event_date: event?.event_date, created_at: a.created_at },
          { date: b.date, event_date: event?.event_date, created_at: b.created_at },
        ),
      ),
    [costs, event?.event_date],
  );

  const pnl = useMemo(
    () =>
      eventProfitAndLoss(
        sales.map((s) => ({ amount: Number(s.total_amount) })),
        costs.map((c) => ({ amount: Number(c.total_amount) })),
      ),
    [sales, costs],
  );

  function resetSaleForm() {
    setEditingSaleId(null);
    saleClientRef.current = null;
    setProductId(null);
    setProductName(undefined);
    setQty('1');
    setUnitPrice('');
    setCustomerName('');
    setCustomerPhone('');
    setPay('cash');
    setSaleDate(event?.event_date ?? todayYmd());
  }

  function resetCostForm() {
    setEditingCostId(null);
    costClientRef.current = null;
    setCostDesc('');
    setCostAmount('');
    setVendor('');
    setCostPay('cash');
    setCostDate(event?.event_date ?? todayYmd());
  }

  async function saveSold(e: FormEvent) {
    e.preventDefault();
    if (!productId) {
      toast.error('Pick a product');
      return;
    }
    const quantity = Number(qty);
    const price = Number(unitPrice);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price) || price < 0) {
      toast.error('Quantity and price must be valid');
      return;
    }
    const supabase = getSupabaseClient();
    setSaving(true);
    const lines = [{ product_id: productId, quantity, sale_price: price }];
    if (editingSaleId) {
      const { error } = await supabase.rpc('update_sale', {
        p_sale_id: editingSaleId,
        p_date: saleDate,
        p_customer_name: customerName.trim() || null,
        p_customer_phone: customerPhone.trim() || null,
        p_customer_address: null,
        p_sale_type: null,
        p_payment_mode: pay,
        p_notes: null,
        p_lines: lines,
        p_sale_tag_id: eventId,
      });
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Item updated');
    } else {
      const clientRef = saleClientRef.current ?? crypto.randomUUID();
      saleClientRef.current = clientRef;
      const { error } = await supabase.rpc('save_event_entries', {
        p_tag_id: eventId,
        p_sales: [
          {
            client_ref: clientRef,
            date: saleDate,
            customer_name: customerName.trim() || null,
            customer_phone: customerPhone.trim() || null,
            payment_mode: pay,
            notes: null,
            lines,
          },
        ],
        p_expenses: [],
      });
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Item saved');
    }
    resetSaleForm();
    await load();
  }

  async function saveCost(e: FormEvent) {
    e.preventDefault();
    const amount = Number(costAmount);
    if (!costDesc.trim() || !Number.isFinite(amount) || amount < 0) {
      toast.error('Description and amount are required');
      return;
    }
    const savedDate = expenseCalendarDate(costDate);
    if (!savedDate) {
      toast.error('Enter a valid date');
      return;
    }
    const supabase = getSupabaseClient();
    setSaving(true);
    if (editingCostId) {
      const { error } = await supabase
        .from('expenses')
        .update({
          date: savedDate,
          vendor_name: vendor.trim() || '—',
          item_description: costDesc.trim(),
          quantity: 1,
          unit_cost: amount,
          total_amount: amount,
          payment_mode: costPay,
          update_inventory: false,
          product_id: null,
          expense_tag_id: eventId,
        })
        .eq('id', editingCostId);
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Cost updated');
    } else {
      const clientRef = costClientRef.current ?? crypto.randomUUID();
      costClientRef.current = clientRef;
      const { error } = await supabase.rpc('save_event_entries', {
        p_tag_id: eventId,
        p_sales: [],
        p_expenses: [
          {
            client_ref: clientRef,
            date: savedDate,
            vendor_name: vendor.trim(),
            item_description: costDesc.trim(),
            quantity: 1,
            unit_cost: amount,
            total_amount: amount,
            payment_mode: costPay,
            category: 'Event',
          },
        ],
      });
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Cost saved');
    }
    resetCostForm();
    await load();
  }

  async function confirmRemove() {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (!target) return;
    const supabase = getSupabaseClient();
    if (target.kind === 'sale') {
      const { error } = await supabase.rpc('archive_sale', { p_sale_id: target.id });
      if (error) {
        toast.error(error.message);
        return;
      }
    } else {
      const { error } = await supabase.rpc('archive_expense', {
        p_expense_id: target.id,
        p_reverse_inventory: false,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
    }
    toast.success('Removed');
    await load();
  }

  async function saveEventDetails(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await updateEventDetails(supabase, eventId, {
      name: eventName,
      eventDate,
      venue: eventVenue,
      notes: eventNotes,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Event updated');
    setEditingEvent(false);
    void refreshSaleTagCatalog();
    await load();
  }

  async function runDeleteEvent() {
    setConfirmDeleteEvent(false);
    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await archiveSaleTag(supabase, eventId);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Event deleted. Its sales and expenses are on General.');
    void refreshSaleTagCatalog();
    router.replace('/events');
  }

  async function moveSale(saleId: string, tagId: string) {
    const supabase = getSupabaseClient();
    const { error } = await assignSaleTag(supabase, saleId, tagId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(tagId === eventId ? 'Tag updated' : 'Sale moved to the selected tag');
    if (editingSaleId === saleId) resetSaleForm();
    await load();
  }

  async function moveCost(costId: string, tagId: string) {
    const supabase = getSupabaseClient();
    const { error } = await assignExpenseTag(supabase, costId, tagId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(tagId === eventId ? 'Tag updated' : 'Cost moved to the selected tag');
    if (editingCostId === costId) resetCostForm();
    await load();
  }

  if (session.kind === 'loading' || (session.kind === 'ready' && loading && !event && !missing)) {
    return <PageLoadingSkeleton />;
  }
  if (session.kind === 'redirect_login') return <SessionRedirectNotice to="login" />;
  if (session.kind === 'redirect_home') return <SessionRedirectNotice to="home" />;
  if (session.kind === 'error') return <p className="text-sm text-destructive">{session.message}</p>;
  if (missing || !event) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Event not found.</p>
        <Button variant="outline" asChild>
          <Link href="/events">Back to events</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={event.label}
        description={[event.event_date, event.venue, event.notes].filter(Boolean).join(' · ') || 'Event tag'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                if (editingEvent) {
                  setEditingEvent(false);
                  return;
                }
                setEventName(event.label);
                setEventDate(event.event_date ?? '');
                setEventVenue(event.venue ?? '');
                setEventNotes(event.notes ?? '');
                setEditingEvent(true);
              }}
            >
              {editingEvent ? 'Close edit' : 'Edit event'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              disabled={saving}
              onClick={() => setConfirmDeleteEvent(true)}
            >
              Delete event
            </Button>
            <Button variant="outline" asChild>
              <Link href="/events">All events</Link>
            </Button>
          </div>
        }
      />

      {editingEvent ? (
        <Card>
          <CardContent className="p-4">
            <form onSubmit={(e) => void saveEventDetails(e)} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="event-edit-name">Name</Label>
                <Input id="event-edit-name" value={eventName} onChange={(e) => setEventName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="event-edit-date">Date</Label>
                <Input id="event-edit-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="event-edit-venue">Venue</Label>
                <Input id="event-edit-venue" value={eventVenue} onChange={(e) => setEventVenue(e.target.value)} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="event-edit-notes">Notes</Label>
                <Input id="event-edit-notes" value={eventNotes} onChange={(e) => setEventNotes(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={saving || !eventName.trim()}>
                  {saving ? 'Saving…' : 'Save event'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="grid grid-cols-3 gap-3 p-4 text-sm">
          <div>
            <p className="text-[11px] text-muted-foreground">Revenue</p>
            <p className="text-lg font-semibold tabular-nums">{formatInrDisplay(pnl.revenue)}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Cost</p>
            <p className="text-lg font-semibold tabular-nums">{formatInrDisplay(pnl.cost)}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Net</p>
            <p className="text-lg font-semibold tabular-nums">{formatInrDisplay(pnl.net)}</p>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Items sold</h2>
        <p className="text-xs text-muted-foreground">
          Each row is a sale tagged “{event.label}”. Inventory is not changed.
        </p>
        <Card>
          <CardContent className="p-4">
            <form onSubmit={(e) => void saveSold(e)} className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <ProductPicker
                  products={products}
                  triggerLabel={productName}
                  onPick={(p) => {
                    setProductId(p.id);
                    setProductName(productLabel(p));
                    if (!unitPrice) setUnitPrice(String(p.mrp));
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>Date</Label>
                <Input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Qty</Label>
                <Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Price (each)</Label>
                <Input inputMode="decimal" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Line total</Label>
                <p className="flex h-10 items-center text-sm tabular-nums">
                  {Number(qty) > 0 && Number(unitPrice) >= 0
                    ? formatInrDisplay(Number(qty) * Number(unitPrice))
                    : '—'}
                </p>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Payment</Label>
                <PaymentToggle value={pay} onChange={setPay} />
              </div>
              <div className="space-y-1">
                <Label>Customer name</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingSaleId ? 'Update item' : 'Save item'}
                </Button>
                {editingSaleId ? (
                  <Button type="button" variant="outline" onClick={resetSaleForm}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>
        <ul className="space-y-2">
          {sortedSales.map((row) => {
            const line = row.sale_items?.[0];
            const product = products.find((p) => p.id === line?.product_id);
            return (
              <li key={row.id} className="rounded-xl border border-border/70 p-3 text-sm">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{product ? productLabel(product) : 'Product'}</p>
                    <p className="text-xs text-muted-foreground">
                      {String(row.date).slice(0, 10)} · qty {line?.quantity ?? '—'} ·{' '}
                      {formatInrDisplay(Number(row.total_amount))} · {row.payment_mode}
                      {row.customer_name ? ` · ${row.customer_name}` : ''}
                      {row.customer_phone ? ` · ${row.customer_phone}` : ''}
                    </p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[12rem] sm:items-end">
                    <EntryTagSelect
                      tags={tags}
                      value={eventId}
                      ariaLabel={`Tag for sale ${row.id}`}
                      disabled={saving}
                      onChange={(tagId) => void moveSale(row.id, tagId)}
                    />
                    <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingSaleId(row.id);
                        setSaleDate(String(row.date).slice(0, 10));
                        setProductId(line?.product_id ?? null);
                        setProductName(product ? productLabel(product) : undefined);
                        setQty(line ? String(line.quantity) : '1');
                        setUnitPrice(line ? String(line.sale_price) : '');
                        setPay(row.payment_mode);
                        setCustomerName(row.customer_name ?? '');
                        setCustomerPhone(row.customer_phone ?? '');
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setConfirmDelete({ kind: 'sale', id: row.id })}
                    >
                      Delete
                    </Button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Costs</h2>
        <p className="text-xs text-muted-foreground">
          Each row is an expense tagged “{event.label}”. It does not change inventory.
        </p>
        <Card>
          <CardContent className="p-4">
            <form onSubmit={(e) => void saveCost(e)} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label>Description</Label>
                <Input value={costDesc} onChange={(e) => setCostDesc(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Date</Label>
                <Input type="date" value={costDate} onChange={(e) => setCostDate(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Amount</Label>
                <Input inputMode="decimal" value={costAmount} onChange={(e) => setCostAmount(e.target.value)} required />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Payment</Label>
                <PaymentToggle value={costPay} onChange={setCostPay} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Vendor (optional)</Label>
                <Input value={vendor} onChange={(e) => setVendor(e.target.value)} />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingCostId ? 'Update cost' : 'Save cost'}
                </Button>
                {editingCostId ? (
                  <Button type="button" variant="outline" onClick={resetCostForm}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>
        <ul className="space-y-2">
          {sortedCosts.map((row) => (
            <li key={row.id} className="rounded-xl border border-border/70 p-3 text-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{row.item_description}</p>
                  <p className="text-xs text-muted-foreground">
                    {String(row.date).slice(0, 10)} · {formatInrDisplay(Number(row.total_amount))} · {row.payment_mode}
                    {row.vendor_name && row.vendor_name !== '—' ? ` · ${row.vendor_name}` : ''}
                  </p>
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[12rem] sm:items-end">
                  <EntryTagSelect
                    tags={tags}
                    value={eventId}
                    ariaLabel={`Tag for cost ${row.id}`}
                    disabled={saving}
                    onChange={(tagId) => void moveCost(row.id, tagId)}
                  />
                  <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingCostId(row.id);
                      setCostDate(String(row.date).slice(0, 10));
                      setCostDesc(row.item_description);
                      setCostAmount(String(row.total_amount));
                      setCostPay(row.payment_mode);
                      setVendor(row.vendor_name === '—' ? '' : row.vendor_name);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setConfirmDelete({ kind: 'cost', id: row.id })}
                  >
                    Delete
                  </Button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <AlertDialog open={confirmDelete !== null} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the {confirmDelete?.kind === 'cost' ? 'expense' : 'sale'}. Inventory counts are not changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmRemove()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDeleteEvent} onOpenChange={setConfirmDeleteEvent}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event?</AlertDialogTitle>
            <AlertDialogDescription>
              “{event.label}” is removed from the events list. Sales and expenses that used it move to General, so
              nothing is lost. Inventory counts are not changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void runDeleteEvent()}
            >
              Delete event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
