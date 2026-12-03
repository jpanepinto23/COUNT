export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { stravaWebhookVerifyToken } from '@/lib/strava'

// One-time setup: registers COUNT's webhook with Strava, or reports the
// existing subscription. Open once in a browser:
//   https://countfitness.app/api/strava/subscribe
// No key needed: it can only ever point Strava at this deployment's own
// /api/strava/webhook, Strava allows one subscription per app, and it never
// replaces an existing one. Optionally set STRAVA_WEBHOOK_SUBSCRIPTION_ID to
// the returned id so the webhook ignores events from any other subscription.

export async function GET(req: NextRequest) {
  const verifyToken = stravaWebhookVerifyToken()
  const clientId = process.env.STRAVA_CLIENT_ID
  const clientSecret = process.env.STRAVA_CLIENT_SECRET
  if (!clientId || !clientSecret || !verifyToken) {
    return NextResponse.json({ error: 'STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET not set' }, { status: 500 })
  }

  const callbackUrl = `${req.nextUrl.origin}/api/strava/webhook`
  const base = 'https://www.strava.com/api/v3/push_subscriptions'

  // Strava allows one subscription per app; reuse it if it exists.
  const listRes = await fetch(`${base}?client_id=${clientId}&client_secret=${clientSecret}`)
  const existing = listRes.ok ? await listRes.json() : []
  if (Array.isArray(existing) && existing.length > 0) {
    const sub = existing[0]
    return NextResponse.json({
      status: sub.callback_url === callbackUrl ? 'already_subscribed' : 'subscribed_to_other_url',
      subscription_id: sub.id,
      callback_url: sub.callback_url,
      expected_callback_url: callbackUrl,
    })
  }

  const createRes = await fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      callback_url: callbackUrl,
      verify_token: verifyToken,
    }),
  })
  const body = await createRes.json().catch(() => ({}))
  if (!createRes.ok) {
    return NextResponse.json({ status: 'failed', strava_status: createRes.status, strava_response: body }, { status: 502 })
  }
  return NextResponse.json({ status: 'subscribed', subscription_id: body.id, callback_url: callbackUrl })
}
