// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest'
import { presentFitMark } from '../src/controller/presentFitMark'
import { goNoteText, presentFitWhy, type EdgedWindow } from '../src/controller/presentFitWhy'

const date = '2026-12-01'
const win = (start: string, end: string, extra: Partial<EdgedWindow> = {}): EdgedWindow => ({ date, start, end, ...extra })
const why = (start: string, end: string, windows: EdgedWindow[], attend?: 'dropin') =>
  presentFitWhy(presentFitMark({ date, start, end, ...(attend ? { attend } : {}) }, windows, 'say')!, windows)

describe('why it fits: the two rows on an opened ticket', () => {
  it('a fit names the free stretch, where it comes from, and the time to spare', () => {
    const w = why('16:00', '17:00', [win('15:30', '18:00', { before: { kind: 'google' }, after: { kind: 'plan', title: 'Dinner with the Games Society' } })])
    expect(w.tone).toBe('fits')
    expect(w.head).toBe('Why it fits')
    expect(w.rows).toEqual([
      { ok: true, text: 'Free 3:30–6pm', source: 'Between Google Calendar busy time and Dinner with the Games Society' },
      { ok: true, text: 'Leaves 1 hr 30 min free' },
    ])
    expect(w.ends).toEqual({ from: '3:30pm', to: '6pm' })
    expect(w.go).toBeUndefined()
  })

  it('an event that fills the stretch says so, and busy time never gets a name', () => {
    const w = why('14:00', '16:00', [win('14:00', '16:00', { before: { kind: 'busy' }, after: { kind: 'busy' } })])
    expect(w.rows[0].source).toBe('Between busy times')
    expect(w.rows[1].text).toBe('Uses the full time')
  })

  it('a stretch that runs to the end of the day says midnight, never 11:59pm', () => {
    const w = why('20:00', '21:00', [win('18:00', '23:59', { before: { kind: 'plan', title: 'Dinner' }, after: { kind: 'day' } })])
    expect(w.rows[0]).toEqual({ ok: true, text: 'Free from 6pm', source: 'After Dinner' })
    expect(w.ends?.to).toBe('midnight')
  })
})

describe('almost fits: what works, what misses, and the part you can make', () => {
  it('ends after the free time: go, and leave when the free time ends', () => {
    const w = why('17:00', '19:00', [win('15:30', '18:00', { after: { kind: 'google' } })])
    expect(w.tone).toBe('almost')
    expect(w.rows).toEqual([
      { ok: true, text: 'Starts during your free time' },
      { ok: false, text: 'Ends 1 hr after your free time', source: 'Conflicts with Google Calendar busy time at 6pm' },
    ])
    expect(w.go).toEqual({ kind: 'leave', at: '18:00', label: 'Plan to leave at 6pm', gets: 'Attend the first 1 hr.' })
  })

  it('starts before the free time: go when the free time starts', () => {
    const w = why('14:45', '15:30', [win('15:00', '17:00', { before: { kind: 'busy' } })])
    expect(w.rows).toEqual([
      { ok: false, text: 'Starts 15 min before your free time', source: 'Busy time ends at 3pm' },
      { ok: true, text: 'Last 30 min fits your free time' },
    ])
    expect(w.go).toEqual({ kind: 'arrive', at: '15:00', label: 'Plan to arrive at 3pm', gets: 'Attend the last 30 min.' })
  })

  it('offers nothing when the part you could make is under half an hour', () => {
    const w = why('11:40', '12:50', [win('07:00', '12:00', { after: { kind: 'plan', title: 'Lunch talk on climate' } })])
    expect(w.tone).toBe('almost')
    expect(w.rows[1]).toEqual({ ok: false, text: 'Ends 50 min after your free time', source: 'Conflicts with Lunch talk on climate at 12pm' })
    expect(w.go).toBeUndefined()
  })

  it('sticking out on both sides is a plain no, with the free stretch as the reason', () => {
    const w = why('13:00', '17:00', [win('14:00', '16:00')])
    expect(w.tone).toBe('no')
    expect(w.rows).toEqual([{ ok: false, text: 'Runs 2 hr longer than your free time', source: 'Free 2–4pm' }])
  })

  it('an event outside every free stretch says so and draws no strip', () => {
    const w = why('10:30', '11:30', [win('14:00', '16:00')])
    expect(w).toEqual({ tone: 'no', head: "Doesn't fit", rows: [{ ok: false, text: 'Outside your free time' }], ends: null })
  })

  it('a drop-in event counts the minutes you share', () => {
    const w = why('15:00', '19:00', [win('16:00', '17:30')], 'dropin')
    expect(w.tone).toBe('fits')
    expect(w.rows.map(r => r.text)).toEqual(['Drop-in event', '1 hr 30 min overlaps your free time'])
  })
})

describe('the note a plan carries after going to part of an event', () => {
  beforeEach(() => { localStorage.clear() })
  it('reads as a plain reminder', () => {
    expect(goNoteText({ kind: 'leave', at: '18:00' })).toBe('Leave at 6pm')
    expect(goNoteText({ kind: 'arrive', at: '15:30' })).toBe('Arrive at 3:30pm')
  })
  it('is kept per event, survives a reload, ignores junk and can be dropped', async () => {
    const notes = await import('../src/controller/leaveNotes')
    notes.resetGoNotes()
    let told = 0
    const stop = notes.onGoNotes(() => { told++ })
    notes.setGoNote('e1', { kind: 'leave', at: '18:00' })
    expect(notes.goNoteLine('e1')).toBe('Leave at 6pm')
    expect(notes.goNoteLine('e2')).toBeNull()
    notes.resetGoNotes()
    expect(notes.goNote('e1')).toEqual({ kind: 'leave', at: '18:00' })
    localStorage.setItem('sidequest.go-notes.v1', JSON.stringify({ e3: { kind: 'leave', at: '25:99' }, e4: 'x' }))
    notes.resetGoNotes()
    expect(notes.goNote('e3')).toBeNull()
    notes.setGoNote('e1', { kind: 'arrive', at: '15:00' })
    notes.clearGoNote('e1')
    expect(notes.goNote('e1')).toBeNull()
    expect(told).toBe(3)
    stop()
  })
})
