import { describe, expect, it } from 'vitest'
import { arrangeVisits, type PlanSpan, type Visit } from '../src/model/dropInPlan'
import { fitsFreeMinutes } from '../src/model/attend'

// Independent minute-occupancy oracle; no production ordering, memoization or pruning.
function possible(plans: readonly PlanSpan[]): boolean {
  const occupied = new Uint8Array(1440)
  for (const p of plans.filter(p => !p.dropin || p.b - p.a < 20)) {
    for (let i = p.a; i < p.b; i++) {
      if (occupied[i]) return false
      occupied[i] = 1
    }
  }
  const flexible = plans.filter(p => p.dropin && p.b - p.a >= 20).sort((a, b) => (a.b - a.a) - (b.b - b.a))
  function search(i: number): boolean {
    if (i === flexible.length) return true
    const p = flexible[i]
    for (let x = p.a; x + 20 <= p.b; x++) {
      let free = true
      for (let j = x; j < x + 20; j++) if (occupied[j]) { free = false; break }
      if (!free) continue
      occupied.fill(1, x, x + 20)
      if (search(i + 1)) return true
      occupied.fill(0, x, x + 20)
    }
    return false
  }
  return search(0)
}

function valid(plans: readonly PlanSpan[], visits: readonly Visit[]): boolean {
  return visits.length === plans.length && visits.every((v, i) => {
    const p = plans[i]
    return v.from >= p.a && v.to <= p.b &&
      v.to - v.from >= (p.dropin ? Math.min(20, p.b - p.a) : p.b - p.a) &&
      visits.every((other, j) => i === j || v.to <= other.from || other.to <= v.from)
  })
}

describe('independent scheduling and attendance oracle', () => {
  it('matches 10,000 deterministic cases, including short visits and fixed obstacles', () => {
    let seed = 0x92acf57
    const rnd = (n: number) => {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      return (seed >>> 0) % n
    }
    for (let i = 0; i < 10000; i++) {
      const offset = [0, 420, 1260][i % 3]
      const plans = Array.from({ length: 1 + rnd(6) }, () => {
        const a = offset + rnd(100)
        return { a, b: a + 1 + rnd(65), dropin: rnd(4) !== 0 }
      })
      const visits = arrangeVisits(plans)
      expect(visits !== null, JSON.stringify(plans)).toBe(possible(plans))
      if (visits) expect(valid(plans, visits), JSON.stringify(plans)).toBe(true)
    }
  }, 20000)

  it('matches minute-by-minute attendance across 2,592 boundary combinations', () => {
    const boundaries = [0, 1, 19, 20, 21, 39, 40, 60, 1439]
    for (const a of boundaries) for (const b of boundaries) {
      if (b <= a) continue
      for (const c of boundaries) for (const d of boundaries) {
        if (d <= c) continue
        let overlap = 0
        for (let m = a; m < b; m++) if (m >= c && m < d) overlap++
        for (const mode of ['set', 'dropin'] as const) {
          const expected = overlap === b - a || (mode === 'dropin' && overlap >= 20)
          expect(fitsFreeMinutes(mode, a, b, c, d)).toBe(expected)
        }
      }
    }
  })
})
