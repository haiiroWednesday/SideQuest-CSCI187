// MODEL: shared M2 event contract, validation and storage-independent catalog.
// Consumers depend on EventCatalogPort; adapters translate database rows.
// Historical M1 event data remains in events.ts for existing browser records.
import { isValidDate, toMinutes } from './events'
import { isEventSource, isTagSource, normalizeTags, TAG_ERROR, type EventSource, type EventTag, type TagSource } from './eventTags'
import { ATTEND_ERROR, isAttendMode, type AttendMode } from './attend'

export type CampusEvent = {
  id: string
  title: string
  hostName: string
  description: string
  location: string
  date: string  // YYYY-MM-DD in America/Los_Angeles
  start: string // HH:mm on date
  end: string   // HH:mm on date, strictly after start
  // SCU's posting policy (scu.edu/csi/organizations/resources/advertising): every ad names
  // the primary student organizer and their contact, and carries the Access Policy
  // Statement built from them. Optional on read so events posted before the rule still load.
  organizer?: string     // primary student organizer
  contact?: string       // their email address or phone number
  accessibility?: string // the Access Policy Statement, always accessStatement(organizer, contact)
  // Optional legacy host metadata. It does not affect posting eligibility.
  hostKind?: HostKind
  // Optional host-set attributes students can filter on (free food, guest speaker, ...).
  tags?: EventTag[]
  /** Who set the tags: the host on Post, or a reviewer for imported events. Never inferred. */
  tagsBy?: TagSource
  /** Where the event came from; absent means a host posted it in SideQuest. */
  source?: EventSource
  /** How to attend, set by the host on Post: 'set' (be there for all of it) or 'dropin' (stop by
   *  any time). Absent means 'set', which is what every event from before this field means. */
  attend?: AttendMode
  /** The source gave a start and no end. The end is assumed, ASSUMED_LENGTH_MINUTES after the
   *  start, so planning and fit can count it, and screens say "end not given" with a fading tail. Only imported
   *  listings carry it: a host posting on SideQuest always gives an end. */
  endAssumed?: true
}

/** How long an event with no published end is taken to last. */
export const ASSUMED_LENGTH_MINUTES = 120

/** The assumed end for a start with no published end: two hours on, kept on the same day. */
export function assumedEnd(start: string): string | null {
  const minutes = toMinutes(start)
  if (minutes === null) return null
  const end = Math.min(minutes + ASSUMED_LENGTH_MINUTES, 23 * 60 + 59)
  if (end <= minutes) return null
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
}

export const HOST_KINDS = ['student-org', 'department'] as const
export type HostKind = typeof HOST_KINDS[number]
export const isHostKind = (value: unknown): value is HostKind => (HOST_KINDS as readonly unknown[]).includes(value)
// The statement exists only when both of its blanks are filled.
function builtStatement(organizer: unknown, contact: unknown): string | undefined {
  const name = String(organizer ?? '').trim(), reach = String(contact ?? '').trim()
  return name && reach ? accessStatement(name, reach) : undefined
}

// Compatibility for old clients: spaceConfirmed is accepted but never required or stored.
export type EventDraft = Omit<CampusEvent, 'id'> & { spaceConfirmed?: boolean }

/** A new post. `editKey` is present when the catalog can change this event later: only the
 *  browser that posted gets it, and only that key can edit the event. It is never stored in the event. */
export type PostedEvent = CampusEvent & { editKey?: string }

