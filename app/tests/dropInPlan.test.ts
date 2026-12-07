import { describe, expect, it } from 'vitest'
import { arrangeVisits, dropInVisits, fittingOverlapIds, type PlanSpan, type Visit } from '../src/model/dropInPlan'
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

// Dec 4 audit: the old earliest-closing-first search missed schedules. These check the search is complete.
describe('arrangeVisits finds a way whenever one exists', () => {
  const MIN = MIN_DROP_IN_MINUTES
  const valid = (plans: PlanSpan[], visits: Visit[]) => visits.every((v, i) =>
    v.from >= plans[i].a && v.to <= plans[i].b && v.to - v.from >= (plans[i].dropin ? Math.min(MIN, plans[i].b - plans[i].a) : plans[i].b - plans[i].a)
    && visits.every((w, j) => j === i || v.to <= w.from || w.to <= v.from))

  it('keeps a drop-in that opens first and closes later (audit counterexample)', () => {
    const plans = [{ a: 610, b: 645, dropin: true }, { a: 600, b: 649, dropin: true }]
    const visits = arrangeVisits(plans)
    expect(visits).not.toBeNull()
    expect(valid(plans, visits!)).toBe(true)
  })

  it('accepts a whole short drop-in, but requires 20 minutes for a partial visit', () => {
    expect(arrangeVisits([{ a: 600, b: 600 + MIN - 1, dropin: true }])).toEqual([{ from: 600, to: 619 }])
    expect(arrangeVisits([drop('10:00', '10:15'), drop('10:10', '11:00')])).toEqual([{ from: 600, to: 615 }, { from: 615, to: 660 }])
    expect(arrangeVisits([drop('10:00', '10:15'), set('10:14', '11:00')])).toBeNull()
    expect(arrangeVisits([{ a: 600, b: 600 + MIN, dropin: true }])).not.toBeNull()
    expect(arrangeVisits([{ a: 600, b: 600 + MIN + 1, dropin: true }])).not.toBeNull()
    // Two drop-ins sharing 39 minutes cannot both get 20; 40 is enough.
    expect(arrangeVisits([{ a: 600, b: 639, dropin: true }, { a: 600, b: 639, dropin: true }])).toBeNull()
    expect(arrangeVisits([{ a: 600, b: 640, dropin: true }, { a: 600, b: 640, dropin: true }])).not.toBeNull()
  })

  // A seeded random stream, so a failure always comes back the same.
  const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  const step = 5
  const randomPlans = (next: () => number, drops: number, sets: number, span: number): PlanSpan[] => {
    const one = (dropin: boolean): PlanSpan => {
      const a = Math.floor(next() * (span / step)) * step
      const b = Math.min(span, a + step * (1 + Math.floor(next() * (dropin ? 14 : 6))))
      return { a, b: b > a ? b : a + step, dropin }
    }
    return [...Array.from({ length: drops }, () => one(true)), ...Array.from({ length: sets }, () => one(false))]
  }
  // Brute force: every drop-in tries every start on the 5-minute grid. With every time a multiple of 5 and a
  // 20-minute visit, some way exists on the grid whenever any way exists, so this is the true answer.
  const bruteForce = (plans: PlanSpan[]): boolean => {
    const fixed = plans.filter(p => !p.dropin || p.b - p.a < MIN).map(p => ({ from: p.a, to: p.b }))
    if (fixed.some((v, i) => fixed.some((w, j) => j > i && v.from < w.to && w.from < v.to))) return false
    const drops = plans.filter(p => p.dropin && p.b - p.a >= MIN)
    const go = (k: number, taken: Visit[]): boolean => {
      if (k === drops.length) return true
      for (let from = drops[k].a; from + MIN <= drops[k].b; from += step) {
        const v = { from, to: from + MIN }
        if (taken.some(w => v.from < w.to && w.from < v.to)) continue
        if (go(k + 1, [...taken, v])) return true
      }
      return false
    }
    return go(0, fixed)
  }

  it('agrees with brute force on 600 random small days', () => {
    const next = rng(187)
    let feasible = 0
    for (let n = 0; n < 600; n++) {
      const plans = randomPlans(next, 1 + (n % 4), n % 3, 120)
      const visits = arrangeVisits(plans)
      expect(visits !== null, JSON.stringify(plans)).toBe(bruteForce(plans))
      if (visits) { feasible++; expect(valid(plans, visits), JSON.stringify(plans)).toBe(true) }
    }
    // Both answers come up often, so the check means something.
    expect(feasible).toBeGreaterThan(100)
    expect(feasible).toBeLessThan(500)
  })

  it('gives the same answer in any order of plans', () => {
    const next = rng(42)
    for (let n = 0; n < 150; n++) {
      const plans = randomPlans(next, 3, 1, 100)
      const answer = arrangeVisits(plans) !== null
      for (const order of [[2, 0, 1, 3], [3, 1, 2, 0], [1, 3, 0, 2]]) expect(arrangeVisits(order.map(i => plans[i])) !== null).toBe(answer)
    }
  })

  it('fits 31 drop-ins when exactly enough time exists and rejects one more', () => {
    const plans = Array.from({ length: 31 }, () => ({ a: 420, b: 420 + 31 * MIN, dropin: true }))
    const visits = arrangeVisits(plans)
    expect(visits).not.toBeNull()
    expect(valid(plans, visits!)).toBe(true)
    expect(arrangeVisits([...plans, plans[0]])).toBeNull()
  })

  it('rejects impossible crowded groups without enumerating identical permutations', () => {
    const start = performance.now()
    const plans = Array.from({ length: 100 }, () => ({ a: 0, b: 1439, dropin: true }))
    expect(arrangeVisits(plans)).toBeNull()
    const short = Array.from({ length: 30 }, () => ({ a: 600, b: 600 + 29 * MIN, dropin: true }))
    expect(arrangeVisits(short)).toBeNull()
    // Total free minutes alone are insufficient if a fixed plan splits the time into short gaps.
    expect(arrangeVisits([
      { a: 600, b: 659, dropin: true },
      { a: 619, b: 640, dropin: false },
    ])).toBeNull()
    expect(performance.now() - start).toBeLessThan(1000)
  })

  it('answers quickly for a crowded day of 12 overlapping drop-ins', () => {
    const plans = Array.from({ length: 12 }, (_, i) => ({ a: 600 + i * 5, b: 600 + 12 * MIN + 10, dropin: true }))
    const t = performance.now()
    expect(arrangeVisits(plans)).not.toBeNull()
    expect(arrangeVisits([...plans, { a: 600, b: 600 + 12 * MIN, dropin: true }])).toBeNull()
    expect(performance.now() - t).toBeLessThan(1000)
  })
})


