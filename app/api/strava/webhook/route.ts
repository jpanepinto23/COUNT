import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { creditActivity, type TrackedActivity } from '@/lib/auto-verify'
import { getStravaAccessToken, isSensorBacked, mapSportType, stravaWebhookVerifyToken, type StravaSummary } from '@/lib/strava'

// Strava webhook receiver: credits a Strava activity the moment it's saved,
// the same way the Garmin webhook does, so Strava users (Coros, Apple Watch
// via Strava, Peloton, etc.) never have to open COUNT and tap Log.
//
// One subscription per Strava app. Create it once by opening
//   GET /api/strava/subscribe
//
// Strava does not sign events. We only ever trust what we fetch back from
// Strava with the athlete's own token, so a forged event can at most make us
// re-check a real activity. Strava wants a 200 within 2 seconds, so the work
// runs in after().


export const maxDuration = 30

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

// Subscription validation handshake.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const expected = stravaWebhookVerifyToken()
  if (!expected || params.get('hub.mode') !== 'subscribe' || params.get('hub.verify_token') !== expected) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return NextResponse.json({ 'hub.challenge': params.get('hub.challenge') })
}

type StravaEvent = {
  object_type?: 'activity' | 'athlete'
  object_id?: number
  aspect_type?: 'create' | 'update' | 'delete'
  owner_id?: number
  subscription_id?: number
  updates?: Record<string, string>
}

export async function POST(req: NextRequest) {
  let event: StravaEvent
  try {
    event = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const expectedSub = process.env.STRAVA_WEBHOOK_SUBSCRIPTION_ID
  if (expectedSub && String(event.subscription_id) !== expectedSub) {
    return NextResponse.json({ received: true, ignored: 'subscription' })
  }

  after(async () => {
    try {
      await handleEvent(event)
    } catch (e) {
      console.error('[strava/webhook] failed', e)
    }
  })
  return NextResponse.json({ received: true })
}

async function handleEvent(event: StravaEvent) {
  const athleteId = Number(event.owner_id)
  if (!Number.isFinite(athleteId)) return
  const supabase = admin()

  const { data: conn } = await supabase
    .from('strava_connections')
    .select('user_id')
    .eq('athlete_id', athleteId)
    .maybeSingle()
  if (!conn) return
  const userId: string = conn.user_id

  // Athlete revoked COUNT from Strava settings.
  if (event.object_type === 'athlete') {
    if (event.updates?.authorized === 'false') {
      await supabase.from('strava_connections').delete().eq('user_id', userId)
      await supabase.from('connected_devices').update({ status: 'disconnected' }).eq('user_id', userId).eq('type', 'strava')
    }
    return
  }

  // Only new activities earn credit. Edits and deletes are ignored.
  if (event.object_type !== 'activity' || event.aspect_type !== 'create') return
  const activityId = Number(event.object_id)
  if (!Number.isFinite(activityId)) return

  const token = await getStravaAccessToken(supabase, userId)
  if (!token || token === 'refresh_failed') {
    console.error('[strava/webhook] no usable token for user', userId)
    return
  }

  const res = await fetch(`https://www.strava.com/api/v3/activities/${activityId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    console.error('[strava/webhook] activity fetch failed', activityId, res.status)
    return
  }
  const a: StravaSummary = await res.json()

  const startTime = a.start_date ? new Date(a.start_date).toISOString() : new Date().toISOString()
  const durationSeconds = a.moving_time ? Math.round(a.moving_time) : a.elapsed_time ? Math.round(a.elapsed_time) : null
  const distanceMeters = a.distance && a.distance > 0 ? a.distance : null
  const heartRateAvg = a.average_heartrate ? Math.round(a.average_heartrate) : null
  const heartRateMax = a.max_heartrate ? Math.round(a.max_heartrate) : null
  const calories = a.calories ? Math.round(a.calories) : null
  const sportType = a.sport_type ?? a.type ?? 'Workout'
  const activityName = (a.name ?? '').trim() || sportType.replace(/([a-z])([A-Z])/g, '$1 $2')

  // Dedupe: a unique violation on activity_id means we've handled it already.
  // Strava's API terms limit caching to 7 days, so we keep only the summary
  // fields we credit from, never the raw response.
  const { error: ledgerErr } = await supabase.from('strava_activities').insert({
    user_id: userId,
    athlete_id: athleteId,
    activity_id: activityId,
    sport_type: sportType,
    activity_name: activityName,
    start_time: startTime,
    duration_seconds: durationSeconds,
    distance_meters: distanceMeters,
    heart_rate_avg: heartRateAvg,
    heart_rate_max: heartRateMax,
    calories,
  })
  if (ledgerErr) {
    if (ledgerErr.code !== '23505') console.error('[strava/webhook] ledger insert failed', ledgerErr.message)
    return
  }

  // Same bar as the in-app Strava check: no manual entries, no sub-minute blips.
  if (!isSensorBacked(a)) return
  if (durationSeconds !== null && durationSeconds < 60) return

  const outcome = await creditActivity(supabase, userId, {
    startTime,
    durationSeconds,
    heartRateAvg,
    heartRateMax,
    distanceMeters,
    calories,
    workoutType: mapSportType(sportType).type as TrackedActivity['workoutType'],
    deviceType: 'strava',
    activityName,
  })

  if (outcome === 'minted' || outcome === 'upgraded') {
    await supabase.from('strava_activities').update({ credited: true }).eq('activity_id', activityId)
  }
}
