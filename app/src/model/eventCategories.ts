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
  { id: 'faith', label: 'Faith & spirituality', symbol: '✝' },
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
  { id: 'arts', words: /\b(art|arts|painting|drawing|ceramics|poetry|poem|film|cinema|theater|theatre|music|concert|choir|singing|dance|dancing|exhibition|gallery|photography|orchestra|jazz|performance|recital|comedy|improv|movie|crafts?|crafting|djs?|hip.hop|artist talk|artist lecture|film screening|video screening|exhibit|museum|performing arts|one.act)\b/i },
  { id: 'sports', words: /\b(sport|sports|soccer|basketball|tennis|volleyball|football|baseball|hiking|hike|climbing|running|cycling|outdoors|swimming|yoga outdoors|fitness run|water polo|softball|athletics|zumba|strength training|pump strength|weightlifting|pickleball|golf(?:ing)?|lacrosse|badminton|rugby|dodgeball|ultimate frisbee|kickball|spikeball|bike hour|cardio|aerobics|resistance training|strength and conditioning|nba|wnba|golden state warriors|utah jazz)\b/i },
  { id: 'learning', words: /\b(stem|science|physics|chemistry|biology|engineering|robotics|coding|programming|computer|mathematics|math|lecture|seminar|research|hackathon|workshop|academic|astronomy|ai|artificial intelligence|academic advising|peer advising|group advising|presentation|publishing|lightning talks|guest speaker|scholarly|library resources|teach.in|book discussion|reading group|negotiation simulation|panel discussion|expert panels?|advocacy panel|moderated (?:climate )?discussion|talk (?:by|about|on)|discussion featuring|climate discussion|symposium|certificate training|ethical decision.making training|book signing|estate planning|keynote)\b/i },
  { id: 'service', words: /\b(volunteer|volunteering|charity|donation|donate|community service|mutual aid|environmental|sustainability|clean.?up|fundraiser|service project|food pantry|pantry|food bank|food drive|glean|gleaning|compost|composting|food insecurity|community support|climate action|climate advocacy|food sorting|sort and pack food)\b/i },
  { id: 'social', words: /\b(food|dinner|lunch|breakfast|brunch|pizza|coffee|tea|potluck|mixer|meetup|social|game night|board games|celebration|party|cooking|baking|boba|donuts|doughnuts|snacks|study break|sweet treats|treats|bbq|barbecue|picnic|reception|ice cream|prom|harvest festival|cocktail hour|happy hour|bonfire|alumni hangout|plant.based dining|luncheon|cookie decorating)\b/i },
  // Dec 6: SCU is a Catholic university and Masses are about half its calendar. They had no home but Other.
  { id: 'faith', words: /\b(worship|prayers?|praying|rosary|liturgy|liturgical|eucharist|adoration|sacraments?|reconciliation|vespers|spirituality|spiritual|faith|campus ministry|catholic|interfaith|multifaith|bible|scripture|religious (?:reflection|text|service)|advent|ignatian examen|shabbat|hanukkah|menorah|iftar|langar|ramadan|lenten|jum[’'’]?ah|jumu[’']?ah|misa en espa[ñn]ol|simbang gabi)\b/i },
  { id: 'wellness', words: /\b(wellness|mindfulness|meditation|mental health|self.care|yoga|stress relief|vinyasa|pilates|zen|mindful breathing|wellbeing|well.being|therapy)\b/i },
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