export interface EventCatalogPort {
  create(draft: EventDraft): Promise<CampusEvent>
  /** Post and, when this catalog can edit, also return the new event's edit key. Optional. */
  createWithEditKey?(draft: EventDraft): Promise<PostedEvent>
  listUpcoming(): Promise<CampusEvent[]>
  getById(id: string): Promise<CampusEvent | null>
  /** Change an event with the key it was posted with. Optional: a catalog without it cannot edit. */
  update?(id: string, draft: EventDraft, editKey: string): Promise<CampusEvent>
  /** Change an event the signed-in SCU account posted. The database decides ownership (RLS). Optional. */
  updateOwn?(id: string, draft: EventDraft): Promise<CampusEvent>
  /** Remove an event the signed-in SCU account posted. Optional. */
  deleteOwn?(id: string): Promise<void>
  /** IDs of upcoming events the signed-in SCU account posted. Optional. */
  ownIds?(): Promise<string[]>
  /** Report a student's post as the signed-in SCU account (model/postTrust.ts). Optional. */
  reportPost?(id: string, reason: 'not_real' | 'wrong_details'): Promise<void>
}

export const EDITING_OFF_ERROR = 'Editing isn\'t available yet. Your event is unchanged.'
export const NOT_YOUR_EVENT_ERROR = 'This event can only be edited from the browser that posted it.'
export const NOT_OWNED_ERROR = 'Only the SCU account that posted this event can change it.'

// ---------------------------------------------------------------------------
// Errors. Every port method returns a Promise, so a failure is a REJECTED
// promise holding an EventCatalogError. `kind` lets the UI decide what to show:
//   'invalid'     → the draft broke a rule; show `message` next to the form.
//   'unavailable' → storage could not be reached; show a retry message.
export type EventCatalogErrorKind = 'invalid' | 'unavailable'

export class EventCatalogError extends Error {
  readonly kind: EventCatalogErrorKind
  constructor(kind: EventCatalogErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'EventCatalogError'
    this.kind = kind
  }
}

// ---------------------------------------------------------------------------
// Field limits mirror the CHECK constraints in
// supabase/migrations/20261103000000_create_events.sql, so the app rejects
// the same drafts the database would, with a readable message.
export const CATALOG_LIMITS = {
  title: 120,
  hostName: 120,
  description: 2000,
  location: 200,
} as const

// Optional legacy metadata limits; no posting-policy requirement.
export const ACCESS_LIMITS = {
  organizer: 60,
  contact: 120,
  accessibility: 500,
} as const
type AccessField = keyof typeof ACCESS_LIMITS
const ACCESS_FIELDS = Object.keys(ACCESS_LIMITS) as AccessField[]

// SCU's Access Policy Statement, word for word. Hosts fill NAME and contact only.
export const ACCESS_STATEMENT_START = 'In compliance with the ADA/504, please direct your accommodation requests to '
export function accessStatement(organizer: string | undefined, contact: string | undefined): string {
  return `${ACCESS_STATEMENT_START}${String(organizer ?? '').trim()} at ${String(contact ?? '').trim()}.`
}
// SCU asks for an email address; a phone number is acceptable.
const CONTACT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CONTACT_PHONE = /^\+?[\d\s().-]+$/
export function isContactEmailOrPhone(text: string): boolean {
  return CONTACT_EMAIL.test(text) || (CONTACT_PHONE.test(text) && text.replace(/\D/g, '').length >= 7 && text.replace(/\D/g, '').length <= 15)
}

// Posting-only limits, applied by catalogPostingErrors() and mirrored by the
// anonymous INSERT policy in
// supabase/migrations/20261111000000_event_text_posting_rules.sql. They are
// stricter than CATALOG_LIMITS (the storage ceiling), which read paths keep
// using so older, longer events still list, open and can be planned.
// Each value must stay <= the matching CATALOG_LIMITS value.
export const POSTING_LIMITS = {
  title: 80,
  hostName: 60,
  description: 1000,
  location: 120,
} as const

// Names and places need at least one Unicode letter (L*) or decimal digit (Nd),
// so text made only of symbols or emoji cannot be posted. \p{Nd} rather than \p{N} matches
// ICU's u_isalnum, which the database policy uses via [[:alnum:]] with the
// "und-x-icu" collation, so app and database accept the same text.
const LETTER_OR_DIGIT = /[\p{L}\p{Nd}]/u
const REQUIRES_LETTER_OR_DIGIT = ['title', 'hostName', 'location'] as const

