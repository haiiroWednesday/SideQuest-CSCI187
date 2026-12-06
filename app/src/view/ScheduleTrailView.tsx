import type React from 'react'
// VIEW: draw My Schedule from the Controller's ScheduleScreen. The Schedule
// controller owns reading and changing plans; this file only shows the result
// and reports which plan the student wants to remove.
import { RoseBird } from './RoseBird'
import { presentSchedule, type PlanStubModel, type ScheduleInput, type ScheduleScreen } from '../controller/presentScreens'
import { useQuiet } from './quietContext'
import { NowMark } from './Marks'
import { QuietTop } from './EventDetailContent'
import { EventPicture } from './EventPicture'
import { PostcardPrompt } from './PostcardPrompt'
import { QuietDayName } from './QuietDayName'
import { DayBubble, EventStub, SideQuestHeader, useMinuteTick, type SideQuestRoutes } from './DiscoverView'
import { shownHost } from './shownHost'
import { titleSizeClass } from './titleSize'
import { OFFICIAL_SCU_CAMPUS_MAP, googleMapsVenueSearchUrl } from '../controller/campusMapLinks'
import { DeviceWalkingDirections } from './DeviceWalkingDirections'
import { useEffect, useRef, useState } from 'react'
import { ClashSheet } from './ClashSheet'
import { CategoryKey, ScheduleDayModes, type ScheduleMode } from './ScheduleModes'


/** Re-ask the Controller every half minute so Next up and Happening now stay true. */
export function useScheduleScreen(input: ScheduleInput, now?: Date): ScheduleScreen {
  useMinuteTick()
  return presentSchedule(input, now)
}

// A duration is one visual unit, even when the preceding event title wraps.
function overlapWarningText(text: string): string {
  return text.replace(/\b\d+ (?:hr(?: \d+ min)?|min)$/, duration => duration.replaceAll(' ', '\u00a0'))
}

// Compact Schedule cards need a readable path to the full, already-resolved
// event text, even when the original record exceeds today's posting limits.
function ScheduleEventDetails({ event }: { event: PlanStubModel }) {
  // The short design shows no fold-out text: the card itself says what matters.
  if (useQuiet()) return null
  return (
    <details className="sq-plan-details">
      <summary aria-label={`View full details for ${event.title}`}>View full details</summary>
      <dl>
        <dt>Title</dt><dd>{event.title}</dd>
        {event.host && <><dt>Host</dt><dd>{event.host}</dd></>}
        <dt>Where</dt><dd>{event.location}</dd>
        <dt>When</dt><dd>{event.dateText}, {event.start.time}{event.start.ampm}{event.endAssumed ? ', end not given' : <> to {event.endText}</>}</dd>
        <dt>Description</dt><dd>{event.description ?? 'No description was provided.'}</dd>
        <dt>Maps</dt><dd>
          {event.location.trim() && <><a href={`#map/${encodeURIComponent(event.location.trim())}`}>Find it on the SideQuest map</a>{' · '}</>}
          <a href={OFFICIAL_SCU_CAMPUS_MAP} target="_blank" rel="noopener noreferrer">Browse official SCU campus map</a>
          {googleMapsVenueSearchUrl(event.location) && <>
            {' · '}
            <a href={googleMapsVenueSearchUrl(event.location)!} target="_blank" rel="noopener noreferrer">Search this venue in Google Maps</a>
          </>}
          <DeviceWalkingDirections location={event.location} />
        </dd>
        {event.calendarUrl && <>
          <dt>Calendar</dt>
          <dd><a href={event.calendarUrl} target="_blank" rel="noopener noreferrer">Open Google Calendar draft</a></dd>
        </>}
      </dl>
    </details>
  )
}

