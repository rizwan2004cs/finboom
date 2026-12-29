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
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles' loop
    execute format('drop policy %I on public.profiles', p.policyname);
  end loop;
  alter table public.profiles enable row level security;
  create policy profiles_owner_all on public.profiles for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'assets' loop
    execute format('drop policy %I on public.assets', p.policyname);
  end loop;
  alter table public.assets enable row level security;
  create policy assets_owner_all on public.assets for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'liabilities' loop
    execute format('drop policy %I on public.liabilities', p.policyname);
  end loop;
  alter table public.liabilities enable row level security;
  create policy liabilities_owner_all on public.liabilities for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'transactions' loop
    execute format('drop policy %I on public.transactions', p.policyname);
  end loop;
  alter table public.transactions enable row level security;
  create policy transactions_owner_all on public.transactions for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'goals' loop
    execute format('drop policy %I on public.goals', p.policyname);
  end loop;
  alter table public.goals enable row level security;
  create policy goals_owner_all on public.goals for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'snapshots' loop
    execute format('drop policy %I on public.snapshots', p.policyname);
  end loop;
  alter table public.snapshots enable row level security;
  create policy snapshots_owner_all on public.snapshots for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'parties' loop
    execute format('drop policy %I on public.parties', p.policyname);
  end loop;
  alter table public.parties enable row level security;
  create policy parties_owner_all on public.parties for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'party_transactions' loop
    execute format('drop policy %I on public.party_transactions', p.policyname);
  end loop;
  alter table public.party_transactions enable row level security;
  create policy party_transactions_owner_all on public.party_transactions for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'notifications' loop
    execute format('drop policy %I on public.notifications', p.policyname);
  end loop;
  alter table public.notifications enable row level security;
  create policy notifications_owner_all on public.notifications for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'push_subscriptions' loop
    execute format('drop policy %I on public.push_subscriptions', p.policyname);
  end loop;
  alter table public.push_subscriptions enable row level security;
  create policy push_subscriptions_owner_all on public.push_subscriptions for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'health_checks' loop
    execute format('drop policy %I on public.health_checks', p.policyname);
  end loop;
  alter table public.health_checks enable row level security;
  create policy health_checks_owner_all on public.health_checks for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'sips' loop
    execute format('drop policy %I on public.sips', p.policyname);
  end loop;
  alter table public.sips enable row level security;
  create policy sips_owner_all on public.sips for all to authenticated
    using ((select auth.jwt() ->> 'sub') = user_id)
    with check ((select auth.jwt() ->> 'sub') = user_id);
end
$lock$;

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

do $lock$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'shared_access' loop
    execute format('drop policy %I on public.shared_access', p.policyname);
  end loop;
  alter table public.shared_access enable row level security;
  create policy shared_access_owner_all on public.shared_access for all to authenticated
    using ((select auth.jwt() ->> 'sub') = owner_user_id)
    with check ((select auth.jwt() ->> 'sub') = owner_user_id);
end
$lock$;
commit;
