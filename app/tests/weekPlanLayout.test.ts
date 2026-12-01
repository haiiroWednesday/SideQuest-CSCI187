import { describe, expect, it } from 'vitest'
import { CELL, type WeekPlan } from '../src/controller/freeMarks'
import { STEP_IN, weekPlanLayout } from '../src/controller/weekPlanLayout'

// Overlapping plans in the week, laid out the way Google Calendar does it (Nov 30).
const at = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h * 60 + m) / CELL }
const plan = (id: string, start: string, end: string): WeekPlan =>
  ({ id, title: id, first: at(start), last: at(end) - 1, label: `${start}–${end}`, category: 'other' })
const byId = (plans: WeekPlan[]) => Object.fromEntries(weekPlanLayout(plans).map(b => [b.plan.id, b]))

describe('the week lays out overlapping plans like Google Calendar', () => {
  it('a plan on its own takes the whole day width and shows all of itself', () => {
    const { solo } = byId([plan('solo', '10:00', '11:30')])
    expect(solo).toMatchObject({ left: 0, width: 1, clear: at('11:30') - at('10:00') })
  })

  it('plans that start together, or within half an hour, sit side by side, the longer one on the left', () => {
    const { short, long, close } = byId([plan('short', '15:00', '16:00'), plan('long', '15:00', '17:00'), plan('close', '15:20', '16:00')])
    expect([long.left, short.left, close.left]).toEqual([0, 1 / 3, 2 / 3])
    for (const b of [long, short, close]) expect(b.width).toBeCloseTo(1 / 3)
    // Side by side, nothing covers anyone's name.
    expect(long.clear).toBe(at('17:00') - at('15:00'))
  })

  it('a plan that starts later steps in on top, and the earlier name stays clear above it', () => {
    const { robotics, trivia } = byId([plan('robotics', '18:00', '20:00'), plan('trivia', '19:00', '20:30')])
    expect(robotics).toMatchObject({ left: 0, width: 1 })
    expect(trivia.left).toBeCloseTo(STEP_IN)
    expect(trivia.left + trivia.width).toBeCloseTo(1)
    expect(trivia.layer).toBeGreaterThan(robotics.layer)
    // Robotics shows its first hour, where its name is written.
    expect(robotics.clear).toBe(at('19:00') - at('18:00'))
    expect(trivia.clear).toBe(at('20:30') - at('19:00'))
  })

  it('half an hour later is late enough to step in; a quarter hour after that joins it side by side', () => {
    // Saturday in the review week: choir at 3, jazz at 3:30, photography at 3:45.
    const { choir, jazz, photo } = byId([plan('choir', '15:00', '16:00'), plan('jazz', '15:30', '17:30'), plan('photo', '15:45', '17:00')])
    expect(choir).toMatchObject({ left: 0, width: 1, clear: 6 })
    expect(jazz.left).toBeCloseTo(STEP_IN)
    expect(photo.left).toBeCloseTo(jazz.left + jazz.width)
    expect(jazz.width).toBeCloseTo(photo.width)
    expect(photo.left + photo.width).toBeCloseTo(1)
  })

  it('a plan that steps in stays inside the column of the plan it sits on', () => {
    const { a, b, late } = byId([plan('a', '09:00', '12:00'), plan('b', '09:00', '10:00'), plan('late', '10:30', '11:00')])
    expect(a).toMatchObject({ left: 0, width: 0.5 })
    expect(late.left).toBeCloseTo(0.5 * STEP_IN)
    expect(late.left + late.width).toBeCloseTo(0.5)
    expect(b.clear).toBe(at('10:00') - at('09:00'))
  })

  it('plans that only follow each other do not squeeze each other', () => {
    const { first, next } = byId([plan('first', '10:00', '11:00'), plan('next', '11:00', '12:00')])
    expect(first.width).toBe(1)
    expect(next).toMatchObject({ left: 0, width: 1 })
  })

  it('gives the same answer whatever order the plans arrive in', () => {
    const plans = [plan('x', '13:00', '15:00'), plan('y', '13:40', '14:10'), plan('z', '13:00', '14:00')]
    const one = weekPlanLayout(plans).map(b => [b.plan.id, b.left, b.width])
    const two = weekPlanLayout([...plans].reverse()).map(b => [b.plan.id, b.left, b.width])
    expect(two).toEqual(one)
  })
})
