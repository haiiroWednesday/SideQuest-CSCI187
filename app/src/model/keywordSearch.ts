// MODEL: plain word search over the listed events, for when the AI service is off or does not answer.
// Every word the student types (past a few filler words) is looked for in the title, host, place and
// description. An event that has more of the words ranks higher, and a word in the title counts most.
// Nothing is guessed: an event that has none of the words is never listed.

export type SearchableEvent = {
  id: string
  title: string
  host: string | null
  location: string
  description: string | null
}

export const KEYWORD_MATCH_LIMIT = 8
const MIN_WORD_LENGTH = 2
const TITLE_WEIGHT = 3
const OTHER_WEIGHT = 1

/** Words that say how the student asked, not what they want. */
const FILLER = new Set(['a', 'an', 'and', 'any', 'anything', 'at', 'be', 'can', 'do', 'event', 'events', 'find', 'for',
  'go', 'i', 'im', 'in', 'into', 'is', 'it', 'like', 'me', 'mood', 'my', 'of', 'on', 'or', 'some', 'something', 'the',
  'there', 'thing', 'things', 'to', 'want', 'what', 'with'])

const fold = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '')

/** The words worth looking for in a query, each once, in the order typed. */
export function searchWords(query: string): string[] {
  const words = fold(query).split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= MIN_WORD_LENGTH && !FILLER.has(word))
  return [...new Set(words)]
}

const hasWord = (text: string, word: string) => new RegExp(`(?:^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(text)

/** IDs of the events that contain any of the query's words, best first, at most KEYWORD_MATCH_LIMIT.
 *  A word matches the start of a word in the event ("art" finds "Arts", never "Start"). Ties keep catalog order. */
export function keywordMatches(events: readonly SearchableEvent[], query: string): string[] {
  const words = searchWords(query)
  if (!words.length) return []
  return events
    .map((event, order) => {
      const title = fold(event.title)
      const rest = fold([event.host ?? '', event.location, event.description ?? ''].join(' '))
      const score = words.reduce((sum, word) => sum + (hasWord(title, word) ? TITLE_WEIGHT : hasWord(rest, word) ? OTHER_WEIGHT : 0), 0)
      return { id: event.id, score, order }
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, KEYWORD_MATCH_LIMIT)
    .map(item => item.id)
}

/** Direct lookup narrows the trail instead of ranking a few suggestions. Every
 * term must start a word on the ticket. Never match a hidden URL or email. */
export function ticketMatches(query: string) {
  const words = (text: string) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? []
  const terms = [...new Set(words(query))]
  return (event: { title: string; hostName?: string; location: string }) => {
    if (!terms.length) return !query.trim()
    const ticket = words([event.title, event.hostName, event.location].join(' '))
    return terms.every(term => ticket.some(word => word.startsWith(term)))
  }
}