export function hasLetterOrDigit(text: string): boolean {
  return LETTER_OR_DIGIT.test(text)
}

const FIELD_LABELS: Record<keyof typeof CATALOG_LIMITS, string> = {
  title: 'event title',
  hostName: 'host name',
  description: 'description',
  location: 'location',
}

// One message per invalid field, keyed by contract field name, so a form can
// show each error next to its own input. An empty object means valid.
export type CatalogFieldErrors = Partial<Record<keyof EventDraft, string>>

// The order in which fields are checked. It is also the order of the form.
// The seven required event fields; legacy optional metadata remains accepted.
export const BASE_FIELD_ORDER = ['title', 'hostName', 'description', 'location', 'date', 'start', 'end'] as const
export const DRAFT_FIELD_ORDER: readonly (keyof EventDraft)[] = [...BASE_FIELD_ORDER, 'attend', 'hostKind', 'organizer', 'contact', 'spaceConfirmed', 'tags']

export function trimDraft(draft: EventDraft): EventDraft {
  return {
    title: String(draft.title ?? '').trim(),
    hostName: String(draft.hostName ?? '').trim(),
    description: String(draft.description ?? '').trim(),
    location: String(draft.location ?? '').trim(),
    date: draft.date,
    start: draft.start,
    end: draft.end,
    // Present only when given, so drafts from before the posting rule keep their exact shape.
    // The statement is always built from organizer and contact, never typed, so its wording stays SCU's.
    ...(draft.organizer !== undefined ? { organizer: String(draft.organizer ?? '').trim() } : {}),
    ...(draft.contact !== undefined ? { contact: String(draft.contact ?? '').trim() } : {}),
    ...(builtStatement(draft.organizer, draft.contact) !== undefined ? { accessibility: builtStatement(draft.organizer, draft.contact) } : {}),
    ...(draft.hostKind !== undefined ? { hostKind: draft.hostKind } : {}),
    ...(draft.spaceConfirmed !== undefined ? { spaceConfirmed: draft.spaceConfirmed === true } : {}),
    // Tags stay as given here; catalogDraftErrors() refuses unknown ones and toEventRow() orders them.
    ...(draft.tags !== undefined ? { tags: draft.tags } : {}),
    // A post can only ever be tagged by its host; reviewer tags come from the import pipeline.
    ...(draft.tags !== undefined ? { tagsBy: 'host' as const } : {}),
    // Kept as given; catalogDraftErrors() refuses anything but the two known values.
    ...(draft.attend !== undefined ? { attend: draft.attend } : {}),
  }
}

// Validate field shape and field lengths for every caller, matching the
// database CHECK constraints. The separate catalogPostingErrors() adds the
// posting-only text and campus-time rules; createEventCatalog() enforces both before every insert.
//
// Note: JavaScript counts an emoji as 2 characters, while Postgres counts it as 1.
// The app is therefore slightly stricter than the database, never looser.
export function catalogDraftErrors(draft: EventDraft): CatalogFieldErrors {
  const trimmed = trimDraft(draft)
  const errors: CatalogFieldErrors = {}
  for (const field of Object.keys(CATALOG_LIMITS) as (keyof typeof CATALOG_LIMITS)[]) {
    if (!trimmed[field]) errors[field] = `Please enter the ${FIELD_LABELS[field]}.`
    else if (trimmed[field].length > CATALOG_LIMITS[field]) {
      errors[field] = `The ${FIELD_LABELS[field]} must be ${CATALOG_LIMITS[field]} characters or fewer.`
    }
  }
  if (!isValidDate(trimmed.date)) errors.date = 'Please choose a valid event date.'
  const start = toMinutes(trimmed.start)
  const end = toMinutes(trimmed.end)
  if (start === null || end === null || start >= end) {
    errors[start === null ? 'start' : 'end'] = 'The event must end later than it starts, on the same day.'
  }
  for (const field of ACCESS_FIELDS) {
    const value = trimmed[field]
    if (value === undefined) continue
    if (typeof value !== 'string') errors[field] = ACCESS_MESSAGES[field].missing
    else if (value.length > ACCESS_LIMITS[field]) errors[field] = `The ${ACCESS_MESSAGES[field].label} must be ${ACCESS_LIMITS[field]} characters or fewer.`
  }
  if (trimmed.tags !== undefined && normalizeTags(trimmed.tags) === null) errors.tags = TAG_ERROR
  if (trimmed.hostKind !== undefined && !isHostKind(trimmed.hostKind)) errors.hostKind = 'Choose who hosts the event.'
  if (trimmed.attend !== undefined && !isAttendMode(trimmed.attend)) errors.attend = ATTEND_ERROR
  return errors
}

