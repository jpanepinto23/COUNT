-- Device stats on workouts so History can show distance, pace and heart rate
alter table public.workouts
  add column if not exists distance_meters numeric,
  add column if not exists heart_rate_max integer,
  add column if not exists duration_seconds integer;

-- Backfill credited Garmin workouts from the activity ledger: match each
-- credited activity to the user's workout logged at the same start time.
update public.workouts w
set
  distance_meters = coalesce(w.distance_meters, nullif(g.raw_data->>'distanceInMeters', '')::numeric),
  heart_rate_max  = coalesce(w.heart_rate_max, nullif(g.raw_data->>'maxHeartRateInBeatsPerMinute', '')::numeric::integer),
  duration_seconds = coalesce(w.duration_seconds, g.duration_seconds)
from public.garmin_activities g
where g.credited
  and g.user_id = w.user_id
  and w.logged_at = g.start_time
  and w.verification_method = 'garmin';
