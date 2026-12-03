-- Ledger of Strava activities received by webhook. Dedupes Strava retries and
-- update events, the same way garmin_activities does for Garmin pushes.
create table if not exists public.strava_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  athlete_id bigint not null,
  activity_id bigint not null unique,
  sport_type text,
  activity_name text,
  start_time timestamptz,
  duration_seconds integer,
  distance_meters numeric,
  heart_rate_avg integer,
  heart_rate_max integer,
  calories integer,
  credited boolean not null default false,
  raw_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists strava_activities_user_idx on public.strava_activities(user_id, start_time desc);

-- Server-only table: RLS on, no policies, so only the service role reads/writes.
alter table public.strava_activities enable row level security;
