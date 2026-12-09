-- Google Sheet backup: store the spreadsheet id on the business.
--
-- Run this file in the Supabase SQL editor. It is safe to run more than once.
-- It does not add a new RLS policy. `Select own business` and `Update own business`
-- already limit this row to members of the business via current_business_id().
-- A new column on that row is covered by those policies. A policy that only
-- checked `TO authenticated` would allow any signed-in user to read every business.

alter table public.businesses
  add column if not exists google_sheet_id text;

alter table public.businesses
  add column if not exists google_sheet_copied_at timestamptz;

comment on column public.businesses.google_sheet_id is
  'Spreadsheet id for Copy to Google Sheet. Null until a member saves a sheet URL. Existing Select own business and Update own business policies (current_business_id()) already limit read and update to this business.';

comment on column public.businesses.google_sheet_copied_at is
  'When Copy to Google Sheet last finished for this business. Null if it has never been copied.';

alter table public.businesses
  drop constraint if exists businesses_google_sheet_id_format;

alter table public.businesses
  add constraint businesses_google_sheet_id_format
  check (
    google_sheet_id is null
    or google_sheet_id ~ '^[A-Za-z0-9_-]{20,128}$'
  );

-- One spreadsheet id can belong to only one business. Null stays allowed (not configured).
create unique index if not exists businesses_google_sheet_id_uidx
  on public.businesses (google_sheet_id)
  where google_sheet_id is not null;
