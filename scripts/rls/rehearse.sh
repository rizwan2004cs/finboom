set -e
C=rls-rehearsal-$$
docker run -d --rm --name $C -e POSTGRES_PASSWORD=x postgres:17 >/dev/null
for i in $(seq 1 30); do docker exec $C pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2
q() { docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }
q <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth, public to anon, authenticated, service_role;
SQL
TABLES="profiles assets liabilities transactions goals snapshots parties party_transactions notifications push_subscriptions health_checks sips budgets"
for t in $TABLES; do q -c "create table public.$t (id serial primary key, user_id text not null, v text); alter table public.$t enable row level security; create policy \"Users can manage their own $t\" on public.$t for all using (true) with check (true); grant all on public.$t to anon, authenticated, service_role; grant usage on all sequences in schema public to anon, authenticated;"; done
q -c "create table public.shared_access (id serial primary key, owner_user_id text not null, v text); alter table public.shared_access enable row level security; create policy \"Users can manage their own shared_access\" on public.shared_access for all using (true) with check (true); grant all on public.shared_access to anon, authenticated, service_role;"
# the live leftover: sips has BOTH an open policy and a proper owner policy
q -c "create policy sips_owner_all on public.sips for all to authenticated using ((select auth.jwt() ->> 'sub') = user_id) with check ((select auth.jwt() ->> 'sub') = user_id);"
# exchange_rates stays public-read
q -c "create table public.exchange_rates (id serial primary key, v text); alter table public.exchange_rates enable row level security; create policy \"Anyone can read exchange rates\" on public.exchange_rates for select using (true); grant select on public.exchange_rates to anon, authenticated; insert into public.exchange_rates(v) values ('usd');"
for t in $TABLES; do q -c "insert into public.$t(user_id,v) values ('userA','a-$t'),('userB','b-$t');"; done
q -c "insert into public.shared_access(owner_user_id,v) values ('userA','a'),('userB','b');"
count() { # role sub table
  q -c "begin; set local role $1; select set_config('request.jwt.claims', '$2', true); select count(*) from public.$3; commit;" | grep -E '^[0-9]+$' | head -1; }
echo "== BEFORE lockdown (anon, no token)"; for t in assets budgets sips; do echo "$t anon sees: $(count anon '' $t)"; done
echo "== apply stage A (budgets only)"; q < scripts/rls/lock_stage_a_budgets.sql >/dev/null
echo "budgets anon: $(count anon '' budgets)  userA: $(count authenticated '{"sub":"userA"}' budgets)  userB: $(count authenticated '{"sub":"userB"}' budgets)  no-token authed: $(count authenticated '{}' budgets)"
echo "assets still open to anon: $(count anon '' assets)  (expected 2 until stage B)"
echo "== apply stage B (rest)"; q < scripts/rls/lock_stage_b_rest.sql >/dev/null
FAIL=0
for t in $TABLES; do
  a=$(count anon '' $t); ua=$(count authenticated '{"sub":"userA"}' $t); ub=$(count authenticated '{"sub":"userB"}' $t); ux=$(count authenticated '{"sub":"nobody"}' $t); sv=$(q -c "begin; set local role service_role; select count(*) from public.$t; commit;" | grep -E '^[0-9]+$'|head -1)
  echo "$t anon=$a userA=$ua userB=$ub stranger=$ux service=$sv"
  [ "$a" = 0 ] && [ "$ua" = 1 ] && [ "$ub" = 1 ] && [ "$ux" = 0 ] && [ "$sv" = 2 ] || FAIL=1
done
sa=$(count authenticated '{"sub":"userA"}' shared_access); san=$(count anon '' shared_access); echo "shared_access userA=$sa anon=$san"; [ "$sa" = 1 ] && [ "$san" = 0 ] || FAIL=1
echo "exchange_rates anon sees: $(count anon '' exchange_rates) (expected 1)"
echo "== write checks (userA)"
q -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"userA\"}',true); insert into public.assets(user_id,v) values ('userA','mine'); commit;" >/dev/null && echo "insert own row: ok"
if q -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"userA\"}',true); insert into public.assets(user_id,v) values ('userB','forged'); commit;" 2>&1 | grep -qi "row-level security"; then echo "insert as someone else: blocked (good)"; else echo "insert as someone else: NOT BLOCKED"; FAIL=1; fi
if q -c "begin; set local role anon; insert into public.assets(user_id,v) values ('userA','anon'); commit;" 2>&1 | grep -qiE "row-level security|permission denied"; then echo "anon insert: blocked (good)"; else echo "anon insert: NOT BLOCKED"; FAIL=1; fi
q -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"userA\"}',true); update public.assets set v='x' where user_id='userB'; commit;" | grep -q "UPDATE 0" && echo "update someone else's row: 0 rows (good)" || true
echo "== rollback script restores access"; q < scripts/rls/rollback_tmp_open.sql >/dev/null; echo "anon sees assets after rollback: $(count anon '' assets) (expected 2)"
docker stop $C >/dev/null
[ "$FAIL" = 0 ] && echo "REHEARSAL PASSED" || { echo "REHEARSAL FAILED"; exit 1; }
