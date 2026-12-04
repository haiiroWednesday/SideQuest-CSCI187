import { describe, expect, it } from 'vitest'
import { arrangeVisits, dropInVisits, fittingOverlapIds, type PlanSpan } from '../src/model/dropInPlan'
import { MIN_DROP_IN_MINUTES } from '../src/model/attend'
import { fittingSets, presentClashes, presentLines } from '../src/controller/presentClash'
import { scheduleConflicts } from '../src/model/schedule'
import type { ScreenEvent } from '../src/controller/screenModels'

// Cyn, Dec 4: a drop-in counts as a clash only when it cannot get 20 minutes clear of your other plans,
// including when several drop-ins and set-time plans fit together if you go in the right order.
const h = (t: string) => { const [a, b] = t.split(':').map(Number); return a * 60 + b }
const set = (a: string, b: string): PlanSpan => ({ a: h(a), b: h(b), dropin: false })
const drop = (a: string, b: string): PlanSpan => ({ a: h(a), b: h(b), dropin: true })
const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
const shown = (visits: ReturnType<typeof arrangeVisits>) => visits?.map(v => `${clock(v.from)}-${clock(v.to)}`) ?? null

describe('arranging drop-ins around set-time plans', () => {
  it('fits a drop-in before a set-time plan it overlaps, and gives it all the clear time', () => {
    expect(shown(arrangeVisits([drop('10:00', '12:00'), set('11:00', '12:00')]))).toEqual(['10:00-11:00', '11:00-12:00'])
  })

  it('fits two overlapping drop-ins one after the other', () => {
    expect(shown(arrangeVisits([drop('14:00', '16:00'), drop('14:30', '16:30')]))).toEqual(['14:00-14:30', '14:30-16:30'])
  })

  it('finds the order that works: three drop-ins and a talk in one afternoon', () => {
    // Only one order fits: bagels first, the fair before the talk, the study jam after it.
    const plans = [drop('13:00', '13:40'), drop('13:00', '14:00'), set('14:00', '15:00'), drop('14:30', '15:30')]
    const v = arrangeVisits(plans)!
    expect(v).not.toBeNull()
    expect(v.every((x, i) => x.from >= plans[i].a && x.to <= plans[i].b)).toBe(true)
    expect(v.filter((_, i) => plans[i].dropin).every(x => x.to - x.from >= MIN_DROP_IN_MINUTES)).toBe(true)
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) expect(v[i].from < v[j].to && v[j].from < v[i].to).toBe(false)
  })

  it('takes exactly 20 minutes as enough, and 19 as too few', () => {
    expect(arrangeVisits([drop('10:00', '11:20'), set('10:20', '11:20')])).not.toBeNull()
    expect(arrangeVisits([drop('10:00', '11:19'), set('10:00', '11:00')])).toBeNull()
    expect(arrangeVisits([drop('10:00', '11:20'), set('10:01', '11:20')])).toBeNull()
  })

  it('says no when the drop-ins cannot all get 20 minutes', () => {
    expect(arrangeVisits([drop('10:00', '10:40'), drop('10:00', '10:40'), drop('10:00', '10:40')])).toBeNull()
  })

  it('never fits two set-time plans that overlap, whatever else is there', () => {
    expect(arrangeVisits([set('15:00', '17:00'), set('16:00', '17:30')])).toBeNull()
    expect(arrangeVisits([set('15:00', '17:00'), set('16:59', '18:00'), drop('09:00', '20:00')])).toBeNull()
  })

  it('treats plans that only touch end to start as fitting', () => {
    expect(arrangeVisits([set('13:00', '14:00'), set('14:00', '15:00')])).not.toBeNull()
  })
})

const ev = (id: string, start: string, end: string, more: Partial<ScreenEvent> = {}): ScreenEvent =>
  ({ id, title: id, date: '2030-11-08', start, end, location: '', hostName: 'Club', ...more })
const NOW = new Date('2030-11-08T08:00:00-08:00')

