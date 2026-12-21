-- Applied to PersonalWorkbench on 2026-12-21 (migration: notes).
-- A saved knowledge base: playbooks, lessons and saved answers the assistant can search.

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  body text not null check (char_length(body) <= 4000),
  kind text not null default 'playbook' check (kind in ('playbook','lesson','answer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notes enable row level security;

create policy "Owner only" on public.notes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists notes_user_idx on public.notes (user_id, updated_at desc);

create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

alter table public.assistant_changes drop constraint if exists assistant_changes_target_table_check;
alter table public.assistant_changes add constraint assistant_changes_target_table_check
  check (target_table in ('actions','log_entries','risks','exceptions','clients','events','templates','tickets','access_items','notes'));
