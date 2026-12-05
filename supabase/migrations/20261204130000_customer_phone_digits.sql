-- Match customers by digit-normalized phone so +91 / leading-0 variants reuse one row.
-- Stored phone text is left as entered (existing customers are not rewritten).

create or replace function public.normalize_phone_digits(p_input text)
returns text
language plpgsql
immutable
as $$
declare
  d text;
begin
  if p_input is null then
    return null;
  end if;
  d := regexp_replace(p_input, '\D', '', 'g');
  if length(d) < 7 then
    return null;
  end if;
  if length(d) = 12 and left(d, 2) = '91' then
    d := right(d, 10);
  elsif length(d) = 11 and left(d, 1) = '0' then
    d := right(d, 10);
  end if;
  if length(d) < 7 then
    return null;
  end if;
  return d;
end;
$$;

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
      and c.deleted_at is null
      and (
        c.phone = v_customer_phone
        or (
          public.normalize_phone_digits(v_customer_phone) is not null
          and public.normalize_phone_digits(c.phone) = public.normalize_phone_digits(v_customer_phone)
        )
      )
    order by (c.phone = v_customer_phone) desc, c.created_at asc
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
      and c.deleted_at is null
      and (
        c.phone = v_customer_phone
        or (
          public.normalize_phone_digits(v_customer_phone) is not null
          and public.normalize_phone_digits(c.phone) = public.normalize_phone_digits(v_customer_phone)
        )
      )
    order by (c.phone = v_customer_phone) desc, c.created_at asc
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
