-- Applied to PersonalWorkbench on 2026-12-07 (migration: calendar_import_settings_and_event_constraint).
-- Replaces the partial index from 002 (not usable by API upserts) with a real unique constraint.

drop index if exists public.events_user_source_uid_idx;
alter table public.events
  add constraint events_user_source_uid_key unique (user_id, source, external_uid);

create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  ics_url text check (ics_url is null or ics_url ~* '^(https|webcal)://'),
  ics_title_mode text not null default 'scrubbed' check (ics_title_mode in ('scrubbed','busy')),
  ics_last_synced_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "Owner only" on public.user_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
