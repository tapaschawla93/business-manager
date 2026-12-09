import { normalizePhoneDigits } from '@/lib/queries/customers';
import { formatIstTimestamp, toIstYmd } from '@/lib/googleSheet/dates';
import { grossProfitInr, GROSS_PROFIT_LABEL, netProfitInr, NET_PROFIT_LABEL, productCostInr, PRODUCT_COST_LABEL, SUMMARY_SCOPE, sumInr } from '@/lib/googleSheet/profit';
import { APP_WRITE_TABS, type AppWriteTab } from '@/lib/googleSheet/tabs';
import type {
  Cell,
  ExportCustomer,
  ExportData,
  ExportExpense,
  ExportInventoryItem,
  ExportProduct,
  ExportTag,
  Grid,
} from '@/lib/googleSheet/types';

export type SheetGrids = Record<AppWriteTab, Grid>;

export const SALES_HEADERS = [
  'Date',
  'Tag / event',
  'Customer name',
  'Customer phone',
  'Product',
  'Qty',
  'Sale price (INR per unit)',
  'MRP (INR)',
  'Cost (INR per unit)',
  'Profit (INR)',
  'Payment method',
  'Sale type',
] as const;

export const EXPENSE_HEADERS = [
  'Date',
  'Tag / event',
  'Vendor',
  'Description',
  'Category',
  'Qty',
  'Unit cost (INR)',
  'Total (INR)',
  'Payment method',
] as const;

export const STOCK_HEADERS = [
  'Name',
  'Variant',
  'Category',
  'MRP (INR)',
  'Cost price (INR)',
  'Stock qty',
  'Unit',
  'Stock unit cost (INR)',
  'Reorder level',
  'Last counted',
] as const;

export const CUSTOMER_HEADERS = ['Name', 'Phone', 'Address', 'Total sales (INR)'] as const;

export const TAG_HEADERS = ['Name', 'Kind', 'Event date', 'Venue', 'Notes'] as const;

function active(row: { deleted_at?: string | null }): boolean {
  return row.deleted_at == null || row.deleted_at === '';
}

/** Drops every row that is not an active row of this business. Sale lines follow their sale. */
export function scopeExportData(data: ExportData, businessId: string): ExportData {
  const sales = data.sales.filter((sale) => sale.business_id === businessId && active(sale));
  const saleIds = new Set(sales.map((sale) => sale.id));
  return {
    businessId,
    businessName: data.businessName,
    sales,
    saleItems: data.saleItems.filter((item) => saleIds.has(item.sale_id)),
    products: data.products.filter((product) => product.business_id === businessId && active(product)),
    inventoryItems: data.inventoryItems.filter((item) => item.business_id === businessId),
    expenses: data.expenses.filter((expense) => expense.business_id === businessId && active(expense)),
    customers: data.customers.filter((customer) => customer.business_id === businessId && active(customer)),
    tags: data.tags.filter((tag) => tag.business_id === businessId && active(tag)),
  };
}

/** INR amounts stay numbers. Blank stays blank. Numeric strings from Postgres are numbers. */
export function inrNumber(value: unknown): number | '' {
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : '';
  }
  return '';
}

function text(value: string | null | undefined): string {
  return (value ?? '').trim();
}

function paymentLabel(mode: string | null | undefined): string {
  if (mode === 'cash') return 'Cash';
  if (mode === 'online') return 'Online';
  return text(mode);
}

function productLabel(name: string | null | undefined, variant: string | null | undefined): string {
  const base = text(name) || 'Unknown product';
  const extra = text(variant);
  return extra ? `${base} (${extra})` : base;
}

