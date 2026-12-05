import { describe, expect, it } from 'vitest'
import { arrangeVisits, type PlanSpan, type Visit } from '../src/model/dropInPlan'

const drop = (a: number, b: number): PlanSpan => ({ a, b, dropin: true })
const fixed = (a: number, b: number): PlanSpan => ({ a, b, dropin: false })

// Independent minute-by-minute oracle, with no production ordering or pruning.
function possible(plans: readonly PlanSpan[]): boolean {
  const occupied = new Set<number>()
  function search(i: number): boolean {
    if (i === plans.length) return true
    const p = plans[i]
    const length = p.dropin ? 20 : p.b - p.a
    const last = p.dropin ? p.b - length : p.a
    for (let start = p.a; start <= last; start++) {
      const minutes = Array.from({ length }, (_, offset) => start + offset)
      if (minutes.some(minute => occupied.has(minute))) continue
      minutes.forEach(minute => occupied.add(minute))
      if (search(i + 1)) return true
      minutes.forEach(minute => occupied.delete(minute))
    }
    return false
  }
  return search(0)
}

function valid(plans: readonly PlanSpan[], visits: readonly Visit[]): boolean {
  return visits.length === plans.length && visits.every((visit, i) => {
    const p = plans[i]
    const inside = visit.from >= p.a && visit.to <= p.b && visit.to > visit.from
    const attendance = p.dropin ? visit.to - visit.from >= 20 : visit.from === p.a && visit.to === p.b
    return inside && attendance && visits.every((other, j) => i === j || visit.to <= other.from || other.to <= visit.from)
  })
}

describe('drop-in scheduling against an independent oracle', () => {
  it('finds a feasible arrangement even when the earlier deadline must go second', () => {
    const plans = [drop(610, 645), drop(600, 649)]
    const visits = arrangeVisits(plans)
    expect(visits).not.toBeNull()
    expect(valid(plans, visits!)).toBe(true)
    expect(visits![1].to).toBeLessThanOrEqual(visits![0].from)
  })

  it('matches exhaustive two- and three-plan scenarios with and without fixed obstacles', () => {
    const windows = [drop(0, 20), drop(0, 25), drop(0, 40), drop(5, 30), drop(10, 45), drop(20, 40), drop(20, 60)]
    const obstacles = [[], [fixed(20, 25)], [fixed(0, 5), fixed(45, 50)]]
    for (const a of windows) for (const b of windows) for (const c of [null, ...windows]) {
      for (const blocks of obstacles) {
        const plans = [a, b, ...(c ? [c] : []), ...blocks]
        const visits = arrangeVisits(plans)
        expect(visits !== null, JSON.stringify(plans)).toBe(possible(plans))
        if (visits) expect(valid(plans, visits), JSON.stringify(plans)).toBe(true)
      }
    }
  })

  it('rejects invalid intervals and sub-minimum drop-ins', () => {
    for (const plans of [[fixed(30, 20)], [drop(0, 19)], [fixed(-1, 30)], [drop(0, 1441)], [drop(0.5, 25)]]) {
      expect(arrangeVisits(plans)).toBeNull()
    }
  })
})
