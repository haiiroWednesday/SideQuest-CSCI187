// Listings read live from public club calendars (Google Calendar public feeds) get IDs in their own
// reserved UUID namespace, next to the SCU calendar's. They are read-only and never stored.
const PREFIX = 'da2f880c-2a83-8d1a-8c05-'
export const CAMPUS_CALENDAR_SOURCE_LABEL = '\nCalendar: '
const EMBED = 'https://calendar.google.com/calendar/embed'
const ATHLETICS = 'https://santaclarabroncos.com'
const PRESENTS = 'https://scupresents.scu.edu'
const LUMA = 'https://luma.com'
const SCU = 'https://www.scu.edu'
const IEEE = 'https://events.vtools.ieee.org'
/** One issue of the Leavey undergraduate newsletter, e.g. /business/undergraduates/news/2026-2027/career-center-1113-issue-.html. */
const LEAVEY_ISSUE = /^\/business\/undergraduates\/news\/20\d\d-(?:20)?\d\d\/[a-z0-9-]{1,120}\.html$/
/** One issue of the Graduate Engineering Circuit, e.g. /email/engineering/graduate-programs/weekly-newsletters/f26w10/. */
const ENGINEERING_ISSUE = /^\/email\/engineering\/graduate-programs\/weekly-newsletters\/[fwspu]\d\d-?w\d{1,2}\/$/i
/** Club calendars kept in a club's own Google account, named one by one (any other gmail.com calendar is refused). */
const CLUB_GMAIL_CALENDARS = new Set(['santaclara.acm@gmail.com'])
/** Campus Recreation's two fitness schedule pages, exactly. */
const FITNESS_PAGES = new Set(['https://www.scu.edu/recreation/fitness/fitnessclassschedule/', 'https://www.scu.edu/recreation/fitness/finalsfitnessclassschedule/'])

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
  if (url.origin === ATHLETICS && !url.username && !url.password && !url.hash) {
    // The schedule itself, or one game's page by its numbers and nothing else.
    if (url.pathname === '/calendar' && !url.search) return url.href
    const keys = [...url.searchParams.keys()]
    const game = url.pathname === '/calendar.aspx' && /^\d{1,9}$/.test(url.searchParams.get('game_id') ?? '')
      && keys.every(key => key === 'game_id' || (key === 'sport_id' && /^\d{1,4}$/.test(url.searchParams.get(key) ?? '')))
      && new Set(keys).size === keys.length
    return game ? url.href : null
  }
  if (url.username || url.password || url.hash) return null
  // One show's box-office page, a club's Luma page, or a fitness schedule page: a fixed path and no query.
  if (!url.search && url.origin === PRESENTS && /^\/event\/[a-z0-9-]{1,120}$/.test(url.pathname)) return url.href
  if (!url.search && url.origin === LUMA && /^\/[a-z0-9-]{2,60}$/.test(url.pathname)) return url.href
  if (!url.search && FITNESS_PAGES.has(url.href)) return url.href
  if (!url.search && url.origin === SCU && LEAVEY_ISSUE.test(url.pathname)) return url.href
  if (!url.search && url.origin === SCU && ENGINEERING_ISSUE.test(url.pathname)) return url.href
  if (!url.search && url.origin === IEEE && /^\/m\/\d{1,9}$/.test(url.pathname)) return url.href
  if (url.origin + url.pathname !== EMBED) return null
  const src = url.searchParams.get('src') ?? ''
  return /^[A-Za-z0-9._-]{1,180}@(?:group|resource)\.calendar\.google\.com$/.test(src) || CLUB_GMAIL_CALENDARS.has(src) ? url.href : null
}

/** What the link under a calendar listing is called. */
export const campusCalendarSourceName = (href: string) =>
  href.startsWith(`${ATHLETICS}/`) ? 'Bronco Athletics game page'
    : href.startsWith(`${PRESENTS}/`) ? 'SCU Presents tickets'
      : FITNESS_PAGES.has(href) ? 'Campus Recreation fitness schedule'
        : href.startsWith(`${LUMA}/`) ? 'Club page on Luma'
          : href.startsWith(`${SCU}/business/`) ? 'Leavey newsletter issue'
            : href.startsWith(`${SCU}/email/engineering/`) ? 'Graduate Engineering Circuit issue'
            : href.startsWith(`${IEEE}/`) ? 'IEEE event page'
          : 'Club calendar'
