// VIEW: compose the shared catalog, posting form and device-local Schedule.
import { postFoodNotice, presentFoodNotices, presentLeaveNotes, type FoodNotice } from './controller/presentAdvice'
import { isEventTag, type EventTag } from './controller/tags'
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapView } from './view/MapView'
import { MAP_FITS_ROUTE } from './controller/presentMap'
import { toggleCategory, type EventCategory } from './controller/presentDiscover'
import { useOwnedEvents } from './view/useOwnedEvents'
import { loadLivePhotos } from './controller/eventPhotos'
import { canReport, reportedHere, sendReport } from './controller/reportPost'
import { CATALOG_RECOVERY_CONFIRMATION, NOT_YOUR_EVENT_ERROR, canEditEvent, ownsEvent, refreshOwnedEvents, connectBrowserEventCatalog, localCatalogDamaged, recoverLocalCatalog, type ConnectedCatalog } from './controller/postEvent'
import { ALL_EVENTS, discoverDayFromHash } from './controller/discoverDates'
import { DiscoverView, SideQuestHeader, useDiscoverScreen } from './view/DiscoverView'
import { ScheduleTrailView, useScheduleScreen } from './view/ScheduleTrailView'
import { EditEventForm, EmbeddedPostEventForm } from './view/PostEventForm'
import { ToastStack, type ToastItem } from './view/Toasts'
import { useEventCatalog } from './view/useEventCatalog'
import { readUnavailableSources } from './controller/sourceAvailability'
import { useCatalogLiveUpdates } from './view/useCatalogLiveUpdates'
import { useBrowseDetail } from './view/useBrowseDetail'
import { useSharedSchedule } from './view/useSharedSchedule'
import { useSomeday } from './view/useSomeday'
import { GooglePanel } from './view/GooglePanel'
import { GoogleReadPanel } from './view/GoogleReadPanel'
import { PlanCard } from './view/PlanCard'
import { boxOf, type Box } from './view/FlipCard'
import { GoogleDemoPanel, type DemoGoogle } from './view/GoogleDemoPanel'
import { createGoogleClient, type GoogleClient, type BusyBlock } from './controller/googleClient'
import type { BusyRange } from './controller/personalClient'
import { useBusyMarks } from './view/useBusyMarks'
import type { PersonalStorePort } from './controller/personalClient'
import { SomedayView } from './view/SomedayView'
import { GroupPlanningView } from './view/GroupPlanningView'
import { GroupEmailLoginView } from './view/GroupEmailLoginView'
import { createAuthenticatedGroupClient, type GroupAccessTokenProvider } from './controller/groupClient'
import { presentBrowseDetail, presentSchedule, withPreview, type FreeWindow } from './controller/presentScreens'
import { ClashCountContext } from './view/clashCount'
import type { GroupFit } from './view/Social'
// Types only: the design-review kit (sample groups, their providers, the Groups page) arrives through
// demo.tsx's dynamic import, so the shipped app never bundles it.
import type { DesignReviewKit } from './view/DesignReview'
import { QuietContext } from './view/quietContext'
import { AccountContext } from './view/accountContext'
import { trackInputModality } from './view/inputModality'
import { OnwardContext } from './view/onwardContext'
import { presentOnward } from './controller/presentOnward'
import { addBusy, editBusy, addBusyBlocks, dayTime, freeMinutesBetween, freeWindows, hasTold, paintMarks, presentMarks, reshapeBusy, undoChange, type FreeMarks, type When } from './controller/freeMarks'
import { BUSY_CLEARED_TEXT, storageNotice } from './controller/planFeedback'
import type { MarkerProps } from './view/DiscoverView'
import { FreeMarker } from './view/FreeMarker'
import { GoogleSetupButton, SetupOnce } from './view/SetupOnce'
import { putOffSetup, setupPutOff } from './controller/setupOnce'
import { addPostedId, readPostedIds } from './controller/myPosts'
// Last stylesheet in: the one type scale for every page in design mode.
import './view/type-scale.css'
import './view/taste.css'
import './view/filter-sidebar.css'
import './view/feel.css'
import './view/ticket-buttons.css'

const baseRoutes = { discover: '#discover', map: '#map', schedule: '#schedule', someday: '#someday', post: '#post' }
export type VerifiedGroupSession = {
  actorId: string
  getAccessToken: GroupAccessTokenProvider
}
export type GroupEmailAuthFlow = {
  enabled: boolean
  busy: boolean
  error: string | null
  message: string | null
  /** True when signing in also keeps My Schedule, Someday and busy time in the account. */
  accounts?: boolean
  requestCode: (email: string) => Promise<boolean>
  verifyCode: (email: string, code: string) => Promise<boolean>
  signOut: () => void
}
const mapFocusFromHash = () => {
  if (!window.location.hash.startsWith('#map/')) return null
  try { return decodeURIComponent(window.location.hash.slice(5)) || null } catch { return null }
}
/** "#walk/<place>": the map draws a walking route from you to that place. */
const walkFromHash = () => {
  if (!window.location.hash.startsWith('#walk/')) return null
  try { return decodeURIComponent(window.location.hash.slice(6)) || null } catch { return null }
}
/** "#day/<event id>": My Schedule opens on that event's day, showing where it falls. */
const dayFromHash = () => {
  if (!window.location.hash.startsWith('#day/')) return null
  try { return decodeURIComponent(window.location.hash.slice(5)) || null } catch { return null }
}
/** "#edit/<event id>": change an event this browser posted. */
const editIdFromHash = () => {
  if (!window.location.hash.startsWith('#edit/')) return null
  try { return decodeURIComponent(window.location.hash.slice(6)) || null } catch { return null }
}
const pageFromHash = () => {
  if (window.location.hash.startsWith('#edit/')) return 'edit'
  if (window.location.hash === '#map' || window.location.hash === MAP_FITS_ROUTE || window.location.hash.startsWith('#map/') || window.location.hash.startsWith('#walk/')) return 'map'
  if (window.location.hash === '#schedule' || window.location.hash.startsWith('#day/')) return 'schedule'
  if (window.location.hash === '#someday') return 'someday'
  if (window.location.hash === '#groups') return 'groups'
  if (window.location.hash === '#login') return 'login'
  return ['#post', '#create-heading'].includes(window.location.hash) ? 'post' : 'discover'
}

