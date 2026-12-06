// MODEL: recognize explicit flexible-attendance permission in the organizer's own listing.
// No category, event title, duration, or generic invitation establishes permission.
// A known end is required by the live adapters before they use this classification.
import { plainText } from './listingText'

// Deliberately narrow: SCU Coffee and Donuts says "or grab a donut and go!".
// Other accepted phrases must explicitly let the visitor choose when to arrive or leave.
const FLEXIBLE = /\b(?:(?:feel free to |you (?:can|may|are welcome to )?)?(?:drop in|drop by|stop by|come by) (?:at )?any\s*time|(?:come and go|come or go) (?:as you please|as you wish|throughout the event)|(?:or |just )?grab a (?:donut|doughnut|snack) and go)\b/i

// Reject conflicting or scoped permission, even if the same listing contains an accepted phrase.
// This intentionally sacrifices recall for precision.
const RESTRICTED = /\b(?:no (?:late arrivals?|early departures?|drop[- ]?ins?|walk[- ]?ins?)|(?:not|never|cannot|can't|don't|do not|must not) (?:\w+ ){0,4}(?:drop in|drop by|stop by|come by|come and go|grab)|(?:must|required to|expected to) (?:\w+ ){0,3}(?:attend|stay|arrive|participate)|(?:full|entire|whole) (?:event|session|program|duration|workshop)|(?:registration|tickets?|appointments?|reservations?|rsvp|sign[- ]?up) (?:is |are )?required|(?:before|after|during) (?:the |a )?(?:lecture|talk|performance|show|class|workshop|session|presentation|program|event)|(?:drop in|drop by|stop by|come by) (?:at )?any\s*time (?:before|after|except|until|for)\b)\b/i

/** True only for explicit permission, without an identified contradictory or scoped instruction. */
export function listingAllowsDropIn(description: unknown): boolean {
  const text = plainText(description).replace(/[‘’]/g, "'")
  return FLEXIBLE.test(text) && !RESTRICTED.test(text)
}
