// MODEL: whether an imported listing belongs in a campus app for students (Nov 30, Cyn: "a lot of weird
// events that do not happen on our campus"). SCU's calendars also carry staff-only sessions, alumni chapter
// gatherings and events in other cities. Those are set aside at import, with the reason, and never shown.
// Posted events are not judged here: a host who posts on SideQuest chose to post for students.
import { placeIndexFor } from './walkEstimate'

export type SetAsideReason = 'staff-only' | 'alumni' | 'applicants' | 'off-campus' | 'no-place' | 'opening-hours'
export type AudienceVerdict = { keep: true } | { keep: false; reason: SetAsideReason }
export type ImportedListing = { title: string; hostName: string; location: string }

/** A place nobody can walk to yet. */
const NO_PLACE = /^\s*(?:tbd|tba|to be (?:determined|announced)|location tbd|various(?: locations)?|multiple locations|see (?:description|details)|n\/a)\s*\.?\s*$/i

// SCU calendar groups that post nothing for students (checked against the live feed, Nov 30): staff training,
// committee meetings, faculty development, retiree classes (Osher), and office closures. Matched as the whole
// group name, so a group that also runs student events is never caught by a word inside its name.
const STAFF_GROUPS = new Set(['human resources', 'faculty development', 'governance', 'academic technology', 'technology training',
  'advancement services', "controller's office", 'osher', 'admin', 'office of the registrar', 'provost', 'executive education'].map(name => name.toLowerCase()))
const ALUMNI_GROUPS = new Set(['alumni association'])
/** Graduate admission's info sessions and class visits are for people applying, not for students here. */
const APPLICANT_GROUPS = new Set(['graduate business', 'graduate admission', 'undergraduate admission'])
const APPLICANT_TITLE = /\b(?:information session|info session|class visit|admitted students?|prospective students?|campus tour)\b/i
/** Opening hours posted as events ("Reading Room Open", "By Appointment Only", "Peer Advisor Hours"). */
const OPENING_HOURS = /^(?:reading room open|by appointment only|open hours|building hours)\b|\b(?:(?:peer )?advis(?:ing|or) hours|office hours|drop-in advising)\b/i
const groupName = (host: string) => host.replace(/&amp;/g, '&').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()
// Offices whose calendar events are for employees. Kept narrow on purpose: an office that also runs
// student events (the Career Center, Campus Ministry) is not listed.
const STAFF_HOST = /\b(?:human resources|payroll|employee benefits|faculty senate|staff senate|faculty development|faculty collaborative)\b/i
const STAFF_TITLE = /\b(?:new employees?|employee (?:orientation|training|appreciation|welcome)|for (?:scu )?(?:faculty|staff|employees)(?: only)?|faculty (?:meeting|senate|retreat|luncheon|development|workshop|forum)|staff (?:meeting|senate|retreat|luncheon|appreciation|development|forum)|faculty and staff (?:party|luncheon|reception|gathering|celebration)|open enrollment|retirement (?:planning|seminar|party|reception)|retirees?|supervisor training|manager training)\b/i
const ALUMNI_HOST = /\balumni (?:association|relations|engagement|chapter)s?\b/i
const ALUMNI_TITLE = /\b(?:reunion|alumni (?:chapter|dinner|reception|mixer|happy hour|gathering|night|weekend|luncheon|brunch|golf)|chapter (?:dinner|event|gathering|mixer))\b/i
// Students are named: "students, faculty and staff welcome" is a student event.
const FOR_STUDENTS = /\bstudents?\b/i

// Other cities and states. Santa Clara itself is the campus's own city, so an address there stays.
const OTHER_CITY = /\b(?:san jos[eé]|san francisco|oakland|berkeley|palo alto|stanford|mountain view|sunnyvale|cupertino|los gatos|los altos|campbell|saratoga|milpitas|fremont|hayward|san mateo|redwood city|menlo park|burlingame|half moon bay|pacifica|morgan hill|gilroy|santa cruz|capitola|monterey|carmel|sacramento|los angeles|san diego|napa|sonoma|tahoe|seattle|portland|new york|chicago|boston|washington,? d\.?c\.?|rome|florence)\b/i
/** A US ZIP code outside the campus's own (95050, 95053). */
const OTHER_ZIP = /\b9[0-6]\d{3}\b/
const CAMPUS_ZIP = /\b950(?:50|53)\b/
const ONLINE = /\b(?:online|virtual|webinar|livestream|zoom)\b/i
/** "Stockton, Calif." or "Fresno, CA": a California address. One in Santa Clara stays (the campus's own city). */
const CA_ADDRESS = /,\s*(?:calif\.?|california|ca)\b/i
const OWN_CITY = /\bsanta clara\b/i

export function campusAudience(listing: ImportedListing): AudienceVerdict {
  const { title, hostName, location } = listing
  if (!location.trim() || NO_PLACE.test(location)) return { keep: false, reason: 'no-place' }
  const forStudents = FOR_STUDENTS.test(title), group = groupName(hostName)
  if (OPENING_HOURS.test(title)) return { keep: false, reason: 'opening-hours' }
  if (!forStudents && (STAFF_GROUPS.has(group) || STAFF_HOST.test(hostName) || STAFF_TITLE.test(title))) return { keep: false, reason: 'staff-only' }
  if (!forStudents && (ALUMNI_GROUPS.has(group) || ALUMNI_HOST.test(hostName) || ALUMNI_TITLE.test(title))) return { keep: false, reason: 'alumni' }
  if (APPLICANT_GROUPS.has(group) && APPLICANT_TITLE.test(title)) return { keep: false, reason: 'applicants' }
  // A known campus place wins: "Benson Center, Santa Clara, CA 95053" is on campus.
  if (placeIndexFor(location) >= 0) return { keep: true }
  const zip = location.match(OTHER_ZIP)
  if (OTHER_CITY.test(location) || ONLINE.test(location) || (zip && !CAMPUS_ZIP.test(zip[0])) || (CA_ADDRESS.test(location) && !OWN_CITY.test(location))) return { keep: false, reason: 'off-campus' }
  // A room number or a name we do not know yet ("Room 207", "Shapell Lounge B") is most likely on campus.
  return { keep: true }
}
