// Dec 4 audit (ADV-01): a listing with a start and no end gets an assumed two hours. That may help a student look,
// but it must never read as a sure fit. Discover's mark says "Likely fits" or "May run over" and names the
// assumption, and Ask SideQuest says "end not given" instead of printing the assumed end as a real time.
import { describe, expect, it } from 'vitest'
import { presentFitMark } from '../src/controller/presentFitMark'
import { aiSuggestionDetails, searchByWords } from '../src/controller/aiDiscovery'
import { isAiDiscoverResult } from '../src/model/aiDiscovery'

const day = '2030-11-08'
const free = [{ date: day, start: '14:00', end: '18:00' }]

describe('a fit with an assumed end is only likely', () => {
  it('says "Likely fits" and why, where a listed end would say "Fits"', () => {
    const sure = presentFitMark({ date: day, start: '14:30', end: '16:30' }, free)!
    const guess = presentFitMark({ date: day, start: '14:30', end: '16:30', endAssumed: true }, free)!
    expect(sure.label).toBe('Fits')
    expect(sure.estimated).toBeUndefined()
    expect(guess).toMatchObject({ kind: 'fits', label: 'Likely fits', estimated: true })
    expect(guess.say).toContain('No end time is listed, so this assumes about 2 hours.')
  })

  it('says "May run over" when only the assumed end is past the free time', () => {
    const mark = presentFitMark({ date: day, start: '17:00', end: '19:00', endAssumed: true }, free)!
    expect(mark).toMatchObject({ kind: 'over', label: 'May run over', estimated: true })
    expect(mark.say).toMatch(/^May run 1 hr over your free time/)
  })

  it('still says "early" for certain: the start is listed', () => {
    const mark = presentFitMark({ date: day, start: '13:30', end: '15:30', endAssumed: true }, free)!
    expect(mark.label).toBe('30 min early')
    expect(mark.estimated).toBe(true)
  })

  it('gives a drop-in "about" minutes', () => {
    const mark = presentFitMark({ date: day, start: '17:00', end: '19:00', attend: 'dropin', endAssumed: true }, free)!
    expect(mark.label).toBe('Drop in about 1 hr')
  })
})

describe('Ask SideQuest never shows an assumed end as a time', () => {
  const base = { id: 'e1', title: 'Open mic', date: day, start: '19:00', end: '21:00', location: 'Benson' }
  it('says "end not given"', () => {
    expect(aiSuggestionDetails({ ...base, endAssumed: true })).toContain('end not given')
    expect(aiSuggestionDetails({ ...base, endAssumed: true })).not.toMatch(/9(:00)?\s?pm/i)
    expect(aiSuggestionDetails(base)).not.toContain('end not given')
  })
  it('keeps the flag through word search and the result check', () => {
    const [hit] = searchByWords([{ ...base, host: 'Club', description: '', endAssumed: true }], 'open mic')
    expect(hit.endAssumed).toBe(true)
    const result = { matches: [hit], timeInterpretation: { date: null, start: null, end: null, applied: 'none' }, catalogTruncated: false }
    expect(isAiDiscoverResult(result)).toBe(true)
    expect(isAiDiscoverResult({ ...result, matches: [{ ...hit, endAssumed: 'yes' }] })).toBe(false)
  })
})
