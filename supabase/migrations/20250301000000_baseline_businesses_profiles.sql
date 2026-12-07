-- Fresh-database baseline.
--
-- Migrations from 20250324120000 onward ALTER public.profiles and public.businesses.
-- Those tables were created outside this folder (the original Supabase project /
-- schema.sql) and are already present in production. This file only creates them
-- when they are missing, so `supabase db reset` can start from an empty database.
--
-- On a database that already applied every later migration, this file is still
-- pending the first time it is pushed. Every statement below is a no-op when the
-- object already exists, and it does not replace functions that later migrations
-- have already updated (current_business_id, save_sale, and so on).

-- Create the shared updated_at trigger function only when it is missing.
-- Production already has this function; replacing it is unnecessary.
do $$
begin
  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'set_current_timestamp_updated_at'
  ) then
    execute $fn$
      create function public.set_current_timestamp_updated_at()
      returns trigger
      language plpgsql
      as $body$
      begin
        new.updated_at = now();
        return new;
      end;
      $body$
    $fn$;
  end if;
end $$;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
