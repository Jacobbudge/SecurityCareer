-- 004: require MFA (aal2) on every table. ALREADY APPLIED to PersonalWorkbench on 2026-12-07. Do not re-run.
-- Restrictive policies are ANDed with the existing permissive "Owner only" policies, so a session
-- that has only passed the password step (aal1) can read and write nothing.
-- Tested in a rolled-back transaction: aal1 sees 0 rows and cannot insert; aal2 works normally.
-- To undo: drop policy "Require MFA" on public.<table>;
do $$
declare t text;
begin
  foreach t in array array['actions','assistant_changes','chat_messages','clients','events','exceptions','log_entries','risks','templates','user_settings'] loop
    execute format('drop policy if exists "Require MFA" on public.%I', t);
    execute format($p$create policy "Require MFA" on public.%I as restrictive for all to authenticated
      using (((select auth.jwt()) ->> 'aal') = 'aal2')
      with check (((select auth.jwt()) ->> 'aal') = 'aal2')$p$, t);
  end loop;
end $$;