export type ScheduleTrailViewProps = {
  /** Dec 5: opens a plan as the same flippable card Discover uses. Without it, the plan opens in the day's panel. */
  onOpenCard?: (id: string, from: Element | null) => void
  /** The week of busy, free and Google time, with busy-time editing (moved here from Discover on Nov 28). */
  week?: React.ReactNode
  /** The day opened in the week. The timeline shows that day only, so a plan is not listed twice (Nov 28). */
  day?: string | null
  /** The dates the week shows. Plans after them stay listed under the opened day, so none is out of reach. */
  weekDates?: readonly string[]
  screen: ScheduleScreen
  accountStorage?: boolean
  onRemove?: (eventId: string) => void
  onRecover?: () => void
  onRetry?: () => void
  routes?: SideQuestRoutes
  /** feedback text from the Schedule controller, shown as it was written */
  message?: string | null
  error?: string | null
  now?: Date
  /** Show this view and don't remember it (scenario lab). */
  forcedMode?: ScheduleMode
  /** "My day" from an event card: open on this event's day with it picked. */
  focusId?: string | null
  /** Plan an event shown as a preview. */
  onPlan?: (eventId: string) => void
  /** "Keep this, remove conflicts": several plans out in one change. */
  onRemoveMany?: (eventIds: readonly string[]) => void
}

