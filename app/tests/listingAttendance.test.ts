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

// Counterexamples derived from the source-language audit (synthetic boundary tests).
describe('conflicting and sub-window permission', () => {
  it.each([
  [
    "Hours are a drop-in basis. Registration is required.",
    false
  ],
  [
    "No appointment required.",
    false
  ],
  [
    "Drop in anytime — between 1 and 2.",
    false
  ],
  [
    "Drop in anytime. Only between 1 and 2.",
    false
  ],
  [
    "Drop in anytime. Doors close at 1.",
    false
  ],
  [
    "Drop in anytime — no pre-registration required. You must stay for the whole workshop.",
    false
  ],
  [
    "Feel free to drop in and out at any time during the scheduled session. Register through Handshake.",
    false
  ],
  [
    "Do not drop in to help garden at the Forge.",
    false
  ],
  [
    "Drop in anytime. No pre-registration required.",
    true
  ],
  [
    "Drop in anytime. Please register.",
    false
  ],
  [
    "Drop in anytime. No appointment required. Tickets are required.",
    false
  ]
] as const)('%s', (text, expected) => {
    expect(listingAllowsDropIn(text)).toBe(expected)
  })
})

// The length-permission rule must still refuse narrower windows and conflicting restrictions.
describe('flexible visit length restrictions', () => {
  it.each([
  [
    "Drop in and stay for as long as you want. Registration is required.",
    false
  ],
  [
    "Drop in and stay for as long as you want. Doors close at 2.",
    false
  ],
  [
    "Drop in and stay for as long as you want during the reception.",
    false
  ],
  [
    "Drop in and stay for as long as you want. This is not a drop-in event.",
    false
  ],
  [
    "Come and go between classes—no registration required! You must attend the entire session.",
    false
  ],
  [
    "Drop in for as long as you can within that window.",
    false
  ],
  [
    "Drop in and stay for as long as you want. You have an assigned arrival window.",
    false
  ]
] as const)('%s', (text, expected) => {
    expect(listingAllowsDropIn(text)).toBe(expected)
  })
})
