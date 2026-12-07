# Lovable prompt: connect the Assistant screen to the backend

Paste this into Lovable.

```
The Assistant screen already exists (src/routes/_authenticated/assistant.tsx) with a placeholder
src/lib/assistant.ts. Connect it to the real backend. Do not create or change tables. Do not call any
AI provider from the browser, and do not use the Lovable AI gateway for this: the model call is
handled by a Supabase Edge Function named "assistant" using the user's own API key.

IMPORTANT CHANGE: the Edge Function saves both the user message and the assistant reply to
public.chat_messages itself. Remove the client-side inserts into chat_messages (currently one before
and one after askAssistant), otherwise every message is stored twice. The screen should only READ
chat_messages (oldest first) and refresh it after each reply.

Backend: supabase.functions.invoke('assistant', { body }) (POST JSON, user is signed in).

1) Send a chat message:
   body = { action: 'chat', message: string }
   Success (200): { reply: string, proposals: [{ id, summary, target_table, operation, payload }] }
   Errors return { error: string }: 400 (e.g. the message contained an email, IP, hostname or web
   address), 429 (daily limit), 503 (assistant not configured), 500. Show the error in a dismissible
   banner above the input. On 400 keep the text in the input so the user can edit it.
   Replace askAssistant so it calls this and returns the reply and proposals.

2) Approve or reject a proposal:
   body = { action: 'decide', id: <proposal id>, decision: 'approve' | 'reject', confirm_delete?: true }
   Success: { status: 'applied' | 'rejected' }.
   If an approval returns { needs_confirm_delete: true }, show a separate confirmation dialog:
   "This will permanently delete a record. Delete?" and only then call again with confirm_delete: true.
   On other errors show the error and keep the card so the user can retry or reject.

UI:
- Keep the existing chat layout. Show a typing indicator while waiting.
- Keep showing the privacy notice under the input (use the existing <PrivacyNotice />).
- After a reply that contains proposals, show each as a card under the assistant message: the summary
  as the title, a badge for the operation (Add / Change / Delete) and the target (Action, Log entry,
  Risk, Exception, Client), a collapsible "Details" listing the payload fields as readable
  key/value rows, and two buttons: Approve and Reject. Disable both while a request runs.
  After success replace the card with a one-line result ("Added", "Updated", "Deleted" or "Rejected")
  and invalidate the react-query caches for actions, clients, risks, exceptions and log entries so
  Today, Clients and Log refresh.
- On open, also load still-pending proposals from public.assistant_changes (decision = 'pending',
  newest first; the summary is payload->>'_summary') so cards survive a reload. Hide the '_summary'
  key in Details. The table has columns id, target_table, operation, payload, decision, proposed_at.
- Delete proposals: red button labelled "Review delete".
- Add a "New chat" menu item that only clears the visible conversation on screen (do not delete
  stored messages).
- Note for the database layer: tables public.assistant_changes and public.user_settings, and the
  column events.external_uid, were added directly in Supabase. Please refresh the generated types so
  the code can use them.
```
