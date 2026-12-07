-- Applied to PersonalWorkbench on 2026-12-07 (migration: add_assistant_audit_and_event_dedupe).
-- Builds on the base schema Lovable created. Keep this file in supabase/migrations/.

create table if not exists public.assistant_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  proposed_at timestamptz not null default now(),
  target_table text not null check (target_table in ('actions','log_entries','risks','exceptions','clients','events','templates')),
  operation text not null check (operation in ('insert','update','delete')),
  payload jsonb not null,
  decision text not null default 'pending' check (decision in ('pending','approved','rejected')),
  decided_at timestamptz,
  result text
);

alter table public.assistant_changes enable row level security;

create policy "Owner only" on public.assistant_changes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists assistant_changes_user_decision_idx
  on public.assistant_changes (user_id, decision, proposed_at desc);

alter table public.events add column if not exists external_uid text;
create unique index if not exists events_user_source_uid_idx
  on public.events (user_id, source, external_uid)
  where external_uid is not null;

alter table public.clients
  add constraint clients_user_code_key unique (user_id, code);

create index if not exists actions_user_status_due_idx on public.actions (user_id, status, due_date);
create index if not exists log_entries_user_date_idx on public.log_entries (user_id, entry_date desc);
create index if not exists clients_user_qsr_idx on public.clients (user_id, next_qsr_date);
