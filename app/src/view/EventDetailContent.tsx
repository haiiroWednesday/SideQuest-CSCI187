// VIEW: display a selected event and its verified catalog state.
import { EventPicture } from './EventPicture'
import { FitWhy, GoNoteRow } from './FitWhy'
import { setGoNote } from '../controller/leaveNotes'
import type { StubModel } from '../controller/presentScreens'
import { titleSizeClass } from './titleSize'
import { OFFICIAL_SCU_CAMPUS_MAP, googleMapsVenueSearchUrl } from '../controller/campusMapLinks'
import { canEditEvent, ownsEvent } from '../controller/postEvent'
import { useOwnedEvents } from './useOwnedEvents'
import { DeviceWalkingDirections } from './DeviceWalkingDirections'
import { useQuiet } from './quietContext'
import { DateStamp } from './DateStamp'
import type React from 'react'
import { Bookmark, NowMark } from './Marks'
import { shownHost } from './shownHost'
import { ShareGoing, GoingFact } from './FriendsGoing'
import { useOnward } from './onwardContext'
import './attend.css'

export type SelectedDetailState =
  | { id: string; status: 'loading' }
  | { id: string; status: 'missing' }
  | { id: string; status: 'error'; message: string }
  | { id: string; status: 'ready'; stub: StubModel }

type DetailProps = {
  selected: StubModel | null
  verified: SelectedDetailState | null
  onRetryDetail?: () => void
  onPlan?: (eventId: string) => void
  /** Take a planned event out of My Schedule from its open card. */
  onRemove?: (eventId: string) => void
  planningBlocked: boolean
  onClose: () => void
  /** More for this card from Discover, drawn inside it (the host's food control, where the event came from). */
  extras?: React.ReactNode
  /** Flip layouts need the complete listed face before the catalog check finishes. */
  previewWhileChecking?: boolean
}

/** Shared by Discover and My Schedule, in both card styles. Only the presenter validates URLs. */
function EventProvenance({ event }: { event: StubModel }) {
  if (!event.sourceText && !event.sourceUrl) return null
  return (
    <p className="sq-source-line">
      {event.sourceText}
      {event.sourceUrl && <>
        {event.sourceText && ' · '}
        <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer">
          {event.sourceName ?? 'Official event listing'}
        </a>
      </>}
    </p>
  )
}

function EventDetails({ event, onPlan, onRemove, planningBlocked, checking }: {
  event: StubModel
  onPlan?: (eventId: string) => void
  onRemove?: (eventId: string) => void
  planningBlocked: boolean
  checking: boolean
}) {
  const quiet = useQuiet()
  if (quiet) return <QuietDetails event={event} onPlan={onPlan} onRemove={onRemove} planningBlocked={planningBlocked} checking={checking} />
  return (
    <>
      <div className="sq-sticker-top">
        <div className="sq-sticker-time">
          {event.live && <span className={`sq-nx sq-live-${event.live.kind}`}>{event.live.text}</span>}
          <b>{event.start.time}</b><i>{event.start.ampm}</i>
          <span className="sq-sticker-until">
            {event.endAssumed ? 'end not given' : <>until {event.endText}</>}<em>{event.durationText}</em>
          </span>
        </div>
        <div className="sq-sticker-day" aria-hidden="true">
          <small>{event.dow}</small>
          <b>{event.dayNumber}</b>
          <small>{event.month}</small>
        </div>
      </div>
      <div className="sq-sticker-body" inert={checking || undefined}>
        <h2 id="sq-detail-title" className={titleSizeClass(event.title)}>{event.title}</h2>
        <dl className="sq-facts">
          <dt>Host</dt>
          <dd className={event.host ? undefined : 'sq-unset'}>{event.host ?? 'Host not provided'}</dd>
          <dt>Where</dt><dd>{event.location}</dd>
          <dt>Date</dt><dd>{event.dateText}</dd>
        </dl>
        {event.dropIn && <p className="sq-dropin-line">{event.dropIn.line}</p>}
        <p className="sq-sticker-desc">{event.description ?? 'No description was provided.'}</p>
        <EventProvenance event={event} />
        <div className="sq-venue-map-links">
          {event.location.trim() && <a className="sq-map-link" href={`#map/${encodeURIComponent(event.location.trim())}`}>Find it on the SideQuest map</a>}
          <a href={OFFICIAL_SCU_CAMPUS_MAP} target="_blank" rel="noopener noreferrer">Browse official SCU campus map</a>
          {googleMapsVenueSearchUrl(event.location) && (
            <a href={googleMapsVenueSearchUrl(event.location)!} target="_blank" rel="noopener noreferrer">
              Search this venue in Google Maps
            </a>
          )}
        </div>
        <DeviceWalkingDirections location={event.location} />
      </div>
      {event.calendarUrl && (
        <a className="sq-calendar-link" inert={checking || undefined} href={event.calendarUrl} target="_blank" rel="noopener noreferrer">
          Open Google Calendar draft
        </a>
      )}
      {onPlan && (
        <button className="sq-plan-button" type="button"
          disabled={event.planned || planningBlocked} onClick={() => onPlan(event.id)}>
          {event.planned ? 'In My Schedule' : '+ Plan to attend'}
        </button>
      )}
      {event.planned && onRemove && <RemovePlan event={event} onRemove={onRemove} disabled={planningBlocked} />}
    </>
  )
}

