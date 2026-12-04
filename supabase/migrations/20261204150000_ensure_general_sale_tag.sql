-- Idempotent repair: every business should have a tag labelled 'General' (capital G)
-- and businesses.default_sale_tag_id should point at it when no default is set.
-- A case-insensitive match on 'general' counts as already present — those labels are not renamed.
-- A default the user already chose is left alone. Event creation does not run this.

insert into public.sale_tags (business_id, label)
select b.id, 'General'
from public.businesses b
where not exists (
  select 1
  from public.sale_tags t
  where t.business_id = b.id
    and t.deleted_at is null
    and lower(btrim(t.label)) = 'general'
);

update public.businesses b
set default_sale_tag_id = picked.id
from (
  select distinct on (t.business_id) t.business_id, t.id
  from public.sale_tags t
  where t.deleted_at is null
    and lower(btrim(t.label)) = 'general'
  order by t.business_id, t.created_at asc
) picked
where b.id = picked.business_id
  and b.default_sale_tag_id is null;

-- Rows left without a tag (possible if a tag delete nulled the FK) pick up the default.
update public.sales s
set sale_tag_id = b.default_sale_tag_id
from public.businesses b
where s.business_id = b.id
  and s.sale_tag_id is null
  and b.default_sale_tag_id is not null;

update public.expenses e
set expense_tag_id = b.default_sale_tag_id
from public.businesses b
where e.business_id = b.id
  and e.expense_tag_id is null
  and b.default_sale_tag_id is not null;
