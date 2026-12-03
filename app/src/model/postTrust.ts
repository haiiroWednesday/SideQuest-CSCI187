// MODEL: students' posts can be reported, and enough reports hide a post with no one approving (Dec 3, Cyn:
// "if this is gonna get big, we can't have team members approving"). The database weighs the reports
// (supabase/proposals/20261203000000_event_reports_REVIEW_ONLY.sql). Listings read from SCU's events calendar
// and the public club calendars are official and cannot be reported.
// Not here on purpose: an "Unconfirmed" mark on posts no official calendar lists. Cyn, Dec 3: most real club
// events are on no official calendar, so the mark would cast doubt on honest posters.
import { isCampusCalendarId } from './campusCalendarId'
import { isScuCalendarId } from './scuCalendarId'

/** Why a student reports a post. The database accepts these two words only. */
export const REPORT_REASONS = ['not_real', 'wrong_details'] as const
export type ReportReason = typeof REPORT_REASONS[number]
export const isReportReason = (value: unknown): value is ReportReason => (REPORT_REASONS as readonly unknown[]).includes(value)

/** Read from SCU's calendar or a public club calendar, never posted by a student. */
export function isOfficialListing(event: { id: string; source?: string }): boolean {
  return isScuCalendarId(event.id) || isCampusCalendarId(event.id) || event.source === 'scu-calendar'
}
