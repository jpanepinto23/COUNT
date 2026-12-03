import type { Workout } from '@/lib/types'

export const METERS_PER_MILE = 1609.344

type StatFields = Pick<Workout, 'distance_meters' | 'duration_seconds' | 'duration_minutes' | 'heart_rate_avg'>

// "5.00 mi · 9:31/mi · 154 bpm" — only the parts the device gave us.
// Pace for foot speeds (4 to 20 min/mi); mph for anything faster, like a ride.
export function deviceLine(w: StatFields): string | null {
  const parts: string[] = []
  const miles = w.distance_meters ? w.distance_meters / METERS_PER_MILE : 0
  if (miles >= 0.05) {
    parts.push(`${miles.toFixed(2)} mi`)
    const seconds = w.duration_seconds ?? w.duration_minutes * 60
    if (seconds > 0) {
      const secPerMile = seconds / miles
      if (secPerMile >= 240 && secPerMile <= 1200) {
        const m = Math.floor(secPerMile / 60)
        const s = Math.round(secPerMile % 60)
        parts.push(s === 60 ? `${m + 1}:00/mi` : `${m}:${String(s).padStart(2, '0')}/mi`)
      } else if (secPerMile < 240) {
        parts.push(`${(3600 / secPerMile).toFixed(1)} mph`)
      }
    }
  }
  if (w.heart_rate_avg) parts.push(`${w.heart_rate_avg} bpm`)
  return parts.length ? parts.join(' · ') : null
}

/** Miles, session count and average HR for the given workouts. */
export function summarize(ws: StatFields[]) {
  const miles = ws.reduce((sum, w) => sum + (w.distance_meters ? w.distance_meters / METERS_PER_MILE : 0), 0)
  const hrs = ws.map(w => w.heart_rate_avg).filter((h): h is number => typeof h === 'number' && h > 0)
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null
  return { miles, sessions: ws.length, avgHr }
}

/** Monday 00:00 local of the current week. */
export function startOfWeek(now = new Date()) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
