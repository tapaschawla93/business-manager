import { describe, expect, it } from 'vitest';
import { formatIstTimestamp, toIstYmd } from '@/lib/googleSheet/dates';
import { buildSheetGrids, inrNumber, scopeExportData } from '@/lib/googleSheet/mapRows';
import { SHEET_OVERWRITE_WARNING } from '@/lib/googleSheet/tabs';
import type { ExportData, Grid } from '@/lib/googleSheet/types';
import { workbookFromGrids } from '@/lib/googleSheet/workbook';
import * as XLSX from 'xlsx';

const BIZ = 'biz-a';
const OTHER = 'biz-b';
const COPIED_AT = new Date('2026-12-09T13:34:05.000Z');

function col(grid: Grid, header: string): number {
  const index = grid[0].indexOf(header);
  if (index < 0) throw new Error(`missing header ${header}`);
  return index;
}

function rowBy(grid: Grid, header: string, value: string): CellRow | undefined {
  const index = col(grid, header);
  return grid.slice(1).find((row) => row[index] === value);
}

type CellRow = Grid[number];

function fixture(): ExportData {
  return {
    businessId: BIZ,
    businessName: 'Mine',
    sales: [
      {
        id: 's-a',
        business_id: BIZ,
        date: '2026-12-09',
        customer_id: 'c-a',
        customer_name: 'Anita Sharma',
        customer_phone: '9876543210',
        customer_address: 'Pune',
        sale_type: 'B2C',
        payment_mode: 'cash',
        total_amount: 100,
        sale_tag_id: 'tag-a',
        deleted_at: null,
      },
      {
        id: 's-a2',
        business_id: BIZ,
        date: '2026-12-08',
        customer_id: null,
        customer_name: 'Anita Sharma',
        customer_phone: '+91 98765 43210',
        customer_address: null,
        sale_type: 'B2C',
        payment_mode: 'online',
        total_amount: '50.50',
        sale_tag_id: 'tag-a',
        deleted_at: null,
      },
      {
        id: 's-b',
        business_id: OTHER,
        date: '2026-12-01',
        customer_id: 'c-b',
        customer_name: 'Other Co',
        customer_phone: '9000000000',
        customer_address: 'Delhi',
        sale_type: 'B2B',
        payment_mode: 'cash',
        total_amount: 424242,
        sale_tag_id: 'tag-b',
        deleted_at: null,
      },
      {
        id: 's-deleted',
        business_id: BIZ,
        date: '2026-12-02',
        customer_id: null,
        customer_name: 'Deleted Sale',
        customer_phone: null,
        customer_address: null,
        sale_type: null,
        payment_mode: 'cash',
        total_amount: 5,
        sale_tag_id: null,
        deleted_at: '2026-01-01T00:00:00Z',
      },
    ],
    saleItems: [
      {
        id: 'i-a',
        sale_id: 's-a',
        product_id: 'p-a',
        quantity: '2',
        sale_price: 50,
        cost_price_snapshot: 40,
        mrp_snapshot: 80,
        profit: 15,
      },
      {
        id: 'i-a2',
        sale_id: 's-a2',
        product_id: 'p-plain',
        quantity: 1,
        sale_price: 50.5,
        cost_price_snapshot: 4,
        mrp_snapshot: 10.5,
        profit: 10,
      },
      {
        id: 'i-b',
        sale_id: 's-b',
        product_id: 'p-b',
        quantity: 9,
        sale_price: 424242,
        cost_price_snapshot: 1,
        mrp_snapshot: 1,
        profit: 424242,
      },
    ],
    products: [
      {
        id: 'p-a',
        business_id: BIZ,
        name: 'Soap',
        variant: '100g',
        category: 'Care',
        mrp: 80,
        cost_price: 30,
        deleted_at: null,
      },
      {
        id: 'p-b',
        business_id: OTHER,
        name: 'Secret Widget',
        variant: null,
        category: 'Hidden',
        mrp: 9,
        cost_price: 9,
        deleted_at: null,
      },
      {
        id: 'p-plain',
        business_id: BIZ,
        name: 'Oil',
        variant: null,
        category: 'Care',
        mrp: '10.5',
        cost_price: 4,
        deleted_at: null,
      },
    ],
    inventoryItems: [
      {
        id: 'inv-a',
        business_id: BIZ,
        name: 'Soap stock',
        unit: 'pcs',
        current_stock: 4,
        unit_cost: 30,
        reorder_level: 2,
        product_id: 'p-a',
        last_counted_at: '2026-12-09T20:30:00.000Z',
      },
      {
        id: 'inv-b',
        business_id: OTHER,
        name: 'Secret Stock',
        unit: 'pcs',
        current_stock: 99,
        unit_cost: 1,
        reorder_level: 1,
        product_id: 'p-b',
        last_counted_at: null,
      },
      {
        id: 'inv-jars',
        business_id: BIZ,
        name: 'Jars',
        unit: 'pcs',
        current_stock: 0,
        unit_cost: 3,
        reorder_level: null,
        product_id: null,
        last_counted_at: null,
      },
    ],
    expenses: [
      {
        id: 'e-a',
        business_id: BIZ,
        date: '2026-12-09T20:30:00.000Z',
        vendor_name: 'Vendor A',
        item_description: 'Boxes',
        category: 'Packing',
        quantity: 10,
        unit_cost: 20,
        total_amount: 200,
        payment_mode: 'online',
        expense_tag_id: 'tag-a',
        deleted_at: null,
      },
      {
        id: 'e-b',
        business_id: OTHER,
        date: '2026-12-01',
        vendor_name: 'Secret Vendor',
        item_description: 'Nope',
        category: 'Hidden',
        quantity: 1,
        unit_cost: 7777,
        total_amount: 7777,
        payment_mode: 'cash',
        expense_tag_id: 'tag-b',
        deleted_at: null,
      },
    ],
    customers: [
      { id: 'c-a', business_id: BIZ, name: 'Anita Sharma', phone: '9876543210', address: 'Pune', deleted_at: null },
      { id: 'c-zero', business_id: BIZ, name: 'Zero Orders', phone: null, address: 'Nashik', deleted_at: null },
      { id: 'c-b', business_id: OTHER, name: 'Other Co', phone: '9000000000', address: 'Delhi', deleted_at: null },
    ],
    tags: [
      {
        id: 'tag-a',
        business_id: BIZ,
        label: 'Wedding Fair',
        is_event: true,
        event_date: '2026-12-09',
        venue: 'Hall',
        notes: 'Evening',
        deleted_at: null,
      },
      {
        id: 'tag-b',
        business_id: OTHER,
        label: 'Secret Event',
        is_event: true,
        event_date: '2026-01-01',
        venue: 'Hidden',
        notes: 'nope',
        deleted_at: null,
      },
    ],
  };
}

