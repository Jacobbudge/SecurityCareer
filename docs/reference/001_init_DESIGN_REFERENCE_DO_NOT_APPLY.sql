-- Work Hub: initial schema. Single-user app; every row is owned by auth.uid().
-- Clients are CODES ONLY. Never store real client names or identifiers.

create type work_area as enum (
  'incident_response', 'vulnerability_mgmt', 'm365_hardening',
  'compliance', 'client_advisory', 'team_process'
);
create type item_status as enum ('open', 'in_progress', 'blocked', 'done');
create type severity_level as enum ('low', 'medium', 'high', 'critical');

create table clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  code text not null,                       -- e.g. C-014
  label text,                               -- generic only, e.g. "legal, 40 users"
  qsr_cadence_months int not null default 3,
  next_qsr_date date,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, code)
);

create table risks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid references clients(id) on delete cascade,
  title text not null,
  severity severity_level not null default 'medium',
  status item_status not null default 'open',
  review_date date,
  created_at timestamptz not null default now()
);

create table exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid references clients(id) on delete cascade,
  description text not null,
  reason text,
  expiry_date date,
  created_at timestamptz not null default now()
);

create table actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  title text not null,
  area work_area not null,
  due_date date,
  status item_status not null default 'open',
  priority int not null default 2 check (priority between 1 and 3),
  recurrence text,                          -- e.g. 'weekly', 'monthly', null
  created_at timestamptz not null default now()
);

create table log_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  entry_date date not null default current_date,
  area work_area not null,
  summary text not null,
  outcome text,
  created_at timestamptz not null default now()
);

create table templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  type text not null,                       -- 'qsr', 'post_incident', 'exception', 'other'
  content text not null default '',
  updated_at timestamptz not null default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  source text not null default 'manual',    -- 'manual' or 'ics'
  external_uid text,
  unique (user_id, source, external_uid)
);

create table assistant_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  proposed_at timestamptz not null default now(),
  target_table text not null,
  operation text not null check (operation in ('insert', 'update', 'delete')),
  payload jsonb not null,
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'rejected')),
  decided_at timestamptz,
  result text
);

-- Row-level security: only the owner can see or change anything.
do $$
declare t text;
begin
  foreach t in array array[
    'clients','risks','exceptions','actions','log_entries',
    'templates','events','assistant_changes'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "owner only" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t
    );
  end loop;
end $$;

create index on actions (user_id, status, due_date);
create index on log_entries (user_id, entry_date desc);
create index on clients (user_id, next_qsr_date);
