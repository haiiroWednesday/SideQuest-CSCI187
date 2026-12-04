import { describe, expect, it } from 'vitest'
import { KEYWORD_MATCH_LIMIT, keywordMatches, searchWords } from '../src/model/keywordSearch'
import { searchByWords } from '../src/controller/aiDiscovery'

const ev = (id: string, title: string, host: string | null = 'Club', location = 'Benson', description: string | null = null) =>
  ({ id, title, host, location, description })
const EVENTS = [
  ev('1', 'Open Studio Night', 'Art Club', 'Fine Arts Building', 'Paint and draw with friends.'),
  ev('2', 'Pottery Wheel', 'Art Club', 'Fine Arts Building'),
  ev('3', 'Start-up Pitch Night', 'Ciocca Center', 'Lucas Hall'),
  ev('4', 'Free Bagels', 'ASG', 'Benson Center', 'Free food while it lasts.'),
  ev('5', 'Jazz Combo Concert', 'Music Department', 'Recital Hall'),
]

describe('word search when the AI is off', () => {
  it('keeps the words that say what the student wants', () => {
    expect(searchWords("I'm in the mood for an ART workshop")).toEqual(['art', 'workshop'])
    expect(searchWords('free food, free food!')).toEqual(['free', 'food'])
    expect(searchWords('   ')).toEqual([])
    expect(searchWords('a')).toEqual([]) // one letter is below the minimum
  })

  it('finds a word at the start of a word, in the title, host, place or description', () => {
    expect(keywordMatches(EVENTS, 'art')).toEqual(['1', '2']) // "Art Club" and "Fine Arts", never "Start-up"
    expect(keywordMatches(EVENTS, 'lucas')).toEqual(['3'])
    expect(keywordMatches(EVENTS, 'paint')).toEqual(['1'])
    expect(keywordMatches(EVENTS, 'Café')).toEqual([]) // nothing has it
  })

  it('ranks a title match above a match elsewhere, and more words above fewer', () => {
    expect(keywordMatches(EVENTS, 'free food')).toEqual(['4'])
    expect(keywordMatches(EVENTS, 'music concert')[0]).toBe('5')
    // "night" is in two titles; the one that also has "studio" wins
    expect(keywordMatches(EVENTS, 'studio night')).toEqual(['1', '3'])
  })

  it('lists nothing for filler words alone, and never more than the limit', () => {
    expect(keywordMatches(EVENTS, 'something for me')).toEqual([])
    const many = Array.from({ length: 20 }, (_, i) => ev(String(i), `Yoga ${i}`))
    expect(keywordMatches(many, 'yoga')).toHaveLength(KEYWORD_MATCH_LIMIT)
    expect(keywordMatches([], 'yoga')).toEqual([])
  })

  it('returns suggestions in the same shape the AI answer uses', () => {
    const listed = EVENTS.map(e => ({ ...e, date: '2026-12-05', start: '18:00', end: '20:00' }))
    expect(searchByWords(listed, 'bagels')).toEqual([{ id: '4', title: 'Free Bagels', date: '2026-12-05', start: '18:00', end: '20:00', location: 'Benson Center' }])
  })
})
