// MODEL: explicit flexible-attendance evidence from the organizer's own listing.
// No category, title, duration or generic invitation establishes permission.
// Live adapters require a known end before applying this classification.
import { plainText } from './listingText'

// Require an unqualified invitation. A time sub-window is not necessarily the whole event.
// Keep narrowly scoped variants grounded in real organizer wording (see listingAttendance.sources.test.ts).
const FLEXIBLE = /\b(?:(?:drop in|drop by|stop by|come by) (?:at )?any\s*time(?: during the (?:day|event))?|(?:come and go|come or go) (?:as you please|as you wish|throughout the event)|(?:or |just )?grab a (?:donut|doughnut|snack) and go)(?=\s*[.!?;]|$)/i
const EXPLICIT_HOURS = /\b(?:hours are (?:on )?a drop[- ]in basis|drop in to help garden at the forge|drop in as often as they need to during our scheduled hours|drop in and out at any time during the scheduled session|drop[- ]in advising\.\s*no appointment required|no appointment necessary\s*[-\u2013\u2014]\s*just walk in, ask your question, and get back to your day)\b/i
const EXPLICIT_CONTEXT = /\b(?:stop by anytime while taking advantage of other sessions held this day|come and go as you please (?:so stop by|event\b)|drop in anytime\s*[-\u2013\u2014]\s*(?:no (?:pre[- ]?)?registration required|grab a cocoa\b))\b/i

// A visitor who explicitly chooses arrival and visit length may attend part of the event.
const FLEXIBLE_VISIT = /\b(?:come when you can for as long as you can|(?:drop[- ]in|pop in|stop by|come by)(?: anytime| whenever your schedule allows)?(?: and stay)? for as (?:little or as )?long as (?:you|they)(?: (?:can|want|like)|'d like)|stop by in between classes or stay as long as you like)(?=\s*[.!?;]|$)|\bcome and go between classes\s*[-\u2013\u2014]\s*no registration required\b/i

// Reject restrictions even if an affirmative phrase also occurs. A required RSVP is not
// proof of fixed attendance, but is intentionally held for review until admission is clear.
const NEGATED = /\b(?:not (?:an? )?drop[- ]in|no (?:late arrivals?|early departures?|drop[- ]?ins?|walk[- ]?ins?)|(?:not|never|cannot|can't|don't|do not|must not) (?:\w+ ){0,6}(?:drop in|drop by|stop by|come by|come and go|grab))\b/i
const REQUIRED = /\b(?:(?:must|required to|expected to) (?:\w+ ){0,3}(?:attend|stay|arrive|participate)|(?:full|entire|whole) (?:event|session|program|duration|workshop)|(?:(?:pre[- ]?)?registration|tickets?|appointments?|reservations?|rsvp|sign[- ]?up) (?:is |are )?required|register (?:on|through|via|in advance)|(?:please|must) register)\b/i
const EXEMPT = /\bno (?:pre[- ]?registration|registration|appointments?|reservations?|rsvp|sign[- ]?up) (?:is |are )?(?:required|necessary|needed)\b/gi
const SCOPED = /\b(?:before|after|during) (?:the |a )?(?:lecture|talk|performance|show|class|workshop|session|presentation|program)\b|\b(?:only between|only from|last (?:entry|admission)|doors close|no re[- ]entry|assigned arrival windows?|within our \d+[- ]hour windows?)\b/i

/** True only for explicit permission, without an identified contradictory or scoped instruction. */
export function listingAllowsDropIn(description: unknown): boolean {
  const text = plainText(description).replace(/[‘’]/g, "'")
  const restrictions = text.replace(EXEMPT, '')
  // The published IT help-session invitation explicitly allows arrival and departure during
  // the whole scheduled session. Other references to sub-sessions remain restricted.
  const scopeText = text.replace(/drop in and out at any time during the scheduled session/gi, '')
  return (FLEXIBLE.test(text) || EXPLICIT_HOURS.test(text) || EXPLICIT_CONTEXT.test(text) || FLEXIBLE_VISIT.test(text)) &&
    !NEGATED.test(text) && !REQUIRED.test(restrictions) && !SCOPED.test(scopeText)
}
