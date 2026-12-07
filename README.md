# Work Hub (SecurityCareer)

Personal, single-user, mobile-first tool for planning and tracking my security team lead work.
Stack: Lovable (UI), Supabase (database, auth, edge functions), GitHub, Claude Code.

**Rules:** client codes only (e.g. C-014). No client names, IPs, hostnames, usernames or logs. Never commit secrets.

## Layout
- `CLAUDE.md`: project instructions and status for Claude Code.
- `supabase/functions/import-calendar/`: ICS calendar import (recurrence and time-zone aware).
- `supabase/functions/assistant/`: assistant with approve/reject changes (`chat` and `decide` actions).
- `supabase/applied-migrations/`: SQL already applied to the PersonalWorkbench project. Do not re-run.
- `docs/lovable-prompts/`: prompts for the Settings and Assistant screens.
- `docs/reference/`: original schema design, for reference only. Do not apply.

## Secrets (Supabase > Edge Functions > Secrets, never in the repo)
- `ANTHROPIC_API_KEY` for the assistant. Optional `ASSISTANT_MODEL` (default `claude-sonnet-5-5`).