describe('sheet dates', () => {
  it('keeps calendar dates and converts real timestamps to IST', () => {
    expect(toIstYmd('2026-12-09')).toBe('2026-12-09');
    expect(toIstYmd('2026-12-09T00:00:00.000Z')).toBe('2026-12-09');
    expect(toIstYmd('2026-12-09T20:30:00.000Z')).toBe('2026-12-10');
    expect(formatIstTimestamp(COPIED_AT)).toBe('2026-12-09 19:04:05 IST');
  });
});

describe('inr numbers', () => {
  it('keeps numbers and parses numeric strings', () => {
    expect(inrNumber(12)).toBe(12);
    expect(inrNumber('12.50')).toBe(12.5);
    expect(inrNumber(0)).toBe(0);
    expect(inrNumber('')).toBe('');
    expect(inrNumber(null)).toBe('');
  });
});

describe('current business export', () => {
  it('exports only the current business rows', () => {
    const grids = buildSheetGrids(fixture(), { copiedAt: COPIED_AT, businessId: BIZ });
    const flat = JSON.stringify(grids);
    expect(flat).not.toContain('Secret Widget');
    expect(flat).not.toContain('Other Co');
    expect(flat).not.toContain('Secret Event');
    expect(flat).not.toContain('Secret Vendor');
    expect(flat).not.toContain('Secret Stock');
    expect(flat).not.toContain('Deleted Sale');
    expect(flat).not.toContain('424242');
    expect(flat).not.toContain('7777');

    const scoped = scopeExportData(fixture(), BIZ);
    expect(scoped.sales.map((sale) => sale.id).sort()).toEqual(['s-a', 's-a2']);
    expect(scoped.saleItems.map((item) => item.id).sort()).toEqual(['i-a', 'i-a2']);
    expect(scoped.customers.map((customer) => customer.id).sort()).toEqual(['c-a', 'c-zero']);

    const sale = rowBy(grids.Sales, 'Product', 'Soap (100g)');
    expect(sale?.[col(grids.Sales, 'Date')]).toBe('2026-12-09');
    expect(sale?.[col(grids.Sales, 'Tag / event')]).toBe('Wedding Fair');
    expect(sale?.[col(grids.Sales, 'Customer name')]).toBe('Anita Sharma');
    expect(sale?.[col(grids.Sales, 'Customer phone')]).toBe('9876543210');
    expect(sale?.[col(grids.Sales, 'Qty')]).toBe(2);
    expect(sale?.[col(grids.Sales, 'Sale price (INR per unit)')]).toBe(50);
    expect(sale?.[col(grids.Sales, 'MRP (INR)')]).toBe(80);
    expect(sale?.[col(grids.Sales, 'Cost (INR per unit)')]).toBe(40);
    expect(sale?.[col(grids.Sales, 'Profit (INR)')]).toBe(15);
    expect(sale?.[col(grids.Sales, 'Payment method')]).toBe('Cash');
    expect(sale?.[col(grids.Sales, 'Sale type')]).toBe('B2C');
    expect(typeof sale?.[col(grids.Sales, 'Qty')]).toBe('number');

    const expense = grids.Expenses[1];
    expect(expense[col(grids.Expenses, 'Date')]).toBe('2026-12-10');
    expect(expense[col(grids.Expenses, 'Total (INR)')]).toBe(200);
    expect(typeof expense[col(grids.Expenses, 'Total (INR)')]).toBe('number');
    expect(expense[col(grids.Expenses, 'Payment method')]).toBe('Online');

    const anita = rowBy(grids.Customers, 'Name', 'Anita Sharma');
    expect(anita?.[col(grids.Customers, 'Phone')]).toBe('9876543210');
    expect(anita?.[col(grids.Customers, 'Address')]).toBe('Pune');
    expect(anita?.[col(grids.Customers, 'Total sales (INR)')]).toBe(150.5);
    const zero = rowBy(grids.Customers, 'Name', 'Zero Orders');
    expect(zero?.[col(grids.Customers, 'Total sales (INR)')]).toBe(0);

    const soap = rowBy(grids.Stock, 'Name', 'Soap');
    expect(soap?.[col(grids.Stock, 'Stock qty')]).toBe(4);
    expect(soap?.[col(grids.Stock, 'Last counted')]).toBe('2026-12-10');
    const oil = rowBy(grids.Stock, 'Name', 'Oil');
    expect(oil?.[col(grids.Stock, 'MRP (INR)')]).toBe(10.5);
    expect(oil?.[col(grids.Stock, 'Stock qty')]).toBe('');
    const jars = rowBy(grids.Stock, 'Name', 'Jars');
    expect(jars?.[col(grids.Stock, 'Stock qty')]).toBe(0);

    expect(grids['Tags & Events'][1][col(grids['Tags & Events'], 'Name')]).toBe('Wedding Fair');
    expect(grids['Tags & Events'][1][col(grids['Tags & Events'], 'Kind')]).toBe('Event');
    expect(grids['Tags & Events']).toHaveLength(2);

    const summaryValue = (field: string) => {
      const found = grids.Summary.find((row) => row[0] === field);
      return found?.[1];
    };
    expect(summaryValue('Last copied (IST)')).toBe('2026-12-09 19:04:05 IST');
    expect(summaryValue('Business')).toBe('Mine');
    expect(summaryValue('Scope')).toBe('All time, all tags');
    expect(summaryValue('Sales total (INR)')).toBe(150.5);
    expect(summaryValue('Expenses total (INR)')).toBe(200);
    expect(summaryValue('Product cost (INR)')).toBe(84);
    expect(summaryValue('Gross profit (sales − product cost)')).toBe(66.5);
    expect(summaryValue('Net profit (sales − expenses)')).toBe(-49.5);
    expect(summaryValue('Profit (INR)')).toBeUndefined();
    expect(summaryValue('Sales line items')).toBe(2);
  });
});

describe('readable workbook', () => {
  it('writes the same tabs with INR cells as numbers', () => {
    const grids = buildSheetGrids(fixture(), { copiedAt: COPIED_AT, businessId: BIZ });
    const workbook = workbookFromGrids(grids);
    expect(workbook.SheetNames).toEqual(['Sales', 'Expenses', 'Stock', 'Customers', 'Tags & Events', 'Summary', 'Notes']);
    const sales = XLSX.utils.sheet_to_json<(string | number)[]>(workbook.Sheets.Sales, { header: 1 });
    const priceCol = sales[0].indexOf('Sale price (INR per unit)');
    expect(typeof sales[1][priceCol]).toBe('number');
    const notes = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets.Notes, { header: 1 });
    expect(String(notes[0][0])).toContain('never changes it');
  });
});

describe('overwrite warning', () => {
  it('uses the plain-English sentence', () => {
    expect(SHEET_OVERWRITE_WARNING).toBe(
      "The app's tabs are fully replaced on every copy; anything you type in them will be overwritten. Use the Notes tab or your own tabs for notes.",
    );
  });
});
