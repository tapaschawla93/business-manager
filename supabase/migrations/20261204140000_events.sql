-- Events are sale_tags (the label is the event name) plus entry grids.
-- is_event marks a tag as an event. Existing tags stay is_event = false.
-- Creating an event does not change businesses.default_sale_tag_id (still General unless the user changed it).
-- Dashboard: All tags still sums every expense once.
-- A non-event tag scope still uses COGS from sale_items.
-- An event tag scope uses expenses tagged with that event instead of COGS (no double count).

alter table public.sale_tags
  add column if not exists is_event boolean not null default false;

alter table public.sale_tags
  add column if not exists event_date date;

alter table public.sale_tags
  add column if not exists venue text;

alter table public.sale_tags
  add column if not exists notes text;

alter table public.sales
  add column if not exists client_ref uuid;

alter table public.expenses
  add column if not exists client_ref uuid;

create unique index if not exists sales_business_client_ref_uidx
  on public.sales (business_id, client_ref)
  where client_ref is not null;

create unique index if not exists expenses_business_client_ref_uidx
  on public.expenses (business_id, client_ref)
  where client_ref is not null;


create or replace function public.save_event_entries(
  p_tag_id uuid,
  p_sales jsonb,
  p_expenses jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
  v_sale jsonb;
  v_exp jsonb;
  v_ref uuid;
  v_existing uuid;
  v_result jsonb;
  v_sale_id uuid;
  v_lines jsonb;
  v_saved_sales jsonb := '[]'::jsonb;
  v_saved_expenses jsonb := '[]'::jsonb;
  v_vendor text;
  v_amount numeric;
  v_qty numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  v_bid := public.current_business_id();
  if v_bid is null then
    raise exception 'No business context';
  end if;
  if p_tag_id is null or not exists (
    select 1
    from public.sale_tags st
    where st.id = p_tag_id
      and st.business_id = v_bid
      and st.deleted_at is null
  ) then
    raise exception 'Invalid sale tag';
  end if;

  if p_sales is not null and jsonb_typeof(p_sales) = 'array' then
    for v_sale in select value from jsonb_array_elements(p_sales)
    loop
      if nullif(v_sale->>'client_ref', '') is null then
        raise exception 'client_ref is required';
      end if;
      v_ref := (v_sale->>'client_ref')::uuid;
      select s.id into v_existing
      from public.sales s
      where s.business_id = v_bid
        and s.client_ref = v_ref;

      if v_existing is not null then
        v_saved_sales := v_saved_sales || jsonb_build_array(jsonb_build_object(
          'client_ref', v_ref, 'sale_id', v_existing, 'status', 'existing'
        ));
        continue;
      end if;

      v_lines := v_sale->'lines';
      begin
        v_result := public.save_sale(
          (v_sale->>'date')::date,
          v_sale->>'customer_name',
          v_sale->>'payment_mode',
          v_sale->>'notes',
          v_lines,
          v_sale->>'customer_phone',
          v_sale->>'customer_address',
          nullif(v_sale->>'sale_type', ''),
          p_tag_id,
          true
        );
        v_sale_id := (v_result->>'sale_id')::uuid;
        update public.sales
        set client_ref = v_ref
        where id = v_sale_id
          and business_id = v_bid;
        v_saved_sales := v_saved_sales || jsonb_build_array(jsonb_build_object(
          'client_ref', v_ref, 'sale_id', v_sale_id, 'status', 'created'
        ));
      exception
        when unique_violation then
          select s.id into v_existing
          from public.sales s
          where s.business_id = v_bid
            and s.client_ref = v_ref;
          v_saved_sales := v_saved_sales || jsonb_build_array(jsonb_build_object(
            'client_ref', v_ref, 'sale_id', v_existing, 'status', 'existing'
          ));
      end;
    end loop;
  end if;

  if p_expenses is not null and jsonb_typeof(p_expenses) = 'array' then
    for v_exp in select value from jsonb_array_elements(p_expenses)
    loop
      if nullif(v_exp->>'client_ref', '') is null then
        raise exception 'client_ref is required';
      end if;
      v_ref := (v_exp->>'client_ref')::uuid;
      v_vendor := coalesce(nullif(btrim(coalesce(v_exp->>'vendor_name', '')), ''), '—');
      v_amount := round(coalesce((v_exp->>'total_amount')::numeric, 0), 2);
      v_qty := coalesce((v_exp->>'quantity')::numeric, 1);
      if v_qty is null or v_qty <= 0 then
        v_qty := 1;
      end if;
      if v_amount < 0 then
        raise exception 'Invalid expense amount';
      end if;

      v_existing := null;
      insert into public.expenses (
        business_id,
        date,
        vendor_name,
        vendor_id,
        item_description,
        product_id,
        quantity,
        unit_cost,
        total_amount,
        payment_mode,
        notes,
        update_inventory,
        category,
        expense_tag_id,
        client_ref
      ) values (
        v_bid,
        coalesce((v_exp->>'date')::timestamptz, now()),
        v_vendor,
        nullif(v_exp->>'vendor_id', '')::uuid,
        coalesce(nullif(btrim(coalesce(v_exp->>'item_description', '')), ''), 'Event cost'),
        null,
        v_qty,
        coalesce((v_exp->>'unit_cost')::numeric, v_amount),
        v_amount,
        case when v_exp->>'payment_mode' in ('cash', 'online') then v_exp->>'payment_mode' else 'cash' end,
        nullif(btrim(coalesce(v_exp->>'notes', '')), ''),
        false,
        nullif(btrim(coalesce(v_exp->>'category', '')), ''),
        p_tag_id,
        v_ref
      )
      on conflict (business_id, client_ref) where client_ref is not null do nothing
      returning id into v_existing;

      if v_existing is null then
        select e.id into v_existing
        from public.expenses e
        where e.business_id = v_bid
          and e.client_ref = v_ref;
        v_saved_expenses := v_saved_expenses || jsonb_build_array(jsonb_build_object(
          'client_ref', v_ref, 'expense_id', v_existing, 'status', 'existing'
        ));
      else
        v_saved_expenses := v_saved_expenses || jsonb_build_array(jsonb_build_object(
          'client_ref', v_ref, 'expense_id', v_existing, 'status', 'created'
        ));
      end if;
      v_existing := null;
    end loop;
  end if;

  return jsonb_build_object('sales', v_saved_sales, 'expenses', v_saved_expenses);
end;
$$;

revoke all on function public.save_event_entries(uuid, jsonb, jsonb) from public;
grant execute on function public.save_event_entries(uuid, jsonb, jsonb) to authenticated;

create or replace function public.get_dashboard_kpis(
  p_from date,
  p_to date,
  p_sale_tag_id uuid default null
)
returns table (
  total_revenue numeric(12, 2),
  total_expenses numeric(12, 2),
  inventory_value numeric(12, 2),
  gross_profit numeric(12, 2),
  net_cash numeric(12, 2),
  net_online numeric(12, 2),
  cash_in_hand_total numeric(12, 2),
  sales_count bigint,
  average_sale_value numeric(12, 2)
)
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

  if p_from is null or p_to is null then
    raise exception 'Date range required';
  end if;

  if p_from > p_to then
    raise exception 'Invalid date range (from > to)';
  end if;

  v_bid := public.current_business_id();
  if v_bid is null then
    raise exception 'No business context';
  end if;

  if p_sale_tag_id is not null then
    if not exists (
      select 1
      from public.sale_tags st
      where st.id = p_sale_tag_id
        and st.business_id = v_bid
        and st.deleted_at is null
    ) then
      raise exception 'Invalid sale tag';
    end if;
  end if;

  return query
  with
  sales_agg as (
    select
      sum(s.total_amount)::numeric(12, 2) as total_revenue,
      sum(s.total_amount) filter (where s.payment_mode = 'cash')::numeric(12, 2) as cash_sales,
      sum(s.total_amount) filter (where s.payment_mode = 'online')::numeric(12, 2) as online_sales,
      count(s.id)::bigint as sales_count
    from public.sales s
    where s.business_id = v_bid
      and s.deleted_at is null
      and s.date >= p_from
      and s.date <= p_to
      and (p_sale_tag_id is null or s.sale_tag_id = p_sale_tag_id)
  ),
  -- All tags: every expense once (includes event-tagged expenses).
  -- Single non-event tag: COGS from sale_items (unchanged).
  -- Single event tag (sale_tags.is_event): expenses with expense_tag_id = that tag, not COGS,
  -- so product cost snapshots are not added on top of the event's cost rows.
  counter_agg as (
    select * from (
      select
        coalesce(sum(e.total_amount), 0)::numeric(12, 2) as total_out,
        coalesce(sum(e.total_amount) filter (where e.payment_mode = 'cash'), 0)::numeric(12, 2) as cash_out,
        coalesce(sum(e.total_amount) filter (where e.payment_mode = 'online'), 0)::numeric(12, 2) as online_out
      from public.expenses e
      where e.business_id = v_bid
        and e.deleted_at is null
        and (e.date::date) >= p_from
        and (e.date::date) <= p_to
    ) x
    where p_sale_tag_id is null
    union all
    select * from (
      select
        coalesce(
          sum(round((si.quantity * si.cost_price_snapshot)::numeric, 2)),
          0
        )::numeric(12, 2) as total_out,
        coalesce(
          sum(round((si.quantity * si.cost_price_snapshot)::numeric, 2)) filter (where s.payment_mode = 'cash'),
          0
        )::numeric(12, 2) as cash_out,
        coalesce(
          sum(round((si.quantity * si.cost_price_snapshot)::numeric, 2)) filter (where s.payment_mode = 'online'),
          0
        )::numeric(12, 2) as online_out
      from public.sale_items si
      join public.sales s on s.id = si.sale_id
      where s.business_id = v_bid
        and s.deleted_at is null
        and s.date >= p_from
        and s.date <= p_to
        and s.sale_tag_id = p_sale_tag_id
    ) y
    where p_sale_tag_id is not null
      and not coalesce((select st.is_event from public.sale_tags st where st.id = p_sale_tag_id), false)
    union all
    select * from (
      select
        coalesce(sum(e.total_amount), 0)::numeric(12, 2) as total_out,
        coalesce(sum(e.total_amount) filter (where e.payment_mode = 'cash'), 0)::numeric(12, 2) as cash_out,
        coalesce(sum(e.total_amount) filter (where e.payment_mode = 'online'), 0)::numeric(12, 2) as online_out
      from public.expenses e
      where e.business_id = v_bid
        and e.deleted_at is null
        and (e.date::date) >= p_from
        and (e.date::date) <= p_to
        and e.expense_tag_id = p_sale_tag_id
    ) z
    where p_sale_tag_id is not null
      and coalesce((select st.is_event from public.sale_tags st where st.id = p_sale_tag_id), false)
  ),
  inv_val as (
    select
      coalesce(
        sum(round((ii.current_stock * ii.unit_cost)::numeric, 2)),
        0
      )::numeric(12, 2) as inventory_value
    from public.inventory_items ii
    where ii.business_id = v_bid
  )
  select
    coalesce(sa.total_revenue, 0)::numeric(12, 2) as total_revenue,
    coalesce(ca.total_out, 0)::numeric(12, 2) as total_expenses,
    coalesce(iv.inventory_value, 0)::numeric(12, 2) as inventory_value,
    (coalesce(sa.total_revenue, 0) - coalesce(ca.total_out, 0))::numeric(12, 2) as gross_profit,
    (coalesce(sa.cash_sales, 0) - coalesce(ca.cash_out, 0))::numeric(12, 2) as net_cash,
    (coalesce(sa.online_sales, 0) - coalesce(ca.online_out, 0))::numeric(12, 2) as net_online,
    (
      (coalesce(sa.cash_sales, 0) - coalesce(ca.cash_out, 0))
      + (coalesce(sa.online_sales, 0) - coalesce(ca.online_out, 0))
    )::numeric(12, 2) as cash_in_hand_total,
    coalesce(sa.sales_count, 0)::bigint as sales_count,
    case
      when coalesce(sa.sales_count, 0) = 0 then 0::numeric(12, 2)
      else (coalesce(sa.total_revenue, 0) / coalesce(sa.sales_count, 0))::numeric(12, 2)
    end as average_sale_value
  from sales_agg sa
  cross join counter_agg ca
  cross join inv_val iv;
end;
$$;

revoke all on function public.get_dashboard_kpis(date, date, uuid) from public;
grant execute on function public.get_dashboard_kpis(date, date, uuid) to authenticated;

create or replace function public.get_monthly_performance(
  p_from date,
  p_to date,
  p_sale_tag_id uuid default null
)
returns table (
  month int,
  year int,
  revenue numeric(12, 2),
  expenses numeric(12, 2),
  profit numeric(12, 2)
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
  v_start_month date;
  v_end_month date;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_from is null or p_to is null then
    raise exception 'Date range required';
  end if;
  if p_from > p_to then
    raise exception 'Invalid date range (from > to)';
  end if;

  v_bid := public.current_business_id();
  if v_bid is null then
    raise exception 'No business context';
  end if;

  if p_sale_tag_id is not null then
    if not exists (
      select 1
      from public.sale_tags st
      where st.id = p_sale_tag_id
        and st.business_id = v_bid
        and st.deleted_at is null
    ) then
      raise exception 'Invalid sale tag';
    end if;
  end if;

  v_start_month := date_trunc('month', p_from)::date;
  v_end_month := date_trunc('month', p_to)::date;

  return query
  with month_series as (
    select generate_series(v_start_month::timestamp, v_end_month::timestamp, interval '1 month')::date as month_start
  ),
  sales_monthly as (
    select
      date_trunc('month', s.date::timestamp)::date as month_start,
      sum(s.total_amount)::numeric(12, 2) as revenue
    from public.sales s
    where s.business_id = v_bid
      and s.deleted_at is null
      and s.date >= p_from
      and s.date <= p_to
      and (p_sale_tag_id is null or s.sale_tag_id = p_sale_tag_id)
    group by 1
  ),
  expense_monthly as (
    select
      date_trunc('month', (e.date::date)::timestamp)::date as month_start,
      sum(e.total_amount)::numeric(12, 2) as amt
    from public.expenses e
    where e.business_id = v_bid
      and e.deleted_at is null
      and (e.date::date) >= p_from
      and (e.date::date) <= p_to
      and p_sale_tag_id is null
    group by 1
  ),
  cogs_monthly as (
    select
      date_trunc('month', s.date::timestamp)::date as month_start,
      sum(round((si.quantity * si.cost_price_snapshot)::numeric, 2))::numeric(12, 2) as amt
    from public.sale_items si
    join public.sales s on s.id = si.sale_id
    where s.business_id = v_bid
      and s.deleted_at is null
      and s.date >= p_from
      and s.date <= p_to
      and p_sale_tag_id is not null
      and s.sale_tag_id = p_sale_tag_id
      and not coalesce((select st.is_event from public.sale_tags st where st.id = p_sale_tag_id), false)
    group by 1
  ),
  event_expense_monthly as (
    select
      date_trunc('month', (e.date::date)::timestamp)::date as month_start,
      sum(e.total_amount)::numeric(12, 2) as amt
    from public.expenses e
    where e.business_id = v_bid
      and e.deleted_at is null
      and (e.date::date) >= p_from
      and (e.date::date) <= p_to
      and p_sale_tag_id is not null
      and e.expense_tag_id = p_sale_tag_id
      and coalesce((select st.is_event from public.sale_tags st where st.id = p_sale_tag_id), false)
    group by 1
  ),
  cost_or_expense_monthly as (
    select * from expense_monthly
    union all
    select * from cogs_monthly
    union all
    select * from event_expense_monthly
  )
  select
    extract(month from ms.month_start)::int as month,
    extract(year from ms.month_start)::int as year,
    coalesce(sm.revenue, 0)::numeric(12, 2) as revenue,
    coalesce(ce.amt, 0)::numeric(12, 2) as expenses,
    (coalesce(sm.revenue, 0) - coalesce(ce.amt, 0))::numeric(12, 2) as profit
  from month_series ms
  left join sales_monthly sm on sm.month_start = ms.month_start
  left join cost_or_expense_monthly ce on ce.month_start = ms.month_start
  order by ms.month_start;
end;
$$;

revoke all on function public.get_monthly_performance(date, date, uuid) from public;
grant execute on function public.get_monthly_performance(date, date, uuid) to authenticated;