describe('clashes and conflicts with drop-ins', () => {
  it('drops a clash that fits once the drop-in is timed, and keeps a real one', () => {
    const plans = [
      ev('donuts', '10:00', '12:00', { attend: 'dropin' }), ev('panel', '11:00', '12:00'),
      ev('choir', '15:00', '17:00'), ev('climb', '16:00', '17:30'),
    ]
    expect(presentClashes(plans, NOW).map(c => c.plans.map(p => p.id))).toEqual([['choir', 'climb']])
    const conflicts = scheduleConflicts(plans)
    expect([...conflicts.keys()].sort()).toEqual(['choir', 'climb'])
    expect(fittingOverlapIds(plans)).toEqual(new Set(['donuts', 'panel']))
  })

  it('tells My Schedule when to stop by each fitting drop-in', () => {
    const visits = dropInVisits([ev('bagels', '14:00', '16:00', { attend: 'dropin' }), ev('fair', '14:30', '16:30', { attend: 'dropin' })])
    expect([...visits.entries()].map(([id, v]) => `${id} ${clock(v.from)}-${clock(v.to)}`)).toEqual(['bagels 14:00-14:30', 'fair 14:30-16:30'])
  })

  it('still lists a set-time event as a clash with a drop-in that has no 20 minutes left', () => {
    const [clash] = presentClashes([ev('table', '12:00', '12:30', { attend: 'dropin' }), ev('lab', '12:15', '14:00')], NOW)
    expect(clash.plans.map(p => p.id)).toEqual(['table', 'lab'])
  })

  it('offers a drop-in and a talk as one choice, saying when to drop in', () => {
    // The talk clashes with the lecture; the donut table fits beside either one.
    const [clash] = presentClashes([
      ev('donuts', '10:00', '12:00', { attend: 'dropin' }), ev('talk', '11:00', '12:00'), ev('lecture', '10:30', '11:30'),
    ], NOW)
    const talk = clash.choices.find(c => c.ids.includes('talk'))!
    expect(talk.ids).toEqual(['donuts', 'talk'])
    expect(talk.visits.donuts).toBe('Drop in 10–11am')
    const lecture = clash.choices.find(c => c.ids.includes('lecture'))!
    expect(lecture.visits.donuts).toMatch(/^Drop in /)
  })

  it('finds fitting sets with drop-ins that are not just pairs that never overlap', () => {
    const sets = fittingSets([{ a: h('10:00'), b: h('12:00'), dropin: true }, { a: h('11:00'), b: h('12:00') }, { a: h('10:30'), b: h('11:30') }])
    expect(sets).toEqual([[0, 2], [0, 1]])
  })
})

describe('keeping a whole line', () => {
  const tracks = ['Art Club', 'Outdoors Club', 'ACM'].flatMap(host => ['13:00', '14:00', '15:00'].map((s, k) =>
    ev(`${host}-${k}`, s, `${Number(s.slice(0, 2)) + 1}:00`, { hostName: host, title: `${host} ${k + 1}` })))

  it('offers one line per host running back to back through the clashes', () => {
    const clashes = presentClashes(tracks, NOW)
    expect(clashes).toHaveLength(3)
    const lines = presentLines(clashes)
    expect(lines.map(l => l.host)).toEqual(['Art Club', 'Outdoors Club', 'ACM'])
    const art = lines[0]
    expect(art.timeText).toBe('1–4pm')
    expect(art.ids).toEqual(['Art Club-0', 'Art Club-1', 'Art Club-2'])
    expect(art.removeIds).toHaveLength(6)
    expect(art.removeIds.some(id => id.startsWith('Art Club'))).toBe(false)
  })

  it('offers no line for a single clash or for a host whose plans do not join up', () => {
    expect(presentLines(presentClashes(tracks.slice(0, 1).concat(tracks.slice(3, 4)), NOW))).toEqual([])
    const gap = presentClashes([
      ev('a1', '13:00', '14:00', { hostName: 'A' }), ev('b1', '13:00', '14:00', { hostName: 'B' }),
      ev('a2', '14:30', '15:30', { hostName: 'A' }), ev('b2', '14:30', '15:30', { hostName: 'B' }),
    ], NOW)
    expect(gap).toHaveLength(2)
    expect(presentLines(gap)).toEqual([])
  })
})
