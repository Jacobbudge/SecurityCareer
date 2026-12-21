-- Applied to PersonalWorkbench on 2026-12-21 (migration: tickets_qsr_access_and_risk_fields).
-- Adds: tickets, qsr_reviews, qsr_check_items, access_items; optional risk and exception fields.
-- Existing data is untouched. Every new table: user_id = auth.uid(), RLS owner-only, updated_at trigger.

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ticket_number text not null check (ticket_number ~ '^[0-9]{1,12}$'),
  client_id uuid references public.clients(id) on delete set null,
  title text not null check (char_length(title) <= 200),
  status text not null default 'open' check (status in ('open','in_progress','waiting','closed')),
  kind text not null default 'event' check (kind in ('event','incident','request','other')),
  checked text check (char_length(checked) <= 1000),
  closing_note text check (char_length(closing_note) <= 1000),
  opened_on date not null default current_date,
  closed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, ticket_number)
);

create table if not exists public.qsr_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  period text not null check (char_length(period) <= 20),
  review_date date,
  reviewer text check (char_length(reviewer) <= 60),
  pack_status text not null default 'not_started'
    check (pack_status in ('not_started','draft','in_review','ready','delivered')),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id, period)
);

create table if not exists public.qsr_check_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  qsr_id uuid not null references public.qsr_reviews(id) on delete cascade,
  label text not null check (char_length(label) <= 200),
  state text not null default 'todo' check (state in ('todo','ok','issue','unknown')),
  note text check (char_length(note) <= 500),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.access_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  system text not null check (char_length(system) <= 80),
  status text not null default 'requested' check (status in ('requested','pending','granted','blocked')),
  owner text check (char_length(owner) <= 60),
  follow_up_date date,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['tickets','qsr_reviews','qsr_check_items','access_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Owner only" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create index %I on public.%I (user_id)', t || '_user_idx', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_set_updated_at', t);
  end loop;
end $$;

create index if not exists tickets_user_status_idx on public.tickets (user_id, status, opened_on desc);
create index if not exists qsr_check_items_qsr_idx on public.qsr_check_items (qsr_id, sort);
create index if not exists tickets_client_idx on public.tickets (client_id);
create index if not exists qsr_reviews_client_idx on public.qsr_reviews (client_id);
create index if not exists access_items_followup_idx on public.access_items (user_id, follow_up_date);

alter table public.risks
  add column if not exists impact int check (impact between 1 and 5),
  add column if not exists likelihood int check (likelihood between 1 and 5),
  add column if not exists control text check (char_length(control) <= 300),
  add column if not exists owner text check (char_length(owner) <= 60),
  add column if not exists due_date date,
  add column if not exists evidence text check (char_length(evidence) <= 300),
  add column if not exists treatment text check (treatment in ('mitigate','accept','transfer','avoid','investigate'));

alter table public.exceptions
  add column if not exists accepted_by text check (char_length(accepted_by) <= 60),
  add column if not exists next_review date;

-- The assistant may propose changes to the new tables too.
alter table public.assistant_changes drop constraint if exists assistant_changes_target_table_check;
alter table public.assistant_changes add constraint assistant_changes_target_table_check
  check (target_table in ('actions','log_entries','risks','exceptions','clients','events','templates','tickets','access_items'));