export default function App({ catalog, now, groupSession, emailAuth, realtimeEnabled = false, designReview = false, designKit, quiet = false, signedIn = false, personalStore = null, googleClient = null, initialFoodNotices = [], seedBusy, googleConnect, demoGoogle }: {
  catalog?: ConnectedCatalog
  /** Design review: "food left, come now" notices already shared by hosts. */
  initialFoodNotices?: FoodNotice[]
  /** The designed look (paper, tickets, the busy-time bar) on real data, without the review's sample groups. */
  quiet?: boolean
  /** A verified email-code session exists in this tab. */
  signedIn?: boolean
  /** Signed in with accounts on: where My Schedule, Someday and busy time are kept. Never built from storage. */
  googleClient?: GoogleClient | null
  personalStore?: PersonalStorePort | null
  /** Design review only: sample busy time, some of it from Google Calendar, for a signed-out page. Never saved. */
  seedBusy?: readonly BusyRange[]
  /** Starts the Google Calendar connection from the setup pop-up. The review build passes a stand-in today.
   *  The live app passes the real one once a SideQuest session survives Google's consent round trip (#94). */
  googleConnect?: () => void
  /** Review build only: a stand-in Google connection for the demo (GoogleDemoPanel). */
  demoGoogle?: DemoGoogle
  /** Design review build: shows the switch between Discover layouts. */
  designReview?: boolean
  /** Design review build only: the groups preview, loaded by demo.tsx with a dynamic import. */
  designKit?: DesignReviewKit
  now?: () => Date
  realtimeEnabled?: boolean
  /** Only a verified login provider can supply this. Never read a user ID or token from localStorage here. */
  groupSession?: VerifiedGroupSession
  emailAuth?: GroupEmailAuthFlow
} = {}) {
  // keyboard focus rings only after keyboard use (see inputModality.ts)
  useEffect(() => trackInputModality(), [])
  const [connection] = useState(() => catalog ?? connectBrowserEventCatalog({}))
  const [page, setPage] = useState(pageFromHash)
  const mapSeen = useRef(false)
  const look = designReview || quiet
  // Sign out shows only to someone signed in. The review build has Groups without an account, so it still offers Sign in.
  const account = Boolean(groupSession) || signedIn
  // Edit and Delete show on the events this SCU account posted. The database decides which those are.
  useOwnedEvents()
  useEffect(() => { void refreshOwnedEvents(connection.catalog, signedIn && Boolean(connection.postingRequiresSignIn)) }, [connection, signedIn])
  const routes = {
    ...baseRoutes,
    // ?nogroups in the review build shows the live site's bar while Groups is off (Nov 29).
    ...(groupSession || (designReview && !(typeof location !== 'undefined' && new URLSearchParams(location.search).has('nogroups'))) ? { groups: '#groups' } : {}),
    ...(account && emailAuth ? { onSignOut: emailAuth.signOut } : {}),
    ...(!account && emailAuth?.enabled ? { login: '#login' } : {}),
  }
  // What the account panel can offer on top of the routes.
  // Connect Google from Account or setup (Nov 30): signed in, it opens My Schedule's Bring in busy time on the
  // Google panel, which runs the connection. The demo passes its own googleConnect.
  const [googleAsk, setGoogleAsk] = useState(0)
  // Signed out, Google Calendar is a one-time read that needs no account.
  const guestGoogle = useMemo(() => !googleClient && !designReview ? createGoogleClient(async () => null) : null, [googleClient, designReview])
  // The week Google is asked about: the days the day bar shows (set below, once the marks are read).
  const googleWeek = useRef({ from: '', to: '' })
  // Dec 2 playtest: a guest's read leaves for Google's consent in this same tab and comes back to #google/read,
  // where the week is brought in at once (below). No second tab, no "Bring it in" to miss.
  const startGuestGoogle = useCallback(async () => {
    if (!guestGoogle) return
    window.location.assign(await guestGoogle.guestReadUrl(googleWeek.current.from, googleWeek.current.to))
  }, [guestGoogle])
  // Signed out, the welcome sheet and Account go straight to Google; if Google can't be reached, the panel
  // in My Schedule opens instead and says so. Signed in, they open that panel, which runs the connection.
  const connectGoogle = useMemo(() => googleConnect ?? (guestGoogle
    ? () => { void startGuestGoogle().catch(() => { window.location.hash = '#schedule'; setGoogleAsk(n => n + 1) }) }
    : googleClient || demoGoogle
      ? () => { window.location.hash = '#schedule'; setGoogleAsk(n => n + 1) }
      : undefined), [googleConnect, googleClient, demoGoogle, guestGoogle, startGuestGoogle])
  // Signed in, the Account row asks the server whether Google is connected, so it never offers to connect again.
  const googleConnected = useMemo(() => googleClient
    ? () => googleClient.status(true).then(s => Boolean(s.calendar.connected))
    : undefined, [googleClient])
  const accountOffers = useMemo(() => ({ googleConnect: connectGoogle, googleConnected }), [connectGoogle, googleConnected])
  // The review build's stand-in Google panel is reached from Account and My Schedule only; first-run setup keeps
  // its approved look and offers Google only when the build passes googleConnect (?gsetup).
  const setupGoogle = demoGoogle && !googleConnect ? undefined : connectGoogle
  // The ask is used once: leaving My Schedule forgets it, so coming back later does not reopen the panel.
  useEffect(() => { if (page !== 'schedule') setGoogleAsk(0) }, [page])
  const groupClient = useMemo(() => groupSession
    ? createAuthenticatedGroupClient(groupSession.getAccessToken) : null,
    [groupSession])
  const [freeWindow, setFreeWindow] = useState<FreeWindow>({ date: '', start: '', end: '' })
  const [categories, setCategories] = useState<EventCategory[]>([])
  const busyMarks = useBusyMarks(personalStore, seedBusy)
  const marks: FreeMarks = busyMarks.marks
  const setMarks = busyMarks.setMarks
  const [markDate, setMarkDate] = useState(() => discoverDayFromHash(window.location.hash) ?? '')
  const [markWhen, setMarkWhen] = useState<When>('week')
  // "Show all events" stops filtering by free time and changes no marks. Marking again filters again.
  const [showAll, setShowAll] = useState(false)
  // Whose week the setup asks about: an account's, or this device's when signed out (Dec 5).
  const setupWho = personalStore?.owner ?? 'device'
  const [, setSetupAnswered] = useState(0)
  const setupDone = setupPutOff(setupWho)
  const answerSetup = () => { putOffSetup(setupWho); setSetupAnswered(n => n + 1) }
  // One toast for a change the page made itself (busy time cleared), with Undo.
  const [notice, setNotice] = useState<{ key: string; text: string; undo?: () => void; bird?: boolean } | null>(null)
  // Cmd+Z (Ctrl+Z) does what the showing toast's Undo does: busy time or a plan. Typing keeps its own undo.
  const noticeScope = useRef({ store: personalStore })
  if (noticeScope.current.store !== personalStore) {
    noticeScope.current = { store: personalStore }
    setNotice(null)
  }
  const undoRef = useRef<{ run: () => void; notice: boolean } | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      const last = undoRef.current
      if (!last) return
      e.preventDefault(); undoRef.current = null; last.run()
      if (last.notice) setNotice(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // Back from Google in this same tab (Dec 2): the week comes in at once, in Google blue, with Undo.
  // The hash is read once and replaced first, so a second effect run (StrictMode) finds nothing to do.
  const bringInRef = useRef<(blocks: BusyBlock[]) => void>(() => undefined)
  useEffect(() => {
    const hash = window.location.hash
    if (!guestGoogle || !hash.startsWith('#google/read')) return
    window.location.replace('#schedule')
    const retry = 'Google didn’t finish. Try Connect Google Calendar again.'
    if (hash !== '#google/read') {
      setNotice({ key: `google-${Date.now()}`, text: hash === '#google/read-declined' ? 'Nothing was shared with SideQuest.' : retry })
      return
    }
    void guestGoogle.guestPickup()
      .then(blocks => blocks.length ? bringInRef.current(blocks) : setNotice({ key: `google-${Date.now()}`, text: 'Google shows no busy time this week.' }))
      .catch(() => setNotice({ key: `google-${Date.now()}`, text: retry }))
  }, [guestGoogle])
  const events = useEventCatalog(connection.catalog)
  const [sourceAvailability, setSourceAvailability] = useState<{ names: string[]; revision: number }>({ names: [], revision: 0 })
  useEffect(() => {
    if (!connection.shared || !realtimeEnabled || designReview || events.loading) return
    let active = true
    let request = 0
    const check = async () => {
      const current = ++request
      const names = await readUnavailableSources()
      if (!active || current !== request || names === null) return
      setSourceAvailability(previous => JSON.stringify(previous.names) === JSON.stringify(names)
        ? previous : { names, revision: previous.revision + 1 })
    }
    void check()
    const timer = window.setInterval(() => { void check() }, 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [connection.shared, realtimeEnabled, designReview, events.loading, events.revision])
  // SCU listings carry their host's picture; re-read which ones after every catalog read.
  useEffect(() => { if (connection.shared) void loadLivePhotos() }, [connection.shared, events.revision])
  const plans = useSharedSchedule(connection.catalog, personalStore)
  const someday = useSomeday(personalStore)
  const details = useBrowseDetail(connection.catalog)
  // Notifications trigger authoritative reads; never trust pushed event data.
  useCatalogLiveUpdates(connection.shared && realtimeEnabled, async () => {
    details.refreshInBackground()
    await Promise.all([
      events.refreshInBackground(),
      page === 'schedule' && !plans.loading ? plans.refreshInBackground() : undefined,
    ])
  })
  useEffect(() => {
    if (page === 'schedule') void plans.refresh()
  }, [page, plans.refresh])
  const timeEnabled = look || Boolean(googleClient)
  const markInput = { events: events.events, plannedIds: plans.schedule.ids, now: now?.() ?? new Date(), marks, importedBusyWindows: busyMarks.importedBusyWindows, calendar: busyMarks.calendar, open: busyMarks.open, mode: busyMarks.mode, when: markWhen }
  // The bar draws busy time in Busy mode and free time in Free mode; each keeps its own marks.
  const freeMode = busyMarks.mode === 'free'
  const drawn = freeMode ? busyMarks.open : marks
  const setDrawn = (next: FreeMarks) => { setShowAll(false); if (freeMode) busyMarks.setOpen(next); else setMarks(next) }
  const markSnapshot = useRef({ marks, open: busyMarks.open })
  markSnapshot.current = { marks, open: busyMarks.open }
  const scope = noticeScope.current
  const undoBusy = (before: FreeMarks, after: FreeMarks, free = false) => () => {
    if (noticeScope.current !== scope) return
    if (free) busyMarks.setOpen(undoChange(markSnapshot.current.open, before, after))
    else setMarks(undoChange(markSnapshot.current.marks, before, after))
    setNotice(null)
  }
  const drawInput = { ...markInput, marks: drawn }
  const markModel = presentMarks({ ...markInput, date: markDate })
  googleWeek.current = { from: markModel.days[0]?.date ?? '', to: markModel.days[markModel.days.length - 1]?.date ?? '' }
  // Design review: open invites and finding a time for a group. Your free stretches (free/busy only) feed both.
  const [groupFit, setGroupFit] = useState<GroupFit | null>(null)
  const nowFn = useCallback(() => now?.() ?? new Date(), [now])
  const myFree = designReview ? freeWindows({ ...markInput, when: 'week' }) : []
  // Busy time brought in from a file, a sentence or Google, with Undo.
  const bringIn = (blocks: BusyBlock[], text: string) => {
    const before = marks
    const after = addBusyBlocks(markInput, blocks)
    setShowAll(false); setMarks(after)
    setNotice({ key: `busy-in-${Date.now()}`, text, undo: undoBusy(before, after) })
    return blocks.length
  }
  bringInRef.current = blocks => {
    bringIn(blocks, `Brought in ${blocks.length} busy ${blocks.length === 1 ? 'time' : 'times'} from Google Calendar, in blue.`)
    busyMarks.noteVisitCalendar(blocks)
  }
  const marker: MarkerProps = {
    model: markModel,
    googleImport: !googleClient ? (designReview && demoGoogle ? <GoogleDemoPanel google={demoGoogle} /> : guestGoogle
      ? <GoogleReadPanel client={guestGoogle} onStart={startGuestGoogle} />
      : null) : <GooglePanel client={googleClient} importOnly hasImportedBusy={busyMarks.importedBusyWindows.length > 0}
      week={{ from: markModel.days[0].date, to: markModel.days[markModel.days.length - 1].date }}
      onImported={async () => { await busyMarks.refreshCalendar(); setShowAll(false) }}
      onDisconnected={busyMarks.clearCalendar} />,
    googleAsk,
    onDate: setMarkDate,
    onWhen: key => { if (key !== 'week') setMarkDate(''); setShowAll(false); setMarkWhen(key) },
    onAddBusy: (start, end) => { const next = addBusy({ ...drawInput, date: markModel.date }, start, end); if (next) setDrawn(next); return next !== null },
    onReshape: (from, first, last) => setDrawn(reshapeBusy({ ...drawInput, date: markModel.date }, from, first, last)),
    // From the list or the × on the week (Dec 1 playtest), with Undo, since a stray click should cost one tap.
    onUnbusy: r => {
      const before = drawn
      const after = paintMarks({ ...drawInput, date: markModel.date }, r.first, r.last, false)
      setDrawn(after)
      setNotice({ key: `busy-removed-${Date.now()}`, text: 'Busy time removed.', undo: undoBusy(before, after, freeMode) })
    },
    // Filter only: every busy and free mark stays.
    onClear: hasTold(markInput) && !showAll ? () => { setShowAll(true); setMarkWhen('week') } : null,
    fitFilter: hasTold(markInput) ? { on: !showAll, toggle: () => { setShowAll(v => !v); setMarkWhen('week') } } : null,
    // Wipes busy time, so the toast that follows offers Undo.
    onClearBusy: Object.keys(marks).length ? () => {
      const before = marks
      setMarks({})
      setNotice({ key: `busy-cleared-${Date.now()}`, text: BUSY_CLEARED_TEXT, undo: undoBusy(before, {}) })
    } : null,
    // Only busy time is marked. The Busy/Free switch is no longer offered (onMode left out).
    onEditBusy: (r, start, end) => { const next = editBusy({ ...drawInput, date: markModel.date }, r, start, end); if (next) setDrawn(next); return next !== null },
    // Busy time from a sentence, the mic or a calendar file: laid down in one change, with Undo.
    onUnplan: id => { void plans.remove(id) },
    onBringIn: blocks => bringIn(blocks, `Added ${blocks.length} busy ${blocks.length === 1 ? 'time' : 'times'}.`),
    social: designReview,
  }
  const [filter, setFilter] = useState(() => ({ ...ALL_EVENTS, date: discoverDayFromHash(window.location.hash) ?? '' }))
  const browseCatalog = look && connection.shared
  const [eventTags, setEventTags] = useState<EventTag[]>([])
  // Food notices: in the design review they live in this tab. Shared, they would travel as a public
  // catalog notice over the same WebSocket as catalog.changed, and expire on the server after 30 minutes.
  const [foodNotices, setFoodNotices] = useState<FoodNotice[]>(initialFoodNotices)
  const [foodRefused, setFoodRefused] = useState<string | null>(null)
  // Discover narrows to the free gaps once the student has said something about their time.
  const told = hasTold(markInput) && !showAll
  const discover = useDiscoverScreen({
    events: events.events, loading: events.loading, error: events.error,
    plannedIds: plans.schedule.ids, freeWindow, categories, tags: eventTags, filter: browseCatalog ? filter : undefined,
    // While Discover shows what fits a whole group, the group's common free time replaces your own.
    ...(designReview && groupFit ? { freeWindows: groupFit.windows } : timeEnabled && told ? { freeWindows: freeWindows(markInput) } : {}),
    planningBlocked: plans.schedule.blocked || plans.loading,
    ...(now ? { now: now() } : {}),
  })
  // Revalidate details when a student selects a ticket. The presenter
  // converts confirmed catalog records into the same view model as the trail.
  const selectedDetail = details.state?.status === 'ready'
    ? { id: details.state.id, status: 'ready' as const,
        stub: presentBrowseDetail(details.state.event, plans.schedule.ids, now?.()) }
    : details.state
  const [mapFocus, setMapFocus] = useState(mapFocusFromHash)
  const [mapWalk, setMapWalk] = useState(walkFromHash)
  const [dayFocus, setDayFocus] = useState(dayFromHash)
  // "My day" on an event card: an event not in My Schedule yet is shown on its day as a preview.
  // the lines under an opened event's My day and Walk there (controller/presentOnward)
  const onwardFor = useCallback((id: string) => presentOnward(id, events.events, plans.schedule.ids), [events.events, plans.schedule.ids])
  const previewEvent = dayFocus && !plans.schedule.ids.includes(dayFocus) ? events.events.find(e => e.id === dayFocus) ?? null : null
  // My Schedule reads the same busy and free time as Discover, once the student has marked any.
  const ownTime = timeEnabled && hasTold({ ...markInput, when: 'week' })
    ? (date: string) => ({ ...dayTime(markInput, date), freeBetween: (from: number, to: number) => freeMinutesBetween(markInput, date, from, to) })
    : null
  const schedule = useScheduleScreen(withPreview({
    ...plans.schedule, loading: plans.loading, unresolvedIds: plans.unresolvedIds, ownTime, importedBusyWindows: busyMarks.importedBusyWindows,
  }, previewEvent), now?.())
  // "My day" opens My Schedule on one plan: the week opens that plan's day, so the timeline under it shows it.
  const focusDay = dayFocus ? schedule.days.find(d => d.events.some(e => e.id === dayFocus))?.date ?? null : null
  useEffect(() => { if (focusDay) setMarkDate(focusDay) }, [focusDay])
  // The My Schedule tab's badge: clashes among real plans on upcoming days. A "My day" preview is not a plan, so it never counts.
  const clashCount = previewEvent ? presentSchedule({ ...plans.schedule }, now?.()).clashCount : schedule.clashCount
  const [postedIds, setPostedIds] = useState(() => readPostedIds())
  const nowDate = now?.() ?? new Date()
  const fittingIds = discover.days.flatMap(day => day.events.filter(stub => stub.fit === 'fits').map(stub => stub.id))
  const leaveNotes = look ? presentLeaveNotes({ events: events.events, fittingIds, plannedIds: plans.schedule.ids }) : undefined
  const foodModels = presentFoodNotices({ notices: foodNotices, events: events.events, now: nowDate })
  const foodControlFor = (id: string) => {
    if (!designReview || !postedIds.includes(id)) return null
    const event = events.events.find(e => e.id === id)
    if (!event) return null
    const result = postFoodNotice({ notices: foodNotices, event, postedByHost: true, now: nowDate })
    if (result.ok) return 'available' as const
    if (result.reason === 'too-soon') return foodRefused === id ? 'too-soon' as const : 'shared' as const
    return null
  }
  // Report this event (Dec 3): signed in, someone else's post, and the server takes reports.
  const reportable = (id: string) => {
    const event = events.events.find(e => e.id === id)
    return Boolean(event) && canReport({ reporting: Boolean(connection.reporting), signedIn: Boolean(account), owns: ownsEvent(id), catalog: connection.catalog }, event!)
  }
  const shareFood = (id: string) => {
    const event = events.events.find(e => e.id === id)
    if (!event) return
    const result = postFoodNotice({ notices: foodNotices, event, postedByHost: postedIds.includes(id), now: nowDate })
    if (result.ok) { setFoodNotices(result.notices); setFoodRefused(null) } else setFoodRefused(id)
  }
  useEffect(() => {
    const navigate = () => {
      // The tab lights up at once (feel.css reads data-going), and the page behind it is drawn as a transition, so the
      // thumb gets an answer before a heavy page has finished drawing.
      const to = pageFromHash()
      document.documentElement.dataset.going = to
      const go = () => startTransition(() => {
        setPage(to); setMapFocus(mapFocusFromHash()); setMapWalk(walkFromHash()); setDayFocus(dayFromHash())
        const day = discoverDayFromHash(window.location.hash)
        if (day) {
          setMarkDate(day)
          setMarkWhen('week')
          setFilter({ ...ALL_EVENTS, date: day })
        }
      })
      // Dec 12: let the browser paint the lit tab first. Started straight away, React's work ran before the next frame,
      // so a tap showed nothing at all until the new page was ready (about 0.2 s on My Schedule).
      // Only for a tap on a tab: links and code that change the address still switch at once.
      if (tabTapped && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0))
      else go()
      tabTapped = false
    }
    let tabTapped = false
    const onTap = (e: MouseEvent) => { tabTapped = !!(e.target as Element | null)?.closest?.('.sq-tab') }
    document.addEventListener('click', onTap, true)
    window.addEventListener('hashchange', navigate)
    return () => { window.removeEventListener('hashchange', navigate); document.removeEventListener('click', onTap, true) }
  }, [])
  useEffect(() => { delete document.documentElement.dataset.going }, [page])
  // A new page starts at its top, with focus on its heading, so keyboard and
  // zoomed-in users are not left mid-page where the last page was scrolled.
  const firstPage = useRef(true)
  useEffect(() => {
    if (firstPage.current) { firstPage.current = false; return }
    if (page !== 'discover') setMapPick(null)
    // An event picked on the map opens as its own ticket, which takes focus itself.
    if (page === 'discover' && mapPick) return
    try { window.scrollTo(0, 0) } catch { /* not available (tests) */ }
    const heading = document.querySelector<HTMLElement>('main h1, h1')
    if (!heading) return
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
    heading.focus({ preventScroll: true })
  }, [page])
  const [mapPick, setMapPick] = useState<string | null>(null)
  // Dec 5: a plan tapped in My Schedule opens as Discover's flippable card, over the schedule.
  const [planCard, setPlanCard] = useState<{ id: string; from: Box | null } | null>(null)
  const openPlanCard = useCallback((id: string, from: Element | null) => {
    setPlanCard({ id, from: from ? boxOf(from) : null })
    details.open(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details.open])
  useEffect(() => { if (page !== 'schedule') setPlanCard(null) }, [page])
  const clearDiscoveryFilters = () => {
    setFilter(ALL_EVENTS)
    setShowAll(true)
    setCategories([])
    setEventTags([])
  }
  const openFromMap = useCallback((id: string) => {
    setMapPick(id)
    // The ticket opens in the full list, the See all step.
    window.location.hash = '#discover/events'
    details.open(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details.open])
  const sourceNote = connection.shared && personalStore
    ? 'Public campus events. Busy time and plans of student posts are saved to your account. Campus listing plans stay on this device. Times are in California time.'
    : connection.shared
    ? 'Public campus events. Personal plans stay on this device. Times are in California time.'
    : 'Saved on this device · Pacific Time'

  // Action feedback is temporary: it appears as a toast and leaves on its own.
  // My Schedule already shows its own lasting states (unreadable plans, details
  // that failed to load, the plan limit), so those are not repeated there.
  const toasts: ToastItem[] = []
  if (page === 'discover' && !events.loading && sourceAvailability.names.length) toasts.push({
    key: `source-availability-${sourceAvailability.revision}`, tone: 'warning',
    text: `Some campus calendars are temporarily unavailable. Discover may be incomplete (${sourceAvailability.names.join(', ')}).`,
  })
  const feedbackRevision = plans.revision
  // The design review runs on a local sample catalog on purpose, so it skips this notice.
  if (!connection.shared && !designReview) toasts.push({ key: 'connection', tone: 'info', testId: 'catalog-not-shared',
    text: 'Not connected to the shared catalog. Posts are saved in this browser only.' })
  // An overlap warning already says the plan was added, so it replaces the success message.
  const showWarning = page !== 'schedule' && Boolean(plans.warning)
  // After planning from Discover, offer a quiet way to My Schedule. It is a link in the toast, never a redirect.
  const added = page !== 'schedule' && Boolean(plans.message && /^Added|plans added/.test(plans.message))
  const toSchedule = { label: 'See My Schedule', href: routes.schedule }
  // A toast that reports a plan change offers Undo, which makes the opposite change.
  const change = plans.change && plans.change.revision === feedbackRevision ? plans.change : null
  const undo = change ? () => { void (change.kind === 'added' ? plans.removeMany(change.ids) : plans.addMany(change.ids)) } : undefined
  if (plans.message && !showWarning) toasts.push({ key: `message-${feedbackRevision}`, tone: 'success', text: look ? plans.message.replace(/^(Removed from My Schedule)\. The original event has not been deleted\.$/, '$1') : plans.message, action: added ? toSchedule : undefined, undo })
  if (showWarning && plans.warning) toasts.push({ key: `warning-${feedbackRevision}`, tone: 'warning', text: plans.warning, action: { label: 'Check My Schedule', href: routes.schedule }, undo })
  if (notice) toasts.push({ key: notice.key, tone: 'success', text: notice.text, undo: notice.undo, bird: notice.bird })
  undoRef.current = notice?.undo ? { run: notice.undo, notice: true } : plans.message && undo ? { run: undo, notice: false } : null
  if (plans.error && !(page === 'schedule' && plans.schedule.blocked)) toasts.push({ key: `error-${feedbackRevision}`, tone: 'error', text: plans.error,
    action: plans.schedule.blocked ? { label: 'Recover valid plans', onClick: plans.recover } : undefined })
  else if (page !== 'schedule' && plans.lookupError) toasts.push({ key: `lookup-${feedbackRevision}`, tone: 'error', text: plans.lookupError,
    action: { label: 'Try again', onClick: () => { void plans.refresh() } } })
  // A browser that blocks storage keeps plans for this visit only, and says so once.
  const [noStorage] = useState(() => storageNotice(Boolean(personalStore)))
  if (noStorage && !personalStore) toasts.push({ key: 'storage', tone: 'info', testId: 'storage-blocked', text: noStorage, sticky: true })
  // Damaged events saved in this browser: Discover offers the same recovery My Schedule offers for plans.
  if (!connection.shared && events.error && localCatalogDamaged()) toasts.push({ key: `catalog-damaged-${events.revision}`, tone: 'error',
    text: 'Saved events could not be read. They have not been overwritten.',
    action: { label: 'Recover valid events', onClick: () => { if (window.confirm(CATALOG_RECOVERY_CONFIRMATION) && recoverLocalCatalog()) void events.refresh() } } })
  if (busyMarks.error) toasts.push({ key: `busy-${busyMarks.error}`, tone: 'error', text: busyMarks.error })
  if (page !== 'schedule' && plans.schedule.capacityMessage) toasts.push({ key: `capacity-${feedbackRevision}`, tone: 'info', text: plans.schedule.capacityMessage })

  // Dec 12: once opened, the map stays loaded while you are on other tabs (hidden, see MapView's `active`), so coming
  // back is instant instead of reloading the campus. It sits after the page in the DOM, so the visible page comes first.
  const mapView = (
        <MapView active={page === 'map'} routes={routes} plannedCount={plans.schedule.ids.length} events={events.events}
          plannedIds={plans.schedule.ids} postedIds={postedIds} focus={mapFocus} walk={mapWalk} now={now?.() ?? new Date()} designReview={designReview}
          // The map's "Fits my free time" filter reads the same free stretches Discover filters by.
          free={look && hasTold(markInput) ? freeWindows(markInput) : null} fitAsked={window.location.hash === MAP_FITS_ROUTE}
          onOpenEvent={id => {
            // The map can show events Discover is not listing just now (outside your free time, or another
            // category). Discover then lists everything, so the event that was tapped always opens.
            if (!discover.days.some(day => day.events.some(stub => stub.id === id))) clearDiscoveryFilters()
            openFromMap(id)
          }} />
  )
  const mapKept = mapSeen.current || page === 'map'
  if (page === 'map') mapSeen.current = true
  const content = page === 'map' ? null : page === 'schedule' ? (
        <ScheduleTrailView screen={schedule} routes={routes} onOpenCard={openPlanCard} week={timeEnabled ? <FreeMarker {...marker} onClear={null} fitText={null} onOpenPlan={openPlanCard} /> : null} day={timeEnabled ? marker.model.week.find(d => d.selected)?.date ?? null : null} weekDates={timeEnabled ? marker.model.week.map(d => d.date) : undefined} accountStorage={Boolean(personalStore)} now={now?.() ?? new Date()} focusId={dayFocus}
          onPlan={id => { void plans.add(id) }}
          onRemove={id => { void plans.remove(id) }} onRemoveMany={ids => { void plans.removeMany(ids) }} onRecover={plans.recover}
          onRetry={() => { void plans.refresh() }} />
      ) : page === 'someday' ? (
        <SomedayView
          ideas={someday.items} accountStorage={Boolean(personalStore)} blocked={someday.blocked} error={someday.error}
          events={events.events} plannedIds={plans.schedule.ids} routes={routes}
          onAdd={someday.add}
          onAddLinked={(title, note, eventId) => someday.addLinked(title, note, eventId && events.events.some(e => e.id === eventId) ? eventId : null)}
          onLink={(id, eventId) => {
            if (eventId === null || events.events.some(event => event.id === eventId)) {
              someday.link(id, eventId)
            }
          }}
          onStatus={someday.setStatus} onRecover={someday.recover}
          onPlan={id => { void plans.add(id) }}
        />
      ) : (page === 'login' || (page === 'post' && connection.postingRequiresSignIn)) && emailAuth?.enabled && !account ? (
        // Signing in lands on Discover, where the first-visit sheet asks about busy time and Google.
        <GroupEmailLoginView routes={routes} busy={emailAuth.busy} accounts={emailAuth.accounts === true}
          error={emailAuth.error} message={emailAuth.message}
          requestCode={emailAuth.requestCode} verifyCode={emailAuth.verifyCode}
          posting={page === 'post'}
          onSuccess={() => { window.location.hash = page === 'post' ? '#post' : emailAuth.accounts ? '#discover' : '#groups' }} />
      ) : page === 'groups' && designReview && !groupSession ? (
        designKit ? <designKit.GroupsPage events={events.events} routes={routes} plannedCount={plans.schedule.ids.length} plannedIds={plans.schedule.ids} /> : null
      ) : page === 'groups' && groupSession && groupClient ? (
        <GroupPlanningView key={groupSession.actorId} actorId={groupSession.actorId} client={groupClient}
          events={events.events} routes={routes} />
      ) : page === 'edit' ? (
        <div className="sq-discover-page sq-post-page">
          <SideQuestHeader routes={routes} plannedCount={plans.schedule.ids.length} />
          <main className="sq-main" id="content">
            <section className="sq-post-panel" aria-labelledby="post-heading">
              <h1 id="post-heading">Edit your event</h1>
              {(() => {
                const id = editIdFromHash()
                const editing = id ? events.events.find(event => event.id === id) : undefined
                if (events.loading && !editing) return <div className="sq-edit-msg" role="status"><p>Loading your event…</p></div>
                if (!id || !editing) return <div className="sq-edit-msg"><p>This event isn't in the list anymore. It may have already ended.</p></div>
                if (!canEditEvent(id)) return <div className="sq-edit-msg"><p>{NOT_YOUR_EVENT_ERROR}</p></div>
                return <>
                  <EditEventForm key={id} connection={connection} now={now} event={editing}
                    onDeleted={gone => {
                      void Promise.resolve(events.refresh()).then(() => {
                        setNotice({ key: `deleted-${gone.id}-${Date.now()}`, text: `Deleted “${gone.title}”.` })
                        window.location.hash = '#discover'
                      })
                    }}
                    onSaved={saved => {
                      void Promise.resolve(events.refresh()).then(() => {
                        setNotice({ key: `edited-${saved.id}-${Date.now()}`, text: 'Changes saved.' })
                        if (browseCatalog) clearDiscoveryFilters()
                        openFromMap(saved.id)
                      })
                    }} />
                </>
              })()}
              <a className="sq-text-link sq-post-back" href="#discover">Cancel</a>
            </section>
          </main>
        </div>
      ) : page === 'post' ? (
        <div className="sq-discover-page sq-post-page">
          <SideQuestHeader routes={routes} active="post" plannedCount={plans.schedule.ids.length} />
          <main className="sq-main" id="content">
            <section className="sq-post-panel" aria-labelledby="post-heading">
              <h1 id="post-heading">Post an event</h1>
              <p>Share a campus activity. Dates and times use California time.{!connection.shared && ' Posts are saved in this browser only.'}</p>
              {connection.postingRequiresSignIn && !account ? <p role="status">Sign-in is unavailable right now. Posting requires a verified SCU account.</p> : <EmbeddedPostEventForm connection={connection} now={now}
                onPosted={posted => {
                  setPostedIds(addPostedId(posted.id))
                  const shown = events.refresh()
                  // The designed look shows the new event right away, opened in full, the way students see it.
                  if (look) void Promise.resolve(shown).then(() => {
                    setNotice({ key: `posted-${posted.id}`, text: 'Your event is posted.', bird: true })
                    if (browseCatalog) clearDiscoveryFilters()
                    openFromMap(posted.id)
                  })
                }} openOnPost={look} />}
              <a className="sq-text-link sq-post-back" href="#discover">Back to Discover</a>
            </section>
          </main>
        </div>
      ) : (
          <DiscoverView screen={discover} finder={browseCatalog ? { filter, setFilter } : undefined} routes={routes} sourceNote={sourceNote} aiSearchEnabled={connection.shared}
            detail={selectedDetail} onSelectEvent={details.open} onRetryDetail={details.retry}
            onRetry={() => { void events.refresh() }}
            onPlan={id => { void plans.add(id) }} onRemove={id => { void plans.remove(id) }} onFreeWindowChange={setFreeWindow}
            onCategoryChange={id => setCategories(c => toggleCategory(c, id))} marker={timeEnabled ? marker : undefined} openId={mapPick} key={mapPick ?? 'list'} layoutSwitcher={false}
            onTagsChange={tags => setEventTags(tags.filter(isEventTag))} foodNotices={foodModels}
            leaveNotes={leaveNotes}
            foodControlFor={foodControlFor} onShareFood={shareFood}
            canReportEvent={reportable} reportedEvent={reportedHere} onReport={(id, reason) => sendReport(connection.catalog, id, reason)} />
      )
  return (
    <AccountContext.Provider value={accountOffers}>
    <QuietContext.Provider value={look}>
      <ClashCountContext.Provider value={clashCount}>
      <OnwardContext.Provider value={onwardFor}>
      {/* Setup: whenever the week has no busy time and no Google Calendar, signed in or not. An answer puts it off
          for this tab and this person (controller/setupOnce.ts). Not over a ticket that was just opened for you. */}
      {look && !setupDone && page === 'discover' && !mapPick && !events.loading && busyMarks.ready && !hasTold({ ...markInput, when: 'week' }) && !Object.keys(busyMarks.calendar ?? {}).length && (
        <SetupOnce onSkip={answerSetup}
          google={setupGoogle ? <GoogleSetupButton onConnect={() => { answerSetup(); setupGoogle() }} /> : null}
          onAddBusy={() => { answerSetup(); window.location.hash = '#schedule' }} />
      )}
      {designReview && designKit
        ? <designKit.Providers events={events.events} plannedIds={plans.schedule.ids} now={nowFn} myFree={myFree} groupFit={groupFit} onGroupFit={setGroupFit}>{content}{mapKept && mapView}</designKit.Providers>
        : <>{content}{mapKept && mapView}</>}
      {page === 'schedule' && planCard && (() => {
        const event = events.events.find(e => e.id === planCard.id)
        const ready = selectedDetail?.status === 'ready' && selectedDetail.id === planCard.id ? selectedDetail.stub : null
        const stub = ready ?? (event ? presentBrowseDetail(event, plans.schedule.ids, now?.()) : null)
        if (!stub) return null
        const own = schedule.days.flatMap(d => d.events).find(e => e.id === planCard.id) ?? null
        // Inside the page class Discover's tickets are styled under, so the card wears the same type.
        return <div className="sq-discover-page sq-plan-card-host" style={{ display: 'contents' }}><PlanCard notes={own ? { overlap: own.overlap?.text ?? null, visit: own.visit ?? null } : null} stub={stub} detail={selectedDetail?.id === planCard.id ? selectedDetail : null} from={planCard.from}
          onClosed={() => setPlanCard(null)} onRetry={details.retry} planningBlocked={discover.planningBlocked}
          onPlan={id => { void plans.add(id) }} onRemove={id => { void plans.remove(id) }} /></div>
      })()}
      <ToastStack toasts={toasts} />
      </OnwardContext.Provider>
      </ClashCountContext.Provider>
    </QuietContext.Provider>
    </AccountContext.Provider>
  )
}