export function ScheduleTrailView({ screen, week = null, day = null, weekDates = [], accountStorage = false, onRemove, onRecover, onRetry, routes, message = null, error = null, now, forcedMode, focusId = null, onPlan, onRemoveMany, onOpenCard }: ScheduleTrailViewProps) {
  const quiet = useQuiet()
  const next = screen.nextUp
  // One view, no Trail/Tickets tabs: the trail is the day,
  // and a stop opens its ticket in place. The scenario lab can still force the old ticket list.
  const mode: ScheduleMode = forcedMode ?? 'trail'
  const [openId, setOpenId] = useState<string | null>(null)
  const [clashKey, setClashKeyState] = useState<string | null>(null)
  const clashOpener = useRef<HTMLElement | null>(null)
  const setClashKey = (key: string | null) => {
    if (key) clashOpener.current = document.activeElement as HTMLElement | null
    setClashKeyState(key)
    // Closing hands focus back to the button that opened the sheet, when it is still on the page.
    if (!key) requestAnimationFrame(() => { const o = clashOpener.current; if (o?.isConnected) o.focus(); else document.querySelector<HTMLElement>('.sqm-clash-open')?.focus() })
  }
  const clashDay = clashKey ? screen.days.find(d => d.date === clashKey) ?? null : null
  const dayClashes = clashDay?.clashes ?? []
  const allStubs = screen.days.flatMap(day => day.events)
  const shownDays = day ? screen.days.filter(d => d.date === day || !weekDates.includes(d.date)) : screen.days
  const openDay = (date: string) => { requestAnimationFrame(() => document.getElementById(`sqm-day-${date}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })) }
  // "My day": show the tickets for that event's day, with the event picked and in view.
  const focusDate = focusId ? screen.days.find(day => day.events.some(stub => stub.id === focusId))?.date ?? null : null
  useEffect(() => {
    if (!focusId || !focusDate || screen.status !== 'ready' || !shownDays.some(d => d.date === focusDate)) return
    setOpenId(focusId)
    // The presenter already knows the preview date during loading, before the actual
    // trail exists. Wait for the ready day and commit the navigation scroll after rendering.
    const frame = requestAnimationFrame(() => {
      const el = [...document.querySelectorAll<HTMLElement>('[data-event-id]')].find(node => node.dataset.eventId === focusId)
        ?? document.getElementById(`sqm-day-${focusDate}`)
      el?.scrollIntoView?.({ block: 'center', behavior: 'auto' })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusId, focusDate, screen.status, day, weekDates.includes(focusDate ?? '')])
  // A ticket opened from the list shows under its day. On a short window that was below the fold, so the
  // student had to scroll to find it (Nov 29, found on real data): bring the whole panel into view.
  const openPanel = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!openId || openId === focusId) return
    const frame = requestAnimationFrame(() => {
      const panel = openPanel.current
      if (!panel) return
      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      panel.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [openId, focusId])
  const remove = (id: string, label: string) => onRemove && (
    <button type="button" className="sq-remove" aria-label={`Remove ${label} from plans`} onClick={() => onRemove(id)}>Remove</button>
  )
  return (
    <div className="sq-discover-page sq-schedule-page">
      <SideQuestHeader routes={routes} active="schedule" plannedCount={screen.plannedCount} />
      <main className="sq-main" id="content">
        <section className="sq-hero sq-hero-schedule" aria-labelledby="sq-schedule-title">
          <div>
            <h1 id="sq-schedule-title">My Schedule</h1>
            {/* Someday is put away for now: no link here. The page still opens at #someday. */}
            {routes?.groups && <nav className="sq-look-links" aria-label="Also in My Schedule"><a className="sq-look-link sq-look-link-groups" href={routes.groups}>Groups</a></nav>}
            <p className="sq-device">{accountStorage ? 'Busy time and student-post plans sync. Campus listing plans stay on this device.' : 'Saved on this device'}</p>
          </div>
          {screen.status === 'ready' && screen.overlapCount > 0 && !quiet && (
            <dl className="sq-stats">
              {/* The big "planned N" count was taken off by owner decision (Nov 25). */}
              {/* In the short design each day's clash button carries this; a second, differently counted number confused. */}
              {screen.overlapCount > 0 && !quiet && <div className="sq-stat-warn"><dt>overlap</dt><dd>{screen.overlapCount}</dd></div>}
            </dl>
          )}
        </section>

        {/* Laptop: the week on the left, the opened day on the right, side by side so nothing waits below the fold.
            Phone: the same two, stacked. */}
        <div className={`sq-schedule-split${week && screen.status === 'ready' ? ' sq-split-on' : ''}`}>
        {week && <section className="sq-schedule-week" aria-label="Your week">{week}</section>}

        {message && <p className="sq-feedback" role="status">{message}</p>}
        {error && <p className="sq-feedback sq-feedback-error" role="alert">{error}</p>}

        {screen.capacityMessage && <p role="status" className="sq-feedback">{screen.capacityMessage}</p>}
        {screen.unresolved.length > 0 && <section className="sq-feedback" aria-label="Unloaded plan details">
          <p role="alert">Event details could not be loaded. Your plans are still saved. {onRetry && <button onClick={onRetry}>Try again</button>}</p>
          <ul>{screen.unresolved.map(item => <li key={item.id}>Details unavailable for plan {item.id}. {remove(item.id, `unloaded event ${item.id}`)}</li>)}</ul>
        </section>}
        {screen.status === 'loading' ? <p role="status">Loading planned event details…</p> : screen.status === 'empty' ? (
          <div className="sq-empty-card">
            {quiet && <RoseBird act="rest" />}
            <b>Nothing planned yet.</b>
            {/* Dec 1 playtest: with nothing planned, the busy-time editor was the thing people missed. */}
            <p className="sq-empty-hint">Mark class and work under “Edit busy times” in Your week, and Discover shows only what fits.</p>
            {routes?.discover && <a className="sq-plan-button sq-plan-link" href={routes.discover}>Browse Discover →</a>}
          </div>
        ) : screen.status === 'blocked' ? (
          <div className="sq-message sq-message-error" role="alert"><h3>Your saved plans could not be read.</h3>{onRecover && <button type="button" onClick={onRecover}>Recover valid plans</button>}</div>
        ) : (
          <div className={`sq-board sq-board-schedule${quiet ? ' sq-board-solo' : ''}`}>
            {/* The designed look opens no card by itself (Nov 28): a plan opens when it is tapped. */}
            {quiet ? null : next ? (
              <aside className="sq-sticker sq-sticker-static" aria-labelledby="sq-next-title">
                <div className="sq-sticker-card sq-carded">
                  {quiet ? <QuietTop event={next.stub} live={next.stub.live?.kind === 'now' ? <NowMark /> : <span className="sq-soon">Next · {next.when}</span>} /> : <>
                  <div className="sq-card-face"><EventPicture id={next.stub.id} title={next.stub.title} location={next.stub.location} /></div>
                  <span className={`sq-nx sq-nx-${next.kind}`}>NEXT UP <i>{next.when}</i></span>
                  <div className="sq-sticker-top">
                    <div className="sq-sticker-time">
                      <b>{next.stub.start.time}</b><i>{next.stub.start.ampm}</i>
                      <span className="sq-sticker-until">{next.stub.endAssumed ? 'end not given' : <>until {next.stub.endText}</>}<em>{next.stub.durationText}</em></span>
                    </div>
                    <div className="sq-sticker-day" aria-hidden="true">
                      <small>{next.stub.dow}</small><b>{next.stub.dayNumber}</b><small>{next.stub.month}</small>
                    </div>
                  </div>
                  </>}
                  <h2 id="sq-next-title" className={titleSizeClass(next.stub.title)}>{next.stub.title}</h2>
                  {quiet ? <ul className="sq-quiet-facts">
                    {shownHost(next.stub) && <li><svg viewBox="0 0 24 24" aria-label="Host" role="img"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></svg>{next.stub.host}</li>}
                    <li><svg viewBox="0 0 24 24" aria-label="Where" role="img"><path d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg><a href={`#map/${encodeURIComponent(next.stub.location.trim())}`}>{next.stub.location}</a></li>
                  </ul> : <dl className="sq-facts">
                    {next.stub.host && <><dt>Host</dt><dd>{next.stub.host}</dd></>}
                    <dt>Where</dt><dd>{next.stub.location}</dd>
                  </dl>}
                  {next.stub.overlap && (() => {
                    const c = onRemove ? screen.days.flatMap(d => d.clashes).find(x => x.plans.some(p => p.id === next.stub.id)) : undefined
                    return c
                      ? <button type="button" className="sq-warn-open" aria-label={next.stub.overlap.text} aria-haspopup="dialog" onClick={() => setClashKey(c.date)}><span className="sq-warn">{overlapWarningText(next.stub.overlap.text)}<span className="sq-warn-arrow" aria-hidden="true">→</span></span></button>
                      : <p className="sq-warn">{overlapWarningText(next.stub.overlap.text)}</p>
                  })()}
                  {!quiet && <ScheduleEventDetails event={next.stub} />}
                  {remove(next.stub.id, next.stub.title)}
                </div>
              </aside>
            ) : (
              <aside className="sq-sticker sq-sticker-static">
                <div className="sq-sticker-placeholder"><span className="sq-detail-eyebrow">NEXT UP</span><h2>Nothing else ahead.</h2></div>
              </aside>
            )}
            <div className="sq-trail">
              {mode === 'wisteria' ? <div className="sqm-wisteria"><iframe title="Wisteria week" src="wisteria/phone.html" /></div> :
              <div className={`sqm-days${mode === 'trail' ? ' sqm-days-trail' : ''}`}>
                {/* The key sits on top of the lines it explains, not at the far end of the tabs. */}
                <CategoryKey stubs={allStubs} />
                {day && !shownDays.some(d => d.date === day) && <p className="sq-trail-none">Nothing planned this day.{routes?.discover && <> <a href={`${routes.discover}/${day}`}>Browse events</a></>}</p>}
                {shownDays.map(day => {
                  const open = day.events.find(stub => stub.id === openId)
                  const at = open ? day.events.indexOf(open) : -1
                  return (
                    <section key={day.date} id={`sqm-day-${day.date}`} aria-label={day.long} className={`sqm-dayblock${day.isToday ? ' sq-today' : ''}`}>
                      <div className="sqm-dayrow">
                        <button type="button" className="sqm-dayhead" onClick={() => openDay(day.date)}>
                          <DayBubble dow={day.dow} dayNumber={day.dayNumber} monthTag={day.monthTag} />
                          <h3>{quiet ? <QuietDayName tag={day.tag} long={day.long} /> : <><span>{day.tag}</span>{day.long}</>}</h3>
                        </button>
                        {onRemove && day.clashes.length > 0 && (() => {
                          // Counts clashes, the way the sheet lists them, not the plans in them.
                          const badge = quiet || !day.overlapNote ? day.clashText : day.overlapNote
                          return <button type="button" className="sqm-clash-open" aria-haspopup="dialog" aria-label={`${badge}, ${day.clashes.map(c => c.summary).join('. ')}`} onClick={() => setClashKey(day.date)}>{badge}</button>
                        })()}
                        {!onRemove && day.overlapNote && <b className="sqm-overlap-note">{quiet ? day.clashText : day.overlapNote}</b>}
                      </div>
                      {day.ownTime && day.ownTime.marked.length > 0 && (
                        // The busy (or free) time marked on Discover, so both pages show the same day.
                        <p className="sqm-owntime">{day.ownTime.marked.map(m => <a key={m.from} href={`#discover/${day.date}`}>{m.label}</a>)}</p>
                      )}
                      {day.timeline ? (
                        <ScheduleDayModes events={day.events} timeline={day.timeline} mode={mode} now={now} isToday={day.isToday}
                          date={day.date} freeBetween={day.ownTime?.freeBetween}
                          selectedId={openId} onOpen={id => onOpenCard ? onOpenCard(id, document.querySelector(`[data-event-id="${CSS.escape(id)}"]`)) : setOpenId(current => current === id ? null : id)}
                          compact={mode === 'trail' && shownDays.length > 1} />
                      ) : (
                        <ol className="sq-stubs">
                          {day.events.map(stub => (
                            <li key={stub.id}><EventStub face stub={stub}>{stub.overlap && <span className="sq-pill sq-pill-overlap">{stub.overlap.text}</span>}{stub.visit && <span className="sq-pill sq-pill-fit sq-pill-visit">{stub.visit}</span>}<ScheduleEventDetails event={stub} />{remove(stub.id, stub.title)}</EventStub></li>
                          ))}
                        </ol>
                      )}
                      {open && (
                        <div ref={openPanel} className={`sqm-open${open.preview ? ' sqm-open-preview' : ''}`}>
                          <div className="sqm-openhead"><span>{open.preview ? 'NOT PLANNED YET' : 'PICKED'}</span>
                            <span className="sqm-openhead-acts">
                              {at > 0 && <button type="button" aria-label={`Earlier plan: ${day.events[at - 1]!.title}`} onClick={() => setOpenId(day.events[at - 1]!.id)}>← Earlier</button>}
                              {at >= 0 && at < day.events.length - 1 && <button type="button" aria-label={`Later plan: ${day.events[at + 1]!.title}`} onClick={() => setOpenId(day.events[at + 1]!.id)}>Later →</button>}
                              <button type="button" onClick={() => setOpenId(null)}>Close</button>
                            </span></div>
                          {/* The shared ticket, inside the list shape every ticket sits in, so the picture stays in its own
                              column on the right here too. */}
                          <ul className="sq-stubs sq-stubs-one sqm-open-ticket" role="presentation"><li role="presentation">
                            <EventStub face stub={open}>
                              {open.overlap && <span className="sq-pill sq-pill-overlap">{open.overlap.text}</span>}
                              {open.visit && <span className="sq-pill sq-pill-fit sq-pill-visit">{open.visit}</span>}
                              {!open.preview && <ScheduleEventDetails event={open} />}
                              {open.preview
                                ? onPlan && <button type="button" className="sq-plan-button sqm-preview-plan" onClick={() => onPlan(open.id)}>Plan it</button>
                                : remove(open.id, open.title)}
                            </EventStub>
                          </li></ul>
                        </div>
                      )}
                    </section>
                  )
                })}
              </div>}
              {screen.missing.length > 0 && (
                // A quiet note under the trail, not a big ticket or a number at the top.
                <section className="sq-missing-note" aria-label="No longer listed">
                  <p><b>No longer listed.</b> It may have been cancelled or moved.</p>
                  <ul>
                    {screen.missing.map(item => (
                      <li key={item.id}><span>A planned event</span>{remove(item.id, `unavailable event ${item.id}`)}</li>
                    ))}
                  </ul>
                </section>
              )}
              {screen.done.length > 0 && (
                <Done quiet={quiet} count={screen.done.length}>
                  <ol className="sq-stubs">
                    {screen.done.map(stub => (
                      <li key={stub.id}>
                        <EventStub face stub={stub} dim>
                          <ScheduleEventDetails event={stub} />
                          {remove(stub.id, stub.title)}
                        </EventStub>
                        <PostcardPrompt title={stub.title} />
                      </li>
                    ))}
                  </ol>
                </Done>
              )}
            </div>
          </div>
        )}
        </div>
      </main>
      <footer className="sq-footer">
        <span>SideQuest</span>
        <span>Santa Clara · California</span>
      </footer>
      {dayClashes.length > 0 && onRemove && <ClashSheet clashes={dayClashes} onClose={() => setClashKey(null)} onRemove={onRemove} onRemoveMany={onRemoveMany}
        trail={clashDay?.timeline ? { events: clashDay.events, timeline: clashDay.timeline, isToday: clashDay.isToday, date: clashDay.date, now } : undefined} />}
    </div>
  )
}


function Done({ quiet, count, children }: { quiet: boolean; count: number; children: React.ReactNode }) {
  if (quiet) return <section className="sq-done sq-done-flat" aria-label="Already happened"><h3 className="sq-done-h">Done</h3>{children}</section>
  return <details className="sq-done" open><summary>Already happened · {count}</summary>{children}</details>
}
