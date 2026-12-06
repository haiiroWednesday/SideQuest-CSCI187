import { describe, expect, it } from 'vitest'
import { listingAllowsDropIn } from '../src/model/listingAttendance'

describe('organizer-confirmed flexible attendance', () => {
  it.each([
  "Come for sweet treats and conversation. Hang out and visit with the Center of Spirituality and Faith staff, student interns, and with each other, or grab a donut and go! All are welcome!",
  "Please feel free to stop by at any time during the day.",
  "Drop in anytime.",
  "Come and go as you please.",
  "You may drop in any time."
])('accepts explicit permission: %s', text => {
    expect(listingAllowsDropIn(text)).toBe(true)
  })
  it.each([
  "Coffee and Donuts",
  "All are welcome!",
  "Drop-in workshop",
  "Grab a donut before the lecture.",
  "Do not drop in anytime.",
  "Drop in any time after the lecture.",
  "Drop in anytime, but registration is required.",
  "Stop by anytime. You must attend the entire session.",
  "Drop in anytime for a snack.",
  "No drop-ins; please stop by anytime.",
  "Drop in anytime between 1 and 2.",
  "Drop in anytime after 3 pm.",
  "Drop in anytime during the reception.",
  "Come and go as you please after the lecture.",
  "Drop in anytime. Before the talk, grab a donut and go.",
  "Drop in anytime to get a snack before the main event."
])('does not infer or override restrictions: %s', text => {
    expect(listingAllowsDropIn(text)).toBe(false)
  })
  it('accepts plain text from HTML and never uses an absent description', () => {
    expect(listingAllowsDropIn('<p>Feel free to stop by at any&nbsp;time.</p>')).toBe(true)
    expect(listingAllowsDropIn(undefined)).toBe(false)
  })
})
