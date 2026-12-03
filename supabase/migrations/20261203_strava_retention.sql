-- Strava API terms: no raw Strava data kept beyond 7 days. The ledger keeps
-- only summary fields; drop the raw column entirely.
alter table public.strava_activities drop column if exists raw_data;
