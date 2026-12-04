-- The default tag labelled General must stay a normal tag.
-- Creating or renaming an event to that name (any capitalization, trimmed) is rejected.

create or replace function public.sale_tags_reject_general_event()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(new.is_event, false) and lower(btrim(coalesce(new.label, ''))) = 'general' then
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
