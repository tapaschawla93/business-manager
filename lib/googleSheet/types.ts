export type ExportSale = {
  id: string;
  business_id: string;
  date: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_address: string | null;
  sale_type: string | null;
  payment_mode: string | null;
  total_amount: number | string | null;
  sale_tag_id: string | null;
  deleted_at?: string | null;
};

export type ExportSaleItem = {
  id: string;
  sale_id: string;
  product_id: string;
  quantity: number | string | null;
  sale_price: number | string | null;
  cost_price_snapshot: number | string | null;
  mrp_snapshot: number | string | null;
  profit: number | string | null;
};

export type ExportProduct = {
  id: string;
  business_id: string;
  name: string;
  variant: string | null;
  category: string | null;
  mrp: number | string | null;
  cost_price: number | string | null;
  deleted_at?: string | null;
};

export type ExportInventoryItem = {
  id: string;
  business_id: string;
  name: string;
  unit: string | null;
  current_stock: number | string | null;
  unit_cost: number | string | null;
  reorder_level: number | string | null;
  product_id: string | null;
  last_counted_at: string | null;
};

export type ExportExpense = {
  id: string;
  business_id: string;
  date: string;
  vendor_name: string | null;
  item_description: string | null;
  category: string | null;
  quantity: number | string | null;
  unit_cost: number | string | null;
  total_amount: number | string | null;
  payment_mode: string | null;
  expense_tag_id: string | null;
  deleted_at?: string | null;
};

export type ExportCustomer = {
  id: string;
  business_id: string;
  name: string;
  phone: string | null;
  address: string | null;
  deleted_at?: string | null;
};

export type ExportTag = {
  id: string;
  business_id: string;
  label: string;
  is_event: boolean | null;
  event_date: string | null;
  venue: string | null;
  notes: string | null;
  deleted_at?: string | null;
};

export type ExportData = {
  businessId: string;
  businessName: string;
  sales: ExportSale[];
  saleItems: ExportSaleItem[];
  products: ExportProduct[];
  inventoryItems: ExportInventoryItem[];
  expenses: ExportExpense[];
  customers: ExportCustomer[];
  tags: ExportTag[];
};

export type Cell = string | number;
export type Grid = Cell[][];
