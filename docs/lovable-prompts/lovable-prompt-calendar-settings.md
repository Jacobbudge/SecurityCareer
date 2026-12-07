# Lovable prompt: calendar settings and sync

Paste this into Lovable.

```
Add a Settings screen (reachable from the menu) with a "Calendar" section.

Backend already exists in Supabase. Do not create or change tables.

Table public.user_settings (one row per user, owner-only RLS):
  user_id uuid (primary key, defaults to auth.uid()),
  ics_url text, ics_title_mode text ('scrubbed' | 'busy'),
  ics_last_synced_at timestamptz.

Calendar section:
- A text input "Calendar link (ICS)" with helper text: "Paste a private ICS/iCal link from
  Google Calendar or Outlook. Treat it like a password."
- Mask the saved link after saving (show only the first 20 characters and "...").
  Never display it in full again, never log it, never put it in the URL.
- A choice for event titles: "Clean titles (remove emails, IPs, hostnames)" (value scrubbed)
  or "Show as Busy only" (value busy).
- A "Save" button that upserts the single user_settings row for the signed-in user
  (supabase.from('user_settings').upsert({ user_id, ics_url, ics_title_mode })).
- A "Sync now" button that calls the Supabase Edge Function "import-calendar" with
  supabase.functions.invoke('import-calendar') and shows the result:
  "Imported N events, removed M" or the error message returned by the function.
  Disable the button while it runs.
- Show "Last synced: <relative time>" from ics_last_synced_at.
- Show a notice: "Do not put client names or identifiers in calendar event titles."

Also:
- Today and Plan screens should show events from public.events (columns: title, start, "end",
  source). Imported events have source = 'ics'; show a small calendar icon on them. Imported
  events are read-only in the UI (no edit or delete); manual events stay editable.
- Trigger a silent sync when the app opens if ics_url is set and the last sync was more than
  30 minutes ago.
- Mobile first, same style as the rest of the app.
```
