// CONTROLLER: prepare posting feedback and delegate validation and storage
// to the shared EventCatalogPort. The View never writes directly to storage.
import {
  createEventCatalog, EventCatalogError, firstFieldError, postingDraftErrors, EDITING_OFF_ERROR, NOT_YOUR_EVENT_ERROR, DRAFT_FIELD_ORDER,
  type CampusEvent, type CatalogFieldErrors, type EventCatalogPort, type EventDraft, type PostedEvent,
} from '../model/eventCatalog'
import { browserCatalogUnreadable, createBrowserEventTable, recoverBrowserCatalog, type CatalogStorage } from '../model/browserEventTable'
import { readCatalogWithDeadline, CatalogReadTimeoutError } from './catalogReads'
import { createHttpEventCatalog } from '../model/httpEventCatalog'
import { deviceStorage } from '../model/deviceStorage'
import { editKeyFor, saveEditKey } from './editKeys'
import { captureOwnershipChange, ownsEvent } from './ownEvents'

export type { CampusEvent, CatalogFieldErrors, EventCatalogPort, EventDraft } from '../model/eventCatalog'

// ---------------------------------------------------------------------------
// Which catalog the app talks to. `shared` is false for the browser-only
// fallback, and the UI must say so on screen.
export const browserCatalogStorage = browserStorage()

export type ConnectedCatalog = { catalog: EventCatalogPort; shared: boolean; postingRequiresSignIn?: boolean
  /** The server takes reports on students' posts (server/eventReports.ts). */
  reporting?: boolean }

/** Bind protected posting to the current tab's session provider, not stored identity. */
export function bindPostingSession(connection: ConnectedCatalog, getToken?: () => Promise<string | null>): ConnectedCatalog {
  if (!connection.postingRequiresSignIn) return connection
  return { ...connection, catalog: createHttpEventCatalog(undefined, getToken ?? (async () => null)) }
}

export function localEventCatalog(storage: CatalogStorage): ConnectedCatalog {
  return { catalog: createEventCatalog(createBrowserEventTable(storage)), shared: false }
}

export function connectEventCatalog(env: Readonly<Record<string, unknown>>, storage: CatalogStorage): ConnectedCatalog {
  return env.shared === true ? { catalog: createHttpEventCatalog(), shared: true } : localEventCatalog(storage)
}

// Acquire storage only inside guarded Model reads/writes. A blocked getter must
// never prevent a configured shared catalog from starting.
export function browserStorage(): CatalogStorage {
  return {
    // Blocked storage falls back to memory for the visit (model/deviceStorage).
    getItem: key => deviceStorage().getItem(key),
    setItem: (key, value) => deviceStorage().setItem(key, value),
  }
}

/** The browser-only catalog holds data that cannot be read: Discover offers recovery, as My Schedule does. */
export function localCatalogDamaged(): boolean { return browserCatalogUnreadable(browserCatalogStorage) }
/** Keeps the events that still read, drops the damaged rest. Call only after the student agrees. */
export function recoverLocalCatalog(): boolean { return recoverBrowserCatalog(browserCatalogStorage) }
export const CATALOG_RECOVERY_CONFIRMATION = 'Replace unreadable saved events with the ones that can still be read? Unreadable entries will be discarded.'

export function connectBrowserEventCatalog(env: Readonly<Record<string, unknown>> = {}): ConnectedCatalog {
  return connectEventCatalog(env, browserStorage())
}

export async function connectServerEventCatalog(): Promise<ConnectedCatalog> {
  try {
    const response = await readCatalogWithDeadline(() => fetch('/api/catalog', { credentials: 'same-origin' }))
    if (!response.ok) throw new Error('configuration unavailable')
    const config: unknown = await response.json()
    if (!config || typeof config !== 'object' || !('shared' in config) || typeof config.shared !== 'boolean') throw new Error('invalid configuration')
    // A configured protected catalog must not fall back to device-only posting.
    if ('postingRequiresSignIn' in config && config.postingRequiresSignIn === true) {
      return bindPostingSession({ catalog: createHttpEventCatalog(), shared: true, postingRequiresSignIn: true,
        ...('reporting' in config && config.reporting === true ? { reporting: true } : {}) })
    }
    return connectBrowserEventCatalog({ shared: config.shared })
  } catch {
    // A network error never silently turns shared data into browser-only data.
    return { catalog: createHttpEventCatalog(), shared: true }
  }
}

export {
  postingDraftErrors, trimDraft, CATALOG_LIMITS, POSTING_LIMITS, ACCESS_LIMITS, campusNow, latestPostingDate,
} from '../model/eventCatalog'
export { initialCampusWindow } from '../model/eventTiming'
export { ATTEND_CHOICES, attendOf, type AttendMode } from '../model/attend'

export type PostResult =
  | { status: 'posted'; event: CampusEvent; message: string }
  | { status: 'invalid'; fieldErrors: CatalogFieldErrors; error: string }
  | { status: 'failed'; error: string }