describe('minute-resolution schedule contract', () => {
  it('rejects malformed intervals even when called without the UI', () => {
    for (const [a, b] of [[NaN, 50], [0, Infinity], [-1, 20], [10, 1441], [0.5, 30], [25, 25], [50, 20]]) {
      for (const dropin of [false, true]) expect(arrangeVisits([{ a, b, dropin }])).toBeNull()
    }
    expect(arrangeVisits([{ a: 0, b: 1440, dropin: false }])).toEqual([{ from: 0, to: 1440 }])
  })

  it('agrees with independent minute-by-minute enumeration on mixed arbitrary-minute windows', () => {
    const min = MIN_DROP_IN_MINUTES
    const overlaps = (a: Visit, b: Visit) => a.from < b.to && b.from < a.to
    function oracle(plans: PlanSpan[]): boolean {
      const fixed = plans.filter(p => !p.dropin || p.b - p.a < min).map(p => ({ from: p.a, to: p.b }))
      if (fixed.some((a, i) => fixed.some((b, j) => j > i && overlaps(a, b)))) return false
      const drops = plans.filter(p => p.dropin && p.b - p.a >= min).sort((a, b) => (a.b - a.a) - (b.b - b.a))
      function tryVisits(i: number, taken: Visit[]): boolean {
        if (i === drops.length) return true
        const p = drops[i]
        for (let from = p.a; from + min <= p.b; from++) {
          const v = { from, to: from + min }
          if (!taken.some(w => overlaps(v, w)) && tryVisits(i + 1, [...taken, v])) return true
        }
        return false
      }
      return tryVisits(0, fixed)
    }
    let seed = 187
    const random = (n: number) => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n) }
    let feasible = 0
    for (let i = 0; i < 1200; i++) {
      const plans: PlanSpan[] = Array.from({ length: 1 + random(5) }, () => {
        const a = random(65)
        return { a, b: Math.min(100, a + 1 + random(65)), dropin: random(4) !== 0 }
      })
      const answer = oracle(plans)
      const visits = arrangeVisits(plans)
      expect(visits !== null, JSON.stringify(plans)).toBe(answer)
      if (visits) {
        feasible++
        expect(visits).toHaveLength(plans.length)
        expect(visits.every((v, j) => v.from >= plans[j].a && v.to <= plans[j].b &&
          v.to - v.from >= (plans[j].dropin ? Math.min(min, plans[j].b - plans[j].a) : plans[j].b - plans[j].a) &&
          visits.every((w, k) => j === k || !overlaps(v, w))), JSON.stringify(plans)).toBe(true)
      }
    }
    expect(feasible).toBeGreaterThan(100)
    expect(feasible).toBeLessThan(1100)
  })
})
