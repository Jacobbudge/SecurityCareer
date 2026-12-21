# Lovable prompt: tickets, QSR tracker and access tracker

Paste this into Lovable. It changes the schema, so it has to go through Lovable (the app repo's AGENTS.md
forbids hand-written migrations there). Once it is applied and the types are refreshed, ask Claude Code to
extend the assistant allowlist (validate.ts) to the new tables.

```
Add three small features to Daybook. Keep the existing look, the bottom tab bar and the rules already in
this app: every text-entry form shows <PrivacyNotice />, clients are shown by code only, mobile first with
large tap targets, light and dark mode. Never ask for or store client names, IPs, hostnames, usernames or
tenant IDs.

SCHEMA (new migration). Every new table has: id uuid primary key default gen_random_uuid(),
user_id uuid not null default auth.uid(), created_at and updated_at timestamptz default now(), row level
security enabled with a single "Owner only" policy for all commands (user_id = (select auth.uid())),
and an index on user_id. Use text columns with check constraints for the value lists, like the existing
tables. Do not drop or change existing data.

1) tickets: ticket_number text not null (the PSA ticket number, digits only),
   client_id uuid references clients(id) on delete set null,
   title text not null (max 200),
   status text not null default 'open' check in ('open','in_progress','waiting','closed'),
   kind text not null default 'event' check in ('event','incident','request','other'),
   checked text (what I checked, max 1000),
   closing_note text (max 1000),
   opened_on date not null default current_date, closed_on date.
   Unique (user_id, ticket_number).

2) qsr_reviews: client_id uuid not null references clients(id) on delete cascade,
   period text not null (for example 'Q4 2026'),
   review_date date, reviewer text (a role or first name only, max 60),
   pack_status text not null default 'not_started'
     check in ('not_started','draft','in_review','ready','delivered'),
   notes text (max 1000). Unique (user_id, client_id, period).

3) qsr_check_items: qsr_id uuid not null references qsr_reviews(id) on delete cascade,
   label text not null (max 200),
   state text not null default 'todo' check in ('todo','ok','issue','unknown'),
   note text (max 500), sort int not null default 0.
   'unknown' means the evidence is missing or stale. It is not the same as 'ok'.

4) access_items: system text not null (for example Barracuda, RMM, Sophos; max 80),
   status text not null default 'requested' check in ('requested','pending','granted','blocked'),
   owner text (who can grant it: a role or first name only, max 60),
   follow_up_date date, notes text (max 500).

5) Extend risks with nullable columns: impact int check between 1 and 5, likelihood int check between 1 and 5,
   control text (max 300), owner text (client-side owner, a role only, max 60), due_date date,
   evidence text (max 300),
   treatment text check in ('mitigate','accept','transfer','avoid','investigate').
   Extend exceptions with nullable: accepted_by text (a role, for example 'Managing director', max 60),
   next_review date.

SCREENS

A) Tickets (new route /tickets, add "Tickets" to the sidebar and the phone menu).
   - List: newest first, filter by status (default: not closed). Each row shows ticket number, title,
     client code and status.
   - Add / edit in a drawer: ticket number, title, client (select by code), kind, status, "What I checked",
     closing note. When status becomes closed, set closed_on to today.
   - On a ticket: a "Copy closing note" button that copies the closing note to the clipboard, and a
     "Close ticket" button that sets status closed and closed_on.
   - The "closing note" textarea has the privacy notice above it.

B) QSR (on the existing client page, a new section "QSR" above Risks).
   - Shows the current review (latest period) with review date, reviewer and pack status, and the check
     items. "Start QSR" creates a review for the chosen period and pre-fills these check items:
       Scope and dates confirmed
       Patch / vulnerability data is current
       Email security data is current
       Endpoint / MDR data is current
       Identity / MFA data is current
       Backup data is current
       Figures agree between sources
       Risk register updated
       Executive summary leads with business impact
       Every action has an owner and a due date
       Named reviewer has checked the pack
   - Each item cycles todo / ok / issue / unknown. Show a short line under the section: "Unknown means
     coverage is unknown, not zero risk."
   - The risk form and the exception form gain the new optional fields.

C) Access tracker (new section on the Settings screen, "Access and onboarding").
   - A simple list of systems with status, owner, follow-up date. Overdue follow-ups show in the
     destructive colour. Add, edit, delete.
   - On Today, show a line "Access follow-ups due" (count, linking to Settings) when any are due today or
     earlier.

Add tests for the pure logic (the default check items, the close-ticket date rule, overdue follow-ups) and
keep the existing tests passing.
```