/** The card's top panel: the time on the left; the picture on the right, inside the same panel,
 *  with the rubber date stamp pressed on its corner. Nothing floats above the card. */
export function QuietTop({ event, live, checking = false }: { event: StubModel; live: React.ReactNode; checking?: boolean }) {
  const year = Number(event.dateText.slice(-4)) || undefined
  return (
    <div className="sq-sticker-top sq-quiet-top" inert={checking || undefined}>
      {/* Planned hangs from the card's top left, where it hangs on the ticket before it flips. */}
      {event.planned && <span className="sq-planned-mark sq-card-planned"><Bookmark label="In My Schedule" big /></span>}
      <div className="sq-sticker-time">
        {live}
        <span className="sq-quiet-time"><b>{event.start.time}</b><i>{event.start.ampm}</i></span>
        <span className="sq-quiet-until">{event.endAssumed ? 'end not given' : <>to {event.endText}</>}</span>
        <span className="sq-quiet-length">{event.durationText}</span>
      </div>
      <div className="sq-quiet-pic">
        <EventPicture id={event.id} title={event.title} location={event.location} plate />
        {/* Below the plate, on the plain sand, so it needs no cream glow. */}
        <span className="sq-quiet-stamp" aria-hidden="true"><DateStamp dow={event.dow} day={event.dayNumber} month={event.month} year={year} /></span>
      </div>
    </div>
  )
}

/** The short card: the stamp carries the date, icons replace labels, and one big tick says "planned". */
/** A planned event can leave My Schedule from its own card; the toast that follows offers Undo. */
function RemovePlan({ event, onRemove, disabled }: { event: StubModel; onRemove: (eventId: string) => void; disabled: boolean }) {
  return <button type="button" className="sq-text-button sq-remove sq-card-remove" disabled={disabled} onClick={() => onRemove(event.id)}>Remove<span className="sq-visually-hidden"> {event.title} from My Schedule</span></button>
}

function QuietDetails({ event, onPlan, onRemove, planningBlocked, checking }: { event: StubModel; onPlan?: (eventId: string) => void; onRemove?: (eventId: string) => void; planningBlocked: boolean; checking: boolean }) {
  useOwnedEvents()
  const now = event.live?.kind === 'now'
  return (
    <>
      <QuietTop event={event} checking={checking} live={now ? <NowMark /> : event.live ? <span className="sq-soon">{event.live.text}</span> : null} />
      <div className="sq-sticker-body" inert={checking || undefined}>
        <h2 id="sq-detail-title" className={titleSizeClass(event.title)}>{event.title}</h2>
        <ul className="sq-quiet-facts">
          {shownHost(event) && <li><svg viewBox="0 0 24 24" aria-label="Host" role="img"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></svg>{event.host}</li>}
          <li><svg viewBox="0 0 24 24" aria-label="Where" role="img"><path d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
            {event.location.trim() ? <a href={`#map/${encodeURIComponent(event.location.trim())}`}>{event.location}</a> : 'Place not given'}</li>
          <GoingFact eventId={event.id} />
          {/* Only the browser that posted this event holds its edit key (Nov 29). */}
          {canEditEvent(event.id) && <li className="sq-edit-own"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
            <a href={`#edit/${encodeURIComponent(event.id)}`}>{ownsEvent(event.id) ? 'Edit or delete your event' : 'Edit your event'}</a></li>}
        </ul>
        {/* Why it fits, almost fits or does not (Nov 28), and the part of a near miss you can make. */}
        {!event.planned && event.fitMark && event.fitWhy && <FitWhy why={event.fitWhy} mark={event.fitMark} disabled={planningBlocked}
          onGo={onPlan ? go => { setGoNote(event.id, { kind: go.kind, at: go.at }); onPlan(event.id) } : undefined} />}
        {event.planned && <GoNoteRow eventId={event.id} />}
        {event.dropIn && <p className="sq-dropin-line">{event.dropIn.line}</p>}
        {event.description && !/Sample data for the design review/.test(event.description) && <p className="sq-sticker-desc">{event.description}</p>}
        <EventProvenance event={event} />
        <QuietHandoffs event={event} />
      </div>
      {/* H3 (Nov 26): the share box and Plan it travel together and stay in reach while the card is read. */}
      {onPlan && <div className="sq-quiet-act" inert={checking || undefined}>
        <ShareGoing eventId={event.id} planned={event.planned} />
        {event.planned
          ? <div className="sq-quiet-planned">{onRemove && <RemovePlan event={event} onRemove={onRemove} disabled={planningBlocked} />}</div>
          : <button className="sq-plan-button" type="button" disabled={planningBlocked} onClick={() => onPlan(event.id)}>Plan it</button>}
      </div>}
    </>
  )
}

