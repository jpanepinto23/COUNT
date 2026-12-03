-- Lifecycle emails: never send to the placeholder addresses Strava/Garmin
-- sign-ups get (athlete-…@strava.countfitness.app, garmin-…@garmin.countfitness.app).
create or replace function public.get_pending_nudges()
 returns table(id uuid, email text, name text, nudge_type text)
 language sql
 security definer
 set search_path to 'public'
as $function$
  with reachable as (
    select u.* from public.users u
    where u.email is not null
      and u.email not ilike '%@strava.countfitness.app'
      and u.email not ilike '%@garmin.countfitness.app'
  )
  -- 1) Signed up 24h-14d ago, never logged a workout
  select u.id, u.email, u.name, 'first_workout_24h'::text
  from reachable u
  where u.created_at < now() - interval '24 hours'
    and u.created_at > now() - interval '14 days'
    and not exists (select 1 from public.workouts w where w.user_id = u.id)
    and not exists (select 1 from public.email_nudges n where n.user_id = u.id and n.nudge_type = 'first_workout_24h')

  union all

  -- 2) Logged their first workout 1-72h ago: congrats + coin update
  select u.id, u.email, u.name, 'first_workout_congrats'::text
  from reachable u
  join lateral (
    select min(w.logged_at) as first_at from public.workouts w where w.user_id = u.id
  ) f on true
  where f.first_at is not null
    and f.first_at < now() - interval '1 hour'
    and f.first_at > now() - interval '72 hours'
    and not exists (select 1 from public.email_nudges n where n.user_id = u.id and n.nudge_type = 'first_workout_congrats')

  union all

  -- 3) Has trained before but nothing in 4+ days (capped at signups within 60d)
  select u.id, u.email, u.name, 'lapse_4d'::text
  from reachable u
  join lateral (
    select max(w.logged_at) as last_at from public.workouts w where w.user_id = u.id
  ) l on true
  where l.last_at is not null
    and l.last_at < now() - interval '4 days'
    and u.created_at > now() - interval '60 days'
    and not exists (select 1 from public.email_nudges n where n.user_id = u.id and n.nudge_type = 'lapse_4d');
$function$;
