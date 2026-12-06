// MODEL: recognize explicit flexible-attendance permission in the organizer's own listing.
// No category, event title, duration, or generic invitation establishes permission.
// A known end is required by the live adapters before they use this classification.
import { plainText } from './listingText'

// Deliberately narrow: SCU Coffee and Donuts says "or grab a donut and go!".
// Require an unqualified phrase at the end of a clause; "drop in anytime between 1 and 2"
// might describe only part of the published event and cannot establish whole-window permission.
const FLEXIBLE = /\b(?:(?:drop in|drop by|stop by|come by) (?:at )?any\s*time(?: during the (?:day|event))?|(?:come and go|come or go) (?:as you please|as you wish|throughout the event)|(?:or |just )?grab a (?:donut|doughnut|snack) and go)(?=\s*[.!?;]|$)/i

// Reject conflicting or scoped permission, even if the same listing contains an accepted phrase.
// This intentionally sacrifices recall for precision.
const NEGATED = /\b(?:no (?:late arrivals?|early departures?|drop[- ]?ins?|walk[- ]?ins?)|(?:not|never|cannot|can't|don't|do not|must not) (?:\w+ ){0,6}(?:drop in|drop by|stop by|come by|come and go|grab))\b/i
const REQUIRED = /\b(?:(?:must|required to|expected to) (?:\w+ ){0,3}(?:attend|stay|arrive|participate)|(?:full|entire|whole) (?:event|session|program|duration|workshop)|(?:registration|tickets?|appointments?|reservations?|rsvp|sign[- ]?up) (?:is |are )?required)\b/i
const SCOPED = /\b(?:before|after|during) (?:the |a )?(?:lecture|talk|performance|show|class|workshop|session|presentation|program)\b/i

/** True only for explicit permission, without an identified contradictory or scoped instruction. */
export function listingAllowsDropIn(description: unknown): boolean {
  const text = plainText(description).replace(/[‘’]/g, "'")
  return FLEXIBLE.test(text) && !NEGATED.test(text) && !REQUIRED.test(text) && !SCOPED.test(text)
}
