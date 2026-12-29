-- Lock down Row Level Security: every owner-scoped table gets exactly one policy, keyed on the Clerk
-- user id in the JWT `sub` claim. Existing policies on these tables (including the open
-- `using (true)` ones) are dropped first, because permissive policies combine with OR and a single
-- leftover open policy keeps the table readable by anyone holding the public key.
-- Runbook: docs/SECURITY-RLS-ROLLOUT.md. Needs NEXT_PUBLIC_SUPABASE_CLERK_AUTH=true on the web app.
-- exchange_rates is intentionally left alone (public read, service-role writes).
begin;
do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'budgets' loop
    execute format('drop policy %I on public.budgets', p.policyname);
  end loop;
  alter table public.budgets enable row level security;
  create policy budgets_owner_all on public.budgets for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;
commit;
