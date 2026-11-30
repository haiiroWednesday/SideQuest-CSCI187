// MODEL: provisional event classification using published activity and venue context.
// Suggestions are never persisted or treated as organizer-approved labels.
import type { CampusEvent } from './eventCatalog'
import { WALK_PLACES } from './campusWalkTable'

export const EVENT_CATEGORIES = [
  { id: 'arts', label: 'Arts & performance', symbol: '✦' },
  { id: 'sports', label: 'Sports & outdoors', symbol: '◯' },
  { id: 'learning', label: 'Learning & STEM', symbol: '◇' },
  { id: 'service', label: 'Service & community', symbol: '♡' },
  { id: 'social', label: 'Food & social', symbol: '✳' },
  { id: 'wellness', label: 'Wellness', symbol: '☼' },
  { id: 'other', label: 'Other', symbol: '·' },
] as const

export type EventCategory = (typeof EVENT_CATEGORIES)[number]['id']
export type EventCategorySelection = EventCategory | 'all'

type CategoryCandidate = Pick<CampusEvent, 'title' | 'hostName'> & {
  description?: string | null
  location?: string | null
}
type KnownCategory = Exclude<EventCategory, 'other'>

// Keep established title precedence and recognize common published activity terms.
// No network calls, inferred tags or stored category guesses.
const rules: ReadonlyArray<{ id: Exclude<EventCategory, 'other'>; words: RegExp }> = [
  { id: 'arts', words: /\b(art|arts|painting|drawing|ceramics|poetry|poem|film|cinema|theater|theatre|music|concert|choir|singing|dance|dancing|exhibition|gallery|photography|orchestra|jazz|performance|recital|exhibit|museum|performing arts|one.act)\b/i },
  { id: 'sports', words: /\b(sport|sports|soccer|basketball|tennis|volleyball|football|baseball|hiking|hike|climbing|running|cycling|outdoors|swimming|yoga outdoors|fitness run|water polo|softball|athletics|zumba|strength training|pump strength|weightlifting|pickleball|badminton)\b/i },
  { id: 'learning', words: /\b(stem|science|physics|chemistry|biology|engineering|robotics|coding|programming|computer|mathematics|math|lecture|seminar|research|hackathon|workshop|academic|astronomy)\b/i },
  { id: 'service', words: /\b(volunteer|volunteering|charity|donation|donate|community service|mutual aid|environmental|sustainability|clean.?up|fundraiser|service project|food pantry|pantry|food bank|food drive|glean|gleaning)\b/i },
  { id: 'social', words: /\b(food|dinner|lunch|breakfast|brunch|pizza|coffee|tea|potluck|mixer|meetup|social|game night|board games|celebration|party|cooking|baking|boba|donuts|doughnuts|snacks)\b/i },
  { id: 'wellness', words: /\b(wellness|mindfulness|meditation|mental health|self.care|yoga|stress relief|vinyasa|pilates|wellbeing|well.being|therapy)\b/i },
]

// Only use specialized venues from the campus registry. Generic aliases such as
// "art", "fitness", "business" or "graduation" can name activities, not buildings.
// Multipurpose locations (including Benson, SCDI, the library and Malley) do
// not settle a category on their own.
const venueCategories: Readonly<Record<string, KnownCategory>> = {
  'de Saisset Museum': 'arts', Dowd: 'arts', 'Mayer Theatre': 'arts',
  'Music and Dance': 'arts', 'Ricard Observatory': 'learning',
  'Sullivan Aquatic': 'sports', 'Soccer Training': 'sports',
  'Stevens Stadium': 'sports', 'Stanton Field': 'sports', 'Bellomy Field': 'sports',
  Tennis: 'sports', Softball: 'sports', 'Schott Stadium': 'sports',
  'Outdoor Workout': 'sports', 'Forge Garden': 'service', Cowell: 'wellness',
}
const normalizePlace = (text: string) =>
  ' ' + text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim() + ' '

const venueHints = WALK_PLACES.flatMap(place => {
  const category = venueCategories[place.label]
  if (!category) return []
  // Use the map's canonical name and specific label, not broad search aliases.
  const labels = [place.name, ...(place.label === 'Tennis' || place.label === 'Softball' ? [] : [place.label])]
  const specificAliases = place.keys.filter(key => /^(desaisset|fess parker|buck shaw)$/i.test(key))
  return [{ category, keys: [...labels, ...specificAliases].map(normalizePlace) }]
})

function matchesIn(text: string): KnownCategory[] {
  return rules.filter(rule => rule.words.test(text)).map(rule => rule.id)
}

function venueCategory(location: string): KnownCategory | undefined {
  const normalized = normalizePlace(location)
  const matches = new Set(venueHints.filter(hint => hint.keys.some(key => normalized.includes(key))).map(hint => hint.category))
  return matches.size === 1 ? [...matches][0] : undefined
}

export function suggestedEventCategory(event: CategoryCandidate): EventCategory {
  const title = matchesIn(event.title)
  if (title.length === 1) return title[0]
  // Imported SCU descriptions can contain a source URL whose slug is not
  // activity evidence. Ignore URLs before matching the human-readable text.
  const description = matchesIn((event.description ?? '').replace(/https?:\/\/\S+/gi, ''))
  if (title.length > 1) {
    const supported = title.filter(category => description.includes(category))
    return supported.length === 1 ? supported[0] : title[0]
  }
  if (description.length === 1) return description[0]
  const venue = venueCategory(event.location ?? '')
  const host = matchesIn(event.hostName)
  const context = new Set([...host, ...(venue ? [venue] : [])])
  // When the weaker signals disagree, abstain instead of asserting a guess.
  if (context.size !== 1) return 'other'
  const category = [...context][0]
  return description.length === 0 || description.includes(category) ? category : 'other'
}

export function isEventCategorySelection(value: unknown): value is EventCategorySelection {
  return value === 'all' || EVENT_CATEGORIES.some(category => category.id === value)
}

export function categoryLabel(selection: EventCategorySelection): string {
  return selection === 'all'
    ? 'All activities'
    : EVENT_CATEGORIES.find(category => category.id === selection)?.label ?? 'Other'
}
