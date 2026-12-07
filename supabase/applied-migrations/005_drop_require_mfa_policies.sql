-- 005: removes the "Require MFA" policies added by 004. ALREADY APPLIED 2026-12-07. Do not re-run.
-- Decision: MFA is optional for this single-user app. The "Owner only" policies are unchanged.
-- To require MFA again, re-run the policy creation in 004.
do $$
declare t text;
begin
  foreach t in array array['actions','assistant_changes','chat_messages','clients','events','exceptions','log_entries','risks','templates','user_settings'] loop
    execute format('drop policy if exists "Require MFA" on public.%I', t);
  end loop;
end $$;
