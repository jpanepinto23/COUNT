export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Anonymous signup-funnel events from the signup page (no session yet).
// Only allowlisted event names are accepted so the table can't be spammed
// with arbitrary strings.
const ALLOWED = new Set([
  'signup_viewed',
  'signup_click_garmin',
  'signup_click_strava',
  'signup_submit_email',
  'signup_fail_email',
  'signup_fail_strava_denied',
  'signup_fail_strava_limit',
  'signup_fail_strava_state',
  'signup_fail_strava_config',
  'signup_fail_strava_failed',
  'signup_fail_garmin_denied',
  'signup_fail_garmin_failed',
])

export async function POST(request: NextRequest) {
  let event = ''
  try {
    const body = await request.json()
    event = String(body?.event ?? '')
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  if (!ALLOWED.has(event)) return NextResponse.json({ ok: false }, { status: 400 })

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  await admin.from('funnel_events').insert({ user_id: null, event })
  return NextResponse.json({ ok: true })
}
