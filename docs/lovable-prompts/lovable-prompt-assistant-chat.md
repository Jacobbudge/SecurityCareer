# Lovable prompt: assistant chat with approve/reject

Paste this into Lovable.

```
Build the Assistant tab. Backend already exists. Do not create or change tables, and do not call
any AI provider from the browser.

Backend: Supabase Edge Function "assistant" (POST, JSON), called with
supabase.functions.invoke('assistant', { body }).

1) Send a chat message:
   body = { action: 'chat', message: string }
   Success (200): { reply: string, proposals: [{ id, summary, target_table, operation, payload }] }
   Errors: { error: string } with status 400 (e.g. message contained an email, IP, hostname or web
   address), 429 (daily limit), 503 (assistant not configured), 500. Show error.error in a
   dismissible banner above the input. For 400 do not clear the input so the user can edit it.

2) Approve or reject a proposal:
   body = { action: 'decide', id: <proposal id>, decision: 'approve' | 'reject', confirm_delete?: true }
   Success: { status: 'applied' | 'rejected' }.
   If an approval returns { needs_confirm_delete: true }, show a separate confirmation dialog:
   "This will permanently delete a record. Delete?" and only then call again with confirm_delete: true.
   On other errors show error.error and keep the card so the user can retry or reject.

UI:
- Chat layout, mobile first, input fixed above the bottom tab bar. Messages come from the table
  public.chat_messages (columns role 'user'|'assistant', content, created_at), oldest first, loaded
  on open and refreshed after each reply. Show a typing indicator while waiting.
- Under the input, always show: "Use client codes only (e.g. C-014). No names, IPs, hostnames or emails."
- After a reply that contains proposals, show each as a card below the assistant message:
  the summary as the title, a small badge for operation (Add / Change / Delete) and target
  (Action, Log entry, Risk, Exception, Client), a collapsible "Details" that lists the payload fields
  as readable key/value rows, and two buttons: Approve and Reject.
  Disable both buttons while a request runs. After success replace the card with a one-line result
  ("Added", "Updated", "Deleted" or "Rejected") and refresh the Today and Clients data.
- On open, also load still-pending proposals from public.assistant_changes
  (decision = 'pending', newest first; the summary is payload->>'_summary') so cards survive a reload.
  Hide the '_summary' key in the Details list.
- Delete proposals use a red Approve button labelled "Review delete".
- Add a "New chat" menu item that only clears the visible conversation on screen (do not delete
  stored messages).
- Keep the style consistent with the rest of the app. Light and dark mode.
```