function salesGrid(data: ExportData): Grid {
  const tags = new Map(data.tags.map((tag) => [tag.id, tag.label]));
  const products = new Map(data.products.map((product) => [product.id, product]));
  const sales = new Map(data.sales.map((sale) => [sale.id, sale]));
  const rows = data.saleItems
    .map((item) => {
      const sale = sales.get(item.sale_id);
      if (!sale) return null;
      const product = products.get(item.product_id);
      return {
        sort: [toIstYmd(sale.date), text(sale.customer_name), product?.name ?? '', item.id],
        cells: [
          toIstYmd(sale.date),
          sale.sale_tag_id ? tags.get(sale.sale_tag_id) ?? '' : '',
          text(sale.customer_name),
          text(sale.customer_phone),
          productLabel(product?.name, product?.variant),
          inrNumber(item.quantity),
          inrNumber(item.sale_price),
          inrNumber(item.mrp_snapshot),
          inrNumber(item.cost_price_snapshot),
          inrNumber(item.profit),
          paymentLabel(sale.payment_mode),
          text(sale.sale_type),
        ] as Cell[],
      };
    })
    .filter((row): row is { sort: string[]; cells: Cell[] } => row != null);
  rows.sort((a, b) => {
    for (let i = 0; i < a.sort.length; i += 1) {
      const cmp = a.sort[i].localeCompare(b.sort[i]);
      if (cmp !== 0) return cmp;
    }
    return 0;
  });
  return [Array.from(SALES_HEADERS), ...rows.map((row) => row.cells)];
}

function expenseGrid(data: ExportData): Grid {
  const tags = new Map(data.tags.map((tag) => [tag.id, tag.label]));
  const rows = [...data.expenses].sort((a, b) => toIstYmd(a.date).localeCompare(toIstYmd(b.date)) || a.id.localeCompare(b.id));
  return [
    Array.from(EXPENSE_HEADERS),
    ...rows.map((expense) => [
      toIstYmd(expense.date),
      expense.expense_tag_id ? tags.get(expense.expense_tag_id) ?? '' : '',
      text(expense.vendor_name),
      text(expense.item_description),
      text(expense.category),
      inrNumber(expense.quantity),
      inrNumber(expense.unit_cost),
      inrNumber(expense.total_amount),
      paymentLabel(expense.payment_mode),
    ]),
  ];
}

function stockRow(product: ExportProduct | null, item: ExportInventoryItem | null): Cell[] {
  return [
    product ? text(product.name) : text(item?.name),
    product ? text(product.variant) : '',
    product ? text(product.category) : '',
    product ? inrNumber(product.mrp) : '',
    product ? inrNumber(product.cost_price) : '',
    item ? inrNumber(item.current_stock) : '',
    item ? text(item.unit) : '',
    item ? inrNumber(item.unit_cost) : '',
    item && item.reorder_level != null && item.reorder_level !== '' ? inrNumber(item.reorder_level) : '',
    item?.last_counted_at ? toIstYmd(item.last_counted_at) : '',
  ];
}

function stockGrid(data: ExportData): Grid {
  const products = [...data.products].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const productIds = new Set(products.map((product) => product.id));
  const linked = new Map<string, ExportInventoryItem[]>();
  const unlinked: ExportInventoryItem[] = [];
  for (const item of data.inventoryItems) {
    if (item.product_id && productIds.has(item.product_id)) {
      const list = linked.get(item.product_id) ?? [];
      list.push(item);
      linked.set(item.product_id, list);
    } else {
      unlinked.push(item);
    }
  }
  const rows: Cell[][] = [];
  for (const product of products) {
    const items = linked.get(product.id) ?? [];
    if (items.length === 0) rows.push(stockRow(product, null));
    else {
      items.sort((a, b) => a.name.localeCompare(b.name));
      for (const item of items) rows.push(stockRow(product, item));
    }
  }
  unlinked.sort((a, b) => a.name.localeCompare(b.name));
  for (const item of unlinked) rows.push(stockRow(null, item));
  return [Array.from(STOCK_HEADERS), ...rows];
}

type CustomerBucket = {
  name: string;
  phone: string;
  address: string;
  total: number;
};