export function EventDetailContent({ selected, verified, onRetryDetail, onPlan, onRemove, planningBlocked, onClose, extras, previewWhileChecking = false }: DetailProps) {
  const quiet = useQuiet()
  if (!selected) {
    return (
      <div className="sq-sticker-placeholder">
        <span className="sq-detail-eyebrow">EVENT DETAILS</span>
        <h2 id="sq-detail-title">Your next discovery.</h2>
      </div>
    )
  }

  // The list already has the details. Keep their geometry during the flip, but do not
  // permit actions on the snapshot until the authoritative lookup succeeds.
  const checking = previewWhileChecking && verified?.status === 'loading'
  return (
    <div className="sq-sticker-card sq-ticket-scroll sq-carded" key={selected.id}>
      <button type="button" className="sq-sheet-close" aria-label="Close details" onClick={onClose}>×</button>
      {checking && <span className="sq-flip-checking" role="status">Checking the latest event details…</span>}
      {!quiet && <div className="sq-card-face" inert={checking || undefined}><EventPicture id={selected.id} title={selected.title} location={selected.location} /></div>}
      {verified?.status === 'loading' && !checking ? (
        <div className="sq-detail-verification" role="status">
          <h2 id="sq-detail-title">{selected.title}</h2>
          <p>Checking the latest event details…</p>
        </div>
      ) : verified?.status === 'missing' ? (
        <div className="sq-detail-verification" role="status">
          <h2 id="sq-detail-title">{selected.title}</h2>
          <p>This event is no longer available in the public catalog.</p>
        </div>
      ) : verified?.status === 'error' ? (
        <div className="sq-detail-verification" role="alert">
          <h2 id="sq-detail-title">{selected.title}</h2>
          <p>{verified.message}</p>
          {onRetryDetail && (
            <button type="button" className="sq-text-button" onClick={onRetryDetail}>Retry event details</button>
          )}
        </div>
      ) : (
        <EventDetails event={selected} onPlan={onPlan} onRemove={onRemove} planningBlocked={planningBlocked || checking} checking={checking} />
      )}
      {extras && <div className="sq-detail-extras" inert={checking || undefined}>{extras}</div>}
    </div>
  )
}

/** Two ways onward that stay inside SideQuest (Nov 24: no links out to other sites from the card).
 *  Nov 25: they share the facts' icon column as filled beads joined by a dotted thread, the
 *  arrow follows the word, and a second line says something the card does not already show. */
function QuietHandoffs({ event }: { event: StubModel }) {
  const place = event.location.trim()
  const lines = useOnward(event.id)
  return (
    <div className="sq-handoffs sq-onward" role="group" aria-label="See it in SideQuest">
      <a className="sq-handoff sq-onward-row sq-onward-day" href={`#day/${encodeURIComponent(event.id)}`}>
        <span className="sq-onward-bead" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg></span>
        {/* The link is named by what it shows, in order; the day is added for screen readers at the end. */}
        <span className="sq-onward-words"><b>My day<i aria-hidden="true">→</i></b>{lines && <small>{lines.day}</small>}<span className="sq-visually-hidden">, {event.dow} {event.dayNumber}, see where it fits</span></span>
      </a>
      {place && (
        <a className="sq-handoff sq-onward-row sq-onward-walk" href={`#walk/${encodeURIComponent(place)}`}>
          <span className="sq-onward-bead" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="13" cy="4.5" r="2" /><path d="M10 21l2.5-6.5L15 17v4M8 12l2.5-4.5 4 1.5 2 3M12.5 14.5l1-6" /></svg></span>
          <span className="sq-onward-words"><b>Walk there<i aria-hidden="true">→</i></b>{lines?.walk && <small>{lines.walk}</small>}<span className="sq-visually-hidden">, a route to {place} on the SideQuest map</span></span>
        </a>
      )}
    </div>
  )
}
