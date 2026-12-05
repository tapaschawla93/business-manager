-- Inventory is a standalone count the operator maintains.
-- Sales and expenses no longer read or change stock and cannot fail because of stock.
-- Signatures of save_sale / update_sale / archive_sale / archive_expense stay the same
-- (including p_skip_stock_check and p_reverse_inventory, which are now ignored).
-- Tables and existing rows are kept. BOM (product_components) stays as recipe data only.

-- -----------------------------------------------------------------------------
-- Count metadata
-- -----------------------------------------------------------------------------
alter table public.inventory_items
  add column if not exists last_counted_at timestamptz;

comment on column public.inventory_items.last_counted_at is
  'When current_stock was last set by a manual count. Sales and expenses do not update this.';

create table if not exists public.inventory_stock_counts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  inventory_item_id uuid not null references public.inventory_items (id) on delete cascade,
  counted_qty numeric(12, 3) not null check (counted_qty >= 0),
  counted_at timestamptz not null default now()
);

create index if not exists inventory_stock_counts_item_idx
  on public.inventory_stock_counts (inventory_item_id, counted_at desc);

alter table public.inventory_stock_counts enable row level security;

drop policy if exists "inventory_stock_counts_select" on public.inventory_stock_counts;
drop policy if exists "inventory_stock_counts_insert" on public.inventory_stock_counts;

create policy "inventory_stock_counts_select"
  on public.inventory_stock_counts
  for select
  using (business_id = public.current_business_id());

create policy "inventory_stock_counts_insert"
  on public.inventory_stock_counts
  for insert
  with check (business_id = public.current_business_id());

grant select, insert on public.inventory_stock_counts to authenticated;

-- -----------------------------------------------------------------------------
-- Stop ledger <-> items sync and the expense stock trigger (functions may remain)
-- -----------------------------------------------------------------------------
drop trigger if exists inventory_items_push_to_ledger_trigger on public.inventory_items;
drop trigger if exists inventory_pull_to_items_trigger on public.inventory;
drop trigger if exists expenses_sync_inventory_trigger on public.expenses;

comment on column public.expenses.update_inventory is
  'Legacy flag. Stock is not adjusted from expenses; inventory counts are manual.';

