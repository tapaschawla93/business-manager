# Fresh test database

Use this when you need an empty Postgres database that matches the app. Do not point these steps at the production Supabase project, and do not change Vercel settings.

## What to run

`supabase db reset` (Supabase CLI, local stack) applies only the files in `supabase/migrations/`, in filename order. It does not run `supabase/schema.sql`.

`schema.sql` is a snapshot of the finished database. Loading it and then replaying migrations fails: later files try to `CREATE OR REPLACE` functions that already have a different return type (`get_dashboard_kpis` in `20260326120000_inventory_vendors.sql` is the one that stops first).

## Steps

1. Install the [Supabase CLI](https://supabase.com/docs/guides/local-development) and Docker.
2. From the repository root, start the local stack if it is not already running: `supabase start`.
3. Reset the local database so every migration runs on an empty project: `supabase db reset`.
4. The first file is `20250301000000_baseline_businesses_profiles.sql`. It creates `public.businesses` and `public.profiles` only when they are missing. Production already has those tables, so the same file does not replace later functions such as `current_business_id`.
5. `20260326120000_inventory_vendors.sql` drops `get_dashboard_kpis()` before recreating it. That drop matters on a fresh replay, because `20250330150000_dashboard_v1_rpcs.sql` created the function with a different return row. A database that already applied `20260326120000` does not run the file again.

After reset, the local API URL and keys are printed by `supabase status`. Point a separate `.env.local` at that local project if you want the Next.js app to talk to it. Do not overwrite the production env vars.

## If `supabase db reset` is not available

Apply the SQL files in `supabase/migrations/` yourself, in filename order, on an empty database that already has the Supabase `auth` schema (`auth.uid()`, `auth.users`). Skip `supabase/schema.sql`.

The historical migration `20260326120000` was edited to add `drop function if exists public.get_dashboard_kpis();` before the new return type. That edit is not re-applied on a database whose migration history already contains version `20260326120000`. If a future `supabase db push` reports that the local file no longer matches the remote history for that version, do not repair or re-run it against production. The production function is already the later signature from the migrations that followed.

## New SQL to apply on an existing project

On the live database, run `supabase/migrations/20261205120000_normalize_tag_label_and_delete_sale_tag.sql` if it is not applied yet, and run `supabase/migrations/20261209120000_businesses_google_sheet_id.sql` to add the Google Sheet columns. That file is idempotent (`add column if not exists`). It does not add a new RLS policy: members of the business can already read and update their own `businesses` row.

Do not paste `20250301000000_baseline_businesses_profiles.sql` there. That file is dated before migrations that are already applied, so a plain `supabase db push` skips it. To apply both new files from the CLI, including that earlier baseline, use `supabase db push --include-all`. The baseline only creates `businesses` and `profiles` when they are missing, so on the live database it does nothing else.

`20261205120000` adds `normalize_tag_label`, updates the trigger that rejects an event named General and a rename of General, and adds `delete_sale_tag`. It does not hard-delete tags.
