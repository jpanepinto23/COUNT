export const dynamic = 'force-dynamic'
export const maxDuration = 60
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { refreshTokens } from '@/lib/garmin'

// Garmin refresh tokens last ~90 days and are never rotated anywhere else in
// the app (pushes arrive without a token, so nothing refreshes on use). If a
// refresh token lapses the user has to reconnect Garmin by hand. This daily
// job rotates any connection whose refresh token expires within 30 days.
// Vercel cron runs it daily (vercel.json). Requires CRON_SECRET.
const WINDOW_DAYS = 30

export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  const cutoff = new Date(Date.now() + WINDOW_DAYS * 86400 * 1000).toISOString()
  const { data: conns, error } = await admin
    .from('garmin_connections')
    .select('id, user_id, refresh_token, refresh_expires_at')
    .or(`refresh_expires_at.is.null,refresh_expires_at.lt.${cutoff}`)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const results: { userId: string; ok: boolean; error?: string }[] = []
  for (const c of conns ?? []) {
    try {
      const t = await refreshTokens(c.refresh_token)
      const { error: upErr } = await admin
        .from('garmin_connections')
        .update({
          access_token: t.access_token,
          refresh_token: t.refresh_token,
          token_expires_at: t.token_expires_at,
          refresh_expires_at: t.refresh_expires_at,
        })
        .eq('id', c.id)
      if (upErr) throw new Error(upErr.message)
      results.push({ userId: c.user_id, ok: true })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.error('[cron/garmin-refresh] failed', c.user_id, msg)
      results.push({ userId: c.user_id, ok: false, error: msg.slice(0, 200) })
    }
  }

  return NextResponse.json({ checked: conns?.length ?? 0, refreshed: results.filter(r => r.ok).length, results })
}
