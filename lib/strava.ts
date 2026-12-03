// Shared Strava verification logic — used by /api/strava/today (UI preview)
// and /api/workouts/log (authoritative server-side verification).
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'
import { startOfDay, startOfNextDay } from '@/lib/day'

/**
 * Token Strava echoes back during the webhook handshake. Uses
 * STRAVA_WEBHOOK_VERIFY_TOKEN if set, otherwise derives one from the client
 * secret so no extra env var is needed. Null if neither is configured.
 */
export function stravaWebhookVerifyToken(): string | null {
  if (process.env.STRAVA_WEBHOOK_VERIFY_TOKEN) return process.env.STRAVA_WEBHOOK_VERIFY_TOKEN
  const secret = process.env.STRAVA_CLIENT_SECRET
  if (!secret) return null
  return createHash('sha256').update(`count-strava-webhook:${secret}`).digest('hex').slice(0, 32)
}

export function mapSportType(sportType: string): { type: string; customName: string | null } {
  const cardio = new Set([
    'Run', 'TrailRun', 'VirtualRun', 'Ride', 'VirtualRide', 'MountainBikeRide',
    'GravelRide', 'EBikeRide', 'Swim', 'Walk', 'Hike', 'Rowing', 'Elliptical',
    'StairStepper', 'Canoeing', 'Kayaking', 'Velomobile',
  ])
  const hiit = new Set(['Crossfit', 'HighIntensityIntervalTraining', 'HIIT'])
  const strength = new Set(['WeightTraining', 'Workout'])
  if (cardio.has(sportType)) return { type: 'cardio', customName: null }
  if (hiit.has(sportType)) return { type: 'hiit', customName: null }
  if (strength.has(sportType)) return { type: 'full_body', customName: null }
  return { type: 'custom', customName: sportType.replace(/([a-z])([A-Z])/g, '$1 $2') }
}

export type StravaSummary = {
  manual?: boolean
  sport_type?: string
  type?: string
  name?: string
  moving_time?: number
  distance?: number
  has_heartrate?: boolean
  average_heartrate?: number
  max_heartrate?: number
  id?: number
  start_date?: string
  elapsed_time?: number
  calories?: number
  private?: boolean
}

export function isSensorBacked(a: StravaSummary): boolean {
  if (a.manual) return false
  return Boolean(a.has_heartrate) || (a.distance ?? 0) > 0
}

export type StravaTodayResult =
  | { found: false; connected: boolean; reason?: string }
  | {
      found: true
      connected: true
      activity: {
        type: string
        custom_name: string | null
        name: string | null
        duration_minutes: number
        heart_rate_avg: number | null
        heart_rate_max: number | null
        distance_meters: number | null
        duration_seconds: number | null
      }
    }

/**
 * A valid access token for the user's Strava connection, refreshing and
 * storing a new one if it has expired (Strava tokens last ~6h).
 * null = not connected; 'refresh_failed' = connected but refresh failed.
 */
export async function getStravaAccessToken(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null | 'refresh_failed'> {
  const { data: conn } = await supabase
    .from('strava_connections')
    .select('access_token, refresh_token, token_expires_at')
    .eq('user_id', userId)
    .single()
  if (!conn) return null

  // Refresh a minute early so the token doesn't expire mid-request.
  if (new Date(conn.token_expires_at).getTime() - 60_000 > Date.now()) return conn.access_token

  const refreshRes = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      refresh_token: conn.refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  if (!refreshRes.ok) return 'refresh_failed'
  const refreshed = await refreshRes.json()
  await supabase.from('strava_connections').update({
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token,
    token_expires_at: new Date(refreshed.expires_at * 1000).toISOString(),
  }).eq('user_id', userId)
  return refreshed.access_token as string
}

export async function getTodaysStravaActivity(
  supabase: SupabaseClient,
  userId: string
): Promise<StravaTodayResult> {
  const token = await getStravaAccessToken(supabase, userId)
  if (token === null) return { found: false, connected: false }
  if (token === 'refresh_failed') return { found: false, connected: true, reason: 'Token refresh failed' }
  const accessToken = token

  const after = Math.floor(startOfDay().getTime() / 1000)
  const before = Math.floor(startOfNextDay().getTime() / 1000)

  const res = await fetch(
    `https://www.strava.com/api/v3/athlete/activities?after=${after}&before=${before}&per_page=30`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  if (!res.ok) return { found: false, connected: true, reason: 'Failed to fetch activities' }

  const activities: StravaSummary[] = await res.json()
  const activity = Array.isArray(activities) ? activities.find(isSensorBacked) : undefined

  if (!activity) {
    const hadManualOnly = Array.isArray(activities) && activities.length > 0
    return {
      found: false,
      connected: true,
      reason: hadManualOnly ? 'Only manual entries found today' : 'No Strava activity today',
    }
  }

  const { type, customName } = mapSportType(activity.sport_type ?? activity.type ?? 'Workout')
  return {
    found: true,
    connected: true,
    activity: {
      type,
      custom_name: customName,
      name: activity.name ?? null,
      duration_minutes: activity.moving_time ? Math.max(1, Math.round(activity.moving_time / 60)) : 60,
      heart_rate_avg: activity.average_heartrate ? Math.round(activity.average_heartrate) : null,
      heart_rate_max: activity.max_heartrate ? Math.round(activity.max_heartrate) : null,
      distance_meters: activity.distance && activity.distance > 0 ? activity.distance : null,
      duration_seconds: activity.moving_time ? Math.round(activity.moving_time) : null,
    },
  }
}
