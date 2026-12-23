-- Referral loop hardening (Dec 22, 2026)
--
-- The invite loop already ran in production: handle_new_user links a new
-- account to the referrer from the ?ref= code, and award_referral_bonus pays
-- 500 coins to both people on the referred member's first verified workout.
-- This migration closes the holes found before the January challenge push:
--
--   1. Any signed-in user could INSERT a referrals row claiming any other user
--      (policy "users insert own referrals"), and referrals had no unique
--      constraint on referred_id. Claimed users then paid out 500 + 500 on their
--      next verified workout, once per claiming row. Referrals are now written
--      only by the signup trigger, and each member can be referred once.
--   2. The bonus paid on any verified workout while a referral was pending.
--      It now pays only on the member's first verified workout.
--   3. No self-referral check. Same-person accounts (matching email after
--      dropping +tags and Gmail dots) are not linked at signup and never pay.
--   4. No ceiling. A referrer earns at most 10 referral bonuses per rolling
--      30 days; past that the friend is still paid and the referrer's 500 is
--      held (referrals.referrer_held_reason) for Joe to review.
--   5. Nothing recorded when or how much was paid, so the referrer could not be
--      told. bonus_awarded_at / bonus_points / referrer_notified_at added, and
--      get_pending_referral_emails() feeds the hourly workout-nudge function.
--   6. referral_inviter(code) lets the signup page say who invited you
--      (first name only).
--
-- Safe to re-run. Production had 0 referrals rows when this was written.

-- ---------------------------------------------------------------------------
-- 1. Lock down writes to referrals
-- ---------------------------------------------------------------------------
drop policy if exists "users insert own referrals" on public.referrals;
drop policy if exists "Service role can insert referrals" on public.referrals;
drop policy if exists "Service role can update referrals" on public.referrals;

revoke all on table public.referrals from anon;
revoke insert, update, delete, truncate, trigger, references on table public.referrals from authenticated;
grant select on table public.referrals to authenticated;  -- RLS still limits rows to your own

-- One referral per member. Remove any duplicates first (keep the oldest).
delete from public.referrals r
 using public.referrals older
 where r.referred_id = older.referred_id
   and (older.created_at, older.id) < (r.created_at, r.id);

create unique index if not exists referrals_referred_id_key on public.referrals (referred_id);

-- ---------------------------------------------------------------------------
-- 2. Payout bookkeeping
-- ---------------------------------------------------------------------------
alter table public.referrals
  add column if not exists bonus_points integer not null default 500,
  add column if not exists bonus_awarded_at timestamptz,
  add column if not exists referrer_held_reason text,
  add column if not exists referrer_notified_at timestamptz;

-- ---------------------------------------------------------------------------
-- 3. Same-person check
-- ---------------------------------------------------------------------------
-- lower-case, drop "+tag", and for Gmail drop dots and fold googlemail.com.
create or replace function public.normalize_email(p_email text)
returns text
language sql
immutable
set search_path to ''
as $$
  select case
    when p_email is null or position('@' in p_email) = 0 then lower(p_email)
    else (
      with parts as (
        select split_part(lower(trim(p_email)), '@', 1) as local_part,
               split_part(lower(trim(p_email)), '@', 2) as domain
      ), cleaned as (
        select split_part(local_part, '+', 1) as local_part,
               case when domain = 'googlemail.com' then 'gmail.com' else domain end as domain
          from parts
      )
      select case when domain = 'gmail.com' then replace(local_part, '.', '') else local_part end
             || '@' || domain
        from cleaned
    )
  end
$$;

revoke all on function public.normalize_email(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Signup trigger: same as production, plus the same-person check
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_name text;
  v_age int;
  v_ref_code text;
  v_referrer uuid;
  v_referrer_email text;
  v_code text;
  v_tries int := 0;
begin
  if new.email is null
     or new.email like '%@example.com'
     or new.email like '%@count.test' then
    return new;
  end if;

  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    initcap(split_part(new.email, '@', 1))
  );

  v_age := case
    when new.raw_user_meta_data->>'age' ~ '^[0-9]+$'
    then least(120, greatest(1, (new.raw_user_meta_data->>'age')::int))
  end;

  v_ref_code := nullif(upper(regexp_replace(coalesce(new.raw_user_meta_data->>'referred_by_code', ''), '[^A-Za-z0-9]', '', 'g')), '');
  if v_ref_code is not null then
    select id, email into v_referrer, v_referrer_email
      from public.users where referral_code = v_ref_code limit 1;
    -- Same person signing up again under another address: don't link.
    if v_referrer is not null
       and public.normalize_email(v_referrer_email) = public.normalize_email(new.email) then
      v_referrer := null;
    end if;
  end if;

  -- Unique referral code: first 3 letters of name + 3 random chars.
  loop
    v_code := substr(rpad(upper(regexp_replace(v_name, '[^a-zA-Z]', '', 'g')), 3, 'X'), 1, 3)
              || upper(substr(md5(random()::text), 1, 3));
    exit when v_tries > 20
      or not exists (select 1 from public.users where referral_code = v_code);
    v_tries := v_tries + 1;
  end loop;

  insert into public.users (id, email, name, age, referral_code, referred_by)
  values (new.id, new.email, v_name, v_age, v_code, v_referrer)
  on conflict (id) do nothing;

  if v_referrer is not null and v_referrer <> new.id then
    insert into public.referrals (referrer_id, referred_id, bonus_awarded)
    values (v_referrer, new.id, false)
    on conflict do nothing;
  end if;

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5. Payout trigger: first verified workout only, guarded, recorded
-- ---------------------------------------------------------------------------
create or replace function public.award_referral_bonus()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ref record;
  v_bonus int;
  v_referrer_email text;
  v_referred_email text;
  v_recent int;
  v_hold text := null;
