-- Tag and event maintenance.
--
-- normalize_tag_label folds Unicode spaces (including U+00A0) into ASCII spaces
-- before trim, so "General" cannot be smuggled past the event-name rule.
-- delete_sale_tag soft-deletes a tag or event and moves its sales and expenses
-- onto the business General tag. The General tag and the business default tag
-- cannot be deleted. Idempotent: create or replace, drop trigger, recreate.

create or replace function public.normalize_tag_label(p_label text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  -- NBSP, ogham, en/em and other U+2000 spaces, line/paragraph separators,
  -- narrow NBSP, medium mathematical space, ideographic space, BOM.
  v_spaces constant text := U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
  v_text text;
begin
  v_text := translate(coalesce(p_label, ''), v_spaces, repeat(' ', char_length(v_spaces)));
  v_text := regexp_replace(v_text, '[[:space:]]+', ' ', 'g');
  return btrim(v_text);
end;
$$;

revoke all on function public.normalize_tag_label(text) from public;
grant execute on function public.normalize_tag_label(text) to authenticated;

create or replace function public.sale_tags_reject_general_event()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if lower(public.normalize_tag_label(old.label)) = 'general'
       and lower(public.normalize_tag_label(new.label)) is distinct from 'general' then
      raise exception 'The General tag cannot be renamed';
    end if;
  end if;
  if coalesce(new.is_event, false)
     and lower(public.normalize_tag_label(new.label)) = 'general' then
    raise exception 'The General tag cannot be an event';
  end if;
  return new;
end;
$$;

drop trigger if exists sale_tags_reject_general_event on public.sale_tags;
create trigger sale_tags_reject_general_event
before insert or update of label, is_event on public.sale_tags
for each row
execute function public.sale_tags_reject_general_event();

create or replace function public.delete_sale_tag(p_tag_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bid uuid;
  v_label text;
  v_default uuid;
  v_dest uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  v_bid := public.current_business_id();
  if v_bid is null then
    raise exception 'No business context';
  end if;

  select st.label
    into v_label
  from public.sale_tags st
  where st.id = p_tag_id
    and st.business_id = v_bid
    and st.deleted_at is null;

  if not found then
    raise exception 'Tag not found';
  end if;

  select b.default_sale_tag_id
    into v_default
  from public.businesses b
  where b.id = v_bid;

  if v_default = p_tag_id then
    raise exception 'The default tag cannot be deleted';
  end if;

  if lower(public.normalize_tag_label(v_label)) = 'general' then
    raise exception 'The General tag cannot be deleted';
  end if;

  select st.id
    into v_dest
  from public.sale_tags st
  where st.business_id = v_bid
    and st.deleted_at is null
    and st.id <> p_tag_id
    and lower(public.normalize_tag_label(st.label)) = 'general'
  order by st.created_at
  limit 1;

  if v_dest is null and v_default is not null and v_default <> p_tag_id then
    select st.id
      into v_dest
    from public.sale_tags st
    where st.id = v_default
      and st.business_id = v_bid
      and st.deleted_at is null;
  end if;

  if v_dest is null then
    raise exception 'No General tag to receive sales and expenses';
  end if;

  update public.sales
  set sale_tag_id = v_dest
  where sale_tag_id = p_tag_id
    and business_id = v_bid;

  update public.expenses
  set expense_tag_id = v_dest
  where expense_tag_id = p_tag_id
    and business_id = v_bid;

  update public.sale_tags
  set deleted_at = now()
  where id = p_tag_id
    and business_id = v_bid
    and deleted_at is null;
end;
$$;

revoke all on function public.delete_sale_tag(uuid) from public;
grant execute on function public.delete_sale_tag(uuid) to authenticated;

comment on function public.delete_sale_tag(uuid) is
  'Soft-deletes a sale tag or event in the current business and moves its sales and expenses to General.';
