-- Moving Clerk from the development instance to a production instance gives every
-- person a NEW user id. Their rows are still keyed to the OLD id. This table maps
-- old id -> verified email, and claim_legacy_data() re-keys a person's rows to
-- their new id the first time they sign in on the production instance.
--
-- The map is filled from outside the repo (it holds emails). Nothing here moves
-- data by itself: the function only runs when the server calls it with a Clerk
-- user id and a VERIFIED email.

create table if not exists public.legacy_user_map (
  old_user_id text primary key,
  email text not null,
  claimed_by_user_id text,
  claimed_at timestamptz
);

create unique index if not exists legacy_user_map_email_key
  on public.legacy_user_map (lower(email));

alter table public.legacy_user_map enable row level security;
-- No policies: only the service role (which bypasses RLS) can read or write it.
revoke all on public.legacy_user_map from anon, authenticated;

create or replace function public.claim_legacy_data(p_new_user_id text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old text;
  v_counts jsonb := '{}'::jsonb;
  v_n bigint;
  v_t text;
  v_data_tables text[] := array[
    'accounts','assets','liabilities','transactions','goals','snapshots',
    'party_transactions','parties','budgets','sip_payments','sips',
    'health_checks','feature_ideas'
  ];
  v_move_tables text[] := array[
    'profiles','accounts','assets','liabilities','transactions','goals','snapshots',
    'party_transactions','parties','budgets','sip_payments','sips','health_checks',
    'notifications','push_subscriptions','feature_ideas','email_preferences'
  ];
begin
  if p_new_user_id is null or p_email is null or length(trim(p_email)) = 0 then
    return jsonb_build_object('claimed', false, 'reason', 'missing_input');
  end if;

  -- Lock the map row so two simultaneous sign-ins cannot both claim it.
  select old_user_id into v_old
    from legacy_user_map
   where lower(email) = lower(trim(p_email))
     and claimed_by_user_id is null
   for update;

  if v_old is null then
    return jsonb_build_object('claimed', false, 'reason', 'nothing_to_claim');
  end if;

  -- Still signed in on the OLD Clerk instance (id unchanged): nothing to move,
  -- and the row must stay claimable for when this person signs in on production.
  if v_old = p_new_user_id then
    return jsonb_build_object('claimed', false, 'reason', 'same_id');
  end if;

  -- Refuse if the new account already holds real data: never overwrite or merge.
  foreach v_t in array v_data_tables loop
    execute format('select count(*) from public.%I where user_id = $1', v_t)
      into v_n using p_new_user_id;
    if v_n > 0 then
      return jsonb_build_object('claimed', false, 'reason', 'new_account_has_data', 'table', v_t);
    end if;
  end loop;

  -- Remove only what a brand-new account creates by itself on first load.
  delete from public.profiles where user_id = p_new_user_id;
  delete from public.email_preferences where user_id = p_new_user_id;
  delete from public.push_subscriptions where user_id = p_new_user_id;
  delete from public.notifications where user_id = p_new_user_id;

  -- Re-key everything in place. Row ids are unchanged, so every foreign key
  -- (profile_id, party_id, sip_id, ...) keeps pointing at the same rows.
  foreach v_t in array v_move_tables loop
    execute format('update public.%I set user_id = $1 where user_id = $2', v_t)
      using p_new_user_id, v_old;
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object(v_t, v_n);
  end loop;

  update public.shared_access set owner_user_id = p_new_user_id where owner_user_id = v_old;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('shared_access', v_n);

  if to_regclass('public.device_tokens') is not null then
    execute 'update public.device_tokens set user_id = $1 where user_id = $2'
      using p_new_user_id, v_old;
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('device_tokens', v_n);
  end if;

  update legacy_user_map
     set claimed_by_user_id = p_new_user_id, claimed_at = now()
   where old_user_id = v_old;

  return jsonb_build_object('claimed', true, 'moved', v_counts);
end;
$$;

revoke all on function public.claim_legacy_data(text, text) from public, anon, authenticated;
grant execute on function public.claim_legacy_data(text, text) to service_role;