const ACCESS_MESSAGES: Record<AccessField, { label: string; missing: string }> = {
  organizer: { label: 'organizer name', missing: 'Add the primary student organizer\'s name.' },
  contact: { label: 'contact', missing: 'Add the organizer\'s email or phone number.' },
  accessibility: { label: 'access statement', missing: 'Add the organizer\'s name and contact for the access statement.' },
}

export const postingDraftErrors = catalogPostingErrors

export function isCatalogEvent(value: unknown): value is CampusEvent {
  if (!value || typeof value !== 'object') return false
  const event = value as Partial<CampusEvent>
  if (typeof event.id !== 'string' || !event.id.trim()) return false
  for (const field of BASE_FIELD_ORDER) if (typeof event[field] !== 'string') return false
  for (const field of ACCESS_FIELDS) if (event[field] !== undefined && typeof event[field] !== 'string') return false
  if (event.tags !== undefined && normalizeTags(event.tags) === null) return false
  if (event.hostKind !== undefined && !isHostKind(event.hostKind)) return false
  if (event.attend !== undefined && !isAttendMode(event.attend)) return false
  if (event.endAssumed !== undefined && event.endAssumed !== true) return false
  return firstFieldError(catalogDraftErrors(event as EventDraft)) === null
}

// The first error in form order, or null when there is none.
export function firstFieldError(errors: CatalogFieldErrors): string | null {
  for (const field of DRAFT_FIELD_ORDER) if (errors[field]) return errors[field]
  return null
}

// Check a draft against the shared contract and return a trimmed copy.
export function validateCatalogDraft(draft: EventDraft): { draft: EventDraft; error: null } | { draft: null; error: string } {
  const error = firstFieldError(catalogDraftErrors(draft))
  return error === null ? { draft: trimDraft(draft), error: null } : { draft: null, error }
}

// ---------------------------------------------------------------------------
// Campus clock. The contract says dates/times are Santa Clara wall-clock
// values, so "upcoming" is judged in America/Los_Angeles, not in UTC and not
// in whatever timezone the visitor's laptop happens to use.
export const CAMPUS_TIME_ZONE = 'America/Los_Angeles'