export async function postEvent(
  catalog: EventCatalogPort, draft: EventDraft, options: { now?: Date; shared?: boolean } = {},
): Promise<PostResult> {
  const fieldErrors = postingDraftErrors(draft, options.now)
  const first = firstFieldError(fieldErrors)
  if (first !== null) return { status: 'invalid', fieldErrors, error: 'Please fix the highlighted fields.' }
  const changeOwnership = captureOwnershipChange(catalog)
  try {
    const posted: PostedEvent = catalog.createWithEditKey ? await catalog.createWithEditKey(draft) : await catalog.create(draft)
    const { editKey, ...event } = posted
    // Kept on this device so the poster can edit later; never kept in the event itself.
    if (editKey) saveEditKey(event.id, editKey)
    // A signed-in post belongs to this account: Edit and Delete appear right away.
    if (catalog.updateOwn || catalog.deleteOwn) changeOwnership(event.id, true)
    const where = options.shared === false ? 'in this browser only (shared catalog not connected)' : 'to the shared catalog'
    return { status: 'posted', event, message: `Posted “${event.title}” ${where}. Event ID: ${event.id}` }
  } catch (error) {
    // The catalog re-checks against its own current clock. A request can cross
    // a minute boundary while in flight; preserve its validation message.
    if (error instanceof EventCatalogError) return { status: 'failed', error: error.message }
    return { status: 'failed', error: 'Could not post this event right now. Please try again.' }
  }
}

export type EditResult =
  | { status: 'saved'; event: CampusEvent }
  | { status: 'invalid'; fieldErrors: CatalogFieldErrors; error: string }
  | { status: 'failed'; error: string }

/** Save changes to an event this browser posted. Same rules as posting. */
export async function editEvent(
  catalog: EventCatalogPort, id: string, draft: EventDraft, options: { now?: Date } = {},
): Promise<EditResult> {
  const fieldErrors = postingDraftErrors(draft, options.now)
  if (firstFieldError(fieldErrors) !== null) return { status: 'invalid', fieldErrors, error: 'Please fix the highlighted fields.' }
  if (catalog.updateOwn && ownsEvent(id)) {
    try { return { status: 'saved', event: await catalog.updateOwn(id, draft) } }
    catch (error) {
      if (error instanceof EventCatalogError) return { status: 'failed', error: error.message }
      return { status: 'failed', error: 'Could not save your changes. Check the event before trying again.' }
    }
  }
  const key = editKeyFor(id)
  if (!catalog.update) return { status: 'failed', error: EDITING_OFF_ERROR }
  if (!key) return { status: 'failed', error: NOT_YOUR_EVENT_ERROR }
  try {
    return { status: 'saved', event: await catalog.update(id, draft, key) }
  } catch (error) {
    if (error instanceof EventCatalogError) return { status: 'failed', error: error.message }
    return { status: 'failed', error: 'Could not save your changes. Check the event before trying again.' }
  }
}

export type DeleteResult = { status: 'deleted' } | { status: 'failed'; error: string }

/** Remove an event the signed-in account posted. A lost response may leave the outcome unknown. */
export async function deleteEvent(catalog: EventCatalogPort, id: string): Promise<DeleteResult> {
  if (!catalog.deleteOwn) return { status: 'failed', error: 'Deleting needs a signed-in SCU account. Your event is unchanged.' }
  const changeOwnership = captureOwnershipChange(catalog)
  try {
    await catalog.deleteOwn(id)
    changeOwnership(id, false)
    return { status: 'deleted' }
  } catch (error) {
    if (error instanceof EventCatalogError) return { status: 'failed', error: error.message }
    return { status: 'failed', error: 'Could not confirm the delete. Check Discover before trying again.' }
  }
}

/** The form's starting values for an event being edited. */
export function draftFromEvent(event: CampusEvent): EventDraft {
  // Only the fields the form owns: the server refuses anything else (source, tagsBy, the access statement).
  const picked = Object.fromEntries(DRAFT_FIELD_ORDER.filter(key => key !== 'spaceConfirmed' && key !== 'tags' && event[key as keyof CampusEvent] !== undefined)
    .map(key => [key, event[key as keyof CampusEvent]])) as unknown as EventDraft
  return { ...picked, tags: event.tags ?? [], spaceConfirmed: false }
}

export { canChangeEvent as canEditEvent, ownsEvent, refreshOwnedEvents } from './ownEvents'
export { NOT_YOUR_EVENT_ERROR, EDITING_OFF_ERROR } from '../model/eventCatalog'

// The "Posted events" list next to the form. Errors become a message,
// never an exception, so the View can always show something honest.
export async function loadPostedEvents(catalog: EventCatalogPort): Promise<{ events: CampusEvent[]; error: string | null }> {
  try {
    return { events: await readCatalogWithDeadline(() => catalog.listUpcoming()), error: null }
  } catch (error) {
    return { events: [], error: error instanceof EventCatalogError || error instanceof CatalogReadTimeoutError ? error.message : 'Could not load posted events.' }
  }
}