begin
  if new.verified is not true then
    return new;
  end if;
  -- UPDATE OF verified: only act when it flips to true.
  if tg_op = 'UPDATE' and old.verified is true then
    return new;
  end if;

  -- First verified workout only.
  if exists (
    select 1 from public.workouts w
     where w.user_id = new.user_id
       and w.verified is true
       and w.id <> new.id
  ) then
    return new;
  end if;

  -- Lock and claim the pending referral (one-time guard).
  select id, referrer_id, referred_id, bonus_points
    into v_ref
    from public.referrals
   where referred_id = new.user_id
     and bonus_awarded = false
   limit 1
   for update skip locked;

  if not found then
    return new;
  end if;

  v_bonus := coalesce(v_ref.bonus_points, 500);

  select email into v_referrer_email from public.users where id = v_ref.referrer_id;
  select email into v_referred_email from public.users where id = v_ref.referred_id;

  if v_ref.referrer_id = v_ref.referred_id
     or public.normalize_email(v_referrer_email) = public.normalize_email(v_referred_email) then
    v_hold := 'same_person';
  else
    select count(*) into v_recent
      from public.referrals
     where referrer_id = v_ref.referrer_id
       and bonus_awarded = true
       and referrer_held_reason is null
       and bonus_awarded_at > now() - interval '30 days';
    if v_recent >= 10 then
      v_hold := 'monthly_cap';
    end if;
  end if;

  update public.referrals
     set bonus_awarded = true,
         bonus_awarded_at = now(),
         bonus_points = v_bonus,
         referrer_held_reason = v_hold
   where id = v_ref.id;

  -- The friend is always paid (unless it is the same person).
  if v_hold is distinct from 'same_person' then
    update public.users
       set points_balance = points_balance + v_bonus,
           points_lifetime_earned = points_lifetime_earned + v_bonus,
           referral_bonus_claimed = true
     where id = v_ref.referred_id;
  end if;

  if v_hold is null then
    update public.users
       set points_balance = points_balance + v_bonus,
           points_lifetime_earned = points_lifetime_earned + v_bonus
     where id = v_ref.referrer_id;
  end if;

  return new;
end;
$function$;

drop trigger if exists on_workout_award_referral on public.workouts;
create trigger on_workout_award_referral
  after insert or update of verified on public.workouts
  for each row execute function public.award_referral_bonus();

-- ---------------------------------------------------------------------------
-- 6. "Mike invited you" on the signup page (first name only)
-- ---------------------------------------------------------------------------
create or replace function public.referral_inviter(p_code text)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select nullif(split_part(trim(u.name), ' ', 1), '')
    from public.users u
   where u.referral_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
     and length(coalesce(p_code, '')) between 4 and 12
   limit 1
$$;

revoke all on function public.referral_inviter(text) from public;
grant execute on function public.referral_inviter(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. "Your friend just earned you 500 coins" emails (workout-nudge, hourly)
-- ---------------------------------------------------------------------------
create or replace function public.get_pending_referral_emails()
returns table (
  referral_id uuid,
  email text,
  name text,
  friend_name text,
  bonus integer,
  balance integer
)
language sql
stable
security definer
set search_path to ''
as $$
  select r.id,
         ref.email,
         ref.name,
         nullif(split_part(trim(f.name), ' ', 1), ''),
         r.bonus_points,
         ref.points_balance
    from public.referrals r
    join public.users ref on ref.id = r.referrer_id
    join public.users f on f.id = r.referred_id
   where r.bonus_awarded = true
     and r.referrer_held_reason is null
     and r.referrer_notified_at is null
     and r.bonus_awarded_at > now() - interval '72 hours'
     and ref.email is not null
     and ref.email not ilike '%@strava.countfitness.app'
     and ref.email not ilike '%@garmin.countfitness.app'
$$;

revoke all on function public.get_pending_referral_emails() from public, anon, authenticated;
grant execute on function public.get_pending_referral_emails() to service_role;