// These phrases describe purposes that the current eight-category taxonomy
// does not represent well. Do not force them into a category because of the venue,
// refreshments, the word "social", or the host department.
const unrepresentedPurpose = /\b(career fair|internship fair|internships fair|job fair|recruitment|recruiting|resume (?:review|refresh)|employer information session|indigenous people[’']?s day)\b/i
const careerContext = /\b(hiring managers?|recruiters?|full.time roles?|internship opportunities|resume review)\b/i

function matchesIn(text: string): KnownCategory[] {
  // A named basketball team and a technical phrase are not artistic activities.
  const artsText = text.replace(/\butah jazz\b|\bhigh.performance\b/gi, '')
  return rules.filter(rule => rule.words.test(rule.id === 'arts' ? artsText : text)).map(rule => rule.id)
}

function descriptionMatches(text: string): KnownCategory[] {
  // Remove URLs and explicit ancillary refreshment phrases, not every food word.
  // A standalone meal, food drive, or gathering may be the actual activity.
  const clean = text.replace(/https?:\/\/\S+/gi, '')
    .replace(/\b(?:free|complimentary|light)\s+(?:food|lunch|dinner|breakfast|pizza|snacks|refreshments)\b/gi, '')
    .replace(/\b(?:food|lunch|dinner|pizza|snacks|refreshments)\s+(?:will be\s+)?(?:provided|served|available|included)\b/gi, '')
  return matchesIn(clean)
}

function venueCategory(location: string): KnownCategory | undefined {
  const normalized = normalizePlace(location)
  const matches = new Set(venueHints.filter(hint => hint.keys.some(key => normalized.includes(key))).map(hint => hint.category))
  return matches.size === 1 ? [...matches][0] : undefined
}

/** Purposes the categories do not cover: career fairs, recruiting chats, headshots. */
function outsideTaxonomy(event: CategoryCandidate): boolean {
  if (unrepresentedPurpose.test(event.title)) return true
  // Career-center coffee chats are explicitly employer engagement.
  const careerHost = /\bcareer center\b/i.test(event.hostName)
  const recruitingTitle = /\b(coffee chats?|career(?:s)?|job search|internships?)\b/i.test(event.title)
  return (careerHost && recruitingTitle) || /\bprofessional headshots?\b/i.test(event.title)
}

/** A Mass or another service of worship, named in the title. A Mass stays worship when an award or music is part of it,
 *  and a physics talk about mass is not one. */
function worshipTitle(title: string): boolean {
  if (/\b(?:physics|particle|spectrometr\w*|critical mass|mass (?:communication|media|transit|production|incarceration|timber))\b/i.test(title)) return false
  return /\bmass(?:es)?\b|\bsacrament of\b|\breconciliation\b|\b(?:rosary|vespers|adoration|liturgy|prayer service)\b/i.test(title)
}

/** Explicit event formats in the title that are more informative than a department name. */
function formatCategory(title: string): KnownCategory | undefined {
  if (/\b(?:startup|business|venture)\b/i.test(title) && /\bdemo day\b/i.test(title)) return 'learning'
  if (/\balumni reception\b/i.test(title)) return 'social'
  return undefined
}

export function suggestedEventCategory(event: CategoryCandidate): EventCategory {
  const text = (event.description ?? '').replace(/https?:\/\/\S+/gi, '')
  if (outsideTaxonomy(event)) return 'other'
  if (worshipTitle(event.title)) return 'faith'
  // Religious observances can involve a meal without losing their spiritual purpose.
  if (/\b(?:misa\s+en\s+espa[ñn]ol|shabbat|iftar|langar|hanukkah menorah lighting|simbang gabi|jum[’']?ah|jumu[’']?ah)\b/i.test(event.title)
      && !/\b(?:lecture|seminar|research|exhibition|workshop|history of)\b/i.test(event.title)) return 'faith'
  // The format matters: an educational talk about religion may remain Learning,
  // whereas seasonal reflection and religious texts can indicate Faith.
  if (/\b(?:advent|easter|ignatian examen)\b/i.test(event.title)
      && /\b(?:prayers?|retreat|reflection|examen)\b/i.test(event.title)) return 'faith'
  if (/\b(?:sort and pack food|food sorting)\b/i.test(text) && /\b(?:food|harvest|pantry)\b/i.test(event.title + ' ' + (event.location ?? ''))) return 'service'
  const format = formatCategory(event.title)
  if (format) return format
  const title = matchesIn(event.title)
  // A lunchtime talk is an activity format, not necessarily a meal.
  if (title.length === 1 && title[0] === 'social'
      && /\b(?:lunch(?:\s*time|time)?|breakfast)\s+(?:conversation|talk|lecture|seminar|discussion)\b/i.test(event.title)) {
    const main = descriptionMatches(text).filter(category => category !== 'social')
    if (main.length === 1) return main[0]
    const venue = venueCategory(event.location ?? '')
    if (venue && venue !== 'social' && main.includes(venue)) return venue
  }
  if (/\badvising\b/i.test(event.title) && /\b(?:college of arts and sciences|academic advising|academic department)\b/i.test(event.hostName)) return 'learning'
  if (title.length === 1) return title[0]
  // Explicit recruiting context is stronger than an incidental snack or venue,
  // but never overrides an otherwise unambiguous activity title.
  if (title.length === 0 && careerContext.test(text)) return 'other'
  const description = descriptionMatches(text)
  if (title.length > 1) {
    const supported = title.filter(category => description.includes(category))
    // A service activity can also be a workshop or meal; prefer the explicit
    // service purpose when the subject and format are both in the title.
    if (title.includes('service') && /\b(compost|composting|food drive|food pantry|food bank|volunteer)\b/i.test(event.title)) return 'service'
    return supported.length === 1 ? supported[0] : title[0]
  }
  const venue = venueCategory(event.location ?? '')
  const host = matchesIn(event.hostName)
  if (description.length === 1) {
    const category = description[0]
    // A generic workshop at a service venue run by a service organizer is
    // better described by its subject than by the format of the activity.
    if (category === 'learning' && venue === 'service' && host.includes('service')
      && /\b(compost|composting|volunteer|donation|food insecurity)\b/i.test(event.title + ' ' + text)) return 'service'
    return category
  }
  // The fitness reader identifies the activity even when the class name is vague.
  // Keep more specific title matches such as yoga, and never rely on Malley alone.
  if (description.length === 0 && event.hostName === 'Campus Recreation' && /^Free group fitness class\./i.test(text)) return 'sports'
  // A mixed exercise class may reasonably fit Sports or Wellness. A recreation
  // organizer provides enough context to select one when both are explicit.
  if (description.length === 2 && description.includes('sports') && description.includes('wellness')
      && /\b(?:campus recreation|fitness center)\b/i.test(event.hostName)) return 'sports'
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
