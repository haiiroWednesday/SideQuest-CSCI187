// MODEL: the Only-filter tags an imported listing states about itself (Nov 30, Cyn: imported events had
// no free food, guest speaker, off campus or RSVP tags "even when they should have").
// A tag is set only from what the listing itself says: SCU's registration flag, its cost and event types,
// and exact phrases in its text ("lunch provided", "RSVP"). A lone word never sets one. That is how Up-To
// came to show a paid alumni dinner as free food, so food words are ignored whenever a cost is given.
import type { EventTag } from './eventTags'
import { placeIndexFor } from './walkEstimate'

export type ListingFacts = {
  title: string
  /** The listing's own text: summary and description, as plain text. */
  text: string
  location: string
  /** SCU's cost field as written ("Free", "$15", empty). */
  cost?: string
  /** SCU's own "registration required" flag. */
  hasRegistration?: boolean
  /** SCU's event types ("Lecture", "Open to the Public"). */
  eventTypes?: readonly string[]
}

const FREE_FOOD = /\b(?:free (?:food|lunch|dinner|breakfast|pizza|snacks?|boba|coffee|tea|treats|refreshments|meal)|(?:food|lunch|dinner|breakfast|pizza|snacks|refreshments|a meal|meal|boba|treats) (?:will be |is |are )?(?:provided|served)|light refreshments)\b/i
// Food named as the event itself ("Coffee and Donuts", "Snack Break for Students") or handed out ("grab a snack").
// Checked against the live SCU feed on Nov 30: "Take a lunch break to enjoy this concert" offers no food, so a
// meal word alone still sets nothing.
const FOOD_SERVED = /\b(?:coffee (?:and|&) (?:donuts|doughnuts|cookies|bagels|pastries|treats)|donuts|doughnuts|snack break|ice cream social|pancake breakfast|pizza (?:party|night|social)|grab (?:a|some) (?:snacks?|bite|treat|coffee|donut|cookie)|sweet treats|snacks (?:and|&) (?:drinks|refreshments))\b/i
const PAID = /\$\s*\d|\b\d+\s*(?:dollars|usd)\b|\bticket(?:s|ed)? (?:required|cost|price)\b/i
const FREE_COST = /^\s*(?:free|no cost|\$?0(?:\.00)?|none)\s*\.?\s*$/i
const SPEAKER_TYPES = /\b(?:lecture|speaker|talk|panel|keynote|colloquium|seminar)\b/i
const SPEAKER_TEXT = /\b(?:guest speaker|keynote|speaker series|lecture series|in conversation with|conversation with (?:(?:teaching|assistant|associate|visiting) )?(?:professor|prof\.|dr\.?|author|artist|filmmaker|director|poet|journalist)|a talk by|talk with|panel discussion|panelists?|(?:this|a|the) panel (?:featuring|with|of)|visiting (?:scholar|author|artist)|book talk|author talk|meet the (?:artists?|authors?|speakers?))\b/i
const RSVP = /\b(?:rsvp|registration (?:is )?required|register (?:here|now|at|by|online|in advance)|please register|tickets? required|sign[- ]up required|sign up (?:here|at|by))\b/i
/** A street address, for a place near campus that the campus map does not know. */
const STREET = /\b\d{2,5}\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:St|Street|Ave|Avenue|Blvd|Boulevard|Rd|Road|Dr|Drive|Way|Ln|Lane|Ct|Court|Pl|Place|Alameda)\b\.?/

export function listingTags(facts: ListingFacts): EventTag[] {
  const text = `${facts.title}\n${facts.text}`
  const cost = facts.cost?.trim() ?? ''
  const paid = (cost !== '' && !FREE_COST.test(cost)) || PAID.test(cost)
  const tags = new Set<EventTag>()
  if (!paid && (FREE_FOOD.test(text) || FOOD_SERVED.test(text))) tags.add('free-food')
  if ((facts.eventTypes ?? []).some(type => SPEAKER_TYPES.test(type)) || SPEAKER_TEXT.test(text)) tags.add('guest-speaker')
  // Imports in other cities are already set aside (campusAudience.ts); what is left at a street address the
  // campus map does not know is a place near campus.
  if (placeIndexFor(facts.location) < 0 && STREET.test(facts.location)) tags.add('off-campus')
  if (facts.hasRegistration === true || RSVP.test(text)) tags.add('registration')
  return (['free-food', 'guest-speaker', 'off-campus', 'registration'] as const).filter(tag => tags.has(tag))
}
