// VIEW: a local search and the dates still on the board. Ask SideQuest
// remains a separate, explicit action and never receives the search text.
import { useRef, useState } from 'react'
import type { DiscoverDates, DiscoverFilter } from '../controller/discoverDates'
import { Icon } from './Icon'
import { RoseBird } from './RoseBird'
import './discover-finder.css'

export type Finder = { filter: DiscoverFilter; setFilter: (filter: DiscoverFilter) => void }

export function AskToggle({ open, toggle }: { open: boolean; toggle: () => void }) {
  return (
    <button type="button" className="sq-ask-toggle" aria-expanded={open} aria-controls="sq-ask-letter" onClick={toggle}>
      {!open && <RoseBird act="rest" className="sq-ask-perch" />}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 5.5 22 5l-.2 14L2 18.8Z M2 6l10 8L22 5.5M3 18l6-6m6 0 6 6" />
      </svg>
      Ask SideQuest
    </button>
  )
}

export function DiscoverFinder({ finder, dates }: { finder: Finder; dates: DiscoverDates }) {
  const { filter, setFilter } = finder
  const input = useRef<HTMLInputElement>(null)
  const clear = () => {
    setFilter({ ...filter, query: '' })
    input.current?.focus()
  }
  return (
    <div className="sq-finder">
      <div className="sq-ticket-search" role="search" aria-label="Filter the event list">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 10a7 7 0 1 1-14 .2A7 7 0 0 1 17 10Zm-2 5 6.5 6.5M6.5 10a3.5 3.5 0 0 1 3-3.5" />
        </svg>
        <input type="search" aria-label="Search by event, host or place" placeholder="Event, host or place"
          ref={input} value={filter.query} maxLength={120} enterKeyHint="search"
          onChange={e => setFilter({ ...filter, query: e.target.value })}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape' && filter.query) { e.preventDefault(); e.stopPropagation(); clear() }
            if (e.key === 'Enter') input.current?.blur()
          }} />
        {filter.query && <button type="button" aria-label="Clear search" onClick={clear}>×</button>}
      </div>
      <EventCalendar dates={dates} choose={date => setFilter({ ...filter, date })} />
    </div>
  )
}

function EventCalendar({ dates, choose }: { dates: DiscoverDates; choose: (date: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [key, setKey] = useState('')
  const month = dates.months.find(m => m.key === key) ?? dates.months[0]
  const index = dates.months.indexOf(month)
  const open = () => {
    setKey(dates.selected.slice(0, 7))
    dialog.current?.showModal()
  }
  const select = (date: string) => {
    dialog.current?.close()
    choose(date)
  }
  return (
    <>
      <button type="button" className="sq-date-trigger" aria-haspopup="dialog" disabled={!month}
        aria-label={'Filter by date, ' + dates.label} data-picked={Boolean(dates.selected)} onClick={open}>
        <Icon name="schedule" />{dates.label}
        <svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1 5 5 5-5" /></svg>
      </button>
      <dialog ref={dialog} className="sq-event-calendar" aria-label="Choose an event date"
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
        <div>
          <header>
            <button type="button" className="sq-all-dates" onClick={() => select('')}>All dates <small>{dates.count}</small></button>
            <button type="button" className="sq-date-close" aria-label="Close calendar" onClick={() => dialog.current?.close()}>×</button>
          </header>
          {month && <>
            <div className="sq-month-label">
              <button type="button" disabled={!index} aria-label="Previous month" onClick={() => setKey(dates.months[index - 1].key)}>‹</button>
              <h2 aria-live="polite">{month.name}</h2>
              <button type="button" disabled={index === dates.months.length - 1} aria-label="Next month" onClick={() => setKey(dates.months[index + 1].key)}>›</button>
            </div>
            <div className="sq-date-grid">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day} aria-hidden="true">{day}</span>)}
              {month.days.map(day => (
                <button key={day.date} type="button" style={day.number === 1 ? { gridColumn: month.lead + 1 } : undefined}
                  disabled={!day.count} aria-pressed={day.date === dates.selected} onClick={() => select(day.date)}>
                  <span className="sq-visually-hidden">{day.label}</span>
                  <span aria-hidden="true">{day.number}</span><small aria-hidden="true">{day.count || ''}</small>
                </button>
              ))}
            </div>
            <p>Event counts reflect your filters.</p>
          </>}
        </div>
      </dialog>
    </>
  )
}
