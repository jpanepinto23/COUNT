// COUNT's day runs on US Eastern time, not the server's UTC clock. Otherwise a
// workout after ~7pm ET lands on "tomorrow" (or gets skipped as "not today"),
// and streaks break for evening exercisers. Users are overwhelmingly US East;
// per-user time zones can replace this constant later.
export const APP_TIME_ZONE = 'America/New_York'

const HOUR = 3_600_000

// Offset of `tz` from UTC at `date`, in ms (e.g. -5h for EST).
function tzOffsetMs(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date)
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/** The instant local midnight began, in `tz`, for the day containing `date`. */
export function startOfDay(date: Date = new Date(), tz: string = APP_TIME_ZONE): Date {
  const offset = tzOffsetMs(date, tz)
  const local = new Date(date.getTime() + offset)
  const midnightLocalAsUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  // Re-check the offset at midnight itself (DST changes happen at 2am, so this is stable).
  return new Date(midnightLocalAsUtc - tzOffsetMs(new Date(midnightLocalAsUtc - offset), tz))
}

/** Start of the next local day. Safe across DST (23h and 25h days). */
export function startOfNextDay(date: Date = new Date(), tz: string = APP_TIME_ZONE): Date {
  return startOfDay(new Date(startOfDay(date, tz).getTime() + 26 * HOUR), tz)
}

/** Start of the previous local day. */
export function startOfPrevDay(date: Date = new Date(), tz: string = APP_TIME_ZONE): Date {
  return startOfDay(new Date(startOfDay(date, tz).getTime() - 1), tz)
}

/** True when both instants fall on the same local day. */
export function sameDay(a: Date, b: Date, tz: string = APP_TIME_ZONE): boolean {
  return startOfDay(a, tz).getTime() === startOfDay(b, tz).getTime()
}