function customerGrid(data: ExportData): Grid {
  const byId = new Map(data.customers.map((customer) => [customer.id, customer]));
  const byDigits = new Map<string, ExportCustomer>();
  for (const customer of data.customers) {
    const digits = normalizePhoneDigits(customer.phone);
    if (digits && !byDigits.has(digits)) byDigits.set(digits, customer);
  }
  const buckets = new Map<string, CustomerBucket>();

  function bucketFor(key: string, seed: { name: string; phone: string; address: string }): CustomerBucket {
    const existing = buckets.get(key);
    if (existing) return existing;
    const created = { name: seed.name, phone: seed.phone, address: seed.address, total: 0 };
    buckets.set(key, created);
    return created;
  }

  for (const customer of data.customers) {
    bucketFor(`id:${customer.id}`, {
      name: text(customer.name) || 'Customer',
      phone: text(customer.phone),
      address: text(customer.address),
    });
  }

  for (const sale of data.sales) {
    const amount = inrNumber(sale.total_amount);
    const digits = normalizePhoneDigits(sale.customer_phone);
    const linked =
      (sale.customer_id && byId.get(sale.customer_id)) ||
      (digits ? byDigits.get(digits) : undefined) ||
      null;
    const key = linked
      ? `id:${linked.id}`
      : digits
        ? `phone:${digits}`
        : text(sale.customer_name)
          ? `name:${text(sale.customer_name).toLowerCase()}`
          : `sale:${sale.id}`;
    const row = bucketFor(key, {
      name: text(linked?.name) || text(sale.customer_name) || 'Customer',
      phone: text(linked?.phone) || text(sale.customer_phone),
      address: text(linked?.address) || text(sale.customer_address),
    });
    if (!row.name) row.name = text(sale.customer_name) || 'Customer';
    if (!row.phone) row.phone = text(sale.customer_phone);
    if (!row.address) row.address = text(sale.customer_address);
    if (amount !== '') row.total += amount;
  }

  const rows = [...buckets.values()].sort((a, b) => a.name.localeCompare(b.name) || a.phone.localeCompare(b.phone));
  return [Array.from(CUSTOMER_HEADERS), ...rows.map((row) => [row.name, row.phone, row.address, row.total])];
}

function tagGrid(data: ExportData): Grid {
  const tags = [...data.tags].sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
  return [
    Array.from(TAG_HEADERS),
    ...tags.map((tag: ExportTag) => [
      text(tag.label),
      tag.is_event ? 'Event' : 'Tag',
      toIstYmd(tag.event_date),
      text(tag.venue),
      text(tag.notes),
    ]),
  ];
}

function summaryGrid(data: ExportData, grids: Pick<SheetGrids, 'Sales' | 'Expenses' | 'Stock' | 'Customers' | 'Tags & Events'>, copiedAt: Date): Grid {
  const salesTotal = sumInr(data.sales.map((sale) => sale.total_amount));
  const expenseTotal = sumInr(data.expenses.map((expense: ExportExpense) => expense.total_amount));
  const productCost = productCostInr(data.saleItems);
  return [
    ['Field', 'Value'],
    ['Last copied (IST)', formatIstTimestamp(copiedAt)],
    ['Business', data.businessName],
    ['Scope', SUMMARY_SCOPE],
    ['Sales line items', Math.max(0, grids.Sales.length - 1)],
    ['Sales total (INR)', salesTotal],
    [PRODUCT_COST_LABEL, productCost],
    [GROSS_PROFIT_LABEL, grossProfitInr(salesTotal, productCost)],
    ['Expenses total (INR)', expenseTotal],
    [NET_PROFIT_LABEL, netProfitInr(salesTotal, expenseTotal)],
    ['Customers', Math.max(0, grids.Customers.length - 1)],
    ['Stock rows', Math.max(0, grids.Stock.length - 1)],
    ['Tags and events', Math.max(0, grids['Tags & Events'].length - 1)],
  ];
}

export function buildSheetGrids(data: ExportData, options: { copiedAt: Date; businessId: string }): SheetGrids {
  const scoped = scopeExportData(data, options.businessId);
  const sales = salesGrid(scoped);
  const expenses = expenseGrid(scoped);
  const stock = stockGrid(scoped);
  const customers = customerGrid(scoped);
  const tags = tagGrid(scoped);
  const summary = summaryGrid(scoped, { Sales: sales, Expenses: expenses, Stock: stock, Customers: customers, 'Tags & Events': tags }, options.copiedAt);
  const grids: SheetGrids = {
    Sales: sales,
    Expenses: expenses,
    Stock: stock,
    Customers: customers,
    'Tags & Events': tags,
    Summary: summary,
  };
  for (const title of APP_WRITE_TABS) {
    if (!grids[title] || grids[title].length === 0) {
      throw new Error(`Missing grid for ${title}`);
    }
  }
  return grids;
}
