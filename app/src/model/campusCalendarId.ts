// Listings read live from public club calendars (Google Calendar public feeds) get IDs in their own
// reserved UUID namespace, next to the SCU calendar's. They are read-only and never stored.
const PREFIX = 'da2f880c-2a83-8d1a-8c05-'
export const CAMPUS_CALENDAR_SOURCE_LABEL = '\nCalendar: '
const EMBED = 'https://calendar.google.com/calendar/embed'

/** 48 bits of a SHA-256 hex digest, so the same occurrence keeps the same ID between reads. */
export function campusCalendarId(digestHex: string): string {
  return `${PREFIX}${digestHex.slice(0, 12).toLowerCase()}`
}

export function isCampusCalendarId(id: string): boolean {
  return id.toLowerCase().startsWith(PREFIX)
}

/** The public calendar page a listing came from, or null when it is not one we read. */
export function parseCampusCalendarSource(value: string): string | null {
  let url: URL
  try { url = new URL(value.trim()) } catch { return null }
  if (url.origin + url.pathname !== EMBED || url.username || url.password || url.hash) return null
  const src = url.searchParams.get('src') ?? ''
  return /^[A-Za-z0-9._-]{1,180}@(?:group|resource)\.calendar\.google\.com$/.test(src) ? url.href : null
}