// Building an Intl formatter is slow (it showed up as the lag when a card opens), so make one and reuse it.
let campusFormat: Intl.DateTimeFormat | null = null
export function campusNow(now: Date = new Date()): { date: string; time: string } {
  campusFormat ??= new Intl.DateTimeFormat('en-CA', {
    timeZone: CAMPUS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  // Dec 12: the answer only changes once a minute, and formatToParts is slow. A page change called this hundreds of
  // times (every ticket asks), so the last few minutes are kept. Copies are returned, so a caller can never change the cache.
  const minute = Math.floor(now.getTime() / 60000)
  let hit = campusCache.get(minute)
  if (!hit) {
    const parts = campusFormat.formatToParts(now)
    const get = (type: string) => parts.find(part => part.type === type)?.value ?? ''
    hit = { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
    if (campusCache.size > 32) campusCache.clear()
    campusCache.set(minute, hit)
  }
  return { ...hit }
}
const campusCache = new Map<number, { date: string; time: string }>()

// Posting horizon: an event date may be at most this many years after the
// current campus date, inclusive. Posting and the Post form's date max use
// latestPostingDate(). This is a posting rule only: the Schedule does not
// apply it to events that are already in the catalog.
export const MAX_POSTING_YEARS_AHEAD = 1

// The same month/day MAX_POSTING_YEARS_AHEAD years after the campus date.
// Feb 29 clamps to Feb 28 in a non-leap target year, matching Postgres
// `date + interval '1 year'`, so app and SQL reports agree on the boundary.
export function latestPostingDate(now: Date = new Date()): string {
  const [year, month, day] = campusNow(now).date.split('-').map(Number)
  const targetYear = year + MAX_POSTING_YEARS_AHEAD
  // Day 0 of the next month is the last day of `month` (UTC avoids DST).
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${String(targetYear).padStart(4, '0')}-${pad(month)}-${pad(Math.min(day, lastDay))}`
}

// YYYY-MM-DD strings compare in calendar order as text.
export function isWithinPostingHorizon(date: string, now: Date = new Date()): boolean {
  return isValidDate(date) && date >= campusNow(now).date && date <= latestPostingDate(now)
}

// The same posting-time rule must protect every catalog caller, including
// scripts or future controllers that do not use the React posting form.
// Use the Santa Clara wall-clock, not the browser's arbitrary timezone.
export function catalogPostingErrors(draft: EventDraft, now: Date = new Date()): CatalogFieldErrors {
  const errors = catalogDraftErrors(draft)
  const value = trimDraft(draft)
  const campus = campusNow(now)
  // Text rules for new posts only; a blank field keeps its "Please enter" message.
  for (const field of Object.keys(POSTING_LIMITS) as (keyof typeof POSTING_LIMITS)[]) {
    if (!value[field]) continue
    if (value[field].length > POSTING_LIMITS[field]) {
      errors[field] = `The ${FIELD_LABELS[field]} must be ${POSTING_LIMITS[field]} characters or fewer.`
    } else if ((REQUIRES_LETTER_OR_DIGIT as readonly string[]).includes(field) && !hasLetterOrDigit(value[field])) {
      errors[field] = `The ${FIELD_LABELS[field]} must include at least one letter or number.`
    }
  }
  // Legacy optional organizer/contact metadata remains validated when supplied.
  for (const field of ['organizer', 'contact'] as const) {
    if (errors[field]) continue
    const text = value[field] ?? ''
    if (!text) continue
    if (!hasLetterOrDigit(text)) errors[field] = `The ${ACCESS_MESSAGES[field].label} must include at least one letter or number.`
  }
  if (!errors.contact && value.contact && !isContactEmailOrPhone(value.contact)) {
    errors.contact = 'Use an email address or a phone number.'
  }
  if (!errors.organizer && !errors.contact && value.accessibility && value.accessibility.length > ACCESS_LIMITS.accessibility) {
    errors.contact = ACCESS_MESSAGES.accessibility.missing
  }
  if (!errors.date && value.date < campus.date) {
    errors.date = 'Events cannot be posted in the past. Choose today or a future date.'
  } else if (!errors.date && !isWithinPostingHorizon(value.date, now)) {
    errors.date = `Events can be posted up to one year ahead. Choose a date on or before ${latestPostingDate(now)}.`
  } else if (!errors.date && !errors.start && !errors.end &&
    value.date === campus.date && value.start < campus.time) {
    errors.start = 'This event has already started. Choose a future start time.'
  }
  return errors
}

// An event is upcoming until it ends. One that is still running counts too.
export function isUpcoming(event: Pick<CampusEvent, 'date' | 'end'>, now: Date = new Date()): boolean {
  const campus = campusNow(now)
  return event.date > campus.date || (event.date === campus.date && event.end > campus.time)
}

// Predictable order: date, then start time, then ID. Ties still sort the same
// way after a reload. YYYY-MM-DD and HH:mm strings sort correctly as text.
export function compareEvents(a: CampusEvent, b: CampusEvent): number {
  return a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id)
}

// ---------------------------------------------------------------------------
// Storage boundary. An EventTable is the minimum a backing store must do.
// It speaks database column names (snake_case) and the database assigns IDs,
// as Postgres does with `default gen_random_uuid()`.
//
// Adapters:
//   - supabaseEventTable.ts → the real shared catalog (Supabase Postgres)
//   - inMemoryEventTable.ts → TEST FIXTURE ONLY, not shared persistence
export type EventRow = {
  id: string
  title: string
  host_name: string
  description: string
  location: string
  event_date: string // YYYY-MM-DD
  start_time: string // Postgres returns HH:mm:ss for `time` columns
  end_time: string
  // Null on events posted before the posting-policy columns existed.
  organizer?: string | null
  contact?: string | null
  accessibility?: string | null
  host_kind?: string | null
  // text[]; null on events posted before the tags column existed (20261125020000_event_tags.sql).
  tags?: string[] | null
  tags_by?: string | null
  /** Only on browser-local sample rows (the review build): the end is assumed. The database never has it. */
  end_assumed?: boolean | null
  /** Set by the import pipeline (PR #86); absent on events posted in SideQuest. */
  source?: string | null
  /** 'dropin', or null/absent for an event that starts at a set time
   *  (supabase/proposals/20261126000000_event_attend_REVIEW_ONLY.sql, review only). */
  attend?: string | null
}

export type NewEventRow = Omit<EventRow, 'id'>
/** An edit writes every field the form owns. Optional ones are null when cleared, so a removed
 *  tag or a switch back to a set time is saved too. */
export type EditableEventRow = Omit<NewEventRow, 'tags' | 'tags_by' | 'attend'> & {
  tags: EventRow['tags'] | null; tags_by: EventRow['tags_by'] | null; attend: EventRow['attend'] | null
}

// Browser and in-memory adapters match the SQL TIME format on reads.
export function toSqlTime(time: string): string {
  return time.length === 5 ? `${time}:00` : time
}

export interface EventTable {
  insert(row: NewEventRow): Promise<EventRow>
  /** Optional, for editing: attach the SHA-256 hash of an edit key to a row just inserted.
   *  True when the hash was saved. A table without it offers no editing. */
  claimEditKey?(id: string, keyHash: string): Promise<boolean>
  /** Optional, for editing: change a row when keyHash matches its saved hash. Null when the
   *  row does not exist or the hash does not match. Columns missing from `changes` are kept. */
  updateWithKey?(id: string, keyHash: string, changes: EditableEventRow): Promise<EventRow | null>
  /** Optional, owner editing: change a row the caller owns. The store decides ownership (RLS for
   *  Supabase). Null when no row changed: unknown event, or not the caller's. */
  updateOwned?(id: string, changes: EditableEventRow): Promise<EventRow | null>
  /** Optional, owner deleting: true when exactly the caller's row was removed. */
  deleteOwned?(id: string): Promise<boolean>
  /** Optional: IDs of rows the caller owns. */
  selectOwnedIds?(): Promise<string[]>
  // Rows whose event_date is on or after `date`. The catalog sorts them and
  // drops events that already ended earlier today.
  selectFromDate(date: string): Promise<EventRow[]>
  selectById(id: string): Promise<EventRow | null>
}

// Translate between application fields and database columns at this boundary.
export function toEventRow(draft: EventDraft): NewEventRow {
  return {
    title: draft.title,
    host_name: draft.hostName,
    description: draft.description,
    location: draft.location,
    event_date: draft.date,
    start_time: draft.start,
    end_time: draft.end,
    // The statement is rebuilt here too, so no caller can store other wording.
    ...(draft.organizer ? { organizer: draft.organizer } : {}),
    ...(builtStatement(draft.organizer, draft.contact) !== undefined ? { accessibility: builtStatement(draft.organizer, draft.contact) } : {}),
    ...(draft.hostKind !== undefined ? { host_kind: draft.hostKind } : {}),
    ...(draft.tags !== undefined && normalizeTags(draft.tags)?.length ? { tags: normalizeTags(draft.tags)!, tags_by: draft.tagsBy ?? 'host' } : {}),
    ...(draft.contact ? { contact: draft.contact } : {}),
    // Only a drop-in event writes the column. A set-time event stays NULL, like every older row.
    ...(draft.attend === 'dropin' ? { attend: 'dropin' } : {}),
  }
}

/** The row an edit writes: the same mapping as a post, with cleared optional fields as null. */
export function toEditableRow(draft: EventDraft): EditableEventRow {
  const row = toEventRow(draft)
  return { ...row, tags: row.tags ?? null, tags_by: row.tags_by ?? null, attend: row.attend ?? null }
}

/** Edit keys: 32 random bytes, sent to the poster's browser. Only their SHA-256 hash is stored. */
export function newEditKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}
export async function hashEditKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}
const EDIT_KEY_PATTERN = /^[0-9a-f]{64}$/
export function isEditKey(value: unknown): value is string {
  return typeof value === 'string' && EDIT_KEY_PATTERN.test(value)
}

function rowTags(value: unknown, by: unknown): { tags?: EventTag[]; tagsBy?: TagSource } {
  if (!Array.isArray(value)) return {}
  const known = normalizeTags(value.filter(tag => normalizeTags([tag]) !== null))
  return known?.length ? { tags: known, tagsBy: isTagSource(by) ? by : 'host' } : {}
}

export function fromEventRow(row: EventRow): CampusEvent {
  return {
    id: String(row.id),
    title: row.title,
    hostName: row.host_name,
    description: row.description,
    location: row.location,
    date: row.event_date,
    // slice(0, 5) turns Postgres "14:00:00" into the contract's "14:00".
    start: row.start_time.slice(0, 5),
    end: row.end_time.slice(0, 5),
    ...(typeof row.organizer === 'string' && row.organizer ? { organizer: row.organizer } : {}),
    ...(typeof row.accessibility === 'string' && row.accessibility ? { accessibility: row.accessibility } : {}),
    ...(typeof row.contact === 'string' && row.contact ? { contact: row.contact } : {}),
    ...(isHostKind(row.host_kind) ? { hostKind: row.host_kind } : {}),
    // An unknown tag from storage is dropped rather than shown; the rest stay.
    ...rowTags(row.tags, row.tags_by),
    ...(isEventSource(row.source) ? { source: row.source } : {}),
    // Anything but a stored 'dropin' reads as a set-time event, the strict rule.
    ...(row.attend === 'dropin' ? { attend: 'dropin' as const } : {}),
    ...(row.end_assumed === true ? { endAssumed: true as const } : {}),
  }
}

// Postgres stores IDs in a `uuid` column. A malformed ID (for example, a stale
// value in someone's local Schedule) is simply "not found". It never reaches
// the database, which would answer with a type error instead.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function isCatalogId(id: string): boolean {
  return UUID_PATTERN.test(id)
}

// ---------------------------------------------------------------------------
// The one EventCatalog implementation. Every adapter shares the same
// validation, mapping, ordering and error behavior.
export function createEventCatalog(table: EventTable, clock: () => Date = () => new Date()): EventCatalogPort {
  const unavailable = (action: string, cause: unknown) =>
    new EventCatalogError('unavailable', `Could not ${action} right now. Please check your connection and try again.`, { cause })

  async function create(draft: EventDraft): Promise<CampusEvent> {
    const postingError = firstFieldError(catalogPostingErrors(draft, clock()))
    if (postingError !== null) throw new EventCatalogError('invalid', postingError)
    const result = validateCatalogDraft(draft)
    if (result.error !== null) throw new EventCatalogError('invalid', result.error)
    let row: EventRow
    try { row = await table.insert(toEventRow(result.draft)) }
    catch (cause) { throw new EventCatalogError('unavailable', 'Could not confirm this post. Check Discover before trying again.', { cause }) }
    return fromEventRow(row)
  }

  return {
    create,

    async createWithEditKey(draft) {
      const event = await create(draft)
      // The post is saved either way. A key that could not be attached only means no editing later.
      if (!table.claimEditKey || !globalThis.crypto?.subtle) return event
      try {
        const editKey = newEditKey()
        return await table.claimEditKey(event.id, await hashEditKey(editKey)) ? { ...event, editKey } : event
      } catch { return event }
    },

    async update(id, draft, editKey) {
      if (!table.updateWithKey) throw new EventCatalogError('unavailable', EDITING_OFF_ERROR)
      if (!isCatalogId(id) || !isEditKey(editKey)) throw new EventCatalogError('invalid', NOT_YOUR_EVENT_ERROR)
      const postingError = firstFieldError(catalogPostingErrors(draft, clock()))
      if (postingError !== null) throw new EventCatalogError('invalid', postingError)
      const result = validateCatalogDraft(draft)
      if (result.error !== null) throw new EventCatalogError('invalid', result.error)
      let row: EventRow | null
      try { row = await table.updateWithKey(id, await hashEditKey(editKey), toEditableRow(result.draft)) }
      catch (cause) {
        if (cause instanceof EventCatalogError) throw cause
        throw new EventCatalogError('unavailable', 'Could not save your changes. Check the event before trying again.', { cause })
      }
      if (!row) throw new EventCatalogError('invalid', NOT_YOUR_EVENT_ERROR)
      return fromEventRow(row)
    },

    ...(table.updateOwned ? {
      async updateOwn(id: string, draft: EventDraft) {
        if (!isCatalogId(id)) throw new EventCatalogError('invalid', NOT_OWNED_ERROR)
        const postingError = firstFieldError(catalogPostingErrors(draft, clock()))
        if (postingError !== null) throw new EventCatalogError('invalid', postingError)
        const result = validateCatalogDraft(draft)
        if (result.error !== null) throw new EventCatalogError('invalid', result.error)
        let row: EventRow | null
        try { row = await table.updateOwned!(id, toEditableRow(result.draft)) }
        catch (cause) { throw new EventCatalogError('unavailable', 'Could not save your changes. Check the event before trying again.', { cause }) }
        if (!row) throw new EventCatalogError('invalid', NOT_OWNED_ERROR)
        return fromEventRow(row)
      },
    } : {}),

    ...(table.deleteOwned ? {
      async deleteOwn(id: string) {
        if (!isCatalogId(id)) throw new EventCatalogError('invalid', NOT_OWNED_ERROR)
        let removed: boolean
        try { removed = await table.deleteOwned!(id) }
        catch (cause) { throw new EventCatalogError('unavailable', 'Could not delete this event right now. It is still posted.', { cause }) }
        if (!removed) throw new EventCatalogError('invalid', NOT_OWNED_ERROR)
      },
    } : {}),

    ...(table.selectOwnedIds ? {
      async ownIds() {
        try { return (await table.selectOwnedIds!()).filter(isCatalogId) }
        catch (cause) { throw unavailable('load your events', cause) }
      },
    } : {}),

    async listUpcoming() {
      const now = clock()
      let rows: EventRow[]
      try { rows = await table.selectFromDate(campusNow(now).date) }
      catch (cause) { throw unavailable('load events', cause) }
      return rows.map(fromEventRow).filter(event => isUpcoming(event, now)).sort(compareEvents)
    },

    async getById(id) {
      if (!isCatalogId(id)) return null
      let row: EventRow | null
      try { row = await table.selectById(id) }
      catch (cause) { throw unavailable('load this event', cause) }
      return row ? fromEventRow(row) : null
    },
  }
}