-- -----------------------------------------------------------------------------
-- archive_product: still clears inventory_items.product_id; does not touch stock
-- -----------------------------------------------------------------------------
create or replace function public.archive_product(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select p.business_id into v_bid
  from public.profiles p
  where p.id = auth.uid()
    and p.deleted_at is null;

  if v_bid is null then
    raise exception 'No business context';
  end if;

  if not exists (
    select 1
    from public.products pr
    where pr.id = p_product_id
      and pr.business_id = v_bid
      and pr.deleted_at is null
  ) then
    raise exception 'Product not found, already archived, or access denied';
  end if;

  if exists (
    select 1 from public.sale_items si where si.product_id = p_product_id
  ) then
    raise exception 'Cannot delete product: it is referenced by sales lines. Remove or change those sales first.';
  end if;

  if exists (
    select 1
    from public.expenses e
    where e.product_id = p_product_id
      and e.business_id = v_bid
      and e.deleted_at is null
  ) then
    raise exception 'Cannot delete product: it is referenced by active expenses.';
  end if;

  update public.inventory_items
  set product_id = null, updated_at = now()
  where product_id = p_product_id
    and business_id = v_bid;

  delete from public.products
  where id = p_product_id
    and business_id = v_bid
    and deleted_at is null;

  if not found then
    raise exception 'Product not found, already archived, or access denied';
  end if;
end;
$$;

revoke all on function public.archive_product(uuid) from public;
grant execute on function public.archive_product(uuid) to authenticated;

-- p_reverse_inventory is accepted so existing clients keep working; it no longer changes stock.
create or replace function public.archive_expense(
  p_expense_id uuid,
  p_reverse_inventory boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
  r public.expenses%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select p.business_id into v_bid
  from public.profiles p
  where p.id = auth.uid()
    and p.deleted_at is null;

  if v_bid is null then
    raise exception 'No business context';
  end if;

  select * into r
  from public.expenses e
  where e.id = p_expense_id
    and e.business_id = v_bid
    and e.deleted_at is null;

  if not found then
    raise exception 'Expense not found, already archived, or access denied';
  end if;

  -- p_reverse_inventory is ignored: expenses do not move inventory.

  delete from public.expenses
  where id = p_expense_id
    and business_id = v_bid
    and deleted_at is null;

  if not found then
    raise exception 'Expense not found, already archived, or access denied';
  end if;
end;
$$;

comment on function public.archive_expense(uuid, boolean) is
  'Hard-deletes an expense. p_reverse_inventory is ignored; inventory counts are manual.';

revoke all on function public.archive_expense(uuid, boolean) from public;
grant execute on function public.archive_expense(uuid, boolean) to authenticated;

create or replace function public.archive_sale(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select p.business_id into v_bid
  from public.profiles p
  where p.id = auth.uid()
    and p.deleted_at is null;

  if v_bid is null then
    raise exception 'No business context';
  end if;

  if not exists (
    select 1 from public.sales s
    where s.id = p_sale_id and s.business_id = v_bid and s.deleted_at is null
  ) then
    raise exception 'Sale not found, already archived, or access denied';
  end if;

  delete from public.sale_items where sale_id = p_sale_id;
  delete from public.sales
  where id = p_sale_id
    and business_id = v_bid
    and deleted_at is null;

  if not found then
    raise exception 'Sale not found, already archived, or access denied';
  end if;
end;
$$;

revoke all on function public.archive_sale(uuid) from public;
grant execute on function public.archive_sale(uuid) to authenticated;

create or replace function public.delete_inventory_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select p.business_id into v_bid
  from public.profiles p
  where p.id = auth.uid()
    and p.deleted_at is null;

  if v_bid is null then
    raise exception 'No business context';
  end if;

  delete from public.inventory_items
  where id = p_item_id
    and business_id = v_bid;

  if not found then
    raise exception 'Inventory line not found or access denied';
  end if;
end;
$$;

revoke all on function public.delete_inventory_item(uuid) from public;
grant execute on function public.delete_inventory_item(uuid) to authenticated;

-- Null tag resolves to the business default, then a tag labelled General (any case).
-- Does not create tags and does not change businesses.default_sale_tag_id.
create or replace function public.resolve_sale_tag_id(
  p_business_id uuid,
  p_sale_tag_id uuid,
  p_keep_tag_id uuid default null
)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tag uuid;
begin
  if p_sale_tag_id is not null then
    return p_sale_tag_id;
  end if;

  if p_keep_tag_id is not null then
    return p_keep_tag_id;
  end if;

  select b.default_sale_tag_id into v_tag
  from public.businesses b
  where b.id = p_business_id;

  if v_tag is not null then
    return v_tag;
  end if;

  select t.id into v_tag
  from public.sale_tags t
  where t.business_id = p_business_id
    and t.deleted_at is null
    and lower(btrim(t.label)) = 'general'
  order by t.created_at
  limit 1;

  return v_tag;
end;
$$;

revoke all on function public.resolve_sale_tag_id(uuid, uuid, uuid) from public;
grant execute on function public.resolve_sale_tag_id(uuid, uuid, uuid) to authenticated;

create or replace function public.save_sale(
  p_date date,
  p_customer_name text,
  p_payment_mode text,
  p_notes text,
  p_lines jsonb,
  p_customer_phone text default null,
  p_customer_address text default null,
  p_sale_type text default null,
  p_sale_tag_id uuid default null,
  p_skip_stock_check boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
  v_sale_id uuid;
  v_tag_id uuid;
  v_elem jsonb;
  v_product_id uuid;
  v_qty numeric;
  v_sale_price numeric;
  v_mrp numeric;
  v_cost numeric;
  v_vs_mrp numeric;
  v_line_profit numeric;
  v_total_amount numeric := 0;
  v_total_cost numeric := 0;
  v_line_rev numeric;
  v_line_cost numeric;
  v_customer_phone text;
  v_customer_name text;
  v_customer_address text;
  v_customer_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  v_bid := public.current_business_id();
  if v_bid is null then
    raise exception 'No business context';
  end if;

  -- p_skip_stock_check is ignored: sales do not read or change inventory.

  v_tag_id := public.resolve_sale_tag_id(v_bid, p_sale_tag_id, null);
  if v_tag_id is null then
    raise exception 'sale_tag_id is required';
  end if;
  if not exists (
    select 1
    from public.sale_tags st
    where st.id = v_tag_id
      and st.business_id = v_bid
      and st.deleted_at is null
  ) then
    raise exception 'Invalid sale tag';
  end if;

  if p_payment_mode is null or p_payment_mode not in ('cash', 'online') then
    raise exception 'Invalid payment_mode';
  end if;
  if p_sale_type is not null and p_sale_type not in ('B2C', 'B2B', 'B2B2C') then
    raise exception 'Invalid sale_type';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'At least one line item required';
  end if;

  v_customer_phone := nullif(trim(coalesce(p_customer_phone, '')), '');
  v_customer_name := coalesce(nullif(trim(coalesce(p_customer_name, '')), ''), 'Customer');
  v_customer_address := nullif(trim(coalesce(p_customer_address, '')), '');

  if v_customer_phone is not null then
    select c.id into v_customer_id
    from public.customers c
    where c.business_id = v_bid
      and c.phone = v_customer_phone
      and c.deleted_at is null
    limit 1;

    if v_customer_id is null then
      insert into public.customers (business_id, name, phone, address)
      values (v_bid, v_customer_name, v_customer_phone, v_customer_address)
      returning id into v_customer_id;
    else
      update public.customers
      set
        name = v_customer_name,
        address = coalesce(v_customer_address, address)
      where id = v_customer_id
        and business_id = v_bid;
    end if;
  end if;

  insert into public.sales (
    business_id,
    customer_id,
    date,
    customer_name,
    customer_phone,
    customer_address,
    sale_type,
    payment_mode,
    total_amount,
    total_cost,
    total_profit,
    notes,
    sale_tag_id
  ) values (
    v_bid,
    v_customer_id,
    p_date,
    nullif(trim(coalesce(p_customer_name, '')), ''),
    v_customer_phone,
    v_customer_address,
    p_sale_type,
    p_payment_mode,
    0, 0, 0,
    nullif(trim(p_notes), ''),
    v_tag_id
  )
  returning id into v_sale_id;

  for v_elem in
    select elem from jsonb_array_elements(p_lines) with ordinality as t(elem, _ord)
  loop
    v_product_id := (v_elem->>'product_id')::uuid;
    v_qty := (v_elem->>'quantity')::numeric;
    v_sale_price := (v_elem->>'sale_price')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Invalid quantity';
    end if;
    if v_sale_price is null or v_sale_price < 0 then
      raise exception 'Invalid sale_price';
    end if;

    select p.mrp, p.cost_price into v_mrp, v_cost
    from public.products p
    where p.id = v_product_id
      and p.business_id = v_bid
      and p.deleted_at is null;
    if not found then
      raise exception 'Product not found or inactive';
    end if;

    v_vs_mrp := round((v_sale_price - v_mrp)::numeric, 2);
    v_line_profit := round(((v_sale_price - v_cost) * v_qty)::numeric, 2);
    v_line_rev := round((v_sale_price * v_qty)::numeric, 2);
    v_line_cost := round((v_cost * v_qty)::numeric, 2);
    v_total_amount := v_total_amount + v_line_rev;
    v_total_cost := v_total_cost + v_line_cost;

    insert into public.sale_items (
      sale_id, product_id, quantity, sale_price, cost_price_snapshot, mrp_snapshot, vs_mrp, profit
    ) values (
      v_sale_id, v_product_id, v_qty, v_sale_price, v_cost, v_mrp, v_vs_mrp, v_line_profit
    );
  end loop;

  update public.sales
  set
    total_amount = round(v_total_amount, 2),
    total_cost = round(v_total_cost, 2),
    total_profit = round(v_total_amount - v_total_cost, 2)
  where id = v_sale_id
    and business_id = v_bid;

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'total_amount', (select total_amount from public.sales where id = v_sale_id),
    'total_cost', (select total_cost from public.sales where id = v_sale_id),
    'total_profit', (select total_profit from public.sales where id = v_sale_id)
  );
end;
$$;

revoke all on function public.save_sale(date, text, text, text, jsonb, text, text, text, uuid, boolean) from public;
grant execute on function public.save_sale(date, text, text, text, jsonb, text, text, text, uuid, boolean) to authenticated;

create or replace function public.update_sale(
  p_sale_id uuid,
  p_date date,
  p_customer_name text,
  p_payment_mode text,
  p_notes text,
  p_lines jsonb,
  p_customer_phone text default null,
  p_customer_address text default null,
  p_sale_type text default null,
  p_sale_tag_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
  v_tag_id uuid;
  v_existing_tag uuid;
  v_elem jsonb;
  v_product_id uuid;
  v_qty numeric;
  v_sale_price numeric;
  v_mrp numeric;
  v_cost numeric;
  v_vs_mrp numeric;
  v_line_profit numeric;
  v_total_amount numeric := 0;
  v_total_cost numeric := 0;
  v_line_rev numeric;
  v_line_cost numeric;
  v_customer_phone text;
  v_customer_name text;
  v_customer_address text;
  v_customer_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  v_bid := public.current_business_id();
  if v_bid is null then
    raise exception 'No business context';
  end if;

  select s.sale_tag_id into v_existing_tag
  from public.sales s
  where s.id = p_sale_id and s.business_id = v_bid and s.deleted_at is null;

  if not found then
    raise exception 'Sale not found, archived, or access denied';
  end if;

  v_tag_id := public.resolve_sale_tag_id(v_bid, p_sale_tag_id, v_existing_tag);
  if v_tag_id is null then
    raise exception 'sale_tag_id is required';
  end if;
  if not exists (
    select 1
    from public.sale_tags st
    where st.id = v_tag_id
      and st.business_id = v_bid
      and st.deleted_at is null
  ) then
    raise exception 'Invalid sale tag';
  end if;

  if p_payment_mode is null or p_payment_mode not in ('cash', 'online') then
    raise exception 'Invalid payment_mode';
  end if;
  if p_sale_type is not null and p_sale_type not in ('B2C', 'B2B', 'B2B2C') then
    raise exception 'Invalid sale_type';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'At least one line item required';
  end if;

  delete from public.sale_items where sale_id = p_sale_id;

  v_customer_phone := nullif(trim(coalesce(p_customer_phone, '')), '');
  v_customer_name := coalesce(nullif(trim(coalesce(p_customer_name, '')), ''), 'Customer');
  v_customer_address := nullif(trim(coalesce(p_customer_address, '')), '');
  v_customer_id := null;
  if v_customer_phone is not null then
    select c.id into v_customer_id
    from public.customers c
    where c.business_id = v_bid
      and c.phone = v_customer_phone
      and c.deleted_at is null
    limit 1;

    if v_customer_id is null then
      insert into public.customers (business_id, name, phone, address)
      values (v_bid, v_customer_name, v_customer_phone, v_customer_address)
      returning id into v_customer_id;
    else
      update public.customers
      set
        name = v_customer_name,
        address = coalesce(v_customer_address, address)
      where id = v_customer_id
        and business_id = v_bid;
    end if;
  end if;

  update public.sales
  set
    customer_id = v_customer_id,
    date = p_date,
    customer_name = nullif(trim(coalesce(p_customer_name, '')), ''),
    customer_phone = v_customer_phone,
    customer_address = v_customer_address,
    sale_type = p_sale_type,
    payment_mode = p_payment_mode,
    notes = nullif(trim(coalesce(p_notes, '')), ''),
    sale_tag_id = v_tag_id,
    total_amount = 0,
    total_cost = 0,
    total_profit = 0
  where id = p_sale_id
    and business_id = v_bid;

  for v_elem in
    select elem from jsonb_array_elements(p_lines) with ordinality as t(elem, _ord)
  loop
    v_product_id := (v_elem->>'product_id')::uuid;
    v_qty := (v_elem->>'quantity')::numeric;
    v_sale_price := (v_elem->>'sale_price')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Invalid quantity';
    end if;
    if v_sale_price is null or v_sale_price < 0 then
      raise exception 'Invalid sale_price';
    end if;

    select p.mrp, p.cost_price into v_mrp, v_cost
    from public.products p
    where p.id = v_product_id
      and p.business_id = v_bid
      and p.deleted_at is null;
    if not found then
      raise exception 'Product not found or inactive';
    end if;

    v_vs_mrp := round((v_sale_price - v_mrp)::numeric, 2);
    v_line_profit := round(((v_sale_price - v_cost) * v_qty)::numeric, 2);
    v_line_rev := round((v_sale_price * v_qty)::numeric, 2);
    v_line_cost := round((v_cost * v_qty)::numeric, 2);
    v_total_amount := v_total_amount + v_line_rev;
    v_total_cost := v_total_cost + v_line_cost;

    insert into public.sale_items (
      sale_id, product_id, quantity, sale_price, cost_price_snapshot, mrp_snapshot, vs_mrp, profit
    ) values (
      p_sale_id, v_product_id, v_qty, v_sale_price, v_cost, v_mrp, v_vs_mrp, v_line_profit
    );
  end loop;

  update public.sales
  set
    total_amount = round(v_total_amount, 2),
    total_cost = round(v_total_cost, 2),
    total_profit = round(v_total_amount - v_total_cost, 2)
  where id = p_sale_id
    and business_id = v_bid;

  return jsonb_build_object(
    'sale_id', p_sale_id,
    'total_amount', (select total_amount from public.sales where id = p_sale_id),
    'total_cost', (select total_cost from public.sales where id = p_sale_id),
    'total_profit', (select total_profit from public.sales where id = p_sale_id)
  );
end;
$$;

revoke all on function public.update_sale(uuid, date, text, text, text, jsonb, text, text, text, uuid) from public;
grant execute on function public.update_sale(uuid, date, text, text, text, jsonb, text, text, text, uuid) to authenticated;
