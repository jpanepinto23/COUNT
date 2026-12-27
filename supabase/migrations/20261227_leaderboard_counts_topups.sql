-- Leaderboard counts coin top-ups (Dec 27, 2026)
--
-- on_workout_logged adds a workout's coins to the monthly leaderboard when the
-- row is inserted. When a tracker later verifies a manual log, the workout's
-- total goes from 200 to 500 (300 to 750 on a streak) by UPDATE, and the
-- leaderboard never saw the difference. This adds only that difference.
--
-- The difference goes to the month the workout was logged in (UTC, the same
-- month the insert trigger and the leaderboard page use), so a top-up just
-- after midnight on the 1st does not land in the wrong month.
--
-- No backfill: on Dec 27, 2026 every month's leaderboard total matched the
-- workouts table. Existing rows and the insert trigger are not changed.
-- Safe to re-run.
--
-- To undo:
--   drop trigger if exists on_workout_total_changed on public.workouts;
--   drop function if exists public.update_leaderboard_on_topup();

create or replace function public.update_leaderboard_on_topup()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.leaderboard (user_id, month, points_earned_this_month)
  values (
    new.user_id,
    to_char(new.logged_at at time zone 'UTC', 'YYYY-MM'),
    new.total_points_earned - old.total_points_earned
  )
  on conflict (user_id, month)
  do update set points_earned_this_month =
    leaderboard.points_earned_this_month + excluded.points_earned_this_month;
  return new;
end;
$function$;

revoke all on function public.update_leaderboard_on_topup() from public, anon, authenticated;

create or replace trigger on_workout_total_changed
  after update of total_points_earned on public.workouts
  for each row
  when (new.total_points_earned is distinct from old.total_points_earned)
  execute function public.update_leaderboard_on_topup();
